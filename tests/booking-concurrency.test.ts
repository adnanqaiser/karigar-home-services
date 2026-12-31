import './test-db';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '../lib/prisma';
import {
  createProtectedBooking,
  cancelCustomerBooking,
  BookingConflictError,
} from '../lib/booking-service';

describe('Karigar Booking Concurrency & Slot Protection', () => {
  const testDate = '2027-02-15';
  const testSlot = '09:00 AM';
  let workerId: number;
  let serviceId: number;
  let areaId: number;
  let customerIds: number[] = [];

  beforeAll(async () => {
    const customers = await prisma.user.findMany({
      where: { role: 'CUSTOMER' },
      take: 10,
      orderBy: { id: 'asc' },
    });
    customerIds = customers.map((c) => c.id);

    const worker = await prisma.workerProfile.findFirst({
      where: { isActive: true },
      include: { services: true, areas: true },
    });

    if (!worker || worker.services.length === 0 || worker.areas.length === 0) {
      throw new Error('Seed data missing. Run `npx tsx prisma/seed.ts` first.');
    }

    workerId = worker.id;
    serviceId = worker.services[0].serviceId;
    areaId = worker.areas[0].areaId;

    await prisma.booking.deleteMany({
      where: { workerId, scheduledDate: testDate },
    });
  });

  afterAll(async () => {
    await prisma.booking.deleteMany({
      where: { workerId, scheduledDate: testDate },
    });
    await prisma.$disconnect();
  });

  it('allows only 1 booking and rejects 9 when 10 concurrent requests hit the exact same slot', async () => {
    const requests = Array.from({ length: 10 }, (_, idx) =>
      createProtectedBooking(customerIds[idx % customerIds.length], {
        serviceId,
        areaId,
        workerId,
        scheduledDate: testDate,
        timeSlot: testSlot,
        address: `House #${100 + idx}, Concurrency Test Street`,
      })
    );

    const results = await Promise.allSettled(requests);
    const succeeded = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(succeeded).toHaveLength(1);
    expect(rejected).toHaveLength(9);

    for (const r of rejected) {
      expect(r.reason).toBeInstanceOf(BookingConflictError);
      expect((r.reason as BookingConflictError).status).toBe(409);
    }
  });

  it('frees the slot immediately when the active booking is cancelled', async () => {
    const active = await prisma.booking.findFirst({
      where: {
        workerId,
        scheduledDate: testDate,
        timeSlot: testSlot,
        status: { not: 'CANCELLED' },
      },
    });
    expect(active).not.toBeNull();

    await cancelCustomerBooking(active!.id, active!.customerId);

    const rebooked = await createProtectedBooking(customerIds[0], {
      serviceId,
      areaId,
      workerId,
      scheduledDate: testDate,
      timeSlot: testSlot,
      address: 'House #200, Rebooked After Cancel Street',
    });
    expect(rebooked.id).toBeGreaterThan(0);
  });

  it('rejects past dates with a clear 400 validation error', async () => {
    await expect(
      createProtectedBooking(customerIds[0], {
        serviceId,
        areaId,
        workerId,
        scheduledDate: '2020-01-10',
        timeSlot: '09:00 AM',
        address: 'House #300, Past Date Street',
      })
    ).rejects.toThrow('Past dates or slots cannot be booked.');
  });
});
