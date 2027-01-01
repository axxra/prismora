/**
 * One rule for every control with a list of options (packages/elements/src/choices.ts), in a real browser: the value
 * is held as the app or the person set it, and the options there are now decide what is shown and sent. A table of
 * the controls, and what happens to their options: none for a moment, a list without the value, ids that are numbers,
 * markup that is still arriving, `required`, `form.reset()`. The form's data is read in each step. Runs in Chrome,
 * Firefox and WebKit.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, BrowserContext, Locator, Page } from 'playwright-core';
import { launch, serve, tap, updated } from './serve';

setDefaultTimeout(30_000);
const ROOT = join(import.meta.dir, '..');

interface Item { value: string | number; label?: string; disabled?: boolean }
const A: Item = { value: 'a', label: 'Alpha' };
const B: Item = { value: 'b', label: 'Beta' };
const C: Item = { value: 'c', label: 'Gamma' };
const ALL = [A, B, C];

interface Control {
  tag: string;
  /** What makes this row of the table another one than the tag alone. */
  attrs?: 'multiple';
  /** The tag of one option when options are children; without it they are data (the `options` property). */
  child?: string;
  /** Holds several values at once. */
  many?: boolean;
  /** Choose the option with this label, as a person does. */
  choose(el: Locator, label: string): Promise<void>;
}

const inList = async (el: Locator, label: string) => {
  await el.locator('button[role="combobox"]').click();
  await el.locator('.pm-option', { hasText: label }).click();
};
const inCombobox = async (el: Locator, label: string) => {
  await el.locator('input').click();
  await el.locator('[role="option"]', { hasText: label }).click();
};
const native = async (el: Locator, label: string) => { await el.locator('select').selectOption({ label }); };
const inGroup = (el: Locator, label: string) => el.locator('label', { hasText: label }).click();

const CONTROLS: Control[] = [
  { tag: 'pm-select', child: 'option', choose: native },
  { tag: 'pm-select', choose: native },
  { tag: 'pm-radio-group', child: 'pm-radio', choose: inGroup },
  { tag: 'pm-checkbox-group', child: 'pm-choice', many: true, choose: inGroup },
  { tag: 'pm-segmented', child: 'pm-segment', choose: (el, label) => el.locator('pm-segment', { hasText: label }).click() },
  { tag: 'pm-toggle-group', child: 'pm-toggle', choose: (el, label) => el.locator('pm-toggle', { hasText: label }).click() },
  { tag: 'pm-toggle-group', attrs: 'multiple', child: 'pm-toggle', many: true, choose: (el, label) => el.locator('pm-toggle', { hasText: label }).click() },
  { tag: 'pm-transfer', many: true, choose: (el, label) => el.locator('#lb-source .pm-option', { hasText: label }).dblclick() },
  { tag: 'pm-cascader', choose: inList },
  { tag: 'pm-tree-select', choose: inList },
  { tag: 'pm-tree-select', attrs: 'multiple', many: true, choose: inList },
  { tag: 'pm-combobox', child: 'option', choose: inCombobox },
  { tag: 'pm-combobox', choose: inCombobox },
  { tag: 'pm-combobox', attrs: 'multiple', many: true, choose: inCombobox },
];
const nameOf = (c: Control) => `${c.tag}${c.attrs ? ` ${c.attrs}` : ''}${c.child ? '' : ' (options as data)'}`;
/** The controls whose options are data. */
const DATA = CONTROLS.filter((c) => !c.child);

/** A control with options, as the page sees it. */
type Choice = HTMLElement & { value?: unknown; values?: string[]; multiple?: boolean; options?: unknown; checkValidity(): boolean };

let browser: Browser;
let server: ReturnType<typeof serve>;
let ctx: BrowserContext;
let page: Page;
let url = '';
const errors: string[] = [];

beforeAll(async () => {
  server = serve(ROOT);
  url = `http://localhost:${server.port}/tests/fixtures/workflows.html`;
  browser = await launch();
  ctx = await browser.newContext({ viewport: { width: 1000, height: 800 } });
  page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });
beforeEach(async () => {
  errors.length = 0;
  await page.goto('about:blank');
  await page.goto(url);
  await page.waitForFunction(() => !!customElements.get('pm-select') && !!customElements.get('pm-transfer'));
});

