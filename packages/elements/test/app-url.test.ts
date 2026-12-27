/** The address of a link that the app itself gives: any scheme, but none that runs script. */
import { expect, spyOn, test } from 'bun:test';
import { appUrl, safeUrl } from '../src/safe-url';

test.each([
  'https://example.com', '/docs', '?page=2', '#top', 'page.html', '//cdn.example.com/a.pdf', 'mailto:a@example.com', 'tel:+123', 'sms:+15551234567', 'webcal://example.com/team.ics',
  'geo:48.2,16.3', 'slack://channel?id=C1', 'blob:https://example.com/0b1c', 'data:text/csv,a%2Cb', 'data:text/plain;charset=utf-8,Hi', 'data:application/json;base64,e30=', 'data:image/png;base64,iVBORw0KGgo=',
  'data:text/calendar;charset=utf-8,BEGIN:VCALENDAR', 'data:text/vcard,BEGIN:VCARD', 'data:text/x-vcard,BEGIN:VCARD', 'data:application/zip;base64,UEsFBg==', 'data:image/jp2;base64,AAAA', 'data:audio/mp3;base64,SUQz', 'data:video/mp4;base64,AAAA',
  'data:application/vnd.ms-excel,a', 'data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,UEsDBA==',
])('stays: %s', (address) => { expect(appUrl(address)).toBe(address); });

test('an address that would run script is none, which the console says once', () => {
  const warn = spyOn(console, 'warn').mockImplementation(() => {});
  try {
    for (const address of [
      'javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'java\tscript:alert(1)', 'java\nscript:alert(1)', '\u0001javascript:alert(1)', 'vbscript:x', 'data:text/html,<script>alert(1)</script>',
      'data:text/html;base64,PHN2Zz4=', 'data:image/svg+xml,<svg onload=alert(1)>', 'data:text/csvx,a', 'data:application/xhtml+xml,x', 'data:image/x+xml,x', 'data:application/vnd.mozilla.xul+xml,x', 'data:text/xml,x', 'data:application/xml,x', 'DATA:text/html,x', 'data:,<script>',
    ]) expect(appUrl(address), address).toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain('"javascript:alert(1)" would run script');
  } finally { warn.mockRestore(); }
});

test('what is no text, or an empty one, is no address', () => {
  for (const value of [undefined, null, '', '  ', 5, {}]) expect(appUrl(value)).toBeUndefined();
});

test('an address that others wrote has no scheme in character references: HTML would read them', () => {
  for (const address of ['javascript&colon;x', 'javascript&#58;x', '&#106;avascript:x', 'javascript&Tab;:x']) expect(safeUrl(address), address).toBeUndefined();
  for (const address of ['/a&b;c', '?a=1&copy;', 'a&b', '#x&y;', 'https://example.com/?a=1&b;']) expect(safeUrl(address)).toBe(address);
});
