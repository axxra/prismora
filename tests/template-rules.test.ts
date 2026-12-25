/**
 * What holds for every page template, whatever it shows, checked for all of them at once on a page the suite builds
 * itself (tests/template-page.ts). What a single template does is in tests/templates.test.ts, what holds after every
 * press in tests/template-presses.test.ts.
 */
import { afterAll, afterEach, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import type { Browser, Page } from 'playwright-core';
import { PATTERNS } from '../packages/elements/src/patterns';
import { eventually, launch, updated } from './serve';
import { REQUESTS, templatePage } from './template-page';

setDefaultTimeout(30_000);
let browser: Browser;
let site: Awaited<ReturnType<typeof templatePage>>;
const errors: string[] = [];
const open: Page[] = [];

beforeAll(async () => {
  site = await templatePage();
  browser = await launch();
}, 60_000);
afterEach(async () => { for (const page of open.splice(0)) await page.context().close(); });
afterAll(async () => { await browser?.close(); site?.stop(); });

/** A template in a fresh browser context, with what goes wrong on it kept in `errors`; `clock` is a place and the moment it is there. */
async function show(id: string, query = '', size = { width: 1280, height: 800 }, clock?: { zone: string; now: string }): Promise<Page> {
  const ctx = await browser.newContext({ viewport: size, reducedMotion: 'reduce', acceptDownloads: true, ...(clock ? { timezoneId: clock.zone } : {}) });
  const page = await ctx.newPage();
  open.push(page);
  if (clock) await page.clock.setFixedTime(clock.now);
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (e) => errors.push(`${id}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${id}: ${m.text()}`); });
  await page.goto(site.url(id, query));
  await page.waitForFunction(() => 'ready' in document.documentElement.dataset);
  await updated(page);
  return page;
}
const quiet = () => expect(errors.splice(0)).toEqual([]);

/** The part a template calls `ref`, or what a selector finds. */
const at = (ref: string) => (/^[a-z][a-z0-9-]*$/.test(ref) ? `[data-ref="${ref}"]` : ref);
const field = (page: Page, ref: string) => page.locator(`${at(ref)} input, ${at(ref)} textarea`).first();
const fill = async (page: Page, texts: Record<string, string>) => { for (const [ref, text] of Object.entries(texts)) await field(page, ref).fill(text); };
/** What has the focus, by its `data-ref`, `data-action` or tag: `body` when nothing has it. Elements that were just hidden lose it with the next frame. */
const focusOn = async (page: Page) => {
  await updated(page);
  return page.evaluate(() => { const el = document.activeElement; return el instanceof HTMLElement ? el.dataset['ref'] ?? el.dataset['action'] ?? el.localName : 'body'; });
};
/** The headings of level 1 that are drawn, those of the elements too. */
const titles = (page: Page) => page.getByRole('heading', { level: 1 }).allInnerTexts();
/** Press the element that `ref` names. */
const press = (ref: string) => async (page: Page) => { await page.locator(at(ref)).first().click(); };
const action = (name: string) => press(`[data-action="${name}"]`);
/** A message is there. Where a screen reader cannot be told directly (Safari), its words are in the page a second time. */
const said = (page: Page, text: string, how?: { exact: boolean }) => page.locator('.pm-toast').getByText(text, how).waitFor();

describe('a form before its script has come', () => {
  // That every form has the method: packages/mcp/test/patterns.test.ts.
  test('sends with POST, so a password that was typed does not reach the address', async () => {
    const page = await show('sign-in', 'still');
    await fill(page, { email: 'ada@lumen.example', password: 'typed-by-a-person' });
    const [sent] = await Promise.all([page.waitForRequest((r) => r.isNavigationRequest()), page.keyboard.press('Enter')]);
    expect([sent.method(), new URL(sent.url()).search, sent.postData()?.includes('typed-by-a-person')]).toEqual(['POST', '?id=sign-in&still', true]);
    await page.waitForLoadState();
    expect(page.url()).not.toContain('typed-by-a-person');
    quiet();
  });
});

describe('a page that is started again', () => {
  test('has each part once (every template)', async () => {
    const pages = [await show('cart'), await show('cart', 'twice')];
    const parts = async (page: Page, url: string) => {
      await page.goto(url);
      await page.waitForFunction(() => 'ready' in document.documentElement.dataset);
      await updated(page);
      return page.locator('#root *').evaluateAll((all) => all.map((el) => [el.localName, ...['data-ref', 'data-action', 'data-id', 'label'].map((name) => el.getAttribute(name) ?? '')].join(' ').trim()).sort());
    };
    const other: string[] = [];
    for (const { id } of PATTERNS) {
      const [once = [], twice = []] = await Promise.all(pages.map((page, i) => parts(page, site.url(id, i ? 'twice' : ''))));
      if (once.join() !== twice.join()) other.push(`${id}: ${once.length} elements, then ${twice.length}`);
    }
    expect(other).toEqual([]);
    quiet();
  }, 60_000);
});

