import { expect, test } from 'bun:test';
import { localDate, localDateText, localDay, localDigits, localTimeText } from '../src/local-date';
import { type ColumnType, formatValue } from '../src/table-core';
import { formatDate } from '../src/utils/format';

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
test('morning and evening markers may come before the time', () => {
  for (const locale of ['ko-KR', 'zh-TW', 'ar-EG', 'el-GR']) {
    for (const hour of [2, 14]) {
      const text = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'UTC' }).format(Date.UTC(2028, 3, 4, hour, 5));
      expect(localTimeText(text, locale), locale).toMatch(hour === 2 ? /^0?2:05am$/ : /^0?2:05pm$/);
    }
  }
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