/** Markup in a form of its own; `options` go to the control as data before its first draw. */
async function mount(html: string, options?: unknown[]): Promise<void> {
  await page.evaluate(([html, options]) => {
    const tpl = document.createElement('template');
    tpl.innerHTML = `<form>${html}</form>`;
    const form = tpl.content.querySelector('form')!;
    const heard: string[] = [];
    (window as unknown as { heard: string[] }).heard = heard;
    for (const type of ['pm-input', 'pm-change']) form.addEventListener(type, () => heard.push(type));
    document.getElementById('stage')!.replaceChildren(tpl.content);
    if (options) document.querySelector<Choice>('#stage [name="f"]')!.options = options;
  }, [html, options] as const);
  await updated(page.locator('#stage'));
}
const children = (c: Control, items: Item[]) => items.map((o) => `<${c.child} value="${o.value}"${o.disabled ? ' disabled' : ''}>${o.label}</${c.child}>`).join('');
const markup = (c: Control, items: Item[], attrs: string) => `<${c.tag} name="f" label="F" ${c.attrs ?? ''} ${attrs}>${c.child ? children(c, items) : ''}</${c.tag}>`;
const mountControl = (c: Control, items: Item[], attrs = '') => mount(markup(c, items, attrs), c.child ? undefined : items);

// The host alone: a locator looks into shadow roots too, where a select has the same name.
const control = () => page.locator('#stage form > :first-child');
/** The app gives the control another list, all at once. */
async function offer(c: Control, items: Item[]): Promise<void> {
  await control().evaluate((el, [html, items]) => {
    if (items) (el as Choice).options = items;
    else {
      const tpl = document.createElement('template');
      tpl.innerHTML = html;
      el.replaceChildren(tpl.content);
    }
  }, [c.child ? children(c, items) : '', c.child ? null : items] as const);
  await updated(control());
}
const setValue = async (value: unknown) => { await control().evaluate((el, value) => { (el as Choice).value = value; }, value); await updated(control()); };
const reset = async () => { await page.evaluate(() => document.querySelector<HTMLFormElement>('#stage form')!.reset()); };

/** What the control shows as chosen (the labels on screen), holds, sends and says of itself, and the events so far. */
const state = () => page.evaluate(() => {
  const el = document.querySelector<Choice>('#stage [name="f"]')!;
  const root = el.shadowRoot!;
  const texts = (list: Iterable<Element>) => [...list].map((e) => (e.textContent ?? '').trim());
  const group = () => texts([...root.querySelectorAll('input')].filter((i) => i.checked).map((i) => i.closest('label')!));
  const picker = () => texts(root.querySelectorAll('.pm-picker-value:not([data-placeholder])'));
  const shown: Record<string, () => string[]> = {
    'pm-select': () => texts(root.querySelector('select')?.selectedOptions ?? root.querySelectorAll('[data-trigger]:not([data-empty]) > span')),
    'pm-radio-group': group,
    'pm-checkbox-group': group,
    'pm-segmented': () => texts(el.querySelectorAll('[aria-checked="true"]')),
    'pm-toggle-group': () => texts(el.querySelectorAll('[aria-pressed="true"]')),
    'pm-transfer': () => texts(root.querySelectorAll('[data-side="target"] .pm-option-label')),
    'pm-cascader': picker,
    'pm-tree-select': picker,
    'pm-combobox': () => (el.multiple ? texts(root.querySelectorAll('[part="tag"] bdi')) : [root.querySelector('input')!.value].filter(Boolean)),
  };
  return {
    shown: shown[el.localName]!(),
    held: el.values ?? [String(el.value ?? '')],
    sent: new FormData(document.querySelector<HTMLFormElement>('#stage form')!).getAll('f').map(String),
    valid: el.checkValidity(),
    events: (window as unknown as { heard: string[] }).heard.filter((type) => type === 'pm-change').length,
  };
});

const BETA = { shown: ['Beta'], held: ['b'], sent: ['b'], valid: true, events: 0 };
/** Held, and not among the options: an empty field, nothing sent, missing in a required field. */
const HIDDEN = { shown: [], held: ['b'], sent: [], valid: false, events: 0 };