describe('a request that fails', () => {
  interface Flow {
    id: string;
    /** The function of `data.ts` that is refused, then answered. */
    request: string;
    /** Which of the page's ways to that function. */
    by?: string;
    query?: string;
    /** What a person types: part → text. All of it has to reach the request. */
    fill?: Record<string, string>;
    /** What else is done before the last press. */
    before?: (page: Page) => Promise<unknown>;
    /** What else the request has to get. */
    gets?: string[];
    /** The press that sends the request, and the next try where that is another one. */
    send: (page: Page) => Promise<unknown>;
    again?: (page: Page) => Promise<unknown>;
    /** What the page says when it was refused; `toast` when it says so in passing. */
    says: string;
    toast?: true;
    /** What the page shows once it is answered. */
    then: string;
  }
  const person = { name: 'Ann Lee', email: 'ann@example.com' };
  const strong = 'correct horse battery 9';
  const address = { '[data-field="email"]': person.email, '[data-field="name"]': person.name, '[data-field="address"]': '1 High Street', '[data-field="city"]': 'Leeds', '[data-field="postcode"]': 'LS1 4AB' };
  const card = { '[data-field="card-name"]': person.name, '[data-field="card-number"]': '4111111111111111', '[data-field="card-exp"]': '0839', '[data-field="card-code"]': '123' };
  const tab = (name: string) => (page: Page) => page.getByRole('tab', { name }).click();
  const choose = (ref: string, value: string) => (page: Page) => page.locator(`${at(ref)} input[value="${value}"]`).check({ force: true });
  const next = (page: Page) => page.locator('.pm-wizard-next').click();
  const step = (n: number) => (page: Page) => page.locator(`[data-step="${n}"] pm-button[type="submit"] button`).click();
  const all = (...steps: ((page: Page) => Promise<unknown>)[]) => async (page: Page) => { for (const one of steps) await one(page); };

  const FLOWS: Flow[] = [
    { id: 'contact', request: 'send', fill: { ...person, message: 'A question about the last invoice.' }, before: (page) => page.locator(`${at('copy')} input`).check(), gets: ['support', 'copy'], send: press('submit'), says: 'Your message was not sent', then: at('done') },
    { id: 'forgot-password', request: 'send', fill: { email: person.email }, send: press('submit'), says: 'The link was not sent', then: at('done') },
    { id: 'forgot-password', request: 'send', by: '"Send it again"', query: 'data={"wait":1}', before: async (page) => { await fill(page, { email: person.email }); await press('submit')(page); await page.locator(`${at('again')}:not([disabled])`).waitFor(); }, send: press('again'), says: 'The link was not sent', then: 'text=Send it again in' },
    { id: 'reset-password', request: 'change', fill: { password: strong, repeat: strong }, send: press('submit'), says: 'The password was not changed', then: at('done') },
    { id: 'sign-in', request: 'check', fill: { email: 'ada@lumen.example', password: 'correct horse battery' }, before: (page) => page.locator('[name="remember"] input').check(), gets: ['remember'], send: press('submit'), says: 'We could not reach the server', then: at('done') },
    { id: 'sign-in', request: 'startSso', before: async (page) => { await action('sso')(page); await fill(page, { email: 'ada@northwind.example' }); }, gets: ['ada@northwind.example'], send: press('submit'), says: 'We could not reach the server', then: at('notice') },
    { id: 'sign-up', request: 'register', fill: { ...person, password: strong }, before: (page) => page.locator(`${at('terms')} input`).check(), gets: ['small', 'terms'], send: press('submit'), says: 'The account was not created', then: at('done') },
    { id: 'verify', request: 'check', before: (page) => field(page, 'code').pressSequentially('12345'), gets: ['123456'], send: (page) => page.keyboard.type('6'), again: press('submit'), says: 'That did not work', then: at('done') },
    { id: 'verify', request: 'resend', send: press('resend'), says: 'That did not work', then: 'text=We sent a new code' },
    { id: 'coming-soon', request: 'join', fill: { email: person.email }, before: press('pm-segment[value="ios"]'), gets: ['ios'], send: press('submit'), says: 'You are not on the list yet', then: at('done') },
    { id: 'booking', request: 'book', fill: { ...person, notes: 'We are three people.' }, before: press(`${at('slots')} pm-toggle:not([disabled])`), gets: ['demo'], send: press('submit'), says: 'The time was not booked', then: at('done') },
    { id: 'invitation', request: 'answer', by: 'accept', fill: { name: person.name, password: strong }, gets: ['accept'], send: press('accept'), says: 'Your answer was not sent', then: at('joined') },
    { id: 'invitation', request: 'answer', by: 'decline', gets: ['decline'], send: all(press('decline'), (page) => page.getByRole('alertdialog').getByRole('button', { name: 'Decline' }).click()), says: 'Your answer was not sent', then: at('declined') },
    { id: 'invitation', request: 'answer', by: 'ask', query: 'state=error', gets: ['ask'], send: press('ask'), says: 'The request was not sent', toast: true, then: 'text=Request sent' },
    { id: 'checkout', request: 'pay', before: all((page) => fill(page, address), step(0), choose('delivery', 'express'), (page) => page.locator(`${at('neighbour')} input`).check(), step(1), (page) => fill(page, card)), gets: [...Object.values(address), 'express', 'GB', '"neighbour":true'], send: press('pay'), says: 'The payment did not go through', then: at('done') },
    { id: 'settings', request: 'save', by: 'the profile', fill: { '[data-field="name"]': 'Ada King', '[data-field="bio"]': 'I like long walks.' }, send: press('save'), says: 'Your changes were not saved', then: 'text=Profile saved' },
    { id: 'settings', request: 'save', by: 'the password', before: all(tab('Security'), (page) => fill(page, { current: 'the old one', new: strong, repeat: strong })), gets: ['the old one', strong], send: press('change'), says: 'The password was not changed', then: 'text=Password changed' },
    { id: 'settings', request: 'save', by: 'a switch', before: tab('Notifications'), gets: ['"mention.email":false'], send: (page) => page.locator('[data-event="mention"][data-channel="email"] input').click({ force: true }), says: 'That was not saved', toast: true, then: 'text=/^Saved$/' },
    { id: 'settings', request: 'save', by: 'a preference', before: tab('Preferences'), gets: ['"hour":"12"'], send: press('[data-pref="hour"] pm-segment[value="12"]'), says: 'That was not saved', toast: true, then: 'text=Preferences saved' },
    { id: 'server-error', request: 'check', send: press('retry'), again: async (page) => { for (let i = 0; i < 3; i++) { await press('retry')(page); await page.waitForFunction(() => !document.querySelector<HTMLElementTagNameMap['pm-button']>('[data-ref="retry"]')?.loading); } }, says: 'Still not working after 1 try', then: at('back') },
    { id: 'onboarding', request: 'available', before: (page) => fill(page, { name: 'Analytical Engines' }), gets: ['analytical-engines'], send: step(0), says: 'We could not check this address', then: 'text=Invite your team' },
    { id: 'onboarding', request: 'create', before: all((page) => fill(page, { name: 'Analytical Engines' }), step(0), async (page) => { await fill(page, { invite: person.email }); await action('add')(page); }, step(1), step(2)), gets: ['Analytical Engines', 'analytical-engines', person.email, 'member', '2-10', 'roadmap', 'system', '"summary":true'], send: press('create'), says: 'The workspace was not created', then: at('done') },
    { id: 'survey', request: 'send', fill: { more: 'Thank you.' }, before: async (page) => {
      await press(`${at('score')} pm-toggle[value="5"]`)(page);
      await fill(page, { reason: 'It was slow.' });
      await choose('frequency', 'weekly')(page);
      await choose('parts', 'tasks')(page);
      for (const [aspect, stars] of [['speed', 2], ['ease', 4], ['support', 3]] as const) await page.locator(`[data-aspect="${aspect}"] .pm-rating-star`).nth(stars - 1).click();
    }, gets: ['["score","5"]', 'It was slow.', 'weekly', 'tasks', '["speed","2"]', '["ease","4"]', '["support","3"]'], send: press('submit'), says: 'Your answers were not sent', then: at('done') },
    { id: 'two-factor', request: 'check', before: async (page) => { await next(page); await next(page); await field(page, 'code').pressSequentially('123456'); }, gets: ['123456'], send: next, says: 'We could not check the code', then: at('codes') },
    { id: 'assistant', request: 'ask', before: (page) => field(page, 'composer').fill('Show the top products'), gets: ['Show the top products'], send: (page) => page.keyboard.press('Enter'), again: press(`${at('failed')} pm-button`), says: 'No answer came', then: 'text=The top three products of the last 30 days' },
    ...['article', 'blog', 'storefront'].map((id): Flow => ({ id, request: 'subscribe', fill: { email: person.email }, send: press('submit'), says: 'You are not subscribed yet', then: at('done') })),
    ...['changelog', 'status'].map((id): Flow => ({ id, request: 'subscribe', fill: { email: person.email }, send: press('submit'), says: 'You are not subscribed yet', then: at('subscribed') })),
    ...['landing', 'features'].map((id): Flow => ({ id, request: 'signUp', fill: { email: person.email }, send: press('submit'), says: 'We could not sign you up', then: at('done') })),
    { id: 'careers', request: 'apply', before: async (page) => {
      await press('[data-ref="roles"] [data-id]')(page);
      await fill(page, { 'apply-name': person.name, 'apply-email': person.email, 'apply-link': 'https://ann.example.com', 'apply-note': 'I like clear text.' });
      await page.locator(`${at('apply-cv')} input[type="file"]`).setInputFiles({ name: 'cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7') });
    }, gets: [person.name, person.email, 'https://ann.example.com', 'I like clear text.', '"role"', '"cv"'], send: press('send'), says: 'Your application was not sent', then: at('applied') },
    { id: 'feed', request: 'loadNewer', send: press('refresh'), says: 'New posts could not be loaded', toast: true, then: 'text=Street party on Hill Road' },
    { id: 'feed', request: 'loadOlder', send: press('more'), says: 'Older posts could not be loaded', toast: true, then: 'text=Does anyone have a ladder' },
    { id: 'inbox', request: 'loadNew', send: press('refresh'), says: 'New mail could not be loaded', toast: true, then: 'text=Capacity plan for January' },
    { id: 'api-keys', request: 'createKey', before: all(action('new'), (page) => fill(page, { 'new-name': 'Billing worker' })), gets: ['"name":"Billing worker"', '"scopes":["read"]', '"days":90'], send: press('create'), says: 'The key was not created', then: at('reveal') },
    { id: 'wallet', request: 'sendMoney', before: async (page) => {
      await action('send')(page);
      await page.locator(at('to')).evaluate((el) => { Object.assign(el, { value: 'grace' }); });
      await fill(page, { amount: '20.55', note: 'Lunch' });
    }, gets: ['"to":"grace"', '"amount":20.55', '"note":"Lunch"'], send: press('pay'), says: 'The money was not sent', then: '[data-day="Today"] [data-id^="new-"]' },
    { id: 'wallet', request: 'topUp', before: action('top-up'), gets: ['100'], send: press('add'), says: 'The money was not added', then: '[data-day="Today"] [data-id^="new-"]' },
    { id: 'two-factor', request: 'newCodes', before: async (page) => {
      await next(page);
      await next(page);
      await field(page, 'code').pressSequentially('123456');
      await next(page);
      await page.locator(`${at('saved')} input`).check();
      await next(page);
    }, send: async (page) => {
      await press('new-codes')(page);
      await page.getByRole('alertdialog').getByRole('button', { name: 'Make new codes' }).click();
    }, says: 'You still have your old codes', then: 'text=The old ones no longer work' },
  ];

  /** Templates with a part that loads: their "Try again" is the same everywhere, so it needs no flow of its own. */
  const LOADS = PATTERNS.filter((p) => /data-show="error"/.test(p.html) && REQUESTS[p.id]?.some((name) => name.startsWith('load') || name === 'reload')).map((p) => p.id);
  const loaded: string[] = [];

  for (const id of LOADS) {
    test(`${id}, "Try again": loading, then the error once more, which is read out, then the content, and the focus stays in it`, async () => {
      const page = await show(id, 'state=error');
      const region = page.locator('[data-ref="region"]');
      const again = region.locator('[data-show="error"] [data-action]');
      const state = () => region.getAttribute('data-state');
      const inside = async () => { await updated(page); return region.evaluate((el) => el.matches(':focus-within')); };
      await page.evaluate(() => { window.refused = true; });
      await again.click();
      await region.getByRole('alert').waitFor();
      expect(await state()).toBe('error');
      expect(await inside()).toBe(true);
      await page.evaluate(() => { window.refused = false; });
      await again.click();
      expect(await state()).toBe('loading');
      expect(await inside()).toBe(true);
      await page.locator('[data-ref="region"][data-state="ready"]').waitFor();
      expect(await inside()).toBe(true);
      loaded.push(...await page.evaluate((name) => (window.asked ?? []).map((a) => `${name}: ${a.name}`), id));
      quiet();
    });
  }

  test('has a flow or a "Try again" here for every request of every template', () => {
    const missing = Object.entries(REQUESTS).flatMap(([id, names]) => names.filter((name) => !FLOWS.some((f) => f.id === id && f.request === name)).map((name) => `${id}: ${name}`));
    expect(missing.filter((name) => !loaded.includes(name))).toEqual([]);
  });

  for (const flow of FLOWS) {
    test(`${flow.id}, ${flow.request}${flow.by ? ` by ${flow.by}` : ''}: the page says so and keeps what was typed, and the next try works and gets all of it`, async () => {
      const page = await show(flow.id, flow.query);
      await fill(page, flow.fill ?? {});
      await flow.before?.(page);
      const said = page.getByText(flow.says).locator('visible=true').first();
      await page.evaluate(() => { window.refused = true; });
      await flow.send(page);
      await said.waitFor();
      await updated(page);
      expect(await page.evaluate(() => [...document.querySelectorAll('pm-button')].filter((b) => b.loading).map((b) => b.dataset['ref'] ?? b.textContent))).toEqual([]);
      for (const [ref, text] of Object.entries(flow.fill ?? {})) expect(await field(page, ref).inputValue()).toBe(text);
      quiet();
      await page.evaluate(() => { window.refused = false; });
      await (flow.again ?? flow.send)(page);
      await page.locator(flow.then).locator('visible=true').first().waitFor();
      if (!flow.toast) expect(await said.isVisible()).toBe(false);
      // The form gave way to its result, or a button to nothing: the person goes on from there, on a page with a title (and one in an open dialog).
      expect(await focusOn(page)).not.toBe('body');
      expect((await titles(page)).length).toBe(1 + await page.locator('dialog:modal').count());
      const got = await page.evaluate((name) => JSON.stringify(window.asked?.filter((a) => a.name === name).at(-1)?.args), flow.request);
      expect([...Object.values(flow.fill ?? {}), ...(flow.gets ?? [])].filter((value) => !got.includes(value) && !got.includes(JSON.stringify(value)))).toEqual([]);
      quiet();
    });
  }
});

