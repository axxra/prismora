/**
 * @prismora/elements/react wrappers. A wrapper imports its element, so the first render has it finished; the editors, the
 * chart and the data table are loaded when the first of them is on the page, and React renders their tag before it is
 * defined, as a server does for all. React writes unknown props as attributes there: `iconStart` became "iconstart" (not
 * icon-start) and an array "[object Object]". The wrapper writes the element's own attribute names, and sets objects and
 * `false` as properties once the element is defined. This suite renders before and after the definition and checks both.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Browser, type Page } from 'playwright-core';
import { onInHtml } from '../packages/elements/test/forms/booleans';
import { CONTROLS } from '../packages/elements/test/forms/controls';
import { booleansHtml, formsHtml, serverHtml } from '../packages/elements/test/react/hydrate-server';
import { eventually, launch, serve, updated } from './serve';

setDefaultTimeout(60_000);
const dir = mkdtempSync(join(tmpdir(), 'prismora-react-'));
let browser: Browser;
let server: ReturnType<typeof serve>;
let page: Page;
const errors: string[] = [];

beforeAll(async () => {
  const build = async (mode: string, names: string[], outdir = dir) => {
    const built = await Bun.build({
      entrypoints: names.map((name) => join(import.meta.dir, `../packages/elements/test/react/${name}`)), outdir, target: 'browser', splitting: true, minify: false,
      define: { 'process.env.NODE_ENV': JSON.stringify(mode) },
    });
    if (!built.success) throw new Error(built.logs.map(String).join('\n'));
  };
  await build('production', ['first-render.tsx', 'records.tsx', 'hydrate.ts', 'forms.tsx']);
  await build('development', ['forms.tsx'], join(dir, 'development'));
  const html = (entry: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="icon" href="data:,"><title>React wrappers</title></head><body><div id="root"></div><script type="module" src="./${entry}.js"></script></body></html>`;
  writeFileSync(join(dir, 'index.html'), html('first-render'));
  writeFileSync(join(dir, 'records.html'), html('records'));
  // What a server sends: the app as React's server renderer writes it, hydrated by the same module in the browser.
  writeFileSync(join(dir, 'hydrate.html'), html('hydrate').replace('<div id="root"></div>', `<div id="root">${serverHtml()}</div>`));
  const forms = html('forms').replace('<div id="root"></div>', `<div id="root">${formsHtml()}</div>`);
  writeFileSync(join(dir, 'forms.html'), forms);
  writeFileSync(join(dir, 'development/forms.html'), forms);
  server = serve(dir);
  browser = await launch();
  page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.port}/`);
  await page.waitForFunction(() => ['pm-input', 'pm-button', 'pm-switch', 'pm-data-table'].every((t) => customElements.get(t)));
  await page.waitForTimeout(150);
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); rmSync(dir, { recursive: true, force: true }); });

const prop = <T>(id: string, name: string) => page.evaluate(([i, n]) => (document.getElementById(i!) as unknown as Record<string, unknown>)[n!] as never, [id, name]) as Promise<T>;
const attr = (id: string, name: string) => page.evaluate(([i, n]) => document.getElementById(i!)!.getAttribute(n!), [id, name]);

test('the first render has the elements defined, except a heavy one, and the right attributes in the DOM', async () => {
  const early = await page.evaluate(() => (window as unknown as { __early: { defined: string[]; html: string } }).__early);
  expect(early.defined).toEqual(['pm-input', 'pm-button', 'pm-switch']);
  expect(early.html).toContain('icon-start="search"');
  expect(early.html).toContain('hide-label=""');
  expect(early.html).toContain('page-size="5"');
  expect(early.html).not.toContain('iconstart');
  expect(early.html).not.toContain('[object Object]');
  expect(early.html).not.toContain('="false"');
});

test('multi-word props reach the element', async () => {
  expect(await prop('input', 'iconStart')).toBe('search');
  expect(await prop('input', 'hideLabel')).toBe(true);
  expect(await prop('input', 'minlength')).toBe(2);
  expect(await prop('button', 'iconStart')).toBe('plus');
  expect(await prop('table', 'pageSize')).toBe(5);
  // The icon is drawn and the label is hidden: what a user sees.
  expect(await page.evaluate(() => !!document.getElementById('button')!.shadowRoot!.querySelector('pm-icon, svg'))).toBe(true);
});

test('objects and arrays are set as properties, false as false', async () => {
  expect(await prop<unknown[]>('table', 'rows')).toHaveLength(2);
  expect(await prop<unknown[]>('table', 'columns')).toHaveLength(2);
  expect(await attr('table', 'rows')).toBeNull();
  expect(await page.locator('#table tbody tr').count()).toBe(2);
  expect(await prop('button', 'disabled')).toBe(false);
  expect(await prop('switch', 'checked')).toBe(false);
  expect(await attr('button', 'disabled')).toBeNull();
});

test('a part that a script of the page hid before the element was defined stays hidden', async () => {
  expect(await prop('taken', 'hidden')).toBe(true);
});

test('a controlled removal unmounts once, releases the callback ref, and resets a dropped numeric prop', async () => {
  await page.waitForFunction(() => customElements.get('pm-rating') && customElements.get('pm-tag'));
  expect(await prop('rating', 'max')).toBe(9);
  expect(await attr('managed', 'class')).toContain('chip');
  await page.locator('#managed [part="remove"]').click();
  await page.waitForFunction(() => document.body.dataset.released === 'true');
  expect(await page.locator('#managed').count()).toBe(0);
  expect(await prop('rating', 'max')).toBe(5);
});

test('later renders update attributes and properties, in both directions', async () => {
  await page.locator('#button').click();
  await page.waitForFunction(() => (document.getElementById('table') as unknown as { rows: unknown[] }).rows.length === 1);
  // false → true becomes an attribute; the property the wrapper set earlier does not override it.
  expect(await prop('switch', 'checked')).toBe(true);
  expect(await prop('input', 'showCount')).toBe(true);
  expect(await attr('input', 'show-count')).toBe('');
  expect(await page.locator('#table tbody tr').count()).toBe(1);

  await page.locator('#button').click();
  await page.waitForFunction(() => !(document.getElementById('switch') as unknown as { checked: boolean }).checked);
  // true → false, and an object prop that is no longer passed.
  expect(await prop('input', 'hideLabel')).toBe(false);
  expect(await prop('input', 'showCount')).toBe(false);
  expect(await attr('input', 'hide-label')).toBeNull();
  // The element turns undefined into its own empty value.
  expect((await prop<unknown[] | undefined>('table', 'columns')) ?? []).toHaveLength(0);
  expect(await prop<unknown[]>('table', 'rows')).toHaveLength(1);
});

describe('an app that switches record', () => {
  beforeAll(async () => {
    await page.goto(`http://localhost:${server.port}/records.html`);
    await page.waitForFunction(() => !!customElements.get('pm-form'));
  });

  test('<Form> around a form keyed by record: Save reaches onPmSubmit for the new record, and the page stays (A1)', async () => {
    const address = page.url();
    await page.locator('#records button').click();
    await page.waitForFunction(() => document.getElementById('saved')!.textContent === 'Ada');
    await page.locator('#to-bea').click();
    await page.waitForFunction(() => !!document.getElementById('form-Bea'));
    await page.locator('#records button').click();
    // Before: the helper still held Ada's form, so Bea's submit was the browser's own, a GET to ?customer=Bea.
    await page.waitForFunction(() => document.getElementById('saved')?.textContent === 'Ada,Bea', undefined, { timeout: 3000 }).catch(() => undefined);
    expect(page.url()).toBe(address);
    expect(await page.locator('#saved').textContent()).toBe('Ada,Bea');
  });
  test('a prop that is no longer passed goes back to what the element starts with (A9)', async () => {
    const shown = () => page.evaluate(async () => {
      const table = document.getElementById('customers') as HTMLElement & { selected: unknown; rows: unknown[]; columnMenu: unknown; updateComplete: Promise<unknown> };
      // A render that throws rejects here.
      const drawn = await table.updateComplete.then(() => 'drawn', (e) => `threw: ${String(e)}`);
      const button = document.getElementById('released') as HTMLElement & { disabled: unknown; loading: unknown };
      return {
        drawn,
        cells: [...table.shadowRoot!.querySelectorAll('tbody td:not(:first-child)')].map((td) => td.textContent?.trim()),
        selected: table.selected instanceof Set ? [...table.selected] : String(table.selected),
        rows: Array.isArray(table.rows) ? table.rows.length : String(table.rows),
        columnMenu: table.columnMenu,
        button: [button.disabled, button.loading],
      };
    });
    await page.waitForFunction(() => document.getElementById('customers')?.shadowRoot?.querySelector('tbody td:not(:first-child)')?.textContent?.trim() === 'Bea');
    expect(await shown()).toEqual({ drawn: 'drawn', cells: ['Bea'], selected: ['bea'], rows: 1, columnMenu: false, button: [false, false] });
    // The next record, with no selection handed over.
    await page.locator('#to-cara').click();
    await page.waitForFunction(() => (document.getElementById('customers') as unknown as { rows: { name: string }[] }).rows[0]?.name === 'Cara');
    // Before: `selected` was written as undefined, the table threw on `this.selected.has` and kept showing Bea.
    expect(await shown()).toEqual({ drawn: 'drawn', cells: ['Cara'], selected: [], rows: 1, columnMenu: true, button: [false, false] });
    // The rows are no longer passed either: an empty table, not a broken one.
    await page.locator('#to-cara').click();
    await page.waitForFunction(() => !(document.getElementById('customers') as unknown as { rows?: unknown[] }).rows?.length);
    expect(await shown()).toMatchObject({ drawn: 'drawn', cells: [], selected: [], rows: 0 });
  });
});

describe('server-rendered HTML with the elements already registered', () => {
  const read = () => page.evaluate(async () => {
    const el = <T,>(id: string) => document.getElementById(id) as HTMLElement & T;
    const table = el<{ columnMenu: boolean; updateComplete: Promise<unknown> }>('table');
    await table.updateComplete;
    return {
      menu: [el('menu').getAttribute('mobile'), el<{ mobile?: boolean }>('menu').mobile],
      dialog: [el('dialog').getAttribute('mobile'), el<{ mobile?: boolean }>('dialog').mobile],
      table: [table.getAttribute('column-menu'), table.columnMenu, table.shadowRoot!.querySelectorAll('.pm-dt-colmenu').length, table.shadowRoot!.querySelectorAll('tbody tr[data-key]').length],
    };
  });

  test('`mobile={false}` and `columnMenu={false}` are in the HTML, and still hold after hydration (P2)', async () => {
    await page.goto(`http://localhost:${server.port}/hydrate.html`);
    await page.waitForFunction(() => ['pm-menu', 'pm-dialog', 'pm-data-table'].every((t) => customElements.get(t)) && 'hydrate' in window);
    // Before hydration the elements have only the server's attributes. Before: neither was there, so the menu and
    // the dialog took `mobile` from the section around them and the table drew its column menus.
    expect(await read()).toEqual({ menu: ['false', false], dialog: ['false', false], table: ['false', false, 0, 0] });
    await page.evaluate(() => (window as unknown as { hydrate: () => void }).hydrate());
    await page.waitForFunction(() => (document.getElementById('table') as unknown as { rows: unknown[] }).rows.length === 1);
    expect(await read()).toEqual({ menu: ['false', false], dialog: ['false', false], table: ['false', false, 0, 1] });
    // React found the HTML it expected.
    expect(await page.evaluate(() => (window as unknown as { recoverable: string[] }).recoverable)).toEqual([]);
  });
});

test('every boolean prop of every element is what it is on the plain element: off, on, off again', async () => {
  // In the HTML of a server first, where a page is drawn from its attributes.
  expect(onInHtml(booleansHtml())).toEqual([]);
  await page.goto(`http://localhost:${server.port}/forms.html`);
  await page.waitForFunction(() => 'booleans' in window);
  for (const value of [false, true, false]) {
    await page.evaluate((v) => window.booleans(v), value);
    await page.waitForFunction(() => document.querySelector('pm-zoom') && !document.querySelector(':not(:defined)'));
    await updated(page);
    expect({ value, wrong: await page.evaluate((v) => window.wrongBooleans(v), value) }).toEqual({ value, wrong: [] });
  }
});

/**
 * A form reset, the app's own or the one React 19 does after a form action, does to a wrapper what it does to a native
 * field: a value the app gives stays, and what a person entered without the app taking it goes.
 */