describe('the options change and the choice is kept', () => {
  for (const c of CONTROLS) {
    test(`${nameOf(c)}: no options for a moment, a list without the choice, a list with it`, async () => {
      await mountControl(c, ALL, 'value="b" required');
      expect(await state()).toEqual(BETA);
      await offer(c, []);
      expect(await state()).toEqual(HIDDEN);
      await offer(c, ALL);
      expect(await state()).toEqual(BETA);
      await offer(c, [A, C]);
      expect(await state()).toEqual(HIDDEN);
      await offer(c, [C, B, A]);
      expect(await state()).toEqual(BETA);
      expect(errors).toEqual([]);
    });

    test(`${nameOf(c)}: options that come after the value, and what a person chose`, async () => {
      await mountControl(c, [], 'value="b" required');
      expect(await state()).toEqual(HIDDEN);
      await offer(c, ALL);
      expect(await state()).toEqual(BETA);
      await mountControl(c, ALL);
      await c.choose(control(), 'Gamma');
      const chosen = await state();
      expect(chosen).toEqual({ shown: ['Gamma'], held: ['c'], sent: ['c'], valid: true, events: 1 });
      await offer(c, []);
      expect(await state()).toMatchObject({ shown: [], held: ['c'], sent: [], events: 1 });
      await offer(c, ALL);
      expect(await state()).toEqual(chosen);
    });

    test(`${nameOf(c)}: the next choice of a person ${c.many ? 'keeps' : 'replaces'} a value that is not offered`, async () => {
      // A group lists its values in the order of its options, a list of tags in the order they were chosen.
      const sorted = async () => { const now = await state(); return { ...now, held: now.held.toSorted(), sent: now.sent.toSorted() }; };
      await mountControl(c, [A, C], 'value="b" required');
      expect(await state()).toEqual(HIDDEN);
      await c.choose(control(), 'Gamma');
      const held = c.many ? ['b', 'c'] : ['c'];
      expect(await sorted()).toEqual({ shown: ['Gamma'], held, sent: ['c'], valid: true, events: 1 });
      await offer(c, ALL);
      expect(await sorted()).toMatchObject({ held, sent: held, valid: true, events: 1 });
    });

    test(`${nameOf(c)}: form.reset() goes back to the value of the markup, offered or not`, async () => {
      await mountControl(c, ALL, 'value="b" required');
      await c.choose(control(), 'Gamma');
      await reset();
      expect(await state()).toEqual({ ...BETA, events: 1 });
      await offer(c, [A, C]);
      await reset();
      expect(await state()).toEqual({ ...HIDDEN, events: 1 });
      await offer(c, ALL);
      expect(await state()).toEqual({ ...BETA, events: 1 });
    });

    test(`${nameOf(c)}: ids that are numbers`, async () => {
      const ids: Item[] = [{ value: 1, label: 'One' }, { value: 2, label: 'Two' }, { value: 0, label: 'None' }];
      await mountControl(c, ids, 'value="2" required');
      const two = { shown: ['Two'], held: ['2'], sent: ['2'], valid: true, events: 0 };
      expect(await state()).toEqual(two);
      await setValue(1);
      expect(await state()).toEqual({ ...two, shown: ['One'], held: ['1'], sent: ['1'] });
      await setValue(0);
      expect(await state()).toEqual({ ...two, shown: ['None'], held: ['0'], sent: ['0'] });
      await c.choose(control(), 'Two');
      expect(await state()).toMatchObject({ shown: c.tag === 'pm-tree-select' && c.many ? ['None and 1 more'] : c.many ? expect.arrayContaining(['Two', 'None']) : ['Two'], valid: true, events: 1 });
      // A framework sets the value before the control is in the page.
      await control().evaluate((el) => {
        const next = el.cloneNode(true) as Choice;
        next.removeAttribute('value');
        if ('options' in el) next.options = el.options;
        next.value = 0;
        el.replaceWith(next);
      });
      await updated(control());
      expect(await state()).toEqual({ shown: ['None'], held: ['0'], sent: ['0'], valid: true, events: 1 });
      expect(errors).toEqual([]);
    });
  }

  for (const c of CONTROLS.filter((c) => !c.many)) {
    test(`${nameOf(c)}: one value that has a comma is not a list`, async () => {
      const place = { value: 'Portland, OR', label: 'Portland' };
      await mountControl(c, [A, place], `value="${place.value}" required`);
      expect(await state()).toEqual({ shown: ['Portland'], held: [place.value], sent: [place.value], valid: true, events: 0 });
    });
  }

  for (const c of DATA) {
    test(`${nameOf(c)}: plain strings and numbers are options, and no options yet is an empty list`, async () => {
      await mount(markup(c, [], 'value="Green" required'), ['Red', 'Green', 7]);
      expect(await state()).toMatchObject({ shown: ['Green'], sent: ['Green'], valid: true });
      await setValue('7');
      expect(await state()).toMatchObject({ shown: ['7'], sent: ['7'], valid: true });
      await control().evaluate((el) => { (el as Choice).options = undefined; });
      await updated(control());
      expect(await state()).toMatchObject({ shown: [], held: ['7'], sent: [], valid: false });
      expect(errors).toEqual([]);
    });
  }
});

