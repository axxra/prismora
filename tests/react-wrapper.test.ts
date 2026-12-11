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
import { serve, launch } from './serve';

setDefaultTimeout(60_000);
const dir = mkdtempSync(join(tmpdir(), 'prismora-react-'));
let browser: Browser;
let server: ReturnType<typeof serve>;
let page: Page;
const errors: string[] = [];

beforeAll(async () => {
  const built = await Bun.build({
    entrypoints: ['first-render', 'records'].map((name) => join(import.meta.dir, `../packages/elements/test/react/${name}.tsx`)), outdir: dir, target: 'browser', splitting: true, minify: false,
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  if (!built.success) throw new Error(built.logs.map(String).join('\n'));
  const html = (entry: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="icon" href="data:,"><title>React wrappers</title></head><body><div id="root"></div><script type="module" src="./${entry}.js"></script></body></html>`;
  writeFileSync(join(dir, 'index.html'), html('first-render'));
  writeFileSync(join(dir, 'records.html'), html('records'));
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
});

test('no errors were logged', () => { expect(errors).toEqual([]); });
