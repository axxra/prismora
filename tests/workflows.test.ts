/**
 * Pieces used together, in a real browser (standalone build + prismora.css): a form helper and the form an app
 * swaps under it, server errors and the next save, a fieldset and the controls in it, a wizard and an open list,
 * the theme runtime and the page it was written for. Each test starts from an empty page and writes its own markup,
 * so one cannot lean on what another left behind. Runs in Chrome, Firefox and WebKit.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import { type Browser, type BrowserContext, type Page } from 'playwright-core';
import { MANIFEST } from '../packages/elements/src/manifest';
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

test('no console or page errors', () => { expect(errors).toEqual([]); });
