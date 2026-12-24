/** What `<pm-notification-center>` lists. DOM-free: grouping and dates only. */
import type { Tone } from '../base';
import { dateFormat } from '../local-date';

/** One notification. */
export interface NotificationItem {
  /** Unique id: what `pm-select` and `pm-read` report. */
  id: string;
  /** The line in bold. */
  title: string;
  /** More text under it (two lines at most are shown). */
  body?: string | undefined;
  /** When it happened: an ISO 8601 date, a timestamp in milliseconds or a `Date`. */
  time?: string | number | Date | undefined;
  /** Already seen. */
  read?: boolean | undefined;
  /** Where choosing it goes. */
  href?: string | undefined;
  /** Registered icon name (see `registerIcons`), drawn in a circle of `tone`. */
  icon?: string | undefined;
  /** Colour of the icon circle. */
  tone?: Tone | undefined;
}

/** UI text; override any of it with the `strings` property (e.g. for translations). `{count}` is filled in. */
export const NOTIFICATION_STRINGS = {
  label: 'Notifications',
  unread: '{count} unread',
  markAllRead: 'Mark all as read',
  empty: 'You are all caught up',
  emptyHint: 'New notifications will show here.',
  today: 'Today',
  yesterday: 'Yesterday',
  earlier: 'Earlier',
  unreadItem: 'Unread',
} as const;
export type NotificationStrings = Record<keyof typeof NOTIFICATION_STRINGS, string>;

/** The time of a notification as a date, or undefined when it has none (or one that is not a date). */
export function timeOf(item: Pick<NotificationItem, 'time'>): Date | undefined {
  if (item.time == null || item.time === '') return undefined;
  const d = item.time instanceof Date ? item.time : new Date(item.time);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

/** Midnight at the start of the local day of `d`. */
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export interface NotificationGroup {
  /** `today`, `yesterday`, the day as `YYYY-MM-DD`, or `earlier` (no time). */
  key: string;
  label: string;
  items: NotificationItem[];
}

/**
 * Newest first, one group per local day: Today, Yesterday, a weekday within the last week, then the date (with the
 * year when it is not this year). Notifications without a time come last, under "Earlier".
 */
export function groupByDay(items: readonly NotificationItem[], opts: { now?: Date | undefined; locale?: string | undefined; strings?: Partial<NotificationStrings> | undefined } = {}): NotificationGroup[] {
  const now = opts.now ?? new Date();
  const s = { ...NOTIFICATION_STRINGS, ...opts.strings };
  const today = dayStart(now).getTime();
  const dated = items.map((item, i) => ({ item, i, at: timeOf(item) }));
  dated.sort((a, b) => (b.at?.getTime() ?? -Infinity) - (a.at?.getTime() ?? -Infinity) || a.i - b.i);
  const groups = new Map<string, NotificationGroup>();
  for (const { item, at } of dated) {
    let key = 'earlier';
    let label = s.earlier;
    if (at) {
      const start = dayStart(at);
      // Whole days between the two midnights (rounded: a day with a clock change is 23 or 25 hours long).
      const days = Math.round((today - start.getTime()) / 86_400_000);
      key = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
      if (days <= 0) { key = 'today'; label = s.today; }
      else if (days === 1) { key = 'yesterday'; label = s.yesterday; }
      else label = dayLabel(start, days, now, opts.locale);
    }
    let group = groups.get(key);
    if (!group) { group = { key, label, items: [] }; groups.set(key, group); }
    group.items.push(item);
  }
  return [...groups.values()];
}

function dayLabel(day: Date, days: number, now: Date, locale?: string): string {
  const fmt: Intl.DateTimeFormatOptions = days < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long', ...(day.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) };
  try { return dateFormat(locale, fmt).format(day); } catch { return dateFormat(undefined, fmt).format(day); }
}

/** The time of day, short ("09:41" or "9:41 AM" by the locale); empty without a time. */
export function timeLabel(item: Pick<NotificationItem, 'time'>, locale?: string): string {
  const at = timeOf(item);
  if (!at) return '';
  try { return new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(at); } catch { return new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(at); }
}

/** How many are unread. */
export const unreadCount = (items: readonly NotificationItem[]) => items.reduce((n, item) => n + (item.read ? 0 : 1), 0);
