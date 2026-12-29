import { NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/permissions';

export async function GET() {
  const auth = await requireRole([Role.WORKER]);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const profile = await prisma.workerProfile.findUnique({
    where: { userId: auth.user.userId },
  });

  if (!profile) {
    return NextResponse.json({ error: 'Worker profile not found.' }, { status: 404 });
  }

  const jobs = await prisma.booking.findMany({
    where: { workerId: profile.id },
    include: {
      service: true,
      area: true,
      customer: { select: { name: true, phone: true } },
    },
    orderBy: { scheduledDate: 'asc' },
  });

  return NextResponse.json({ role: auth.user.role, profile, jobs });
}
