import assert from 'node:assert/strict';
import type { Browser, BrowserContextOptions, Page } from 'playwright-core';
import { eventually, rendering, updated } from '../serve';

/** What the application hears: the element's id, the event, and what the element holds by then. */
type Heard = [id: string, type: string, holds: unknown];
declare global {
  interface Window { heard: Heard[] }
}

/**
 * Open the page with its script held back, as on a slow connection; `start` lets it arrive. With `loading` one of its
 * pictures never comes, so the page is not done loading either.
 */
async function visit(browser: Browser, url: string, { now, loading, ...context }: BrowserContextOptions & { now?: Date; loading?: boolean } = {}) {
  const page = await (await browser.newContext({ locale: 'en-US', ...context })).newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  if (now) await page.clock.setFixedTime(now);
  await page.addInitScript(() => {
    window.heard = [];
    for (const type of ['pm-input', 'pm-change', 'pm-complete', 'pm-toggle', 'pm-search', 'pm-open', 'pm-close', 'pm-load', 'pm-error']) {
      // The events of a picture stay on it, as those of an `<img>`: here they are heard on their way to it.
      document.addEventListener(type, ({ target }) => {
        if (target instanceof Element) window.heard.push([target.id, type, Reflect.get(target, ['checked', 'value', 'open'].find((name) => name in target) ?? '')]);
      }, ['pm-load', 'pm-error'].includes(type));
    }
  });
  let arrive = () => {};
  const script = new Promise<void>((resolve) => { arrive = resolve; });
  await page.route('**/visitor-client.js', async (route) => { await script; await route.continue(); });
  if (loading) await page.route('**/slow.png', () => {});
  await Promise.all([page.waitForRequest('**/visitor-client.js'), page.goto(url, { waitUntil: 'commit' })]);
  await page.waitForFunction(() => document.readyState !== 'loading' && document.styleSheets.length > 0);
  await rendering(page, 2);
  assert.equal(await page.evaluate(() => customElements.get('pm-input') === undefined), true);
  const start = async () => {
    arrive();
    await page.waitForFunction(() => 'ready' in document.documentElement.dataset);
    await updated(page);
  };
  return { page, errors, start, close: () => page.context().close() };
}

/** Everything a person does to the page's controls, with keys and clicks alone. The caret stays inside the city. */
async function use(page: Page) {
  const type = async (id: string, text: string, key?: string) => {
    await page.locator(`#${id}`).locator('input:visible, textarea').first().focus();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(text);
    if (key) await page.keyboard.press(key);
  };
  const press = async (id: string, key: string, times: number, nth = 0) => {
    await page.locator(`#${id} input`).nth(nth).focus();
    for (let i = 0; i < times; i++) await page.keyboard.press(key);
  };
  await type('email', 'ada@example.com');
  for (const id of ['terms', 'letter', 'fixed', 'news']) await page.locator(`#${id} input`).click();
  await type('quantity', '7');
  await press('volume', 'ArrowRight', 5);
  await press('price', 'ArrowRight', 4, 1);
  await press('price', 'ArrowRight', 4);
  await type('day', '12/28/2026');
  await type('stay', 'whenever');
  await type('time', '9:30');
  await type('phone', '4155550123');
  await type('code', '1234');
  await type('colour', '#ff0000');
  await type('search', 'shoes');
  await type('message', 'Hello');
  await press('compare', 'ArrowRight', 2);
  await page.locator('#more summary').click();
  await page.locator('#less summary').click();
  await page.locator('#bell button').first().click();
  await type('city', 'Lodon');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
}

const FORM = {
  email: 'ada@example.com', city: 'Lodon', terms: 'on', news: 'on', quantity: '7', volume: '25', price: ['60', '80'],
  day: '2026-12-28', stay: '2026-12-24/2026-12-27', time: '09:30', phone: '+14155550123', code: '1234', colour: '#ff0000',
};
/** What the form would send, and what each control says it holds. */
const form = (page: Page) => page.evaluate(() => {
  const element = document.getElementById('form');
  if (!(element instanceof HTMLFormElement)) throw new Error('Missing form');
  const data = new FormData(element);
  return Object.fromEntries([...new Set(data.keys())].map((key) => [key, data.getAll(key).length > 1 ? data.getAll(key) : data.get(key)]));
});
const property = (page: Page, id: string, name: string) => page.locator(`#${id}`).evaluate((el, name): unknown => Reflect.get(el, name), name);