describe('markup that is still arriving', () => {
  /** Sends the rest of the page that is loading, a piece at a time; `null` ends it. */
  let send: (html: string | null) => void = () => {};
  let stream: ReturnType<typeof Bun.serve>;
  beforeAll(() => {
    const bytes = new TextEncoder();
    stream = Bun.serve({
      port: 0,
      fetch(req) {
        const { pathname } = new URL(req.url);
        if (pathname === '/elements.js') return new Response(Bun.file(join(ROOT, 'packages/elements/dist/prismora.standalone.js')));
        // Firefox and WebKit ask for an icon as well, which must not take the page's place.
        if (pathname !== '/') return new Response(null, { status: 404 });
        // The script runs before the body is read. The comment fills the first packet: browsers start to parse after
        // about a kilobyte.
        const head = `<!doctype html><html lang="en"><title>Stream</title><script src="/elements.js"></script><!--${' '.repeat(2048)}--><body><div id="stage"><form>`;
        return new Response(new ReadableStream<Uint8Array>({
          start(out) {
            send = (html) => { if (html === null) out.close(); else out.enqueue(bytes.encode(html)); };
            send(head);
          },
        }), { headers: { 'content-type': 'text/html' } });
      },
    });
  });
  afterAll(() => stream.stop(true));

  const OPTIONS = JSON.stringify(ALL);
  const PARTS = [
    ...CONTROLS.filter((c) => c.child).map((c) => markup(c, ALL, 'value="b"')),
    `<pm-select name="f" label="F"><optgroup label="G"><option value="a">Alpha</option></optgroup><option value="b" selected>Beta</option></pm-select>`,
    `<pm-select name="f" label="F"><option value="" disabled selected>Choose</option>${children(CONTROLS[0]!, ALL)}</pm-select>`,
    ...['pm-select', 'pm-transfer', 'pm-cascader', 'pm-tree-select'].map((tag) => `<${tag} name="f" label="F" value="b" options='${OPTIONS}'></${tag}>`),
  ].map((html, i) => html.replace('name="f"', `name="f${i}"`));
  const sent = () => page.evaluate(() => [...new FormData(document.querySelector<HTMLFormElement>('#stage form')!)].map(([name, value]) => `${name}=${String(value)}`));

  test('the elements are already defined and read the same as when they come last', async () => {
    await mount(PARTS.join(''));
    const upgraded = await sent();
    expect(upgraded).toEqual(PARTS.flatMap((html, i) => (html.includes('disabled selected') ? [] : [`f${i}=b`])));

    await page.goto(`http://localhost:${stream.port}/`, { waitUntil: 'commit' });
    // One element at a time, each parsed and drawn before the next is sent. (Polled: a page that is still loading may
    // draw no frames.)
    for (const [i, piece] of PARTS.join('').split(/(?=<[^/])/).entries()) {
      await page.waitForFunction((n) => document.querySelectorAll('#stage form *').length === n && !!customElements.get('pm-tree-select'), i, { polling: 10 });
      send(piece);
    }
    send(null);
    await page.waitForLoadState();
    await updated(page.locator('#stage'));
    expect(await sent()).toEqual(upgraded);
  });
});

