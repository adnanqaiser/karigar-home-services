import { BookingStatus, Prisma, Role } from '@prisma/client';
import { prisma } from './prisma';

export class JobTransitionError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const ALLOWED_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  PENDING: [BookingStatus.CONFIRMED, BookingStatus.CANCELLED],
  CONFIRMED: [BookingStatus.IN_PROGRESS, BookingStatus.CANCELLED],
  IN_PROGRESS: [BookingStatus.COMPLETED],
  COMPLETED: [],
  CANCELLED: [],
};

export function canTransitionStatus(params: {
  from: BookingStatus;
  to: BookingStatus;
  role: Role;
  actorId: number;
  assignedWorkerUserId: number;
}): { ok: boolean; status?: number; reason?: string } {
  const { from, to, role, actorId, assignedWorkerUserId } = params;

  if (role === Role.WORKER) {
    if (assignedWorkerUserId !== actorId) {
      return {
        ok: false,
        status: 403,
        reason: 'Forbidden: You can only update jobs assigned to you.',
      };
    }
  } else if (role !== Role.OFFICE) {
    return {
      ok: false,
      status: 403,
      reason: 'Forbidden: Unauthorized role.',
    };
  }

  if (from === to) {
    return { ok: false, status: 400, reason: `Job is already in '${from}' status.` };
  }

  const allowedNext = ALLOWED_TRANSITIONS[from] || [];
  if (!allowedNext.includes(to)) {
    return {
      ok: false,
      status: 400,
      reason: `Invalid status transition from '${from}' to '${to}'.`,
    };
  }

  if (role === Role.WORKER && to === BookingStatus.CANCELLED) {
    return {
      ok: false,
      status: 400,
      reason: 'Workers cannot cancel bookings. Please contact Office staff.',
    };
  }

  return { ok: true };
}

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

    const check = canTransitionStatus({
      from: booking.status,
      to: nextStatus,
      role: actorRole,
      actorId,
      assignedWorkerUserId: booking.worker.userId,
    });

    if (!check.ok) {
      throw new JobTransitionError(
        check.reason || 'Invalid transition.',
        check.status || 400
      );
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

  let targetWorkerName = `Worker #${newWorkerId}`;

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
        booking.status === BookingStatus.IN_PROGRESS ||
        booking.status === BookingStatus.COMPLETED ||
        booking.status === BookingStatus.CANCELLED
      ) {
        throw new JobTransitionError(
          `Cannot reassign a job that is already ${booking.status}.`,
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


      targetWorkerName = targetWorker.user.name;

      // Database partial unique index (Booking_active_worker_start_idx) enforces slot exclusivity
      // atomically—any concurrent collision throws P2002 and rolls back both the update and log.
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
        `Worker clash: ${targetWorkerName} is already booked in this time slot.`,
        409
      );
    }
    throw err;
  }
}

