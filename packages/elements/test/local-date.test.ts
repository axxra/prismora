import { expect, test } from 'bun:test';
import { parseTime } from '../src/components/time-picker';
import { toCsv } from '../src/data-table/logic';
import { localDate, localDateText, localDay, localDigits, localTimeText } from '../src/local-date';
import { type ColumnType, formatValue } from '../src/table-core';
import { formatDate, formatRelative } from '../src/utils/format';

/** Time zones on both sides of Greenwich, with their minutes behind UTC in December. */
const ZONES = { UTC: 0, 'Asia/Kolkata': -330, 'America/New_York': 300, 'Pacific/Auckland': -780 };
/** Run something as if the reader were in each of these time zones. */
function inEveryZone(run: (zone: string, behind: number) => void) {
  const before = Intl.DateTimeFormat().resolvedOptions().timeZone;
  try {
    for (const [zone, behind] of Object.entries(ZONES)) {
      process.env.TZ = zone;
      expect(new Date(2026, 11, 3).getTimezoneOffset(), `the test runs in ${zone}`).toBe(behind);
      run(zone, behind);
    }
  } finally {
    process.env.TZ = before;
  }
}

test('a plain date uses midnight here, a timestamp still represents an instant', () => {
  const date = localDate('2028-02-29');
  expect(date.getHours()).toBe(0);
  expect(localDay(date)).toBe('2028-02-29');
  expect(localDay(new Date('invalid'))).toBe('');
  expect(localDate('2028-02-29T06:00:00+06:00').toISOString()).toBe('2028-02-29T00:00:00.000Z');
});
test('each displayed Gregorian date can be entered again in the same locale', () => {
  for (const locale of ['en-US', 'en-GB', 'fr-FR', 'es-ES', 'fa-IR', 'ar-EG', 'th-TH', 'de-DE', 'ko-KR', 'zh-TW']) {
    for (const date of ['2028-02-29', '2032-11-04']) {
      const text = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', calendar: 'gregory', timeZone: 'UTC' }).format(new Date(date));
      expect(localDateText(text, locale), `${locale}: ${text}`).toBe(date);
    }
  }
  expect(localDateText('23/02/99', 'en-GB')).toBe('1999-02-23');
});
test('with the month in words, the word gives the month, the long number the year and the other the day', () => {
  const typed: Record<string, Record<string, string[]>> = {
    'en-US': {
      '2026-12-03': ['3 Dec 2026', '3 December 2026', 'Dec 3 2026', 'December 3, 2026', 'DEC. 3, 2026', '3rd December 2026', 'the 3rd of Dec, 2026', '2026 Dec 3', '03DEC2026', '3-dec-26', 'Dec 3, 26'],
      '2026-12-08': ['Tue, Dec 8, 2026', 'Tuesday 8 December 2026', 'Tue 12/8/2026'],
      '2027-01-12': ['12 Jan 2027', 'January 12 2027'],
      '2026-09-03': ['3 Sep 2026', 'Sept 3, 2026', 'Septem 3, 2026'],
      '1999-02-23': ['23 Feb 99', '99 Feb 23'],
    },
    'en-GB': { '2026-12-03': ['3 Dec 2026', 'Dec 3, 2026'], '2026-09-03': ['3 Sep 2026', '3 Sept 2026', '3 September 2026'], '2026-05-03': ['3 May 2026', 'may 3 2026'] },
    fr: { '2026-12-03': ['3 déc 2026', '3 déc. 2026', '3 dec 2026', '3 décembre 2026', '3 DÉCEMBRE 2026'], '2026-12-08': ['mar. 8 déc. 2026', 'mardi 8 décembre 2026', 'mar 8/12/2026'], '2026-03-03': ['mar. 3 mars 2026'], '2026-02-01': ['1er fevr. 2026', '1er février 2026'], '2026-07-03': ['3 juil 2026', '3 juillet 2026'], '2026-06-03': ['3 juin 2026'] },
    es: { '2026-12-03': ['3 de diciembre de 2026', '3 dic 2026', 'diciembre 3 2026'], '2026-12-08': ['mar, 8 dic 2026', '8 dic 2026, mar'], '2026-03-03': ['mar, 3 mar 2026'], '2026-09-03': ['3 sep 2026', '3 sept 2026', '3 de septiembre de 2026'] },
    it: { '2026-12-08': ['mar 8 dic 2026', 'martedì 8 dicembre 2026'], '2026-03-08': ['8 mar 2026'] },
    'pt-BR': { '2026-12-03': ['3 de dez de 2026', '3 de dezembro de 2026', '3 dez. 2026'] },
    de: { '2026-12-03': ['3. Dezember 2026', '3. Dez. 2026', '3 Dez 2026', '3.12.26'], '2026-03-03': ['3. März 2026', '3. Mär 2026', '3 Marz 2026'], '2026-09-03': ['3. Sept. 2026', '3. Sep 2026'] },
    ro: { '2026-12-08': ['marți, 8 decembrie 2026'], '2026-03-03': ['marți, 3 martie 2026'] },
    ru: { '2026-12-03': ['3 декабря 2026 г.', '3 декабрь 2026', '3 дек. 2026'], '2026-05-03': ['3 мая 2026', '3 май 2026'] },
    pl: { '2026-12-03': ['3 grudnia 2026', '3 grudzień 2026', '3 gru 2026'] },
    // The Czech June is the beginning of the Czech July.
    cs: { '2026-06-03': ['3. června 2026', '3. červen 2026'], '2026-07-03': ['3. července 2026', '3. červenec 2026'], '2026-12-03': ['3. prosince 2026', '3. 12. 2026'] },
    el: { '2026-12-03': ['3 Δεκεμβρίου 2026', '3 Δεκέμβριος 2026', '3 Δεκ 2026'] },
    tr: { '2026-12-03': ['3 Aralık 2026', '3 ARALIK 2026', '3 aralik 2026'], '2026-08-03': ['3 Ağustos 2026', '3 agu 2026'] },
    hu: { '2026-12-03': ['2026. december 3.', '2026. dec. 3., csütörtök', '3 dec 2026'], '2026-12-09': ['2026. dec. 9., sze'] },
    fi: { '2026-12-03': ['3. joulukuuta 2026', '3 joulukuu 2026', '3.12.2026'] },
    he: { '2026-12-03': ['3 בדצמבר 2026', '3 דצמבר 2026', '3 בדצמ׳ 2026'] },
    // Two words, of which each names another month as well.
    'ar-IQ': { '2026-12-03': ['٣ كانون الأول ٢٠٢٦', '3 كانون الأول 2026'], '2026-01-03': ['3 كانون الثاني 2026'], '2026-10-03': ['3 تشرين الأول 2026'] },
    ja: { '2026-12-03': ['2026年12月3日', '2026/12/3'] },
    vi: { '2026-12-03': ['3 tháng 12, 2026', '3 thg 12, 2026'] },
  };
  for (const [locale, dates] of Object.entries(typed)) for (const [date, texts] of Object.entries(dates)) for (const text of texts) {
    expect(localDateText(text, locale), `${locale}: ${text}`).toBe(date);
  }
});
test('the digits of every script are read, whatever the language of the page', () => {
  for (const digits of ['0123456789', '٠١٢٣٤٥٦٧٨٩', '۰۱۲۳۴۵۶۷۸۹', '०१२३४५६७८९', '০১২৩৪৫৬৭৮৯', '๐๑๒๓๔๕๖๗๘๙', '༠༡༢༣༤༥༦༧༨༩', '၀၁၂၃၄၅၆၇၈၉', '០១២៣៤៥៦៧៨៩', '０１２３４５６７８９', '𝟎𝟏𝟐𝟑𝟒𝟓𝟔𝟕𝟖𝟗𝟘𝟙']) {
    expect(localDigits(` ${digits}‎ `), digits).toBe('012345678901'.slice(0, [...digits].length));
  }
  expect(localDateText('٣/١٢/٢٠٢٦', 'en-GB')).toBe('2026-12-03');
  expect(localDateText('2026 ལོའི་ཟླ་༡ཚེས་3', 'bo')).toBe('2026-01-03');
  expect(localTimeText('٠٩:٣٠', 'en-US')).toBe('09:30');
});
test('a text that can mean two dates, or none, is not a date', () => {
  for (const text of ['3 Ju 2026', '3 J 2026', 'Jan 3 Feb 2026', '3 Dec 10 26', '3 Foo 2026', '3 Dec', 'Dec 2026', 'December', '3 2026', '']) {
    expect(localDateText(text, 'en-US'), text).toBeUndefined();
  }
  expect(localDateText('3 jui 2026', 'fr'), 'juin or juillet').toBeUndefined();
});
test('every date a locale writes can be typed again: short, in full, and with its weekday', () => {
  const locales = 'en-US en-GB en-CA en-AU fr-FR fr-CA es-ES es-MX pt-BR pt-PT it de de-AT nl sv nb da fi is et lv lt pl cs sk hu ro bg ru uk sr sr-Latn hr sl mk sq el tr az kk ky uz hy ka he ar ar-EG ar-IQ ar-MA fa ur hi bn ta te ml mr gu pa kn si th lo km my vi id ms fil ja ko zh-CN zh-TW sw am af eu ca gl cy ga'.split(' ');
  const missed: string[] = [];
  for (const locale of locales) for (const style of ['medium', 'long', 'full'] as const) {
    const format = new Intl.DateTimeFormat(locale, { dateStyle: style, calendar: 'gregory', timeZone: 'UTC' });
    for (let month = 1; month <= 12; month++) {
      const date = `2026-${String(month).padStart(2, '0')}-23`;
      const text = format.format(new Date(date));
      const read = localDateText(text, locale);
      if (read !== date) missed.push(`${locale}: ${text} → ${read}`);
    }
  }
  expect(missed).toEqual([]);
});
test('a year typed in the calendar a language has as its own is stored as the Gregorian one', () => {
  const typed: Record<string, Record<string, string[]>> = {
    th: { '2026-12-02': ['2/12/2569', '2 ธ.ค. 2569', '2 ธันวาคม 2569', '2569-12-02', '2/12/2026', '2 ธ.ค. 2026'], '2028-02-29': ['29/2/2571'] },
    fa: { '2026-12-02': ['۱۴۰۵/۹/۱۱', '1405/9/11', '1405-09-11', '2026/12/2'], '2025-03-20': ['1403/12/30'] },
    // Elsewhere a year is the one that was typed.
    en: { '2569-12-02': ['12/2/2569'] },
  };
  for (const [locale, dates] of Object.entries(typed)) for (const [date, texts] of Object.entries(dates)) for (const text of texts) {
    expect(localDateText(text, locale), `${locale}: ${text}`).toBe(date);
  }
  // Not every calendar is written in numbers. There a date is read as it stands.
  for (const calendar of ['chinese', 'dangi', 'hebrew']) for (const date of ['2026-12-03', '5787-03-24']) expect(localDateText(date, `en-u-ca-${calendar}`), calendar).toBe(date);
  // A day that this calendar does not have (its year 1405 is no leap year), and a Persian year behind a Gregorian month.
  for (const text of ['1405/12/30', '1405/13/1', '11 دسامبر 1405']) expect(localDateText(text, 'fa') || undefined, text).toBeUndefined();
  const missed: string[] = [];
  for (const [locale, calendar] of [['th', 'buddhist'], ['fa', 'persian'], ['ps', 'persian']] as const) {
    const own = new Intl.DateTimeFormat(`${locale}-u-ca-${calendar}`, { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
    for (let day = Date.UTC(2024, 0, 1); day < Date.UTC(2029, 0, 1); day += 5 * 864e5) {
      const date = new Date(day).toISOString().slice(0, 10);
      const text = own.format(day);
      const read = localDateText(text, locale);
      if (read !== date) missed.push(`${locale}: ${text} → ${read}, not ${date}`);
    }
  }
  expect(missed).toEqual([]);
});
test('every time a locale writes can be typed again, with its words for the part of the day before or behind it', () => {
  const locales = 'en-US en-GB en-CA en-AU fr-FR fr-CA es-ES es-MX es-US es-AR es-CL es-CO es-PE es-PH pt-BR pt-PT it de nl sv nb da fi is et lv lt pl cs sk hu ro bg ru uk sr sr-Latn hr sl mk sq el tr az kk ky uz hy ka he ar ar-EG ar-IQ ar-MA fa ur hi bn ta te ml mr gu pa kn si th lo km my vi id ms fil ja ko zh-CN zh-TW zh-HK sw am af eu ca gl cy ga'.split(' ');
  const missed: string[] = [];
  // With "in the morning" too, in every way a language says it: "9:05 de la mañana", "9:05 صباحًا".
  for (const locale of locales) for (const clock of [{}, { hour12: true }, { hour12: false }, { hour12: true, dayPeriod: 'short' }, { hour12: true, dayPeriod: 'long' }] as const) {
    // Armenian puts an ending behind the figures there: "գիշերը 1:05-ին".
    if (locale === 'hy' && 'dayPeriod' in clock) continue;
    const format = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC', ...clock });
    for (let hour = 0; hour < 24; hour++) {
      const time = `${String(hour).padStart(2, '0')}:05`;
      const text = format.format(Date.parse(`2026-12-03T${time}Z`));
      const read = parseTime(localTimeText(text, locale));
      if (read !== time) missed.push(`${locale}: ${text} → ${read}`);
    }
  }
  expect(missed).toEqual([]);
  const typed: Record<string, Record<string, string[]>> = {
    'es-CO': { '14:45': ['2:45 p. m.', '2:45 p. m.', '2:45 p.m.', '2:45 pm', '245pm', '14:45'] },
    'fr-CA': { '14:45': ['14 h 45', '14h45', '14:45', '1445'], '14:00': ['14 h', '14'] },
    'zh-TW': { '20:30': ['晚上8:30', '下午8:30', '20:30'], '05:30': ['清晨5:30', '上午5:30'] },
    ja: { '12:05': ['午後0:05', '12:05'], '00:05': ['午前0:05'] },
    // Another word of the language can stand inside of this one: the "am" of "9 a. m." in "9 de la mañana".
    es: { '09:00': ['9 de la mañana'], '20:30': ['8:30 de la noche', '8.30 p. m.'], '12:00': ['12 del mediodía'], '12:30': ['12:30 de la tarde'] },
    pt: { '09:00': ['9 da manhã'] },
    id: { '20:00': ['8 malam'] },
    ar: { '20:00': ['٨:٠٠ مساءً', '8 مساءً'], '09:00': ['9 صباحًا', '9 ص'] },
    fr: { '09:00': ['9 h du matin'], '20:30': ['8 h 30 du soir'] },
    // Without a colon the first figure of three is the hour.
    ko: { '20:30': ['저녁 830', '저녁 8:30'], '14:45': ['오후 245'] },
    hi: { '20:30': ['रात 830'] },
    // As a database writes it.
    en: { '14:30': ['14:30:00', '14:30:00.000', '2:30:00 PM'], '09:00': ['9', '9 am', '09:00'] },
  };
  for (const [locale, times] of Object.entries(typed)) for (const [time, texts] of Object.entries(times)) for (const text of texts) {
    expect(parseTime(localTimeText(text, locale)), `${locale}: ${text}`).toBe(time);
  }
  for (const text of ['25:00', '14:60', '13 pm', 'abc', '14:30:75', '']) expect(parseTime(localTimeText(text, 'en')), text).toBeUndefined();
  // Korean calls half past eight the evening, not the night: what does not fit is no time, and never one of the morning.
  expect(parseTime(localTimeText('밤 830', 'ko'))).toBeUndefined();
});
test('every date the library writes has the Gregorian year of the date fields, unless a calendar is asked for', () => {
  const cell = (locale: string) => String(formatValue('2026-12-02', { key: 'v', label: 'V', type: 'date' }, { v: '2026-12-02' }, locale));
  for (const locale of ['th', 'fa', 'ar-SA', 'en-US']) {
    const picker = new Intl.DateTimeFormat(locale, { calendar: 'gregory', dateStyle: 'medium', timeZone: 'UTC' }).format(new Date('2026-12-02'));
    expect([cell(locale), formatDate('2026-12-02', 'medium', locale)], locale).toEqual([picker, picker]);
  }
  expect(formatDate('2026-12-02', 'medium', 'th', false, { calendar: 'buddhist' })).toContain('2569');
  expect([formatDate('2026-12-02', 'medium', 'th-u-ca-buddhist'), cell('th-u-ca-buddhist')].filter((text) => text.includes('2569'))).toHaveLength(2);
});
test('relative time goes by the days, months and years of the calendar from a day on, and a word names only its own', () => {
  const cases: [now: string, date: string, said: string][] = [
    ['2026-12-22T08:00', '2026-12-20T23:00', '2 days ago'],
    ['2026-12-22T23:00', '2026-12-21T01:00', 'yesterday'],
    ['2026-12-22T09:00', '2026-12-21T22:00', '11 hours ago'],
    ['2026-12-22T22:00', '2026-12-24T01:00', 'in 2 days'],
    ['2026-12-22T12:00', '2026-12-15T12:00', 'last week'],
    ['2026-12-22T12:00', '2026-12-12T12:00', '1 week ago'],
    ['2026-03-14T12:00', '2026-02-10T12:00', 'last month'],
    ['2026-03-14T12:00', '2026-01-29T12:00', '1 month ago'],
    ['2026-12-20T12:00', '2025-12-10T12:00', 'last year'],
    ['2027-01-05T12:00', '2025-12-30T12:00', '1 year ago'],
    // A date without a time is a day, whatever the time is now.
    ['2026-12-22T15:00', '2026-12-22', 'today'],
    ['2026-12-22T00:10', '2026-12-23', 'tomorrow'],
    ['2026-12-22T15:00', '2026-12-23', 'tomorrow'],
    ['2026-12-22T15:00', '2026-12-21', 'yesterday'],
    // At its end a unit gives way to the next one.
    ['2026-12-22T12:00:00', '2026-12-22T11:00:01', '1 hour ago'],
    ['2026-12-22T12:00:00', '2026-12-21T12:00:01', 'yesterday'],
    ['2026-12-22T23:50', '2026-12-22T00:05', '24 hours ago'],
    ['2026-12-22T12:00:00', '2025-12-27T12:00:00', 'last year'],
    // Nights of 23 and 25 hours: the clocks change in New York.
    ['2026-03-08T23:00', '2026-03-07T12:00', 'yesterday'],
    ['2026-03-09T12:00', '2026-03-07T12:00', '2 days ago'],
    ['2026-11-01T23:30', '2026-11-01', 'today'],
    ['2026-11-02T12:00', '2026-10-31T12:00', '2 days ago'],
  ];
  inEveryZone((zone) => {
    for (const [now, date, said] of cases) expect(formatRelative(date, new Date(now), 'en-US'), `${zone}: ${date} at ${now}`).toBe(said);
    expect(formatRelative('2026-12-21', new Date('2026-12-22T15:00'), 'en-US', 'always'), zone).toBe('1 day ago');
  });
});
test('a date without a time is that calendar day in every time zone, also with one asked for', () => {
  inEveryZone((zone, behind) => {
    for (const options of [{}, ...Object.keys(ZONES).map((timeZone) => ({ timeZone }))]) {
      const where = `${zone}, written with ${JSON.stringify(options)}`;
      expect(formatDate('2026-12-03', 'medium', 'en-US', false, options), where).toBe('Dec 3, 2026');
      expect(formatDate('2026-12-03', 'full', 'en-US', false, options), where).toBe('Thursday, December 3, 2026');
      expect(formatDate('2026-12-03', 'medium', 'en-US', true, options).replace(/\s/g, ' '), where).toBe('Dec 3, 2026, 12:00 AM');
    }
    // A moment belongs to a time zone: the reader's, or the one asked for.
    const evening = '2026-12-03T20:00:00Z';
    expect(formatDate(evening, 'medium', 'en-US'), zone).toBe(behind < 0 ? 'Dec 4, 2026' : 'Dec 3, 2026');
    expect(formatDate(new Date(evening), 'medium', 'en-US', false, { timeZone: 'Asia/Kolkata' }), zone).toBe('Dec 4, 2026');
  });
});
test('a table column writes a day and a clock time as they are, whatever time zone it asks for', () => {
  const cell = (value: unknown, type: ColumnType, timeZone?: string) =>
    String(formatValue(value, { key: 'v', label: 'V', type, ...(timeZone ? { formatOptions: { timeZone } } : {}) }, { v: value }, 'en-US')).replace(/\s/g, ' ');
  inEveryZone((zone) => {
    for (const asked of [undefined, ...Object.keys(ZONES)]) {
      const where = `${zone}, written with ${asked}`;
      expect(cell('2026-12-03', 'date', asked), where).toBe('Dec 3, 2026');
      expect(cell('2026-12-03', 'datetime', asked), where).toBe('Dec 3, 2026, 12:00 AM');
      expect(cell('09:30', 'time', asked), where).toBe('9:30 AM');
    }
    expect(cell('2026-12-03T20:00:00Z', 'date', 'Asia/Kolkata'), zone).toBe('Dec 4, 2026');
    expect(cell('nope', 'date', 'UTC'), zone).toBe('nope');
  });
});
test('the CSV of a table holds the day and the time that its cells show', () => {
  const csv = (v: unknown, type?: ColumnType, timeZone?: string) => toCsv([{ key: 'v', label: 'V', type, formatOptions: { timeZone } }], [{ v }]).split('\r\n')[1];
  inEveryZone((zone) => {
    const midnight = new Date(2026, 11, 2);
    expect(csv(midnight, 'date'), zone).toBe('2026-12-02');
    expect(csv(midnight, 'datetime'), zone).toBe('2026-12-02 00:00:00');
    expect(csv(new Date(2026, 11, 2, 14, 5, 9), 'time'), zone).toBe('14:05:09');
    expect(csv(new Date(2026, 11, 2, 14, 5, 9)), zone).toBe('2026-12-02 14:05:09');
    const evening = new Date('2026-12-03T20:00:00Z');
    expect(csv(evening, 'date', 'Asia/Kolkata'), zone).toBe('2026-12-04');
    expect(csv(evening, 'datetime', 'Asia/Kolkata'), zone).toBe('2026-12-04 01:30:00');
    // Text is written as the app gave it, and so is what is no date.
    expect(csv('2026-12-03T20:00:00Z', 'date'), zone).toBe('2026-12-03T20:00:00Z');
    expect(csv(new Date(NaN), 'date'), zone).toBe('Invalid Date');
    expect(csv(midnight, 'date', 'Nowhere/Here'), zone).toBe('2026-12-02');
  });
});
