'use client';

import { useState } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { formatInPakistanTime } from '@/lib/time';

interface LogEntry {
  id: number;
  action: string;
  oldValue: string | null;
  newValue: string | null;
  createdAt: string;
  actor: { name: string };
}

interface OfficeBooking {
  id: number;
  scheduledDate: string;
  timeSlot: string;
  startTimeUtc: string;
  address: string;
  status: string;
  totalAmount: number;
  serviceId: number;
  areaId: number;
  workerId: number;
  service: { name: string };
  area: { name: string };
  customer: { name: string; phone: string | null };
  worker: { id: number; user: { name: string } };
  activityLogs: LogEntry[];
}

interface FilterOption {
  id: number;
  name: string;
}

interface WorkerOption {
  id: number;
  name: string;
  serviceIds: number[];
  areaIds: number[];
}

export default function OfficeJobsBoard({
  bookings,
  areas,
  services,
  workers,
  pagination,
}: {
  bookings: OfficeBooking[];
  areas: FilterOption[];
  services: FilterOption[];
  workers: WorkerOption[];
  pagination: { page: number; totalPages: number; total: number };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [q, setQ] = useState(searchParams.get('q') || '');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [areaId, setAreaId] = useState(searchParams.get('areaId') || '');
  const [serviceId, setServiceId] = useState(searchParams.get('serviceId') || '');
  const [date, setDate] = useState(searchParams.get('date') || '');
  const [sort, setSort] = useState(searchParams.get('sort') || 'date_desc');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  function pushFilters(overrides: Record<string, string> = {}) {
    const params = new URLSearchParams();
    const next = { q, status, areaId, serviceId, date, sort, page: '1', ...overrides };
    Object.entries(next).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    router.push(`${pathname}?${params.toString()}`);
  }

  async function handleAction(bookingId: number, payload: Record<string, unknown>) {
    setFeedback(null);
    setBusyId(bookingId);
    try {
      const res = await fetch(`/api/jobs/${bookingId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Action refused by server.' });
      } else {
        setFeedback({ type: 'ok', text: `Booking #${bookingId} updated and logged.` });
        router.refresh();
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error updating booking.' });
    } finally {
      setBusyId(null);
    }
  }
  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`p-4 rounded-xl text-sm font-medium border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <input
            type="text"
            placeholder="Search customer, worker, address..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-xl text-xs text-slate-900"
          />

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-xl text-xs text-slate-900 bg-white"
          >
            <option value="">All Statuses</option>
            <option value="PENDING">PENDING</option>
            <option value="CONFIRMED">CONFIRMED</option>
            <option value="IN_PROGRESS">IN_PROGRESS</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>

          <select
            value={areaId}
            onChange={(e) => setAreaId(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-xl text-xs text-slate-900 bg-white"
          >
            <option value="">All Areas</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <select
            value={serviceId}
            onChange={(e) => setServiceId(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-xl text-xs text-slate-900 bg-white"
          >
            <option value="">All Services</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-xl text-xs text-slate-900"
          />

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-xl text-xs text-slate-900 bg-white"
          >
            <option value="date_desc">Sort: Newest Slot</option>
            <option value="date_asc">Sort: Earliest Slot</option>
            <option value="amount_desc">Sort: Highest Price</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => pushFilters()}
            className="px-4 py-2 bg-purple-600 text-white rounded-xl text-xs font-semibold hover:bg-purple-700"
          >
            Apply Filters (URL Sync)
          </button>
          <button
            type="button"
            onClick={() => {
              setQ('');
              setStatus('');
              setAreaId('');
              setServiceId('');
              setDate('');
              setSort('date_desc');
              router.push(pathname);
            }}
            className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-200"
          >
            Reset
          </button>
        </div>
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            Filtered Jobs ({pagination.total} total)
          </h2>
          <span className="text-xs text-slate-500">
            Page {pagination.page} of {pagination.totalPages}
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {bookings.map((b) => {
            const eligibleWorkers = workers.filter(
              (w) => w.serviceIds.includes(b.serviceId) && w.areaIds.includes(b.areaId)
            );
            const isLocked = b.status === 'COMPLETED' || b.status === 'CANCELLED';

            return (
              <div key={b.id} className="py-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="font-bold text-slate-900 text-sm">
                      #{b.id} · {b.service.name} (Rs. {b.totalAmount})
                    </div>
                    <div className="text-xs text-slate-600">
                      Customer: <strong>{b.customer.name}</strong> • Area: {b.area.name} • {b.address}
                    </div>
                    <div className="text-xs font-medium text-emerald-700">
                      {formatInPakistanTime(b.startTimeUtc)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-purple-50 text-purple-700">
                      {b.status}
                    </span>

                    {!isLocked && (
                      <>
                        <select
                          disabled={busyId === b.id}
                          value={b.workerId}
                          onChange={(e) =>
                            handleAction(b.id, {
                              action: 'REASSIGN',
                              workerId: Number(e.target.value),
                            })
                          }
                          className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900 bg-white"
                        >
                          {eligibleWorkers.map((w) => (
                            <option key={w.id} value={w.id}>
                              Worker: {w.name}
                            </option>
                          ))}
                        </select>

                        {b.status === 'PENDING' && (
                          <button
                            type="button"
                            disabled={busyId === b.id}
                            onClick={() =>
                              handleAction(b.id, { action: 'STATUS', status: 'CONFIRMED' })
                            }
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700"
                          >
                            Confirm
                          </button>
                        )}

                        {b.status === 'CONFIRMED' && (
                          <button
                            type="button"
                            disabled={busyId === b.id}
                            onClick={() =>
                              handleAction(b.id, { action: 'STATUS', status: 'IN_PROGRESS' })
                            }
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 text-white hover:bg-amber-700"
                          >
                            Start Job
                          </button>
                        )}

                        {b.status === 'IN_PROGRESS' && (
                          <button
                            type="button"
                            disabled={busyId === b.id}
                            onClick={() =>
                              handleAction(b.id, { action: 'STATUS', status: 'COMPLETED' })
                            }
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
                          >
                            Complete
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() =>
                            handleAction(b.id, { action: 'STATUS', status: 'CANCELLED' })
                          }
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100"
                        >
                          Cancel
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {b.activityLogs.length > 0 && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1">
                    <div className="text-[11px] font-bold uppercase text-slate-500">
                      Activity Audit Log
                    </div>
                    {b.activityLogs.map((log) => (
                      <div key={log.id} className="text-xs text-slate-700">
                        <strong>{log.actor.name}</strong> ({log.action}):{' '}
                        <span className="text-slate-500">{log.oldValue}</span> →{' '}
                        <span className="font-semibold text-slate-900">{log.newValue}</span> •{' '}
                        <span className="text-[11px] text-slate-400">
                          {formatInPakistanTime(log.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
          <button
            type="button"
            disabled={pagination.page <= 1}
            onClick={() => pushFilters({ page: String(pagination.page - 1) })}
            className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-300 disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-xs text-slate-500">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <button
            type="button"
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => pushFilters({ page: String(pagination.page + 1) })}
            className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-300 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </section>
    </div>
  );
}

        