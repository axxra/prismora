/**
 * Pieces used together, in a real browser (standalone build + prismora.css): a form helper and the form an app
 * swaps under it, server errors and the next save, a fieldset and the controls in it, a wizard and an open list,
 * the theme runtime and the page it was written for. Each test starts from an empty page and writes its own markup,
 * so one cannot lean on what another left behind. Runs in Chrome, Firefox and WebKit.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import { type Browser, type BrowserContext, type Page } from 'playwright-core';
import { launch, serve } from './serve';

setDefaultTimeout(30_000);
let browser: Browser;
let ctx: BrowserContext;
let server: ReturnType<typeof serve>;
let page: Page;
let url = '';
const errors: string[] = [];

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  url = `http://localhost:${server.port}/tests/fixtures/workflows.html`;
  browser = await launch();
  ctx = await browser.newContext({ viewport: { width: 1000, height: 800 } });
  page = await ctx.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

beforeEach(async () => {
  await page.goto(url);
  await page.waitForFunction(() => !!customElements.get('pm-form') && !!customElements.get('pm-input'));
});

/** Write markup into the page and wait until every element in it has drawn. */
async function mount(html: string): Promise<void> {
  await page.evaluate(async (markup) => {
    const stage = document.getElementById('stage')!;
    // A parsed document, not innerHTML on the stage: the markup is the test's own, and a template keeps scripts out.
    const tpl = document.createElement('template');
    tpl.innerHTML = markup;
    stage.replaceChildren(tpl.content);
    await drawn(stage);
    async function drawn(root: ParentNode) {
      for (const el of root.querySelectorAll('*')) await (el as unknown as { updateComplete?: Promise<unknown> }).updateComplete;
    }
  }, html);
}

type Saved = { saved: string[]; invalid: number; settle?: (result: unknown) => void };
/** Record every `pm-submit` of `#pf` (the value of `field`) and every `pm-invalid`; `hold` keeps each save pending until `settle()`. */
const record = (field: string, hold = false) => page.evaluate(([name, wait]) => {
  const w = window as unknown as Saved;
  w.saved = [];
  w.invalid = 0;
  const pf = document.getElementById('pf')!;
  pf.addEventListener('pm-submit', (e) => {
    const detail = (e as CustomEvent<{ values: Record<string, unknown>; waitUntil(p: Promise<unknown>): void }>).detail;
    w.saved.push(String(detail.values[name as string]));
    if (wait) detail.waitUntil(new Promise((done) => { w.settle = done; }));
  });
  pf.addEventListener('pm-invalid', () => { w.invalid++; });
}, [field, hold] as const);
const saved = () => page.evaluate(() => (window as unknown as Saved).saved);
const settle = (result: unknown) => page.evaluate((r) => (window as unknown as Saved).settle!(r), result);
/** What an app does when it switches record: the same pm-form, a new form inside it. */
const swapForm = (id: string, fields: string) => page.evaluate(([i, f]) => {
  const form = document.createElement('form');
  form.id = i!;
  const tpl = document.createElement('template');
  tpl.innerHTML = f!;
  form.append(tpl.content);
  document.getElementById('pf')!.replaceChildren(form);
}, [id, fields]);

