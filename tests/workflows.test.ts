/**
 * Pieces used together, in a real browser (standalone build + prismora.css): a form helper and the form an app
 * swaps under it, server errors and the next save, a fieldset and the controls in it, a wizard and an open list,
 * the theme runtime and the page it was written for. Each test starts from an empty page and writes its own markup,
 * so one cannot lean on what another left behind. Runs in Chrome, Firefox and WebKit.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import { type Browser, type BrowserContext, type Locator, type Page } from 'playwright-core';
import { ar } from '../packages/elements/src/utils/ar';
import { fr } from '../packages/elements/src/utils/fr';
import type { toast } from '../packages/elements/src/toast';
import type { provideMessages } from '../packages/elements/src/utils/locale';
import { MANIFEST } from '../packages/elements/src/manifest';
import type {} from '../packages/elements/src/components/editor';
import { BROWSER, arrived, copyText, launch, serve, tap, updated, eventually } from './serve';

setDefaultTimeout(30_000);
let browser: Browser;
let ctx: BrowserContext;
let server: ReturnType<typeof serve>;
let page: Page;
let url = '';
const errors: string[] = [];
/** The theme runtime bundled for a page (createTheme needs the colour engine, which the standalone file leaves out). */
let themeBundle = '';

/** A page of its own context, whose errors are collected. */
async function open(): Promise<void> {
  ctx = await browser.newContext({ viewport: { width: 1000, height: 800 } });
  page = await ctx.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
}

beforeAll(async () => {
  const built = await Bun.build({ entrypoints: [join(import.meta.dir, 'fixtures/workflows-theme.ts')], target: 'browser' });
  if (!built.success) throw new Error(built.logs.map(String).join('\n'));
  themeBundle = await built.outputs[0]!.text();
  server = serve(join(import.meta.dir, '..'));
  url = `http://localhost:${server.port}/tests/fixtures/workflows.html`;
  browser = await launch();
  await open();
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

let tests = 0;
beforeEach(async () => {
  // Firefox keeps something of every document that a page has shown, and stands still after some hundreds.
  if (++tests % 100 === 0) {
    await ctx.close();
    await open();
  }
  // A fresh document every time: going to the same address with another fragment (a test that followed a link) would keep the page.
  await page.goto('about:blank');
  await page.goto(url);
  // Nothing saved by the test before (a mode, a tuned control): the fixture reads none of it while loading.
  await page.evaluate(() => localStorage.clear());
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

describe('pm-form and its submit buttons', () => {
  const busy = () => page.evaluate(() => (document.getElementById('pf') as HTMLElement & { busy: boolean }).busy);
  const buttons = () => page.evaluate(() => [...document.querySelectorAll<HTMLButtonElement>('#pf button')].map((b) => b.disabled));

  test('a save that ends leaves a button the app had disabled as it was (A3)', async () => {
    await mount(`<pm-form id="pf"><form><input name="title" value="Post" aria-label="Title"><button id="save" type="submit">Save</button><button id="publish" type="submit" disabled>Publish</button></form></pm-form>`);
    await record('title', true);
    await page.locator('#save').click();
    expect(await busy()).toBe(true);
    expect(await buttons()).toEqual([true, true]);
    await settle(undefined);
    await page.waitForFunction(() => !(document.getElementById('pf') as HTMLElement & { busy: boolean }).busy);
    // Before: every submit button was enabled, Publish too, and a click on it submitted.
    expect(await buttons()).toEqual([false, true]);
    await page.locator('#publish').click({ force: true });
    expect(await saved()).toEqual(['Post']);
  });

  test('a button the app disables while a save runs stays disabled after it (A3)', async () => {
    await mount(`<pm-form id="pf"><form><input name="title" value="Post" aria-label="Title"><button id="save" type="submit">Save</button><button id="publish" type="submit">Publish</button><pm-button id="send" type="submit" loading>Send</pm-button></form></pm-form>`);
    await record('title', true);
    await page.locator('#save').click();
    expect(await buttons()).toEqual([true, true]);
    // The app's own rule, decided while the save is on its way: publishing is not possible any more.
    await page.evaluate(() => { document.querySelector<HTMLButtonElement>('#publish')!.disabled = true; });
    await settle(undefined);
    await page.waitForFunction(() => !(document.getElementById('pf') as HTMLElement & { busy: boolean }).busy);
    expect(await buttons()).toEqual([false, true]);
    // A Prismora button that was loading for the app's own reason is still loading.
    expect(await page.evaluate(() => (document.getElementById('send') as HTMLElement & { loading: boolean }).loading)).toBe(true);
  });

  const drafts = (email: string) => `<pm-form id="pf"><form><input id="email" name="email" type="email" required value="${email}" aria-label="Email">
    <button id="draft" type="submit" name="intent" value="draft" formnovalidate>Save draft</button><button id="publish" type="submit" name="intent" value="publish">Publish</button></form></pm-form>`;
  const sent = () => page.evaluate(() => (window as unknown as { sent: unknown[] }).sent);
  const recordAll = () => page.evaluate(() => {
    const w = window as unknown as { sent: unknown[] };
    w.sent = [];
    document.getElementById('pf')!.addEventListener('pm-submit', (e) => {
      const detail = (e as CustomEvent<{ values: Record<string, unknown>; data: FormData }>).detail;
      w.sent.push({ values: detail.values, data: [...detail.data].map(([k, v]) => `${k}=${String(v)}`) });
    });
  });

  test('the button that was pressed is in the data, as in a native form (A4)', async () => {
    await mount(drafts('ada@example.com'));
    await recordAll();
    await page.locator('#draft').click();
    await page.locator('#publish').click();
    // Before: both saves delivered { email } alone, and the app could not tell a draft from a publication.
    expect(await sent()).toEqual([
      { values: { email: 'ada@example.com', intent: 'draft' }, data: ['email=ada@example.com', 'intent=draft'] },
      { values: { email: 'ada@example.com', intent: 'publish' }, data: ['email=ada@example.com', 'intent=publish'] },
    ]);
    // Submitted from code there is no button, and none is invented.
    await page.evaluate(() => document.querySelector<HTMLFormElement>('#pf form')!.requestSubmit());
    expect((await sent())[2]).toEqual({ values: { email: 'ada@example.com' }, data: ['email=ada@example.com'] });
  });

  test('a button with formnovalidate saves an unfinished form; the others still check it (A4)', async () => {
    await mount(drafts(''));
    await recordAll();
    await page.locator('#publish').click();
    expect(await sent()).toEqual([]);
    expect(await page.locator('#pf .pm-form-summary li').count()).toBe(1);
    // Before: Save draft was refused too, although the button says not to validate.
    await page.locator('#draft').click();
    expect(await sent()).toEqual([{ values: { email: '', intent: 'draft' }, data: ['email=', 'intent=draft'] }]);
    expect(await page.locator('#pf .pm-form-summary').count()).toBe(0);
    await page.evaluate(() => document.querySelector<HTMLFormElement>('#pf form')!.requestSubmit());
    expect(await sent()).toHaveLength(1);
  });
});

describe('Enter in a text field presses the default button of its own form', () => {
  /** The text fields that send their form on Enter; the browser's own beside them says what is right. */
  const FIELDS = { native: '<input name="x" aria-label="Name">', 'pm-input': '<pm-input name="x" label="Name"></pm-input>', 'pm-number-input': '<pm-number-input name="x" label="Seats"></pm-number-input>', 'pm-phone-input': '<pm-phone-input name="x" label="Phone"></pm-phone-input>' };
  /** Forms with the field in them, and what Enter sends: `<form> <the button's entry>`. The button is native or Prismora's. */
  const cases = (field: string, tag: 'button' | 'pm-button'): [name: string, markup: string, sent: string[]][] => {
    const button = (attrs: string) => `<${tag} type="submit" name="act" ${attrs}>${/value="(\w+)"/.exec(attrs)?.[1]}</${tag}>`;
    return [
      ['another form\'s button stands before its own', `<form id="edit">${field}${button('value="delete" form="remove"')}${button('value="save"')}</form><form id="remove"></form>`, ['edit save']],
      ['its button stands outside it', `<form id="edit">${field}</form>${button('value="save" form="edit"')}`, ['edit save']],
      ['the first in the page counts, not the first inside', `${button('value="top" form="edit"')}<form id="edit">${field}${button('value="save"')}</form>`, ['edit top']],
      ['its button outside is disabled', `<form id="edit">${field}</form>${button('value="save" form="edit" disabled')}`, []],
      ['the first is disabled, the second is not', `<form id="edit">${field}${button('value="save" disabled')}${button('value="publish"')}</form>`, []],
      ['another form\'s disabled button does not stop it', `<form id="edit">${field}${button('value="delete" form="remove" disabled')}${button('value="save"')}</form><form id="remove"></form>`, ['edit save']],
      ['only another form has a button', `<form id="edit">${field}${button('value="delete" form="remove"')}</form><form id="remove"></form>`, ['edit']],
      ['no button at all', `<form id="edit">${field}</form>`, ['edit']],
    ];
  };
  /** Press `key` in the field `x` and give every submit the page saw. */
  const press = async (markup: string, key: string) => {
    await mount(markup);
    await page.evaluate(() => {
      const sent: string[] = [];
      (window as unknown as { sent: string[] }).sent = sent;
      for (const form of document.querySelectorAll<HTMLFormElement>('#stage form')) {
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          sent.push([form.id, ...new FormData(form, e.submitter).getAll('act')].join(' '));
        });
      }
    });
    await page.locator('#stage input[name="x"], #stage [name="x"] [data-control]').focus();
    await page.keyboard.press(key);
    return page.evaluate(() => (window as unknown as { sent: string[] }).sent);
  };

  for (const [tag, field] of Object.entries(FIELDS)) {
    test(`${tag}: the first submit button that belongs to the form, wherever it stands`, async () => {
      // The browser does not count a custom element as a submit button, so a native field is only tried with native buttons.
      for (const button of tag === 'native' ? (['button'] as const) : (['button', 'pm-button'] as const)) {
        for (const [name, markup, sent] of cases(field, button)) expect([button, name, await press(markup, 'Enter')]).toEqual([button, name, sent]);
      }
    });
  }

  test('a loading button outside the form holds Enter back until it has finished', async () => {
    const markup = (state: string) => `<form id="edit">${FIELDS['pm-input']}</form><pm-button type="submit" form="edit" name="act" value="save" ${state}>Save</pm-button>`;
    expect(await press(markup('loading'), 'Enter')).toEqual([]);
    expect(await press(markup(''), 'Enter')).toEqual(['edit save']);
  });

  test('pm-textarea: Ctrl+Enter presses the same button', async () => {
    for (const button of ['button', 'pm-button'] as const) {
      for (const [name, markup, sent] of cases('<pm-textarea name="x" label="Notes"></pm-textarea>', button)) expect([button, name, await press(markup, 'Control+Enter')]).toEqual([button, name, sent]);
    }
    expect(await press('<form id="edit"><pm-textarea name="x" label="Notes"></pm-textarea><button name="act" value="save">Save</button></form>', 'Enter')).toEqual([]);
  });

  test('pm-form: a running save holds the submit buttons of its form, also outside it, and none of another form', async () => {
    await mount(`<pm-form id="pf"><form id="edit"><input name="title" value="Post" aria-label="Title"><button id="delete" form="remove">Delete</button><button id="save">Save</button></form></pm-form>
      <form id="remove"></form><button id="far" form="edit">Save</button><pm-button id="footer" type="submit" form="edit">Save</pm-button>`);
    await record('title', true);
    const held = () => page.evaluate(() => ['delete', 'save', 'far', 'footer'].map((id) => { const b = document.getElementById(id) as HTMLButtonElement & { loading?: boolean }; return b.disabled || b.loading === true; }));
    await page.locator('#footer').click();
    expect([await saved(), await held()]).toEqual([['Post'], [false, true, true, true]]);
    await settle(undefined);
    await page.waitForFunction(() => !(document.getElementById('pf') as HTMLElement & { busy: boolean }).busy);
    expect(await held()).toEqual([false, false, false, false]);
  });
});

describe('Enter in a wizard step (F3)', () => {
  const wizard = (field: string) => `<form><pm-wizard id="wz" label="New trip"><pm-wizard-step label="Where">${field}</pm-wizard-step><pm-wizard-step label="When"><p>Second step</p></pm-wizard-step></pm-wizard></form>`;
  const step = () => page.evaluate(() => (document.getElementById('wz') as HTMLElement & { current: number }).current);
  const value = () => page.evaluate(() => (document.querySelector('#wz [name="f"]') as HTMLElement & { value: string }).value);
  const submits = () => page.evaluate(() => { const w = window as unknown as { submits: number }; w.submits = 0; document.querySelector('#stage form')!.addEventListener('submit', (e) => { e.preventDefault(); w.submits++; }); });
  const cities = '<option value="pdx">Portland</option><option value="sea">Seattle</option>';

  test('pm-combobox: Enter in the open list chooses the option; Enter in the closed field moves on', async () => {
    await mount(wizard(`<pm-combobox name="f" label="City">${cities}</pm-combobox>`));
    await submits();
    await page.locator('#wz pm-combobox input').focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    // Before: the wizard took the key first and moved to step 2 with nothing chosen.
    expect([await value(), await step()]).toEqual(['pdx', 0]);
    await page.keyboard.press('Enter');
    expect([await value(), await step()]).toEqual(['pdx', 1]);
    expect(await page.evaluate(() => (window as unknown as { submits: number }).submits)).toBe(0);
  });

  test('pm-combobox, required: Enter chooses instead of being refused for an empty field', async () => {
    await mount(wizard(`<pm-combobox name="f" label="City" required>${cities}</pm-combobox>`));
    await page.locator('#wz pm-combobox input').focus();
    await page.keyboard.type('sea');
    await page.keyboard.press('Enter');
    expect([await value(), await step()]).toEqual(['sea', 0]);
    await page.keyboard.press('Enter');
    expect(await step()).toBe(1);
  });

  test('pm-input: Enter moves on and does not submit the form', async () => {
    await mount(wizard(`<pm-input name="f" label="City"></pm-input>`));
    await submits();
    await page.locator('#wz pm-input input').fill('Portland');
    await page.keyboard.press('Enter');
    expect(await step()).toBe(1);
    expect(await page.evaluate(() => (window as unknown as { submits: number }).submits)).toBe(0);
  });

  test('pm-date-picker and pm-time-picker: Enter takes what was typed, then moves on', async () => {
    for (const [tag, typed, held] of [['pm-date-picker', '2026-12-24', '2026-12-24'], ['pm-time-picker', '10:15', '10:15']] as const) {
      await mount(wizard(`<${tag} name="f" label="When" required></${tag}>`));
      await page.locator(`#wz ${tag} input`).fill(typed);
      await page.keyboard.press('Enter');
      // Before: the wizard checked the step before the field had taken the text, and refused a filled field as empty.
      expect([tag, await value(), await step()]).toEqual([tag, held, 1]);
    }
  });

  test('pm-date-picker: Enter on a day of the open calendar picks it', async () => {
    await mount(wizard(`<pm-date-picker name="f" label="When" value="2026-12-10"></pm-date-picker>`));
    await page.locator('#wz pm-date-picker [part="trigger"]').click();
    await page.waitForFunction(() => document.querySelector('#wz pm-date-picker')!.shadowRoot!.activeElement?.localName === 'pm-calendar');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    expect([await value(), await step()]).toEqual(['2026-12-09', 0]);
  });

  test('pm-tree-select with search, pm-select, pm-cascader: Enter opens and chooses, the wizard stays', async () => {
    await mount(wizard(`<pm-tree-select name="f" label="Folder" searchable options='[{"value":"docs","label":"Documents"},{"value":"media","label":"Media"}]'></pm-tree-select>`));
    await page.locator('#wz pm-tree-select button[role="combobox"]').click();
    await page.locator('#wz pm-tree-select input[type="search"]').fill('med');
    await page.waitForFunction(() => document.querySelector('#wz pm-tree-select')!.shadowRoot!.querySelector('#t-media[data-active]'));
    await page.keyboard.press('Enter');
    expect([await value(), await step()]).toEqual(['media', 0]);

    await mount(wizard(`<pm-select name="f" label="City">${cities}</pm-select>`));
    await page.locator('#wz pm-select').evaluate((el: HTMLElement) => el.focus());
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    expect(await step()).toBe(0);
    expect(await value()).not.toBe('');

    await mount(wizard(`<pm-cascader name="f" label="Place" options='[{"value":"us","label":"United States","children":[{"value":"pdx","label":"Portland"}]}]'></pm-cascader>`));
    await page.locator('#wz pm-cascader button[role="combobox"]').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    expect([await value(), await step()]).toEqual(['pdx', 0]);
  });

  test('pm-phone-input: Enter in the country search chooses the country', async () => {
    await mount(wizard(`<pm-phone-input name="f" label="Phone" country="GB"></pm-phone-input>`));
    await page.locator('#wz pm-phone-input button[aria-haspopup]').click();
    await page.locator('#wz pm-phone-input input[type="search"]').fill('Germany');
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => (document.querySelector('#wz pm-phone-input') as HTMLElement & { country: string }).country)).toBe('DE');
    expect(await step()).toBe(0);
  });

  test('pm-command: Enter in the palette runs the command', async () => {
    await mount(wizard(`<pm-command id="cmd" label="Commands"><pm-command-item value="open">Open file</pm-command-item><pm-command-item value="save">Save file</pm-command-item></pm-command>`));
    await page.evaluate(() => {
      const cmd = document.getElementById('cmd') as HTMLElement & { show(): void };
      cmd.addEventListener('pm-select', (e) => { (window as unknown as { ran: string }).ran = (e as CustomEvent<{ value: string }>).detail.value; });
      cmd.show();
    });
    await page.locator('#cmd input').fill('save');
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => (window as unknown as { ran?: string }).ran)).toBe('save');
    expect(await step()).toBe(0);
  });
});

describe('a chosen value with a comma in it stays one value (F4)', () => {
  type Multi = HTMLElement & { value: string; values: string[]; updateComplete: Promise<unknown> };
  /** The control's list, what the form sends under `city`, and the `values` of its last pm-change. */
  const chosen = () => page.evaluate(async () => {
    const el = document.querySelector<Multi>('#stage [name="city"]')!;
    await el.updateComplete;
    return { values: el.values, sent: new FormData(document.querySelector<HTMLFormElement>('#stage form')!).getAll('city'), event: (window as unknown as { last?: string[] }).last ?? null };
  });
  const hear = () => page.evaluate(() => {
    document.querySelector('#stage form')!.addEventListener('pm-change', (e) => { (window as unknown as { last: string[] }).last = (e as CustomEvent<{ values: string[] }>).detail.values; });
  });
  const all = (list: string[]) => ({ values: list, sent: list, event: list });

  test('pm-checkbox-group: "Portland, OR" is chosen, shown checked and sent as one entry', async () => {
    await mount(`<form><pm-checkbox-group name="city" label="City"><pm-choice value="Portland, OR">Portland</pm-choice><pm-choice value="Salem">Salem</pm-choice></pm-checkbox-group></form>`);
    await hear();
    await page.locator('#stage input').first().click();
    // Before: values and the form both held "Portland" and " OR", and the box drew unchecked.
    expect(await chosen()).toEqual(all(['Portland, OR']));
    expect(await page.locator('#stage input').first().isChecked()).toBe(true);
    await page.locator('#stage input').nth(1).click();
    expect(await chosen()).toEqual(all(['Portland, OR', 'Salem']));
    await page.locator('#stage input').first().click();
    expect(await chosen()).toEqual(all(['Salem']));
  });

  test('pm-checkbox-group: the comma shorthand still means two choices, and a list or a JSON array keeps a comma', async () => {
    await mount(`<form><pm-checkbox-group name="city" label="City" value="a,b"><pm-choice value="a">A</pm-choice><pm-choice value="b">B</pm-choice><pm-choice value="c, d">C</pm-choice></pm-checkbox-group></form>`);
    expect(await chosen()).toMatchObject({ values: ['a', 'b'], sent: ['a', 'b'] });
    await page.evaluate(() => { document.querySelector<Multi>('#stage [name="city"]')!.values = ['c, d', 'a']; });
    expect(await chosen()).toMatchObject({ values: ['c, d', 'a'], sent: ['c, d', 'a'] });
    expect(await page.evaluate(() => [...document.querySelector('#stage [name="city"]')!.shadowRoot!.querySelectorAll('input')].map((i) => i.checked))).toEqual([true, false, true]);
    await page.evaluate(() => document.querySelector('#stage [name="city"]')!.setAttribute('value', '["c, d"]'));
    expect(await chosen()).toMatchObject({ values: ['c, d'], sent: ['c, d'] });
    await page.evaluate(() => document.querySelector('#stage [name="city"]')!.setAttribute('value', 'b, a'));
    expect(await chosen()).toMatchObject({ values: ['b', 'a'], sent: ['b', 'a'] });
  });

  test('pm-toggle-group, pm-combobox and pm-tree-select with `multiple`, and pm-transfer: the same', async () => {
    await mount(`<form><pm-toggle-group name="city" label="City" multiple><pm-toggle value="Portland, OR">Portland</pm-toggle><pm-toggle value="Salem">Salem</pm-toggle></pm-toggle-group></form>`);
    await hear();
    await page.locator('#stage pm-toggle').first().click();
    expect(await chosen()).toEqual(all(['Portland, OR']));
    expect(await page.evaluate(() => document.querySelector<HTMLElement & { pressed: boolean }>('#stage pm-toggle')!.pressed)).toBe(true);
    await page.locator('#stage pm-toggle').nth(1).click();
    expect(await chosen()).toEqual(all(['Portland, OR', 'Salem']));

    await mount(`<form><pm-combobox name="city" label="City" multiple><option value="Portland, OR">Portland</option><option value="Salem">Salem</option></pm-combobox></form>`);
    await hear();
    const input = page.locator('#stage pm-combobox input');
    const pick = async (label: string) => {
      await input.focus();
      if (await input.getAttribute('aria-expanded') !== 'true') await page.keyboard.press('ArrowDown');
      await page.locator('#stage pm-combobox [role="option"]', { hasText: label }).click();
    };
    await pick('Portland');
    expect(await chosen()).toEqual(all(['Portland, OR']));
    expect(await page.locator('#stage pm-combobox [part="tag"]').count()).toBe(1);
    await pick('Salem');
    expect(await chosen()).toEqual(all(['Portland, OR', 'Salem']));
    // Backspace takes the last tag away, whole.
    await input.focus();
    await page.keyboard.press('Backspace');
    expect(await chosen()).toEqual(all(['Portland, OR']));

    await mount(`<form><pm-tree-select name="city" label="City" multiple options='[{"value":"Portland, OR","label":"Portland"},{"value":"Salem","label":"Salem"}]'></pm-tree-select></form>`);
    await hear();
    await page.locator('#stage pm-tree-select button[role="combobox"]').click();
    await page.locator('#stage pm-tree-select .pm-option').first().click();
    expect(await chosen()).toEqual(all(['Portland, OR']));
    expect(await page.locator('#stage pm-tree-select .pm-option').first().getAttribute('aria-checked')).toBe('true');
    await page.locator('#stage pm-tree-select .pm-option').nth(1).click();
    expect(await chosen()).toEqual(all(['Portland, OR', 'Salem']));

    await mount(`<form><pm-transfer name="city" label="City" options='[{"value":"Portland, OR","label":"Portland"},{"value":"Salem","label":"Salem"}]'></pm-transfer></form>`);
    await hear();
    await page.locator('#stage #lb-source .pm-option').first().click();
    await page.locator('#stage .pm-transfer-actions button').nth(1).click();
    expect(await chosen()).toEqual(all(['Portland, OR']));
    // Its `value` takes a list, too.
    await page.evaluate(() => Object.assign(document.querySelector('#stage pm-transfer')!, { value: ['Salem', 'Portland, OR'] }));
    expect(await chosen()).toMatchObject({ values: ['Salem', 'Portland, OR'], sent: ['Salem', 'Portland, OR'] });
  });

  test('controls with one value keep a comma in it: pm-segmented, pm-select, pm-radio-group, pm-cascader', async () => {
    for (const markup of [
      `<pm-segmented name="city" label="City" value="Portland, OR"><pm-segment value="Portland, OR">Portland</pm-segment><pm-segment value="Salem">Salem</pm-segment></pm-segmented>`,
      `<pm-select name="city" label="City" value="Portland, OR"><option value="Portland, OR">Portland</option><option value="Salem">Salem</option></pm-select>`,
      `<pm-radio-group name="city" label="City" value="Portland, OR"><pm-radio value="Portland, OR">Portland</pm-radio><pm-radio value="Salem">Salem</pm-radio></pm-radio-group>`,
      `<pm-cascader name="city" label="City" value="Portland, OR" options='[{"value":"Portland, OR","label":"Portland"}]'></pm-cascader>`,
    ]) {
      await mount(`<form>${markup}</form>`);
      expect((await chosen()).sent).toEqual(['Portland, OR']);
    }
  });
});

/**
 * One of each form-associated element with a value, by tag. `name="f"` on each, so its form entries are `getAll('f')`.
 * The list is checked against the manifest: a new form control has to be added here.
 */
const FORM_CONTROLS: Record<string, string> = {
  'pm-block-editor': `<pm-block-editor name="f" label="Article" value="<p>Hello</p>"></pm-block-editor>`,
  'pm-button': `<pm-button name="f" value="go" type="submit">Go</pm-button>`,
  'pm-cascader': `<pm-cascader name="f" label="Place" value="pdx" options='[{"value":"us","label":"United States","children":[{"value":"pdx","label":"Portland"}]}]'></pm-cascader>`,
  'pm-checkbox': `<pm-checkbox name="f" checked>Agree</pm-checkbox>`,
  'pm-checkbox-group': `<pm-checkbox-group name="f" label="Topics" value="a"><pm-choice value="a">Alpha</pm-choice><pm-choice value="b">Beta</pm-choice></pm-checkbox-group>`,
  'pm-color-picker': `<pm-color-picker name="f" label="Colour" value="#ff0000"></pm-color-picker>`,
  'pm-combobox': `<pm-combobox name="f" label="City" value="pdx"><option value="pdx">Portland</option><option value="sea">Seattle</option></pm-combobox>`,
  'pm-date-picker': `<pm-date-picker name="f" label="Due" value="2026-12-10"></pm-date-picker>`,
  'pm-editor': `<pm-editor name="f" label="Notes" value="<p>Hello</p>"></pm-editor>`,
  'pm-file-upload': `<pm-file-upload name="f" label="Files"></pm-file-upload>`,
  'pm-input': `<pm-input name="f" label="Project" value="Prismora"></pm-input>`,
  'pm-number-input': `<pm-number-input name="f" label="Seats" value="3"></pm-number-input>`,
  'pm-phone-input': `<pm-phone-input name="f" label="Phone" value="+14155550123"></pm-phone-input>`,
  'pm-pin-input': `<pm-pin-input name="f" label="Code" length="4" value="1234"></pm-pin-input>`,
  'pm-radio-group': `<pm-radio-group name="f" label="Plan" value="solo"><pm-radio value="solo">Solo</pm-radio><pm-radio value="team">Team</pm-radio></pm-radio-group>`,
  'pm-range-slider': `<pm-range-slider name="f" label="Price" value="20,60"></pm-range-slider>`,
  'pm-rating': `<pm-rating name="f" label="Rating" value="3"></pm-rating>`,
  'pm-segmented': `<pm-segmented name="f" label="View" value="list"><pm-segment value="list">List</pm-segment><pm-segment value="grid">Grid</pm-segment></pm-segmented>`,
  'pm-select': `<pm-select name="f" label="Country" value="de"><option value="de">Germany</option><option value="se">Sweden</option></pm-select>`,
  'pm-signature': `<pm-signature name="f" label="Signature"></pm-signature>`,
  'pm-slider': `<pm-slider name="f" label="Volume" value="40"></pm-slider>`,
  'pm-switch': `<pm-switch name="f" checked>Email</pm-switch>`,
  'pm-textarea': `<pm-textarea name="f" label="Notes" value="Hello"></pm-textarea>`,
  'pm-time-picker': `<pm-time-picker name="f" label="Start" value="09:30"></pm-time-picker>`,
  'pm-toggle-group': `<pm-toggle-group name="f" label="Style" value="bold"><pm-toggle value="bold">Bold</pm-toggle><pm-toggle value="italic">Italic</pm-toggle></pm-toggle-group>`,
  'pm-transfer': `<pm-transfer name="f" label="Columns" value='["name"]' options='[{"value":"name","label":"Name"},{"value":"email","label":"Email"}]'></pm-transfer>`,
  'pm-tree-select': `<pm-tree-select name="f" label="Folder" value="docs" options='[{"value":"docs","label":"Documents"},{"value":"media","label":"Media"}]'></pm-tree-select>`,
};
/** The form-associated tags that have no entry until a person has done something (a file, a drawing) or was the submitter. */
const NO_ENTRY = ['pm-button', 'pm-file-upload', 'pm-signature'];

