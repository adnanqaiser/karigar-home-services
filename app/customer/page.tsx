import { redirect } from 'next/navigation';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/permissions';
import LogoutButton from '@/components/LogoutButton';
import CustomerBookingPortal from '@/components/CustomerBookingPortal';

export default async function CustomerDashboardPage() {
  const auth = await requireRole([Role.CUSTOMER]);
  if (!auth.authorized) {
    redirect('/login');
  }

  const [bookings, services, areas] = await Promise.all([
    prisma.booking.findMany({
      where: { customerId: auth.user.userId },
      include: {
        service: { select: { name: true } },
        area: { select: { name: true } },
        worker: { include: { user: { select: { name: true } } } },
      },
      orderBy: { startTimeUtc: 'asc' },
    }),
    prisma.service.findMany({
      select: { id: true, name: true, category: true, basePrice: true },
      orderBy: { name: 'asc' },
    }),
    prisma.area.findMany({
      select: { id: true, name: true, city: true },
      orderBy: { name: 'asc' },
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
    service: b.service,
    area: b.area,
    worker: b.worker,
  }));

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
              Role: {auth.user.role}
            </span>
            <h1 className="text-2xl font-bold text-slate-900 mt-2">
              Customer Portal — {auth.user.name}
            </h1>
            <p className="text-sm text-slate-500">
              Select service, area, date, and free PKT time slot with database-level double-booking lock
            </p>
          </div>
          <LogoutButton />
        </header>

        <CustomerBookingPortal
          services={services}
          areas={areas}
          initialBookings={serializedBookings}
        />
      </div>
    </div>
  );
}