describe('a form and its reset', () => {
  const screen = (form: string) => page.evaluate((id) => window.forms.screen(id), form);
  const native = (form: string) => page.locator(`#${form} [name="native"]`).inputValue();
  const enter = async (form: string) => {
    await page.evaluate((id) => window.forms.enter(id), form);
    await page.locator(`#${form} [name="native"]`).fill('Ada Lovelace');
    await updated(page);
  };
  /** The page as it first arrives: the server's HTML, hydrated before the elements are defined. `again`: made anew, when they are. */
  const open = async (again: boolean) => {
    await page.goto(`http://localhost:${server.port}/forms.html`);
    await page.waitForFunction((tags) => tags.every((t) => customElements.get(t)), CONTROLS.map((c) => c.tag));
    if (again) {
      await page.evaluate(() => { document.getElementById('record')!.dataset['old'] = ''; });
      await page.locator('#again').click();
      await page.waitForFunction(() => document.querySelector('#record:not([data-old])'));
    }
    await updated(page);
  };
  /** Press Save, until the answer is there and React has reset the form. */
  const save = async (form: string) => {
    const before = await page.evaluate(() => window.forms.resets);
    await page.locator(`#${form} [type="submit"]`).click();
    await page.waitForFunction((n) => window.forms.resets > n, before);
    await updated(page);
  };

  for (const again of [false, true]) {
    const when = again ? 'made after the first page load' : 'on the first page load';
    for (const [form, what] of [['record', 'fields that show a record'], ['state', "fields that show the app's state"]] as const) {
      test(`${what}, ${when}: a form action saved twice sends and shows what was entered`, async () => {
        await open(again);
        const start = await screen(form);
        await enter(form);
        const typed = await screen(form);
        // Every control has really changed.
        for (const c of CONTROLS) expect({ [c.name]: typed[c.name] }).not.toEqual({ [c.name]: start[c.name] });
        const sent = await page.evaluate((id) => window.forms.sent(id), form);
        for (const time of ['first', 'second']) {
          await save(form);
          expect({ time, screen: await screen(form), native: await native(form) }).toEqual({ time, screen: typed, native: 'Ada Lovelace' });
        }
        expect(await page.evaluate(() => window.saves)).toEqual([sent, sent]);
      });

      test(`${what}, ${when}: form.reset() and a reset button`, async () => {
        await open(again);
        const start = { screen: await screen(form), sent: await page.evaluate((id) => window.forms.sent(id), form), native: 'Ada' };
        await enter(form);
        // The app's state has what was entered, the record has not: the first stays, the second comes back.
        const after = form === 'state' ? { screen: await screen(form), sent: await page.evaluate((id) => window.forms.sent(id), form), native: 'Ada Lovelace' } : start;
        // In the same step: what a handler that resets and saves in one go sends.
        expect(await page.evaluate((id) => { document.querySelector<HTMLFormElement>(`#${id}`)!.reset(); return { screen: window.forms.screen(id), sent: window.forms.sent(id) }; }, form))
          .toEqual({ screen: after.screen, sent: after.sent });
        expect(await native(form)).toBe(after.native);
        await enter(form);
        await page.locator(`#${form} [type="reset"]`).click();
        await updated(page);
        expect({ screen: await screen(form), sent: await page.evaluate((id) => window.forms.sent(id), form), native: await native(form) }).toEqual(after);
      });
    }

    test(`a field that comes with the answer to a form action keeps its value (${when})`, async () => {
      await open(again);
      await save('steps');
      expect(await page.evaluate(() => {
        const field = <T,>(name: string) => document.querySelector(`#steps [name="${name}"]`) as unknown as T;
        return [field<{ value: string }>('second').value, field<{ checked: boolean }>('news').checked, window.forms.sent('steps')];
      })).toEqual(['1 Main Street', true, ['second=1 Main Street', 'news=on']]);
    });

    test(`a field whose record has no value resets to empty, not to the record before (${when})`, async () => {
      await open(again);
      const sent = () => page.evaluate(() => window.forms.sent('note'));
      expect(await sent()).toEqual(['note=one', 'nothing=']);
      await page.locator('#note button').click();
      await page.waitForFunction(() => (document.querySelector('#note [name="note"]') as unknown as { value: string }).value === '');
      await page.locator('#note [name="note"] input').fill('two');
      await page.locator('#note [name="nothing"] input').fill('three');
      expect(await sent()).toEqual(['note=two', 'nothing=three']);
      await page.evaluate(() => document.querySelector<HTMLFormElement>('#note')!.reset());
      expect(await sent()).toEqual(['note=', 'nothing=']);
    });
  }

  for (const again of [false, true]) {
    test(`a field with a start holds its own value, and a reset goes back to the start (${again ? 'made after the first page load' : 'on the first page load'})`, async () => {
      await open(again);
      const start = { screen: await screen('start'), sent: await page.evaluate(() => window.forms.sent('start')), native: 'Ada' };
      expect(start.screen).toMatchObject({ input: '"Ada"', news: 'true', agree: 'false', rating: '2', number: '"2"' });
      await enter('start');
      const typed = await screen('start');
      for (const [name, value] of Object.entries(typed)) expect({ [name]: value }).not.toEqual({ [name]: start.screen[name] });
      await page.locator('#start').getByRole('button', { name: 'Change' }).click();
      await page.waitForFunction(() => document.querySelector('#start output')!.textContent === 'two');
      expect({ screen: await screen('start'), native: await native('start') }).toEqual({ screen: typed, native: 'Ada Lovelace' });
      await page.locator('#start [type="reset"]').click();
      await updated(page);
      expect({ screen: await screen('start'), sent: await page.evaluate(() => window.forms.sent('start')), native: await native('start') }).toEqual(start);
    });
  }

  test('what the app does not take of a change goes again, as on a field of React', async () => {
    await open(false);
    const shown = () => page.evaluate(() => {
      const get = (name: string, prop: string): unknown => Reflect.get(document.querySelector(`#refusing [name="${name}"]`)!, prop);
      return {
        digits: [get('digits', 'value'), get('digits-native', 'value')], short: get('short', 'value'), price: get('price', 'value'),
        agree: [get('agree', 'checked'), get('agree-native', 'checked')], state: JSON.parse(document.querySelector('#refusing output')!.textContent!) as unknown,
      };
    });
    const type = async (name: string, keys: string) => {
      await page.locator(`#refusing [name="${name}"]`).locator('input, textarea').press('End');
      for (const key of keys) { await page.keyboard.press(key); await updated(page); }
    };
    await type('digits', '4z5');
    await type('short', 'abcdefg');
    await page.locator('#refusing [name="agree"] input').click();
    await page.locator('#refusing [name="agree-native"]').click();
    // A number that is being written, from an app that gives it back as text: "1." and "1.0" are 1 to it, and stay as they are.
    await type('price', '.05');
    await eventually(async () => expect(await shown()).toEqual({
      digits: ['12345', '12345'], short: 'abcde', price: '1.05', agree: [false, false], state: { digits: '12345', short: 'abcde', price: 1.05 },
    }));
    expect(await page.evaluate(() => window.forms.entries(new FormData(document.querySelector<HTMLFormElement>('#refusing')!)))).toEqual(['digits=12345', 'digits-native=12345', 'short=abcde', 'price=1.05']);
  });

  test('while a transition waits, the field on the screen keeps its handler and its value', async () => {
    await open(false);
    const notes = () => page.locator('#customers output').textContent();
    const field = page.locator('#customers [name="customer"]');
    await page.locator('#customers button').click();
    await page.waitForFunction(() => document.querySelector('#customers[data-waiting="true"]'));
    await field.locator('input').press('End');
    for (const key of ['1', '2', '3']) { await page.keyboard.press(key); await updated(page); }
    expect({ waiting: await page.locator('#customers').getAttribute('data-waiting'), notes: await notes() }).toEqual({ waiting: 'true', notes: '{"Ada":"Ada123"}' });
    expect(await page.evaluate(() => { document.querySelector<HTMLFormElement>('#customers')!.reset(); return window.forms.sent('customers'); })).toEqual(['customer=Ada123']);
    await page.evaluate(() => window.answer());
    await page.waitForFunction(() => document.querySelector('#customers[data-waiting="false"]'));
    expect(await page.evaluate(() => window.forms.sent('customers'))).toEqual(['customer=Bob']);
    await field.locator('input').press('End');
    await page.keyboard.press('4');
    await page.waitForFunction(() => document.querySelector('#customers output')!.textContent!.includes('Bob'));
    expect(await notes()).toBe('{"Ada":"Ada123","Bob":"Bob4"}');
  });

  test('React found the HTML it expected', async () => {
    await open(false);
    expect(await page.evaluate(() => (window as unknown as { recoverable: string[] }).recoverable)).toEqual([]);
    // Only the development build looks at every attribute. The elements start before React does, and write some of their own.
    const development = await browser.newPage();
    const said: string[] = [];
    development.on('console', (m) => { if (/hydrat/.test(m.text())) said.push(m.text()); });
    await development.goto(`http://localhost:${server.port}/development/forms.html`);
    await development.waitForFunction(() => 'booleans' in window && document.querySelector('#record pm-input')?.shadowRoot);
    await updated(development);
    expect(said).toEqual([]);
    await development.close();
  });
});

test('no errors were logged', () => { expect(errors).toEqual([]); });
