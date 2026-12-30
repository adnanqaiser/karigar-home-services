import { redirect } from 'next/navigation';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/permissions';
import LogoutButton from '@/components/LogoutButton';

export default async function CustomerDashboardPage() {
  const auth = await requireRole([Role.CUSTOMER]);
  if (!auth.authorized) {
    redirect('/login');
  }

  const [bookings, services] = await Promise.all([
    prisma.booking.findMany({
      where: { customerId: auth.user.userId },
      include: {
        service: true,
        area: true,
        worker: { include: { user: { select: { name: true } } } },
      },
      orderBy: { scheduledDate: 'asc' },
    }),
    prisma.service.findMany({ orderBy: { name: 'asc' } }),
  ]);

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
              Your personal home service bookings and available catalog
            </p>
          </div>
          <LogoutButton />
        </header>

        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">
            My Bookings ({bookings.length})
          </h2>
          <div className="divide-y divide-slate-100">
            {bookings.map((b) => (
              <div key={b.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900">{b.service.name}</div>
                  <div className="text-xs text-slate-500">
                    Technician: {b.worker.user.name} • Area: {b.area.name}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-semibold text-slate-800">
                    {b.scheduledDate} at {b.timeSlot}
                  </div>
                  <span className="inline-block mt-1 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-slate-100 text-slate-700">
                    {b.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
          <h2 className="text-lg font-bold text-slate-900">
            Available Services ({services.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {services.map((s) => (
              <div key={s.id} className="p-3.5 border border-slate-200 rounded-xl">
                <div className="font-semibold text-slate-900 text-sm">{s.name}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {s.category} • Starting at Rs. {s.basePrice}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
