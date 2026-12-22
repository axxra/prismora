/**
 * @prismora/elements/vue and @prismora/elements/svelte in a browser: what a prop becomes on the element, also when it changes after
 * the first render, and that `v-model` / `bind:value` follow the element.
 *
 * Text and numbers go out as the element's attribute (`icon-start`), so server-rendered HTML is right (the unit
 * tests in each package render it); here the same props must still arrive as properties, be taken back when they
 * become `undefined`, and booleans must stay properties. A date picker fires `pm-change` and never `pm-input`:
 * a model bound to `pm-input` never followed it.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { launch, serve } from './serve';

setDefaultTimeout(90_000);
const root = join(import.meta.dir, '..');
const dir = mkdtempSync(join(tmpdir(), 'prismora-wrappers-'));
let browser: Browser;
let server: ReturnType<typeof serve>;
const errors: string[] = [];

beforeAll(async () => {
  // Svelte's own compiler, the one @prismora/elements builds with: the wrappers are .svelte files.
  const { compile, compileModule } = await import(Bun.resolveSync('svelte/compiler', join(root, 'packages/elements')));
  for (const [name, entry] of [['vue', 'packages/elements/test/vue/client.ts'], ['svelte', 'packages/elements/test/svelte/client.ts']] as const) {
    const built = await Bun.build({
      entrypoints: [join(root, entry)], outdir: join(dir, name), target: 'browser', minify: false, conditions: ['browser'],
      define: { 'process.env.NODE_ENV': '"production"', __VUE_OPTIONS_API__: 'false', __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false' },
      plugins: [{
        name: 'svelte',
        setup(build) {
          build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { generate: 'client', filename: path }).js.code, loader: 'js' }));
          build.onLoad({ filter: /\.svelte\.[jt]s$/ }, async ({ path }) => ({ contents: compileModule(await Bun.file(path).text(), { generate: 'client', filename: path }).js.code, loader: 'js' }));
        },
      }],
    });
    if (!built.success) throw new Error(built.logs.map(String).join('\n'));
    writeFileSync(join(dir, name, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="icon" href="data:,"><title>${name} wrappers</title></head><body><div id="root"></div><script type="module" src="./client.js"></script></body></html>`);
  }
  server = serve(dir);
  browser = await launch();
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); rmSync(dir, { recursive: true, force: true }); });

for (const name of ['vue', 'svelte']) {
  describe(name, () => {
    let page: Page;
    const prop = <T>(id: string, key: string) => page.evaluate(([i, k]) => (document.getElementById(i!) as unknown as Record<string, unknown>)[k!] as never, [id, key]) as Promise<T>;
    const attr = (id: string, key: string) => page.evaluate(([i, k]) => document.getElementById(i!)!.getAttribute(k!), [id, key]);
    const set = async (key: string, value: unknown) => { await page.evaluate(([k, v]) => (window as unknown as { __set: (k: string, v: unknown) => void }).__set(k as string, v), [key, value] as const); await page.waitForTimeout(60); };
    const out = () => page.locator('#out').textContent();

    beforeAll(async () => {
      page = await browser.newPage();
      page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
      await page.goto(`http://localhost:${server.port}/${name}/`);
      await page.waitForFunction(() => ['pm-app', 'pm-input', 'pm-date-picker', 'pm-checkbox', 'pm-data-table'].every((t) => customElements.get(t)) && document.getElementById('date'));
      await page.waitForTimeout(150);
    });
    afterAll(() => page?.close());

    test('text and numbers are the attributes the element reads, and its properties', async () => {
      expect(await attr('app', 'mobile-nav')).toBe('drawer');
      expect(await attr('app', 'max-tabs')).toBe('4');
      expect(await prop('app', 'mobileNav')).toBe('drawer');
      expect(await prop('app', 'maxTabs')).toBe(4);
      expect(await prop('input', 'iconStart')).toBe('search');
      expect(await prop('input', 'minlength')).toBe(2);
      expect(await page.evaluate(() => document.body.innerHTML)).not.toMatch(/mobilenav|iconstart|maxtabs/i);
    });

    test('an inherited boolean set to false says "off"', async () => {
      expect(await attr('app', 'mobile')).toBe('false');
      expect(await prop('app', 'mobile')).toBe(false);
    });

    test('a prop that changes, or goes away, reaches the element', async () => {
      await set('nav', 'bar');
      expect(await attr('app', 'mobile-nav')).toBe('bar');
      if (name === 'vue') expect(await prop('rating', 'max')).toBe(8);
      await set('icon', undefined);
      if (name === 'vue') expect(await prop('rating', 'max')).toBe(5);
      expect(await attr('input', 'icon-start')).toBeNull();
      expect(await prop<string | undefined>('input', 'iconStart') ?? null).toBeNull();
      await set('icon', 'mail');
      expect(await prop('input', 'iconStart')).toBe('mail');
      // A boolean with a name of two words: on, off and on again. It goes out as the element's attribute
      // (`hide-label`), never as the lowercased prop (`hidelabel`), which no element reads.
      for (const value of [true, false, true]) {
        await set('hide', value);
        expect(await prop('input', 'hideLabel')).toBe(value);
        expect(await attr('input', 'hide-label')).toBe(value ? '' : null);
        expect(await attr('input', 'hidelabel')).toBeNull();
      }
      // A list with a name of two words is set as a property: an attribute cannot hold it.
      expect(await prop<number[]>('table', 'pageSizes')).toEqual([5, 10]);
      await set('sizes', [20, 40]);
      expect(await prop<number[]>('table', 'pageSizes')).toEqual([20, 40]);
      // On unless switched off: `false` must say so.
      expect(await prop('table', 'columnMenu')).toBe(false);
    });

    test('the model follows a control that fires only pm-change', async () => {
      expect(await out()).toBe('2031-03-14|false');
      expect(await prop('date', 'value')).toBe('2031-03-14');
      // A nested control can report changes without becoming the parent model.
      await page.evaluate(() => {
        const nested = Object.assign(document.createElement('input'), { value: 'unrelated' });
        document.getElementById('date')!.append(nested);
        nested.dispatchEvent(new CustomEvent('pm-change', { bubbles: true, composed: true, detail: { value: nested.value } }));
        nested.remove();
      });
      expect(await out()).toBe('2031-03-14|false');
      // What the picker does when a day is chosen.
      await page.evaluate(() => {
        const el = document.getElementById('date') as HTMLElement & { value: string };
        el.value = '2031-04-01';
        el.dispatchEvent(new CustomEvent('pm-change', { bubbles: true, composed: true, detail: { value: el.value } }));
      });
      await page.waitForTimeout(60);
      expect(await out()).toBe('2031-04-01|false');
      // On the box itself: the element is as wide as the page here (no stylesheet is loaded).
      await page.locator('#agree').click({ position: { x: 8, y: 8 } });
      await page.waitForTimeout(60);
      expect(await out()).toBe('2031-04-01|true');
    });
  });
}

test('no errors in either page', () => { expect(errors).toEqual([]); });
