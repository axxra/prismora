/**
 * Formatters on top of `Intl`: numbers, money, sizes, durations, dates and lists in the reader's language.
 * Each takes an optional locale (default: the page's `lang`, else the browser's). No dependencies, safe on a server.
 */
import { byteSize } from '../byte-size';
import { isDay, localDate } from '../local-date';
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
 * `{ timeZone: 'UTC' }` writes a moment in that time zone, and leaves a date-only string the day it names.
 */
export function formatDate(date: Date | string | number, style: 'short' | 'medium' | 'long' | 'full' = 'medium', locale?: string, time = false, options: Intl.DateTimeFormatOptions = {}): string {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(loc(locale), { ...options, ...(isDay(date) ? { timeZone: 'UTC' } : {}), dateStyle: style, ...(time ? { timeStyle: 'short' } : {}) }).format(d);
}
/**
 * A moment as "3 minutes ago", "in 2 days", "yesterday" (`numeric: 'always'` says "1 day ago"). An invalid date
 * gives "". `<pm-relative-time>` writes its text with it.
 */
export function formatRelative(date: Date | string | number, now: Date | number = Date.now(), locale?: string, numeric: 'auto' | 'always' = 'auto'): string {
  const d = localDate(date);
  if (Number.isNaN(d.getTime())) return '';
  const diff = (d.getTime() - (now instanceof Date ? now.getTime() : now)) / 1000;
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]];
  const rtf = new Intl.RelativeTimeFormat(loc(locale), { numeric });
  for (const [unit, size] of steps) if (Math.abs(diff) >= size || unit === 'second') return rtf.format(Math.round(diff / size), unit);
  return '';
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
