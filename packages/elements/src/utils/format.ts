/**
 * Formatters on top of `Intl`: numbers, money, sizes, durations, dates and lists in the reader's language.
 * Each takes an optional locale (default: the page's `lang`, else the browser's). No dependencies, safe on a server.
 */
import { byteSize } from '../byte-size';
import { dateFormat, isDay, localDate } from '../local-date';
import { localeOf } from '../locale';

export { localDay } from '../local-date';

const pageLocale = (): string | undefined =>
  (typeof document !== 'undefined' && document.documentElement.lang) || undefined;
const loc = (locale?: string) => localeOf(locale, pageLocale());

/** `1234.5` → "1,234.5". */
export function formatNumber(value: number, options: Intl.NumberFormatOptions = {}, locale?: string): string {
  return new Intl.NumberFormat(loc(locale), options).format(value);
}
/** `1234.5, 'EUR'` → "€1,234.50". */
export function formatCurrency(value: number, currency = 'USD', locale?: string, options: Intl.NumberFormatOptions = {}): string {
  return new Intl.NumberFormat(loc(locale), { style: 'currency', currency, ...options }).format(value);
}
/** `0.256` → "25.6%". */
export function formatPercent(value: number, digits = 1, locale?: string): string {
  return new Intl.NumberFormat(loc(locale), { style: 'percent', maximumFractionDigits: digits }).format(value);
}
/** `12400` → "12.4K". */
export function formatCompact(value: number, locale?: string): string {
  return new Intl.NumberFormat(loc(locale), { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}
/** `1536` → "1.5 kB" (decimal units, as file managers show them). */
export function formatBytes(bytes: number, locale?: string): string {
  return byteSize(bytes, loc(locale));
}
/** Seconds → "1h 5m", "2m 30s", "45s". At most two parts. */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const parts: [number, string][] = [[Math.floor(s / 86400), 'd'], [Math.floor((s % 86400) / 3600), 'h'], [Math.floor((s % 3600) / 60), 'm'], [s % 60, 's']];
  const first = parts.findIndex(([n]) => n > 0);
  if (first < 0) return '0s';
  return parts.slice(first, first + 2).filter(([n]) => n > 0).map(([n, u]) => `${n}${u}`).join(' ');
}
/**
 * A date as "Dec 4, 2026" (`style`: `short`, `medium`, `long` or `full`; `time` adds the time). A date-only ISO string
 * (`'2026-12-04'`) is that calendar day wherever the reader is. `options` go to `Intl.DateTimeFormat` as well:
 * `{ timeZone: 'UTC' }` writes a moment in that time zone, and leaves a date-only string the day it names. The calendar
 * is the Gregorian one in every language, as in the date fields: `{ calendar: 'buddhist' }` or a language tag that names
 * one (`th-u-ca-buddhist`) gives another.
 */
export function formatDate(date: Date | string | number, style: 'short' | 'medium' | 'long' | 'full' = 'medium', locale?: string, time = false, options: Intl.DateTimeFormatOptions = {}): string {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return dateFormat(loc(locale), { ...options, ...(isDay(date) ? { timeZone: 'UTC' } : {}), dateStyle: style, ...(time ? { timeStyle: 'short' } : {}) }).format(d);
}
/**
 * A moment as "3 minutes ago", "in 2 days", "yesterday" (`numeric: 'always'` says "1 day ago"). From a day on it counts
 * the days, months and years of the reader's calendar, and so it does for a date without a time ("today"). An invalid
 * date gives "". `<pm-relative-time>` writes its text with it.
 */
export function formatRelative(date: Date | string | number, now: Date | number = Date.now(), locale?: string, numeric: 'auto' | 'always' = 'auto'): string {
  const then = localDate(date);
  const from = new Date(now);
  if (Number.isNaN(then.getTime())) return '';
  // A word such as "last month" names the one before this one on the calendar: a day further back is "1 month ago".
  const say = (n: number, unit: Intl.RelativeTimeFormatUnit, onCalendar = n) =>
    new Intl.RelativeTimeFormat(loc(locale), { numeric: n === onCalendar ? numeric : 'always' }).format(n, unit);
  const midnight = (d: Date) => new Date(d).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(then) - midnight(from)) / 864e5);
  if (!isDay(date)) {
    // On one day it is hours to the end: 25 where the clocks go back.
    for (const [unit, size, end] of [['second', 1e3, 60], ['minute', 6e4, 60], ['hour', 36e5, days ? 24 : 26]] as const) {
      const n = Math.round((then.getTime() - from.getTime()) / size);
      if (Math.abs(n) < end) return say(n, unit);
    }
  }
  if (Math.abs(days) < 7) return say(days, 'day');
  if (Math.abs(days) < 30) return say(Math.round(days / 7), 'week', days / 7);
  const years = then.getFullYear() - from.getFullYear();
  const months = Math.round(days / 30.44);
  return Math.abs(months) < 12 ? say(months, 'month', years * 12 + then.getMonth() - from.getMonth()) : say(Math.round(days / 365.25), 'year', years);
}
/** `['Ada', 'Grace', 'Linus']` → "Ada, Grace, and Linus" (`type: 'disjunction'` gives "or"). */
export function formatList(items: string[], type: 'conjunction' | 'disjunction' = 'conjunction', locale?: string): string {
  return new Intl.ListFormat(loc(locale), { style: 'long', type }).format(items);
}
/** "Ada Lovelace" → "AL". */
export function initials(name: string, max = 2): string {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, max).map((w) => Array.from(w)[0]!.toUpperCase()).join('');
}
/** `1, 'item'` → "1 item"; `3, 'item'` → "3 items"; give `plural` for irregular words. */
export function pluralize(count: number, one: string, plural = `${one}s`, locale?: string): string {
  return `${formatNumber(count, {}, locale)} ${new Intl.PluralRules(loc(locale)).select(count) === 'one' ? one : plural}`;
}
