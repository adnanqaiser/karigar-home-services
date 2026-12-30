export const TIME_SLOTS = ['09:00 AM', '11:30 AM', '02:30 PM', '05:00 PM'] as const;
export type TimeSlot = (typeof TIME_SLOTS)[number];

const SLOT_HOURS_PKT: Record<TimeSlot, { hour: number; minute: number }> = {
  '09:00 AM': { hour: 9, minute: 0 },
  '11:30 AM': { hour: 11, minute: 30 },
  '02:30 PM': { hour: 14, minute: 30 },
  '05:00 PM': { hour: 17, minute: 0 },
};

/**
 * Converts a YYYY-MM-DD date string and a PKT (UTC+5) slot label into UTC start/end Date objects.
 */
export function pktSlotToUtc(dateStr: string, timeSlot: TimeSlot): {
  startTimeUtc: Date;
  endTimeUtc: Date;
} {
  const [year, month, day] = dateStr.split('-').map(Number);
  const { hour, minute } = SLOT_HOURS_PKT[timeSlot];
  // PKT is always UTC+5 (no daylight saving)
  const startTimeUtc = new Date(Date.UTC(year, month - 1, day, hour - 5, minute, 0, 0));
  const endTimeUtc = new Date(startTimeUtc.getTime() + 2 * 60 * 60 * 1000);
  return { startTimeUtc, endTimeUtc };
}

/**
 * Checks whether a UTC timestamp is in the past compared to current UTC time.
 */
export function isPastUtc(startTimeUtc: Date, nowUtc: Date = new Date()): boolean {
  return startTimeUtc.getTime() <= nowUtc.getTime();
}

/**
 * Formats a UTC Date for display in Pakistan Standard Time (Asia/Karachi).
 */
export function formatInPakistanTime(utcDate: Date | string): string {
  const dateObj = typeof utcDate === 'string' ? new Date(utcDate) : utcDate;
  return new Intl.DateTimeFormat('en-PK', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(dateObj) + ' PKT';
}
