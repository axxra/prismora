/**
 * Days, times and numbers in a real browser: what a field takes as a day or a time, wherever the reader is and in
 * whatever language, what a countdown and a relative time say, a plan of a day on the screen and on paper, and that no
 * element says an English word in another language. The helpers behind them are packages/elements/test/local-date.test.ts;
 * the hours of a scheduler when the clocks change are in workflows.test.ts. Runs in Chrome, Firefox and WebKit.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { CATALOG } from '../packages/elements/src/catalog';
import { fr } from '../packages/elements/src/utils/fr';
import type { provideMessages } from '../packages/elements/src/utils/locale';
import { openLooks } from './looks';
import { BROWSER, launch, serve, until, updated } from './serve';

/** The library, in the page. */
declare const Prismora: { provideMessages: typeof provideMessages };

setDefaultTimeout(30_000);
let browser: Browser;
let server: ReturnType<typeof serve>;

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

/** The same moment is the 22nd in New York, and the 23rd in India and on Kiritimati. */
const NOW = '2026-12-22T20:00:00.000Z';
const TODAY = { 'America/New_York': '2026-12-22', 'Asia/Kolkata': '2026-12-23', 'Pacific/Kiritimati': '2026-12-23' };

interface Place { zone?: string; now?: string; lang?: string; viewport?: { width: number; height: number } }
/** Markup in a page that a reader in this time zone opens at this moment (their clock goes on from there), and what the console said. */
async function on(html: string, use: (page: Page, said: string[]) => Promise<void>, { zone = 'America/New_York', now = NOW, lang = 'en', ...options }: Place = {}): Promise<void> {
  const { page, errors } = await openLooks(browser, server.port, '', { timezoneId: zone, ...options });
  const said: string[] = [];
  page.on('console', (message) => { if (message.type() === 'warning') said.push(message.text()); });
  page.setDefaultTimeout(5000);
  try {
    await page.clock.install({ time: now });
    await page.evaluate(({ html, lang }) => {
      document.documentElement.lang = lang;
      const stage = document.getElementById('stage');
      if (stage) stage.innerHTML = html;
    }, { html, lang });
    await updated(page);
    await use(page, said);
    expect(errors).toEqual([]);
  } finally { await page.context().close(); }
}
const set = (page: Page, selector: string, props: object) => page.locator(selector).evaluate((el, props) => { Object.assign(el, props); }, props).then(() => updated(page));
/** What a field shows, what it holds and what is wrong with it. */
const field = (page: Page, selector: string) => page.locator(selector).evaluate((el) => ({
  shown: el.shadowRoot?.querySelector('input')?.value.replace(/\s/g, ' '), value: String(Reflect.get(el, 'value')), wrong: String(Reflect.get(el, 'internals').validationMessage),
}));
/** Type into a field over what is there, and leave it. */
async function type(page: Page, selector: string, text: string): Promise<void> {
  await page.locator(`${selector} input`).fill(text);
  await page.keyboard.press('Tab');
  await updated(page);
}

