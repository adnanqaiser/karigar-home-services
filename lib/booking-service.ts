import { z } from 'zod';
import { BookingStatus, Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { TIME_SLOTS, pktSlotToUtc, isPastUtc } from './time';

export class BookingConflictError extends Error {
  status: number;
  constructor(message: string, status = 409) {
    super(message);
    this.status = status;
  }
}

export const createBookingSchema = z.object({
  serviceId: z.number().int().positive('Service is required.'),
  areaId: z.number().int().positive('Area is required.'),
  workerId: z.number().int().positive('Worker is required.'),
  scheduledDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format.'),
  timeSlot: z.enum(TIME_SLOTS, { message: 'Invalid time slot selected.' }),
  address: z.string().min(5, 'Please enter a valid street address.'),
  notes: z.string().max(300).optional(),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export async function createProtectedBooking(
  customerId: number,
  rawInput: unknown
) {
  const parsed = createBookingSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new BookingConflictError(
      parsed.error.issues[0]?.message || 'Invalid booking input.',
      400
    );
  }

  const { serviceId, areaId, workerId, scheduledDate, timeSlot, address, notes } =
    parsed.data;

  const { startTimeUtc, endTimeUtc } = pktSlotToUtc(scheduledDate, timeSlot);
  if (isPastUtc(startTimeUtc)) {
    throw new BookingConflictError('Past dates or slots cannot be booked.', 400);
  }

  const [service, worker] = await Promise.all([
    prisma.service.findUnique({ where: { id: serviceId } }),
    prisma.workerProfile.findFirst({
      where: {
        id: workerId,
        isActive: true,
        services: { some: { serviceId } },
        areas: { some: { areaId } },
      },
    }),
  ]);

  if (!service) {
    throw new BookingConflictError('Selected service does not exist.', 404);
  }
  if (!worker) {
    throw new BookingConflictError(
      'Selected worker is not available for this service and area.',
      400
    );
  }

  try {
    // Database partial unique index on (workerId, startTimeUtc) WHERE status != 'CANCELLED'
    // guarantees only ONE concurrent request succeeds; any race-condition loser hits P2002.
    const booking = await prisma.booking.create({
      data: {
        customerId,
        workerId,
        serviceId,
        areaId,
        scheduledDate,
        timeSlot,
        startTimeUtc,
        endTimeUtc,
        address,
        notes: notes || null,
        status: BookingStatus.PENDING,
        totalAmount: service.basePrice,
      },
      include: {
        service: true,
        area: true,
        worker: { include: { user: { select: { name: true } } } },
      },
    });

    return booking;
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      throw new BookingConflictError(
        'This time slot was just booked by another customer. Please choose another slot or worker.',
        409
      );
    }
    throw err;
  }
}

export async function cancelCustomerBooking(bookingId: number, customerId: number) {
  const existing = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!existing || existing.customerId !== customerId) {
    throw new BookingConflictError('Booking not found.', 404);
  }
  if (existing.status === BookingStatus.CANCELLED) {
    throw new BookingConflictError('Booking is already cancelled.', 400);
  }

  // Setting status = CANCELLED releases the partial unique index slot immediately
  return prisma.booking.update({
    where: { id: bookingId },
    data: { status: BookingStatus.CANCELLED },
  });
}

export const rescheduleSchema = z.object({
  scheduledDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format.'),
  timeSlot: z.enum(TIME_SLOTS, { message: 'Invalid time slot selected.' }),
  workerId: z.number().int().positive().optional(),
});

export async function rescheduleCustomerBooking(
  bookingId: number,
  customerId: number,
  rawInput: unknown
) {
  const parsed = rescheduleSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new BookingConflictError(
      parsed.error.issues[0]?.message || 'Invalid reschedule input.',
      400
    );
  }

  const existing = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!existing || existing.customerId !== customerId) {
    throw new BookingConflictError('Booking not found.', 404);
  }
  if (existing.status === BookingStatus.CANCELLED) {
    throw new BookingConflictError('Cannot reschedule a cancelled booking.', 400);
  }

  const targetWorkerId = parsed.data.workerId ?? existing.workerId;
  const { startTimeUtc, endTimeUtc } = pktSlotToUtc(
    parsed.data.scheduledDate,
    parsed.data.timeSlot
  );

  if (isPastUtc(startTimeUtc)) {
    throw new BookingConflictError('Past dates or slots cannot be booked.', 400);
  }

  try {
    // Updating startTimeUtc moves the booking atomically, freeing the old slot
    // while enforcing the partial unique index on the new target slot.
    return await prisma.booking.update({
      where: { id: bookingId },
      data: {
        workerId: targetWorkerId,
        scheduledDate: parsed.data.scheduledDate,
        timeSlot: parsed.data.timeSlot,
        startTimeUtc,
        endTimeUtc,
        status: BookingStatus.CONFIRMED,
      },
      include: {
        service: true,
        area: true,
        worker: { include: { user: { select: { name: true } } } },
      },
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      throw new BookingConflictError(
        'Target slot is already booked for this worker.',
        409
      );
    }
    throw err;
  }
}
