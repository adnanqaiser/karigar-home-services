import './test-db';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { BookingStatus, Role } from '@prisma/client';
import { prisma } from '../lib/prisma';
import {
  transitionBookingStatus,
  reassignBookingWorker,
  JobTransitionError,
} from '../lib/status-machine';
import { pktSlotToUtc } from '../lib/time';

describe('Job Status Transitions, Worker Reassignment & ActivityLog', () => {
  const testDate = '2027-03-10';
  const testSlot = '09:00 AM';
  let officeUserId: number;
  let customerId: number;
  let worker1: { id: number; userId: number; serviceId: number; areaId: number };
  let worker2: { id: number; userId: number };
  let bookingId: number;

  beforeAll(async () => {
    const office = await prisma.user.findFirst({ where: { role: Role.OFFICE } });
    const customer = await prisma.user.findFirst({ where: { role: Role.CUSTOMER } });
    const workers = await prisma.workerProfile.findMany({
      where: { isActive: true },
      include: { services: true, areas: true },
      take: 2,
      orderBy: { id: 'asc' },
    });

    if (!office || !customer || workers.length < 2) {
      throw new Error('Seed data missing. Run `npx tsx prisma/seed.ts` first.');
    }

    officeUserId = office.id;
    customerId = customer.id;
    worker1 = {
      id: workers[0].id,
      userId: workers[0].userId,
      serviceId: workers[0].services[0].serviceId,
      areaId: workers[0].areas[0].areaId,
    };
    worker2 = {
      id: workers[1].id,
      userId: workers[1].userId,
    };

    await prisma.booking.deleteMany({ where: { scheduledDate: testDate } });

    const { startTimeUtc, endTimeUtc } = pktSlotToUtc(testDate, testSlot);
    const created = await prisma.booking.create({
      data: {
        customerId,
        workerId: worker1.id,
        serviceId: worker1.serviceId,
        areaId: worker1.areaId,
        scheduledDate: testDate,
        timeSlot: testSlot,
        startTimeUtc,
        endTimeUtc,
        address: 'House #77, Audit Trail Street',
        status: BookingStatus.PENDING,
        totalAmount: 2500,
      },
    });
    bookingId = created.id;
  });

  afterAll(async () => {
    await prisma.booking.deleteMany({ where: { scheduledDate: testDate } });
    await prisma.$disconnect();
  });

  it('refuses a wrong worker trying to update another worker job with 403', async () => {
    await expect(
      transitionBookingStatus({
        bookingId,
        nextStatus: BookingStatus.CONFIRMED,
        actorId: worker2.userId,
        actorRole: Role.WORKER,
      })
    ).rejects.toMatchObject({ status: 403 });
  });

   it('advances through allowed statuses, blocks mid-flight IN_PROGRESS reassignment, and writes atomic ActivityLog rows', async () => {
    await transitionBookingStatus({
      bookingId,
      nextStatus: BookingStatus.CONFIRMED,
      actorId: worker1.userId,
      actorRole: Role.WORKER,
    });
    await transitionBookingStatus({
      bookingId,
      nextStatus: BookingStatus.IN_PROGRESS,
      actorId: worker1.userId,
      actorRole: Role.WORKER,
    });

    // Must refuse reassigning while job is IN_PROGRESS mid-flight
    await expect(
      reassignBookingWorker({
        bookingId,
        newWorkerId: worker2.id,
        actorId: officeUserId,
        actorRole: Role.OFFICE,
      })
    ).rejects.toThrow('Cannot reassign a job that is already IN_PROGRESS.');

    await transitionBookingStatus({
      bookingId,
      nextStatus: BookingStatus.COMPLETED,
      actorId: worker1.userId,
      actorRole: Role.WORKER,
    });

    const logs = await prisma.activityLog.findMany({
      where: { bookingId },
      orderBy: { id: 'asc' },
    });

    expect(logs).toHaveLength(3);
    expect(logs.map((l) => `${l.oldValue}->${l.newValue}`)).toEqual([
      'PENDING->CONFIRMED',
      'CONFIRMED->IN_PROGRESS',
      'IN_PROGRESS->COMPLETED',
    ]);
  });

  it('refuses invalid backward status transition from COMPLETED to PENDING', async () => {
    await expect(
      transitionBookingStatus({
        bookingId,
        nextStatus: BookingStatus.PENDING,
        actorId: officeUserId,
        actorRole: Role.OFFICE,
      })
    ).rejects.toBeInstanceOf(JobTransitionError);
  });
});