describe('a day in a setting', () => {
  for (const [zone, today] of Object.entries(TODAY)) test(`\`new Date().toISOString()\` is today in ${zone}`, () => on(`
    <pm-calendar id="from" min="${NOW}"></pm-calendar><pm-calendar id="to" max="${NOW}"></pm-calendar><pm-calendar id="next" min="2027-01"></pm-calendar><pm-date-picker label="Day" min="${NOW}" max="2027-1-5"></pm-date-picker>
    <pm-scheduler label="Plan" view="day" date="${NOW}"></pm-scheduler>`, async (page) => {
    const day = Number(today.slice(8));
    const days = (id: string) => page.locator(`#${id} .pm-day:not([data-outside])`).evaluateAll((all) => all.flatMap((d) => (d.ariaDisabled === 'true' ? [] : Number(d.textContent))));
    expect(await days('from')).toEqual(Array.from({ length: 32 - day }, (_, i) => day + i));
    expect(await days('to')).toEqual(Array.from({ length: day }, (_, i) => 1 + i));
    // It opens at the first month there is to choose from: the whole of January, wherever the reader is.
    expect(await days('next')).toEqual(Array.from({ length: 31 }, (_, i) => 1 + i));
    expect(await page.locator('pm-scheduler .pm-scheduler-title').innerText()).toContain(`December ${day}, 2026`);
    await type(page, 'pm-date-picker', `12/${day - 1}/2026`);
    expect(await field(page, 'pm-date-picker')).toMatchObject({ wrong: `Choose a date between Dec ${day}, 2026 and Jan 5, 2027.` });
    for (const [text, value] of [[`12/${day}/2026`, today], ['1/5/2027', '2027-01-05']] as const) {
      await type(page, 'pm-date-picker', text);
      expect(await field(page, 'pm-date-picker')).toMatchObject({ value, wrong: '' });
    }
  }, { zone }));

  test('a setting that cannot be used draws the default, and the console says so once', () => on(`
    <pm-calendar min="someday" first-day="9" months="x" view="weeks"></pm-calendar><pm-calendar max="2026-02-31"></pm-calendar>
    <pm-scheduler label="Plan" date="soon" view="year" week-start="8" start-hour="x" end-hour="30"></pm-scheduler><pm-scheduler label="Plan" week-start="-1"></pm-scheduler>`, async (page, said) => {
    expect(await page.locator('pm-calendar').evaluateAll((all) => all.map((el) => [el.shadowRoot?.querySelectorAll('.pm-day').length, el.shadowRoot?.querySelector('th')?.abbr, el.shadowRoot?.querySelectorAll('[aria-disabled]').length]))).toEqual([[42, 'Sunday', 0], [42, 'Sunday', 0]]);
    const plan = page.locator('pm-scheduler').first();
    expect(await plan.evaluate((el) => {
      const parts = (selector: string) => [...(el.shadowRoot?.querySelectorAll(selector) ?? [])].map((part) => (part.ariaLabel ?? part.textContent).replace(/\s/g, ' '));
      return { title: parts('.pm-scheduler-title')[0], first: parts('h3')[0], days: parts('h3').length, hours: [parts('.pm-scheduler-times > span')[0], parts('.pm-scheduler-times > span').at(-1)] };
    })).toEqual({ title: 'Dec 21 – 27, 2026', first: 'Monday, December 21', days: 7, hours: ['7 AM', '7 PM'] });
    // Drawn again, or a second one with the same setting: nothing more is said.
    await set(page, 'pm-calendar >> nth=0', { value: '2026-12-01' });
    expect(said.map((text) => /<(\S+)> cannot use (\S+=".*?")/.exec(text)?.slice(1).join(' ')).sort()).toEqual([
      'pm-calendar first-day="9"', 'pm-calendar max="2026-02-31"', 'pm-calendar min="someday"', 'pm-calendar months="x"', 'pm-calendar view="weeks"',
      'pm-scheduler date="soon"', 'pm-scheduler end-hour="30"', 'pm-scheduler start-hour="x"', 'pm-scheduler view="year"', 'pm-scheduler week-start="8"',
    ]);
  }));

  test('a calendar ends with the years that a date can have, and one after them is no setting', () => on(`
    <pm-calendar id="last" value="9999-12-31"></pm-calendar><pm-calendar id="two" months="2" value="9999-12-31"></pm-calendar><pm-calendar id="first" value="0001-01-01"></pm-calendar>
    <pm-date-picker label="Day" min="275760-09-13"></pm-date-picker><pm-scheduler label="Plan" date="275760-09-13"></pm-scheduler>`, async (page, said) => {
    const look = (id: string) => page.locator(`#${id}`).evaluate((el) => {
      const all = (selector: string) => [...(el.shadowRoot?.querySelectorAll(selector) ?? [])];
      return { title: all('.pm-calendar-title')[0]?.textContent.trim(), days: all('.pm-day:not([data-blank]):not([data-outside])').length, chosen: all('[aria-selected="true"]').map((day) => day.ariaLabel), ends: all('.nav button').map((arrow) => arrow.ariaDisabled) };
    });
    const last = { title: 'December 9999', days: 31, chosen: ['Friday, December 31, 9999'], ends: [null, 'true'] };
    expect(await look('last')).toEqual(last);
    for (const key of ['ArrowRight', 'ArrowDown', 'PageDown', 'Shift+PageDown']) await page.locator('#last .pm-day[tabindex="0"]').press(key);
    await updated(page);
    expect(await look('last')).toEqual(last);
    expect(await look('two')).toEqual({ ...last, title: 'November 9999 – December 9999', days: 61 });
    expect(await look('first')).toEqual({ title: 'January 1', days: 31, chosen: ['Monday, January 1, 1'], ends: ['true', null] });
    await page.locator('#first .pm-day[tabindex="0"]').press('ArrowUp');
    await page.locator('#first .nav button').last().click();
    await updated(page);
    expect(await look('first')).toEqual({ title: 'February 1', days: 28, chosen: [], ends: [null, null] });
    await type(page, 'pm-date-picker', '2026-12-24');
    expect(await field(page, 'pm-date-picker')).toMatchObject({ value: '2026-12-24', wrong: '' });
    expect(await page.locator('.pm-scheduler-title').textContent()).toContain('2026');
    expect(said.map((text) => /<(\S+)> cannot use (\S+)=/.exec(text)?.slice(1).join(' ')).sort()).toEqual(['pm-date-picker min', 'pm-scheduler date']);
  }));
});