describe('an answer that comes late', () => {
  /** Press, and wait until the page has asked: its requests wait in `window.held`, the first press's first. */
  const hold = async (page: Page, ...presses: ((page: Page) => Promise<unknown>)[]) => {
    for (const one of presses) {
      const before = await page.evaluate(() => (window.held ??= []).length);
      await one(page);
      await page.waitForFunction((n) => Number(window.held?.length) > n, before);
    }
  };
  const answer = async (page: Page, turn = 0) => { await page.evaluate((n) => window.held?.[n]?.answer(), turn); await updated(page); };
  const refuse = async (page: Page, turn = 0) => { await page.evaluate((n) => window.held?.[n]?.refuse(), turn); await updated(page); };
  const seen = (page: Page, ref: string) => page.locator(at(ref)).isVisible();
  const text = (page: Page, ref: string) => page.locator(at(ref)).innerText();
  /** Choose in a field that opens a list, as the list does. */
  const pick = (ref: string, value: string) => (page: Page) => page.locator(at(ref)).evaluate((el, chosen) => {
    Object.assign(el, { value: chosen }).dispatchEvent(new CustomEvent('pm-change', { bubbles: true, composed: true, detail: { value: chosen } }));
  }, value);
  const holds = (page: Page, ref: string) => page.locator(at(ref)).evaluate((el) => (el instanceof HTMLElement && 'value' in el ? el.value : undefined));

  test('settings: what is typed while the profile is saved stays, and is not saved yet', async () => {
    const page = await show('settings');
    await fill(page, { '[data-field="name"]': 'Ada King' });
    await hold(page, press('save'));
    await fill(page, { '[data-field="bio"]': 'Typed while it was saved.' });
    await answer(page);
    await said(page, 'Profile saved');
    expect(await field(page, '[data-field="bio"]').inputValue()).toBe('Typed while it was saved.');
    expect(await text(page, 'profile-status')).toBe('Unsaved changes');
    quiet();
  });

  test('settings: a part that is saved carries nothing of another part, which can be on its way too', async () => {
    const page = await show('settings');
    await fill(page, { '[data-field="name"]': 'Ada King' });
    await press('save')(page);
    await said(page, 'Profile saved');
    await page.getByRole('tab', { name: 'Preferences' }).click();
    await press('[data-pref="hour"] pm-segment[value="12"]')(page);
    await said(page, 'Preferences saved');
    expect(await page.evaluate(() => window.asked?.map(({ args: [values] }) => Object.keys(values ?? {})))).toEqual([['name', 'username', 'email', 'bio'], ['language', 'zone', 'hour']]);
    quiet();
  });

  test.each([
    ['both refused', [refuse, refuse], [0, 1], 'en-GB', 'That was not saved'],
    ['the first refused', [refuse, answer], [0, 1], 'de-DE', 'Preferences saved'],
    ['the first refused, and last', [refuse, answer], [1, 0], 'de-DE', 'Preferences saved'],
    ['the second refused', [answer, refuse], [0, 1], 'fr-FR', 'That was not saved'],
    ['the second refused, and first', [answer, refuse], [1, 0], 'fr-FR', 'That was not saved'],
  ] as const)('settings: two quick choices, %s: the page shows what is saved', async (_, ends, order, shown, says) => {
    const page = await show('settings');
    await page.getByRole('tab', { name: 'Preferences' }).click();
    const language = '[data-pref="language"]';
    await hold(page, pick(language, 'fr-FR'), pick(language, 'de-DE'));
    for (const turn of order) await ends[turn](page, turn);
    await said(page, says, { exact: true });
    expect(await holds(page, language)).toBe(shown);
    quiet();
  });

  test.each([['reports', 'reports-30d.csv', 'reports-12m.csv'], ['analytics', 'top-pages-7d.csv', 'top-pages-24h.csv']] as const)('%s: an export while another period loads is named after the numbers in it', async (id, before, after) => {
    const page = await show(id);
    const saved = async () => {
      const download = page.waitForEvent('download');
      await action('export')(page);
      return (await download).suggestedFilename();
    };
    await hold(page, press(`[data-ref="period"] pm-segment[value="${after.split(/[-.]/).at(-2)}"]`));
    expect(await saved()).toBe(before);
    await answer(page);
    expect(await saved()).toBe(after);
    quiet();
  });

  /** Dialogs that send a request: what opens them, what is typed, the function, the press that sends it, the one that closes, and what is said when it failed. */
  const DIALOGS = [
    { id: 'wallet', show: action('send'), typed: { amount: '20.55', note: 'Lunch' }, before: pick('to', 'grace'), send: press('pay'), close: action('cancel-send'), says: 'The money was not sent', then: '$20.55 sent to Grace Hopper' },
    { id: 'wallet', show: action('top-up'), typed: { 'top-up-amount': '75' }, send: press('add'), close: action('cancel-top-up'), says: 'The money was not added', then: '$75.00 added' },
    { id: 'api-keys', show: action('new'), typed: { 'new-name': 'Billing worker' }, send: press('create'), close: action('cancel-new'), says: 'The key was not created', then: 'Billing worker' },
    { id: 'careers', show: press('[data-ref="roles"] [data-id]'), typed: { 'apply-name': 'Ann Lee', 'apply-email': 'ann@example.com', 'apply-note': 'I like clear text.' },
      before: (page: Page) => page.locator(`${at('apply-cv')} input[type="file"]`).setInputFiles({ name: 'cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7') }),
      send: press('send'), close: action('close-detail'), says: 'Your application was not sent', then: 'Application sent' },
  ];
  const closed = (page: Page) => page.waitForFunction(() => ![...document.querySelectorAll('pm-dialog, pm-drawer')].some((el) => Reflect.get(el, 'open')));
  const typedIn = (page: Page, texts: Record<string, string>) => Promise.all(Object.keys(texts).map(async (ref) => [ref, await field(page, ref).inputValue()])).then(Object.fromEntries);
  for (const one of DIALOGS) {
    const start = async () => {
      const page = await show(one.id);
      await one.show(page);
      const typed: Record<string, string> = Object.fromEntries(Object.entries(one.typed));
      await fill(page, typed);
      await one.before?.(page);
      await hold(page, one.send);
      await one.close(page);
      await closed(page);
      return { page, typed };
    };

    // By the button of the message, where it has one, and by the page's own.
    for (const by of one.id === 'careers' ? ['the page'] : ['the message', 'the page']) {
      test(`${one.id}, "${one.says}": said on the page when the dialog was closed meanwhile, and what was typed is still there, by ${by}`, async () => {
        const { page, typed } = await start();
        await refuse(page);
        const message = page.locator('.pm-toast', { hasText: one.says });
        await message.waitFor();
        await (by === 'the page' ? one.show(page) : message.getByRole('button', { name: 'Open' }).click());
        expect(await typedIn(page, typed)).toEqual(typed);
        await one.close(page);
        await closed(page);
        expect(await focusOn(page)).not.toBe('body');
        quiet();
      });
    }

    test(`${one.id}, "${one.says}": a dialog that is opened again before the answer shows what is on its way`, async () => {
      const { page, typed } = await start();
      await one.show(page);
      expect(await typedIn(page, typed)).toEqual(typed);
      await answer(page);
      await page.getByText(one.then).locator('visible=true').first().waitFor();
      quiet();
    });
  }

  test('careers: what was typed for one role is there again after a look at another, and the answer is about the role it was sent for', async () => {
    const page = await show('careers');
    const role = (n: number) => async (p: Page) => { await p.locator('[data-ref="roles"] [data-id]').nth(n).click(); };
    const [first, second] = await page.locator('[data-ref="roles"] [data-id]').evaluateAll((rows) => rows.map((row) => String(Reflect.get(row, 'heading'))));
    await role(0)(page);
    await fill(page, { 'apply-name': 'Ann Lee', 'apply-email': 'ann@example.com', 'apply-note': 'I like clear text.' });
    await page.locator(`${at('apply-cv')} input[type="file"]`).setInputFiles({ name: 'cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7') });
    await hold(page, press('send'));
    await action('close-detail')(page);
    await closed(page);
    await role(1)(page);
    expect([await page.locator(at('detail')).evaluate((el) => Reflect.get(el, 'heading')), await field(page, 'apply-note').inputValue()]).toEqual([second, '']);
    await fill(page, { 'apply-note': 'For the other one.' });
    await refuse(page);
    expect(await seen(page, 'failed')).toBe(false);
    await page.locator('.pm-toast', { hasText: 'Your application was not sent' }).filter({ hasText: first ?? '' }).getByRole('button').click();
    await action('close-detail')(page);
    await closed(page);
    await role(0)(page);
    expect([await field(page, 'apply-note').inputValue(), await field(page, 'apply-name').inputValue(), await page.locator(at('apply-cv')).evaluate((el) => Reflect.get(el, 'files').length)]).toEqual(['I like clear text.', 'Ann Lee', 1]);
    quiet();
  });

  test('settings: a switch turned off and on again shows what is saved when neither was', async () => {
    const page = await show('settings');
    await page.getByRole('tab', { name: 'Notifications' }).click();
    const box = page.locator('[data-event="mention"][data-channel="email"] input');
    const turn = () => box.click({ force: true });
    await hold(page, turn, turn);
    await refuse(page);
    await refuse(page, 1);
    await said(page, 'That was not saved');
    expect(await box.isChecked()).toBe(true);
    quiet();
  });

  test('booking: the page opens on a day with a free time, also when the next working day is full', async () => {
    const page = await show('booking', '', undefined, { zone: 'Europe/Paris', now: '2026-12-25T10:00:00Z' });
    const days = await page.locator(at('calendar')).evaluate((el) => { const { min, value } = el as HTMLElement & { min: string; value: string }; return [min, value]; });
    expect(days).toEqual(['2026-12-28', '2026-12-29']);
    expect(await page.locator(`${at('slots')} pm-toggle:not([disabled])`).count()).toBeGreaterThan(0);
    quiet();
  });

  test('booking: the page and the calendar file say what was booked, not what was chosen meanwhile', async () => {
    const page = await show('booking');
    await fill(page, { name: 'Ann Lee', email: 'ann@example.com' });
    const slot = page.locator(`${at('slots')} pm-toggle:not([disabled])`);
    const time = await slot.first().innerText();
    await slot.first().click();
    await hold(page, press('submit'));
    await slot.nth(1).click();
    await answer(page);
    expect(await page.locator(at('done')).ariaSnapshot()).toContain(`at ${time}`);
    const [file] = await Promise.all([page.waitForEvent('download'), action('calendar')(page)]);
    const start = (await Bun.file(await file.path()).text()).match(/DTSTART:(\S+)/)?.[1] ?? '';
    const zone = await page.evaluate((iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), start.replace(/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z/, '$1-$2-$3T$4:$5:$6Z'));
    expect(zone).toBe(time);
    quiet();
  });

  test.each([
    ['contact', { name: 'Ann Lee', email: 'ann@example.com', message: 'A question about the last invoice.' }, (page: Page) => page.locator(`${at('copy')} input`).check(), 'Support answers', 'A copy is on its way'],
    ['coming-soon', { email: 'ann@example.com' }, press('pm-segment[value="ios"]'), 'when the apps are ready', 'iPad'],
  ] as const)('%s: the page says what was sent, not what was chosen meanwhile', async (id, texts, change, says, not) => {
    const page = await show(id);
    await fill(page, texts);
    await hold(page, press('submit'));
    await change(page);
    await answer(page);
    const done = await page.locator(at('done')).ariaSnapshot();
    expect(done).toContain(says);
    expect(done).not.toContain(not);
    quiet();
  });

  test.each([['came', answer], ['failed', refuse]] as const)('forgot-password: "Send it again", which %s after "Use another address", says nothing there', async (_, end) => {
    const page = await show('forgot-password', 'data={"wait":1}');
    await fill(page, { email: 'ann@example.com' });
    await press('submit')(page);
    await page.locator(`${at('again')}:not([disabled])`).waitFor();
    await hold(page, press('again'));
    await action('other')(page);
    await fill(page, { email: 'ann.lee@example.com' });
    await end(page);
    expect([await seen(page, 'done'), await seen(page, 'failed'), await field(page, 'email').inputValue()]).toEqual([false, false, 'ann.lee@example.com']);
    quiet();
  });

  test.each([['taken', answer, 'password'], ['refused', refuse, 'correct horse battery']] as const)('sign-in: a password that is %s after "Use single sign-on" says nothing there', async (_, end, password) => {
    const page = await show('sign-in');
    await fill(page, { email: 'ada@lumen.example', password });
    await hold(page, press('submit'));
    await action('sso')(page);
    await end(page);
    expect([await seen(page, 'error'), await seen(page, 'done'), await seen(page, 'notice')]).toEqual([false, false, true]);
    quiet();
  });

  test('verify: a wrong code does not empty the field once another way was chosen, and costs no try there', async () => {
    const page = await show('verify');
    await hold(page, (one) => field(one, 'code').pressSequentially('111111'));
    await action('method')(page);
    await page.keyboard.type('12');
    await answer(page);
    expect(await holds(page, 'code')).toBe('12');
    expect(await page.locator(at('form')).ariaSnapshot()).not.toContain('not right');
    quiet();
  });

  test('verify: a new code, asked for after too many wrong ones, is the one on the phone', async () => {
    const page = await show('verify', 'data={"tries":1}');
    await action('method')(page);
    await field(page, 'code').pressSequentially('111111');
    await press('unlock')(page);
    await page.getByText('We sent a new code').waitFor();
    expect([await text(page, 'title'), await text(page, 'method'), await seen(page, 'resend')]).toEqual(['Check your phone', 'Use an authenticator app', true]);
    quiet();
  });

  test('two-factor: a code that was checked does not take the person on from the step they went back to, nor count for another way', async () => {
    const page = await show('two-factor');
    const next = press('.pm-wizard-next');
    const step = () => page.locator(at('wizard')).evaluate((el) => ('current' in el ? el.current : undefined));
    await next(page);
    await next(page);
    await field(page, 'code').pressSequentially('123456');
    await hold(page, next);
    await press('.pm-wizard-back')(page);
    await answer(page);
    expect(await step()).toBe(1);
    await press('.pm-wizard-back')(page);
    await page.getByRole('radio', { name: 'Text message' }).check({ force: true });
    await page.locator(`${at('phone')} input[type="tel"]`).fill('2025550143');
    await next(page);
    await next(page);
    expect(await holds(page, 'code')).toBe('');
    quiet();
  });

  test('invitation: one answer at a time', async () => {
    const page = await show('invitation');
    await fill(page, { name: 'Ann Lee', password: 'correct horse battery 9' });
    await hold(page, press('accept'));
    expect(await page.locator(`${at('decline')} button`).isDisabled()).toBe(true);
    await refuse(page);
    expect(await page.locator(`${at('decline')} button`).isDisabled()).toBe(false);
    await hold(page, press('accept'));
    await answer(page, 1);
    expect([await seen(page, 'joined'), await seen(page, 'declined')]).toEqual([true, false]);
    quiet();
  });

  test.each(['inbox', 'feed'])('%s: pulled down while it looks for new ones already, it does not say that they could not be loaded', async (id) => {
    const page = await show(id);
    await hold(page, press('refresh'));
    await page.evaluate(() => document.querySelector('pm-pull-refresh')?.refresh());
    await updated(page);
    expect(await page.getByText('could not be loaded').locator('visible=true').count()).toBe(0);
    await answer(page);
    quiet();
  });
});

