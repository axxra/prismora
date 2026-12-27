/**
 * Settings of the booking page. Replace `services` with your own, `slotsFor` with the free times your calendar
 * returns, and `book` with a request to your server: the page and `behavior.ts` read nothing else.
 */
import { localDay } from '../../utils/format';

const demo = { value: 'demo', label: 'Product demo', description: '45 minutes · free', minutes: 45, price: 'Free' };
export const services = [
  { value: 'intro', label: 'Introduction call', description: '20 minutes · free', minutes: 20, price: 'Free' },
  demo,
  { value: 'workshop', label: 'Team workshop', description: '90 minutes · $240', minutes: 90, price: '$240' },
];

const pad = (n: number) => `${n}`.padStart(2, '0');
export const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;
/** The first working day after `from`. */
export function nextWorkday(from = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1);
  while (isWeekend(d)) d.setDate(d.getDate() + 1);
  return localDay(d);
}
/** "Tuesday 8 December" for a YYYY-MM-DD date. */
export const longDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

/**
 * The times of a day, every 30 minutes from 09:00, and whether each is taken. The demo decides from the date so a
 * day always shows the same times; a longer service needs a later slot to be free too.
 */
export function slotsFor(date: string, minutes: number): { time: string; taken: boolean }[] {
  const seed = [...date].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  const busy = (i: number) => (seed * (i + 3)) % 7 < 2;
  const need = Math.ceil(minutes / 30);
  return Array.from({ length: 16 }, (_, i) => {
    let taken = i + need > 16;
    for (let k = 0; k < need && !taken; k++) taken = busy(i + k);
    return { time: `${pad(9 + Math.floor(i / 2))}:${i % 2 ? '30' : '00'}`, taken };
  });
}

/** The day the page opens on: the first working day from `date` with a free time, or `date` if the month after it has none. */
export function firstFree(date: string, minutes: number): string {
  const d = new Date(`${date}T12:00:00`);
  for (let i = 0; i < 31; i++, d.setDate(d.getDate() + 1)) {
    if (!isWeekend(d) && slotsFor(localDay(d), minutes).some((slot) => !slot.taken)) return localDay(d);
  }
  return date;
}

/**
 * The demo's "book it": it waits a moment and returns a reference. Throw when the time cannot be booked: the page then
 * says that it was not.
 */
export function book(_booking: { service: string; date: string; time: string; name: string; email: string; notes: string }): Promise<{ reference: string }> {
  return new Promise((resolve) => setTimeout(() => resolve({ reference: 'BK-58120' }), 800));
}

// A fixed day keeps the page's markup the same on every build; `behavior.ts` moves it to the next day with a free time.
const first = '2026-12-07';

export const data = {
  services,
  service: demo.value,
  /** The first day that can be booked, and the day chosen at the start. */
  date: first,
  dateText: longDate(first),
  slots: slotsFor(first, demo.minutes),
  serviceText: demo.label,
  lengthText: `${demo.minutes} minutes`,
  price: demo.price,
};
export type BookingData = typeof data;