describe('a range of days', () => {
  test('after the app sets a value, the next day chosen begins a new range', () => on('<pm-calendar range></pm-calendar>', async (page) => {
    const pick = async (day: number) => { await page.locator('.pm-day:not([data-outside])', { hasText: new RegExp(`^${day}$`) }).click(); return page.locator('pm-calendar').evaluate((el) => Reflect.get(el, 'value')); };
    expect([await pick(15), await pick(17)]).toEqual(['2026-12-15/', '2026-12-15/2026-12-17']);
    for (const value of ['', '2026-12-01/2026-12-03']) {
      expect(await pick(15)).toBe('2026-12-15/');
      await set(page, 'pm-calendar', { value });
      expect([await pick(20), await pick(24)], `the app sets "${value}"`).toEqual(['2026-12-20/', '2026-12-20/2026-12-24']);
    }
  }));

  // Text that is composed, as every key on Android is, cannot be refused by the page. Only Chrome can be driven like that.
  test.if(BROWSER === 'chromium')('text composed in the field of a range does not stay', () => on('<pm-date-picker label="Dates" range value="2026-12-01/2026-12-05"></pm-date-picker>', async (page) => {
    await page.locator('pm-date-picker input').focus();
    const keyboard = await page.context().newCDPSession(page);
    for (const text of ['1', '12', '12/9']) await keyboard.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
    await keyboard.send('Input.insertText', { text: '12/9' });
    await updated(page);
    expect(await field(page, 'pm-date-picker')).toEqual({ shown: 'Dec 1, 2026 – Dec 5, 2026', value: '2026-12-01/2026-12-05', wrong: '' });
  }));
});