describe('a text that is not sent yet', () => {
  const row = (n: number) => (page: Page) => page.locator('pm-list [data-id]:not([hidden]), pm-data-table tbody tr').nth(n).click();
  test.each([['inbox', 'reply'], ['chat', 'composer'], ['tickets', 'composer']])('%s: stays where it was written', async (id, ref) => {
    const page = await show(id);
    await row(0)(page);
    await fill(page, { [ref]: 'Dear Ann, I am still writing' });
    await row(1)(page);
    await updated(page);
    expect(await field(page, ref).inputValue()).toBe('');
    await row(0)(page);
    await updated(page);
    expect(await field(page, ref).inputValue()).toBe('Dear Ann, I am still writing');
    quiet();
  });
});

describe('a form in a dialog', () => {
  const words = (page: Page, ref: string) => field(page, ref).inputValue();
  const tab = (page: Page, name: RegExp) => page.getByRole('tab', { name }).click();
  /** Opens the dialog, writes into one of its fields, leaves with Escape and opens it again. */
  test.each([
    ['inbox', 'compose', 'new-body'], ['feed', 'compose', 'draft'], ['files', 'new-folder', 'folder-name'], ['team', 'invite', 'emails'], ['product', 'write', 'new-title'],
    ['api-keys', 'new', 'new-name'], ['order-detail', 'ship', 'tracking-number'], ['calendar', 'new', 'ev-title'], ['wallet', 'send', 'note'], ['profile', 'message', 'message-text'],
    ['integrations', 'connect', 'connect-account'], ['orders', 'new', '[name="customer"]'], ['board', 'new', '[name="title"]'], ['customer', 'new-order', 'pm-dialog [name="total"]'],
  ])('%s, "%s": what was typed is there again after Escape', async (id, opener, ref) => {
    const page = await show(id);
    if (id === 'product') await tab(page, /Reviews/);
    const open = async () => { await page.locator(`${at(`[data-action="${opener}"]`)}:visible`).first().click(); await field(page, ref).waitFor(); await updated(page); };
    await open();
    await fill(page, { [ref]: '1234567' });
    await page.keyboard.press('Escape');
    await field(page, ref).waitFor({ state: 'hidden' });
    await open();
    expect(await words(page, ref)).toBe('1234567');
    quiet();
  });

  test('is empty again once it was sent, and for another person or app', async () => {
    const inbox = await show('inbox');
    await action('compose')(inbox);
    await fill(inbox, { to: 'ann@example.com', 'new-subject': 'Hello', 'new-body': 'Are you there?' });
    // Enter in a field sends, as the button in the footer of the dialog does.
    await field(inbox, 'new-subject').press('Enter');
    await field(inbox, 'new-body').waitFor({ state: 'hidden' });
    await action('compose')(inbox);
    expect([await words(inbox, 'to'), await words(inbox, 'new-subject'), await words(inbox, 'new-body')]).toEqual(['', '', '']);

    const profile = await show('profile');
    const message = profile.locator('[data-action="message"]');
    await message.nth(0).click();
    await fill(profile, { 'message-text': 'For you alone' });
    await profile.keyboard.press('Escape');
    await field(profile, 'message-text').waitFor({ state: 'hidden' });
    await tab(profile, /Team/);
    await message.nth(1).click();
    expect(await words(profile, 'message-text')).toBe('');
    quiet();
  });
});