describe('a fieldset and the controls in it (F1)', () => {
  const formTags = MANIFEST.components.filter((c) => c.formAssociated).map((c) => c.tag).sort();

  test('the list of form controls here is the manifest\'s', () => {
    expect(Object.keys(FORM_CONTROLS).sort()).toEqual(formTags);
  });

  /** What the page says about the control in `#set`: the browser's disabled state, the author's own flag, its form entries. */
  const state = () => page.evaluate(() => {
    const el = document.querySelector('#set')!.querySelector<HTMLElement & { disabled?: boolean }>('[name="f"]')!;
    return {
      disabled: el.matches(':disabled'),
      own: [el.hasAttribute('disabled'), el.disabled === true],
      entries: new FormData(document.querySelector<HTMLFormElement>('#stage form')!).getAll('f').map((v) => (typeof v === 'string' ? v : `file:${v.name}`)),
    };
  });
  const setFieldset = (off: boolean) => page.evaluate(async (d) => {
    document.querySelector<HTMLFieldSetElement>('#set')!.disabled = d;
    for (const el of document.querySelectorAll('#stage *')) await (el as unknown as { updateComplete?: Promise<unknown> }).updateComplete;
    // The editors draw on their own, a frame later at most.
    await new Promise((done) => requestAnimationFrame(() => done(undefined)));
  }, off);
  /** Whether Tab from the button before the form lands in the control (true) or passes it (false). */
  const tabReaches = async () => {
    await page.locator('#before').focus();
    await page.keyboard.press('Tab');
    return page.evaluate(() => { const el = document.querySelector('#set [name="f"]')!; const at = document.activeElement; return !!at && (at === el || el.contains(at)); });
  };

  for (const [tag, markup] of Object.entries(FORM_CONTROLS)) {
    test(`${tag}: a fieldset turned off and on again leaves it as it was`, async () => {
      await mount(`<button id="before" type="button">Before</button><form><fieldset id="set"><legend>Details</legend>${markup}</fieldset></form><button id="after" type="button">After</button>`);
      const start = await state();
      expect(start).toMatchObject({ disabled: false, own: [false, false] });
      if (!NO_ENTRY.includes(tag)) expect(start.entries.length).toBeGreaterThan(0);
      expect(await tabReaches()).toBe(true);

      await setFieldset(true);
      // Disabled by the fieldset, and that is not the control's own `disabled`.
      expect(await state()).toEqual({ disabled: true, own: [false, false], entries: [] });
      expect(await tabReaches()).toBe(false);

      await setFieldset(false);
      // Before: 24 of the 27 kept a `disabled` attribute of their own here, and their values left the form for good.
      expect(await state()).toEqual(start);
      expect(await tabReaches()).toBe(true);
    });

    test(`${tag}: disabled by its own attribute, it stays so when the fieldset comes back on`, async () => {
      await mount(`<button id="before" type="button">Before</button><form><fieldset id="set"><legend>Details</legend>${markup.replace(' name="f"', ' name="f" disabled')}</fieldset></form>`);
      const own = { disabled: true, own: [true, true], entries: [] };
      expect(await state()).toEqual(own);
      await setFieldset(true);
      expect(await state()).toEqual(own);
      await setFieldset(false);
      expect(await state()).toEqual(own);
      expect(await tabReaches()).toBe(false);
      // The author enables it: only now is it usable and submitted.
      await page.evaluate(async () => { const el = document.querySelector<HTMLElement & { disabled: boolean; updateComplete?: Promise<unknown> }>('#set [name="f"]')!; el.disabled = false; await el.updateComplete; await new Promise((done) => requestAnimationFrame(() => done(undefined))); });
      expect(await state()).toMatchObject({ disabled: false, own: [false, false] });
      expect(await tabReaches()).toBe(true);
    });

    test(`${tag}: in the first legend of a disabled fieldset it stays usable`, async () => {
      // HTML's exemption: what is inside a disabled fieldset's first legend is not disabled.
      await mount(`<button id="before" type="button">Before</button><form><fieldset id="set" disabled><legend>${markup}</legend><input name="other" value="x" aria-label="Other"></fieldset></form>`);
      const start = await state();
      expect(start).toMatchObject({ disabled: false, own: [false, false] });
      if (!NO_ENTRY.includes(tag)) expect(start.entries.length).toBeGreaterThan(0);
      expect(await tabReaches()).toBe(true);
      expect(await page.evaluate(() => document.querySelector('#set [name="other"]')!.matches(':disabled'))).toBe(true);
    });
  }
});

/** What a person does to each form control to change its value, in the markup of FORM_CONTROLS. */
const EDIT: Record<string, (el: Locator) => Promise<void>> = {
  'pm-block-editor': async (el) => { await el.locator('[contenteditable="true"]').first().click(); await page.keyboard.type('More'); },
  'pm-cascader': async (el) => { await el.locator('button[role="combobox"]').click(); await el.locator('#o-us').click(); await el.locator('#o-sea').click(); },
  'pm-checkbox': (el) => el.locator('input').click(),
  'pm-checkbox-group': (el) => el.locator('input').nth(1).click(),
  'pm-color-picker': async (el) => { await el.locator('input[data-control]').fill('#00ff00'); await page.keyboard.press('Tab'); },
  'pm-combobox': async (el) => { await el.locator('input').focus(); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); },
  'pm-date-picker': async (el) => { await el.locator('input').fill('2026-12-24'); await page.keyboard.press('Tab'); },
  'pm-editor': async (el) => { await el.locator('[contenteditable="true"]').first().click(); await page.keyboard.type('More'); },
  'pm-file-upload': (el) => el.locator('input[type="file"]').setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('a') }),
  'pm-input': (el) => el.locator('input').fill(''),
  'pm-number-input': async (el) => { await el.locator('input').fill('7'); await page.keyboard.press('Tab'); },
  'pm-phone-input': async (el) => { await el.locator('input[data-control]').fill('+442071234567'); await page.keyboard.press('Tab'); },
  'pm-pin-input': async (el) => { await el.locator('input').nth(3).focus(); await page.keyboard.press('Backspace'); },
  'pm-radio-group': (el) => el.locator('input').nth(1).click(),
  'pm-range-slider': async (el) => { await el.locator('input').first().focus(); await page.keyboard.press('ArrowRight'); },
  'pm-rating': (el) => el.locator('button').nth(4).click(),
  'pm-segmented': (el) => el.locator('pm-segment').nth(1).click(),
  'pm-select': async (el) => { await el.locator('select').selectOption('se'); },
  'pm-signature': async (el) => {
    await el.scrollIntoViewIfNeeded();
    const box = (await el.locator('canvas').boundingBox())!;
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + 80, box.y + 40, { steps: 4 });
    await page.mouse.up();
  },
  'pm-slider': async (el) => { await el.locator('input').focus(); await page.keyboard.press('ArrowRight'); },
  'pm-switch': (el) => el.locator('input').click(),
  'pm-textarea': (el) => el.locator('textarea').fill(''),
  'pm-time-picker': async (el) => { await el.locator('input').fill('10:15'); await page.keyboard.press('Tab'); },
  'pm-toggle-group': (el) => el.locator('pm-toggle').nth(1).click(),
  'pm-transfer': async (el) => { await el.locator('#lb-source .pm-option').first().click(); await el.locator('.pm-transfer-actions button').nth(1).click(); },
  'pm-tree-select': async (el) => { await el.locator('button[role="combobox"]').click(); await el.locator('#t-media').click(); },
};

describe('what a listener of pm-input and pm-change finds in the form (F2)', () => {
  type Heard = { type: string; entries: string[]; valid: boolean };
  const entriesOf = () => page.evaluate(() => new FormData(document.querySelector<HTMLFormElement>('#stage form')!).getAll('f').map((v) => (typeof v === 'string' ? v : `file:${v.name}`)));
  /** Inside each public event of the control: its form entries and whether the form is valid, as an autosave reads them. */
  const listen = () => page.evaluate(() => {
    const heard: Heard[] = [];
    (window as unknown as { heard: Heard[] }).heard = heard;
    const form = document.querySelector<HTMLFormElement>('#stage form')!;
    for (const type of ['pm-input', 'pm-change']) {
      form.addEventListener(type, (e) => {
        if (!(e.target as Element).matches('[name="f"]')) return;
        heard.push({ type, entries: new FormData(form).getAll('f').map((v) => (typeof v === 'string' ? v : `file:${v.name}`)), valid: form.checkValidity() });
      });
    }
  });
  const heard = () => page.evaluate(() => (window as unknown as { heard: Heard[] }).heard);
  const drawn = () => page.evaluate(async () => {
    for (const el of document.querySelectorAll('#stage *')) await (el as unknown as { updateComplete?: Promise<unknown> }).updateComplete;
    await new Promise((done) => requestAnimationFrame(() => done(undefined)));
    const form = document.querySelector<HTMLFormElement>('#stage form')!;
    return { entries: new FormData(form).getAll('f').map((v) => (typeof v === 'string' ? v : `file:${v.name}`)), valid: form.checkValidity() };
  });

  test('every form control but the button has an edit here', () => {
    expect(Object.keys(EDIT).sort()).toEqual(Object.keys(FORM_CONTROLS).filter((tag) => tag !== 'pm-button').sort());
  });

  for (const [tag, edit] of Object.entries(EDIT)) {
    test(`${tag}: the form already has the new value when its event fires`, async () => {
      await mount(`<form>${FORM_CONTROLS[tag]!.replace(' name="f"', ' name="f" required')}</form>`);
      // The cascader's second city, for a value to move to.
      if (tag === 'pm-cascader') await page.evaluate(async () => { const el = document.querySelector<HTMLElement & { options: unknown; updateComplete: Promise<unknown> }>('pm-cascader')!; el.options = [{ value: 'us', label: 'United States', children: [{ value: 'pdx', label: 'Portland' }, { value: 'sea', label: 'Seattle' }] }]; await el.updateComplete; });
      const before = await entriesOf();
      await listen();
      await edit(page.locator(`#stage ${tag}`));
      const events = await heard();
      const after = await drawn();
      expect(events.length).toBeGreaterThan(0);
      // The edit did change what the form sends.
      expect(after.entries).not.toEqual(before);
      // Before: the form value and validity were written when the control drew, after the event: a listener read the last value.
      expect(events.at(-1)).toMatchObject(after);
    });
  }

  test('pm-input and pm-checkbox, step by step: cleared and typed, checked and unchecked', async () => {
    await mount(`<form><pm-input id="title" name="f" label="Title" value="draft" required></pm-input><pm-checkbox id="agree" name="g" required>Agree</pm-checkbox></form>`);
    await page.evaluate(() => {
      const log: unknown[] = [];
      (window as unknown as { log: unknown[] }).log = log;
      const form = document.querySelector<HTMLFormElement>('#stage form')!;
      const read = (e: Event) => { const data = new FormData(form); log.push([(e.target as Element).id, e.type, data.get('f'), data.get('g'), (e.target as HTMLElement & { checkValidity(): boolean }).checkValidity()]); };
      form.addEventListener('pm-input', read);
      form.addEventListener('pm-change', read);
    });
    await page.locator('#title input').fill('');
    await page.locator('#title input').fill('x');
    await page.locator('#agree input').click();
    await page.locator('#agree input').click();
    expect(await page.evaluate(() => (window as unknown as { log: unknown[] }).log)).toEqual([
      ['title', 'pm-input', '', null, false],
      ['title', 'pm-input', 'x', null, true],
      // Leaving the field for the checkbox commits the text.
      ['title', 'pm-change', 'x', null, true],
      ['agree', 'pm-change', 'x', 'on', true],
      ['agree', 'pm-change', 'x', null, false],
    ]);
  });
});

describe('pm-zoom', () => {
  const view = `<pm-zoom id="zm" label="Plan" style="inline-size: 300px"><div style="inline-size: 300px; block-size: 200px; background: #ccc"></div></pm-zoom>`;
  type Zoom = HTMLElement & { scale: number; min: number; max: number; updateComplete: Promise<unknown> };
  /** The public scale and the scale and offset the content is drawn with. */
  const drawn = () => page.evaluate(async () => {
    const el = document.getElementById('zm') as Zoom;
    await el.updateComplete; await el.updateComplete;
    const content = el.shadowRoot!.querySelector<HTMLElement>('.pm-zoom-content')!;
    // What it is told to draw (the way there is a transition): translate(x, y) scale(s).
    const [x, y, drawn] = (content.style.transform.match(/-?[\d.]+/g) ?? []).map(Number);
    const box = el.shadowRoot!.querySelector<HTMLElement>('.pm-zoom')!;
    return { scale: el.scale, drawn, x: Math.round(x ?? 0), y: Math.round(y ?? 0), view: [box.clientWidth, box.clientHeight], size: [content.offsetWidth, content.offsetHeight] };
  });
  const set = (props: Partial<Pick<Zoom, 'scale' | 'min' | 'max'>>) => page.evaluate((p) => { Object.assign(document.getElementById('zm')!, p); }, props);

  // These two were checks in tests/props-behaviour.test.ts while `min` and `max` showed nothing until a key was
  // pressed. They draw at once now (below), so they are attributes like any other there, and the keys are checked here.
  test('zooming in with the keys stops at max, where the zoom-in button goes off', async () => {
    for (const [extra, scale] of [['max="2"', 2], ['', 4]] as const) {
      await mount(view.replace('label="Plan"', `label="Plan" ${extra}`));
      await page.locator('#zm .pm-zoom').focus();
      for (let i = 0; i < 6; i++) await page.keyboard.press('+');
      expect((await drawn()).scale).toBe(scale);
      await page.waitForFunction(() => document.getElementById('zm')!.shadowRoot!.querySelector<HTMLButtonElement>('.pm-zoom-btn[aria-label="Zoom in"]')!.disabled);
    }
  });

  test('zooming out with the keys stops at min', async () => {
    for (const [extra, scale] of [['min="0.5"', 0.5], ['', 1]] as const) {
      await mount(view.replace('label="Plan"', `label="Plan" ${extra}`));
      await page.locator('#zm .pm-zoom').focus();
      for (let i = 0; i < 3; i++) await page.keyboard.press('-');
      expect((await drawn()).scale).toBe(scale);
    }
  });

  test('a lower max brings a scale above it down at once, inside the edges (C1)', async () => {
    await mount(view);
    await set({ scale: 3 });
    expect(await drawn()).toMatchObject({ scale: 3, drawn: 3 });
    await set({ max: 2 });
    const now = await drawn();
    // Before: scale stayed 3 and the content was still drawn at scale(3) until the next gesture.
    expect(now).toMatchObject({ scale: 2, drawn: 2 });
    // The content still covers the view: no gap at an edge.
    expect(now.x).toBeLessThanOrEqual(0);
    expect(now.x).toBeGreaterThanOrEqual(now.view[0]! - now.size[0]! * 2);
    expect(now.y).toBeLessThanOrEqual(0);
    expect(now.y).toBeGreaterThanOrEqual(now.view[1]! - now.size[1]! * 2);
  });

  test('a higher min brings a scale under it up at once (C1)', async () => {
    await mount(view);
    await set({ scale: 1.5 });
    await set({ min: 2 });
    expect(await drawn()).toMatchObject({ scale: 2, drawn: 2 });
    // Limits that still hold the scale change nothing.
    await set({ max: 6, min: 1 });
    expect(await drawn()).toMatchObject({ scale: 2, drawn: 2 });
  });
});

describe('pm-menu', () => {
  const menu = `<button id="more" popovertarget="mn" aria-haspopup="menu">More</button>
    <pm-menu id="mn"><a role="menuitem" id="go" href="#went">Open</a><a role="menuitem" id="aria-off" href="#aria-off-went" aria-disabled="true">Archive</a><a role="menuitem" id="attr-off" href="#attr-off-went" disabled>Delete</a></pm-menu>`;
  const openMenu = async () => {
    if (await page.evaluate(() => document.getElementById('mn')!.matches(':popover-open'))) return;
    await page.locator('#more').click();
    // Open, and the menu has heard so: it then moves focus to its first item.
    await page.waitForFunction(() => document.getElementById('mn')!.matches(':popover-open') && document.activeElement?.id === 'go');
  };
  const selected = () => page.evaluate(() => (window as unknown as { picked: string[] }).picked);
  const hear = () => page.evaluate(() => {
    const w = window as unknown as { picked: string[] };
    w.picked = [];
    document.getElementById('mn')!.addEventListener('pm-select', (e) => w.picked.push((e as CustomEvent<{ item: HTMLElement }>).detail.item.id));
  });
  const state = async () => ({ hash: new URL(page.url()).hash, open: await page.evaluate(() => document.getElementById('mn')!.matches(':popover-open')), picked: await selected() });

  test('a disabled link in a menu does nothing when clicked; an enabled one beside it navigates (C2)', async () => {
    await mount(menu);
    await hear();
    for (const id of ['aria-off', 'attr-off']) {
      await openMenu();
      await page.locator(`#${id}`).click({ force: true });
      // Before: aria-disabled followed its link, fired pm-select and closed the menu; `disabled` followed its link.
      expect([id, await state()]).toEqual([id, { hash: '', open: true, picked: [] }]);
    }
    await page.locator('#go').click();
    expect(await state()).toEqual({ hash: '#went', open: false, picked: ['go'] });
  });

  test('Enter on a disabled link in a menu does nothing; the arrow keys pass it (C2)', async () => {
    await mount(menu);
    await hear();
    for (const id of ['aria-off', 'attr-off']) {
      await openMenu();
      await page.evaluate((i) => document.getElementById(i)!.focus(), id);
      await page.keyboard.press('Enter');
      expect([id, await state()]).toEqual([id, { hash: '', open: true, picked: [] }]);
    }
    // A disabled item is not a stop for Tab or the arrows.
    expect(await page.evaluate(() => ['aria-off', 'attr-off'].map((id) => document.getElementById(id)!.tabIndex))).toEqual([-1, -1]);
    await page.evaluate(() => document.getElementById('go')!.focus());
    await page.keyboard.press('ArrowDown');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('go');
    await page.keyboard.press('Enter');
    expect(await state()).toEqual({ hash: '#went', open: false, picked: ['go'] });
  });
});

test('pm-data-table: a selection that is taken away is an empty one, and the table draws (A9)', async () => {
  await mount(`<pm-data-table id="dt" label="Customers" selectable></pm-data-table>`);
  const result = await page.evaluate(async () => {
    const table = document.getElementById('dt') as HTMLElement & { rows: unknown[]; columns: unknown[]; selected: unknown; toCsv(o?: { selectedOnly?: boolean }): string; updateComplete: Promise<unknown> };
    const size = (value: unknown) => value instanceof Set && value.size;
    table.columns = [{ key: 'name', label: 'Customer' }];
    table.rows = [{ id: 'bea', name: 'Bea' }];
    table.selected = new Set(['bea']);
    await table.updateComplete;
    const out: unknown[] = [];
    for (const none of [undefined, null]) {
      table.rows = [{ id: 'cara', name: 'Cara' }];
      table.selected = none;
      // Read at once, before the next draw, and after it.
      out.push(size(table.selected), table.toCsv({ selectedOnly: true }).includes('Cara'));
      out.push(await table.updateComplete.then(() => 'drawn', (e) => `threw: ${String(e)}`));
      out.push([...table.shadowRoot!.querySelectorAll('tbody tr[data-key] td:not(:first-child)')].map((td) => td.textContent?.trim()).join());
      table.selected = new Set(['cara']);
      await table.updateComplete;
    }
    return out;
  });
  // Before: 'threw: TypeError: Cannot read properties of undefined (reading 'has')', with the old row left on screen.
  expect(result).toEqual([0, false, 'drawn', 'Cara', 0, false, 'drawn', 'Cara']);
});

describe('a search that replaces a request still on its way (A5)', () => {
  /** A loader whose answers the test gives, per query, when it chooses. */
  const control = () => page.evaluate(() => {
    const w = window as unknown as { asked: string[]; loads: string[]; answer(q: string, names: string[]): void; aborted(q: string): boolean; loader(q: unknown, ctx: { signal: AbortSignal }): Promise<unknown> };
    const waiting = new Map<string, { resolve(v: unknown): void; signal: AbortSignal }>();
    w.asked = [];
    w.loads = [];
    w.loader = (query, ctx) => new Promise((resolve) => {
      const q = typeof query === 'string' ? query : String((query as { filter?: string }).filter ?? '');
      w.asked.push(q);
      waiting.set(q, { resolve, signal: ctx.signal });
    });
    w.answer = (q, names) => waiting.get(q)!.resolve(names.map((name) => ({ id: name.toLowerCase(), value: name.toLowerCase(), label: name, name })));
    w.aborted = (q) => waiting.get(q)!.signal.aborted;
  });
  const asked = (n: number) => page.waitForFunction((count) => (window as unknown as { asked: string[] }).asked.length === count, n);
  const answer = (q: string, names: string[]) => page.evaluate(([query, list]) => (window as unknown as { answer(q: string, n: string[]): void }).answer(query as string, list as string[]), [q, names] as const);
  /** The pm-load events so far, what is drawn, and whether the request for `old` was aborted. */
  const state = (read: string, old = '') => page.evaluate(([code, q]) => {
    const w = window as unknown as { loads: string[]; aborted(q: string): boolean };
    return { loads: w.loads, shown: new Function(`return ${code}`)() as string[], aborted: w.aborted(q!) };
  }, [read, old] as const);

  for (const order of ['during the debounce of the new search', 'after the new request has started'] as const) {
    test(`pm-data-table: the old answer, arriving ${order}, is not shown and fires no pm-load`, async () => {
      await control();
      await mount(`<pm-data-table id="dt" label="Customers" searchable debounce="300"></pm-data-table>`);
      await page.evaluate(() => {
        const w = window as unknown as { loads: string[]; loader: unknown };
        const table = document.getElementById('dt') as HTMLElement & { columns: unknown; loader: unknown; filter: string };
        table.addEventListener('pm-load', (e) => w.loads.push(`${(e as CustomEvent<{ query: { filter: string }; rows: { name: string }[] }>).detail.query.filter}: ${(e as CustomEvent<{ rows: { name: string }[] }>).detail.rows.map((r) => r.name).join()} (field: ${table.filter})`));
        table.columns = [{ key: 'name', label: 'Customer' }];
        table.loader = w.loader;
      });
      const rows = `[...document.getElementById('dt').shadowRoot.querySelectorAll('tbody tr[data-key] td')].map((td) => td.textContent.trim())`;
      await asked(1);
      await page.locator('#dt input[type="search"]').fill('bea');
      if (order.startsWith('during')) {
        // Before: 'Ada old result' was drawn under the search text "bea", with a pm-load for the old query.
        await answer('', ['Ada old result']);
        await page.waitForTimeout(80);
        expect(await state(rows)).toEqual({ loads: [], shown: [], aborted: true });
        await asked(2);
      } else {
        await asked(2);
        await answer('', ['Ada old result']);
        await page.waitForTimeout(80);
        expect(await state(rows)).toEqual({ loads: [], shown: [], aborted: true });
      }
      await answer('bea', ['Bea']);
      await page.waitForFunction(() => (window as unknown as { loads: string[] }).loads.length === 1);
      expect(await state(rows)).toEqual({ loads: ['bea: Bea (field: bea)'], shown: ['Bea'], aborted: true });
    });

    test(`pm-combobox: the old answer, arriving ${order}, is not listed and fires no pm-load`, async () => {
      await control();
      await mount(`<pm-combobox id="cb" label="Customer" debounce="300"></pm-combobox>`);
      await page.evaluate(() => {
        const w = window as unknown as { loads: string[]; loader: unknown };
        const box = document.getElementById('cb') as HTMLElement & { loader: unknown };
        box.addEventListener('pm-load', (e) => { const d = (e as CustomEvent<{ query: string; options: { label: string }[] }>).detail; w.loads.push(`${d.query}: ${d.options.map((o) => o.label).join()}`); });
        box.loader = w.loader;
      });
      const options = `[...document.getElementById('cb').shadowRoot.querySelectorAll('[role="option"]')].map((o) => o.textContent.trim())`;
      // "a" is asked once its debounce is over; "ab" then replaces it.
      await page.locator('#cb input').focus();
      await page.keyboard.type('a');
      await asked(1);
      await page.keyboard.type('b');
      if (order.startsWith('during')) {
        await answer('a', ['Ada old result']);
        await page.waitForTimeout(80);
        expect(await state(options, 'a')).toEqual({ loads: [], shown: [], aborted: true });
        await asked(2);
      } else {
        await asked(2);
        await answer('a', ['Ada old result']);
        await page.waitForTimeout(80);
        expect(await state(options, 'a')).toEqual({ loads: [], shown: [], aborted: true });
      }
      await answer('ab', ['Abel']);
      await page.waitForFunction(() => (window as unknown as { loads: string[] }).loads.length === 1);
      expect(await state(options, 'a')).toEqual({ loads: ['ab: Abel'], shown: ['Abel'], aborted: true });
    });
  }
});