describe('a time', () => {
  test('with seconds, as a database writes it, is one; what is none is shown as it came, and refused', () => on(`<form>${[['14:30:00', ''], ['25:00', ''], ['noon', 'required']].map(([value, attrs], i) => `<pm-time-picker name="t${i}" label="At" value="${value}" ${attrs}></pm-time-picker>`).join('')}</form>`, async (page) => {
    expect(await field(page, '[name="t0"]')).toEqual({ shown: '2:30 PM', value: '14:30:00', wrong: '' });
    expect(await field(page, '[name="t1"]')).toEqual({ shown: '25:00', value: '25:00', wrong: 'Enter a valid time.' });
    expect(await field(page, '[name="t2"]')).toEqual({ shown: 'noon', value: 'noon', wrong: 'Enter a valid time.' });
    await type(page, '[name="t1"]', '15:00');
    expect(await field(page, '[name="t1"]')).toEqual({ shown: '3:00 PM', value: '15:00', wrong: '' });
  }));

  test('chosen from the list is a time, whatever the step', () => on(['0', '', '15min', '-5', '90'].map((step) => `<pm-time-picker label="At" step="${step}"></pm-time-picker>`).join(''), async (page) => {
    for (const at of await page.locator('pm-time-picker').all()) {
      await at.locator('button[part="trigger"]').click();
      await at.locator('.pm-time-col >> nth=0').locator('.pm-option', { hasText: /^3$/ }).click();
      expect(await at.evaluate((el) => Reflect.get(el, 'value'))).toMatch(/^15:[0-5]\d$/);
      await page.keyboard.press('Escape');
    }
  }));

  test('from a time in the evening to one in the morning is a night, and a limit without its zero is the same limit', () => on(`
    <input type="time" min="22:00" max="06:00"><pm-time-picker label="Night" hour-cycle="24" min="22:00" max="06:00"></pm-time-picker>
    <pm-time-picker label="Day" hour-cycle="24" min="9:00" max="17:00"></pm-time-picker>`, async (page) => {
    const hours = async (label: string) => {
      const box = page.locator(`pm-time-picker[label="${label}"]`);
      await box.locator('button[part="trigger"]').click();
      const free = await box.locator('.pm-time-col >> nth=0').locator('.pm-option:not([aria-disabled="true"])').allInnerTexts();
      await page.keyboard.press('Escape');
      return free.map(Number);
    };
    expect(await hours('Night')).toEqual([0, 1, 2, 3, 4, 5, 6, 22, 23]);
    expect(await hours('Day')).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17]);
    for (const value of ['23:00', '22:00', '06:00', '06:01', '12:00', '21:59']) {
      await set(page, 'pm-time-picker[label="Night"]', { value });
      // As the browser's own field has it. (WebKit knows no such range.)
      const native = await page.locator('input[type="time"]').evaluate((el, value) => Object.assign(el, { value }).matches(':valid'), value);
      const { wrong } = await field(page, 'pm-time-picker[label="Night"]');
      expect(wrong, value).toBe(value > '06:00' && value < '22:00' ? 'Choose a time between 22:00 and 06:00.' : '');
      if (BROWSER !== 'webkit') expect(!wrong, value).toBe(native);
    }
  }));

  test('is typed as the language writes it, and an empty field shows how that is', async () => {
    // (Korean words for the parts of a day: not every build of WebKit has them.)
    const EMPTY = { 'es-CO': 'h:mm a. m.', 'fr-CA': 'hh h mm', 'en-US': 'h:mm AM', ko: 'MORNING h:mm', de: 'hh:mm' };
    for (const [lang, empty] of Object.entries(EMPTY)) await on('<pm-time-picker label="A" value="14:45"></pm-time-picker>', async (page) => {
      const shown = await page.evaluate((lang) => new Intl.DateTimeFormat(lang, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(Date.UTC(2000, 0, 1, 14, 45)).replace(/\s/g, ' '), lang);
      expect(await field(page, 'pm-time-picker'), lang).toMatchObject({ shown, wrong: '' });
      const morning = await page.evaluate((lang) => new Intl.DateTimeFormat(lang, { hour: 'numeric', hour12: true }).formatToParts(new Date(2000, 0, 1, 9)).find(({ type }) => type === 'dayPeriod')?.value ?? '', lang);
      expect((await page.locator('pm-time-picker input').getAttribute('placeholder')), lang).toBe(empty.replace('MORNING', morning));
      // An hour later, written like that.
      await type(page, 'pm-time-picker', shown.replace(/14|2/, (hour) => String(Number(hour) + 1)));
      expect(await field(page, 'pm-time-picker'), lang).toMatchObject({ value: '15:45', wrong: '' });
    }, { lang });
  });
});