describe('pm-select picks its default as a native select does', () => {
  const select = CONTROLS[0]!;
  const shows = async () => { const { shown, held, sent, valid } = await state(); return { shown: shown[0] ?? null, held: held[0], sent, valid }; };
  const ALPHA = { shown: 'Alpha', held: 'a', sent: ['a'], valid: true };
  const PROMPT = { shown: 'Choose', held: '', sent: [], valid: false };
  const own = (options: string, attrs = 'required') => `<pm-select name="f" label="F" ${attrs}>${options}</pm-select>`;
  const REST = children(select, ALL);

  test('the first option that can be chosen, or the last one marked `selected`, a disabled one as well', async () => {
    await mount(own(`<option value="x" disabled>Off</option>${REST}`));
    expect(await shows()).toEqual(ALPHA);
    await mount(own(`${REST}<option value="s" selected>Marked</option>`));
    expect(await shows()).toEqual({ shown: 'Marked', held: 's', sent: ['s'], valid: true });
    await mount(own(`<option value="t" selected>First</option><option value="s" selected disabled>Marked</option>${REST}`));
    expect(await shows()).toEqual({ shown: 'Marked', held: 's', sent: ['s'], valid: true });
  });

  test('a prompt (an option with an empty value) is shown, is worth nothing, and `required` refuses it', async () => {
    for (const prompt of ['<option value="" disabled selected>Choose</option>', '<option value="" disabled>Choose</option>', '<option value="">Choose</option>']) {
      // Only one that can be chosen is an answer, and is sent.
      const PROMPTED = { ...PROMPT, sent: prompt.includes('disabled') ? [] : [''] };
      await mount(own(prompt + REST));
      expect(await shows()).toEqual(PROMPTED);
      await mount(own(prompt + REST, 'required value=""'));
      expect(await shows()).toEqual(PROMPTED);
      await select.choose(control(), 'Beta');
      expect(await shows()).toEqual({ shown: 'Beta', held: 'b', sent: ['b'], valid: true });
      await reset();
      expect(await shows()).toEqual(PROMPTED);
    }
    await mount(own(''), [{ value: '', label: 'Choose', disabled: true }, ...ALL]);
    expect(await shows()).toEqual(PROMPT);
  });

  test('without a choice a form gets what a native select gives it: nothing for a prompt that cannot be chosen, or a placeholder', async () => {
    const native = (options: string) => `<select name="n">${options}</select>`;
    const TWINS = {
      placeholder: own(REST, 'placeholder="Choose"') + native(`<option value="" disabled selected hidden>Choose</option>${REST}`),
      ...Object.fromEntries(['<option value="" disabled selected>Choose</option>', '<option value="">Choose</option>', ''].map((prompt) => [prompt, own(prompt + REST, '') + native(prompt + REST)])),
    };
    for (const [what, twins] of Object.entries(TWINS)) {
      await mount(twins);
      const sent = await page.evaluate(() => { const data = new FormData(document.querySelector<HTMLFormElement>('#stage form') ?? undefined); return [data.getAll('f'), data.getAll('n')]; });
      expect([what, sent[0]]).toEqual([what, sent[1]]);
    }
  });

  test('an empty value finds its option wherever it is; without a value the first option is taken', async () => {
    await mount(own(`${REST}<option value="">None</option>`, 'value=""'));
    expect(await shows()).toMatchObject({ shown: 'None', held: '', valid: true });
    await mount(own(`${REST}<option value="">None</option>`, ''));
    expect(await shows()).toEqual(ALPHA);
  });

  test('form.reset(), and an app that sets an empty value, go back to the default: what is shown is sent', async () => {
    const marked = REST.replace('value="c"', 'value="c" selected');
    for (const first of [ALPHA, { shown: 'Gamma', held: 'c', sent: ['c'], valid: true }]) {
      await mount(own(first === ALPHA ? REST : marked));
      expect(await shows()).toEqual(first);
      await reset();
      expect(await shows()).toEqual(first);
      await select.choose(control(), 'Beta');
      await reset();
      expect(await shows()).toEqual(first);
      for (const empty of ['', null, undefined]) {
        await select.choose(control(), 'Beta');
        await setValue(empty);
        expect(await shows()).toEqual(first);
      }
    }
  });

  test('a value that was never offered shows an empty field, and any option can be chosen', async () => {
    await mount(own(REST, 'required value="legacy"'));
    expect(await shows()).toEqual({ shown: null, held: 'legacy', sent: [], valid: false });
    // The first option is not the one on screen, so choosing it (by its first letter) is a change.
    await control().locator('select').focus();
    await page.keyboard.press('a');
    await updated(control());
    expect(await shows()).toEqual(ALPHA);
    await mount(own(REST, 'required value="legacy" placeholder="Choose"'));
    expect(await shows()).toEqual({ shown: 'Choose', held: 'legacy', sent: [], valid: false });
  });

  test('options from a server: the value waits for them, and is judged by the list that came', async () => {
    await mount(own('', 'required value="b"'));
    await control().evaluate((el) => { (el as unknown as { loader: () => Promise<unknown> }).loader = () => new Promise(() => {}); });
    await updated(control());
    expect(await shows()).toEqual({ shown: 'Loading…', held: 'b', sent: [], valid: false });
    const give = async (list: Item[] | null) => {
      await control().evaluate(async (el, list) => {
        const done = new Promise((r) => { for (const type of ['pm-load', 'pm-load-error']) el.addEventListener(type, r, { once: true }); });
        (el as unknown as { loader: () => Promise<unknown> }).loader = () => (list ? Promise.resolve(list) : Promise.reject(new Error('offline')));
        await done;
      }, list);
      await updated(control());
    };
    await give([A, C]);
    expect(await shows()).toEqual({ shown: null, held: 'b', sent: [], valid: false });
    await give([]);
    expect(await shows()).toMatchObject({ held: 'b', sent: [], valid: false });
    await give(null);
    expect(await shows()).toMatchObject({ held: 'b', sent: [], valid: false });
    await give(ALL);
    expect(await shows()).toEqual({ shown: 'Beta', held: 'b', sent: ['b'], valid: true });
  });
});