describe('closing the selected tab (A6)', () => {
  /** `names`: a tab per name, `-` before a disabled one, `*` before the selected one. All can be closed. */
  const tabs = async (names: string[]) => {
    const tab = (n: string) => `<pm-tab closable${n.startsWith('-') ? ' disabled' : ''}>${n.replace(/^[-*]/, '')}</pm-tab>`;
    const panel = (n: string) => `<pm-tab-panel><p>${n.replace(/^[-*]/, '')} panel</p></pm-tab-panel>`;
    await mount(`<pm-tabs id="tabs" label="Invoices" selected="${names.findIndex((n) => n.startsWith('*'))}">${names.map(tab).join('')}${names.map(panel).join('')}</pm-tabs>`);
    await page.evaluate(() => (document.getElementById('tabs') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete);
  };
  const shown = () => page.evaluate(async () => {
    const el = document.getElementById('tabs') as HTMLElement & { selected: number; tabs: HTMLElement[]; panels: HTMLElement[]; updateComplete: Promise<unknown> };
    await el.updateComplete;
    const name = (t: Element | null | undefined) => t?.firstChild?.textContent?.trim() ?? null;
    return {
      selected: name(el.tabs[el.selected]),
      ariaSelected: el.tabs.filter((t) => t.getAttribute('aria-selected') === 'true').map(name),
      stops: el.tabs.filter((t) => t.tabIndex === 0).map(name),
      focus: document.activeElement?.localName === 'pm-tab' ? name(document.activeElement) : document.activeElement?.localName ?? null,
      // A panel that is not shown is `hidden` (until-found, so that find-in-page still reaches it).
      panels: el.panels.filter((p) => !p.hasAttribute('hidden')).map((p) => p.textContent?.trim()),
    };
  });
  const on = (name: string) => ({ selected: name, ariaSelected: [name], stops: [name], focus: name, panels: [`${name} panel`] });
  const closeWithDelete = async () => {
    await page.evaluate(() => { const el = document.getElementById('tabs') as HTMLElement & { selected: number; tabs: HTMLElement[] }; el.tabs[el.selected]!.focus(); });
    await page.keyboard.press('Delete');
  };

  test('the first: a disabled neighbour is passed over, as the arrow keys pass it', async () => {
    await tabs(['*Invoice A', '-Archived', 'Invoice B']);
    await closeWithDelete();
    // Before: Archived was selected and focused, with tabindex 0 and its panel shown.
    expect(await shown()).toEqual(on('Invoice B'));
  });

  test('one in the middle: the next enabled tab, or the one before when none follows', async () => {
    await tabs(['Invoice A', '*Invoice B', '-Archived', 'Invoice C']);
    await closeWithDelete();
    expect(await shown()).toEqual(on('Invoice C'));
    await tabs(['Invoice A', '-Archived', '*Invoice B', '-Void']);
    await closeWithDelete();
    expect(await shown()).toEqual(on('Invoice A'));
  });

  test('the last: the enabled tab before it', async () => {
    await tabs(['Invoice A', '-Archived', '*Invoice B']);
    await closeWithDelete();
    expect(await shown()).toEqual(on('Invoice A'));
    // Nothing disabled in the way: as it always was.
    await tabs(['Invoice A', 'Invoice B', '*Invoice C']);
    await closeWithDelete();
    expect(await shown()).toEqual(on('Invoice B'));
    await tabs(['*Invoice A', 'Invoice B', 'Invoice C']);
    await closeWithDelete();
    expect(await shown()).toEqual(on('Invoice B'));
  });

  test('every tab that is left is disabled: none is selected, none is a stop, no panel shows', async () => {
    await tabs(['-Archived', '*Invoice A', '-Void']);
    const changes = page.evaluate(() => new Promise<number>((resolve) => document.getElementById('tabs')!.addEventListener('pm-change', (e) => resolve((e as CustomEvent<{ index: number }>).detail.index), { once: true })));
    await closeWithDelete();
    expect(await changes).toBe(-1);
    expect(await shown()).toMatchObject({ selected: null, ariaSelected: [], stops: [], panels: [] });
    // One of them is enabled again and chosen: the tabs work as before.
    await page.evaluate(() => { const el = document.getElementById('tabs') as HTMLElement & { selected: number; tabs: HTMLElement[] }; el.tabs[1]!.removeAttribute('disabled'); el.selected = 1; });
    expect(await shown()).toMatchObject({ selected: 'Void', ariaSelected: ['Void'], stops: ['Void'], panels: ['Void panel'] });
  });

  test('a tab that is not the selected one: the selection stays on its tab', async () => {
    await tabs(['Invoice A', '-Archived', '*Invoice B']);
    await page.evaluate(() => (document.getElementById('tabs') as HTMLElement & { close(i: number): void }).close(0));
    expect(await shown()).toMatchObject({ selected: 'Invoice B', ariaSelected: ['Invoice B'], stops: ['Invoice B'], panels: ['Invoice B panel'] });
  });
});

describe('an open overlay that is moved in the page (A7)', () => {
  /** Whether the overlay is really modal: the native dialog is in the top layer, and the button behind it cannot be focused. */
  const modality = (id: string) => page.evaluate((i) => {
    const el = document.getElementById(i) as HTMLElement & { open: boolean };
    const dialog = el.shadowRoot!.querySelector('dialog')!;
    const behind = document.getElementById('behind')!;
    const before = document.activeElement;
    behind.focus();
    const reached = document.activeElement === behind;
    if (before instanceof HTMLElement && !reached) before.focus();
    return { open: el.open, native: dialog.open, modal: dialog.matches(':modal'), behindTakesFocus: reached };
  }, id);
  const move = (id: string) => page.evaluate(async (i) => {
    const el = document.getElementById(i) as HTMLElement & { updateComplete: Promise<unknown> };
    const home = document.getElementById('home')!;
    el.remove();
    await new Promise((r) => setTimeout(r, 30));
    home.append(el);
    await el.updateComplete;
  }, id);
  const MODAL = { open: true, native: true, modal: true, behindTakesFocus: false };

  for (const [tag, inner] of [['pm-dialog', '<p>Body</p><button id="inside">OK</button>'], ['pm-drawer', '<p>Body</p><button id="inside">OK</button>'], ['pm-command', '<pm-command-item value="a">Alpha</pm-command-item>']] as const) {
    test(`${tag}: removed and attached again while open, it is modal again`, async () => {
      await mount(`<button id="behind">Behind</button><div id="first"><${tag} id="ov" heading="Details" label="Details">${inner}</${tag}></div><div id="home"></div>`);
      const events: string[] = [];
      await page.exposeFunction(`heard_${tag.replaceAll('-', '_')}`, (name: string) => { events.push(name); }).catch(() => undefined);
      await page.evaluate((fn) => {
        const el = document.getElementById('ov') as HTMLElement & { show(): void };
        for (const name of ['pm-open', 'pm-close']) el.addEventListener(name, () => void (window as unknown as Record<string, (n: string) => void>)[fn]!(name));
        el.show();
      }, `heard_${tag.replaceAll('-', '_')}`);
      await page.waitForFunction(() => document.getElementById('ov')!.shadowRoot?.querySelector('dialog')?.matches(':modal'));
      expect(await modality('ov')).toEqual(MODAL);
      await move('ov');
      // Before: { open: true, native: true, modal: false, behindTakesFocus: true }, also after show().
      expect(await modality('ov')).toEqual(MODAL);
      await page.evaluate(() => (document.getElementById('ov') as HTMLElement & { show(): void }).show());
      expect(await modality('ov')).toEqual(MODAL);
      // It is one opening: no second pm-open, no pm-close.
      await page.waitForTimeout(50);
      expect(events).toEqual(['pm-open']);
      // And it closes as it always did.
      await page.evaluate(() => (document.getElementById('ov') as HTMLElement & { hide(): Promise<void> | void }).hide());
      // The native dialog closes when the way out has been drawn (the command palette waits for its transition).
      await page.waitForFunction(() => {
        const el = document.getElementById('ov') as HTMLElement & { open: boolean };
        return !el.open && !el.shadowRoot!.querySelector('dialog')!.open;
      });
      expect(await modality('ov')).toEqual({ open: false, native: false, modal: false, behindTakesFocus: true });
      for (let i = 0; i < 40 && events.length < 2; i++) await page.waitForTimeout(25);
      expect(events).toEqual(['pm-open', 'pm-close']);
    });
  }
});

describe('an id that two components both use inside their own shadow root (A8)', () => {
  /** Two profile cards, each with a button `who` and its own overlay, and a third `who` in the page. */
  const profiles = (overlay: string, button = '') => page.evaluate(([html, attrs]) => {
    const stage = document.getElementById('stage')!;
    stage.innerHTML = `<button id="who">Outside</button>`;
    for (const name of ['ada', 'bea']) {
      const host = stage.appendChild(document.createElement('div'));
      host.id = name;
      host.attachShadow({ mode: 'open' }).innerHTML = `<button id="who" ${attrs}>${name}</button>${html!.replaceAll('NAME', name)}`;
    }
  }, [overlay, button] as const);
  const open = (selector: string) => page.evaluate((sel) => ['ada', 'bea'].filter((n) => document.getElementById(n)!.shadowRoot!.querySelector(sel)!.matches(':popover-open')), selector);
  const focusWho = (where: string | null) => page.evaluate((n) => (n ? document.getElementById(n)!.shadowRoot! : document).getElementById('who')!.focus(), where);

  test('pm-popover trigger="hover": each card opens for its own button, and not for the one outside', async () => {
    await mount('');
    await profiles(`<pm-popover trigger="hover" for="who"><p>NAME's card</p></pm-popover>`);
    await focusWho('ada');
    await page.waitForTimeout(150);
    // Before: nothing opened for a button in the shadow root.
    expect(await open('pm-popover')).toEqual(['ada']);
    await page.keyboard.press('Escape');
    await focusWho(null);
    await page.waitForTimeout(150);
    // Before: both cards were wired to the button outside, and its focus opened them.
    expect(await open('pm-popover')).toEqual([]);
    await focusWho('bea');
    await page.waitForTimeout(150);
    expect(await open('pm-popover')).toEqual(['bea']);
  });

  test('pm-menu: the button that opens it is the one in its own tree', async () => {
    await mount('');
    await profiles(`<pm-menu id="more"><button role="menuitem">NAME</button></pm-menu>`, 'popovertarget="more" aria-haspopup="menu"');
    await page.evaluate(() => document.getElementById('who')!.setAttribute('popovertarget', 'more'));
    await page.evaluate(() => document.getElementById('bea')!.shadowRoot!.getElementById('who')!.click());
    await page.waitForFunction(() => document.getElementById('bea')!.shadowRoot!.querySelector('pm-menu')!.matches(':popover-open'));
    // The mark comes with the `toggle` event, a moment after the menu is open.
    await page.waitForFunction(() => [document, ...['ada', 'bea'].map((n) => document.getElementById(n)!.shadowRoot!)].some((r) => r.getElementById('who')!.hasAttribute('aria-expanded')));
    const expanded = () => page.evaluate(() => [document, document.getElementById('ada')!.shadowRoot!, document.getElementById('bea')!.shadowRoot!].map((r) => r.getElementById('who')!.getAttribute('aria-expanded')));
    // Before: the button outside was marked expanded, and bea's own button was not.
    expect(await expanded()).toEqual([null, null, 'true']);
  });

  test('pm-tooltip and pm-copy-button: the same rule', async () => {
    await mount('');
    await profiles(`<pm-tooltip for="who">NAME's tip</pm-tooltip><span id="text">NAME's text</span><pm-copy-button for="text" label="Copy"></pm-copy-button>`);
    await focusWho('ada');
    await page.waitForFunction(() => document.getElementById('ada')!.shadowRoot!.querySelector('pm-tooltip')!.matches(':popover-open'));
    expect(await open('pm-tooltip')).toEqual(['ada']);
  });
});

type ThemeApi = typeof import('../packages/elements/src/theme');
declare const pmTheme: Pick<ThemeApi, 'ThemeController' | 'createTheme' | 'noFlashScript'>;
/** Put the theme runtime on the page as `pmTheme`. */
const withTheme = async (target: Page = page) => {
  await target.addScriptTag({ content: themeBundle, type: 'module' });
  await target.waitForFunction(() => 'pmTheme' in window);
};

describe('theme runtime', () => {
  test('tuning avoids style reads and leaves unchanged theme attributes alone', async () => {
    await withTheme();
    const result = await page.evaluate(async () => {
      const root = document.documentElement;
      const controller = new pmTheme.ThemeController();
      await controller.set({ mode: 'dark', surface: 'glass', transition: 'none' });
      const observer = new MutationObserver(() => {});
      observer.observe(root, { attributes: true });
      const read = window.getComputedStyle;
      let reads = 0;
      window.getComputedStyle = (...args) => { reads++; return read(...args); };
      try {
        const update = controller.tune({ '--pm-shadow-depth': 1.5 });
        const changed = observer.takeRecords().map((m) => m.attributeName);
        const count = reads;
        await update;
        return { changed, reads: count, value: root.style.getPropertyValue('--pm-shadow-depth') };
      } finally {
        window.getComputedStyle = read;
        observer.disconnect();
        controller.dispose();
      }
    });
    expect(result).toEqual({ changed: ['style'], reads: 0, value: '1.5' });
  });

  test('createTheme in a shadow root themes that root and its host, and nothing outside (T1)', async () => {
    await mount(`<div id="red"></div><div id="blue"></div><span id="outside">Outside</span>`);
    await withTheme();
    const tokens = await page.evaluate(() => {
      const fg = (el: Element) => getComputedStyle(el).getPropertyValue('--pm-color-fg').trim();
      const accent = (el: Element) => getComputedStyle(el).getPropertyValue('--pm-accent-9').trim();
      const out: Record<string, string[]> = {};
      for (const [id, seed] of [['red', '#ef4444'], ['blue', '#3b82f6']] as const) {
        const host = document.getElementById(id)!;
        const root = host.attachShadow({ mode: 'open' });
        const child = root.appendChild(document.createElement('span'));
        pmTheme.createTheme({ seed }, root);
        out[id] = [fg(child), accent(child), accent(host), String(root.adoptedStyleSheets.length)];
      }
      const outside = document.getElementById('outside')!;
      out.outside = [fg(outside), accent(outside)];
      // A mode set on a host is that root's: the sheet inside answers to it.
      const host = document.getElementById('red')!;
      host.dataset.mode = 'dark';
      out.dark = [getComputedStyle(host).colorScheme, getComputedStyle(host.shadowRoot!.querySelector('span')!).colorScheme, getComputedStyle(document.getElementById('blue')!).colorScheme];
      return out;
    });
    // Before: the sheet was adopted but its rules were for :root, so no token reached the child or the host.
    expect(tokens.red![0]).not.toBe('');
    expect(tokens.red![1]).not.toBe('');
    expect(tokens.blue![1]).not.toBe('');
    expect(tokens.red![1]).not.toBe(tokens.blue![1]);
    expect(tokens.red![2]).toBe(tokens.red![1]);
    expect(tokens.blue![2]).toBe(tokens.blue![1]);
    expect([tokens.red![3], tokens.blue![3]]).toEqual(['1', '1']);
    // The page has prismora.css: its own tokens, untouched by either root's seed.
    expect(tokens.outside![1]).not.toBe(tokens.red![1]);
    expect(tokens.outside![1]).not.toBe(tokens.blue![1]);
    expect(tokens.dark).toEqual(['dark', 'dark', expect.not.stringMatching(/^dark$/)]);
    // Called again for the same root, it replaces its sheet.
    expect(await page.evaluate(() => { const root = document.getElementById('red')!.shadowRoot!; pmTheme.createTheme({ seed: '#22c55e' }, root); return root.adoptedStyleSheets.length; })).toBe(1);
    // Without constructable sheets the <style> goes into the root it is for, not the document's head.
    const fallback = await page.evaluate(() => {
      const proto = CSSStyleSheet.prototype;
      const replaceSync = Object.getOwnPropertyDescriptor(proto, 'replaceSync')!;
      Reflect.deleteProperty(proto, 'replaceSync');
      try {
        const host = document.body.appendChild(document.createElement('div'));
        const root = host.attachShadow({ mode: 'open' });
        const child = root.appendChild(document.createElement('span'));
        const css = pmTheme.createTheme({ seed: '#f59e0b' }, root);
        pmTheme.createTheme({ seed: '#f59e0b' }, root);
        const out = { inRoot: root.querySelectorAll('style#pm-runtime-theme').length, inHead: document.head.querySelectorAll('style#pm-runtime-theme').length, token: getComputedStyle(child).getPropertyValue('--pm-accent-9').trim(), root: css.includes(':root') };
        host.remove();
        return out;
      } finally { Object.defineProperty(proto, 'replaceSync', replaceSync); }
    });
    expect(fallback).toEqual({ inRoot: 1, inHead: 0, token: expect.stringMatching(/\S/), root: false });
    // In a document it is as it was: tokens on :root.
    expect(await page.evaluate(() => { pmTheme.createTheme({ seed: '#a855f7' }); return getComputedStyle(document.getElementById('outside')!).getPropertyValue('--pm-accent-9').trim(); })).not.toBe(tokens.outside![1]);
  });

  test('createTheme takes the document of a frame, a shadow root in it and a document without a window', async () => {
    await mount(`<iframe id="frame" srcdoc="<p id=in>In</p><div id=host></div>"></iframe><span id="outside">Outside</span>`);
    await page.waitForFunction(() => !!document.querySelector<HTMLIFrameElement>('#frame')?.contentDocument?.getElementById('host'));
    await withTheme();
    const accents = await page.evaluate(() => {
      const inner = document.querySelector<HTMLIFrameElement>('#frame')?.contentDocument;
      const host = inner?.getElementById('host');
      const text = inner?.getElementById('in');
      const outside = document.getElementById('outside');
      if (!inner || !host || !text || !outside) throw new Error('the frame is not there');
      const accent = (el: Element) => (el.ownerDocument.defaultView ?? window).getComputedStyle(el).getPropertyValue('--pm-accent-9').trim();
      const before = accent(outside);
      const [red, blue] = [pmTheme.createTheme({ seed: '#ef4444' }, inner), pmTheme.createTheme({ seed: '#3b82f6' }, host.attachShadow({ mode: 'open' }))];
      const first = { page: accent(outside) === before, frame: accent(text), host: accent(host), rules: [red.includes(':root'), blue.includes(':root')] };
      // Another script sets the list anew, as a framework does for its own sheets: the next call puts the theme back.
      inner.adoptedStyleSheets = [];
      pmTheme.createTheme({ seed: '#22c55e' }, inner);
      const parsed = document.implementation.createHTMLDocument();
      pmTheme.createTheme({ seed: '#22c55e' }, parsed);
      return { ...first, again: accent(text), sheets: inner.adoptedStyleSheets.length, parsed: parsed.head.querySelectorAll('style').length };
    });
    expect(accents).toEqual({ page: true, frame: expect.stringMatching(/^oklch/), host: expect.stringMatching(/^oklch/), rules: [true, false], again: expect.stringMatching(/^oklch/), sheets: 1, parsed: 1 });
    expect(new Set([accents.frame, accents.host, accents.again]).size).toBe(3);
  });

  test('createTheme names an option that the theme does not know, once', async () => {
    await mount('<p>Text</p>');
    await withTheme();
    const said: string[] = [];
    const listen = (message: { type(): string; text(): string }) => { if (message.type() === 'warning') said.push(message.text()); };
    page.on('console', listen);
    try {
      await page.evaluate(() => {
        // From a settings file: nothing checked its types.
        const config = JSON.parse('{ "seed": "#22c55e", "sufrace": "glass", "typography": { "scale": 2 } }');
        for (let i = 0; i < 3; i++) pmTheme.createTheme({ ...config, typography: { scale: 2 + i } });
      });
      // The answer comes after what the page said before it.
      await page.evaluate(() => true);
    } finally { page.off('console', listen); }
    expect(said).toEqual([
      'Prismora: theme option sufrace: unknown option. Did you mean surface?',
      'Prismora: theme option typography.scale: 2 is outside of 1.05 to 1.6: 1.6 is used.',
    ]);
  });

  /** A page as an author wrote it, served with the no-flash script in its head, so a reload is a real one. */
  const authored = async (html: string) => {
    const address = url.replace('workflows.html', 'authored.html');
    await ctx.route('**/tests/fixtures/authored.html', (route) => route.fulfill({ contentType: 'text/html', body: html }));
    await page.goto(address);
    await withTheme();
  };
  const noFlash = () => page.evaluate(() => pmTheme.noFlashScript);
  const root = () => page.evaluate(() => ({ mobile: document.documentElement.getAttribute('mobile'), depth: document.documentElement.style.getPropertyValue('--pm-shadow-depth'), saved: JSON.parse(localStorage.getItem('pm-theme') ?? '{}') as Record<string, unknown> }));

  test('reset puts back what the page was written with: <html mobile> and an inline token (T2)', async () => {
    await withTheme();
    const script = await noFlash();
    const html = `<!doctype html><html lang="en" mobile style="--pm-shadow-depth: 0.4"><head><meta charset="utf-8"><link rel="icon" href="data:,"><title>Authored</title><script>${script}</script></head><body><main><h1>Authored</h1></main></body></html>`;
    await authored(html);
    await page.evaluate(() => localStorage.removeItem('pm-theme'));
    await page.reload();
    await withTheme();
    // A first visit: the page's own values, and a controller that leaves them.
    await page.evaluate(() => { (window as unknown as { theme: InstanceType<ThemeApi['ThemeController']> }).theme = new pmTheme.ThemeController(); });
    expect(await root()).toMatchObject({ mobile: '', depth: '0.4' });
    // The visitor chooses web layout on phones and a deeper shadow.
    await page.evaluate(async () => { const t = (window as unknown as { theme: InstanceType<ThemeApi['ThemeController']> }).theme; await t.set({ mobile: 'web' }); await t.tune({ '--pm-shadow-depth': 1.5 }); });
    expect(await root()).toMatchObject({ mobile: 'false', depth: '1.5' });
    // The next visit: the no-flash script applies both before the controller exists.
    await page.reload();
    expect(await root()).toMatchObject({ mobile: 'false', depth: '1.5' });
    await withTheme();
    await page.evaluate(() => { (window as unknown as { theme: InstanceType<ThemeApi['ThemeController']> }).theme = new pmTheme.ThemeController(); });
    expect(await root()).toMatchObject({ mobile: 'false', depth: '1.5' });
    // A changed override, then one control put back: the page's own depth returns, not nothing.
    await page.evaluate(async () => { const t = (window as unknown as { theme: InstanceType<ThemeApi['ThemeController']> }).theme; await t.set({ mobile: 'native' }); await t.tune({ '--pm-shadow-depth': null }); });
    expect(await root()).toMatchObject({ mobile: '', depth: '0.4' });
    await page.evaluate(async () => { const t = (window as unknown as { theme: InstanceType<ThemeApi['ThemeController']> }).theme; await t.set({ mobile: 'web' }); await t.tune({ '--pm-shadow-depth': 2 }); });
    await page.reload();
    await withTheme();
    await page.evaluate(async () => { const t = new pmTheme.ThemeController(); await t.reset(); });
    // Before: reset took `mobile` off the page altogether and left the inline token empty.
    expect(await root()).toMatchObject({ mobile: '', depth: '0.4' });
    // Nothing is chosen any more, so nothing is saved.
    expect((await root()).saved).toEqual({});
  });

  test('a preference the page was written with (<html data-motion data-density>) stays when a controller starts, gives way to a choice and comes back on reset', async () => {
    await withTheme();
    const script = await noFlash();
    await authored(`<!doctype html><html lang="en" data-motion="reduced" data-density="compact"><head><meta charset="utf-8"><link rel="icon" href="data:,"><title>Authored</title><script>${script}</script></head><body><main><h1>Authored</h1></main></body></html>`);
    await page.evaluate(() => localStorage.removeItem('pm-theme'));
    await page.reload();
    await withTheme();
    const prefs = () => page.evaluate(() => ({ motion: document.documentElement.getAttribute('data-motion'), density: document.documentElement.getAttribute('data-density') }));
    // Before: the controller took both off the page as it started.
    await page.evaluate(() => { new pmTheme.ThemeController(); });
    expect(await prefs()).toEqual({ motion: 'reduced', density: 'compact' });
    await page.evaluate(async () => { await new pmTheme.ThemeController().set({ motion: 'full' }); });
    expect(await prefs()).toEqual({ motion: 'full', density: 'compact' });
    // The next visit: the saved choice is applied before paint and kept by the controller; reset puts the page's back.
    await page.reload();
    expect(await prefs()).toEqual({ motion: 'full', density: 'compact' });
    await withTheme();
    await page.evaluate(async () => { await new pmTheme.ThemeController().reset(); });
    expect(await prefs()).toEqual({ motion: 'reduced', density: 'compact' });
  });

  test('reset on a page written without them leaves neither behind (T2)', async () => {
    await withTheme();
    const script = await noFlash();
    await authored(`<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="icon" href="data:,"><title>Plain</title><script>${script}</script></head><body><main><h1>Plain</h1></main></body></html>`);
    await page.evaluate(() => localStorage.setItem('pm-theme', JSON.stringify({ mobile: 'native', tune: { '--pm-shadow-depth': '1.5' } })));
    await page.reload();
    expect(await root()).toMatchObject({ mobile: '', depth: '1.5' });
    await withTheme();
    await page.evaluate(async () => { await new pmTheme.ThemeController().reset(); });
    expect(await root()).toMatchObject({ mobile: null, depth: '' });
  });

  test('a theme with any name is drawn, saved, and there before the first paint of the next visit', async () => {
    await withTheme();
    const script = await noFlash();
    await authored(`<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="icon" href="data:,"><title>Names</title><script>${script}</script></head><body><main><h1>Names</h1><div id="host"></div></main></body></html>`);
    // The accent of a theme of that name, on the page and on a shadow root's host.
    const draw = (name: string | null) => page.evaluate(async (theme) => {
      const accent = (el: Element) => getComputedStyle(el).getPropertyValue('--pm-accent-9').trim();
      const config = { seed: '#7c5cff', ...(theme && { themes: { [theme]: { seed: '#16a34a' } } }) };
      const controller = new pmTheme.ThemeController();
      const before = document.documentElement.getAttribute('data-theme');
      if (theme) await controller.set({ theme, transition: 'none' });
      pmTheme.createTheme(config);
      const host = document.getElementById('host');
      if (!host) throw new Error('the page has no #host');
      pmTheme.createTheme(config, host.shadowRoot ?? host.attachShadow({ mode: 'open' }));
      host.setAttribute('data-theme', theme ?? '');
      controller.dispose();
      return { before, page: accent(document.documentElement), host: accent(host) };
    }, name);
    const plain = (await draw(null)).page;
    for (const name of ['Midnight', 'Smith & Sons (dark)', `a "quoted" ]} name's \\ end`, 'समुद्र 🌊']) {
      const drawn = await draw(name);
      expect(drawn.page, name).not.toBe(plain);
      expect(drawn.host, name).toBe(drawn.page);
      await page.reload();
      // Only the script in the head has run.
      expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe(name);
      await withTheme();
      expect((await draw(null)).before).toBe(name);
    }
  });

  test('two pm-theme-switch without a controller show the same mode (T3)', async () => {
    await mount(`<pm-theme-switch id="one"></pm-theme-switch><pm-theme-switch id="two"></pm-theme-switch><pm-theme-switch id="three" variant="toggle"></pm-theme-switch>`);
    const shown = () => page.evaluate(async () => {
      const out: (string | null | undefined)[] = [document.documentElement.dataset.mode ?? null];
      for (const id of ['one', 'two', 'three']) {
        const el = document.getElementById(id) as HTMLElement & { mode: string; updateComplete: Promise<unknown> };
        await el.updateComplete;
        out.push(el.mode, el.shadowRoot!.querySelector<HTMLInputElement>('input:checked')?.value);
      }
      return out;
    });
    await page.locator('#one input[value="dark"]').click({ force: true });
    // Before: the second still had System checked.
    expect(await shown()).toEqual(['dark', 'dark', 'dark', 'dark', 'dark', 'dark', undefined]);
    await page.locator('#two input[value="light"]').click({ force: true });
    expect(await shown()).toEqual(['light', 'light', 'light', 'light', 'light', 'light', undefined]);
    await page.locator('#three button').click();
    expect(await shown()).toEqual(['dark', 'dark', 'dark', 'dark', 'dark', 'dark', undefined]);
    // The page's mode changed by anything else (an app's own code) is followed too.
    await page.evaluate(() => { delete document.documentElement.dataset.mode; });
    expect(await shown()).toEqual([null, 'system', 'system', 'system', 'system', 'system', undefined]);
  });

  test('a draft made from `state` is the caller\'s: editing it changes nothing in the controller (A10)', async () => {
    await withTheme();
    const result = await page.evaluate(async () => {
      const theme = new pmTheme.ThemeController();
      await theme.tune({ '--pm-shadow-depth': 0.4 });
      const heard: unknown[] = [];
      theme.subscribe((s) => { heard.push(s); });
      const draft = theme.state;
      draft.tune!['--pm-shadow-depth'] = '0.8';
      draft.mode = 'dark';
      // What a subscriber was handed is its own copy too.
      (heard[0] as { tune: Record<string, string> }).tune['--pm-shadow-depth'] = '0.9';
      const before = [theme.state.tune?.['--pm-shadow-depth'], theme.state.mode];
      // The draft is discarded; an unrelated preference is saved.
      await theme.set({ density: 'compact' });
      return { before, after: theme.state.tune?.['--pm-shadow-depth'], inline: document.documentElement.style.getPropertyValue('--pm-shadow-depth'), saved: JSON.parse(localStorage.getItem('pm-theme')!).tune };
    });
    // Before: the controller reported 0.8 at once, and saving density applied and stored it.
    expect(result).toEqual({ before: ['0.4', 'system'], after: '0.4', inline: '0.4', saved: { '--pm-shadow-depth': '0.4' } });
  });

  test('a disposed controller no longer follows other tabs; one in use still does (A11)', async () => {
    await mount(`<div id="p1"></div><div id="p2"></div>`);
    await withTheme();
    await page.evaluate(() => {
      const w = window as unknown as { heard: string[]; previews: { root: HTMLElement; theme: InstanceType<ThemeApi['ThemeController']> }[]; main: InstanceType<ThemeApi['ThemeController']> };
      w.heard = [];
      w.main = new pmTheme.ThemeController();
      w.previews = ['p1', 'p2'].map((id) => {
        const root = document.getElementById(id)!;
        const theme = new pmTheme.ThemeController(root);
        theme.subscribe((s) => { w.heard.push(`${id}:${s.mode}`); });
        return { root, theme };
      });
      // The first preview is closed: its root leaves the page and its controller is disposed.
      w.previews[0]!.theme.dispose();
      w.previews[0]!.root.remove();
      w.heard.length = 0;
    });
    const other = await ctx.newPage();
    await other.goto(url);
    await other.evaluate(() => localStorage.setItem('pm-theme', JSON.stringify({ mode: 'dark', theme: null })));
    await page.waitForFunction(() => document.documentElement.dataset.mode === 'dark');
    const seen = await page.evaluate(() => {
      const w = window as unknown as { heard: string[]; previews: { root: HTMLElement }[] };
      return { closed: w.previews[0]!.root.dataset.mode ?? null, open: w.previews[1]!.root.dataset.mode ?? null, heard: w.heard };
    });
    await other.close();
    // Before: there was no way to stop a controller, and the removed root was written to for as long as the window lived.
    expect(seen).toEqual({ closed: null, open: 'dark', heard: ['p2:dark'] });
  });
});

/* ---------------- The review of 12 December 2026 (B3 to B14) ---------------- */

describe('a server answer that comes late (B3)', () => {
  const order = (email: string) => `<pm-form id="pf"><form action="/orders/1"><pm-input id="email" name="email" label="Email" type="email" value="${email}"></pm-input><pm-input id="plan" name="plan" label="Plan" value="GOLD"></pm-input><button id="save" type="submit">Save</button><button id="reset" type="reset">Reset</button></form></pm-form>`;
  const busy = () => page.waitForFunction(() => (document.getElementById('pf') as HTMLElement & { busy: boolean }).busy);
  const idle = () => page.waitForFunction(() => !(document.getElementById('pf') as HTMLElement & { busy: boolean }).busy);
  /** A field as the reader sees it after the answer: its value, its error, whether it is valid, and the summary. */
  const shown = (id: string) => page.evaluate(async (which) => {
    const el = document.getElementById(which) as HTMLElement & { value: string; error?: string; checkValidity(): boolean; updateComplete: Promise<unknown> };
    await el.updateComplete;
    return { value: el.value, error: el.error ?? null, valid: el.checkValidity(), summary: document.querySelectorAll('#pf .pm-form-summary').length, summaryFocused: !!document.activeElement?.classList.contains('pm-form-summary') };
  }, id);

  test('the field that was saved, unchanged: the error is on it (as before)', async () => {
    await mount(order('used@example.test'));
    await record('email', true);
    await page.locator('#save').click();
    await busy();
    await settle({ errors: { email: 'Already in use' } });
    await idle();
    expect(await shown('email')).toEqual({ value: 'used@example.test', error: 'Already in use', valid: false, summary: 1, summaryFocused: true });
  });

  test('an address typed while the save ran keeps its own value: the answer about the old one is dropped', async () => {
    await mount(order('used@example.test'));
    await record('email', true);
    await page.locator('#save').click();
    await busy();
    await page.locator('#email input').fill('different@example.test');
    await settle({ errors: { email: 'Already in use' } });
    await idle();
    // Before: "Already in use" on the new address, and the focus taken to the summary.
    expect(await shown('email')).toEqual({ value: 'different@example.test', error: null, valid: true, summary: 0, summaryFocused: false });
  });

  test('a reset while the save ran: the answer about the discarded draft is dropped', async () => {
    await mount(order('first@example.test'));
    await record('email', true);
    await page.locator('#email input').fill('used@example.test');
    await page.locator('#save').click();
    await busy();
    await page.locator('#reset').click();
    await settle({ errors: { email: 'Already in use' } });
    await idle();
    expect(await shown('email')).toEqual({ value: 'first@example.test', error: null, valid: true, summary: 0, summaryFocused: false });
  });

  test('another record in the same form: order 1\'s answer is not put on order 2, not even on a field both have alike', async () => {
    await mount(order('same@example.test'));
    await record('plan', true);
    await page.locator('#save').click();
    await busy();
    // What a framework does on a client navigation to /orders/2: the same form, the next record written into it.
    await page.evaluate(() => {
      document.querySelector('#pf form')!.setAttribute('action', '/orders/2');
      (document.getElementById('plan') as HTMLElement & { value: string }).value = 'SILVER';
    });
    await settle({ errors: { plan: 'GOLD is sold out', email: 'Already in use' } });
    await idle();
    // Before: order 2 was told "GOLD is sold out" on SILVER.
    expect(await shown('plan')).toEqual({ value: 'SILVER', error: null, valid: true, summary: 0, summaryFocused: false });
    expect(await shown('email')).toMatchObject({ value: 'same@example.test', error: null, valid: true });
  });
});

/** The form entries under `f` (a file by its name) and whether the form is valid, once every element has drawn. */
const formState = () => page.evaluate(async () => {
  for (const el of document.querySelectorAll('#stage *')) await (el as unknown as { updateComplete?: Promise<unknown> }).updateComplete;
  await new Promise((done) => requestAnimationFrame(() => done(undefined)));
  const form = document.querySelector<HTMLFormElement>('#stage form')!;
  return { entries: new FormData(form).getAll('f').map((v) => (typeof v === 'string' ? v : `file:${v.name}`)), valid: form.checkValidity() };
});
/** The cascader's second city, for a value to move to (as in F2). */
const secondCity = () => page.evaluate(async () => { const el = document.querySelector<HTMLElement & { options: unknown; updateComplete: Promise<unknown> }>('pm-cascader')!; el.options = [{ value: 'us', label: 'United States', children: [{ value: 'pdx', label: 'Portland' }, { value: 'sea', label: 'Seattle' }] }]; await el.updateComplete; });

/**
 * Firefox logs "The invalid form control with name=‘…’ is not focusable." when a submit stops at pm-file-upload or
 * pm-signature, though it moves focus to the control's drop zone or canvas. The hosts take no focus themselves, as
 * on origin/main; it is not what these tests are about, so only that line, for those names, is taken out. The line
 * can come after the page has answered, so it is waited for (a second at most, in case Firefox stops writing it).
 */
const firefoxUnfocusable = async (name: string) => {
  if (BROWSER !== 'firefox') return;
  const line = `The invalid form control with name=‘${name}’ is not focusable.`;
  if (!errors.some((e) => e.includes(line))) await page.waitForEvent('console', { predicate: (m) => m.text().includes(line), timeout: 1_000 }).catch(() => undefined);
  const kept = errors.filter((e) => !e.includes(line));
  errors.splice(0, errors.length, ...kept);
};

describe('reset, and at once what the form sends (B4)', () => {
  for (const [tag, edit] of Object.entries(EDIT)) {
    test(`${tag}: form.reset() then FormData and requestSubmit() on the same stack hold the default`, async () => {
      await mount(`<form>${FORM_CONTROLS[tag]!.replace(' name="f"', ' name="f" required')}</form>`);
      if (tag === 'pm-cascader') await secondCity();
      const before = await formState();
      await edit(page.locator(`#stage ${tag}`));
      expect(await formState()).not.toEqual(before);
      const now = await page.evaluate(() => {
        const form = document.querySelector<HTMLFormElement>('#stage form')!;
        const read = () => new FormData(form).getAll('f').map((v) => (typeof v === 'string' ? v : `file:${v.name}`));
        const sent: { submitted: string[] | null } = { submitted: null };
        form.addEventListener('submit', (e) => { e.preventDefault(); sent.submitted = read(); }, { once: true });
        form.reset();
        const out = { entries: read(), valid: form.checkValidity() };
        form.requestSubmit();
        return { ...out, ...sent };
      });
      // Before: the edited value, sent by a handler that resets and saves in one go.
      expect(now).toEqual({ ...before, submitted: before.valid ? before.entries : null });
      if (tag === 'pm-file-upload' || tag === 'pm-signature') await firefoxUnfocusable('f');
    });
  }

  test('an order: customer, coupon, notes, quantity, a disabled field and a group with two entries', async () => {
    await mount(`<form><pm-input name="customer" label="Customer" value="Ada"></pm-input><pm-checkbox name="coupon">Coupon</pm-checkbox>
      <pm-textarea name="notes" label="Notes" value="Leave at the door"></pm-textarea><pm-number-input name="qty" label="Quantity" value="1" min="1"></pm-number-input>
      <pm-input name="ref" label="Reference" value="R-1" disabled></pm-input>
      <pm-checkbox-group name="tags" label="Tags" value="a,b"><pm-choice value="a">A</pm-choice><pm-choice value="b">B</pm-choice><pm-choice value="c">C</pm-choice></pm-checkbox-group></form>`);
    const all = () => page.evaluate(() => [...new FormData(document.querySelector<HTMLFormElement>('#stage form')!)].map(([k, v]) => `${k}=${String(v)}`));
    const start = await all();
    expect(start).toEqual(['customer=Ada', 'notes=Leave at the door', 'qty=1', 'tags=a', 'tags=b']);
    await page.locator('#stage [name="customer"] input').fill('Bea');
    await page.locator('#stage [name="coupon"] input').click();
    await page.locator('#stage [name="notes"] textarea').fill('Ring twice');
    await page.locator('#stage [name="qty"] input').fill('7');
    await page.locator('#stage [name="tags"] input').nth(2).click();
    await page.locator('#stage [name="tags"] input').first().click();
    await page.evaluate(() => (document.querySelector('#stage [name="ref"]') as HTMLElement & { value: string }).value = 'R-2');
    expect(await all()).toEqual(['customer=Bea', 'coupon=on', 'notes=Ring twice', 'qty=7', 'tags=b', 'tags=c']);
    const after = await page.evaluate(() => { const form = document.querySelector<HTMLFormElement>('#stage form')!; form.reset(); return [...new FormData(form)].map(([k, v]) => `${k}=${String(v)}`); });
    // Before: customer=Bea, coupon=on, notes=Ring twice, qty=7 and tags b and c, until the next frame.
    expect(after).toEqual(start);
  });
  /**
   * The request the browser sends for the form, captured before it leaves (multipart: the file parts by their name),
   * or null when it sends none. For none, another form is sent after `run` to another frame: a submit the browser
   * had planned would have gone out before it (a second submit into the same frame would cancel the first in Firefox).
   */
  const submitted = async (run: () => Promise<unknown>, expectOne: boolean) => {
    const bodies: string[] = [];
    const { promise: arrived, resolve: arrive } = Promise.withResolvers<void>();
    await page.route('**/receipt**', async (route) => {
      if (!route.request().url().endsWith('?end')) bodies.push(route.request().postDataBuffer()?.toString('latin1') ?? '');
      arrive();
      await route.fulfill({ status: 204 });
    });
    try {
      await run();
      if (!expectOne) {
        await page.evaluate(() => {
          const frame = Object.assign(document.createElement('iframe'), { name: 'sink-end', hidden: true });
          const after = Object.assign(document.createElement('form'), { method: 'post', action: '/receipt?end', target: 'sink-end' });
          document.getElementById('stage')!.append(frame, after);
          after.requestSubmit();
        });
      }
      await arrived;
      expect(bodies.length).toBeLessThanOrEqual(1);
      return bodies[0] ?? null;
    } finally { await page.unroute('**/receipt**'); }
  };
  /** The fields of a multipart body: `name=value`, and `name=file:<filename>` for a file part. */
  const parts = (body: string) => [...body.matchAll(/name="([^"]+)"(?:; filename="([^"]*)")?\r\n(?:[^\r\n]+\r\n)*\r\n([^\r]*)\r\n/g)]
    .map(([, name, file, value]) => (file !== undefined ? `${name}=file:${file}` : `${name}=${value}`));

  test('a real multipart submit after reset: the native field, pm-input and pm-file-upload send their defaults', async () => {
    await mount(`<form id="order" method="post" action="/receipt" enctype="multipart/form-data" target="sink">
      <input name="native" value="Ada"><pm-input name="customer" label="Customer" value="Ada"></pm-input><pm-file-upload name="file" label="Attachment"></pm-file-upload>
    </form><iframe name="sink" hidden></iframe>`);
    await page.locator('#stage input[name="native"]').fill('Bea');
    await page.locator('#stage pm-input input').fill('Bea');
    await page.locator('#stage pm-file-upload input[type="file"]').setInputFiles({ name: 'draft.txt', mimeType: 'text/plain', buffer: Buffer.from('draft') });
    expect(await page.evaluate(() => [...new FormData(document.querySelector<HTMLFormElement>('#order')!)].map(([k, v]) => `${k}=${typeof v === 'string' ? v : `file:${v.name}`}`)))
      .toEqual(['native=Bea', 'customer=Bea', 'file=file:draft.txt']);
    const body = await submitted(() => page.evaluate(() => {
      const form = document.querySelector<HTMLFormElement>('#order')!;
      form.reset();
      form.requestSubmit();
    }), true);
    // Before: native=Ada, customer=Bea and the file draft.txt went to the server.
    expect(body).not.toBeNull();
    // An empty file input sends a part with no file name; no part at all is the same "no file" to a server.
    expect(parts(body ?? '').filter((p) => p !== 'file=file:')).toEqual(['native=Ada', 'customer=Ada']);
  });

  test('required and empty: after reset the form is invalid and the browser sends nothing', async () => {
    await mount(`<form id="order" method="post" action="/receipt" enctype="multipart/form-data" target="sink">
      <pm-input name="customer" label="Customer" required></pm-input><pm-file-upload name="file" label="Attachment" required></pm-file-upload>
    </form><iframe name="sink" hidden></iframe>`);
    await page.locator('#stage pm-input input').fill('Bea');
    await page.locator('#stage pm-file-upload input[type="file"]').setInputFiles({ name: 'draft.txt', mimeType: 'text/plain', buffer: Buffer.from('draft') });
    await page.waitForFunction(() => document.querySelector<HTMLFormElement>('#order')!.checkValidity());
    let valid: boolean | undefined;
    const body = await submitted(async () => {
      valid = await page.evaluate(() => {
        const form = document.querySelector<HTMLFormElement>('#order')!;
        form.reset();
        const ok = form.checkValidity();
        form.requestSubmit();
        return ok;
      });
    }, false);
    // Before: valid, and Bea with draft.txt were sent.
    expect(valid).toBe(false);
    expect(body).toBeNull();
    await firefoxUnfocusable('file');
  });
});