describe('pm-countdown', () => {
  const heard = (page: Page) => page.evaluate(() => Number(document.body.dataset.over ?? 0));
  const listen = (page: Page) => page.evaluate(() => { const { dataset } = document.body; document.addEventListener('pm-complete', () => { dataset.over = String(Number(dataset.over ?? 0) + 1); }); });

  for (const [zone, midnight] of [['America/New_York', '2027-01-01T05:00:00Z'], ['Asia/Kolkata', '2026-12-31T18:30:00Z'], ['Pacific/Kiritimati', '2026-12-31T10:00:00Z']] as const) {
    test(`to a date ends when that day begins, in ${zone}`, () => on('', async (page) => {
      await listen(page);
      await page.locator('#stage').evaluate((el) => { el.innerHTML = '<pm-countdown to="2027-01-01" label="Launch in"></pm-countdown>'; });
      await updated(page);
      expect(await page.locator('pm-countdown [role="timer"]').getAttribute('aria-label')).toBe('Launch in 2 hours');
      await page.clock.fastForward(2 * 3600_000 - 60_000);
      expect(await heard(page)).toBe(0);
      await page.clock.fastForward(61_000);
      expect(await until(() => heard(page), (n) => n > 0)).toBe(1);
    }, { zone, now: new Date(Date.parse(midnight) - 2 * 3600_000).toISOString() }));
  }

  test('is not over before it knows its end', () => on('', async (page) => {
    await listen(page);
    await page.locator('#stage').evaluate((el) => { el.append(document.createElement('pm-countdown')); });
    await updated(page);
    expect(await heard(page)).toBe(0);
    await set(page, 'pm-countdown', { to: '90' });
    expect(await heard(page)).toBe(0);
    await set(page, 'pm-countdown', { to: '2026-12-01' });
    expect(await heard(page)).toBe(1);
  }));

  test('has the words, the plural and the digits of the language', async () => {
    const LANGUAGES = {
      en: { left: 'Left 1 day, 1 hour', words: ['day', 'hour', 'min', 'sec'], first: '01', inline: '1d 1h 0m 0s' },
      de: { left: 'Left 1 Tag, 1 Stunde', words: ['Tag', 'Stunde', 'Min.', 'Sek.'], first: '01', inline: '1 T HOUR 0 Min. 0 Sek.' },
    };
    const read = (page: Page) => page.locator('pm-countdown').evaluateAll(([blocks, inline]) => {
      const parts = (selector: string) => [...(blocks?.shadowRoot?.querySelectorAll(selector) ?? [])].map((part) => part.textContent);
      return {
        left: blocks?.shadowRoot?.querySelector('[role="timer"]')?.ariaLabel, words: parts('.pm-countdown-label'), first: parts('.pm-countdown-value')[0],
        inline: [...(inline?.shadowRoot?.querySelectorAll('.pm-countdown-unit') ?? [])].map((unit) => unit.textContent.trim()).join(' ').replace(/\s/g, ' '),
      };
    });
    const html = `<pm-countdown to="90000" label="Left"></pm-countdown><pm-countdown to="90000" variant="inline"></pm-countdown>`;
    for (const [lang, is] of Object.entries(LANGUAGES)) await on(html, async (page) => {
      // The short form of an hour is another one in another release of the browser's language data.
      const hour = await page.evaluate((lang) => new Intl.NumberFormat(lang, { style: 'unit', unit: 'hour', unitDisplay: 'narrow' }).format(1).replace(/\s/g, ' '), lang);
      expect(await read(page), lang).toEqual({ ...is, inline: is.inline.replace('HOUR', hour) });
    }, { lang });
    await on(html, async (page) => {
      const { left, words, first } = await read(page);
      expect([first, left?.replace(/[^a-z]/gi, ''), words.join().replace(/[^a-z]/gi, '')]).toEqual(['٠١', 'Left', '']);
    }, { lang: 'ar-EG' });
  });
});

describe('a date that is read', () => {
  test('"today" is "yesterday" after midnight', () => on('<pm-relative-time datetime="2026-12-22"></pm-relative-time><pm-relative-time datetime="2026-12-20T23:00"></pm-relative-time>', async (page) => {
    const said = () => page.locator('pm-relative-time time').allInnerTexts();
    expect(await said()).toEqual(['today', '2 days ago']);
    expect(await page.locator('pm-relative-time time').first().getAttribute('title')).toBe('Tuesday, December 22, 2026');
    await page.clock.runFor(9 * 3600_000 + 1000); // from 3 PM
    expect(await until(said, ([first]) => first === 'yesterday')).toEqual(['yesterday', '3 days ago']);
  }));

  test('has one calendar in every element of a page, also where the language has another one of its own', async () => {
    const columns = '[{"key":"day","label":"Day","type":"date"}]';
    const rows = '[{"id":"1","day":"2026-12-02"}]';
    for (const [lang, own] of [['th', 2569], ['fa', 1405]] as const) {
      await on(`<pm-date-picker label="A" value="2026-12-02"></pm-date-picker><pm-table columns='${columns}' rows='${rows}'></pm-table><pm-data-table label="A" columns='${columns}' rows='${rows}'></pm-data-table>
        <pm-relative-time datetime="2026-12-02" format="datetime"></pm-relative-time>`, async (page) => {
        const { shown = '' } = await field(page, 'pm-date-picker');
        expect((await page.locator('pm-table td, pm-data-table td, pm-relative-time time').allInnerTexts()).map((text) => text.trim().replace(/\s/g, ' ')), lang).toEqual([shown, shown, shown]);
        // A year of that calendar is what people there may type.
        await type(page, 'pm-date-picker', lang === 'th' ? `2/12/${own}` : `${own}/9/11`);
        expect(await field(page, 'pm-date-picker'), lang).toEqual({ shown, value: '2026-12-02', wrong: '' });
      }, { lang });
    }
  });
});