describe('pm-form', () => {
  const record1 = (name: string, attrs = '') => `<input name="customer" value="${name}" aria-label="Customer" ${attrs}><button type="submit">Save</button>`;

  test('a replaced inner form is the one that is saved: pm-submit fires for it and the page stays (A1)', async () => {
    await mount(`<pm-form id="pf"><form id="form-ada">${record1('Ada')}</form></pm-form>`);
    await record('customer');
    await page.locator('#pf button').click();
    expect(await saved()).toEqual(['Ada']);
    await swapForm('form-bea', record1('Bea'));
    expect(await page.evaluate(() => { const f = (document.getElementById('pf') as HTMLElement & { form: HTMLFormElement }).form; return [f.id, f.hasAttribute('novalidate')]; })).toEqual(['form-bea', true]);
    await page.locator('#pf button').click();
    // Before: the helper still held form-ada, ignored this submit, and the browser sent a GET to ?customer=Bea.
    expect(page.url()).toBe(url);
    expect(await saved()).toEqual(['Ada', 'Bea']);
  });

  test('a replaced inner form is checked by the helper, not by the browser (A1)', async () => {
    await mount(`<pm-form id="pf"><form id="form-ada">${record1('Ada')}</form></pm-form>`);
    await record('customer');
    await swapForm('form-bea', record1('', 'required'));
    await page.locator('#pf button').click();
    expect(await page.evaluate(() => (window as unknown as Saved).invalid)).toBe(1);
    expect(await page.locator('#form-bea .pm-form-summary li').count()).toBe(1);
    expect(await saved()).toEqual([]);
    await page.locator('#form-bea input').fill('Bea');
    await page.locator('#pf button').click();
    expect(await saved()).toEqual(['Bea']);
    expect(page.url()).toBe(url);
  });

  test('a save that is still running belongs to the form it came from: the replacement is not busy and gets none of its errors (A1)', async () => {
    await mount(`<pm-form id="pf"><form id="form-ada">${record1('Ada')}</form></pm-form>`);
    await record('customer', true);
    await page.locator('#pf button').click();
    expect(await page.evaluate(() => (document.getElementById('pf') as HTMLElement & { busy: boolean }).busy)).toBe(true);
    const adaSettles = await page.evaluateHandle(() => (window as unknown as Saved).settle!);
    await swapForm('form-bea', record1('Bea'));
    expect(await page.evaluate(() => [(document.getElementById('pf') as HTMLElement & { busy: boolean }).busy, document.querySelector<HTMLButtonElement>('#form-bea button')!.disabled, document.getElementById('form-bea')!.hasAttribute('aria-busy')])).toEqual([false, false, false]);
    await page.locator('#pf button').click();
    expect(await saved()).toEqual(['Ada', 'Bea']);
    // Ada's answer arrives late, with an error for a field name both records have.
    await adaSettles.evaluate((done) => done({ errors: { customer: 'Ada is taken' } }));
    await page.evaluate(() => new Promise((done) => setTimeout(done, 30)));
    expect(await page.locator('.pm-form-summary').count()).toBe(0);
    expect(await page.evaluate(() => [(document.getElementById('pf') as HTMLElement & { busy: boolean }).busy, document.querySelector<HTMLInputElement>('#form-bea input')!.validity.valid])).toEqual([true, true]);
    await settle(undefined);
    await page.waitForFunction(() => !(document.getElementById('pf') as HTMLElement & { busy: boolean }).busy);
    expect(await page.evaluate(() => document.querySelector<HTMLButtonElement>('#form-bea button')!.disabled)).toBe(false);
  });

  /** An address the server refuses once: Save, and the answer `{ errors: { email: message } }`. */
  const reject = async (message: string) => {
    await page.locator('#save').click();
    await page.waitForFunction(() => (document.getElementById('pf') as HTMLElement & { busy: boolean }).busy);
    await settle({ errors: { email: message } });
    await page.waitForFunction(() => !(document.getElementById('pf') as HTMLElement & { busy: boolean }).busy);
  };
  const accept = async () => {
    await page.waitForFunction(() => (document.getElementById('pf') as HTMLElement & { busy: boolean }).busy);
    await settle(undefined);
    await page.waitForFunction(() => !(document.getElementById('pf') as HTMLElement & { busy: boolean }).busy);
  };
  const nativeEmail = `<pm-form id="pf"><form><input id="email" name="email" type="email" value="ada@example.com" aria-label="Email"><button id="save" type="submit">Save</button><button id="reset" type="reset">Reset</button></form></pm-form>`;
  const field = () => page.evaluate(() => { const el = document.querySelector<HTMLInputElement>('#email')!; return { valid: el.checkValidity(), custom: el.validity.customError, message: el.validationMessage, own: Object.hasOwn(el, 'error') }; });
  const summary = () => page.locator('#pf .pm-form-summary li').allTextContents();

  test('a server error on a native field: Reset, then a corrected address is saved (A2)', async () => {
    await mount(nativeEmail);
    await record('email', true);
    await reject('Address in use');
    expect(await summary()).toEqual(['Email: Address in use']);
    expect(await field()).toMatchObject({ valid: false, custom: true });
    await page.locator('#reset').click();
    expect(await summary()).toEqual([]);
    // Before: the summary went but the browser kept the message, and no later value could be saved.
    expect(await field()).toMatchObject({ valid: true, custom: false });
    await page.locator('#email').fill('bea@example.com');
    await page.locator('#save').click();
    await accept();
    expect(await saved()).toEqual(['ada@example.com', 'bea@example.com']);
    expect(await summary()).toEqual([]);
  });

  test('a server error on a native field: Save again without editing asks the server again (A2)', async () => {
    await mount(nativeEmail);
    await record('email', true);
    await reject('Address in use');
    await page.locator('#save').click();
    await accept();
    expect(await saved()).toEqual(['ada@example.com', 'ada@example.com']);
    expect(await summary()).toEqual([]);
    expect(await field()).toMatchObject({ valid: true, custom: false });
  });

  test('a second server error on the same native field is on the field, and editing clears it (A2)', async () => {
    await mount(nativeEmail);
    await record('email', true);
    await reject('In use');
    await page.locator('#email').fill('bea@example.com');
    expect(await field()).toMatchObject({ valid: true, custom: false });
    await reject('In use 2');
    expect(await summary()).toEqual(['Email: In use 2']);
    // Before: cleaning up the first error wrote an `error` property on the input, and the second one went there.
    expect(await field()).toEqual({ valid: false, custom: true, message: 'In use 2', own: false });
    await page.locator('#email').fill('cara@example.com');
    expect(await field()).toMatchObject({ valid: true, custom: false, own: false });
    await page.locator('#save').click();
    await accept();
    expect(await saved()).toEqual(['ada@example.com', 'bea@example.com', 'cara@example.com']);
  });

  test('a server error on a Prismora control: its `error`, cleared by Reset, by the next Save and by a choice that fires only pm-change (A2)', async () => {
    await mount(`<pm-form id="pf"><form><pm-input id="email" name="email" type="email" label="Email" value="ada@example.com"></pm-input><pm-date-picker id="due" name="due" label="Due" value="2026-12-10"></pm-date-picker><button id="save" type="submit">Save</button><button id="reset" type="reset">Reset</button></form></pm-form>`);
    await record('email', true);
    const errorsOf = () => page.evaluate(() => ['email', 'due'].map((id) => { const el = document.getElementById(id) as HTMLElement & { error?: string; checkValidity(): boolean }; return [el.error ?? null, el.getAttribute('error'), el.checkValidity()]; }));
    const rejectBoth = async () => {
      await page.locator('#save').click();
      await page.waitForFunction(() => (document.getElementById('pf') as HTMLElement & { busy: boolean }).busy);
      await settle({ errors: { email: 'Address in use', due: 'Too soon' } });
      await page.waitForFunction(() => !(document.getElementById('pf') as HTMLElement & { busy: boolean }).busy);
      await page.evaluate(async () => { for (const id of ['email', 'due']) await (document.getElementById(id) as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete; });
    };
    await rejectBoth();
    expect(await errorsOf()).toEqual([['Address in use', null, false], ['Too soon', null, false]]);
    await page.locator('#reset').click();
    await page.evaluate(async () => { for (const id of ['email', 'due']) await (document.getElementById(id) as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete; });
    expect(await errorsOf()).toEqual([[null, null, true], [null, null, true]]);
    // Save again without editing: the server is asked again.
    await rejectBoth();
    await page.locator('#save').click();
    await accept();
    expect(await saved()).toHaveLength(3);
    // A date is chosen, not typed: the picker fires pm-change and no pm-input, and its error goes with the choice.
    await rejectBoth();
    await page.locator('#due [part="trigger"]').click();
    await page.waitForFunction(() => document.getElementById('due')!.shadowRoot!.activeElement?.localName === 'pm-calendar');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    await page.evaluate(() => (document.getElementById('due') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete);
    expect(await errorsOf()).toEqual([['Address in use', null, false], [null, null, true]]);
  });

  test('a replaced form takes its server errors with it (A1, A2)', async () => {
    await mount(nativeEmail);
    await record('email', true);
    await reject('Address in use');
    const old = await page.evaluateHandle(() => document.querySelector<HTMLInputElement>('#email')!);
    await swapForm('form-bea', '<input id="email" name="email" type="email" value="bea@example.com" aria-label="Email"><button id="save" type="submit">Save</button>');
    // An app that keeps the old form to show it again gets it without the last record's error.
    expect(await old.evaluate((el) => [el.validity.customError, el.form?.querySelector('.pm-form-summary') ?? null])).toEqual([false, null]);
    await page.locator('#save').click();
    await accept();
    expect(await saved()).toEqual(['ada@example.com', 'bea@example.com']);
  });
});

test('no console or page errors', () => { expect(errors).toEqual([]); });
