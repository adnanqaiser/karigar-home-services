import { NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/permissions';
import { buildJobQueryFromParams } from '@/lib/job-filters';

export async function GET(req: Request) {
  const auth = await requireRole([Role.OFFICE]);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const raw = Object.fromEntries(searchParams.entries());
  const { where, orderBy, page, pageSize, skip, take } = buildJobQueryFromParams(raw);

  const [total, bookings] = await Promise.all([
    prisma.booking.count({ where }),
    prisma.booking.findMany({
      where,
      include: {
        service: true,
        area: true,
        customer: { select: { name: true, phone: true } },
        worker: { include: { user: { select: { name: true } } } },
        activityLogs: {
          include: { actor: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
      orderBy,
      skip,
      take,
    }),
  ]);

  return NextResponse.json({
    bookings,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  });
}