/** What a visitor typed, ticked, moved or opened before the script stays, is sent, and the application hears of it once. */
export async function verifyEarlyUse(browser: Browser, server: string): Promise<void> {
  const { page, errors, start, close } = await visit(browser, `${server}visitor`);
  try {
    // A picture shows as it comes. It does not wait for the script.
    await eventually(async () => assert.equal(await page.locator('#photo img').evaluate((img) => getComputedStyle(img).opacity), '1'));
    await use(page);
    await start();
    assert.deepEqual(errors, []);
    assert.deepEqual(await form(page), FORM);
    assert.equal(await page.locator('#stay input').inputValue(), 'Dec 24, 2026 – Dec 27, 2026');
    assert.equal(await page.locator('#fixed input').isChecked(), false, 'a read-only box is not the visitor\'s to tick');
    assert.deepEqual([await property(page, 'search', 'value'), await property(page, 'message', 'value'), await property(page, 'compare', 'value')], ['shoes', 'Hello', 60]);
    assert.deepEqual([await property(page, 'more', 'open'), await property(page, 'less', 'open'), await property(page, 'bell', 'open')], [true, false, true]);
    assert.deepEqual([await page.locator('#more details').getAttribute('open'), await page.locator('#less details').getAttribute('open')], ['', null]);
    assert.equal(await page.locator('#bell [part="panel"]').isVisible(), true);

    const told: Heard[] = [
      ...['pm-input', 'pm-change'].flatMap((type): Heard[] => [
        ['email', type, 'ada@example.com'], ['quantity', type, '7'], ['volume', type, '25'], ['price', type, '60,80'],
        ['phone', type, '+14155550123'], ['code', type, '1234'], ['colour', type, '#ff0000'], ['compare', type, 60],
      ]),
      // Still being typed in: nothing is final.
      ['city', 'pm-input', 'Lodon'], ['message', 'pm-input', 'Hello'],
      ['terms', 'pm-change', true], ['letter', 'pm-change', false], ['news', 'pm-change', true],
      ['day', 'pm-change', '2026-12-28'], ['time', 'pm-change', '09:30'], ['code', 'pm-complete', '1234'],
      ['search', 'pm-search', 'shoes'], ['more', 'pm-toggle', true], ['less', 'pm-toggle', false], ['bell', 'pm-open', true],
      ['photo', 'pm-load', undefined], ['lost', 'pm-error', undefined],
    ];
    const sorted = (list: Heard[]) => list.map((entry) => JSON.stringify(entry)).sort();
    await eventually(async () => assert.deepEqual(sorted(await page.evaluate(() => window.heard)), sorted(told)));

    // The caret is where it was: the word goes on.
    await page.keyboard.type('n');
    assert.equal((await form(page))['city'], 'London');
    assert.equal(await page.locator('#city input').inputValue(), 'London');
    assert.deepEqual((await page.evaluate(() => window.heard)).at(-1), ['city', 'pm-input', 'London']);

    // What only the browser can know: a picture that failed, and the buttons a dialog was given.
    assert.equal((await page.locator('#face [part="base"]').textContent())?.trim(), 'AL');
    assert.equal(await page.locator('#lost [part="fallback"]').textContent(), 'A lost photo');
    await page.locator('#dialog').evaluate((el) => { el.setAttribute('open', ''); });
    await page.getByRole('button', { name: 'Delete' }).click();
    assert.deepEqual(errors, []);
  } finally { await close(); }
}

/**
 * An application that takes the page over itself comes after its elements: it writes the values the server had, then
 * listens. The visitor's stay, also what was done since the elements are there, and it hears of them once.
 */