describe('what a script sets counts at once, as on a native field', () => {
  type Control = HTMLElement & Record<string, unknown> & { updateComplete?: Promise<unknown> };
  type Kept = Window & { kept: Record<string, unknown>[] };
  /** Keep what the control's own properties hold now, for a script to set later (in the page: a file does not leave it). */
  const keep = (tag: string) => page.evaluate((t) => {
    const el = document.querySelector<Control>(`#stage ${t}`)!;
    ((window as unknown as Kept).kept ??= []).push(Object.fromEntries(['value', 'checked', 'files', 'strokes'].filter((key) => key in el).map((key) => [key, el[key]])));
  }, tag);

  test('a native form, for comparison', async () => {
    await mount('<form><input name="f" value="open" required aria-label="Status"></form>');
    expect(await page.evaluate(() => {
      const form = document.querySelector<HTMLFormElement>('#stage form')!;
      const el = form.querySelector('input')!;
      el.value = '';
      const empty = form.checkValidity();
      el.value = 'closed';
      return [empty, form.checkValidity(), new FormData(form).get('f')];
    })).toEqual([false, true, 'closed']);
  });

  for (const [tag, edit] of Object.entries(EDIT)) {
    test(`${tag}: its value, then FormData, checkValidity() and requestSubmit() in the same step`, async () => {
      await mount(`<form>${FORM_CONTROLS[tag]!.replace(' name="f"', ' name="f" required')}</form>`);
      await page.evaluate(() => { (window as unknown as Kept).kept = []; });
      if (tag === 'pm-cascader') await secondCity();
      const states = [await formState()];
      await keep(tag);
      await edit(page.locator(`#stage ${tag}`));
      states.push(await formState());
      await keep(tag);
      expect(states[1]).not.toEqual(states[0]);
      const now = await page.evaluate(async (t) => {
        const form = document.querySelector<HTMLFormElement>('#stage form')!;
        const el = document.querySelector<Control & { render?: () => unknown }>(`#stage ${t}`)!;
        const read = () => new FormData(form).getAll('f').map((v) => (typeof v === 'string' ? v : `file:${v.name}`));
        let draws = 0;
        const { render } = el;
        if (render) el.render = () => { draws++; return render.call(el); };
        const found: unknown[] = [];
        // Back to what it held before the edit, and to what the edit had made of it.
        for (const props of (window as unknown as Kept).kept) {
          let submitted: string[] | null = null;
          const onSubmit = (e: Event) => { e.preventDefault(); submitted = read(); };
          form.addEventListener('submit', onSubmit);
          draws = 0;
          Object.assign(el, props);
          const state = { entries: read(), valid: form.checkValidity() };
          form.requestSubmit();
          form.removeEventListener('submit', onSubmit);
          // A refused form shows its message, which is another change.
          if (state.valid) { await el.updateComplete; await el.updateComplete; }
          found.push({ ...state, submitted, draws: state.valid && render ? draws : 1 });
        }
        return found;
      }, tag);
      expect(now).toEqual(states.map((state) => ({ ...state, submitted: state.valid ? state.entries : null, draws: 1 })));
      if (tag === 'pm-file-upload' || tag === 'pm-signature') await firefoxUnfocusable('f');
    });

    test(`${tag}: its name, disabled, readonly, required and error`, async () => {
      // Without a value where that is possible, so that `required` makes a difference.
      await mount(`<form>${FORM_CONTROLS[tag]!.replace(/(<pm-(?!checkbox |switch )[a-z-]+[^>]*?) value=("[^"]*"|'[^']*')/, '$1').replace(' checked', '')}</form>`);
      const steps = await page.evaluate(async (t) => {
        const form = document.querySelector<HTMLFormElement>('#stage form')!;
        const el = document.querySelector<Control>(`#stage ${t}`)!;
        const read = () => ({ sent: [...new FormData(form)].map(([key, v]) => `${key}=${typeof v === 'string' ? v : v.name}`), valid: form.checkValidity() });
        const drawn = async () => { await el.updateComplete; await el.updateComplete; await new Promise((done) => requestAnimationFrame(() => done(undefined))); };
        const found: { step: string; now: unknown; drawn: unknown }[] = [];
        for (const [key, value] of [['name', 'g'], ['name', 'f'], ['required', true], ['disabled', true], ['disabled', false], ['readonly', true], ['readonly', false], ['required', false], ['error', 'Not this one.'], ['error', undefined]] as const) {
          if (!(key in el)) continue;
          el[key] = value;
          const now = read();
          await drawn();
          found.push({ step: `${key} = ${String(value)}`, now, drawn: read() });
        }
        return found;
      }, tag);
      expect(steps.length).toBeGreaterThan(5);
      expect(steps.map(({ step, now }) => ({ step, now }))).toEqual(steps.map(({ step, drawn }) => ({ step, now: drawn })));
      expect(steps.filter(({ step }) => step.startsWith('error')).map(({ now }) => (now as { valid: boolean }).valid)).toEqual([false, true]);
    });
  }

  test('several properties in one step: the last word counts, in any order', async () => {
    const pair = (markup: string, first: Record<string, unknown>, second: Record<string, unknown>) => ({ markup, first, second });
    const cities = [{ value: 'kiel', label: 'Kiel' }, { value: 'bonn', label: 'Bonn' }];
    const cases: Record<string, ReturnType<typeof pair> & { sent: string[] }> = {
      slider: { ...pair('<pm-slider name="f" label="Volume" value="50"></pm-slider>', { value: '150' }, { max: 200 }), sent: ['150'] },
      rating: { ...pair('<pm-rating name="f" label="Stars" value="3"></pm-rating>', { value: 8 }, { max: 10 }), sent: ['8'] },
      range: { ...pair('<pm-range-slider name="f" label="Price" value="20,60"></pm-range-slider>', { value: '50,150' }, { max: 200 }), sent: ['50', '150'] },
      number: { ...pair('<pm-number-input name="f" label="Seats" value="3" max="5"></pm-number-input>', { value: '8' }, { max: 10 }), sent: ['8'] },
      phone: { ...pair('<pm-phone-input name="f" label="Phone" country="US"></pm-phone-input>', { value: '7400 123456' }, { country: 'GB' }), sent: ['+447400123456'] },
      code: { ...pair('<pm-pin-input name="f" label="Code" length="4" required></pm-pin-input>', { value: '123456' }, { length: 6 }), sent: ['123456'] },
      select: { ...pair('<pm-select name="f" label="City" placeholder="Choose" required><option value="rome">Rome</option></pm-select>', { value: 'bonn' }, { options: cities }), sent: ['bonn'] },
      combobox: { ...pair('<pm-combobox name="f" label="City" required></pm-combobox>', { value: 'bonn' }, { options: cities }), sent: ['bonn'] },
      several: { ...pair('<pm-combobox name="f" label="City" required></pm-combobox>', { value: 'bonn,kiel', options: cities }, { multiple: true }), sent: ['bonn', 'kiel'] },
      transfer: { ...pair('<pm-transfer name="f" label="City" required></pm-transfer>', { value: 'bonn' }, { options: cities }), sent: ['bonn'] },
      list: { ...pair('<pm-checkbox-group name="f" label="City"><pm-choice value="a,b">A and B</pm-choice><pm-choice value="a">A</pm-choice><pm-choice value="b">B</pm-choice></pm-checkbox-group>', { values: ['a,b'] }, { values: ['a', 'b'] }), sent: ['a', 'b'] },
    };
    const found: Record<string, unknown> = {};
    const expected: Record<string, unknown> = {};
    for (const [key, { markup, first, second, sent }] of Object.entries(cases)) for (const turned of key === 'list' ? [false] : [false, true]) {
      await mount(`<form>${markup}</form>`);
      found[`${key} ${turned}`] = await page.evaluate(async (steps) => {
        const form = document.querySelector<HTMLFormElement>('#stage form')!;
        const el = form.querySelector<Control>('[name="f"]')!;
        const read = () => [new FormData(form).getAll('f'), form.checkValidity()];
        for (const step of steps) Object.assign(el, step);
        const now = read();
        await el.updateComplete; await el.updateComplete;
        return [now, read()];
      }, turned ? [second, first] : [first, second]);
      expected[`${key} ${turned}`] = [[sent, true], [sent, true]];
    }
    expect(found).toEqual(expected);
  });

  test('the days a date picker does not allow', async () => {
    await mount('<form><pm-date-picker name="f" label="Due" value="2026-12-10"></pm-date-picker></form>');
    expect(await page.evaluate(() => {
      const form = document.querySelector<HTMLFormElement>('#stage form')!;
      const el = form.querySelector<Control>('[name="f"]')!;
      const valid = [form.checkValidity()];
      el.isDateDisabled = (iso: string) => iso === '2026-12-10';
      valid.push(form.checkValidity());
      el.value = '2026-12-11';
      return [...valid, form.checkValidity()];
    })).toEqual([true, false, true]);
  });

  test('text a person typed but did not finish is replaced by what a script sets', async () => {
    for (const [markup, value] of [['<pm-date-picker name="f" label="Due"></pm-date-picker>', '2026-12-10'], ['<pm-time-picker name="f" label="Start"></pm-time-picker>', '09:30'], ['<pm-color-picker name="f" label="Colour"></pm-color-picker>', '#ff0000']] as const) {
      await mount(`<form>${markup}</form>`);
      await page.locator('#stage input[data-control]').fill('nonsense');
      expect((await formState()).valid).toBe(false);
      expect(await page.evaluate((v) => {
        const form = document.querySelector<HTMLFormElement>('#stage form')!;
        form.querySelector<Control>('[name="f"]')!.value = v;
        return [new FormData(form).get('f'), form.checkValidity()];
      }, value)).toEqual([value, true]);
    }
  });
});

describe('an `error` is about the value it was set for', () => {
  const TEXT = 'Not this one.';
  type Control = HTMLElement & { error?: string | undefined; validity: ValidityState; updateComplete?: Promise<unknown> };
  const markupOf = (tag: string, attrs = '') => FORM_CONTROLS[tag]!.replace(' name="f"', ` name="f" ${attrs}`);
  /** What the field says under itself, what its `error` holds, and whether it stops the form. */
  const state = (tag = '[name="f"]') => page.evaluate(async (t) => {
    const el = document.querySelector<Control>(`#stage ${t}`)!;
    await el.updateComplete; await el.updateComplete;
    return { said: (el.shadowRoot ?? el).querySelector('.pm-error:not([hidden])')?.textContent?.trim() ?? '', error: el.error, stops: !el.validity.valid };
  }, tag);
  /**
   * Count the forms that are sent. With `refuse` the app answers each with that text on the field, the way a framework
   * writes a property: only when it differs from what it wrote before.
   *
   * With `quiet` the browser says nothing itself about a field it refuses (the form is refused all the same). Its own
   * message is in the way of the next step in two engines here: Firefox lays it over the button below the field, where
   * only a real mouse closes it, and WebKit for Linux writes it into the element it is about, whose content is then gone.
   */
  const listen = (refuse?: string) => page.evaluate(([text, quiet]) => {
    const w = window as unknown as { sent: number };
    w.sent = 0;
    if (quiet) document.addEventListener('invalid', (e) => e.preventDefault(), true);
    document.getElementById('stage')!.addEventListener('submit', (e) => {
      e.preventDefault();
      w.sent++;
      const el = document.querySelector<Control>('#stage [name="f"]')!;
      if (text && el.error !== text) el.error = text;
    });
  }, [refuse, BROWSER !== 'chromium'] as const);
  const save = async () => {
    await page.locator('#save').click();
    return page.evaluate(() => (window as unknown as { sent: number }).sent);
  };
  const change = async (tag: string) => { if (tag === 'pm-cascader') await secondCity(); await EDIT[tag]!(page.locator(`#stage ${tag}`)); };
  const set = (error: string | undefined) => page.evaluate((text) => { document.querySelector<Control>('#stage [name="f"]')!.error = text; }, error);

  for (const tag of Object.keys(EDIT)) {
    test(`${tag}: one in the page's HTML goes when the person changes the value, and the form is sent`, async () => {
      await listen();
      for (const [i, form] of ['form', 'pm-form'].entries()) {
        const fields = `<form>${markupOf(tag, `error="${TEXT}"`)}<button id="save">Save</button></form>`;
        await mount(form === 'form' ? fields : `<pm-form>${fields}</pm-form>`);
        expect(await state()).toEqual({ said: TEXT, error: TEXT, stops: true });
        expect(await save()).toBe(i);
        await change(tag);
        // The property is the page's: it stays.
        expect(await state()).toEqual({ said: '', error: TEXT, stops: false });
        expect(await save()).toBe(i + 1);
        // The value that came with it is back.
        await page.evaluate(() => document.querySelector<HTMLFormElement>('#stage form')!.reset());
        expect(await state()).toEqual({ said: TEXT, error: TEXT, stops: true });
      }
    });

    test(`${tag}: one that answers a sent form does not stop the next one, and is said until the app takes it back`, async () => {
      await listen(TEXT);
      await mount(`<form>${markupOf(tag)}<button id="save">Save</button></form>`);
      expect(await save()).toBe(1);
      expect(await state()).toEqual({ said: TEXT, error: TEXT, stops: true });
      expect(await save()).toBe(1);
      await change(tag);
      expect(await state()).toEqual({ said: TEXT, error: TEXT, stops: false });
      // Refused again with the same text, which a framework does not write again.
      expect(await save()).toBe(2);
      expect((await state()).said).toBe(TEXT);
      await set(undefined);
      expect(await state()).toEqual({ said: '', error: undefined, stops: false });
      // Set again, it counts again.
      await set(TEXT);
      expect(await state()).toEqual({ said: TEXT, error: TEXT, stops: true });
    });

    test(`${tag}: one from setErrors() of pm-form goes when the person changes the value`, async () => {
      await listen();
      await mount(`<pm-form id="pf"><form>${markupOf(tag)}<button id="save">Save</button></form></pm-form>`);
      const refuse = () => page.evaluate((text) => { (document.getElementById('pf') as HTMLElement & { setErrors(errors: Record<string, string>): void }).setErrors({ f: text }); }, TEXT);
      await refuse();
      expect(await state()).toEqual({ said: TEXT, error: TEXT, stops: true });
      await change(tag);
      expect(await state()).toEqual({ said: '', error: undefined, stops: false });
      await refuse();
      expect(await state()).toEqual({ said: TEXT, error: TEXT, stops: true });
    });
  }

  test('the same text set again shows it again', async () => {
    for (const write of ['property', 'attribute'] as const) for (const tag of ['pm-input', 'pm-segmented', 'pm-editor']) {
      await mount(`<form>${markupOf(tag, `error="${TEXT}"`)}</form>`);
      await change(tag);
      expect((await state()).said).toBe('');
      await page.evaluate(([how, text]) => {
        const el = document.querySelector<Control>('#stage [name="f"]')!;
        if (how === 'property') el.error = text; else el.setAttribute('error', text!);
      }, [write, TEXT]);
      expect([write, tag, await state()]).toEqual([write, tag, { said: TEXT, error: TEXT, stops: true }]);
    }
  });

  describe('one that the app works out while the person types stops the form until it is taken back', () => {
    const DIFFER = 'The passwords differ.';
    const first = () => page.locator('#stage [name="first"] input');
    const again = () => page.locator('#stage [name="f"] input');
    /** Two passwords, compared at each key by the app. It writes the text like a framework: only when it differs. */
    const passwords = async (helper = false) => {
      await listen();
      const form = `<form><pm-input name="first" type="password" label="Password" ${helper ? 'required' : ''}></pm-input><pm-input name="f" type="password" label="Password again"></pm-input><pm-input name="email" label="Email"></pm-input><button id="save">Save</button></form>`;
      await mount(helper ? `<pm-form>${form}</pm-form>` : form);
      await page.evaluate((text) => {
        const field = (name: string) => document.querySelector<Control & { value: string }>(`#stage [name="${name}"]`)!;
        document.querySelector('#stage form')!.addEventListener('pm-input', () => {
          const error = field('f').value !== field('first').value ? text : undefined;
          if (field('f').error !== error) field('f').error = error;
        });
      }, DIFFER);
    };
    /** Another password in the first field, then a wrong one and the right one in the second. */
    const retype = async (text: string, sentBefore: number) => {
      await first().fill(text);
      expect(await state()).toEqual({ said: DIFFER, error: DIFFER, stops: true });
      await again().fill('');
      await again().pressSequentially(text.slice(0, -1));
      expect(await state()).toEqual({ said: DIFFER, error: DIFFER, stops: true });
      expect(await save()).toBe(sentBefore);
      await again().fill(text);
      expect(await state()).toEqual({ said: '', error: undefined, stops: false });
      expect(await save()).toBe(sentBefore + 1);
    };

    test('in the field itself', async () => {
      await passwords();
      await again().pressSequentially('abc');
      expect(await state()).toEqual({ said: DIFFER, error: DIFFER, stops: true });
      expect(await save()).toBe(0);
      await again().fill('');
      expect(await state()).toEqual({ said: '', error: undefined, stops: false });
      expect(await save()).toBe(1);
    });

    test('about a field that the person has not come to yet', async () => {
      await passwords();
      await retype('secret-1', 0);
    });

    // The helper turns the browser's check off, so its form has a `submit` event also when it is not sent.
    test('after a Save that came too early, in pm-form', async () => {
      await passwords(true);
      await page.locator('#stage [name="email"] input').fill('me@example.com');
      expect(await save()).toBe(0);
      await retype('secret-1', 0);
    });

    test('after a form that was refused for another field', async () => {
      await passwords();
      await retype('secret-1', 0);
      await page.evaluate(() => { document.querySelector<Control>('#stage [name="email"]')!.error = 'Taken.'; });
      await page.locator('#stage [name="email"] input').fill('free@example.com');
      await retype('secret-2', 1);
    });

    test('after a form that was saved and emptied', async () => {
      await passwords();
      await retype('secret-1', 0);
      await page.evaluate(() => document.querySelector<HTMLFormElement>('#stage form')!.reset());
      await retype('secret-2', 1);
    });

    test('after a form that was saved, and that the person goes on in', async () => {
      await passwords();
      await retype('secret-1', 0);
      await retype('secret-2', 1);
    });
  });

  test('an answer ends with the change, also when the person went on in another field before it came', async () => {
    await listen();
    await mount(`<form>${markupOf('pm-input')}<pm-input name="note" label="Note"></pm-input><button id="save">Save</button></form>`);
    await page.locator('#stage [name="f"] input').fill('taken');
    expect(await save()).toBe(1);
    await page.locator('#stage [name="note"] input').fill('Meanwhile');
    await set(TEXT);
    expect((await state()).stops).toBe(true);
    await page.locator('#stage [name="f"] input').fill('free');
    expect(await state()).toEqual({ said: TEXT, error: TEXT, stops: false });
    expect(await save()).toBe(2);
  });

  test('leaving the field is no change: an answer that came after Enter still stands', async () => {
    await listen();
    for (const [i, tag] of ['pm-input', 'pm-number-input', 'pm-phone-input', 'pm-date-picker', 'pm-color-picker'].entries()) {
      await mount(`<form>${markupOf(tag)}<button id="save">Save</button></form>`);
      const input = page.locator('#stage input[data-control]');
      const typed = { 'pm-number-input': ['8', '9'], 'pm-phone-input': ['4155550199', '4155550188'], 'pm-date-picker': ['2026-12-20', '2026-12-21'], 'pm-color-picker': ['#00ff00', '#0000ff'] }[tag] ?? ['taken', 'free'];
      await input.fill(typed[0]!);
      await input.press('Enter');
      if (tag === 'pm-date-picker' || tag === 'pm-color-picker') await page.locator('#save').click();
      expect([tag, await page.evaluate(() => (window as unknown as { sent: number }).sent)]).toEqual([tag, i + 1]);
      // The person goes on to the next field before the answer is there.
      await input.press('Tab');
      await set(TEXT);
      expect([tag, await state()]).toEqual([tag, { said: TEXT, error: TEXT, stops: true }]);
      await input.focus();
      await input.press('Tab');
      expect([tag, (await state()).stops]).toEqual([tag, true]);
      await input.fill(typed[1]!);
      await input.press('Tab');
      expect([tag, (await state()).stops]).toEqual([tag, false]);
    }
  });

  test('a reset ends one about a value that is gone', async () => {
    for (const tag of ['pm-input', 'pm-checkbox', 'pm-segmented', 'pm-editor']) {
      await mount(`<form>${markupOf(tag)}</form>`);
      await change(tag);
      await page.evaluate(() => { const form = document.querySelector<HTMLFormElement>('#stage form')!; form.addEventListener('submit', (e) => e.preventDefault()); form.requestSubmit(); });
      await set(TEXT);
      expect([tag, (await state()).stops]).toEqual([tag, true]);
      await page.evaluate(() => document.querySelector<HTMLFormElement>('#stage form')!.reset());
      expect([tag, (await state()).stops]).toEqual([tag, false]);
    }
  });

  test('after the change the field says what is wrong with the new value', async () => {
    await listen();
    await mount(`<pm-form id="pf"><form><pm-checkbox-group name="f" label="Topics" value="a" required error="${TEXT}"><pm-choice value="a">Alpha</pm-choice></pm-checkbox-group><button id="save">Save</button></form></pm-form>`);
    await page.locator('#stage input').click();
    expect(await state()).toEqual({ said: 'Please choose at least one option.', error: TEXT, stops: true });
    expect(await save()).toBe(0);
    expect(await page.locator('.pm-form-summary li').allTextContents()).toEqual(['Topics: Please choose at least one option.']);
    await page.locator('#stage input').click();
    expect(await state()).toEqual({ said: '', error: TEXT, stops: false });
    expect(await save()).toBe(1);
  });
});

test('a composer in a fieldset that is turned off takes and sends nothing, and is as it was after that', async () => {
  await mount('<form><fieldset id="set" disabled><pm-composer label="Message" value="Hello"></pm-composer></fieldset></form>');
  const state = () => page.evaluate(() => {
    const el = document.querySelector('pm-composer')!;
    const [text, send] = ['input', 'send'].map((part) => el.shadowRoot!.querySelector<HTMLTextAreaElement | HTMLButtonElement>(`[part="${part}"]`)!);
    return { text: text!.disabled, send: send!.disabled, own: el.hasAttribute('disabled') };
  });
  expect(await state()).toEqual({ text: true, send: true, own: false });
  await page.evaluate(() => { document.querySelector<HTMLFieldSetElement>('#set')!.disabled = false; });
  await updated(page);
  expect(await state()).toEqual({ text: false, send: false, own: false });
});

