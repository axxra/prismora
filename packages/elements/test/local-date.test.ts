import { expect, test } from 'bun:test';
import { localDate, localDateText, localDay, localTimeText } from '../src/local-date';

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
test('morning and evening markers may come before the time', () => {
  for (const locale of ['ko-KR', 'zh-TW', 'ar-EG', 'el-GR']) {
    for (const hour of [2, 14]) {
      const text = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'UTC' }).format(Date.UTC(2028, 3, 4, hour, 5));
      expect(localTimeText(text, locale), locale).toMatch(hour === 2 ? /^0?2:05am$/ : /^0?2:05pm$/);
    }
  }
});
