/**
 * @prismora/elements/react wrappers, first render. The wrapper imports its element on the client only, so React renders the
 * tag before it is defined. React then writes unknown props as attributes: `iconStart` became "iconstart" (not
 * icon-start) and an array became "[object Object]", so icons, hidden labels and table rows were missing until
 * something re-rendered. The wrapper now writes the element's own attribute names and sets objects and `false` as
 * properties once the element is defined. This suite renders before definition and checks both.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Browser, type Page } from 'playwright-core';
import { serverHtml } from '../packages/elements/test/react/hydrate-server';
import { serve, launch } from './serve';

setDefaultTimeout(60_000);
const dir = mkdtempSync(join(tmpdir(), 'prismora-react-'));
let browser: Browser;
let server: ReturnType<typeof serve>;
let page: Page;
const errors: string[] = [];

beforeAll(async () => {
  const built = await Bun.build({
    entrypoints: ['first-render.tsx', 'records.tsx', 'hydrate.ts'].map((name) => join(import.meta.dir, `../packages/elements/test/react/${name}`)), outdir: dir, target: 'browser', splitting: true, minify: false,
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  if (!built.success) throw new Error(built.logs.map(String).join('\n'));
  const html = (entry: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="icon" href="data:,"><title>React wrappers</title></head><body><div id="root"></div><script type="module" src="./${entry}.js"></script></body></html>`;
  writeFileSync(join(dir, 'index.html'), html('first-render'));
  writeFileSync(join(dir, 'records.html'), html('records'));
  // What a server sends: the app as React's server renderer writes it, hydrated by the same module in the browser.
  writeFileSync(join(dir, 'hydrate.html'), html('hydrate').replace('<div id="root"></div>', `<div id="root">${serverHtml()}</div>`));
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

test('the first render really is before the elements are defined, with the right attributes already in the DOM', async () => {
  const early = await page.evaluate(() => (window as unknown as { __early: { defined: string[]; html: string } }).__early);
  expect(early.defined).toEqual([]);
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

test('no errors were logged', () => { expect(errors).toEqual([]); });
