import { usable } from './warn';

/**
 * Whether a value is a bare ISO date (`2026-12-03`): a calendar day, the same one in every time zone. To write one,
 * read it with `new Date()` (midnight UTC) and format it in UTC.
 */
export const isDay = (value: unknown): boolean => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** A bare ISO date is a local calendar day. Timestamps keep their offsets. */
export function localDate(value: Date | string | number): Date {
  if (value instanceof Date) return value;
  return new Date(isDay(value) ? value + 'T00:00:00' : value);
}

/** Year, month and day as a bare ISO date. */
const isoDate = (...parts: [year: number, month: number, day: number]) => parts.map((n, i) => String(n).padStart(i ? 2 : 4, '0')).join('-');

/**
 * The calendar day that a moment has where the reader is, as `2026-12-09`, which is what a date field takes. A bare day
 * stays that day, and what is no date gives an empty text. `toISOString()` gives the day in UTC: for a part of the world
 * that is yesterday or tomorrow. On a server it is the day in the server's time zone, so ask for it in the browser.
 */
export function localDay(value: Date | string | number): string {
  const date = localDate(value);
  if (!Number.isFinite(date.getTime())) return '';
  return isoDate(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

/**
 * The day in a setting of an element (`min`, `max`, `date`): a moment is the day it has where the reader is, and
 * `2026-5-1` is read as well, as is a month (`2026-05`, its first day). What is no date, or one after the year 9999, is as
 * if it was not there (see `usable`).
 */
export function dayOf(el: Element, name: string, value?: string): string | undefined {
  if (!value) return undefined;
  const [, y, m = 1, d = 1] = /^\s*(\d{4})(?:-(\d\d?)(?:-(\d\d?))?)?\s*$/.exec(value) ?? [];
  const day = y ? isoDate(Number(y), Number(m), Number(d)) : localDay(value);
  return usable(el, name, day, isDay(day) && localDay(day) === day);
}

/**
 * How a date is written in a language. The calendar is the Gregorian one of the date fields: Thai and Persian have
 * another one of their own, and a day would have one year in a field and another in the table beside it. A language tag
 * that names a calendar has that one (`th-u-ca-buddhist`).
 */
export const dateFormat = (locale: string | undefined, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat =>
  new Intl.DateTimeFormat(locale, { ...(!locale?.includes('-ca-') && { calendar: 'gregory' }), ...options });

/** The digits of any script as 0 to 9 (Unicode keeps the ten of a script in a row), without directional marks. */
export const localDigits = (text: string): string => text.replace(/[\u061c\u200e\u200f]/g, '').trim().replace(/\p{Nd}/gu, (digit) => {
  let n = 0;
  while (/\p{Nd}/u.test(String.fromCodePoint((digit.codePointAt(0) ?? 0) - n - 1))) n++;
  return String(n % 10);
});

/** The date fields write the Gregorian calendar, whatever the locale's own, and in no time zone. */
const GREGORIAN = { timeZone: 'UTC', calendar: 'gregory' };

/** The words of a text as they compare: in capitals, without accents or the dot behind a short form. */
const wordsOf = (text: string): string[] =>
  text.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[\p{L}\p{M}]+(?:\.[\p{L}\p{M}]+)*/gu) ?? [];

const monthNames = new Map<string, [name: string, month: number][]>();
/** What a locale calls its months, alone and inside a date (декабрь, декабря), long and short: the longest first. */
function monthsOf(locale: string) {
  let names = monthNames.get(locale);
  if (!names) {
    const formats: Intl.DateTimeFormatOptions[] = [{ month: 'long' }, { month: 'long', year: 'numeric' }, { month: 'short' }, { dateStyle: 'long' }, { dateStyle: 'medium' }];
    const found = new Map<string, number>();
    for (const options of formats) {
      const format = new Intl.DateTimeFormat(locale, { ...GREGORIAN, ...options });
      const months = Array.from({ length: 12 }, (_, i) => wordsOf(format.format(Date.UTC(2000, i, 2))));
      // The words that stand in every month ("de", "г.", 月) belong to the date, not to the name.
      months.forEach((words, i) => found.set(words.filter((word) => !months.every((other) => other.includes(word))).join(' '), i + 1));
    }
    found.delete('');
    names = [...found].sort((a, b) => b[0].length - a[0].length);
    monthNames.set(locale, names);
  }
  return names;
}

/** The months named by these words: by a whole name, or by a beginning of three letters or more that only one has. */
function monthsIn(words: string[], locale: string) {
  const names = words.length ? monthsOf(locale) : [];
  const months = new Set<number>();
  let rest = ` ${words.join(' ')} `;
  for (const [name, month] of names) {
    if (!rest.includes(` ${name} `)) continue;
    rest = rest.replaceAll(` ${name} `, ' ');
    months.add(month);
  }
  for (const word of rest.split(' ')) {
    const begun = new Set(names.filter(([name]) => word.length > 2 && name.startsWith(word)).map(([, month]) => month));
    if (begun.size === 1) for (const month of begun) months.add(month);
  }
  return months;
}

/** The words of a locale's weekdays, long and short. */
const weekdaysOf = (locale: string) => (['long', 'short'] as const).flatMap((weekday) => {
  const format = new Intl.DateTimeFormat(locale, { ...GREGORIAN, weekday });
  return Array.from({ length: 7 }, (_, day) => wordsOf(format.format(day * 864e5))).flat();
});

/**
 * A date that was typed in the calendar a language has as its own, as a Gregorian one: 2569 on a Thai page is 2026, and
 * 1405/9/11 on a Persian one is 2 December 2026. A year belongs to the calendar whose present year is closer. Gives
 * nothing for a Gregorian date, and an empty text for a day which that calendar does not have.
 */
function fromOwnCalendar(locale: string, typed: [year: number, month: number, day: number]): string | undefined {
  const { calendar } = new Intl.DateTimeFormat(locale).resolvedOptions();
  if (calendar === 'gregory') return;
  const format = new Intl.DateTimeFormat(`en-u-ca-${calendar}`, { timeZone: 'UTC' });
  const read = (time: number) => {
    const parts = format.formatToParts(time);
    return (['year', 'month', 'day'] as const).map((type) => Number(parts.find((part) => part.type === type)?.value));
  };
  let time = Date.now();
  const now = read(time);
  const [year = 0] = now;
  // Not every calendar is written in numbers (the Chinese and the Hebrew one are not).
  if (now.includes(NaN) || Math.abs(typed[0] - year) >= Math.abs(typed[0] - new Date().getFullYear())) return;
  // The place of a day in a row where every month has 31: the way between two places is that of the days or a little
  // more, so each step comes closer.
  const place = ([y = 0, m = 0, d = 0]: number[]) => y * 372 + m * 31 + d;
  for (let steps = 0, away = 1; away && steps < 9; steps++) {
    away = place(typed) - place(read(time));
    time += away * 864e5;
  }
  return String(read(time)) === String(typed) ? new Date(time).toISOString().slice(0, 10) : '';
}

/**
 * Read a date as a person types it: the ISO form, three numbers in the order the locale writes them, or the month in
 * words with the day and the year in any order ("3 Dec 2026", "December 3, 2026"). The year may be of the calendar the
 * language has as its own (Thai, Persian). Gives the ISO form, or undefined.
 */
export function localDateText(text: string, locale: string) {
  const value = localDigits(text);
  if (isDay(value)) {
    const [y = 0, m = 0, d = 0] = value.split('-').map(Number);
    return fromOwnCalendar(locale, [y, m, d]) ?? value;
  }
  const nums = value.match(/\d+/g) ?? [];
  const words = wordsOf(value);
  let months = monthsIn(words, locale);
  // "mar 8 dic 2026", "mar 8/12/2026": a word for a weekday too means that one when the month is there without it.
  if (months.size && months.size + nums.length > 3) {
    const weekdays = weekdaysOf(locale);
    months = monthsIn(words.filter((word) => !weekdays.includes(word)), locale);
  }
  if (months.size + nums.length !== 3) return;
  const [month] = months;
  const options: Intl.DateTimeFormatOptions = words.length ? { ...GREGORIAN, dateStyle: 'medium' } : GREGORIAN;
  const order = new Intl.DateTimeFormat(locale, options).formatToParts(0).map((part) => part.type)
    .filter((type) => type === 'year' || type === 'day' || (type === 'month' && !month));
  const get = (type: 'year' | 'month' | 'day') => nums[order.indexOf(type)] ?? '';
  // With the month in words, a number that can be no day is the year, wherever it stands.
  if (month && Number(get('day')) > 31) order.reverse();
  const year = get('year');
  const y = year.length <= 2 ? Number(year) + (Number(year) < 50 ? 2000 : 1900) : Number(year);
  const typed: [number, number, number] = [y, month ?? Number(get('month')), Number(get('day'))];
  const own = fromOwnCalendar(locale, typed);
  // The names are those of the Gregorian months: a Persian year behind one of them is no date.
  if (own && month && Number(own.slice(5, 7)) !== month) return;
  return own ?? isoDate(...typed);
}

/** The hour of a text that is a time and nothing else: "2:45", "245", "14h", "2:45:00". */
const hourOf = (time: string) => Number(/^(\d\d?)(?:h|[:h]?\d\d(?::\d+)?)?$/.exec(time)?.[1]);

/** A time as it compares. The white space and the dots around its words are written in many ways, and say nothing; nor does "ч." (Bulgarian). */
const plainTime = (text: string, locale: string) => localDigits(text).toLocaleLowerCase(locale).replace(/[\s.ч]/g, '');

const dayParts = new Map<string, [word: string, hour: number][]>();
/** What a locale calls each half hour of the day, short and in full: 12:00 alone is noon, 12:30 is in the afternoon. */
function dayPartsOf(locale: string) {
  let parts = dayParts.get(locale);
  if (!parts) {
    parts = ([undefined, 'short', 'long'] as const).flatMap((dayPeriod) => {
      const format = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: 'numeric', hour12: true, dayPeriod, timeZone: 'UTC' });
      return Array.from({ length: 48 }, (_, half): [string, number] =>
        [plainTime(format.formatToParts(half * 18e5).find((part) => part.type === 'dayPeriod')?.value ?? '', locale), half >> 1]);
    });
    dayParts.set(locale, parts);
  }
  return parts;
}

/**
 * A time as a person types it in a language, for `parseTime`: its words for the part of the day, in front of the time or
 * behind it, are `am` or `pm` at the end ("2:45 p. m.", "오후 2:45", "晚上8:30").
 */
export function localTimeText(text: string, locale: string) {
  const value = plainTime(text, locale);
  for (const [word, hour] of dayPartsOf(locale)) {
    const time = value.replace(word, '');
    if (time !== value && hourOf(time) % 12 === hour % 12) return time + (hour < 12 ? 'am' : 'pm');
  }
  return value;
}