describe('pm-select on a phone in native mode: the same rule in the sheet', () => {
  let phone: BrowserContext;
  let desktop: Page;
  beforeAll(async () => {
    phone = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
    desktop = page;
    page = await phone.newPage();
  });
  afterAll(async () => { page = desktop; await phone.close(); });

  test('a value that is not offered, a prompt, and the first option chosen by touch', async () => {
    const sheet = (attrs: string, options: Item[]) => mount(`<pm-select mobile name="f" label="F" required ${attrs}>${children(CONTROLS[0]!, options)}</pm-select>`);
    await sheet('value="b"', [A, C]);
    expect(await state()).toEqual(HIDDEN);
    await tap(control().locator('[data-trigger]'));
    await tap(control().locator('.pm-option', { hasText: 'Alpha' }));
    await updated(control());
    expect(await state()).toEqual({ shown: ['Alpha'], held: ['a'], sent: ['a'], valid: true, events: 1 });
    await reset();
    expect(await state()).toEqual({ ...HIDDEN, events: 1 });
    await offer(CONTROLS[0]!, ALL);
    expect(await state()).toEqual({ ...BETA, events: 1 });
    await sheet('', [{ value: '', label: 'Choose', disabled: true }, ...ALL]);
    expect(await state()).toEqual({ shown: ['Choose'], held: [''], sent: [], valid: false, events: 0 });
  });
});

describe('the option on show that nobody chose', () => {
  const Z: Item = { value: 'z', label: 'Zeta' };
  const DEFAULTS = CONTROLS.filter((c) => c.tag === 'pm-select' || c.tag === 'pm-segmented');
  for (const c of DEFAULTS) {
    test(`${nameOf(c)}: it stays while it is offered, and goes back to it after form.reset()`, async () => {
      await mountControl(c, [{ ...A, disabled: true }, B, C]);
      expect(await state()).toEqual(BETA);
      // The list comes again: with another first option, with none for a moment, with this one disabled.
      for (const list of [[Z, ...ALL], [], ALL, [A, { ...B, disabled: true }]]) {
        await offer(c, list);
        expect(await state()).toMatchObject(list.length ? { shown: ['Beta'], held: ['b'], sent: ['b'], events: 0 } : { shown: [], events: 0 });
      }
      await offer(c, ALL);
      await c.choose(control(), 'Gamma');
      await reset();
      expect(await state()).toEqual({ ...BETA, events: 1 });
      // When it is gone the list has a default of its own.
      await offer(c, [Z, C]);
      expect(await state()).toMatchObject({ shown: ['Zeta'], held: ['z'], sent: ['z'], events: 1 });
    });

    test(`${nameOf(c)}: an app that sets it holds it`, async () => {
      await mountControl(c, ALL, 'required');
      await setValue('a');
      await offer(c, [B, C]);
      expect(await state()).toEqual({ shown: [], held: ['a'], sent: [], valid: false, events: 0 });
    });
  }

  test('a new first option leaves it as it is, as in a native select', async () => {
    await mount(`<select><option value="a">Alpha</option></select>${DEFAULTS.filter((c) => c.child).map((c) => markup(c, [A], '')).join('')}`);
    const values = await page.evaluate(async () => {
      const all = [...document.querySelectorAll<HTMLElement & { value: string; updateComplete?: Promise<unknown> }>('#stage form > *')];
      for (const el of all) {
        const first = el.firstElementChild!.cloneNode(true) as HTMLElement;
        first.setAttribute('value', 'z');
        el.prepend(first);
      }
      await new Promise((frame) => requestAnimationFrame(frame));
      return Promise.all(all.map(async (el) => { await el.updateComplete; return [el.localName, el.value]; }));
    });
    expect(values).toEqual([['select', 'a'], ['pm-select', 'a'], ['pm-segmented', 'a']]);
  });
});

describe('pm-segmented without its value among the segments', () => {
  const segmented = CONTROLS.find((c) => c.tag === 'pm-segmented')!;
  test('while the value is not offered the first segment takes the focus, and any segment can be chosen', async () => {
    await mountControl(segmented, [A, C], 'value="b" required');
    expect(await page.locator('#stage pm-segment').evaluateAll((all) => all.map((s) => (s as HTMLElement).tabIndex))).toEqual([0, -1]);
    await page.locator('#stage pm-segment').first().focus();
    await page.keyboard.press('Space');
    expect(await state()).toEqual({ shown: ['Alpha'], held: ['a'], sent: ['a'], valid: true, events: 1 });
  });
});

