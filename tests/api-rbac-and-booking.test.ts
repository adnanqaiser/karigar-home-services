import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { BookingStatus, Role } from '@prisma/client';
import { resetTestDatabase, testPrisma } from './test-db';
import { requireRole } from '../lib/permissions';
import { signSessionToken } from '../lib/jwt';
import {
  createProtectedBooking,
  cancelCustomerBooking,
  BookingConflictError,
} from '../lib/booking-service';
import {
  transitionBookingStatus,
  reassignBookingWorker,
  JobTransitionError,
} from '../lib/status-machine';

// Mock next/headers cookies() so requireRole() reads our test JWT token directly
let currentMockToken: string | undefined;
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === 'karigar_session' && currentMockToken
        ? { value: currentMockToken }
        : undefined,
  }),
}));



describe('Real-Database API Permissions & Booking Rules (DATABASE_URL_TEST)', () => {
  let fixtures: Awaited<ReturnType<typeof resetTestDatabase>>;

  beforeAll(async () => {
    fixtures = await resetTestDatabase();
  });

  afterAll(async () => {
    await testPrisma.$disconnect();
  });

  it('enforces RBAC permissions for CUSTOMER, WORKER, OFFICE, and unauthenticated callers', async () => {
    // 1. Unauthenticated -> 401
    currentMockToken = undefined;
    const unauth = await requireRole([Role.CUSTOMER]);
    expect(unauth.authorized).toBe(false);
    if (!unauth.authorized) expect(unauth.status).toBe(401);

    // 2. CUSTOMER calling OFFICE endpoint -> 403
    currentMockToken = await signSessionToken({
      userId: fixtures.customers[0].id,
      email: fixtures.customers[0].email,
      name: fixtures.customers[0].name,
      role: Role.CUSTOMER,
    });
    const custOnOffice = await requireRole([Role.OFFICE]);
    expect(custOnOffice.authorized).toBe(false);
    if (!custOnOffice.authorized) expect(custOnOffice.status).toBe(403);

    // 3. WORKER calling WORKER endpoint -> 200 authorized
    currentMockToken = await signSessionToken({
      userId: fixtures.workers[0].user.id,
      email: fixtures.workers[0].user.email,
      name: fixtures.workers[0].user.name,
      role: Role.WORKER,
    });
    const workerAllowed = await requireRole([Role.WORKER]);
    expect(workerAllowed.authorized).toBe(true);

    // 4. OFFICE calling OFFICE endpoint -> 200 authorized
    currentMockToken = await signSessionToken({
      userId: fixtures.office.id,
      email: fixtures.office.email,
      name: fixtures.office.name,
      role: Role.OFFICE,
    });
    const officeAllowed = await requireRole([Role.OFFICE]);
    expect(officeAllowed.authorized).toBe(true);
  });

  it('allows only 1 booking and rejects 9 with 409 Conflict under concurrent load', async () => {
    const targetDate = '2027-06-15';
    const targetSlot = '09:00 AM';
    const workerId = fixtures.workers[0].profile.id;

    const requests = Array.from({ length: 10 }, (_, idx) =>
      createProtectedBooking(fixtures.customers[idx].id, {
        serviceId: fixtures.service.id,
        areaId: fixtures.area.id,
        workerId,
        scheduledDate: targetDate,
        timeSlot: targetSlot,
        address: `House #${idx + 1}, Isolated DB Street`,
      })
    );

    const settled = await Promise.allSettled(requests);
    const succeeded = settled.filter((r) => r.status === 'fulfilled');
    const rejected = settled.filter((r) => r.status === 'rejected');

    expect(succeeded).toHaveLength(1);
    expect(rejected).toHaveLength(9);
    for (const r of rejected) {
      expect(r.reason).toBeInstanceOf(BookingConflictError);
      expect((r.reason as BookingConflictError).status).toBe(409);
    }
  });

  it('writes atomic ActivityLog rows, blocks wrong workers (403), and blocks IN_PROGRESS reassignment', async () => {
    const booking = await createProtectedBooking(fixtures.customers[0].id, {
      serviceId: fixtures.service.id,
      areaId: fixtures.area.id,
      workerId: fixtures.workers[0].profile.id,
      scheduledDate: '2027-06-20',
      timeSlot: '11:30 AM',
      address: 'House #55, Audit Verification Lane',
    });

    // Wrong worker -> 403
    await expect(
      transitionBookingStatus({
        bookingId: booking.id,
        nextStatus: BookingStatus.CONFIRMED,
        actorId: fixtures.workers[1].user.id,
        actorRole: Role.WORKER,
      })
    ).rejects.toMatchObject({ status: 403 });

    // Assigned worker confirms and starts job
    await transitionBookingStatus({
      bookingId: booking.id,
      nextStatus: BookingStatus.CONFIRMED,
      actorId: fixtures.workers[0].user.id,
      actorRole: Role.WORKER,
    });
    await transitionBookingStatus({
      bookingId: booking.id,
      nextStatus: BookingStatus.IN_PROGRESS,
      actorId: fixtures.workers[0].user.id,
      actorRole: Role.WORKER,
    });

    // Office attempting to reassign IN_PROGRESS job -> refused
    await expect(
      reassignBookingWorker({
        bookingId: booking.id,
        newWorkerId: fixtures.workers[1].profile.id,
        actorId: fixtures.office.id,
        actorRole: Role.OFFICE,
      })
    ).rejects.toBeInstanceOf(JobTransitionError);

    const logs = await testPrisma.activityLog.findMany({
      where: { bookingId: booking.id },
      orderBy: { id: 'asc' },
    });
    expect(logs).toHaveLength(2);
    expect(logs[0].newValue).toBe('CONFIRMED');
    expect(logs[1].newValue).toBe('IN_PROGRESS');

    // Cancel frees slot
    await cancelCustomerBooking(booking.id, fixtures.customers[0].id);
  });
});

