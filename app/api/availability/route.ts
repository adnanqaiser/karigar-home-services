import { NextResponse } from 'next/server';
import { z } from 'zod';
import { BookingStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { TIME_SLOTS, pktSlotToUtc, isPastUtc, formatInPakistanTime } from '@/lib/time';

const availabilityQuerySchema = z.object({
  serviceId: z.coerce.number().int().positive('Please select a valid service.'),
  areaId: z.coerce.number().int().positive('Please select a valid area.'),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format.'),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const parsed = availabilityQuerySchema.safeParse({
    serviceId: searchParams.get('serviceId'),
    areaId: searchParams.get('areaId'),
    date: searchParams.get('date'),
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid search parameters.' },
      { status: 400 }
    );
  }

  const { serviceId, areaId, date } = parsed.data;

  // Find all active workers who offer this service AND cover this area
  const eligibleWorkers = await prisma.workerProfile.findMany({
    where: {
      isActive: true,
      services: { some: { serviceId } },
      areas: { some: { areaId } },
    },
    include: {
      user: { select: { name: true } },
    },
    orderBy: { id: 'asc' },
  });

  if (eligibleWorkers.length === 0) {
    return NextResponse.json({
      date,
      timezone: 'Asia/Karachi (PKT)',
      slots: [],
      message: 'No workers cover this service and area combination.',
    });
  }

  const workerIds = eligibleWorkers.map((w) => w.id);
  const nowUtc = new Date();

  const slots = [];
  for (const slot of TIME_SLOTS) {
    const { startTimeUtc, endTimeUtc } = pktSlotToUtc(date, slot);

    // Past slots cannot be booked
    if (isPastUtc(startTimeUtc, nowUtc)) {
      continue;
    }

    // Find active (non-cancelled) bookings for these workers at this exact UTC slot
    const busyBookings = await prisma.booking.findMany({
      where: {
        workerId: { in: workerIds },
        startTimeUtc,
        status: { not: BookingStatus.CANCELLED },
      },
      select: { workerId: true },
    });

    const busyWorkerIds = new Set(busyBookings.map((b) => b.workerId));
    const freeWorkers = eligibleWorkers
      .filter((w) => !busyWorkerIds.has(w.id))
      .map((w) => ({
        workerId: w.id,
        name: w.user.name,
        hourlyRate: w.hourlyRate,
        rating: w.rating,
      }));

    if (freeWorkers.length > 0) {
      slots.push({
        timeSlot: slot,
        startTimeUtc: startTimeUtc.toISOString(),
        endTimeUtc: endTimeUtc.toISOString(),
        pktDisplay: formatInPakistanTime(startTimeUtc),
        freeWorkers,
      });
    }
  }

  return NextResponse.json({
    date,
    timezone: 'Asia/Karachi (PKT)',
    slots,
  });
}
