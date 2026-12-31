import { redirect } from 'next/navigation';
import { Role } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/permissions';
import LogoutButton from '@/components/LogoutButton';
import WorkerJobsList from '@/components/WorkerJobsList';

export default async function WorkerDashboardPage() {
  const auth = await requireRole([Role.WORKER]);
  if (!auth.authorized) {
    redirect('/login');
  }

  const profile = await prisma.workerProfile.findUnique({
    where: { userId: auth.user.userId },
  });

  const jobs = profile
    ? await prisma.booking.findMany({
        where: { workerId: profile.id },
        include: {
          service: { select: { name: true } },
          area: { select: { name: true } },
          customer: { select: { name: true, phone: true } },
        },
        orderBy: { startTimeUtc: 'asc' },
      })
    : [];

  const serializedJobs = jobs.map((j) => ({
    id: j.id,
    scheduledDate: j.scheduledDate,
    timeSlot: j.timeSlot,
    startTimeUtc: j.startTimeUtc.toISOString(),
    address: j.address,
    notes: j.notes,
    status: j.status,
    totalAmount: j.totalAmount,
    service: j.service,
    area: j.area,
    customer: j.customer,
  }));

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="max-w-3xl mx-auto space-y-5">
        <header className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full">
              Role: {auth.user.role}
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-2">
              My Field Jobs — {auth.user.name}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Showing only jobs assigned to you ({serializedJobs.length} total)
            </p>
          </div>
          <LogoutButton />
        </header>

        <WorkerJobsList jobs={serializedJobs} />
      </div>
    </div>
  );
}
