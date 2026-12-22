/** A bare ISO date is a local calendar day. Timestamps keep their offsets. */
export function localDate(value: Date | string | number): Date {
  if (value instanceof Date) return value;
  return new Date(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T00:00:00' : value);
}

/** Local fields of a date, suitable for a native date input. */
export function localDay(value: Date | string | number): string {
  const date = localDate(value);
  if (!Number.isFinite(date.getTime())) return '';
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n, i) => String(n).padStart(i ? 2 : 4, '0')).join('-');
}

/** Normalize the locale's decimal digits and directional marks before parsing a displayed value. */
export function localDigits(text: string, locale: string) {
  let result = text.replace(/[\u061c\u200e\u200f]/g, '').trim();
  if (/[^\x00-\x7f]/.test(result)) {
    const fmt = new Intl.NumberFormat(locale, { useGrouping: false });
    for (let n = 0; n <= 9; n++) result = result.replaceAll(fmt.format(n), String(n));
  }
  return result;
}

/** Parse localized display months or numeric dates, keeping the order of the corresponding formatter. */
export function localDateText(text: string, locale: string) {
  let value = localDigits(text, locale).toLocaleLowerCase(locale);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const options = { timeZone: 'UTC', calendar: 'gregory' };
  const display = new Intl.DateTimeFormat(locale, { ...options, dateStyle: 'medium' });
  let format = new Intl.DateTimeFormat(locale, options);
  if (/\p{Letter}/u.test(value)) {
    format = display;
    for (let month = 0; month < 12; month++) {
      const parts = display.formatToParts(new Date(Date.UTC(2000, month, 2)));
      const part = parts.find(p => p.type === 'month');
      const word = part?.value.toLocaleLowerCase(locale);
      if (word && /\p{Letter}/u.test(word) && value.includes(word)) {
        value = value.replace(word, String(month + 1));
        break;
      }
    }
  }
  const order = format.formatToParts(new Date(Date.UTC(2000, 0, 2))).filter(p => p.type === 'year' || p.type === 'month' || p.type === 'day');
  const nums = value.match(/\d+/g);
  if (nums?.length !== 3) return;
  const get = (type: string) => nums[order.findIndex(p => p.type === type)] ?? '';
  const year = get('year');
  const y = year.length <= 2 ? Number(year) + (Number(year) < 50 ? 2000 : 1900) : Number(year);
  return `${String(y).padStart(4, '0')}-${get('month').padStart(2, '0')}-${get('day').padStart(2, '0')}`;
}

/** A localized morning/evening marker may precede or follow the time. */
export function localTimeText(text: string, locale: string) {
  const value = localDigits(text, locale).toLocaleLowerCase(locale);
  if (/^[\d\s:.apm]+$/.test(value)) return value;
  const fmt = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'UTC' });
  for (const hour of [2, 14]) {
    const token = fmt.formatToParts(new Date(Date.UTC(2000, 0, 1, hour))).find(p => p.type === 'dayPeriod')?.value.toLocaleLowerCase(locale);
    if (token && value.includes(token)) return value.replace(token, '').trim() + (hour === 2 ? 'am' : 'pm');
  }
  return value;
}
