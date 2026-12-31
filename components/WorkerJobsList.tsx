'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatInPakistanTime } from '@/lib/time';

interface WorkerJob {
  id: number;
  scheduledDate: string;
  timeSlot: string;
  startTimeUtc: string;
  address: string;
  notes: string | null;
  status: string;
  totalAmount: number;
  service: { name: string };
  area: { name: string };
  customer: { name: string; phone: string | null };
}

export default function WorkerJobsList({ jobs }: { jobs: WorkerJob[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  async function advanceJob(bookingId: number, nextStatus: string) {
    setFeedback(null);
    setBusyId(bookingId);
    try {
      const res = await fetch(`/api/jobs/${bookingId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'STATUS', status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Could not update job status.' });
      } else {
        setFeedback({ type: 'ok', text: `Job #${bookingId} moved to ${nextStatus}.` });
        router.refresh();
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error updating job.' });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-xs sm:text-sm font-medium border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {jobs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-sm text-slate-500">
          No jobs assigned to your profile yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {jobs.map((job) => (
            <div
              key={job.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-400">Job #{job.id}</div>
                  <h3 className="text-base font-bold text-slate-900">{job.service.name}</h3>
                </div>
                <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-blue-50 text-blue-700">
                  {job.status}
                </span>
              </div>

              <div className="space-y-1 text-xs sm:text-sm text-slate-600">
                <div>
                  <strong>Customer:</strong> {job.customer.name}{' '}
                  {job.customer.phone ? `(${job.customer.phone})` : ''}
                </div>
                <div>
                  <strong>Area:</strong> {job.area.name} — {job.address}
                </div>
                <div className="font-semibold text-emerald-700">
                  {formatInPakistanTime(job.startTimeUtc)}
                </div>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row gap-2">
                {job.status === 'PENDING' && (
                  <button
                    type="button"
                    disabled={busyId === job.id}
                    onClick={() => advanceJob(job.id, 'CONFIRMED')}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700"
                  >
                    Accept & Confirm Job
                  </button>
                )}

                {job.status === 'CONFIRMED' && (
                  <button
                    type="button"
                    disabled={busyId === job.id}
                    onClick={() => advanceJob(job.id, 'IN_PROGRESS')}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-semibold bg-amber-600 text-white hover:bg-amber-700"
                  >
                    Start Job (In Progress)
                  </button>
                )}

                {job.status === 'IN_PROGRESS' && (
                  <button
                    type="button"
                    disabled={busyId === job.id}
                    onClick={() => advanceJob(job.id, 'COMPLETED')}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    Mark Job Completed
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