describe('several values, some of them not offered', () => {
  test('pm-checkbox-group: only the ones on screen count for `max`, and unticking keeps the others', async () => {
    const group = CONTROLS.find((c) => c.tag === 'pm-checkbox-group')!;
    await mountControl(group, [A, C], 'value="x,a,y" max="2"');
    expect(await state()).toEqual({ shown: ['Alpha'], held: ['x', 'a', 'y'], sent: ['a'], valid: true, events: 0 });
    await group.choose(control(), 'Gamma');
    expect(await state()).toEqual({ shown: ['Alpha', 'Gamma'], held: ['a', 'c', 'x', 'y'], sent: ['a', 'c'], valid: true, events: 1 });
    await group.choose(control(), 'Alpha');
    expect(await state()).toEqual({ shown: ['Gamma'], held: ['c', 'x', 'y'], sent: ['c'], valid: true, events: 2 });
  });

  test('pm-combobox: Backspace and the clear button take what is on screen', async () => {
    const tags = CONTROLS.find((c) => c.tag === 'pm-combobox' && c.many)!;
    await mountControl(tags, ALL, 'value="a,b,x" clearable');
    expect(await state()).toMatchObject({ shown: ['Alpha', 'Beta'], sent: ['a', 'b'] });
    await control().locator('input').focus();
    await page.keyboard.press('Backspace');
    expect(await state()).toMatchObject({ shown: ['Alpha'], held: ['a', 'x'], sent: ['a'] });
    await control().locator('.pm-combobox-clear').click();
    expect(await state()).toMatchObject({ shown: [], held: ['x'], sent: [], events: 2 });
  });

  test('pm-transfer: moving everything back leaves the values that are not offered', async () => {
    const transfer = CONTROLS.find((c) => c.tag === 'pm-transfer')!;
    await mountControl(transfer, ALL, 'value="a,x,b"');
    await control().locator('.pm-transfer-actions button').last().click();
    expect(await state()).toMatchObject({ shown: [], held: ['x'], sent: [], events: 1 });
  });
});

describe('a combobox whose list is not all there is to choose from', () => {
  for (const attrs of ['filter="none"', 'creatable']) {
    test(`${attrs}: a list of matches keeps the choice on screen and in the form`, async () => {
      const box = CONTROLS.find((c) => c.tag === 'pm-combobox' && !c.child)!;
      await mountControl(box, ALL, `${attrs} value="b" required`);
      expect(await state()).toEqual(BETA);
      await offer(box, [A, C]);
      expect(await state()).toEqual(BETA);
    });
  }

  test('`loader`: the result of a search does not take the choice away', async () => {
    await mount(`<pm-combobox name="f" label="F" min-chars="0" debounce="0" required></pm-combobox>`);
    await control().evaluate((el, all) => {
      (el as unknown as { loader: (q: string) => Promise<unknown> }).loader = (q) => Promise.resolve(all.filter((o) => String(o.label).toLowerCase().includes(q.toLowerCase())));
    }, ALL);
    await control().locator('input').click();
    await control().locator('[role="option"]', { hasText: 'Beta' }).click();
    await control().locator('input').fill('gam');
    await control().locator('[role="option"]', { hasText: 'Gamma' }).waitFor();
    expect(await state()).toMatchObject({ held: ['b'], sent: ['b'], valid: true });
    await page.keyboard.press('Escape');
    expect(await state()).toEqual({ ...BETA, events: 1 });
  });
});