describe('a pane that was closed', () => {
  const inTable = 'pm-data-table tbody tr';
  const pick = (page: Page) => page.locator(`${inTable} input[type="checkbox"]`).first().check();
  test.each([
    ['board', 'pm-kanban .pm-kanban-card[data-id="WEB-126"]', async (page: Page) => {
      await page.locator('pm-kanban .pm-kanban-card[data-id="WEB-126"]').focus();
      for (const key of ['Space', 'ArrowRight', 'Space']) await page.keyboard.press(key);
      await said(page, 'WEB-126 moved to Done');
    }],
    ['tickets', `${inTable} >> nth=0`, async (page: Page) => { await pick(page); await action('assign-me')(page); await said(page, '1 ticket assigned to you'); }],
    ['orders', `${inTable} >> nth=0`, async (page: Page) => { await pick(page); await action('bulk-paid')(page); await said(page, '1 marked as paid'); }],
  ])('%s: stays closed when what it showed is changed in the list', async (id, opener, change) => {
    const page = await show(id);
    const open = () => page.evaluate(() => document.querySelector('pm-app')?.detailOpen);
    if (id === 'orders') await press('pm-segment[value="Pending"]')(page);
    await page.locator(opener).click();
    expect(await open()).toBe(true);
    await action('close-detail')(page);
    expect(await open()).toBe(false);
    await change(page);
    expect(await open()).toBe(false);
    quiet();
  });
});

