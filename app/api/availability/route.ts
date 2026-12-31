import { NextResponse } from 'next/server';
import { BookingStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import {
  TIME_SLOTS,
  pktSlotToUtc,
  isPastUtc,
  formatInPakistanTime,
} from '@/lib/time';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const serviceId = Number(searchParams.get('serviceId'));
  const areaId = Number(searchParams.get('areaId'));
  const date = searchParams.get('date') || '';

  if (!serviceId || !areaId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json(
      { error: 'Valid serviceId, areaId, and date (YYYY-MM-DD) are required.' },
      { status: 400 }
    );
  }

  const eligibleWorkers = await prisma.workerProfile.findMany({
    where: {
      isActive: true,
      services: { some: { serviceId } },
      areas: { some: { areaId } },
    },
    include: {
      user: { select: { name: true } },
    },
  });

  if (eligibleWorkers.length === 0) {
    return NextResponse.json({ date, timezone: 'Asia/Karachi', slots: [] });
  }

  // Pre-compute all future slot UTC windows for the requested PKT date
  const futureSlots = TIME_SLOTS.map((slot) => {
    const { startTimeUtc, endTimeUtc } = pktSlotToUtc(date, slot);
    return { slot, startTimeUtc, endTimeUtc };
  }).filter((s) => !isPastUtc(s.startTimeUtc));

  if (futureSlots.length === 0) {
    return NextResponse.json({ date, timezone: 'Asia/Karachi', slots: [] });
  }

  // Single batched query for all busy bookings across all future slots (no query-in-a-loop)
  const busyBookings = await prisma.booking.findMany({
    where: {
      workerId: { in: eligibleWorkers.map((w) => w.id) },
      startTimeUtc: { in: futureSlots.map((s) => s.startTimeUtc) },
      status: { not: BookingStatus.CANCELLED },
    },
    select: { workerId: true, startTimeUtc: true },
  });

  const busyKeys = new Set(
    busyBookings.map((b) => `${b.workerId}:${b.startTimeUtc.toISOString()}`)
  );

  const slots = [];
  for (const { slot, startTimeUtc, endTimeUtc } of futureSlots) {
    const startIso = startTimeUtc.toISOString();
    const freeWorkers = eligibleWorkers
      .filter((w) => !busyKeys.has(`${w.id}:${startIso}`))
      .map((w) => ({
        workerId: w.id,
        name: w.user.name,
        hourlyRate: w.hourlyRate,
        rating: w.rating,
      }));

    if (freeWorkers.length > 0) {
      slots.push({
        timeSlot: slot,
        startTimeUtc: startIso,
        endTimeUtc: endTimeUtc.toISOString(),
        pktDisplay: formatInPakistanTime(startTimeUtc),
        freeWorkers,
      });
    }
  }

  return NextResponse.json({
    date,
    timezone: 'Asia/Karachi',
    slots,
  });
}
