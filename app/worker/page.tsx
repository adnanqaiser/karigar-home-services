import { redirect } from 'next/navigation';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/permissions';
import LogoutButton from '@/components/LogoutButton';

export default async function WorkerDashboardPage() {
  const auth = await requireRole([Role.WORKER]);
  if (!auth.authorized) {
    redirect('/login');
  }

  const profile = await prisma.workerProfile.findUnique({
    where: { userId: auth.user.userId },
    include: {
      services: { include: { service: true } },
      areas: { include: { area: true } },
    },
  });

  const jobs = profile
    ? await prisma.booking.findMany({
        where: { workerId: profile.id },
        include: {
          service: true,
          area: true,
          customer: { select: { name: true, phone: true } },
        },
        orderBy: { scheduledDate: 'asc' },
      })
    : [];

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full">
              Role: {auth.user.role}
            </span>
            <h1 className="text-2xl font-bold text-slate-900 mt-2">
              Worker Schedule — {auth.user.name}
            </h1>
            <p className="text-sm text-slate-500">
              Assigned non-overlapping field jobs and service zones
            </p>
          </div>
          <LogoutButton />
        </header>

        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">
            Assigned Jobs ({jobs.length})
          </h2>
          <div className="divide-y divide-slate-100">
            {jobs.map((job) => (
              <div key={job.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900">{job.service.name}</div>
                  <div className="text-xs text-slate-500">
                    Customer: {job.customer.name} • Address: {job.address}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-semibold text-slate-800">
                    {job.scheduledDate} • {job.timeSlot}
                  </div>
                  <span className="inline-block mt-1 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-blue-50 text-blue-700">
                    {job.status}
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