describe('a countdown', () => {
  test('server-error: the seconds are not in the text that a screen reader reads out at each change', async () => {
    const page = await show('server-error');
    const seconds = page.getByText(/^Trying again in \d+ s\.$/);
    await seconds.waitFor();
    expect(await seconds.evaluate((el) => el.closest('[role="status"], [role="alert"], [aria-live]'))).toBeNull();
    quiet();
  });
});

describe('a page whose data did not come, or not yet', () => {
  /** What a reader finds on the page: the elements' own text too, and nothing that is hidden. */
  const numbers = async (page: Page) => new Set(((await page.locator('main').ariaSnapshot()).replace(/\b\d+ (hours|days|months)\b/g, '').match(/\d[\d.,]*%?/g) ?? []).map((n) => n.replace(/[.,]$/, '')));
  /** Numbers that are right without the data: the order's from the address, the days events are kept, the period that was chosen. */
  const KNOWN: Record<string, string[]> = { 'order-detail': ['4862'], 'audit-log': ['90'], usage: ['1', '9', '2026'], catalogue: ['300'] };
  /** The restaurant is not the menu, and the incidents of the status page come from the incident log. */
  const OTHERS = ['food', 'status'];

  for (const p of PATTERNS.filter((x) => /data-ref="region"[\s\S]*<h1/.test(x.html) && !OTHERS.includes(x.id))) {
    for (const state of (p.states ?? []).filter((s) => s !== 'empty')) {
      test(`${p.id}, ${state}: shows none of its numbers, and offers nothing to do with them`, async () => {
        const page = await show(p.id);
        const ready = await numbers(page);
        // Numbers that are written in the page itself, and those of the state's own text, say nothing about the data.
        const written = p.source?.replace(/\{\{[^}]*\}\}/g, '') ?? '';
        const other = await show(p.id, `state=${state}`);
        const seen = [...await numbers(other)].filter((n) => ready.has(n) && !KNOWN[p.id]?.includes(n) && !written.includes(n));
        expect(seen).toEqual([]);
        if (state === 'error') expect(await other.locator('main [data-action="export"], main [data-action="refund"], main [data-action="ship"]').locator('visible=true').count()).toBe(0);
        quiet();
      });
    }
  }
});