describe('Back to a page with a form that was being filled in', () => {
  /** A page of its own, with the forms in its HTML as a server sends them. Browsers tell forms apart by their action. */
  const serveForms = async (forms: string[]) => {
    await page.unroute('**/half-filled');
    await page.route('**/half-filled', (route) => route.fulfill({ contentType: 'text/html', headers: { 'cache-control': 'no-store' }, body: `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>Half filled</title><link rel="icon" href="data:,">
      <link rel="stylesheet" href="/packages/elements/css/dist/prismora.css"><script type="module" src="/packages/elements/dist/prismora.standalone.js"></script>
      <script>addEventListener('pageshow', (e) => { window.persisted = e.persisted; });</script></head><body><main><h1>Forms</h1>${forms.map((fields, i) => `<form action="/save/${i}">${fields}</form>`).join('')}</main></body></html>` }));
  };
  const open = async (forms: string[]) => {
    await serveForms(forms);
    await page.goto(new URL('/half-filled', url).href);
    await ready();
  };
  const ready = async () => { await page.waitForFunction(() => !!customElements.get('pm-form') && document.readyState === 'complete'); await updated(page); };
  /** To another page and back. The page is loaded again: one that the browser had kept whole would hold everything. */
  const leaveAndReturn = async () => {
    await page.goto(url);
    await page.goBack();
    await ready();
    expect(await page.evaluate(() => (window as unknown as { persisted: boolean }).persisted)).toBe(false);
  };
  /** What the forms send, by field name. */
  const sent = () => page.evaluate(() => {
    const all: Record<string, string[]> = {};
    for (const form of document.forms) for (const [key, v] of new FormData(form)) (all[key] ??= []).push(typeof v === 'string' ? v : `file:${v.name}`);
    return all;
  });
  /** The fields' own properties, for an app that reads them: a list is not to come back as the text it was kept as. */
  const properties = () => page.evaluate(() => [...document.querySelectorAll('form > *')].map((el) => { const f = el as HTMLElement & { value?: unknown; values?: unknown; checked?: boolean }; return [el.localName, f.value, f.values, f.checked]; }));

  test('every control holds what the person left in it', async () => {
    // Not files and a drawing. And not a one-time code, which the browser is not given at all.
    const forgotten = ['pm-file-upload', 'pm-pin-input', 'pm-signature'];
    const cities = [{ value: 'us', label: 'United States', children: [{ value: 'pdx', label: 'Portland' }, { value: 'sea', label: 'Seattle' }] }];
    await open(Object.entries(FORM_CONTROLS).map(([tag, markup]) => markup.replace('name="f"', `name="${tag}"`).replace(/ options='\[\{"value":"us".*?'/, ` options='${JSON.stringify(cities)}'`)));
    const start = [await sent(), await properties()] as const;
    for (const [tag, edit] of Object.entries(EDIT)) await edit(page.locator(tag));
    await updated(page);
    const left = [await sent(), await properties()] as const;
    for (const tag of Object.keys(EDIT)) expect([tag, left[0][tag]]).not.toEqual([tag, start[0][tag]]);
    await leaveAndReturn();
    const expected = { ...left[0] };
    for (const tag of forgotten) { delete expected[tag]; if (start[0][tag]) expected[tag] = start[0][tag]; }
    expect(await sent()).toEqual(expected);
    expect(await properties()).toEqual(left[1].map((held, i) => (forgotten.includes(String(held[0])) ? start[1][i]! : held)));
    // What the page gave a field is still its default.
    await page.evaluate(() => { for (const form of document.forms) form.reset(); });
    expect(await sent()).toEqual(start[0]);
  });

  test('a message that was being written comes back, with the people it names, and a sent one does not', async () => {
    const people = JSON.stringify([{ id: 'u1', label: 'Ada Lovelace' }, { id: 'u2', label: 'Grace Hopper' }]);
    await open([`<pm-composer label="Message" mentions='${people}'></pm-composer>`]);
    const box = page.locator('pm-composer textarea');
    await box.pressSequentially('@Ada');
    await page.keyboard.press('Enter');
    await box.pressSequentially('see you at ten');
    const written = await box.inputValue();
    expect(written).toContain('Ada Lovelace');
    await leaveAndReturn();
    expect(await box.inputValue()).toBe(written);
    // The form sends nothing of it, as before.
    expect(await sent()).toEqual({});
    const message = await page.evaluate(() => new Promise((done) => {
      document.addEventListener('pm-send', (e) => { done((e as CustomEvent).detail); }, { once: true });
      document.querySelector('pm-composer')?.shadowRoot?.querySelector<HTMLElement>('[part="send"]')?.click();
    }));
    expect(message).toEqual({ value: written, mentions: ['u1'] });
    await updated(page);
    await leaveAndReturn();
    expect(await box.inputValue()).toBe('');
  });

  test('several chosen values come back as the list they were, a comma in one of them included', async () => {
    const options = '<option value="a, b">A and B</option><option value="c">C</option>';
    const list = JSON.stringify([{ value: 'a, b', label: 'A and B' }, { value: 'c', label: 'C' }]);
    await open([`<pm-checkbox-group name="one" label="One"><pm-choice value="a, b">A and B</pm-choice><pm-choice value="c">C</pm-choice></pm-checkbox-group>`,
      `<pm-toggle-group name="two" label="Two" multiple><pm-toggle value="a, b">A and B</pm-toggle><pm-toggle value="c">C</pm-toggle></pm-toggle-group>`,
      `<pm-combobox name="three" label="Three" multiple>${options}</pm-combobox>`, `<pm-tree-select name="four" label="Four" multiple options='${list}'></pm-tree-select>`]);
    for (const target of ['pm-checkbox-group input', 'pm-toggle']) for (const el of await page.locator(target).all()) await el.click();
    for (const field of ['pm-combobox input', 'pm-tree-select button']) {
      await page.locator(field).first().click();
      for (const option of await page.locator(`${field.split(' ')[0]} .pm-option`).all()) await option.click();
      await page.keyboard.press('Escape');
    }
    await updated(page);
    const read = async () => [await sent(), (await properties()).map(([, value, values]) => [value, values])];
    const left = await read();
    expect(left).toEqual([Object.fromEntries(['one', 'two', 'three', 'four'].map((name) => [name, ['a, b', 'c']])), Array.from({ length: 4 }, () => ['a, b,c', ['a, b', 'c']])]);
    await leaveAndReturn();
    // Before: `value` was the JSON text the list is kept as.
    expect(await read()).toEqual(left);
  });

  test('a choice that was taken back stays taken back', async () => {
    await open(['<input type="checkbox" name="native" aria-label="Native" checked>', '<pm-checkbox name="agree" checked>Agree</pm-checkbox>', '<pm-switch name="mail" checked>Mail</pm-switch>',
      '<pm-checkbox-group name="topics" label="Topics" value="a"><pm-choice value="a">Alpha</pm-choice></pm-checkbox-group>',
      '<pm-toggle-group name="style" label="Style" value="bold"><pm-toggle value="bold">Bold</pm-toggle></pm-toggle-group>',
      '<pm-toggle-group name="styles" label="Styles" value="bold" multiple><pm-toggle value="bold">Bold</pm-toggle></pm-toggle-group>',
      '<pm-rating name="stars" label="Stars" value="1" clearable></pm-rating>',
      '<pm-combobox name="city" label="City" value="pdx" clearable><option value="pdx">Portland</option></pm-combobox>']);
    expect(Object.keys(await sent())).toEqual(['native', 'agree', 'mail', 'topics', 'style', 'styles', 'stars', 'city']);
    for (const box of await page.locator('input[type="checkbox"]').all()) await box.click();
    for (const toggle of await page.locator('pm-toggle').all()) await toggle.click();
    await page.locator('pm-rating button').first().click();
    await page.locator('pm-combobox input').focus();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Tab');
    await updated(page);
    expect(await sent()).toEqual({});
    await leaveAndReturn();
    expect(await sent()).toEqual({});
  });

  test('a field nobody changed shows what the page says now, not what it said then', async () => {
    const forms = (name: string) => [`<input name="native" value="${name}" aria-label="Native">`, `<pm-input name="name" label="Name" value="${name}"></pm-input>`, `<pm-textarea name="notes" label="Notes" value="${name}"></pm-textarea>`,
      `<pm-segmented name="who" label="Who" value="${name}"><pm-segment value="Ada">Ada</pm-segment><pm-segment value="Bea">Bea</pm-segment></pm-segmented>`, `<pm-input name="typed" label="Typed" value="${name}"></pm-input>`];
    await open(forms('Ada'));
    await page.locator('pm-input[name="typed"] input').fill('Carl');
    // Another tab, or another person, saves a new name meanwhile.
    await serveForms(forms('Bea'));
    const now = { native: ['Bea'], name: ['Bea'], notes: ['Bea'], who: ['Bea'], typed: ['Carl'] };
    await leaveAndReturn();
    expect(await sent()).toEqual(now);
    // The one that was typed is still there the next time.
    await leaveAndReturn();
    expect(await sent()).toEqual(now);
  });

  test('an error in the page is not about the value that a person has put in its place', async () => {
    const field = (tag: string, attrs: string) => FORM_CONTROLS[tag]!.replace(' name="f"', ` name="${tag}" ${attrs}`);
    const tags = ['pm-input', 'pm-segmented', 'pm-block-editor'];
    await open(tags.map((tag) => field(tag, 'error="Not this one."')));
    const valid = () => page.evaluate(() => [...document.forms].map((form) => form.checkValidity()));
    expect(await valid()).toEqual([false, false, false]);
    for (const tag of tags) await EDIT[tag]!(page.locator(tag));
    await updated(page);
    const left = await sent();
    await leaveAndReturn();
    expect(await sent()).toEqual(left);
    expect(await valid()).toEqual([true, true, true]);
    expect(await page.locator('.pm-error:visible').count()).toBe(0);
  });

  test('no field gets the value of another one', async () => {
    // Firefox finds a field by its place in its form at the moment its element was defined, one tag after the other, so
    // two fields can have the same place: here the button has that of the phone number, and the notes that of the city.
    await open(['<pm-button name="intent" value="save" type="submit">Save</pm-button><pm-phone-input name="phone" label="Phone" country="US"></pm-phone-input><pm-textarea name="notes" label="Notes"></pm-textarea><pm-input name="city" label="City" value="Bonn"></pm-input><pm-checkbox name="agree">Agree</pm-checkbox><pm-signature name="sign" label="Signature"></pm-signature>']);
    const start = await sent();
    await page.locator('pm-phone-input input[data-control]').fill('4155550123');
    await page.locator('textarea').fill('Ring twice');
    await page.locator('pm-input input').fill('Kiel');
    await updated(page);
    const left = await sent();
    expect(left).toEqual({ phone: ['+14155550123'], notes: ['Ring twice'], city: ['Kiel'] });
    await leaveAndReturn();
    const back = await sent();
    if (BROWSER !== 'firefox') expect(back).toEqual(left);
    // What it was, or the default where the browser kept nothing for it: never what another field held.
    const wrong = Object.entries(back).filter(([name, held]) => !Bun.deepEquals(held, left[name]) && !Bun.deepEquals(held, start[name]));
    expect(wrong).toEqual([]);
  });

  // Chrome and WebKit give fields with one name their texts back by their order in the page, native ones too.
  test.skipIf(BROWSER !== 'firefox').each([
    { what: 'adds one in front of the empty ones', change: 'form.prepend(row)', typed: [] },
    { what: 'moves the first to the end', change: 'form.append(form.firstElementChild)' },
    { what: 'takes the first out', change: 'form.firstElementChild.remove()' },
    { what: 'puts a new one in the place of the first', change: 'form.firstElementChild.replaceWith(row)' },
  ])('fields with one name do not get the text of each other after a script $what', async ({ change, typed }) => {
    const ids = ['ada', 'bea', 'cem'];
    await open([ids.map((id) => `<pm-input id="${id}" name="guest" label="Guest"></pm-input>`).join('')]);
    for (const id of typed ?? ids) await page.locator(`#${id} input`).fill(`Text of ${id}`);
    await updated(page);
    await page.evaluate((code) => {
      const row = Object.assign(document.createElement('pm-input'), { id: 'new', name: 'guest', label: 'Guest' });
      new Function('form', 'row', code)(document.forms[0], row);
    }, change);
    await updated(page);
    for (const field of await page.locator('#new input').all()) await field.fill('Text of new');
    await updated(page);
    await leaveAndReturn();
    const back = await page.evaluate(() => [...document.querySelectorAll('pm-input')].map((el) => [el.id, el.value] as const));
    expect(back.map(([id]) => id)).toEqual(ids);
    expect(back.filter(([id, value]) => value && value !== `Text of ${id}`)).toEqual([]);
  });

  test('the text of a field that was taken out of the page does not come back', async () => {
    await open(['<pm-input name="iban" label="IBAN"></pm-input><pm-textarea name="notes" label="Notes"></pm-textarea><pm-button type="submit">Send</pm-button>']);
    await page.locator('pm-input input').fill('DE00 1234');
    await updated(page);
    await page.evaluate(() => { document.querySelector('pm-input')?.remove(); });
    await updated(page);
    await leaveAndReturn();
    expect(await sent()).toEqual({ iban: [''], notes: [''] });
  });

  test('a change of one field is written to that field only', async () => {
    await open(['<pm-input name="last" label="Last"></pm-input>']);
    const writes = await page.evaluate(async () => {
      const form = document.forms[0]!;
      const boxes = Array.from({ length: 40 }, (_, i) => Object.assign(document.createElement('pm-checkbox'), { name: `box-${i}`, textContent: 'Box' }));
      for (const box of boxes) form.prepend(box);
      await Promise.all(boxes.map((box) => box.updateComplete));
      const { setFormValue } = ElementInternals.prototype;
      let writes = 0;
      ElementInternals.prototype.setFormValue = function (...args) { writes++; setFormValue.apply(this, args); };
      for (const box of boxes) box.checked = true;
      await Promise.all(boxes.map((box) => box.updateComplete));
      ElementInternals.prototype.setFormValue = setFormValue;
      return writes;
    });
    expect(writes).toBeGreaterThanOrEqual(40);
    expect(writes).toBeLessThanOrEqual(80);
  });

  test('a password, a one-time code and a field with autocomplete="off" come back empty, as native ones do', async () => {
    const kinds: Record<string, string> = { plain: '', password: 'type="password"', login: 'type="password" autocomplete="current-password" password-toggle', off: 'autocomplete="off"', shown: 'type="password"' };
    await open([...Object.entries(kinds).flatMap(([name, attrs]) => [`<input name="native-${name}" aria-label="${name}" ${attrs}>`, `<pm-input name="${name}" label="${name}" ${attrs}></pm-input>`]),
      '<pm-input name="token" label="Token" autocomplete="one-time-code"></pm-input>', '<pm-pin-input name="pin" label="Code" length="4"></pm-pin-input>',
      '<pm-textarea name="notes" label="Notes" autocomplete="off"></pm-textarea>', '<pm-number-input name="seats" label="Seats" autocomplete="off"></pm-number-input>', '<pm-rating name="stars" label="Stars" autocomplete="off"></pm-rating>']);
    for (const field of await page.locator('input[name]:not(pm-number-input input), textarea').all()) await field.fill('Secret 1');
    await page.locator('pm-number-input input').fill('7');
    await page.locator('pm-rating button').nth(2).click();
    await page.locator('pm-pin-input input').first().focus();
    await page.keyboard.type('1234');
    // An app that shows the password as text with a button of its own.
    await page.evaluate(() => { for (const el of document.querySelectorAll<HTMLInputElement>('[name$="shown"]')) el.type = 'text'; });
    await updated(page);
    const left = await sent();
    expect(Object.values(left).flat()).not.toContain('');
    await leaveAndReturn();
    const back = await sent();
    // What no longer holds what was left, native and Prismora's.
    expect(Object.keys(left).filter((name) => back[name]?.[0] !== left[name]?.[0])).toEqual(['native-password', 'password', 'native-login', 'login', 'native-off', 'off', 'native-shown', 'shown', 'token', 'pin', 'notes', 'seats', 'stars']);
    expect(Object.values(back).flat().filter(Boolean)).toEqual(['Secret 1', 'Secret 1']);
  });

  test('a restore that comes all the same is not taken by a secret field, an autofill is', async () => {
    await open(['<pm-input name="mail" label="Mail"></pm-input>', '<pm-input name="password" label="Password" type="password"></pm-input>', '<pm-pin-input name="pin" label="Code"></pm-pin-input>']);
    const given = (state: string, reason: string) => page.evaluate((args) => ['mail', 'password', 'pin'].map((name) => {
      const el = document.querySelector<HTMLElement & { value: string; formStateRestoreCallback(...args: string[]): void }>(`[name="${name}"]`)!;
      el.formStateRestoreCallback(...args);
      const { value } = el;
      el.value = '';
      return value;
    }), [state, reason]);
    expect(await given('123456', 'restore')).toEqual(['123456', '', '']);
    expect(await given('123456', 'autocomplete')).toEqual(['123456', '123456', '123456']);
    // A text that a field signed is for that field only.
    expect(await given('pm:pm-input mail\n123456', 'restore')).toEqual(['123456', '', '']);
    expect(await given('pm:pm-input city\n123456', 'restore')).toEqual(['', '', '']);
  });
});

describe('a dialog opened again while it closes', () => {
  // The team template's CI flake (WebKit): Save closed the member dialog, and the next row's click opened it during
  // the exit transition, which then closed it: the Remove button in it was never visible.
  for (const [when, between] of [['at once', 'none'], ['a frame later', 'frame']] as const) {
    test(`pm-dialog: show() ${when} after hide() leaves it open and modal`, async () => {
      await mount(`<pm-dialog id="member" heading="Member"><p>Ada</p><pm-button slot="footer" id="remove">Remove</pm-button></pm-dialog>`);
      const state = await page.evaluate(async (wait) => {
        type Dialog = HTMLElement & { show(): void; hide(): Promise<void>; open: boolean; updateComplete: Promise<unknown> };
        const el = document.getElementById('member') as Dialog;
        const frame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        let opened = 0;
        el.addEventListener('pm-open', () => opened++);
        el.show();
        await el.updateComplete;
        await frame();
        const closing = el.hide();
        if (wait === 'frame') await frame();
        el.show();
        await closing;
        // The close event (a task after close()) and the exit transition have had their time.
        await Promise.all(el.shadowRoot!.querySelector('dialog')!.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined)));
        await frame();
        await el.updateComplete;
        const d = el.shadowRoot!.querySelector('dialog')!;
        return { open: el.open, shown: d.open && d.matches(':modal') && !d.hasAttribute('data-closing'), opened: opened > 0 };
      }, between);
      expect(state).toEqual({ open: true, shown: true, opened: true });
      await page.locator('#remove').click();
    });
  }
});

describe('a control moved in the form (B5)', () => {
  /** Move the control to the other container of the form. */
  const move = (to: string) => page.evaluate(async (where) => {
    const el = document.querySelector<HTMLElement & { updateComplete?: Promise<unknown> }>('#stage [name="f"]')!;
    document.getElementById(where)!.append(el);
    await el.updateComplete;
  }, to);

  for (const [tag, edit] of Object.entries(EDIT)) {
    test(`${tag}: an edit survives the move there and back, and reset brings the default`, async () => {
      await mount(`<form><div id="one">${FORM_CONTROLS[tag]}</div><div id="two"></div></form>`);
      if (tag === 'pm-cascader') await secondCity();
      const before = await formState();
      await edit(page.locator(`#stage ${tag}`));
      const edited = await formState();
      expect(edited).not.toEqual(before);
      await move('two');
      expect(await formState()).toEqual(edited);
      await move('one');
      expect(await formState()).toEqual(edited);
      await page.evaluate(() => document.querySelector<HTMLFormElement>('#stage form')!.reset());
      expect(await formState()).toEqual(before);
    });
  }

  test('pm-input and pm-checkbox: emptied, typed, edited while out of the page, then reset after moving back', async () => {
    await mount(`<form><div id="one"><pm-input id="email" name="email" type="email" label="Email" value="seed@example.test"></pm-input><pm-checkbox id="news" name="news">News</pm-checkbox></div><div id="two"></div></form>`);
    const read = () => page.evaluate(async () => {
      const email = document.getElementById('email') as HTMLElement & { value: string; updateComplete: Promise<unknown> };
      const news = document.getElementById('news') as HTMLElement & { checked: boolean; updateComplete: Promise<unknown> };
      await email.updateComplete; await news.updateComplete;
      const data = new FormData(document.querySelector<HTMLFormElement>('#stage form')!);
      return { email: email.value, sent: data.get('email'), news: news.checked, newsSent: data.get('news') };
    });
    const moveBoth = (to: string) => page.evaluate((where) => { for (const id of ['email', 'news']) document.getElementById(where)!.append(document.getElementById(id)!); }, to);
    await page.locator('#email input').fill('');
    await page.locator('#news input').click();
    await moveBoth('two');
    // Before: the emptied address came back as seed@example.test.
    expect(await read()).toEqual({ email: '', sent: '', news: true, newsSent: 'on' });
    await page.locator('#email input').fill('typed@example.test');
    await moveBoth('one');
    expect(await read()).toMatchObject({ email: 'typed@example.test', sent: 'typed@example.test' });
    // Out of the page for a moment (a panel being rebuilt), and changed there.
    await page.evaluate(() => { const el = document.getElementById('email') as HTMLElement & { value: string }; el.remove(); el.value = 'detached@example.test'; document.getElementById('two')!.append(el); });
    expect(await read()).toMatchObject({ email: 'detached@example.test', sent: 'detached@example.test' });
    await moveBoth('one');
    await page.evaluate(() => document.querySelector<HTMLFormElement>('#stage form')!.reset());
    // Before: the box stayed checked after reset (its default had become "checked" when it moved) and sent `on`.
    expect(await read()).toEqual({ email: 'seed@example.test', sent: 'seed@example.test', news: false, newsSent: null });
  });
});

describe('`values` that join to the same text (B7)', () => {
  type Multi = HTMLElement & { values: string[]; updateComplete: Promise<unknown> };
  const controls: [string, string][] = [
    ['pm-checkbox-group', `<pm-checkbox-group name="ids" label="IDs"><pm-choice value="a,b">a,b</pm-choice><pm-choice value="a">a</pm-choice><pm-choice value="b">b</pm-choice></pm-checkbox-group>`],
    ['pm-toggle-group', `<pm-toggle-group name="ids" label="IDs" multiple><pm-toggle value="a,b">a,b</pm-toggle><pm-toggle value="a">a</pm-toggle><pm-toggle value="b">b</pm-toggle></pm-toggle-group>`],
    ['pm-combobox', `<pm-combobox name="ids" label="IDs" multiple><option value="a,b">a,b</option><option value="a">a</option><option value="b">b</option></pm-combobox>`],
    ['pm-tree-select', `<pm-tree-select name="ids" label="IDs" multiple options='[{"value":"a,b","label":"a,b"},{"value":"a","label":"a"},{"value":"b","label":"b"}]'></pm-tree-select>`],
  ];
  for (const [tag, markup] of controls) {
    test(`${tag}: ['a,b'] then ['a', 'b'] and back: the form sends the list the getter reports`, async () => {
      await mount(`<form>${markup}</form>`);
      const set = (list: string[]) => page.evaluate(async (l) => {
        const el = document.querySelector<Multi>('#stage [name="ids"]')!;
        el.values = l;
        await el.updateComplete;
        return { values: el.values, sent: new FormData(document.querySelector<HTMLFormElement>('#stage form')!).getAll('ids') };
      }, list);
      expect(await set(['a,b'])).toEqual({ values: ['a,b'], sent: ['a,b'] });
      // Before: the getter said a and b, and the form still sent "a,b".
      expect(await set(['a', 'b'])).toEqual({ values: ['a', 'b'], sent: ['a', 'b'] });
      expect(await set(['a,b'])).toEqual({ values: ['a,b'], sent: ['a,b'] });
    });
  }

  test('pm-checkbox-group: the boxes checked are the list set', async () => {
    await mount(`<form>${controls[0]![1]}</form>`);
    const checked = (list: string[]) => page.evaluate(async (l) => {
      const el = document.querySelector<Multi>('#stage pm-checkbox-group')!;
      el.values = l;
      await el.updateComplete;
      return [...el.shadowRoot!.querySelectorAll<HTMLInputElement>('input')].map((i) => i.checked);
    }, list);
    expect(await checked(['a,b'])).toEqual([true, false, false]);
    expect(await checked(['a', 'b'])).toEqual([false, true, true]);
    expect(await checked(['a,b'])).toEqual([true, false, false]);
  });
});

describe('pm-number-input steps as a native number field does (B8)', () => {
  /** min, max, step and value as attributes (omitted when undefined), then n steps. */
  const CASES: { min?: string; max?: string; step?: string; value: string }[] = [
    { min: '0.5', step: '1', value: '0.5' },
    { min: '0', step: '1e-7', value: '0.0000001' },
    { min: '0', step: '0.1', value: '0.2' },
    { step: '0.1', value: '0.7' },
    { min: '-1.5', step: '0.5', value: '-1.5' },
    { min: '-10', max: '10', step: '3', value: '-10' },
    { min: '-10', max: '10', step: '3', value: '8' },
    { min: '0', max: '1', step: '0.3', value: '0.9' },
    { step: '0.25', value: '0.1' },
    { min: '0.1', step: '0.2', value: '0.4' },
    { min: '5', max: '50', value: '' },
    { min: '1', max: '10', value: '12' },
    { step: '0.000001', value: '1.000001' },
    { min: '0.05', step: '0.05', max: '0.95', value: '0.9' },
  ];
  test('increments, decrements, ten steps at a time and the bounds, as `stepUp()` and `stepDown()`', async () => {
    await mount('<form><pm-number-input id="n" label="Amount"></pm-number-input></form>');
    const results = await page.evaluate(async (cases) => {
      const out: { case: string; n: number; native: string; ours: string }[] = [];
      const el = document.getElementById('n') as HTMLElement & { value: string; stepBy(n: number): void; updateComplete: Promise<unknown> };
      for (const c of cases) {
        for (const n of [1, -1, 10, -10, 2]) {
          // An empty field stepped down below min: Chrome and Firefox go to min, Safari leaves it empty (as HTML's
          // text says); stepValue follows the first two, and the unit tests hold it.
          if (c.value === '' && c.min !== undefined && n < 0) continue;
          const native = document.createElement('input');
          native.type = 'number';
          for (const k of ['min', 'max', 'step'] as const) {
            if (c[k] === undefined) { native.removeAttribute(k); el.removeAttribute(k); } else { native.setAttribute(k, c[k]!); el.setAttribute(k, c[k]!); }
          }
          native.value = c.value;
          if (n > 0) native.stepUp(n); else native.stepDown(-n);
          el.value = c.value;
          await el.updateComplete;
          el.stepBy(n);
          await el.updateComplete;
          out.push({ case: JSON.stringify(c), n, native: native.value === '' ? '' : String(Number(native.value)), ours: el.value === '' ? '' : String(Number(el.value)) });
        }
      }
      return out;
    }, CASES);
    // Before: 0.5 + 1 gave 2 (refused by the field's own step check) and 1e-7 + 1e-7 gave 0.
    expect(results.filter((r) => r.native !== r.ours)).toEqual([]);
  });

  test('the value it steps to is one the field accepts', async () => {
    await mount('<form><pm-number-input id="n" name="n" label="Amount" min="0.5" step="1" value="0.5"></pm-number-input></form>');
    const after = await page.evaluate(async () => {
      const el = document.getElementById('n') as HTMLElement & { value: string; stepBy(n: number): void; checkValidity(): boolean; updateComplete: Promise<unknown> };
      el.stepBy(1);
      await el.updateComplete;
      return { value: el.value, valid: el.checkValidity(), sent: new FormData(document.querySelector<HTMLFormElement>('#stage form')!).get('n') };
    });
    expect(after).toEqual({ value: '1.5', valid: true, sent: '1.5' });
  });
});

describe('pm-date-picker: a value from anywhere is checked as a typed one is (B9)', () => {
  const check = (attrs: string) => page.evaluate(async (a) => {
    const stage = document.getElementById('stage')!;
    const tpl = document.createElement('template');
    tpl.innerHTML = `<form><pm-date-picker name="d" label="Date" ${a}></pm-date-picker></form>`;
    stage.replaceChildren(tpl.content);
    const el = stage.querySelector<HTMLElement & { checkValidity(): boolean; validationMessage: string; updateComplete: Promise<unknown> }>('pm-date-picker')!;
    await el.updateComplete;
    return { valid: el.checkValidity(), message: el.validationMessage, shown: el.shadowRoot!.querySelector('input')!.value };
  }, attrs);

  test('an impossible date is refused, required or not, and shown as it came', async () => {
    // Before: an empty field that passed `required` and sent 2026-02-31.
    expect(await check('required value="2026-02-31"')).toMatchObject({ valid: false, shown: '2026-02-31' });
    expect(await check('value="2026-02-31"')).toMatchObject({ valid: false });
    expect(await check('value="31/02/2026"')).toMatchObject({ valid: false });
    expect(await check('required value="2026-02-28"')).toMatchObject({ valid: true });
    expect(await check('required value=""')).toMatchObject({ valid: false });
    expect(await check('value=""')).toMatchObject({ valid: true });
    // Leap days.
    expect(await check('value="2028-02-29"')).toMatchObject({ valid: true });
    expect(await check('value="2026-02-29"')).toMatchObject({ valid: false });
  });

  test('a range: both ends, in order, inside min and max; an open end is not a range', async () => {
    expect(await check('range value="2026-01-02/2026-01-10"')).toMatchObject({ valid: true });
    // Before: both of these passed.
    expect(await check('range value="2026-01-10/2026-01-02"')).toMatchObject({ valid: false });
    expect(await check('range value="2026-01-10/"')).toMatchObject({ valid: false });
    expect(await check('range value="/2026-01-10"')).toMatchObject({ valid: false });
    expect(await check('range value="2026-01-02/2026-02-30"')).toMatchObject({ valid: false });
    expect(await check('range required value=""')).toMatchObject({ valid: false });
    expect(await check('range min="2026-01-05" value="2026-01-02/2026-01-10"')).toMatchObject({ valid: false });
    expect(await check('range max="2026-01-08" value="2026-01-02/2026-01-10"')).toMatchObject({ valid: false });
    expect(await check('range min="2026-01-02" max="2026-01-10" value="2026-01-02/2026-01-10"')).toMatchObject({ valid: true });
    expect(await check('min="2026-01-05" value="2026-01-02"')).toMatchObject({ valid: false });
    expect(await check('max="2026-01-05" value="2026-01-06"')).toMatchObject({ valid: false });
  });

  test('a value set from script after the first draw is checked too', async () => {
    await mount('<form><pm-date-picker id="dp" name="d" label="Date" required value="2026-03-01"></pm-date-picker></form>');
    const after = await page.evaluate(async () => {
      const el = document.getElementById('dp') as HTMLElement & { value: string; checkValidity(): boolean; updateComplete: Promise<unknown> };
      el.value = '2026-13-01';
      await el.updateComplete;
      return el.checkValidity();
    });
    expect(after).toBe(false);
  });
});

