import { BookingStatus, Prisma, Role } from '@prisma/client';
import { prisma } from './prisma';

export class JobTransitionError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

// Strict allowed status transitions
const ALLOWED_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  PENDING: [BookingStatus.CONFIRMED, BookingStatus.CANCELLED],
  CONFIRMED: [BookingStatus.IN_PROGRESS, BookingStatus.CANCELLED],
  IN_PROGRESS: [BookingStatus.COMPLETED],
  COMPLETED: [],
  CANCELLED: [],
};

export function canTransitionStatus(
  from: BookingStatus,
  to: BookingStatus,
  role: Role
): { ok: boolean; reason?: string } {
  if (from === to) {
    return { ok: false, reason: `Job is already in '${from}' status.` };
  }

  const allowedNext = ALLOWED_TRANSITIONS[from] || [];
  if (!allowedNext.includes(to)) {
    return {
      ok: false,
      reason: `Invalid status transition from '${from}' to '${to}'.`,
    };
  }

  // Workers can advance jobs (CONFIRMED -> IN_PROGRESS -> COMPLETED, or accept PENDING -> CONFIRMED),
  // but only OFFICE (or customer via customer portal) can cancel.
  if (role === Role.WORKER && to === BookingStatus.CANCELLED) {
    return {
      ok: false,
      reason: 'Workers cannot cancel bookings. Please contact Office staff.',
    };
  }

  return { ok: true };
}

/**
 * Atomically updates a booking's status AND writes an immutable ActivityLog record
 * inside a single Prisma database transaction.
 */
export async function transitionBookingStatus(params: {
  bookingId: number;
  nextStatus: BookingStatus;
  actorId: number;
  actorRole: Role;
}) {
  const { bookingId, nextStatus, actorId, actorRole } = params;

  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { worker: true },
    });

    if (!booking) {
      throw new JobTransitionError('Booking not found.', 404);
    }

    // Worker ownership check: a worker may only update their own assigned jobs
    if (actorRole === Role.WORKER) {
      if (booking.worker.userId !== actorId) {
        throw new JobTransitionError(
          'Forbidden: You can only update jobs assigned to you.',
          403
        );
      }
    } else if (actorRole !== Role.OFFICE) {
      throw new JobTransitionError('Forbidden: Unauthorized role.', 403);
    }

    const check = canTransitionStatus(booking.status, nextStatus, actorRole);
    if (!check.ok) {
      throw new JobTransitionError(check.reason || 'Invalid transition.', 400);
    }

    const updated = await tx.booking.update({
      where: { id: bookingId },
      data: { status: nextStatus },
    });

    const log = await tx.activityLog.create({
      data: {
        bookingId,
        actorId,
        actorRole,
        action: 'STATUS_CHANGED',
        oldValue: booking.status,
        newValue: nextStatus,
      },
    });

    return { booking: updated, log };
  });
}

/**
 * Atomically reassigns a booking to another qualified & free worker (OFFICE only)
 * and records old -> new worker inside the same database transaction.
 */
export async function reassignBookingWorker(params: {
  bookingId: number;
  newWorkerId: number;
  actorId: number;
  actorRole: Role;
}) {
  const { bookingId, newWorkerId, actorId, actorRole } = params;

  if (actorRole !== Role.OFFICE) {
    throw new JobTransitionError('Only Office staff can reassign workers.', 403);
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: {
          worker: { include: { user: { select: { name: true } } } },
        },
      });

      if (!booking) {
        throw new JobTransitionError('Booking not found.', 404);
      }

      if (
        booking.status === BookingStatus.COMPLETED ||
        booking.status === BookingStatus.CANCELLED
      ) {
        throw new JobTransitionError(
          `Cannot reassign a ${booking.status} booking.`,
          400
        );
      }

      if (booking.workerId === newWorkerId) {
        throw new JobTransitionError(
          'This worker is already assigned to this booking.',
          400
        );
      }

      const targetWorker = await tx.workerProfile.findFirst({
        where: {
          id: newWorkerId,
          isActive: true,
          services: { some: { serviceId: booking.serviceId } },
          areas: { some: { areaId: booking.areaId } },
        },
        include: { user: { select: { name: true } } },
      });

      if (!targetWorker) {
        throw new JobTransitionError(
          'Target worker does not cover this service or area.',
          400
        );
      }

      // Check active slot clash before updating
      const clash = await tx.booking.findFirst({
        where: {
          workerId: newWorkerId,
          startTimeUtc: booking.startTimeUtc,
          status: { not: BookingStatus.CANCELLED },
          id: { not: bookingId },
        },
      });

      if (clash) {
        throw new JobTransitionError(
          `Worker clash: ${targetWorker.user.name} already has booking #${clash.id} in this slot.`,
          409
        );
      }

      const updated = await tx.booking.update({
        where: { id: bookingId },
        data: { workerId: newWorkerId },
      });

      const log = await tx.activityLog.create({
        data: {
          bookingId,
          actorId,
          actorRole,
          action: 'WORKER_REASSIGNED',
          oldValue: `${booking.worker.user.name} (ID #${booking.workerId})`,
          newValue: `${targetWorker.user.name} (ID #${targetWorker.id})`,
        },
      });

      return { booking: updated, log };
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      throw new JobTransitionError(
        'Worker clash: Target worker was just booked for this time slot.',
        409
      );
    }
    throw err;
  }
}
