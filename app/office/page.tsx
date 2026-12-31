import { redirect } from 'next/navigation';
import { BookingStatus, Prisma, Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/permissions';
import LogoutButton from '@/components/LogoutButton';
import OfficeJobsBoard from '@/components/OfficeJobsBoard';

export default async function OfficeDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireRole([Role.OFFICE]);
  if (!auth.authorized) {
    redirect('/login');
  }

  const sp = await searchParams;
  const q = typeof sp.q === 'string' ? sp.q.trim() : '';
  const status = typeof sp.status === 'string' ? sp.status : '';
  const areaId = Number(typeof sp.areaId === 'string' ? sp.areaId : 0);
  const serviceId = Number(typeof sp.serviceId === 'string' ? sp.serviceId : 0);
  const date = typeof sp.date === 'string' ? sp.date.trim() : '';
  const sort = typeof sp.sort === 'string' ? sp.sort : 'date_desc';
  const page = Math.max(1, Number(typeof sp.page === 'string' ? sp.page : 1));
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

  const [
    workersCount,
    servicesCount,
    areasCount,
    totalBookingsCount,
    filteredCount,
    bookings,
    areas,
    services,
    workers,
  ] = await Promise.all([
    prisma.workerProfile.count(),
    prisma.service.count(),
    prisma.area.count(),
    prisma.booking.count(),
    prisma.booking.count({ where }),
    prisma.booking.findMany({
      where,
      include: {
        service: { select: { name: true } },
        area: { select: { name: true } },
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
    prisma.area.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    prisma.service.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    prisma.workerProfile.findMany({
      where: { isActive: true },
      include: {
        user: { select: { name: true } },
        services: { select: { serviceId: true } },
        areas: { select: { areaId: true } },
      },
      orderBy: { id: 'asc' },
    }),
  ]);

  const serializedBookings = bookings.map((b) => ({
    id: b.id,
    scheduledDate: b.scheduledDate,
    timeSlot: b.timeSlot,
    startTimeUtc: b.startTimeUtc.toISOString(),
    address: b.address,
    status: b.status,
    totalAmount: b.totalAmount,
    serviceId: b.serviceId,
    areaId: b.areaId,
    workerId: b.workerId,
    service: b.service,
    area: b.area,
    customer: b.customer,
    worker: b.worker,
    activityLogs: b.activityLogs.map((l) => ({
      id: l.id,
      action: l.action,
      oldValue: l.oldValue,
      newValue: l.newValue,
      createdAt: l.createdAt.toISOString(),
      actor: l.actor,
    })),
  }));

  const serializedWorkers = workers.map((w) => ({
    id: w.id,
    name: w.user.name,
    serviceIds: w.services.map((s) => s.serviceId),
    areaIds: w.areas.map((a) => a.areaId),
  }));

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-purple-700 bg-purple-50 px-2.5 py-1 rounded-full">
              Role: {auth.user.role}
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-2">
              Office Operations & Audit Control — {auth.user.name}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Server-side search, URL-persisted filters, worker assignment, and immutable activity logs
            </p>
          </div>
          <LogoutButton />
        </header>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200">
            <div className="text-xs text-slate-500 font-semibold">Active Workers</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{workersCount}</div>
          </div>
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200">
            <div className="text-xs text-slate-500 font-semibold">Services</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{servicesCount}</div>
          </div>
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200">
            <div className="text-xs text-slate-500 font-semibold">Areas</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{areasCount}</div>
          </div>
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200">
            <div className="text-xs text-slate-500 font-semibold">Total Bookings</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{totalBookingsCount}</div>
          </div>
        </div>

        <OfficeJobsBoard
          bookings={serializedBookings}
          areas={areas}
          services={services}
          workers={serializedWorkers}
          pagination={{
            page,
            totalPages: Math.max(1, Math.ceil(filteredCount / pageSize)),
            total: filteredCount,
          }}
        />
      </div>
    </div>
  );
}
