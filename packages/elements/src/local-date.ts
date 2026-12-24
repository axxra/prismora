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

/**
 * The calendar day that a moment has where the reader is, as `2026-12-09`, which is what a date field takes. A bare day
 * stays that day, and what is no date gives an empty text. `toISOString()` gives the day in UTC: for a part of the world
 * that is yesterday or tomorrow. On a server it is the day in the server's time zone, so ask for it in the browser.
 */
export function localDay(value: Date | string | number): string {
  const date = localDate(value);
  if (!Number.isFinite(date.getTime())) return '';
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n, i) => String(n).padStart(i ? 2 : 4, '0')).join('-');
}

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
 * Read a date as a person types it: the ISO form, three numbers in the order the locale writes them, or the month in
 * words with the day and the year in any order ("3 Dec 2026", "December 3, 2026"). Gives the ISO form, or undefined.
 */
export function localDateText(text: string, locale: string) {
  const value = localDigits(text);
  if (isDay(value)) return value;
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
  return `${String(y).padStart(4, '0')}-${(month ? String(month) : get('month')).padStart(2, '0')}-${get('day').padStart(2, '0')}`;
}

/** A localized morning/evening marker may precede or follow the time. */
export function localTimeText(text: string, locale: string) {
  const value = localDigits(text).toLocaleLowerCase(locale);
  if (/^[\d\s:.apm]+$/.test(value)) return value;
  const fmt = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'UTC' });
  for (const hour of [2, 14]) {
    const token = fmt.formatToParts(new Date(Date.UTC(2000, 0, 1, hour))).find(p => p.type === 'dayPeriod')?.value.toLocaleLowerCase(locale);
    if (token && value.includes(token)) return value.replace(token, '').trim() + (hour === 2 ? 'am' : 'pm');
  }
  return value;
}