export async function verifyLateApp(browser: Browser, server: string): Promise<void> {
  const { page, errors, start, close } = await visit(browser, `${server}visitor`, { loading: true });
  try {
    await use(page);
    await start();
    await page.keyboard.type('n');
    await page.locator('#letter input').click();
    assert.deepEqual(await form(page), { ...FORM, city: 'London', letter: 'on' });
    // (The bell's panel closed with that click: news of now, not kept back.)
    assert.deepEqual(await page.evaluate(() => window.heard.filter(([id]) => id !== 'bell')), [], 'nobody listens yet');

    await page.evaluate(() => {
      const served = { email: '', city: 'Paris', quantity: '1', volume: '20', price: '20,40', phone: '', code: '', message: '' };
      for (const [id, value] of Object.entries(served)) {
        const el = document.getElementById(id);
        if (!el) throw new Error(`Missing ${id}`);
        Reflect.set(el, 'value', value);
        el.addEventListener('pm-input', () => { el.dataset['told'] = `${el.dataset['told'] ?? ''}[${Reflect.get(el, 'value')}]`; });
      }
    });
    const told = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll<HTMLElement>('[data-told]')].map((el) => [el.id, el.dataset['told']])));
    await page.locator('#lost').evaluate((el) => el.addEventListener('pm-error', () => { if (el instanceof HTMLElement) el.dataset['told'] = `${el.dataset['told'] ?? ''}[failed]`; }));
    await eventually(async () => assert.deepEqual(await told(), {
      lost: '[failed]',
      email: '[ada@example.com]', city: '[London]', quantity: '[7]', volume: '[25]', price: '[60,80]', phone: '[+14155550123]', code: '[1234]', message: '[Hello]',
    }));
    assert.deepEqual(await form(page), { ...FORM, city: 'London', letter: 'on' });
    assert.equal(await page.locator('#city input').inputValue(), 'London');

    // From now on the application knows: what it writes counts, also the server's value.
    await page.locator('#city').evaluate((el) => { Reflect.set(el, 'value', 'Paris'); });
    await updated(page);
    assert.equal((await form(page))['city'], 'Paris');
    assert.deepEqual(errors, []);
  } finally { await close(); }
}

/** A form the visitor resets, before the application knows of anything, is empty. */
export async function verifyReset(browser: Browser, server: string): Promise<void> {
  const { page, errors, start, close } = await visit(browser, `${server}visitor`, { loading: true });
  try {
    await use(page);
    await start();
    await page.locator('#form').evaluate((el) => { if (el instanceof HTMLFormElement) el.reset(); });
    await updated(page);
    const { email, city, letter, price } = await form(page);
    assert.deepEqual([email, city, letter, price], ['', 'Paris', 'on', ['20', '40']]);
    assert.deepEqual(errors, []);
  } finally { await close(); }
}

/** Elements that draw themselves anew (another version of them drew the page) keep what the visitor did, and the caret's field. */
export async function verifyRedrawn(browser: Browser, server: string): Promise<void> {
  const { page, errors, start, close } = await visit(browser, `${server}visitor?older`);
  try {
    await use(page);
    await start();
    assert.deepEqual(await form(page), FORM);
    await page.keyboard.type('!');
    assert.match(String((await form(page))['city']), /^(Lodon!|Lo!don)$/);
    assert.deepEqual(errors, []);
  } finally { await close(); }
}

/** The day a label says is the day a click on it chooses: also when the page was drawn a month ago, in another time zone. */
export async function verifyDays(browser: Browser, server: string): Promise<void> {
  const timezoneId = 'Pacific/Kiritimati';
  const now = new Date(Date.now() + 35 * 24 * 60 * 60 * 1000);
  const { page, errors, start, close } = await visit(browser, `${server}visitor`, { timezoneId, now });
  const says = (label: string | null, day: unknown) => {
    const name = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(`${day}T00:00Z`));
    assert.ok(label?.includes(name), `"${label}" chose ${name}`);
  };
  try {
    await start();
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: timezoneId }).format(now);
    says(await page.locator('#calendar .pm-day[aria-current="date"]').getAttribute('aria-label'), today);
    for (const nth of [0, 17, 41]) {
      const day = page.locator('#calendar .pm-day').nth(nth);
      const label = await day.getAttribute('aria-label');
      await day.click();
      says(label, await property(page, 'calendar', 'value'));
    }

    await page.locator('#scheduler').evaluate((el) => el.addEventListener('pm-slot-click', (e) => { if (e instanceof CustomEvent) el.dataset['start'] = e.detail.start; }));
    says(await page.locator('#scheduler [data-today] h3').getAttribute('aria-label'), today);
    const add = page.locator('#scheduler').getByRole('button', { name: 'Add event on' });
    assert.equal(await add.count(), 7);
    await add.nth(2).click();
    says(await add.nth(2).getAttribute('aria-label'), (await page.locator('#scheduler').getAttribute('data-start'))?.slice(0, 10));
    assert.deepEqual(errors, []);
  } finally { await close(); }
}
