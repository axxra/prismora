/**
 * Sample data for the Calendar page. Replace `events` with your own and `loadEvents` with the request that brings them
 * again: the side column and the upcoming list are worked out from them. Dates are fixed, so the page looks the same on
 * every day.
 */
import type { SchedulerEvent } from '../../components/scheduler';

/** One of the calendars an event belongs to; its tone colours its events. */
export interface CalendarSource { value: string; label: string; tone: string; description: string }

/** An event of the page: a scheduler event with an id, a calendar and its times as text. An event of whole days lasts from 00:00 to 23:59. */
export type CalendarEvent = SchedulerEvent & { id: string; calendar: string; tone: string; start: string; end: string; where?: string };

export const calendars: CalendarSource[] = [
  { value: 'team', label: 'Team', tone: 'accent', description: 'Meetings and rituals' },
  { value: 'customers', label: 'Customers', tone: 'success', description: 'Calls and demos' },
  { value: 'launches', label: 'Launches', tone: 'warning', description: 'Releases and deadlines' },
  { value: 'personal', label: 'Personal', tone: 'info', description: 'Only you see these' },
];

const tone = (calendar: string) => calendars.find((c) => c.value === calendar)?.tone ?? 'accent';
type Row = [id: string, title: string, calendar: string, start: string, end: string, where?: string | undefined, allDay?: boolean | undefined];
const ROWS: Row[] = [
  ['e1', 'Stand-up', 'team', '2026-12-07T09:30', '2026-12-07T09:45', 'Video call'],
  ['e2', 'Quarterly planning', 'team', '2026-12-08T13:00', '2026-12-08T16:00', 'Room Ada'],
  ['e3', 'Demo for Northwind', 'customers', '2026-12-09T11:00', '2026-12-09T12:00', 'Video call'],
  ['e4', 'Dentist', 'personal', '2026-12-10T08:00', '2026-12-10T09:00', 'Main Street 12'],
  ['e5', 'Design review', 'team', '2026-12-14T10:00', '2026-12-14T11:30', 'Room Grace'],
  ['e6', 'Contoso renewal call', 'customers', '2026-12-14T10:30', '2026-12-14T11:00', 'Phone'],
  ['e7', 'Stand-up', 'team', '2026-12-14T09:30', '2026-12-14T09:45', 'Video call'],
  ['e8', 'Lunch with Linus', 'personal', '2026-12-15T12:00', '2026-12-15T13:00', 'Café Turing'],
  ['e9', 'Sprint planning', 'team', '2026-12-16T14:00', '2026-12-16T16:00', 'Room Ada'],
  ['e10', 'Version 4.9 release', 'launches', '2026-12-17T00:00', '2026-12-17T23:59', undefined, true],
  ['e11', '1:1 with Grace', 'team', '2026-12-18T15:00', '2026-12-18T15:45', 'Room Grace'],
  ['e12', 'Fabrikam onboarding', 'customers', '2026-12-18T10:00', '2026-12-18T11:30', 'Video call'],
  ['e13', 'Year-end review', 'team', '2026-12-21T10:00', '2026-12-21T12:00', 'Room Ada'],
  ['e14', 'Office closed', 'personal', '2026-12-24T00:00', '2026-12-26T23:59', undefined, true],
  ['e15', 'Pricing page goes live', 'launches', '2026-12-30T09:00', '2026-12-30T09:30', 'Website'],
  ['e16', 'Stand-up', 'team', '2026-12-02T09:30', '2026-12-02T09:45', 'Video call'],
  ['e17', 'Tailspin check-in', 'customers', '2026-12-03T16:00', '2026-12-03T16:30', 'Phone'],
];

export const events: CalendarEvent[] = ROWS.map(([id, title, calendar, start, end, where, allDay]) => ({
  id, title, calendar, start, end, tone: tone(calendar), ...(where ? { where } : {}), ...(allDay ? { allDay } : {}),
}));

/** The events again, after a moment. In your app ask your calendar's API, and throw when no answer comes: the page says so and offers another try. */
export function loadEvents(): Promise<CalendarEvent[]> {
  return new Promise((resolve) => setTimeout(() => resolve(events), 700));
}

const DAY = new Intl.DateTimeFormat('en-US', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const TIME = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
const dayName = (iso: string) => DAY.format(new Date(`${iso.slice(0, 10)}T00:00Z`));
/** "Mon, Dec 14 · 10:00 AM", or "Thu, Dec 24 to Sat, Dec 26 · All day": the line under an event in the upcoming list. */
export function when(e: CalendarEvent): string {
  const [first, last] = [dayName(e.start), dayName(e.end)];
  return `${first === last ? first : `${first} to ${last}`} · ${e.allDay ? 'All day' : TIME.format(new Date(`${e.start}Z`))}`;
}
/** The next events from a day on, soonest first. */
export function upcoming(list: CalendarEvent[], from: string, count = 6): CalendarEvent[] {
  return list.filter((e) => e.end.slice(0, 10) >= from).sort((a, b) => a.start.localeCompare(b.start)).slice(0, count);
}

export const data = {
  events,
  calendars,
  /** The day the calendar opens on, and the day "upcoming" counts from (your app uses today). */
  date: '2026-12-14',
  /** Every calendar is shown at first. */
  shown: calendars.map((c) => c.value).join(','),
  calendarOptions: calendars.map((c) => ({ value: c.value, label: c.label })),
  upcoming: upcoming(events, '2026-12-14').map((e) => ({ id: e.id, title: e.title, when: when(e) })),
};

export type CalendarData = typeof data;
