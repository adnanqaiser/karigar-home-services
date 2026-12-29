import { NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/permissions';

export async function GET() {
  const auth = await requireRole([Role.CUSTOMER]);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const bookings = await prisma.booking.findMany({
    where: { customerId: auth.user.userId },
    include: {
      service: true,
      area: true,
      worker: { include: { user: { select: { name: true, phone: true } } } },
    },
    orderBy: { scheduledDate: 'asc' },
  });

  return NextResponse.json({ role: auth.user.role, bookings });
}
