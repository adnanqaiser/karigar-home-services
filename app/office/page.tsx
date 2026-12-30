import { redirect } from 'next/navigation';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/permissions';
import LogoutButton from '@/components/LogoutButton';

export default async function OfficeDashboardPage() {
  const auth = await requireRole([Role.OFFICE]);
  if (!auth.authorized) {
    redirect('/login');
  }

  const [workersCount, servicesCount, areasCount, bookingsCount, recentBookings] =
    await Promise.all([
      prisma.workerProfile.count(),
      prisma.service.count(),
      prisma.area.count(),
      prisma.booking.count(),
      prisma.booking.findMany({
        take: 15,
        include: {
          service: true,
          area: true,
          customer: { select: { name: true } },
          worker: { include: { user: { select: { name: true } } } },
        },
        orderBy: { id: 'desc' },
      }),
    ]);

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-purple-700 bg-purple-50 px-2.5 py-1 rounded-full">
              Role: {auth.user.role}
            </span>
            <h1 className="text-2xl font-bold text-slate-900 mt-2">
              Office Operations Control — {auth.user.name}
            </h1>
            <p className="text-sm text-slate-500">
              Platform-wide dispatch overview across workers, areas, and bookings
            </p>
          </div>
          <LogoutButton />
        </header>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <div className="text-xs text-slate-500 font-semibold">Workers</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{workersCount}</div>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <div className="text-xs text-slate-500 font-semibold">Services</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{servicesCount}</div>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <div className="text-xs text-slate-500 font-semibold">Areas</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{areasCount}</div>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <div className="text-xs text-slate-500 font-semibold">Total Bookings</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{bookingsCount}</div>
          </div>
        </div>

        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">Recent Platform Bookings</h2>
          <div className="divide-y divide-slate-100">
            {recentBookings.map((b) => (
              <div key={b.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div>
                  <span className="font-semibold text-slate-900">#{b.id} {b.service.name}</span>
                  <div className="text-xs text-slate-500">
                    Customer: {b.customer.name} → Worker: {b.worker.user.name} ({b.area.name})
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-medium text-slate-700">
                    {b.scheduledDate} • {b.timeSlot}
                  </div>
                  <span className="inline-block mt-1 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-purple-50 text-purple-700">
                    {b.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