describe('a number that counts', () => {
  test('has its value after it was moved, and on paper before it was seen', async () => {
    const { page } = await openLooks(browser, server.port, '<div id="a"><pm-format-number count-up duration="20000" value="48210"></pm-format-number></div><div id="b"></div><p style="block-size: 300vh"></p><pm-format-number id="below" count-up value="1250"></pm-format-number>', { reducedMotion: 'no-preference' });
    const shown = (selector: string) => page.locator(selector).evaluate((el) => el.shadowRoot?.querySelector('[aria-hidden]')?.textContent);
    expect(await until(() => shown('#a > *'), (text) => text !== '0')).not.toBe('48,210');
    await page.evaluate(() => { document.getElementById('b')?.append(document.querySelector('pm-format-number') ?? ''); });
    await updated(page);
    expect(await shown('#b > *')).toBe('48,210');
    expect(await shown('#below')).toBe('0');
    await page.emulateMedia({ media: 'print' });
    // As it is drawn: the box of the text is on its line, and only one of the two is there.
    expect(await page.locator('#below').evaluate((el) => [...(el.shadowRoot?.querySelectorAll('.pm-format-number > span') ?? [])].filter((part) => {
      const text = document.createRange();
      text.selectNodeContents(part);
      return text.getBoundingClientRect().width > 5 && getComputedStyle(part).clipPath === 'none' || getComputedStyle(part).display === 'contents';
    }).map((part) => part.textContent))).toEqual(['1,250']);
    await page.context().close();
  });
});

describe('pm-scheduler', () => {
  const EVENTS = (list: [title: string, start: string, end: string][]) => `events='${JSON.stringify(list.map(([title, start, end]) => ({ title, start, end })))}'`;

  test('on paper has the whole plan: every hour and every day, and nothing to press', () => on(`<pm-scheduler label="Plan" date="2026-12-22" ${EVENTS([['Early', '2026-12-21T08:00', '2026-12-21T09:00'], ['Evening course', '2026-12-27T18:00', '2026-12-27T19:30']])}></pm-scheduler>`, async (page) => {
    // The width of a sheet of A4 with the margins of a browser.
    const cut = () => page.locator('pm-scheduler').evaluate((el) => {
      const root = el.shadowRoot;
      const frame = root?.querySelector('.pm-scheduler')?.getBoundingClientRect();
      const scroll = root?.querySelector('.pm-scheduler-scroll')?.getBoundingClientRect();
      const inside = (part: Element) => { const box = part.getBoundingClientRect(); return !!frame && !!scroll && box.bottom <= Math.min(frame.bottom, scroll.bottom) + 1 && box.right <= frame.right + 1; };
      return {
        cut: [...(root?.querySelectorAll('.pm-scheduler-event, .pm-scheduler-day-head') ?? [])].filter((part) => !inside(part)).map((part) => part.querySelector('b')?.textContent),
        buttons: [...(root?.querySelectorAll('button:not(.pm-scheduler-event)') ?? [])].filter((part) => part.getClientRects().length).length, title: root?.querySelector('.pm-scheduler-title')?.getClientRects().length,
      };
    });
    expect((await cut()).cut).toContain('Evening course');
    await page.emulateMedia({ media: 'print' });
    expect(await cut()).toEqual({ cut: [], buttons: 0, title: 1 });
  }, { viewport: { width: 718, height: 1000 } }));

  test('short events one after another stand side by side, and can each be pressed', () => on(`<pm-scheduler label="Plan" view="day" date="2026-12-22" ${EVENTS([
    ['Call A', '2026-12-22T09:00', '2026-12-22T09:15'], ['Call B', '2026-12-22T09:15', '2026-12-22T09:30'], ['Call C', '2026-12-22T09:30', '2026-12-22T09:45'], ['Lunch', '2026-12-22T12:00', '2026-12-22T13:00'], ['Walk', '2026-12-22T13:00', '2026-12-22T14:00'],
  ])}></pm-scheduler>`, async (page) => {
    const boxes = await page.locator('pm-scheduler .pm-scheduler-event').evaluateAll((all) => all.map((el) => { const { left, right, top, bottom } = el.getBoundingClientRect(); return { title: el.querySelector('b')?.textContent, left, right, top, bottom }; }));
    expect(boxes.map(({ title }) => title)).toEqual(['Call A', 'Call B', 'Call C', 'Lunch', 'Walk']);
    const over = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.right > b.left + 1 && b.right > a.left + 1 && a.bottom > b.top + 1 && b.bottom > a.top + 1).map((b) => `${a.title} and ${b.title}`));
    expect(over).toEqual([]);
    // Events of an hour that only touch keep the whole width.
    expect(boxes.slice(3).map(({ left, right }) => Math.round(right - left))).toEqual([boxes[3], boxes[3]].map((box) => Math.round((box?.right ?? 0) - (box?.left ?? 0))));
    expect((boxes[3]?.right ?? 0) - (boxes[3]?.left ?? 0)).toBeGreaterThan(1.8 * ((boxes[0]?.right ?? 0) - (boxes[0]?.left ?? 0)));
  }));

  test('a month says which day is today, and the times of an event as the week does', () => on(`<pm-scheduler label="Plan" view="month" date="2026-12-22" ${EVENTS([['Trip', '2026-12-14', '2026-12-15']])}></pm-scheduler>`, async (page) => {
    expect(await page.locator('pm-scheduler .pm-scheduler-date[aria-current="date"]').evaluateAll((all) => all.map((el) => el.ariaLabel))).toEqual(['Tuesday, December 22']);
    expect((await page.locator('pm-scheduler .pm-scheduler-event').first().evaluate((el) => el.textContent)).replace(/\s+/g, ' ')).toBe('Trip, 12:00 AM to 12:00 AM');
  }));
});

