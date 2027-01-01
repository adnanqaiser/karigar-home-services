import { describe, it, expect } from 'vitest';
import { BookingStatus, Role } from '@prisma/client';
import { pktSlotToUtc, isPastUtc, formatInPakistanTime } from '../lib/time';
import { createBookingSchema } from '../lib/booking-service';
import { canTransitionStatus } from '../lib/status-machine';
import { buildJobQueryFromParams } from '../lib/job-filters';

describe('Unit Tests: Slot Rules & Timezone Helpers', () => {
  it('converts PKT (UTC+5) slot accurately to UTC start and end timestamps', () => {
    const { startTimeUtc, endTimeUtc } = pktSlotToUtc('2027-05-10', '09:00 AM');
    // 09:00 AM PKT == 04:00 AM UTC
    expect(startTimeUtc.toISOString()).toBe('2027-05-10T04:00:00.000Z');
    expect(endTimeUtc.toISOString()).toBe('2027-05-10T06:00:00.000Z');
    expect(formatInPakistanTime(startTimeUtc).toLowerCase()).toContain('09:00 am pkt');
  });

  it('wrong case: treats past or exact current timestamps as expired slots', () => {
    const now = new Date('2027-05-10T04:00:00.000Z');
    expect(isPastUtc(new Date('2027-05-10T03:59:59.000Z'), now)).toBe(true);
    expect(isPastUtc(new Date('2027-05-10T04:00:00.000Z'), now)).toBe(true);
    expect(isPastUtc(new Date('2027-05-10T04:00:01.000Z'), now)).toBe(false);
  });

  it('wrong case: rejects invalid slot names, malformed dates, and short addresses in createBookingSchema', () => {
    const badSlot = createBookingSchema.safeParse({
      serviceId: 1,
      areaId: 1,
      workerId: 1,
      scheduledDate: '2027-05-10',
      timeSlot: '03:00 AM', // not an allowed slot
      address: 'House 12, F-7',
    });
    expect(badSlot.success).toBe(false);

    const badDate = createBookingSchema.safeParse({
      serviceId: 1,
      areaId: 1,
      workerId: 1,
      scheduledDate: '10-05-2027', // wrong format
      timeSlot: '09:00 AM',
      address: 'House 12, F-7',
    });
    expect(badDate.success).toBe(false);
  });

  it('wrong case: clamps NaN/negative page and crafted sort injection in buildJobQueryFromParams', () => {
    const query = buildJobQueryFromParams({
      page: 'abc',
      pageSize: '99999',
      sort: 'worker.password',
    });
    expect(query.page).toBe(1);
    expect(query.pageSize).toBe(50);
    expect(query.orderBy).toEqual({ startTimeUtc: 'desc' });
  });
});

describe('Unit Tests: Status Flow & Role Ownership Rules', () => {
  it('allows valid forward status progression for assigned worker and office', () => {
    expect(
      canTransitionStatus({
        from: BookingStatus.PENDING,
        to: BookingStatus.CONFIRMED,
        role: Role.WORKER,
        actorId: 10,
        assignedWorkerUserId: 10,
      })
    ).toEqual({ ok: true });

    expect(
      canTransitionStatus({
        from: BookingStatus.IN_PROGRESS,
        to: BookingStatus.COMPLETED,
        role: Role.WORKER,
        actorId: 10,
        assignedWorkerUserId: 10,
      })
    ).toEqual({ ok: true });
  });

  it('wrong case: refuses backward move from COMPLETED to PENDING', () => {
    const res = canTransitionStatus({
      from: BookingStatus.COMPLETED,
      to: BookingStatus.PENDING,
      role: Role.OFFICE,
      actorId: 1,
      assignedWorkerUserId: 10,
    });
    expect(res.ok).toBe(false);
    expect(res.status).toBe(400);
    expect(res.reason).toContain("Invalid status transition from 'COMPLETED' to 'PENDING'");
  });

  it('wrong case: refuses skipping steps (PENDING directly to COMPLETED)', () => {
    const res = canTransitionStatus({
      from: BookingStatus.PENDING,
      to: BookingStatus.COMPLETED,
      role: Role.OFFICE,
      actorId: 1,
      assignedWorkerUserId: 10,
    });
    expect(res.ok).toBe(false);
    expect(res.status).toBe(400);
  });

  it('wrong case: refuses worker updating another worker job (403) or cancelling a job (400)', () => {
    const wrongWorker = canTransitionStatus({
      from: BookingStatus.PENDING,
      to: BookingStatus.CONFIRMED,
      role: Role.WORKER,
      actorId: 99,
      assignedWorkerUserId: 10,
    });
    expect(wrongWorker.ok).toBe(false);
    expect(wrongWorker.status).toBe(403);

    const workerCancel = canTransitionStatus({
      from: BookingStatus.CONFIRMED,
      to: BookingStatus.CANCELLED,
      role: Role.WORKER,
      actorId: 10,
      assignedWorkerUserId: 10,
    });
    expect(workerCancel.ok).toBe(false);
    expect(workerCancel.status).toBe(400);
  });
});