describe('a day that a page writes down', () => {
  // The same moment is another day in UTC: half past eight in the evening in New York, five in the morning in Tokyo.
  const PLACES = [
    { zone: 'America/New_York', now: '2026-12-10T01:30:00Z', today: '2026-12-09', inWords: 'Dec 9, 2026', inFull: '9 December 2026', week: '2026-12-16', quarter: 'Mar 9, 2027' },
    { zone: 'Asia/Tokyo', now: '2026-12-09T20:00:00Z', today: '2026-12-10', inWords: 'Dec 10, 2026', inFull: '10 December 2026', week: '2026-12-17', quarter: 'Mar 10, 2027' },
  ];
  interface Writes { id: string; add: (page: Page) => Promise<unknown>; days: (page: Page) => Promise<unknown>; is: (at: typeof PLACES[number]) => unknown }
  /** What the newest row of the page's first table has for these columns. */
  const newest = (...keys: string[]) => (page: Page) => page.evaluate((names) => {
    const rows: Record<string, unknown>[] = document.querySelector('pm-data-table')?.rows ?? [];
    const row = rows.find((r) => r['owner'] === 'You') ?? rows[0];
    return names.map((name) => row?.[name]);
  }, keys);
  const WRITES: Writes[] = [
    { id: 'files', add: async (page) => {
      await action('upload')(page);
      await page.locator(`${at('upload')} input[type="file"]`).setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
      await action('save-upload')(page);
    }, days: newest('modified'), is: (place) => [place.inWords] },
    { id: 'api-keys', add: async (page) => {
      await action('new')(page);
      await fill(page, { 'new-name': 'Billing worker' });
      await press('create')(page);
      await page.locator(at('reveal')).waitFor();
    }, days: newest('created', 'lastUsed', 'expires'), is: (place) => [place.today, place.today, place.quarter] },
    { id: 'orders', add: async (page) => {
      await action('new')(page);
      await fill(page, { '[name="customer"]': 'Mary Jackson', '[name="email"]': 'mary@example.com' });
      await press(`${at('new-form')} pm-button[type="submit"]`)(page);
    }, days: newest('customer', 'date'), is: (place) => ['Mary Jackson', place.today] },
    { id: 'customer', add: async (page) => { await action('new-order')(page); await press(`${at('new-form')} pm-button[type="submit"]`)(page); }, days: newest('id', 'date'), is: (place) => ['#4863', place.today] },
    { id: 'board', add: async (page) => { await action('new')(page); await fill(page, { '[name="title"]': 'Check the footer' }); await press(`${at('new-form')} pm-button[type="submit"]`)(page); }, days: newest('title', 'due'), is: (place) => ['Check the footer', place.week] },
    { id: 'two-factor', add: async (page) => {
      const onward = press('.pm-wizard-next');
      await onward(page);
      await onward(page);
      await field(page, 'code').pressSequentially('123456');
      await onward(page);
      await page.locator(`${at('saved')} input`).check();
      await onward(page);
    }, days: (page) => page.locator(at('since')).innerText(), is: (place) => place.inFull },
  ];
  for (const place of PLACES) {
    test.each(WRITES.map((one) => [one.id, one] as const))(`%s, in ${place.zone}: is the visitor's own`, async (id, one) => {
      const page = await show(id, '', undefined, place);
      await one.add(page);
      await eventually(async () => expect(await one.days(page)).toEqual(one.is(place)));
      quiet();
    });
  }
});