describe('pm-tree-select: a search, then Enter', () => {
  const PLACES = [
    { value: 'eu', label: 'Europe', children: [
      { value: 'de', label: 'Germany', children: [{ value: 'ber', label: 'Berlin' }, { value: 'muc', label: 'Munich' }] },
      { value: 'fr', label: 'France', children: [{ value: 'par', label: 'Paris' }] },
    ] },
    { value: 'as', label: 'Asia', children: [{ value: 'jp', label: 'Japan', children: [{ value: 'tyo', label: 'Tokyo' }] }] },
  ];
  const open = async (attrs: string, text: string) => {
    await mount(`<pm-tree-select name="f" label="F" searchable ${attrs}></pm-tree-select>`, PLACES);
    await control().locator('button[role="combobox"]').click();
    await control().locator('input[type="search"]').pressSequentially(text);
    await updated(control());
  };
  /** The rows on screen with their tick (`multiple`), the active one marked `>`. */
  const rows = () => control().locator('.pm-option').evaluateAll((all) => all.map((o) => `${o.hasAttribute('data-active') ? '>' : ''}${o.textContent!.trim()}${o.ariaChecked && o.ariaChecked !== 'false' ? ` ${o.ariaChecked}` : ''}`));
  const held = async () => (await state()).held;

  test('the match is the active row, not the parent it is under, and Enter takes it alone', async () => {
    await open('', 'paris');
    expect(await rows()).toEqual(['Europe', 'France', '>Paris']);
    await page.keyboard.press('Enter');
    expect(await state()).toEqual({ shown: ['Paris'], held: ['par'], sent: ['par'], valid: true, events: 1 });

    await open('multiple', 'paris');
    await page.keyboard.press('Enter');
    expect(await held()).toEqual(['par']);
    expect(await rows()).toEqual(['Europe mixed', 'France true', '>Paris true']);
    await page.keyboard.press('Enter');
    expect(await held()).toEqual([]);
  });

  test('a parent ticked during a search takes what is on screen of it, and all of it without a search', async () => {
    await open('multiple', 'paris');
    await control().locator('#t-eu').click();
    expect(await held()).toEqual(['par']);
    await control().locator('#t-eu').click();
    expect(await held()).toEqual([]);
    await control().locator('input[type="search"]').fill('');
    await updated(control());
    expect((await rows())[0]).toBe('>Europe');
    await control().locator('#t-eu').click();
    expect(await held()).toEqual(['ber', 'muc', 'par']);
  });

  test('a match that is a branch keeps what is under it on screen', async () => {
    await open('multiple', 'germ');
    expect(await rows()).toEqual(['Europe', '>Germany', 'Berlin', 'Munich']);
    await page.keyboard.press('Enter');
    expect(await held()).toEqual(['ber', 'muc']);

    await open('', 'germ');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    expect(await held()).toEqual(['ber']);
    // Where one item is chosen, Enter on a branch takes nothing: a match that can be the answer comes first.
    await open('', 'o');
    expect((await rows()).filter((r) => r.startsWith('>'))).toEqual(['>Tokyo']);
    await open('multiple', 'o');
    expect((await rows()).filter((r) => r.startsWith('>'))).toEqual(['>Europe']);
  });

  test.each(['', 'multiple', 'searchable', 'multiple searchable'])('the keyboard opens and closes the branches (%s)', async (attrs) => {
    await mount(`<pm-tree-select name="f" label="F" ${attrs}></pm-tree-select>`, PLACES);
    await control().locator('button[role="combobox"]').focus();
    /** The rows after a key; what is ticked is none of this test's business. */
    const after = async (key: string) => { await page.keyboard.press(key); await updated(control()); return rows(); };
    expect(await after('ArrowDown')).toEqual(['>Europe', 'Asia']);
    expect(await after('ArrowRight')).toEqual(['>Europe', 'Germany', 'France', 'Asia']);
    expect(await after('ArrowRight')).toEqual(['Europe', '>Germany', 'France', 'Asia']);
    expect(await after('ArrowRight')).toEqual(['Europe', '>Germany', 'Berlin', 'Munich', 'France', 'Asia']);
    expect(await after('End')).toEqual(['Europe', 'Germany', 'Berlin', 'Munich', 'France', '>Asia']);
    expect(await after('Home')).toEqual(['>Europe', 'Germany', 'Berlin', 'Munich', 'France', 'Asia']);
    expect(await after('ArrowLeft')).toEqual(['>Europe', 'Asia']);
    expect(await held()).toEqual([]);
    if (!attrs.includes('searchable')) return;
    // With a text to search for the arrows move in the text.
    await page.keyboard.type('pari');
    expect(await after('ArrowLeft')).toEqual(['Europe', 'France', '>Paris']);
    await page.keyboard.type('X');
    expect(await control().locator('input[type="search"]').inputValue()).toBe('parXi');
  });
});

test('a toggle that is on is seen to be on while it is off limits or busy too', async () => {
  const states = ['', 'disabled', 'aria-disabled="true"', 'aria-disabled="true" data-loading'];
  const looks = ['solid', 'soft', 'outline', 'ghost'];
  const markup = looks.flatMap((look) => states.map((state) => `<p>${[true, false].map((on) => `<button class="pm-button" data-variant="${look}" aria-pressed="${on}" ${state}>Bold</button>`).join(' ')}</p>`)).join('');
  const same = await page.evaluate((markup) => {
    document.body.innerHTML = markup;
    return [...document.querySelectorAll('p')].filter((p) => {
      const [on, off] = [...p.children].map((el) => { const s = getComputedStyle(el); return [s.backgroundColor, s.backgroundImage, s.boxShadow].join(); });
      return on === off;
    }).map((p) => p.innerHTML);
  }, markup);
  expect(same).toEqual([]);
});