describe('a date, a phone number or a code is saved as the person meant it', () => {
  const field = () => page.locator('#stage form [data-control]');
  /** Write into the field that has the focus, over what is selected there: key by key, or pasted. */
  const enter = async (text: string, how: 'typed' | 'pasted') => {
    if (how === 'typed') return page.keyboard.type(text);
    await copyText(page, text);
    await field().focus();
    await page.keyboard.press('ControlOrMeta+v');
  };
  /** What the form would send, and whether the browser would let it. */
  const saved = () => page.evaluate(async () => {
    const form = document.querySelector<HTMLFormElement>('#stage form')!;
    await (form.firstElementChild as Element & { updateComplete: Promise<unknown> }).updateComplete;
    return { sent: String(new FormData(form).get('f')), valid: form.checkValidity() };
  });

  const phone = (attrs: string) => mount(`<form><pm-phone-input name="f" label="Phone" ${attrs}></pm-phone-input></form>`);
  const shown = () => page.locator('#stage pm-phone-input').getAttribute('country');

  test('pm-phone-input: another number typed or pasted over the saved one', async () => {
    for (const [stored, text, sent] of [
      ['+447911123456', '07700900123', '+447700900123'], ['+4917012345678', '0171 9876543', '+491719876543'], ['+33612345678', '06 98 76 54 32', '+33698765432'],
      ['+14155550123', '1 (212) 555-0188', '+12125550188'], ['+36201234567', '06 30 987 6543', '+36309876543'], ['+79123456789', '8 903 111-22-33', '+79031112233'],
      // The first digit is the same, and the calling code comes first.
      ['+494012345678', '49 170 1234567', '+491701234567'], ['+393456789012', '06 698 12345', '+390669812345'], ['+447911123456', '+33 6 98 76 54 32', '+33698765432'],
    ] as const) for (const how of ['typed', 'pasted'] as const) {
      await phone(`value="${stored}"`);
      expect((await saved()).sent).toBe(stored);
      if (how === 'pasted') await copyText(page, text);
      await field().focus();
      await page.keyboard.press('ControlOrMeta+a');
      if (how === 'typed') await page.keyboard.type(text); else await page.keyboard.press('ControlOrMeta+v');
      expect({ stored, text, how, ...await saved() }).toEqual({ stored, text, how, sent, valid: true });
    }
  });

  test('pm-phone-input: a number in the ways people write it, key by key and pasted', async () => {
    for (const [country, text, sent, now] of [
      ['US', '+44 (0)20 7946 0958', '+442079460958', 'GB'], ['GB', '+49 (0)170 1234567', '+491701234567', 'DE'], ['US', '+49 0170 1234567', '+491701234567', 'DE'], ['GB', '+44 07700 900123', '+447700900123', 'GB'],
      ['GB', '0033 6 12 34 56 78', '+33612345678', 'FR'], ['DE', '0049 170 1234567', '+491701234567', 'DE'], ['US', '011 44 7911 123456', '+447911123456', 'GB'], ['US', '+1 684 733 1234', '+16847331234', 'AS'],
      ['GB', '44 7911 123456', '+447911123456', 'GB'], ['US', '1 415 555 0123', '+14155550123', 'US'], ['RU', '7 912 345-67-89', '+79123456789', 'RU'], ['BY', '8 029 123-45-67', '+375291234567', 'BY'],
      ['IT', '06 698 12345', '+390669812345', 'IT'], ['CI', '07 08 12 34 56', '+2250708123456', 'CI'], ['JM', '876 555 0123', '+18765550123', 'JM'], ['CA', '+1 416 555 0123', '+14165550123', 'CA'],
      ['EG', '٠١٠ ٠١٢٣ ٤٥٦٧', '+201001234567', 'EG'], ['US', '0791a1 123456', '+107911123456', 'US'],
    ] as const) for (const how of ['typed', 'pasted'] as const) {
      if (how === 'pasted' && /[a-z]/.test(text)) continue;
      await phone(`country="${country}"`);
      await field().focus();
      await enter(text, how);
      expect({ country, text, how, ...await saved(), now: await shown() }).toEqual({ country, text, how, sent, valid: !text.includes('a'), now });
    }
    for (const [text, sent] of [['415-555-0123 ext. 45', '+14155550123'], ['tel:+1-415-555-0123', '+14155550123']] as const) {
      await phone('country="US"');
      await field().focus();
      await enter(text, 'pasted');
      expect({ text, ...await saved() }).toEqual({ text, sent, valid: true });
    }
    // A space stays where it is typed, also at the end.
    await phone('country="GB"');
    await field().focus();
    await page.keyboard.type('07911 123456');
    expect(await field().inputValue()).toBe('07911 123456');
  });

  test('pm-phone-input: the number an app sets stays as it is, and one that cannot be one is not valid', async () => {
    for (const [value, valid] of [
      ['+2250708123456', true], ['+242061234567', true], ['+3906123456', true], ['+14155550123', true], ['+494921123456', true],
      ['+440123456789', false], ['+1415555012', false], ['+107911123456', false], ['+7912345678', false], ['+999123456789', false],
    ] as const) {
      await phone(`value="${value}"`);
      expect({ value, ...await saved() }).toEqual({ value, sent: value, valid });
    }
    await phone('country="GB" value="+44 (0)20 7946 0958"');
    expect(await saved()).toEqual({ sent: '+442079460958', valid: true });
    // A field that offers only some countries takes the one it offers for a shared code.
    await phone('countries="MX,CA"');
    await field().focus();
    await enter('+1 416 555 0123', 'pasted');
    expect({ ...await saved(), now: await shown() }).toEqual({ sent: '+14165550123', valid: true, now: 'CA' });
  });

  test('pm-phone-input: what the browser fills in is a number with its country (Chrome)', async () => {
    if (BROWSER !== 'chromium') return;
    const session = await page.context().newCDPSession(page);
    try {
      await session.send('Autofill.enable');
      await session.send('DOM.enable');
      for (const [country, now] of [['US', 'GB'], ['GB', 'GB']] as const) {
        await mount(`<form><pm-phone-input name="f" label="Phone" country="${country}"></pm-phone-input>
          <label>Name <input name="name" autocomplete="name"></label><label>E-mail <input name="email" type="email" autocomplete="email"></label>
          <label>Street <input name="street" autocomplete="street-address"></label><label>Town <input name="town" autocomplete="address-level2"></label><label>Post code <input name="zip" autocomplete="postal-code"></label></form>`);
        await page.locator('#stage input[name="email"]').click();
        const { result } = await session.send('Runtime.evaluate', { expression: `document.querySelector('#stage input[name="email"]')` });
        const { node } = await session.send('DOM.describeNode', { objectId: result.objectId ?? '' });
        await session.send('Autofill.trigger', { fieldId: node.backendNodeId, address: { fields: [
          { name: 'NAME_FULL', value: 'Ada Example' }, { name: 'EMAIL_ADDRESS', value: 'ada@example.com' }, { name: 'PHONE_HOME_WHOLE_NUMBER', value: '+447700900123' },
          { name: 'ADDRESS_HOME_STREET_ADDRESS', value: '1 Example Street' }, { name: 'ADDRESS_HOME_CITY', value: 'London' }, { name: 'ADDRESS_HOME_ZIP', value: 'N1 1AA' }, { name: 'ADDRESS_HOME_COUNTRY', value: 'GB' },
        ] } });
        await eventually(async () => expect({ country, ...await saved(), now: await shown() }).toEqual({ country, sent: '+447700900123', valid: true, now }));
      }
    } finally { await session.detach(); }
  });

  /** Which box of the code field has the focus, by the name a screen reader says, or the button that has it. */
  const at = () => page.evaluate(() => {
    const on = document.activeElement;
    return on?.shadowRoot?.activeElement?.getAttribute('aria-label') ?? on?.textContent ?? '';
  });
  const code = (attrs = '') => mount(`<form><pm-pin-input name="f" label="Code" length="6" ${attrs}></pm-pin-input><button type="button">after</button></form>`);

  test('pm-pin-input: one stop for the Tab key, and the way out in both directions, however much is typed', async () => {
    // The box that Tab reaches: the first empty one, and the first of a whole code (typing goes over it).
    for (const [typed, box] of [['', 1], ['4', 2], ['482', 4], ['48291', 6], ['482913', 1]] as const) {
      await mount('<button type="button">before</button><pm-pin-input label="Code" length="6"></pm-pin-input><button type="button">after</button>');
      await page.locator('#stage input').first().focus();
      await page.keyboard.type(typed);
      await page.getByRole('button', { name: 'before' }).focus();
      const walk: string[] = [];
      for (const key of ['Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) {
        await page.keyboard.press(key);
        walk.push(await at());
      }
      expect({ typed, walk }).toEqual({ typed, walk: [`Character ${box} of 6`, 'after', `Character ${box} of 6`, 'before'] });
      expect(await page.locator('#stage input[tabindex="0"]').count()).toBe(1);
    }
    // From a box reached with the arrow keys as well.
    for (const [key, next] of [['Tab', 'after'], ['Shift+Tab', 'before']] as const) {
      await page.locator('#stage input').first().focus();
      await page.keyboard.press('ArrowRight');
      expect(await at()).toBe('Character 2 of 6');
      await page.keyboard.press(key);
      expect(await at()).toBe(next);
    }
  });

  test('pm-pin-input: a code pasted, typed again after the app has cleared it, or in other digits', async () => {
    await code();
    await field().focus();
    await page.keyboard.type('123');
    // A part goes on where the focus is, a whole code starts at the first box.
    await copyText(page, '45');
    await page.locator('#stage input').nth(3).focus();
    await page.keyboard.press('ControlOrMeta+v');
    expect((await saved()).sent).toBe('12345');
    await copyText(page, 'Your code is 482-913.');
    await page.locator('#stage input').nth(5).focus();
    await page.keyboard.press('ControlOrMeta+v');
    expect((await saved()).sent).toBe('482913');
    // A wrong code that the app clears: the focus is in the last box, the next code starts at the first.
    await page.locator('#stage pm-pin-input').evaluate((el: HTMLElement & { value: string }) => { el.value = ''; });
    await eventually(async () => expect(await at()).toBe('Character 1 of 6'));
    await page.keyboard.type('705316');
    expect((await saved()).sent).toBe('705316');
    expect(await page.locator('#stage input').evaluateAll((boxes) => boxes.map((box) => (box as HTMLInputElement).value).join(''))).toBe('705316');
    // The phone fills in the code of a message: all of it into the first box, which asks for it.
    await code();
    expect(await field().getAttribute('autocomplete')).toBe('one-time-code');
    await field().fill('318204');
    expect(await saved()).toEqual({ sent: '318204', valid: true });
    expect(await at()).toBe('Character 6 of 6');
    // A key that leaves the code as it is, or that is no digit, leaves nothing else in its box.
    const boxes = () => page.locator('#stage input').evaluateAll((all) => all.map((box) => (box as HTMLInputElement).value));
    for (const [key, at] of [['1', 1], ['x', 0]] as const) {
      await field().evaluate((box: HTMLInputElement, at) => { box.focus(); box.setSelectionRange(at, at); }, at);
      await page.keyboard.type(key);
      await updated(page.locator('#stage pm-pin-input'));
      expect({ key, boxes: await boxes() }).toEqual({ key, boxes: [...'318204'] });
    }
    // Fewer boxes than the one that has the focus: the field still has its stop.
    await page.locator('#stage pm-pin-input').evaluate((el: HTMLElement & { length: number }) => { el.length = 4; });
    await updated(page.locator('#stage pm-pin-input'));
    expect(await page.locator('#stage input[tabindex="0"]').count()).toBe(1);
    for (const digits of ['٤٨٢٩١٣', '４８２９１３']) {
      await code();
      await copyText(page, digits);
      await field().focus();
      await page.keyboard.press('ControlOrMeta+v');
      expect({ digits, ...await saved() }).toEqual({ digits, sent: '482913', valid: true });
    }
  });

  test('pm-pin-input: a required code is wrong when the field is left, not between its boxes', async () => {
    await code('required');
    const problem = () => page.locator('#stage .pm-error').textContent();
    await field().focus();
    for (const digit of '4829') {
      await page.keyboard.type(digit);
      await updated(page.locator('#stage pm-pin-input'));
      expect((await problem())?.trim()).toBe('');
    }
    await page.keyboard.press('Tab');
    expect(await at()).toBe('after');
    await eventually(async () => expect((await problem())?.trim()).toBe('Enter all 6 characters.'));
    // Back in the field, at the box where the code goes on: the message belongs to that one, and to the first.
    await page.locator('#stage pm-pin-input').evaluate((el: HTMLElement) => el.focus());
    expect(await at()).toBe('Character 5 of 6');
    expect(await page.locator('#stage input').evaluateAll((boxes) => boxes.map((box) => box.getAttribute('aria-describedby')))).toEqual(['ctl-err', null, null, null, 'ctl-err', null]);
    await page.keyboard.type('13');
    expect(await saved()).toEqual({ sent: '482913', valid: true });
    await eventually(async () => expect((await problem())?.trim()).toBe(''));
  });

  test('pm-date-picker: the month in words, in the order the person writes it', async () => {
    for (const [locale, text, sent] of [
      ['en-US', '3 Dec 2026', '2026-12-03'], ['en-US', 'December 3, 2026', '2026-12-03'], ['en-US', '12 Jan 2027', '2027-01-12'],
      ['en-GB', 'Dec 3, 2026', '2026-12-03'], ['en-GB', '3 Sep 2026', '2026-09-03'], ['fr', '3 décembre 2026', '2026-12-03'],
      ['es', 'mar, 8 dic 2026', '2026-12-08'], ['de', '3. Dezember 2026', '2026-12-03'], ['ru', '3 мая 2026', '2026-05-03'],
      ['en-US', '12/03/2026', '2026-12-03'], ['en-GB', '03/12/2026', '2026-12-03'],
    ] as const) for (const how of ['typed', 'pasted'] as const) {
      await mount(`<form><pm-date-picker name="f" label="Due" locale="${locale}"></pm-date-picker></form>`);
      await field().focus();
      await enter(text, how);
      await page.keyboard.press('Tab');
      expect({ locale, text, how, ...await saved() }).toEqual({ locale, text, how, sent, valid: true });
    }
  });
});

describe('pm-calendar: an arrow at the end of what can be chosen keeps the focus', () => {
  /** The name and state of the button that has the focus, through the shadow roots, and whether the pop-up is open. */
  const focused = (p: Page = page) => p.evaluate(() => {
    let on = document.activeElement;
    while (on?.shadowRoot?.activeElement) on = on.shadowRoot.activeElement;
    const picker = document.querySelector('#stage pm-date-picker');
    return { name: on?.getAttribute('aria-label') ?? on?.localName ?? '', ends: on?.getAttribute('aria-disabled') === 'true', ...(picker ? { open: picker.hasAttribute('open') } : {}) };
  });
  const title = () => page.locator('.pm-calendar-title').textContent().then((text) => text?.trim());

  test('months and years, with min, max and both: the last press stays on the arrow, and one more does nothing', async () => {
    for (const [attrs, name, last] of [
      ['max="2027-01-15"', 'Next month', 'January 2027'], ['min="2026-11-20"', 'Previous month', 'November 2026'],
      ['min="2026-11-20" max="2027-01-15"', 'Next month', 'January 2027'], ['min="2026-11-20" max="2027-01-15"', 'Previous month', 'November 2026'],
    ] as const) for (const key of ['Enter', 'Space', 'click'] as const) {
      await mount(`<pm-calendar locale="en-US" value="2026-12-22" ${attrs}></pm-calendar>`);
      const arrow = page.getByRole('button', { name });
      const press = () => (key === 'click' ? arrow.click({ force: true }) : page.keyboard.press(key));
      await arrow.focus();
      expect(await focused()).toEqual({ name, ends: false });
      for (let time = 0; time < 2; time++) {
        await press();
        await updated(page);
        expect({ attrs, key, time, title: await title(), ...await focused() }).toEqual({ attrs, key, time, title: last, name, ends: true });
      }
    }
    for (const [attrs, name, last] of [['max="2027-01-15"', 'Next year', '2027'], ['min="2025-11-20" max="2027-01-15"', 'Previous year', '2025']] as const) {
      await mount(`<pm-calendar locale="en-US" view="months" value="2026-12-22" ${attrs}></pm-calendar>`);
      await page.getByRole('button', { name }).focus();
      for (let time = 0; time < 2; time++) {
        await page.keyboard.press('Enter');
        await updated(page);
        expect({ attrs, time, title: await title(), ...await focused() }).toEqual({ attrs, time, title: last, name, ends: true });
      }
    }
    await mount('<pm-calendar locale="en-US" view="years" value="2026-12-22" max="2035-06-01"></pm-calendar>');
    await page.getByRole('button', { name: 'Next years' }).focus();
    await page.keyboard.press('Enter');
    await updated(page);
    expect(await focused()).toEqual({ name: 'Next years', ends: true });
  });

  test('a date picker stays open at its last month and its first', async () => {
    for (const [attrs, presses] of [
      ['min="2026-12-22" max="2027-01-15"', ['Next month']], ['max="2026-12-22"', ['Previous month', 'Next month']], ['min="2026-12-22"', ['Next month', 'Previous month']],
    ] as const) {
      await mount(`<pm-date-picker label="Due" locale="en-US" value="2026-12-22" ${attrs}></pm-date-picker>`);
      await page.locator('#stage [part="trigger"]').click();
      for (const name of presses) {
        await page.getByRole('button', { name }).click();
        await updated(page);
      }
      expect({ attrs, ...await focused() }).toEqual({ attrs, name: presses.at(-1) ?? '', ends: true, open: true });
    }
  });

  test('a stay over the last month that can be chosen, by mouse and by touch, in a pop-up and in a sheet', async () => {
    const contexts = [await browser.newContext({ viewport: { width: 1000, height: 800 } }), await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })];
    try {
      for (const [i, context] of contexts.entries()) for (const mobile of [false, true]) {
        const press = (target: Locator) => (i ? tap(target) : target.click());
        const p = await context.newPage();
        await p.goto(url);
        await p.waitForFunction(() => !!customElements.get('pm-date-picker'));
        await p.evaluate((sheet) => {
          const picker = Object.assign(document.createElement('pm-date-picker'), { label: 'Stay', locale: 'en-US', range: true, mobile: sheet, min: '2026-12-22', max: '2027-01-15', value: '2026-12-23/2026-12-24' });
          document.getElementById('stage')!.replaceChildren(picker);
          picker.addEventListener('pm-close', () => { document.title += ' closed'; });
          document.title = '';
        }, mobile);
        await press(p.locator('#stage [part="trigger"]'));
        await arrived(p.locator('#stage pm-calendar'));
        await press(p.getByRole('gridcell', { name: 'Monday, December 28, 2026' }));
        await press(p.getByRole('button', { name: 'Next month' }));
        await updated(p);
        expect({ i, mobile, title: await p.title() }).toEqual({ i, mobile, title: '' });
        await press(p.getByRole('gridcell', { name: 'Tuesday, January 12, 2027' }));
        await updated(p);
        expect({ i, mobile, value: await p.locator('#stage pm-date-picker').evaluate((el: HTMLElement & { value: string }) => el.value), title: (await p.title()).trim() })
          .toEqual({ i, mobile, value: '2026-12-28/2027-01-12', title: 'closed' });
        await p.close();
      }
    } finally { for (const context of contexts) await context.close(); }
  });

  test('Clear gives the focus back to the field, so the next date can be typed', async () => {
    await mount('<pm-date-picker label="Due" locale="en-US" value="2026-12-22"></pm-date-picker>');
    await page.evaluate(() => {
      document.title = '';
      for (const type of ['pm-change', 'pm-close']) document.querySelector('#stage pm-date-picker')!.addEventListener(type, () => { document.title += ` ${type}`; });
    });
    await page.locator('#stage [part="trigger"]').click();
    await page.getByRole('button', { name: 'Clear' }).click();
    await updated(page);
    expect(await focused()).toEqual({ name: 'input', ends: false, open: false });
    expect((await page.title()).trim()).toBe('pm-change pm-close');
    await page.keyboard.type('12/24/2026');
    await page.keyboard.press('Tab');
    expect(await page.locator('#stage pm-date-picker').evaluate((el: HTMLElement & { value: string }) => el.value)).toBe('2026-12-24');
  });
});

describe('pm-scheduler: wall-clock hours on the days the clocks change (B10)', () => {
  /** The scheduler in day view in a time zone of its own (not the machine's): where a 10:00 event is drawn, and what a click on the 10:00 row says. */
  const day = async (timezoneId: string, date: string, events: { title: string; start: string; end: string }[] = [], startHour = 0) => {
    const zoned = await browser.newContext({ viewport: { width: 1000, height: 800 }, timezoneId });
    const p = await zoned.newPage();
    try {
      await p.goto(url);
      await p.waitForFunction(() => !!customElements.get('pm-scheduler'));
      return await p.evaluate(async ({ date, events, startHour }) => {
        const el = document.createElement('pm-scheduler') as HTMLElement & { events: unknown; updateComplete: Promise<unknown> };
        el.setAttribute('view', 'day');
        el.setAttribute('date', date);
        el.setAttribute('start-hour', String(startHour));
        el.setAttribute('end-hour', '24');
        el.events = events;
        document.getElementById('stage')!.append(el);
        await el.updateComplete;
        const root = el.shadowRoot!;
        // An event's place on the grid, in hours from the first one shown, as the element writes it.
        const placed = [...root.querySelectorAll<HTMLElement>('.pm-scheduler-day .pm-scheduler-event')].map((b) => {
          const at = (prop: string) => Number(b.style.getPropertyValue(prop).match(/\*\s*([\d.]+)\)/)?.[1]);
          return { title: b.querySelector('b')!.textContent, from: at('inset-block-start') + startHour, hours: at('block-size') };
        });
        const clicks: { start: string; end: string }[] = [];
        el.addEventListener('pm-slot-click', (e) => clicks.push((e as CustomEvent<{ start: string; end: string }>).detail));
        const col = root.querySelector<HTMLElement>('.pm-scheduler-day')!;
        const box = col.getBoundingClientRect();
        const hourPx = col.offsetHeight / (24 - startHour);
        for (const hour of [10, 2, 1, 23]) {
          if (hour < startHour) continue;
          const y = box.top + (hour - startHour + 0.25) * hourPx;
          col.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: box.left + 10, clientY: y }));
        }
        return { placed, clicks };
      }, { date, events, startHour });
    } finally { await zoned.close(); }
  };
  const ten = (date: string) => [{ title: 'Ten', start: `${date}T10:00`, end: `${date}T11:00` }];

  for (const date of ['2026-03-07', '2026-03-08', '2026-11-01', '2026-11-02']) {
    test(`America/New_York, ${date}: a 10:00 event is on the 10:00 row, and a click there says 10:00`, async () => {
      const seen = await day('America/New_York', date, ten(date));
      // Before: on 8 March the event was drawn at 9 and the click said 11; on 1 November the other way round.
      expect(seen.placed).toEqual([{ title: 'Ten', from: 10, hours: 1 }]);
      expect(seen.clicks[0]).toEqual({ start: `${date}T10:00`, end: `${date}T11:00` });
    });
  }

  test('America/New_York: the hour that does not exist and the hour that comes twice', async () => {
    // 8 March: 02:00 to 02:59 are skipped. A click on that row starts when the clock goes on, at 03:00.
    const spring = await day('America/New_York', '2026-03-08');
    expect(spring.clicks.slice(1)).toEqual([
      { start: '2026-03-08T03:00', end: '2026-03-08T04:00' },
      // An hour after 01:00 is 03:00 by the clock that day.
      { start: '2026-03-08T01:00', end: '2026-03-08T03:00' },
      { start: '2026-03-08T23:00', end: '2026-03-09T00:00' },
    ]);
    // 1 November: 01:00 to 01:59 come twice. The row is the clock's 1 AM (the first of the two is what `new Date()` reads).
    const autumn = await day('America/New_York', '2026-11-01', [
      { title: 'First', start: '2026-11-01T05:15:00Z', end: '2026-11-01T05:45:00Z' },
      { title: 'Second', start: '2026-11-01T06:15:00Z', end: '2026-11-01T06:45:00Z' },
    ]);
    expect(autumn.placed).toEqual([{ title: 'First', from: 1.25, hours: 0.5 }, { title: 'Second', from: 1.25, hours: 0.5 }]);
    expect(autumn.clicks.slice(1)).toEqual([
      { start: '2026-11-01T02:00', end: '2026-11-01T03:00' },
      { start: '2026-11-01T01:00', end: '2026-11-01T02:00' },
      { start: '2026-11-01T23:00', end: '2026-11-02T00:00' },
    ]);
  });

  test('an event over several days and the change of clock is drawn by its clock times on each day', async () => {
    const events = [{ title: 'Night', start: '2026-03-07T22:00', end: '2026-03-08T04:00' }, { title: 'Long', start: '2026-03-08T20:00', end: '2026-03-09T06:00' }];
    expect((await day('America/New_York', '2026-03-08', events)).placed).toEqual([{ title: 'Night', from: 0, hours: 4 }, { title: 'Long', from: 20, hours: 4 }]);
    expect((await day('America/New_York', '2026-03-07', events)).placed).toEqual([{ title: 'Night', from: 22, hours: 2 }]);
  });

  test('a zone without a change of clock, and a grid that starts at 7', async () => {
    const tokyo = await day('Asia/Tokyo', '2026-03-08', ten('2026-03-08'), 7);
    expect(tokyo.placed).toEqual([{ title: 'Ten', from: 10, hours: 1 }]);
    expect(tokyo.clicks).toEqual([{ start: '2026-03-08T10:00', end: '2026-03-08T11:00' }, { start: '2026-03-08T23:00', end: '2026-03-09T00:00' }]);
    const ny = await day('America/New_York', '2026-03-08', ten('2026-03-08'), 7);
    expect(ny.placed).toEqual([{ title: 'Ten', from: 10, hours: 1 }]);
    expect(ny.clicks[0]).toEqual({ start: '2026-03-08T10:00', end: '2026-03-08T11:00' });
  });
});

describe('pm-data-table: selection across pages and data (B11, B12)', () => {
  type Table = HTMLElement & { rows: unknown[]; columns: unknown[]; selected: Set<string>; manual: boolean; toCsv(o?: { selectedOnly?: boolean }): string; updateComplete: Promise<unknown> };
  /** A server page: the rows are replaced, as a response replaces them. */
  const serve = (rows: unknown[]) => page.evaluate(async (r) => { const t = document.getElementById('dt') as Table; t.rows = r; await t.updateComplete; }, rows);
  const tick = (name: string) => page.locator('#dt tbody tr', { hasText: name }).locator('input[type="checkbox"]').click();
  const seen = () => page.evaluate(async () => {
    const t = document.getElementById('dt') as Table;
    await t.updateComplete;
    const w = window as unknown as { heard: { keys: string[]; rows: { name: string }[] }[] };
    return {
      selected: [...t.selected],
      checked: [...t.shadowRoot!.querySelectorAll<HTMLInputElement>('tbody tr input[type="checkbox"]')].filter((i) => i.checked).length,
      csv: t.toCsv({ selectedOnly: true }).replace(/^﻿/, '').trim().split(/\r?\n/).slice(1),
      event: w.heard.at(-1) ? { keys: w.heard.at(-1)!.keys, rows: w.heard.at(-1)!.rows.map((r) => r.name) } : null,
    };
  });
  const table = (attrs: string) => mount(`<pm-data-table id="dt" label="Customers" selectable manual ${attrs}></pm-data-table>`).then(() => page.evaluate(async () => {
    const t = document.getElementById('dt') as Table;
    const w = window as unknown as { heard: unknown[] };
    w.heard = [];
    t.addEventListener('pm-selection-change', (e) => w.heard.push((e as CustomEvent).detail));
    t.columns = [{ key: 'name', label: 'Customer' }];
    await t.updateComplete;
  }));

  test('rows without their key field: a selection by position does not pass to the next page\'s row (B11)', async () => {
    await table('');
    await serve([{ name: 'Ada' }]);
    await tick('Ada');
    expect(await seen()).toMatchObject({ selected: ['0'], checked: 1, csv: ['Ada'] });
    await serve([{ name: 'Bea' }]);
    // Before: Bea showed selected (key "0") and was the row exported.
    expect(await seen()).toMatchObject({ selected: [], checked: 0, csv: [] });
    // Rows that are not paged by a server: replacing them drops a selection by position too.
    await page.evaluate(async () => { const t = document.getElementById('dt') as Table; t.manual = false; t.rows = [{ name: 'Cy' }, { name: 'Di' }]; await t.updateComplete; });
    await tick('Di');
    expect(await seen()).toMatchObject({ selected: ['1'], checked: 1, csv: ['Di'] });
    await serve([{ name: 'Ed' }, { name: 'Flo' }]);
    expect(await seen()).toMatchObject({ selected: [], checked: 0, csv: [] });
  });

  test('a key field: a selection on page 1 stays, and the row of page 2 is not taken for it (B11)', async () => {
    await table('row-key="code"');
    await serve([{ code: 'A', name: 'Ada' }]);
    await tick('Ada');
    await serve([{ code: 'B', name: 'Bea' }]);
    expect(await seen()).toMatchObject({ selected: ['A'], checked: 0 });
  });

  test('a selection over two server pages: the event, the CSV and the toolbar\'s export hold both rows (B12)', async () => {
    await table('row-key="id" exportable');
    await serve([{ id: '1', name: 'Ada' }, { id: '2', name: 'Al' }]);
    await tick('Ada');
    await serve([{ id: '3', name: 'Bea' }, { id: '4', name: 'Bo' }]);
    await tick('Bea');
    // Before: the event, toCsv and the export held Bea only, while the toolbar said "2 selected".
    expect(await seen()).toEqual({ selected: ['1', '3'], checked: 1, csv: ['Ada', 'Bea'], event: { keys: ['1', '3'], rows: ['Ada', 'Bea'] } });
    const exported = await page.evaluate(async () => {
      const t = document.getElementById('dt') as Table;
      const out: unknown[] = [];
      t.addEventListener('pm-export', (e) => {
        const d = (e as CustomEvent<{ selectedOnly: boolean; keys: string[]; rows: { name: string }[]; missing: string[] }>).detail;
        out.push({ selectedOnly: d.selectedOnly, keys: d.keys, rows: d.rows.map((r) => r.name), missing: d.missing });
        e.preventDefault();
      });
      t.shadowRoot!.querySelector<HTMLButtonElement>('.pm-dt-btn[title="Export CSV"]')!.click();
      await t.updateComplete;
      return out;
    });
    expect(exported).toEqual([{ selectedOnly: true, keys: ['1', '3'], rows: ['Ada', 'Bea'], missing: [] }]);
    // Unticked on its own page: gone from the export too.
    await tick('Bea');
    expect(await seen()).toMatchObject({ selected: ['1'], csv: ['Ada'], event: { keys: ['1'], rows: ['Ada'] } });
  });

  test('selected keys the table has no row for: the export says so, and the toolbar shows what was left out (B12)', async () => {
    await table('row-key="id" exportable');
    await serve([{ id: '1', name: 'Ada' }]);
    await page.evaluate(async () => { const t = document.getElementById('dt') as Table; t.selected = new Set(['1', '9']); await t.updateComplete; });
    const result = await page.evaluate(async () => {
      const t = document.getElementById('dt') as Table;
      const out: unknown[] = [];
      t.addEventListener('pm-export', (e) => { const d = (e as CustomEvent<{ rows: { name: string }[]; missing: string[] }>).detail; out.push({ rows: d.rows.map((r) => r.name), missing: d.missing }); });
      // The download itself is not what is looked at here.
      const click = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {};
      try {
        t.shadowRoot!.querySelector<HTMLButtonElement>('.pm-dt-btn[title="Export CSV"]')!.click();
        await t.updateComplete;
      } finally { HTMLAnchorElement.prototype.click = click; }
      return { out, note: t.shadowRoot!.querySelector('[data-export-note]')?.textContent?.trim() ?? null };
    });
    expect(result).toEqual({ out: [{ rows: ['Ada'], missing: ['9'] }], note: '1 selected not exported (not loaded)' });
  });
});