describe('a form with a mistake', () => {
  type Step = (page: Page) => Promise<unknown>;
  const next = (n: number): Step => async (page) => { await page.locator(`[data-step="${n}"] pm-button[type="submit"]`).click(); await page.locator(`[data-step="${n + 1}"]`).waitFor(); };
  const forms: [form: string, id: string, field: string, ...Step[]][] = [
    ['the discount code', 'cart', 'code', press('[data-ref="code-form"] pm-button')],
    ['a new folder', 'files', 'folder-name', action('new-folder'), action('save-folder')],
    ['a new name', 'files', 'rename-name', press('[data-select]'), action('rename'), (page) => fill(page, { 'rename-name': '' }), action('save-rename')],
    ['the invitations', 'team', 'emails', action('invite'), action('send-invite')],
    ['a review without stars', 'product', 'new-rating', (page) => page.getByRole('tab', { name: 'Reviews' }).click(), action('write'), press('[form="review-form"]')],
    ['a survey without an answer', 'survey', 'score', press('submit')],
    ['an application without a CV', 'careers', 'apply-cv', press('[data-ref="roles"] [data-id]'), (page) => fill(page, { 'apply-name': 'Ann Bell', 'apply-email': 'ann@example.com' }), press('send')],
    ['a workspace without a use', 'onboarding', 'use', (page) => fill(page, { name: 'Analytical Engines' }), next(0), next(1),
      (page) => page.locator(at('use')).evaluate((el) => { Object.assign(el, { value: '' }); }), press('[data-step="2"] pm-button[type="submit"]')],
  ];
  test.each(forms)('%s (%s): the person is taken to the field, which can be out of sight', async (_, id, field, ...steps) => {
    const page = await show(id);
    for (const step of steps) await step(page);
    await updated(page);
    expect(await page.evaluate(() => document.activeElement?.closest<HTMLElement>('[data-ref]')?.dataset['ref'])).toBe(field);
    quiet();
  });

  test.each([390, 1280])('a button beside a field stays at the line of the field when the message comes (every template, %d px)', async (width) => {
    const page = await show('cart', '', { width, height: 800 });
    const moved: string[] = [];
    for (const { id } of PATTERNS.filter((p) => p.html.includes('<pm-input'))) {
      await page.goto(site.url(id));
      await page.waitForFunction(() => 'ready' in document.documentElement.dataset);
      const labels = await page.evaluate(async () => {
        const rows = [...document.querySelectorAll('pm-input')].flatMap((field) => {
          const button = field.checkVisibility() && field.parentElement?.matches('.pm-cluster') && field.parentElement.querySelector(':scope > pm-button');
          return button ? [{ field, button }] : [];
        });
        for (const { field } of rows) field.error = 'Say this in another way.';
        await Promise.all(rows.map(({ field }) => field.updateComplete));
        const box = (el?: Element | null) => el?.getBoundingClientRect() ?? new DOMRect();
        const middle = (el?: Element | null) => box(el).y + box(el).height / 2;
        // In a narrow row the button stands below the field and its message.
        return rows.filter(({ field, button }) => box(button).top < box(field).bottom && Math.abs(middle(field.shadowRoot?.querySelector('input')) - middle(button)) > 2)
          .map(({ field }) => field.label);
      });
      moved.push(...labels.map((label) => `${id}: ${label}`));
    }
    expect(moved).toEqual([]);
    quiet();
    // Its own limit: it opens every template, which takes Firefox about a second each on a busy machine.
  }, 150_000);
});

describe('a row of buttons', () => {
  test('has one height, also in a step that is not open yet (every template)', async () => {
    const page = await show('cart');
    const rows = await page.evaluate((all) => all.flatMap(({ id, html }) => {
      const holder = document.createElement('div');
      holder.innerHTML = html.replace(/<(\/?)template/g, '<$1div');
      return [...holder.querySelectorAll('.pm-cluster, .pm-action-bar')].map((row) => [...row.querySelectorAll(':scope > pm-button')])
        .filter((buttons) => new Set(buttons.map((button) => button.getAttribute('size'))).size > 1)
        .map((buttons) => `${id}: ${buttons.map((button) => `${button.textContent?.trim()} (${button.getAttribute('size') ?? 'as it comes'})`).join(', ')}`);
    }), PATTERNS.map(({ id, html }) => ({ id, html })));
    expect(rows).toEqual([]);
  });
});

describe('a dialog', () => {
  test('"Cancel" and "Close" look the same in every one', () => {
    const ways = PATTERNS.flatMap((p) => [...p.html.matchAll(/<pm-button([^>]*)>(Cancel|Close)<\/pm-button>/g)]
      .filter(([, attributes, text]) => text === 'Cancel' || attributes?.includes('slot="footer"')).map(([, attributes]) => ({ id: p.id, look: attributes?.match(/(?:variant|tone|size)="[^"]*"/g)?.join(' ') })));
    expect(ways.length).toBeGreaterThan(20);
    expect(ways.filter(({ look }) => look !== 'variant="outline" tone="neutral"')).toEqual([]);
  });
});

describe('a sheet of choices', () => {
  test('grouped-settings: the arrow keys reach every choice, and Enter takes the one they are at', async () => {
    const page = await show('grouped-settings');
    const row = page.locator('[data-value="language"]');
    const choices = page.locator(at('options')).getByRole('radio');
    await press('[data-action="choose"][data-id="language"]')(page);
    await choices.first().focus();
    const names = await choices.evaluateAll((list) => list.map((el) => (el instanceof HTMLInputElement ? el.value : '')));
    // Down to the last one and up again: from there on to the first is not everywhere (Safari stays where it is).
    const way = [...names.slice(1).map((name) => ({ key: 'ArrowDown', name })), ...names.slice(0, -1).reverse().map((name) => ({ key: 'ArrowUp', name }))];
    for (const { key, name } of way) {
      await page.keyboard.press(key);
      await updated(page);
      expect([await page.locator(at('choice')).evaluate((el) => Reflect.get(el, 'open')), await row.innerText()]).toEqual([true, name]);
    }
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await said(page, `Language: ${names[1]}`);
    await choices.first().waitFor({ state: 'hidden' });
    expect(await row.innerText()).toBe(names[1] ?? '');
    quiet();
  });
});

describe('an app that has no records yet', () => {
  test.each([
    ['board', 'tasks', 'new', 'new-task', { 'pm-input[name="title"]': 'Lunch menu' }, 'WEB-1 added'],
    ['orders', 'orders', 'new', 'new-order', { 'pm-input[name="customer"]': 'Ann Bell', 'pm-input[name="email"]': 'ann@example.com' }, 'Order #1 created'],
    ['customer', 'orders', 'new-order', 'new-order', {}, 'Order #1 created'],
  ] as const)('%s: the first of its %s is number 1', async (id, list, opens, dialog, texts, says) => {
    const page = await show(id, `data={"${list}":[]}`);
    await action(opens)(page);
    await fill(page, texts);
    await page.locator(`${at(dialog)} pm-button[type="submit"]`).click();
    await page.getByText(says).locator('visible=true').first().waitFor();
    quiet();
  });
});

describe('a double click', () => {
  test.each([
    ['calendar', 'new', { 'ev-title': 'Lunch' }, 'pm-button[form="event-form"]', () => Number(document.querySelector('pm-scheduler')?.events.filter((e) => e.title === 'Lunch').length)],
    ['customer', 'new-order', {}, 'pm-dialog[data-ref="new-order"] pm-button[type="submit"]', () => Number([...document.querySelectorAll('pm-stat')].find((stat) => stat.closest('[data-stat="orders"]'))?.value)],
  ] as const)('%s, on the button that saves in a dialog: saves once', async (id, opens, texts, saves, count) => {
    const page = await show(id);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const before = await page.evaluate(count);
    await action(opens)(page);
    await fill(page, texts);
    await page.locator(saves).dblclick({ delay: 10 });
    await page.waitForFunction(() => ![...document.querySelectorAll('pm-dialog')].some((el) => el.dialog?.open));
    expect([before, await page.evaluate(count)]).toEqual([before, before + 1]);
    quiet();
  });
});
