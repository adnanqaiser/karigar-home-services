'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { TIME_SLOTS, formatInPakistanTime } from '@/lib/time';

interface ServiceItem {
  id: number;
  name: string;
  category: string;
  basePrice: number;
}

interface AreaItem {
  id: number;
  name: string;
  city: string;
}

interface FreeSlotOption {
  timeSlot: string;
  startTimeUtc: string;
  endTimeUtc: string;
  pktDisplay: string;
  freeWorkers: {
    workerId: number;
    name: string;
    hourlyRate: number;
    rating: number;
  }[];
}

interface BookingItem {
  id: number;
  scheduledDate: string;
  timeSlot: string;
  startTimeUtc: string;
  address: string;
  status: string;
  totalAmount: number;
  service: { name: string };
  area: { name: string };
  worker: { user: { name: string } };
}

export default function CustomerBookingPortal({
  services,
  areas,
  initialBookings,
}: {
  services: ServiceItem[];
  areas: AreaItem[];
  initialBookings: BookingItem[];
}) {
  const router = useRouter();
  const [serviceId, setServiceId] = useState<number>(services[0]?.id ?? 0);
  const [areaId, setAreaId] = useState<number>(areas[0]?.id ?? 0);
  const [date, setDate] = useState<string>('2027-01-06');
  const [slots, setSlots] = useState<FreeSlotOption[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [selectedWorkerId, setSelectedWorkerId] = useState<number>(0);
  const [address, setAddress] = useState<string>('House #42, Street 7, Sector F-7/2');
  const [notes, setNotes] = useState<string>('');
  const [loadingSlots, setLoadingSlots] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [movingBookingId, setMovingBookingId] = useState<number | null>(null);
  const [moveDate, setMoveDate] = useState<string>('2027-01-07');
  const [moveSlot, setMoveSlot] = useState<string>(TIME_SLOTS[0]);

  useEffect(() => {
    if (!serviceId || !areaId || !date) return;
    let active = true;
    setLoadingSlots(true);
    setSelectedSlot('');
    setSelectedWorkerId(0);

    fetch(`/api/availability?serviceId=${serviceId}&areaId=${areaId}&date=${date}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        const available: FreeSlotOption[] = data.slots || [];
        setSlots(available);
        if (available.length > 0) {
          setSelectedSlot(available[0].timeSlot);
          setSelectedWorkerId(available[0].freeWorkers[0]?.workerId ?? 0);
        }
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });

    return () => {
      active = false;
    };
  }, [serviceId, areaId, date]);

  const activeSlotObj = slots.find((s) => s.timeSlot === selectedSlot);

  async function handleBook(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceId,
          areaId,
          workerId: selectedWorkerId,
          scheduledDate: date,
          timeSlot: selectedSlot,
          address,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Booking failed.' });
      } else {
        setFeedback({
          type: 'ok',
          text: `Booking confirmed for ${date} at ${selectedSlot} (Pakistan Time)!`,
        });
        router.refresh();
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error while booking slot.' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel(bookingId: number) {
    setFeedback(null);
    const res = await fetch(`/api/bookings/${bookingId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'CANCEL' }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'err', text: data.error || 'Could not cancel booking.' });
    } else {
      setFeedback({ type: 'ok', text: 'Booking cancelled and time slot released!' });
      router.refresh();
    }
  }

  async function handleMoveSubmit(bookingId: number) {
    setFeedback(null);
    const res = await fetch(`/api/bookings/${bookingId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'RESCHEDULE',
        scheduledDate: moveDate,
        timeSlot: moveSlot,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'err', text: data.error || 'Could not reschedule booking.' });
    } else {
      setFeedback({
        type: 'ok',
        text: `Booking moved to ${moveDate} at ${moveSlot} PKT — old slot freed!`,
      });
      setMovingBookingId(null);
      router.refresh();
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

      <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Book a Verified Karigar (4-Step Live Availability)
          </h2>
          <p className="text-xs text-slate-500">
            All slots are stored in UTC and displayed in Pakistan Standard Time (Asia/Karachi, PKT).
          </p>
        </div>

        <form onSubmit={handleBook} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Step 1 · Select Service
              </label>
              <select
                value={serviceId}
                onChange={(e) => setServiceId(Number(e.target.value))}
                className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 bg-white"
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (Rs. {s.basePrice})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Step 2 · Select Area
              </label>
              <select
                value={areaId}
                onChange={(e) => setAreaId(Number(e.target.value))}
                className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 bg-white"
              >
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.city})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Step 3 · Choose Date (PKT)
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-600 mb-2">
              Available Time Slots (Only Genuinely Free Slots Shown)
            </label>
            {loadingSlots ? (
              <p className="text-xs text-slate-500">Checking real-time worker availability...</p>
            ) : slots.length === 0 ? (
              <p className="text-xs text-rose-600 font-medium">
                No free slots available for this date/area (or date is in the past). Try another date!
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {slots.map((slot) => (
                  <button
                    key={slot.timeSlot}
                    type="button"
                    onClick={() => {
                      setSelectedSlot(slot.timeSlot);
                      setSelectedWorkerId(slot.freeWorkers[0]?.workerId ?? 0);
                    }}
                    className={`p-3 rounded-xl border text-left transition ${
                      selectedSlot === slot.timeSlot
                        ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-sm font-bold">{slot.timeSlot} PKT</div>
                    <div className="text-[11px] text-slate-500">
                      {slot.freeWorkers.length} worker(s) free
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {activeSlotObj && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                  Step 4 · Choose Available Worker
                </label>
                <select
                  value={selectedWorkerId}
                  onChange={(e) => setSelectedWorkerId(Number(e.target.value))}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 bg-white"
                >
                  {activeSlotObj.freeWorkers.map((w) => (
                    <option key={w.workerId} value={w.workerId}>
                      {w.name} (Rating {w.rating}★)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                  Street Address
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Gate code or issue details"
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !selectedSlot || !selectedWorkerId}
            className="px-6 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 transition"
          >
            {submitting ? 'Confirming Slot...' : 'Confirm Booking'}
          </button>
        </form>
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <h2 className="text-lg font-bold text-slate-900">
          My Bookings ({initialBookings.length})
        </h2>
        <div className="divide-y divide-slate-100">
          {initialBookings.map((b) => (
            <div key={b.id} className="py-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900">{b.service.name}</div>
                  <div className="text-xs text-slate-500">
                    Technician: {b.worker.user.name} • Area: {b.area.name} • {b.address}
                  </div>
                  <div className="text-xs font-semibold text-emerald-700 mt-1">
                    Scheduled (Pakistan Time): {formatInPakistanTime(b.startTimeUtc)}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-1 text-xs font-semibold rounded-full ${
                      b.status === 'CANCELLED'
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {b.status}
                  </span>

                  {b.status !== 'CANCELLED' && b.status !== 'COMPLETED' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMovingBookingId(movingBookingId === b.id ? null : b.id);
                          setMoveDate(b.scheduledDate);
                          setMoveSlot(b.timeSlot);
                        }}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100"
                      >
                        Move Slot
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancel(b.id)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </div>

              {movingBookingId === b.id && (
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex flex-wrap items-end gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      New Date (PKT)
                    </label>
                    <input
                      type="date"
                      value={moveDate}
                      onChange={(e) => setMoveDate(e.target.value)}
                      className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      New Slot
                    </label>
                    <select
                      value={moveSlot}
                      onChange={(e) => setMoveSlot(e.target.value)}
                      className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900 bg-white"
                    >
                      {TIME_SLOTS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleMoveSubmit(b.id)}
                    className="px-4 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700"
                  >
                    Save New Slot
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