describe('theme controllers that share the saved choices (B13, B14)', () => {
  type W = { a: InstanceType<ThemeApi['ThemeController']>; b: InstanceType<ThemeApi['ThemeController']>; heard: string[] };
  const roots = () => page.evaluate(() => {
    const read = (el: HTMLElement) => `${el.dataset.mode ?? 'system'}/${el.dataset.density ?? '-'}`;
    const w = window as unknown as W;
    return { one: read(document.getElementById('r1')!), two: read(document.getElementById('r2')!), a: w.a.state.mode, b: w.b.state.mode, saved: JSON.parse(localStorage.getItem('pm-theme') ?? '{}') as Record<string, unknown> };
  });

  test('a second controller does not write back a choice it never made (B13)', async () => {
    await mount(`<div id="r1"></div><div id="r2"></div>`);
    await withTheme();
    await page.evaluate(async () => {
      const w = window as unknown as W;
      w.heard = [];
      w.a = new pmTheme.ThemeController(document.getElementById('r1')!);
      w.b = new pmTheme.ThemeController(document.getElementById('r2')!);
      w.b.subscribe((s) => w.heard.push(`b:${s.mode}/${s.density ?? '-'}`));
      await w.a.set({ mode: 'dark' });
      await w.b.set({ density: 'compact' });
    });
    // Before: the second wrote system mode back over dark, and a reload lost the visitor's mode.
    expect(await roots()).toEqual({ one: 'dark/compact', two: 'dark/compact', a: 'dark', b: 'dark', saved: expect.objectContaining({ mode: 'dark', density: 'compact' }) });
    expect(await page.evaluate(() => (window as unknown as W).heard)).toEqual(['b:system/-', 'b:dark/-', 'b:dark/compact']);
  });

  test('a controller that does not save keeps its choices to its own root', async () => {
    await mount(`<div id="r1"></div><div id="r2"></div>`);
    await withTheme();
    await page.evaluate(async () => {
      const w = window as unknown as W;
      w.a = new pmTheme.ThemeController(document.getElementById('r1')!);
      await w.a.set({ mode: 'light', density: 'compact' });
      // A preview in a theme editor: it starts with what the visitor chose.
      w.b = new pmTheme.ThemeController(document.getElementById('r2')!, { save: false });
      await w.b.set({ mode: 'dark' });
    });
    const apart = { one: 'light/compact', two: 'dark/compact', a: 'light' as const, b: 'dark' as const, saved: expect.objectContaining({ mode: 'light', density: 'compact' }) };
    expect(await roots()).toEqual(apart);
    // And nothing chosen elsewhere reaches the draft: not on this page, not in another tab.
    await page.evaluate(() => (window as unknown as W).a.set({ density: 'spacious' }));
    const other = await ctx.newPage();
    await other.goto(url);
    await other.evaluate(() => localStorage.setItem('pm-theme', JSON.stringify({ mode: 'light', density: 'comfortable' })));
    await other.close();
    await page.waitForFunction(() => document.getElementById('r1')?.dataset.density === 'comfortable', undefined, { timeout: 5_000 });
    expect(await roots()).toEqual({ ...apart, one: 'light/comfortable', saved: expect.objectContaining({ density: 'comfortable' }) });
  });

  for (const how of ['clear', 'remove'] as const) {
    test(`another tab ${how === 'clear' ? 'clears the storage' : 'removes the saved choices'}: this one goes back to the page's defaults, a disposed one is left alone (B14)`, async () => {
      await mount(`<div id="r1"></div><div id="r2"></div>`);
      await withTheme();
      await page.evaluate(async () => {
        const w = window as unknown as W;
        w.heard = [];
        w.a = new pmTheme.ThemeController(document.getElementById('r1')!);
        await w.a.set({ mode: 'dark' });
        // A preview made after the choice, and closed again.
        w.b = new pmTheme.ThemeController(document.getElementById('r2')!);
        w.a.subscribe((s) => w.heard.push(`a:${s.mode}`));
        w.b.subscribe((s) => w.heard.push(`b:${s.mode}`));
        w.b.dispose();
        w.heard.length = 0;
      });
      expect(await roots()).toMatchObject({ one: 'dark/-', two: 'dark/-' });
      const other = await ctx.newPage();
      await other.goto(url);
      await other.evaluate((which) => { if (which === 'clear') localStorage.clear(); else localStorage.removeItem('pm-theme'); }, how);
      await other.close();
      // Before (clear): the storage event of a clear has no key, and the old mode stayed.
      await page.waitForFunction(() => document.getElementById('r1')!.dataset.mode === undefined, undefined, { timeout: 5_000 }).catch(() => undefined);
      expect(await roots()).toMatchObject({ one: 'system/-', two: 'dark/-', a: 'system' });
      expect(await page.evaluate(() => (window as unknown as W).heard)).toEqual(['a:system']);
    });
  }
});

describe('pm-editor: what a person writes is what the form sends', () => {
  const quoted = (html: string) => html.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
  const open = (html = '', attrs = '') => mount(`<form><pm-editor label="Notes" name="notes" value="${quoted(html)}" ${attrs}></pm-editor><button>Send</button></form>`);
  const area = () => page.getByRole('textbox', { name: 'Notes' });
  const press = (name: string) => page.getByRole('button', { name, exact: true }).click();
  const keys = async (...names: string[]) => { for (const name of names) await page.keyboard.press(name); };
  const type = (text: string) => page.keyboard.type(text);
  /** The value, and what the area shows when that is something else. A space is a space, and Safari's `<br>` after the last word is no line. */
  const value = () => area().evaluate((el) => {
    const { value } = el.closest('pm-editor')!;
    return (value === el.innerHTML ? value : `${value} but shown: ${el.innerHTML}`).replaceAll('&nbsp;', ' ').replace(/(?<=[^>])<br>(?=<\/p>)/g, '');
  });
  const sent = () => page.evaluate(() => new FormData(document.forms[0]!).get('notes'));
  /** The caret at the end of the line with this text. */
  const goTo = async (text: string) => { await area().getByText(text, { exact: true }).click(); await keys('End'); };
  /** Every value the app hears of. */
  const listen = () => area().evaluate((el) => { const heard: string[] = []; Object.assign(window, { heard }); el.closest('pm-editor')!.addEventListener('pm-input', (e) => { heard.push(e.detail.value); }); });
  const heard = () => page.evaluate(() => (window as unknown as { heard: string[] }).heard);
  /** Copy this, as another page or program puts it on the clipboard, and paste it. */
  const paste = async (html: string, text = '') => {
    await page.evaluate(([html, text]) => document.addEventListener('copy', (e) => {
      if (html) e.clipboardData?.setData('text/html', html);
      if (text) e.clipboardData?.setData('text/plain', text);
      e.preventDefault();
    }, { once: true }), [html, text] as const);
    await keys('ControlOrMeta+c', 'ControlOrMeta+v');
  };

  /** Write with an input method, as Android and Asian keyboards do: the word changes on the page until it is chosen. */
  const compose = async (...steps: string[]) => {
    const keyboard = await ctx.newCDPSession(page);
    for (const text of steps) await keyboard.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
    return { choose: async (text: string) => { await keyboard.send('Input.insertText', { text }); await keyboard.detach(); } };
  };
  const words: [string[], string][] = [[['h', 'he', 'hel', 'hell', 'hello'], 'hello'], [['k', 'こ', 'こn', 'こんにちは'], 'こんにちは'], [['ㅎ', '하', '한'], '한'], [['´'], 'é']];

  test.skipIf(BROWSER !== 'chromium')('a composed word arrives as it was written, in an empty and in a filled editor', async () => {
    for (const [steps, word] of words) {
      for (const [html, before, after] of [['', '<p>', '</p>'], ['<p>Dear Ada</p>', '<p>Dear Ada', '</p>'], ['<ul><li>Milk</li><li>Tea</li></ul>', '<ul><li>Milk</li><li>Tea', '</li></ul>']] as const) {
        await open(html);
        await area().click();
        await keys('ControlOrMeta+End');
        await (await compose(...steps)).choose(word);
        await type('!');
        expect(await value()).toBe(`${before}${word}!${after}`);
      }
    }
  });

  test('a letter in a long text is read with its own paragraph alone; what another script changed elsewhere is cleaned too', async () => {
    const lines = Array.from({ length: 200 }, (_, i) => `<p>Line ${i} with <strong>some</strong> text</p>`);
    await open(lines.join(''));
    const line = area().locator('p').nth(150);
    await line.click();
    await keys('End');
    await type('!');
    await page.evaluate(() => {
      const { prototype } = DOMParser;
      const parse = prototype.parseFromString;
      let read = 0;
      prototype.parseFromString = function (text, type) { read += `${text}`.length; return parse.call(this, text, type); };
      Object.assign(window, { stopReading: () => { prototype.parseFromString = parse; return read; } });
    });
    await type('?');
    const read = await page.evaluate(() => (window as unknown as { stopReading: () => number }).stopReading());
    expect(read).toBeGreaterThan(0);
    expect(read).toBeLessThan(1000);
    lines[150] = lines[150]!.replace('</p>', '!?</p>');
    expect(await value()).toBe(lines.join(''));
    await area().locator('p').nth(3).evaluate((p) => { p.innerHTML = '<font color="red">Marked</font>'; });
    await type('!');
    lines[150] = lines[150]!.replace('!?', '!?!');
    lines[3] = '<p>Marked</p>';
    expect(await value()).toBe(lines.join(''));
  });

  test.skipIf(BROWSER !== 'chromium')('a value the app sets while a word is composed waits for the end of the word; an empty one ends it', async () => {
    await open();
    await area().evaluate((el) => { const editor = el.closest('pm-editor')!; editor.addEventListener('pm-input', () => { editor.value = editor.value.replace('teh', 'the'); }); });
    await area().click();
    const word = await compose('t', 'te', 'teh');
    expect(await area().innerText()).toBe('teh');
    await word.choose('teh');
    await type(' cat');
    expect(await value()).toBe('<p>the cat</p>');
    // Sent with a word still open, as a chat does: nothing of it comes back.
    const last = await compose('s', 'so');
    await area().evaluate((el) => { el.closest('pm-editor')!.value = ''; });
    expect(await area().innerText()).toBe('\n');
    await last.choose('new');
    expect(await value()).toBe('<p>new</p>');
  });

  test.skipIf(BROWSER !== 'chromium')('a tool or a read-only switch in the middle of a composed word ends the word as it is', async () => {
    await open();
    await area().click();
    const word = await compose('h', 'he', 'hel');
    await press('Bulleted list');
    expect(await value()).toBe('<ul><li>hel</li></ul>');
    await word.choose('lo');
    expect(await value()).toBe('<ul><li>hello</li></ul>');
    await (await compose('!', '!?')).choose('!?');
    await compose('x');
    await area().evaluate((el) => { el.closest('pm-editor')!.setAttribute('readonly', ''); });
    // The word is over: a value of the app has nothing to wait for.
    await area().evaluate((el) => { el.closest('pm-editor')!.value = '<p>Closed</p>'; });
    expect(await value()).toBe('<p>Closed</p>');
  });

  // An input method can only be driven in Chrome. Safari sends the last `input` before `compositionend`, Firefox after it.
  test('nothing touches the text between compositionstart and compositionend, in the order of events of each engine', async () => {
    for (const last of ['input first', 'end first']) {
      await open();
      await area().click();
      expect(await area().evaluate((el, last) => {
        const editor = el.closest('pm-editor')!, word = new Text(), log: string[] = [], heard: string[] = [];
        editor.addEventListener('pm-input', (e) => { heard.push(e.detail.value); });
        const send = (type: string, isComposing: boolean) => { el.dispatchEvent(type === 'input' ? new InputEvent(type, { inputType: 'insertCompositionText', isComposing, bubbles: true }) : new CompositionEvent(type, { bubbles: true })); };
        send('compositionstart', true);
        // The browser writes at the caret: into the empty line, when there is one.
        const line = el.querySelector('p') ?? el;
        line.replaceChildren(word);
        for (const text of ['k', 'こ', 'こn', 'こん']) {
          word.data = text;
          getSelection()!.collapse(word, word.length);
          send('input', true);
          if (text === 'こ') editor.value = '<p>of the app</p>';
          log.push(`${word.parentNode === line} ${editor.value}`);
        }
        if (last === 'input first') { send('input', true); send('compositionend', false); } else { send('compositionend', false); send('input', false); }
        // The last event of the two brings nothing new: the app hears of each text once.
        return [...log, el.innerHTML, heard];
      }, last)).toEqual(['true <p>k</p>', 'true <p>こ</p>', 'true <p>こn</p>', 'true <p>こん</p>', '<p>こん</p>', ['<p>k</p>', '<p>こ</p>', '<p>こn</p>', '<p>こん</p>']]);
      // The keyboard goes on with the next letter.
      await type('!');
      expect(await value()).toBe('<p>こん!</p>');
    }
  });

  test('of two values the app sets while a word is composed the last one counts, also when the editor is moved', async () => {
    await open('<p>word</p>');
    await area().click();
    expect(await area().evaluate((el) => {
      const editor = el.closest('pm-editor')!;
      const send = (type: string) => { el.dispatchEvent(new CompositionEvent(type, { bubbles: true })); };
      const seen: string[] = [];
      send('compositionstart');
      editor.value = '<p>of the app</p>';
      editor.value = '<p>word</p>';
      seen.push(editor.value);
      send('compositionend');
      seen.push(editor.value);
      send('compositionstart');
      editor.value = '<p>moved</p>';
      seen.push(editor.value);
      document.forms[0]!.append(editor);
      seen.push(editor.value);
      return seen;
    })).toEqual(['<p>word</p>', '<p>word</p>', '<p>word</p>', '<p>moved</p>']);
    await area().click();
    await keys('End');
    await type('!');
    expect(await value()).toBe('<p>moved!</p>');
  });

  test('a list button makes a list of the line, keeps the caret and leaves nothing around it', async () => {
    await open();
    await area().click();
    await type('Milk');
    await press('Bulleted list');
    await type(' and bread');
    await keys('Enter');
    await type('Eggs');
    expect(await value()).toBe('<ul><li>Milk and bread</li><li>Eggs</li></ul>');
    await keys('Enter', 'Enter');
    await type('Then home');
    expect(await value()).toBe('<ul><li>Milk and bread</li><li>Eggs</li></ul><p>Then home</p>');
  });

  test('a list button in the middle of a text, on several lines, on a list of the other kind and off again', async () => {
    await open('<p>One</p><p>Two</p><p>Three</p>');
    await goTo('Two');
    await keys('ArrowLeft');
    await press('Numbered list');
    await type('+');
    expect(await value()).toBe('<p>One</p><ol><li>Tw+o</li></ol><p>Three</p>');
    await press('Numbered list');
    await type('+');
    expect(await value()).toBe('<p>One</p><p>Tw++o</p><p>Three</p>');
    await goTo('One');
    await keys('Home', 'Shift+ArrowDown', 'Shift+End');
    await press('Bulleted list');
    expect(await value()).toBe('<ul><li>One</li><li>Tw++o</li></ul><p>Three</p>');
    expect(await page.getByRole('button', { name: 'Bulleted list' }).getAttribute('aria-pressed')).toBe('true');
    await press('Numbered list');
    expect(await value()).toBe('<ol><li>One</li><li>Tw++o</li></ol><p>Three</p>');
    await press('Numbered list');
    expect(await value()).toBe('<p>One</p><p>Tw++o</p><p>Three</p>');
    // The lines are still selected: typing takes their place.
    await type('All');
    expect(await value()).toBe('<p>All</p><p>Three</p>');
  });

  test('a heading or a quote on a list item takes the line out of the list', async () => {
    await open('<ul><li>One</li><li>Two</li><li>Three</li></ul>');
    await goTo('Two');
    await press('Heading');
    await type('!');
    expect(await value()).toBe('<ul><li>One</li></ul><h2>Two!</h2><ul><li>Three</li></ul>');
    await press('Heading');
    expect(await value()).toBe('<ul><li>One</li></ul><p>Two!</p><ul><li>Three</li></ul>');
    await press('Bulleted list');
    expect(await value()).toBe('<ul><li>One</li><li>Two!</li><li>Three</li></ul>');
  });

  test('a heading keeps the selection as it was made, from right to left too', async () => {
    const selected = () => page.evaluate(() => getSelection()?.toString());
    await open('<p>One two</p>');
    await goTo('One two');
    await keys('Shift+ArrowLeft', 'Shift+ArrowLeft', 'Shift+ArrowLeft');
    await press('Heading');
    expect([await value(), await selected()]).toEqual(['<h2>One two</h2>', 'two']);
    // Its left end is still the one that moves.
    await keys('Shift+ArrowLeft');
    expect(await selected()).toBe(' two');
  });

  test('what is typed after an inserted link stands beside it', async () => {
    await open('<p>See</p>');
    await goTo('See');
    await type(' ');
    await keys('ControlOrMeta+k');
    await type('example.com');
    await keys('Enter');
    await type(' now');
    expect(await value()).toBe('<p>See <a href="https://example.com" rel="noopener noreferrer">https://example.com</a> now</p>');
  });

  test('pm-input comes for a change alone, not for a tool, a key or a paste that changes nothing', async () => {
    await open('<p>One two</p>');
    await listen();
    await goTo('One two');
    // Bold for the next letter, and off again: nothing is written yet.
    for (const tool of ['Bold', 'Bold', 'Clear formatting', 'Undo', 'Redo']) await press(tool);
    await keys('Delete');
    await paste('<img src="data:," alt="">');
    // The browser says that it wrote something, and the text is the same.
    await area().evaluate((el) => { el.dispatchEvent(new InputEvent('input', { inputType: 'insertReplacementText', bubbles: true })); });
    expect(await heard()).toEqual([]);
    await type('!');
    expect(await heard()).toEqual(['<p>One two!</p>']);
  });

  test('the words that are selected stay selected while a tool is pressed, and the tool is for them', async () => {
    const selected = () => page.evaluate(() => getSelection()?.toString().trim());
    await open('<p>One two</p>');
    await area().getByText('One two').dblclick({ position: { x: 5, y: 5 } });
    await page.getByRole('button', { name: 'Underline' }).hover();
    await page.mouse.down();
    expect([await selected(), await area().evaluate((el) => el === document.activeElement)]).toEqual(['One', true]);
    await page.mouse.up();
    expect((await value()).replace(/ (?=<\/u>)/, '')).toMatch(/^<p><u>One<\/u> ?two<\/p>$/);
    expect(await selected()).toBe('One');
    // Pressed before the browser has told of the last move of the selection: the tool is for what is selected now.
    await open('<p>One</p><p>Two</p>');
    await goTo('One');
    await area().evaluate((el) => {
      const line = el.lastElementChild;
      if (line) getSelection()?.selectAllChildren(line);
      el.closest('pm-editor')?.querySelector<HTMLElement>('[data-tool="italic"]')?.click();
    });
    expect(await value()).toBe('<p>One</p><p><i>Two</i></p>');
  });

  test('the next letter after a pasted link stands beside it: in an empty editor, at the end and in the middle of a line', async () => {
    const link = '<a href="https://example.com/" rel="noopener noreferrer">site</a>';
    for (const [html, moves, result] of [
      ['', [], `<p>${link}!</p>`],
      ['<p>See</p>', ['End'], `<p>See${link}!</p>`],
      ['<p>See</p>', ['Home'], `<p>${link}!See</p>`],
      ['<p>See now</p>', ['Home', 'ArrowRight', 'ArrowRight', 'ArrowRight'], `<p>See${link}! now</p>`],
    ] as const) {
      await open(html);
      await area().click();
      await keys(...moves);
      await paste(link);
      await type('!');
      expect(await value()).toBe(result);
    }
  });

  test('a tool pressed after a link is for the next letter, beside the link', async () => {
    const link = '<a href="https://example.com/" rel="noopener noreferrer">site</a>';
    for (const [html, result] of [['', `<p>${link}<b>!?</b></p>`], ['<p>See</p>', `<p>See${link}<b>!?</b></p>`], ['<ul><li>See</li></ul>', `<ul><li>See${link}<b>!?</b></li></ul>`]] as const) {
      await open(html);
      await area().click();
      await keys('End');
      await paste(link);
      await press('Bold');
      await type('!?');
      expect(await value()).toBe(result);
    }
    // In the middle of a link it is for the link.
    await open(`<p>${link}</p>`);
    await area().getByRole('link').click();
    await keys('Home', 'ArrowRight', 'ArrowRight', 'ControlOrMeta+b');
    await type('!');
    expect(await value()).toBe(`<p>${link.replace('site', 'si<b>!</b>te')}</p>`);
  });

  test('pasted: the space beside a block makes no line, and the space between words stays', async () => {
    for (const html of ['<div> <span>One</span></div><p>Two</p>', '\n<p>One</p>\n<p>Two</p>\n', '<html><body>\n<!--StartFragment--> \n<p>One</p> <p>Two</p><!--EndFragment-->\n</body></html>']) {
      expect([html, await pasted(html)]).toEqual([html, '<p>One</p><p>TwoX</p>']);
    }
    expect(await pasted('<b>One</b> <i>two</i> three')).toBe('<p><b>One</b> <i>two</i> threeX</p>');
  });

  test('undo and redo go through typing, a list and a paste, with the caret', async () => {
    await open('<p>One</p>');
    await listen();
    await goTo('One');
    await type(' two');
    await press('Bulleted list');
    await paste('<b>three</b>');
    const states = ['<p>One</p>', '<p>One two</p>', '<ul><li>One two</li></ul>', '<ul><li>One two<b>three</b></li></ul>'];
    expect(await value()).toBe(states[3]!);
    for (const state of states.slice(0, 3).reverse()) { await keys('ControlOrMeta+z'); expect(await value()).toBe(state); }
    await keys('ControlOrMeta+z');
    expect(await value()).toBe(states[0]!);
    for (const state of states.slice(1)) { await press('Redo'); expect(await value()).toBe(state); }
    await press('Undo');
    await type('!');
    expect(await value()).toBe('<ul><li>One two!</li></ul>');
    // One event for each change the app can see, none for the undo that had nothing left.
    expect((await heard()).slice(4).map((html) => html.replace('&nbsp;', ' '))).toEqual([states[2]!, states[3]!, states[2]!, states[1]!, states[0]!, states[1]!, states[2]!, states[3]!, states[2]!, '<ul><li>One two!</li></ul>']);
    // Typed in two places is two steps, however fast it was.
    await open('<p>ab</p>');
    await goTo('ab');
    await type('c');
    await keys('ArrowLeft');
    await type('X');
    await keys('ControlOrMeta+z');
    expect(await value()).toBe('<p>abc</p>');
    await type('Y');
    expect(await value()).toBe('<p>abYc</p>');
  });

  test('a link typed without https:// gets it, and the box never holds back the form around it', async () => {
    await open('<p>See word here</p>');
    await page.evaluate(() => { document.forms[0]!.addEventListener('submit', (e) => { e.preventDefault(); Object.assign(window, { sent: [...(((window as unknown as { sent?: string[] }).sent) ?? []), String(new FormData(document.forms[0]!).get('notes'))] }); }); });
    const all = () => page.evaluate(() => (window as unknown as { sent?: string[] }).sent ?? []);
    await area().getByText('See word here').dblclick();
    await keys('ControlOrMeta+k');
    await type('example.com?x=1');
    await keys('Enter');
    expect(await area().getByRole('link').getAttribute('href')).toBe('https://example.com?x=1');
    await press('Send');
    expect((await all()).length).toBe(1);
    expect((await all())[0]).toContain('<a href="https://example.com?x=1" rel="noopener noreferrer">');
    // Left open with half an address in it, by the button and by Enter in another field.
    await press('Link');
    await type('htps:/');
    await press('Send');
    expect((await all()).length).toBe(2);
    expect(await page.evaluate(() => [...document.forms[0]!.elements].map((el) => el.localName))).toEqual(['pm-editor', 'button']);
  });

  test('an address that is none is refused with a message in the box, and the old link stays', async () => {
    await open('<p>see <a href="https://example.com/old">word</a> here</p>');
    await area().getByRole('link').click();
    await keys('ControlOrMeta+k');
    const address = page.getByRole('textbox', { name: 'Link address' });
    expect(await address.inputValue()).toBe('https://example.com/old');
    await type('htps://example.com/new');
    await keys('Enter');
    expect(await page.getByRole('alert').textContent()).toBe('Use an https:// address.');
    expect(await address.evaluate((el) => [el === document.activeElement, el.getAttribute('aria-invalid'), document.getElementById(el.getAttribute('aria-describedby') ?? '')?.textContent])).toEqual([true, 'true', 'Use an https:// address.']);
    expect(await sent()).toBe('<p>see <a href="https://example.com/old" rel="noopener noreferrer">word</a> here</p>');
    await address.fill('example.com/new');
    await keys('Enter');
    expect(await page.getByRole('alert').count()).toBe(0);
    expect(await value()).toBe('<p>see <a href="https://example.com/new" rel="noopener noreferrer">word</a> here</p>');
    // Opened again the box has no message left; an empty address removes the link the caret is in.
    await keys('ControlOrMeta+k');
    expect([await address.getAttribute('aria-invalid'), await page.getByRole('alert').count()]).toEqual(['false', 0]);
    await press('Remove link');
    expect(await value()).toBe('<p>see word here</p>');
    expect(await area().evaluate((el) => el === document.activeElement)).toBe(true);
  });

  test('a stored document that is only opened, read and sent stays as it was', async () => {
    for (const html of ['Just a line', 'One <b>bold</b><br>Two', '<p></p><ul><li>Milk</li></ul><p></p>', '<p>One</p>\n\n<p>Two</p>', '<p>One</p><br><p>Two</p>', '<blockquote>Said</blockquote>', '<p><b><u>One</u></b></p>', '']) {
      await open(html);
      await area().click();
      await keys('Home', 'ArrowRight', 'Shift+ArrowRight', 'Tab');
      expect(await sent()).toBe(html);
      expect(await page.evaluate(() => document.querySelector('pm-editor')?.value)).toBe(html);
    }
    // Changed and changed back by undo it is the stored one again.
    await open('Just a line');
    await area().click();
    await type('x');
    expect(await value()).toContain('<p>');
    await keys('ControlOrMeta+z');
    expect(await sent()).toBe('Just a line');
  });

  test('text without a paragraph gets one: after everything was deleted, and pasted into an empty editor', async () => {
    await open('<h2>Title</h2><p>Text</p>');
    await area().click();
    await keys('ControlOrMeta+a', 'Backspace');
    expect(await sent()).toBe('');
    await type('new');
    expect(await area().innerText()).toBe('new');
    expect(await area().evaluate((el) => [...el.childNodes].map((node) => node.nodeName))).toHaveLength(1);
    await keys('Enter');
    await type('line');
    expect(await area().evaluate((el) => [...el.childNodes].every((node) => node instanceof HTMLParagraphElement || node instanceof HTMLHeadingElement))).toBe(true);
    await open();
    await area().click();
    await paste('', 'one line\nsecond line');
    await type('X');
    expect(await value()).toBe('<p>one line<br>second lineX</p>');
  });

  test('a value the app sets while somebody writes keeps the caret in its line', async () => {
    await open('<p>first</p><p>second</p>');
    await goTo('second');
    await type(' my');
    await area().evaluate((el) => { el.closest('pm-editor')!.value = '<p>First, by a colleague</p><p>second my</p>'; });
    await type(' text');
    expect(await value()).toBe('<p>First, by a colleague</p><p>second my text</p>');
    // Without the focus the value does not take it.
    await page.getByRole('button', { name: 'Send' }).focus();
    await area().evaluate((el) => { el.closest('pm-editor')!.value = '<p>Another</p>'; });
    expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Send');
  });

  test('pm-change comes for what a person wrote, not for a value of the app or a reset', async () => {
    await open('<p>One</p>');
    await area().evaluate((el) => { const heard: string[] = []; Object.assign(window, { heard }); el.closest('pm-editor')!.addEventListener('pm-change', (e) => { heard.push(e.detail.value); }); });
    await area().click();
    await area().evaluate((el) => { el.closest('pm-editor')!.value = '<p>Two</p>'; });
    await keys('Tab');
    await page.evaluate(() => document.forms[0]!.reset());
    await area().click();
    await keys('End');
    await page.getByRole('button', { name: 'Send' }).focus();
    expect(await heard()).toEqual([]);
    await goTo('One');
    await type('!');
    await page.getByRole('button', { name: 'Send' }).focus();
    expect(await heard()).toEqual(['<p>One!</p>']);
  });

  test('a table after a paragraph without an end tag stands after it, not in it', async () => {
    await open('<p>Prices:<table><tr><td>Tea</td><td>4</td></tr></table><p>Until May</p>');
    expect(await value()).toBe('<p>Prices:</p><p>Tea | 4</p><p>Until May</p>');
  });

  test('pasted: cells keep apart, blocks of other pages stay lines, a copied line brings no empty one', async () => {
    const cells = '<table><tr><td>Region</td><td>Sales</td></tr><tr><td>North</td><td>1200</td></tr></table>';
    for (const [what, html, result] of [
      ['a table', cells, '<p>Region | Sales</p><p>North | 1200X</p>'],
      ['blocks', '<div>One</div><section>Two</section>', '<p>One</p><p>TwoX</p>'],
      ['a line copied in Chrome or Safari', '<p style="color: red">Copied</p><br class="Apple-interchange-newline">', '<p>CopiedX</p>'],
      ['Google Docs', '<b style="font-weight:normal;"><p><span style="font-weight:400">Plain, </span><span style="font-weight:700">bold</span><span style="font-style:italic;text-decoration:line-through"> gone</span><span> end</span></p></b>', '<p>Plain, <strong>bold</strong><em><s> gone</s></em> endX</p>'],
      ['Word', "<p class=MsoNormal><b style='mso-bidi-font-weight:normal'>Bold</b><span style='font-weight:bold'> too</span> end</p>", '<p><b>Bold</b><strong> too</strong> endX</p>'],
      ['a heading in Google Docs', '<h1><span style="font-weight:700">Title</span></h1><p>end</p>', '<h2>Title</h2><p>endX</p>'],
    ] as const) {
      await open();
      await area().click();
      await paste(html, 'the plain text');
      await type('X');
      expect([what, await value()]).toEqual([what, result]);
    }
    await open('<p>Hello world</p>');
    await goTo('Hello world');
    await keys('Home', ...Array.from({ length: 6 }, () => 'ArrowRight'));
    await paste('<p>Copied</p><br class="Apple-interchange-newline">', 'Copied');
    const joined = await value();
    expect(joined.replace(/<\/?p>| /g, '')).toBe('HelloCopiedworld');
    expect(joined).not.toMatch(/<br>|<p><\/p>|shown/);
    // A picture alone is nothing the editor can hold: it does not take the selected text away.
    await keys('ControlOrMeta+a');
    await paste('<img src="data:," alt="">');
    expect(await value()).toBe(joined);
  });

  /** What a paste of this into an empty editor makes of it: `X` stands where the caret is afterwards. */
  const pasted = async (html: string) => {
    await open();
    await area().click();
    await paste(html, 'the plain text');
    await type('X');
    return value();
  };

  test('pasted: text that its page hides stays away, and what is shown inside of it comes', async () => {
    for (const [what, html, result] of [
      ['a style', '<p>Seen<span style="display:none">gone</span></p><p style="display: none !important">gone</p><p>end</p>', '<p>Seen</p><p>endX</p>'],
      ['the attribute', '<div hidden>gone</div><ul><li>One</li><li hidden>gone</li></ul><p>end</p>', '<ul><li>One</li></ul><p>endX</p>'],
      ['the attribute, with a style that shows it', '<p hidden style="display:block">Seen</p><p>end</p>', '<p>Seen</p><p>endX</p>'],
      ['hidden text of Word', "<p class=MsoNormal>Seen<span style='display:none;mso-hide:all'> gone</span><b><span style='mso-hide:all'>gone</span></b><o:p></o:p></p><p class=MsoNormal>end</p>", '<p>Seen</p><p>endX</p>'],
      ['invisible', '<p style="visibility:hidden">gone<br>gone <b>gone</b> <span style="visibility:visible">Seen</span></p><p>end</p>', '<p><br> Seen</p><p>endX</p>'],
      ['an invisible item and an invisible link', '<ul><li>One</li><li style="visibility:hidden">gone</li></ul><p><a href="https://example.com" style="visibility:hidden">gone</a>end</p>', '<ul><li>One</li></ul><p>endX</p>'],
      ['a part that says nothing new', '<p><span style="visibility:inherit">Seen</span></p><p>end</p>', '<p>Seen</p><p>endX</p>'],
      ['no size', '<div style="font-size:0"><span style="font-size:14px">Seen</span> <span style="font-size:80%">gone</span><span style="font-size:1rem">too</span>gone</div><p style="font:0/0 a">gone</p><p>end</p>', '<p>Seen too</p><p>endX</p>'],
      ['the cell of a hidden column', '<table><tr><td>Region</td><td style="display:none">gone</td><td>Sales</td></tr><tr style="display:none"><td>gone</td><td>gone</td></tr></table>', '<p>Region | SalesX</p>'],
    ] as const) expect([what, await pasted(html)]).toEqual([what, result]);
    // Hidden text alone is nothing to paste: the plain text of the same copy is.
    expect(await pasted('<span style="display:none">gone</span>')).toBe('<p>the plain textX</p>');
  });

  test('pasted: a style makes text bold or slanted on every element, and ends it inside of one', async () => {
    const chrome = 'color: rgb(0, 0, 0); font-family: Arial; font-size: 16px; font-variant-caps: normal; letter-spacing: normal; text-align: start; white-space: normal; text-decoration-thickness: initial; display: inline !important; float: none;';
    for (const [what, html, result] of [
      ['formatting', '<p><i style="font-weight:700">both</i> <u style="font-style:italic">line</u> end</p>', '<p><strong><i>both</i></strong> <em><u>line</u></em> endX</p>'],
      ['a link', '<p><a href="https://example.com" style="font-weight:bold;text-decoration:underline">link</a> end</p>', '<p><strong><a href="https://example.com" rel="noopener noreferrer">link</a></strong> endX</p>'],
      ['a paragraph', '<p style="font-weight:600">Bold <i>and</i> <a href="/a">more</a><br>line</p><p>end</p>', '<p><strong>Bold <i>and</i> <a href="/a">more</a><br>line</strong></p><p>endX</p>'],
      ['a block of another page and a cell', '<div style="font-style:italic">Note</div><table><tr><td style="font-weight:700">Total</td><td>4</td></tr></table>', '<p><em>Note</em></p><p><strong>Total</strong> | 4X</p>'],
      ['items', '<ul style="font-weight:700"><li>One<ul><li>Two</li></ul></li><li style="font-weight:400">Three</li></ul><p>end</p>', '<ul><li><strong>One</strong><ul><li><strong>Two</strong></li></ul></li><li>Three</li></ul><p>endX</p>'],
      ['a part that is not bold', '<p><strong>Bold <span style="font-weight:normal">not</span> bold</strong> end</p>', '<p><strong>Bold </strong>not<strong> bold</strong> endX</p>'],
      ['a part of other formatting that is not bold', '<p><b><i>a<span style="font-weight:400">b</span></i> <i>c</i></b> end</p>', '<p><i><strong>a</strong>b</i> <strong><i>c</i></strong> endX</p>'],
      ['a part that is not slanted', '<p><em>a <span style="font-style:normal">b</span></em> end</p>', '<p><em>a </em>b endX</p>'],
      ['bold around a heading and a paragraph', '<div style="font-weight:700"><h2>Title</h2><p>Text</p></div><p>end</p>', '<h2>Title</h2><p><strong>Text</strong></p><p>endX</p>'],
      ['bold in bold', '<p style="font-weight:700"><b style="font-weight:700">One <span style="font-weight:700">two</span></b> three</p><p>end</p>', '<p><strong>One two three</strong></p><p>endX</p>'],
      ['Google Docs', '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr"><span style="font-size:11pt;font-weight:400;font-style:normal;text-decoration:none">Plain </span><a href="https://example.com" style="text-decoration:none;"><span style="font-weight:700;font-style:normal;text-decoration:underline">link</span></a></p><ul><li dir="ltr" style="list-style-type:disc;font-weight:700;font-style:normal"><p dir="ltr" role="presentation"><span style="font-weight:700;font-style:normal">Bold</span><span style="font-weight:400;font-style:normal"> plain</span></p></li></ul></b><p>end</p>', '<p>Plain <a href="https://example.com" rel="noopener noreferrer"><strong>link</strong></a></p><ul><li><p><strong>Bold</strong> plain</p></li></ul><p>endX</p>'],
      ['Word', "<p class=MsoNormal><b><span lang=EN-US style='font-size:12.0pt'>Bold<span style='mso-bidi-font-weight:normal'> too</span></span></b><b><i style='mso-bidi-font-style:normal'><span lang=EN-US> both</span></i></b><o:p></o:p></p><p class=MsoListParagraph style='font-weight:bold'>Item</p><p>end</p>", '<p><b>Bold too</b><b><i> both</i></b></p><p><strong>Item</strong></p><p>endX</p>'],
      ['Chrome', `<span style="${chrome} font-style: normal; font-weight: 400;">Plain<span> </span></span><strong style="${chrome} font-style: normal; font-weight: 700;">bold</strong><span style="${chrome} font-style: italic; font-weight: 400;"> slanted</span>`, '<p>Plain <strong>bold</strong><em> slantedX</em></p>'],
      ['Safari', '<span style="caret-color: rgb(0, 0, 0); font-style: normal; font-weight: 700; text-decoration-line: underline; text-decoration-thickness: auto; text-decoration-style: solid;">Bold</span><p>end</p>', '<p><strong><u>Bold</u></strong></p><p>endX</p>'],
    ] as const) expect([what, await pasted(html)]).toEqual([what, result]);
  });

  test('formatting in a style is kept in a stored document, and not taken from a line that was joined with another', async () => {
    await open('<p>One <span style="font-weight:700">two</span></p>');
    expect(await value()).toBe('<p>One <strong>two</strong></p>');
    await open('<ul style="font-weight:700">\n<li>One</li>\n</ul>');
    expect(await value()).toBe('<ul>\n<li><strong>One</strong></li>\n</ul>');
    // Chrome gives the words the look they had, as a style.
    await open('<p>Text </p><h2>Title</h2><p>End</p>');
    await goTo('Title');
    await keys('Home', 'Backspace');
    await type('+');
    expect(await value()).toMatch(/^<p>Text ?\+Title<\/p><p>End<\/p>$/);
  });

  test('the empty first line of a code block stays, however often the text is stored and opened', async () => {
    const code = () => area().locator('pre').innerText();
    let html = '<pre>\n\nfirst\n  second</pre><p>End</p>';
    for (const end of ['End', 'End!', 'End!!']) {
      await open(html);
      expect(await code()).toBe('\nfirst\n  second');
      await goTo(end);
      await type('!');
      html = String(await sent());
    }
    expect(html).toBe('<pre><br>first\n  second</pre><p>End!!!</p>');
  });

  test.skipIf(BROWSER !== 'chromium')('dropped content is cleaned as pasted content is, and what one sees is what is sent', async () => {
    await open('<p>Hello world</p>');
    const box = (await area().getByText('Hello world').boundingBox())!;
    const pointer = await ctx.newCDPSession(page);
    const drop = async (html: string, text: string) => {
      const data = { items: [{ mimeType: 'text/html', data: html }, { mimeType: 'text/plain', data: text }].filter((item) => item.data), dragOperationsMask: 1 };
      for (const kind of ['dragEnter', 'dragOver', 'drop'] as const) await pointer.send('Input.dispatchDragEvent', { type: kind, x: box.x + 1, y: box.y + box.height / 2, data });
    };
    await drop('<p style="position:fixed;inset:0">Notice</p><p>Our logo: <img src="data:," alt="Logo"><iframe src="about:blank"></iframe>!</p>', 'Notice');
    expect(await value()).toBe('<p>Notice</p><p>Our logo: !Hello world</p>');
    await drop('<img src="data:," alt="Logo">', '');
    expect(await value()).toBe('<p>Notice</p><p>Our logo: !Hello world</p>');
    // A drag of its own text that the app cut short with a new value is over: the next drop is somebody else's again.
    await area().evaluate((el) => {
      el.dispatchEvent(new DragEvent('dragstart', { bubbles: true }));
      el.closest('pm-editor')!.value = '<p>New</p>';
    });
    await drop('<p style="position:fixed">Dropped</p><p>text </p>', 'Dropped');
    expect(await value()).toBe('<p>Dropped</p><p>textNew</p>');
    await pointer.detach();
  });

  // The test driver starts no drag of selected text in Firefox.
  test.skipIf(BROWSER === 'firefox')('the editor\'s own text is moved by dragging it, not copied', async () => {
    await open('<p>One two</p><p>Three</p>');
    await listen();
    await area().getByText('One two').dblclick({ position: { x: 5, y: 5 } });
    const from = (await area().getByText('One two').boundingBox())!, to = (await area().getByText('Three').boundingBox())!;
    await page.mouse.move(from.x + 5, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + 200, to.y + to.height / 2, { steps: 5 });
    await page.mouse.up();
    await eventually(async () => expect(((await value()).match(/One/g) ?? []).length).toBe(1));
    expect((await value()).replace(/ +/g, ' ')).toMatch(/^<p> ?two<\/p><p>Three ?One<\/p>$/);
    // One change: the app hears of it once, and one step back brings the word and its selection back.
    expect(await heard()).toHaveLength(1);
    await keys('ControlOrMeta+z');
    expect(await value()).toBe('<p>One two</p><p>Three</p>');
    expect((await page.evaluate(() => getSelection()!.toString())).trim()).toBe('One');
  });

  test('inside a shadow root a list, undo and a link are at the caret and the selection, too', async () => {
    await mount('<section></section>');
    await page.locator('section').evaluate((el) => { el.attachShadow({ mode: 'open' }).innerHTML = '<pm-editor label="Notes" value="<p>One</p><p>Two</p>"></pm-editor>'; });
    await goTo('Two');
    await press('Bulleted list');
    await type('!');
    await keys('Enter');
    await type('Three');
    await keys('ControlOrMeta+z');
    await type('Four');
    expect(await value()).toBe('<p>One</p><ul><li>Two!</li><li>Four</li></ul>');
    await keys('Shift+Home', 'ControlOrMeta+k');
    await type('example.com');
    await keys('Enter');
    expect(await value()).toBe('<p>One</p><ul><li>Two!</li><li><a href="https://example.com" rel="noopener noreferrer">Four</a></li></ul>');
  });

  test('a copied editor holds the text once, without the words of its own box', async () => {
    await mount('<pm-editor label="Notes" hint="Help"><p>Kept</p></pm-editor>');
    expect(await page.evaluate(() => {
      const editor = document.querySelector('pm-editor')!;
      const copy = editor.cloneNode(true) as typeof editor;
      editor.after(copy);
      const page = document.createElement('template');
      page.innerHTML = editor.outerHTML;
      copy.after(page.content);
      return [...document.querySelectorAll('pm-editor')].map((el) => [el.value, el.querySelectorAll('.pm-editor-area').length]);
    })).toEqual([['<p>Kept</p>', 1], ['<p>Kept</p>', 1], ['<p>Kept</p>', 1]]);
  });

  test('a text that the browser kept for the Back button is taken back', async () => {
    await open('<p>start</p>');
    await area().evaluate((el) => { const editor = el.closest('pm-editor')!; editor.formStateRestoreCallback('<p>start and more</p>'); });
    expect(await sent()).toBe('<p>start and more</p>');
  });
});

