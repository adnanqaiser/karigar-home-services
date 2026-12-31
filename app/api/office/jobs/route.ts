import { NextResponse } from 'next/server';
import { BookingStatus, Prisma, Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/permissions';

export async function GET(req: Request) {
  const auth = await requireRole([Role.OFFICE]);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') || '').trim();
  const status = searchParams.get('status') || '';
  const areaId = Number(searchParams.get('areaId') || 0);
  const serviceId = Number(searchParams.get('serviceId') || 0);
  const date = (searchParams.get('date') || '').trim();
  const sort = searchParams.get('sort') || 'date_desc';
  const page = Math.max(1, Number(searchParams.get('page') || 1));
  const pageSize = 10;

  const where: Prisma.BookingWhereInput = {};
  if (status && Object.values(BookingStatus).includes(status as BookingStatus)) {
    where.status = status as BookingStatus;
  }
  if (areaId > 0) where.areaId = areaId;
  if (serviceId > 0) where.serviceId = serviceId;
  if (date) where.scheduledDate = date;
  if (q) {
    where.OR = [
      { address: { contains: q, mode: 'insensitive' } },
      { customer: { name: { contains: q, mode: 'insensitive' } } },
      { worker: { user: { name: { contains: q, mode: 'insensitive' } } } },
      { service: { name: { contains: q, mode: 'insensitive' } } },
    ];
  }

  const orderBy: Prisma.BookingOrderByWithRelationInput =
    sort === 'date_asc'
      ? { startTimeUtc: 'asc' }
      : sort === 'amount_desc'
      ? { totalAmount: 'desc' }
      : { startTimeUtc: 'desc' };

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
      skip: (page - 1) * pageSize,
      take: pageSize,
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