test('with a pack for every message no element says an English word of its own', async () => {
  // Every letter of the messages is another one, in a language whose own words (days, months, units) have none of Latin.
  const pack = Object.fromEntries(Object.keys(fr).map((key) => [key, key.split(/(\{\w+\})/).map((part, i) => (i % 2 ? part : part.replace(/[a-z]/gi, 'ж'))).join('')]));
  const demos = CATALOG.filter((c) => !c.childOf).map(({ tag, demo }) => ({ tag, demo }));
  const more = [
    { tag: 'pm-chart', demo: '<pm-chart type="combo" labels="1,2" series=\'[{"name":"1","values":[1,2]},{"name":"2","values":[3,4]}]\'></pm-chart><pm-chart type="donut" labels="1,2" values="3,4"></pm-chart>' },
    { tag: 'pm-inline-edit', demo: '<pm-inline-edit></pm-inline-edit>' }, { tag: 'pm-input', demo: '<pm-input show-count maxlength="9"></pm-input>' },
    { tag: 'pm-avatar', demo: ['online', 'away', 'busy', 'offline'].map((status) => `<pm-avatar name="1" status="${status}"></pm-avatar>`).join('') },
    { tag: 'pm-scheduler', demo: '<pm-scheduler view="month"></pm-scheduler>' }, { tag: 'pm-countdown', demo: '<pm-countdown to="90000"></pm-countdown><pm-countdown to="90000" variant="inline"></pm-countdown>' },
  ];
  const { page } = await openLooks(browser, server.port, '');
  await page.evaluate((pack) => {
    document.documentElement.lang = 'uk';
    Prismora.provideMessages(document, { uk: pack });
  }, pack);
  const left = [];
  for (const { tag, demo } of [...demos, ...more]) {
    await page.locator('#stage').evaluate((el, demo) => { el.innerHTML = demo; }, demo);
    await updated(page);
    left.push(...await page.evaluate(({ tag, demo }) => {
      const words = (text: string) => text.match(/[a-z]{3,}/gi) ?? [];
      // What the page says itself, and what is the same in every language: keys, a currency's code, how an address begins.
      const own = new Set([...words(demo).map((word) => word.toLowerCase()), 'ctrl', 'shift', 'esc', 'usd', 'https']);
      const SAID = ['alt', 'aria-description', 'aria-label', 'aria-roledescription', 'aria-valuetext', 'placeholder', 'title'];
      return window.looks.all(document.getElementById('stage') ?? undefined).filter((el) => !el.matches('script, style')).flatMap((el) => [
        ...[...el.childNodes].flatMap((node) => (node instanceof Text ? node.data : [])), ...SAID.map((name) => el.getAttribute(name) ?? ''),
      ]).filter((text) => words(text).some((word) => !own.has(word.toLowerCase()))).map((text) => `${tag}: ${text.trim().replace(/\s+/g, ' ').slice(0, 80)}`);
    }, { tag, demo }));
  }
  await page.context().close();
  expect([...new Set(left)]).toEqual([]);
}, 60_000);