test('no console or page errors', () => { expect(errors).toEqual([]); });

type TranslationWindow = Window & { Prismora: { provideMessages: typeof provideMessages; toast: typeof toast } };

describe('localised controls', () => {
  const choices = `<option value="ar" lang="ar" dir="rtl" data-keywords="Arabic">العربية</option>
    <option value="fr-CA" lang="fr-CA" dir="ltr" data-keywords="French Canada">Français (Canada)</option>
    ${Array.from({ length: 24 }, (_, n) => `<option value="x${n}">${n} ${'Long name '.repeat(12)}</option>`).join('')}`;
  async function setup(p: Page) {
    await p.evaluate((packs) => {
      document.documentElement.lang = 'ar';
      document.documentElement.dir = 'rtl';
      (window as unknown as TranslationWindow).Prismora.provideMessages(document, packs);
    }, { ar, fr });
  }

  test('a reused toast keeps its language and survives a cancelled swipe and an old dismiss', async () => {
    await setup(page);
    const initial = await page.evaluate(async () => {
      const { toast } = (window as unknown as TranslationWindow).Prismora;
      const options = { id: 'status', duration: 0 };
      const old = toast({ ...options, title: 'First' });
      await old();
      toast({ ...options, title: 'Saved' });
      await old();
      const el = document.querySelector<HTMLElement>('.pm-toast')!;
      const pointer = (type: string, clientX: number) => el.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX }));
      pointer('pointerdown', 10);
      pointer('pointermove', 130);
      const swiping = el.hasAttribute('data-swiping');
      pointer('pointercancel', 130);
      const close = el.querySelector('.pm-toast-close')?.getAttribute('aria-label');
      document.documentElement.lang = 'fr';
      return { close, swiping, reset: !el.hasAttribute('data-swiping') && !el.style.translate && !el.style.opacity };
    });
    expect(initial).toEqual({ close: ar.Close, swiping: true, reset: true });
    await page.getByRole('button', { name: fr.Close, exact: true }).click();
    await page.locator('.pm-toast').waitFor({ state: 'detached' });
  });

  test('both tables follow the inherited language for numbers and dates and respect an explicit locale', async () => {
    const data = `columns='[{"key":"n","type":"number","label":"N"},{"key":"d","type":"date","label":"D"}]'
      rows='[{"id":1,"n":1234.5,"d":"2026-12-19T12:00:00Z"}]'`;
    await mount(`<section lang="fr"><pm-table ${data}></pm-table><pm-data-table ${data}></pm-data-table></section>`);
    const check = async (lang: string) => {
      const expected = await page.evaluate(tag => [
        new Intl.NumberFormat(tag).format(1234.5),
        new Intl.DateTimeFormat(tag, { dateStyle: 'medium' }).format(new Date('2026-12-19T12:00:00Z')),
      ], lang);
      await eventually(async () => {
        for (const name of ['pm-table', 'pm-data-table']) {
          const values = await page.locator(`${name} tbody td`).allTextContents();
          expect(values.map(value => value.trim())).toEqual(expected);
        }
      });
    };
    await check('fr');
    await page.locator('section').evaluate(el => { el.setAttribute('lang', 'ar-EG'); el.setAttribute('dir', 'rtl'); });
    await check('ar-EG');
    await page.locator('section > *').evaluateAll(nodes => nodes.forEach(el => el.setAttribute('locale', 'de')));
    await check('de');
    await page.locator('section > *').evaluateAll(nodes => nodes.forEach(el => el.setAttribute('locale', 'not_valid')));
    await check('ar-EG');
  });

  test('a chart names the sum of a donut and its second axis in the language of the page', async () => {
    await setup(page);
    await mount(`<pm-chart type="donut" label="Visits" values="3,4"></pm-chart>
      <pm-chart type="combo" label="Orders" series='[{"name":"Orders","values":[300]},{"name":"Rate","values":[3]}]'></pm-chart>`);
    const check = (pack: typeof fr | typeof ar) => eventually(async () => {
      const words = await page.locator('pm-chart').evaluateAll((charts) => charts.map(({ shadowRoot }) => shadowRoot!.querySelector('.pm-chart-total + text, .pm-chart-legend li:nth-child(2)')?.textContent?.trim()));
      expect(words).toEqual([pack.Total, pack['{name} (right axis)'].replaceAll('{name}', 'Rate')]);
    });
    await check(ar);
    await page.evaluate(() => { document.documentElement.lang = 'fr'; document.documentElement.dir = 'ltr'; });
    await check(fr);
  });

  test('what an AI answer says besides the model\'s words is in the language of the page', async () => {
    await setup(page);
    await mount('<pm-ai-response></pm-ai-response>');
    const words = (value: string, streaming = false) => page.locator('pm-ai-response').evaluate(async (el, { value, streaming }) => {
      Object.assign(el, { value, streaming });
      await (el as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
      return [...el.querySelectorAll('.pm-ai-tasks input, .pm-scroll-x, pm-steps, [role="group"].pm-cluster, form pm-button, .pm-ai-pending')].map((part) => part.getAttribute('aria-label') ?? part.getAttribute('label') ?? part.textContent);
    }, { value, streaming });
    const ui = JSON.stringify([{ type: 'steps', items: [{ label: '1' }] }, { type: 'suggestions', items: ['?'] }, { type: 'form', action: 'save', children: [{ type: 'input', name: 'a', label: 'A' }] }]);
    const check = async (pack: typeof fr | typeof ar) => {
      expect(await words(`- [x] 1\n- [ ] 2\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\n\`\`\`ui\n${ui}\n\`\`\``)).toEqual([pack.Done, pack['To do'], `${pack.Table}: A, B`, pack.Steps, pack['Suggested replies'], pack.Send]);
      expect(await words('```ui\n[{"type":', true)).toEqual([pack.Preparing]);
      await words('');
    };
    await check(ar);
    await page.evaluate(() => { document.documentElement.lang = 'fr'; document.documentElement.dir = 'ltr'; });
    await check(fr);
  });

  test('providers validate before installation, preserve unknown characters and resolve regional fallbacks', async () => {
    await mount('<div lang="zh-Hant-HK"><pm-copy-button></pm-copy-button></div>');
    const result = await page.evaluate(async () => {
      const { provideMessages } = (window as unknown as TranslationWindow).Prismora;
      const el = document.querySelector('pm-copy-button')!;
      const errors: string[] = [];
      for (const invalid of [
        { not_a_locale: {} }, { fr: {}, FR: {} }, { fr: { Copy: ' ' } }, { fr: { 'Filter {label}': 'Filtrer {name}' } },
      ]) {
        try { provideMessages(document, invalid); } catch (error) { errors.push(error instanceof Error ? error.name : 'unknown'); }
      }
      const read = async () => {
        await el.updateComplete;
        return el.shadowRoot?.querySelector('button')?.getAttribute('aria-label');
      };
      const off = provideMessages(document, { zh: { Copy: 'simpler' }, 'zh-Hant': { Copy: '複製' } });
      const scoped = await read();
      const reset = provideMessages(el, { '*': { Copy: '<b>$&</b>' } });
      const local = await read();
      reset(); reset();
      const restored = await read();
      off();
      return { errors, scoped, local, restored, fallback: await read() };
    });
    expect(result).toEqual({ errors: ['RangeError', 'RangeError', 'TypeError', 'TypeError'], scoped: '複製', local: '<b>$&</b>', restored: '複製', fallback: 'Copy' });
  });

  test('a language pack of 0.16 says what is empty in the words it has, until it has the new phrase', async () => {
    await mount('<div lang="de"><pm-virtual-list label="Log" height="4rem"></pm-virtual-list></div>');
    const said = await page.evaluate(async () => {
      const { provideMessages } = (window as unknown as TranslationWindow).Prismora;
      const list = document.querySelector('pm-virtual-list')!;
      const words: (string | undefined)[] = [];
      for (const de of [{ 'Nothing to show': 'Nichts zu zeigen' }, { 'No results': 'Keine Ergebnisse' }, { 'Nothing to show': 'Nichts zu zeigen', 'Nothing here': 'Nichts hier' }, {}]) {
        const off = provideMessages(document, { de });
        await list.updateComplete;
        words.push(list.shadowRoot?.querySelector('.pm-vlist-empty')?.textContent?.trim());
        off();
      }
      return words;
    });
    expect(said).toEqual(['Nichts zu zeigen', 'Keine Ergebnisse', 'Nichts hier', 'Nothing here']);
  });

  test('validation and rejected uploads retranslate, caller text and user files stay separate', async () => {
    await setup(page);
    await mount(`<pm-form><form><pm-input required name="field" label="My field"></pm-input>
      <pm-rating name="rating" required></pm-rating><pm-input error="Server supplied"></pm-input>
      <pm-file-upload accept=".png"></pm-file-upload><pm-editor maxlength="3" value="<p>Too long</p>"></pm-editor><button>Submit</button></form></pm-form>`);
    await page.locator('form > button').click();
    await page.locator('pm-file-upload input[type=file]').first().setInputFiles({ name: 'x$&.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
    const check = async (pack: typeof fr | typeof ar) => {
      expect(await page.locator('pm-rating [part=error]').textContent()).toBe(pack['Please choose a rating.']);
      expect(await page.locator('pm-input [part=error]').first().textContent()).toBe(pack['Please fill in this field.']);
      expect(await page.locator('pm-input [part=error]').last().textContent()).toBe('Server supplied');
      expect(await page.locator('pm-file-upload [part=error]').innerText()).toContain(pack['{name}: file type not allowed'].replace('{name}', () => 'x$&.txt'));
      expect(await page.locator('pm-editor .pm-error').last().textContent()).toBe(pack['Please shorten this text to {max} characters or fewer (now {n}).'].replaceAll('{max}', '3').replaceAll('{n}', '8'));
      expect(await page.locator('.pm-form-summary').textContent()).toContain(pack['Please choose a rating.']);
    };
    await eventually(() => check(ar));
    await page.evaluate(() => { document.documentElement.lang = 'fr'; document.documentElement.dir = 'ltr'; });
    await eventually(() => check(fr));
  });

  test('an open editor keeps its tools, caret and original content while toolbar language changes', async () => {
    await setup(page);
    await mount('<pm-editor><p>Text one</p></pm-editor><pm-block-editor stats><p>Text two</p></pm-block-editor>');
    const bold = page.locator('pm-editor [data-tool=bold]');
    const block = page.locator('pm-block-editor .pm-be-toolbar [data-cmd="mark:bold"]');
    expect(await bold.getAttribute('aria-label')).toBe(ar.Bold);
    expect(await block.getAttribute('aria-label')).toBe(ar.Bold);
    const content = page.locator('.pm-be-doc');
    await content.focus();
    await content.evaluate(el => {
      const node = el.querySelector('p')?.firstChild;
      if (node) window.getSelection()?.setBaseAndExtent(node, 1, node, 4);
      document.documentElement.lang = 'fr';
      document.documentElement.dir = 'ltr';
    });
    await eventually(async () => {
      expect(await bold.getAttribute('aria-label')).toBe(fr.Bold);
      expect(await block.getAttribute('aria-label')).toBe(fr.Bold);
    });
    expect(await content.evaluate(el => [el.matches(':focus'), window.getSelection()?.toString(), el.textContent?.trim()])).toEqual([true, 'ext', 'Text two']);
  });

  test('retained controls follow document, subtree and instance changes without losing input or open state', async () => {
    await setup(page);
    await mount(`<pm-copy-button id="copy" value="test"></pm-copy-button>
      <div lang="fr" dir="ltr"><pm-copy-button id="nested"></pm-copy-button>
      <pm-copy-button id="own" label="Custom"></pm-copy-button></div>
      <pm-calendar value="2026-02-12"></pm-calendar><pm-format-number value="123456.7"></pm-format-number>
      <pm-dialog heading="Settings" open><pm-input label="Field" value="abcd"></pm-input></pm-dialog>`);
    const close = page.locator('pm-dialog [part=close]');
    const title = page.locator('.pm-calendar-title').first();
    await close.waitFor();
    expect(await close.getAttribute('aria-label')).toBe(ar.Close);
    expect(await title.getAttribute('aria-label')).toContain('اختر الشهر والسنة');
    expect(await page.locator('#copy button').getAttribute('aria-label')).toBe(ar.Copy);
    expect(await page.locator('#nested button').getAttribute('aria-label')).toBe(fr.Copy);
    expect(await page.locator('#own button').getAttribute('aria-label')).toBe('Custom');
    const input = page.locator('pm-input input');
    await input.focus();
    await input.evaluate((el: HTMLInputElement) => el.setSelectionRange(1, 3));
    await page.evaluate(() => { document.documentElement.lang = 'fr'; document.documentElement.dir = 'ltr'; });
    await eventually(async () => {
      expect(await title.getAttribute('aria-label')).toContain('février');
      expect(await title.getAttribute('aria-label')).toContain('choisir le mois');
      expect(await close.getAttribute('aria-label')).toBe(fr.Close);
      expect(await page.locator('pm-format-number .pm-visually-hidden').textContent()).toBe(await page.evaluate(() => new Intl.NumberFormat('fr').format(123456.7)));
    });
    expect(await page.locator('pm-dialog dialog').evaluate(el => el.hasAttribute('open'))).toBe(true);
    expect(await input.evaluate((el: HTMLInputElement) => [el.matches(':focus'), el.value, el.selectionStart, el.selectionEnd])).toEqual([true, 'abcd', 1, 3]);
    expect(await page.locator('pm-calendar').getAttribute('value')).toBe('2026-02-12');
    expect(await page.locator('#copy').evaluate(async el => {
      const { provideMessages } = (window as unknown as TranslationWindow).Prismora;
      const off = provideMessages(el, { fr: { Copy: 'Dupliquer' } });
      const read = async () => { await (el as HTMLElement & { updateComplete: Promise<boolean> }).updateComplete; return el.shadowRoot?.querySelector('button')?.getAttribute('aria-label'); };
      const local = await read();
      off();
      return [local, await read()];
    })).toEqual(['Dupliquer', fr.Copy]);
  });

  test('native select and combobox preserve option direction and language, aliases and tags', async () => {
    await setup(page);
    await mount(`<pm-select label="اللغة" value="ar">${choices}</pm-select>
      <pm-combobox label="اللغة" value="ar">${choices}</pm-combobox>`);
    const meta = (node: Locator) => node.evaluate((el: HTMLElement) => [el.lang, el.dir]);
    expect(await meta(page.locator('pm-select select option').first())).toEqual(['ar', 'rtl']);
    expect(await meta(page.locator('pm-select select'))).toEqual(['ar', 'rtl']);
    const input = page.locator('pm-combobox input');
    expect(await meta(input)).toEqual(['ar', 'rtl']);
    await input.fill('French');
    const result = page.locator('pm-combobox [role=option]');
    await eventually(async () => expect(await result.count()).toBe(1));
    expect(await meta(result)).toEqual(['fr-CA', 'ltr']);
    await input.fill('fr-ca');
    await result.first().click();
    expect(await input.inputValue()).toBe('Français (Canada)');
    expect(await meta(input)).toEqual(['fr-CA', 'ltr']);
    await page.locator('pm-select select').selectOption('fr-CA');
    await updated(page);
    expect(await meta(page.locator('pm-select select'))).toEqual(['fr-CA', 'ltr']);
  });

  test('touch sheet translates search and status, keeps the query and restores focus on Escape', async () => {
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    try {
      const p = await phone.newPage();
      p.setDefaultTimeout(8000);
      await p.goto(url);
      await p.waitForFunction(() => !!customElements.get('pm-select'));
      await setup(p);
      await p.evaluate((markup) => {
        document.documentElement.setAttribute('mobile','');
        const t = document.createElement('template');
        t.innerHTML = markup;
        document.getElementById('stage')?.replaceChildren(t.content);
      }, `<pm-select mobile label="اللغة" value="ar">${choices}</pm-select>`);
      const trigger = p.locator('pm-select [data-trigger]');
      await trigger.click();
      const search = p.locator('pm-select input[role=combobox]');
      await search.waitFor();
      expect(await search.getAttribute('placeholder')).toBe(ar['Search…']);
      expect(await search.getAttribute('aria-label')).toBe('البحث في اللغة');
      await search.fill('xyz-none');
      const status = p.locator('pm-select [role=status]');
      await eventually(async () => expect(await status.textContent()).toBe(ar['No results']));
      await p.evaluate(() => { document.documentElement.lang = 'fr'; document.documentElement.dir = 'ltr'; });
      await eventually(async () => expect(await status.textContent()).toBe(fr['No results']));
      expect(await search.inputValue()).toBe('xyz-none');
      await search.fill('french');
      const found = p.locator('pm-select [role=option]');
      await eventually(async () => expect(await found.count()).toBe(1));
      expect(await found.getAttribute('lang')).toBe('fr-CA');
      await search.press('Escape');
      await eventually(async () => expect(await trigger.evaluate(el => el.matches(':focus'))).toBe(true));
      expect(await trigger.textContent()).toBe('العربية');
      expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    } finally { await phone.close(); }
  });
});

test('moving an open date or time picker reattaches its popup without reopening it', async () => {
  await page.setViewportSize({ width: 1200, height: 850 });
  for (const tag of ['pm-date-picker', 'pm-time-picker']) {
    await mount(`<div style="width:260px"><${tag} label="When"></${tag}></div>`);
    const result = await page.locator(tag).evaluate(async (host) => {
      const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      let opened = 0;
      host.addEventListener('pm-open', () => opened++);
      host.setAttribute('open', '');
      await frame();
      const popup = host.shadowRoot!.querySelector<HTMLElement>('.popup')!;
      const left = popup.getBoundingClientRect().left;
      const parent = host.parentElement!;
      // A browser may fire focusout during removal. Exercise the queued blur even on engines that omit it.
      popup.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      host.remove();
      parent.style.marginLeft = '250px';
      parent.append(host);
      await frame();
      await frame();
      const distance = popup.getBoundingClientRect().left - left;
      const attached = popup.matches(':popover-open');
      popup.tabIndex = parent.tabIndex = -1;
      popup.focus();
      parent.focus();
      await frame();
      const closed = !host.hasAttribute('open');
      return { distance, opened, attached, closed };
    });
    expect(result.attached).toBe(true);
    expect(result.distance).toBeGreaterThan(200);
    expect(result.opened).toBe(1);
    expect(result.closed).toBe(true);
  }
});
