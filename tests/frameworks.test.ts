/**
 * Framework reference apps (examples/*): each production build must render Prismora elements, keep two-way state in
 * sync, fire events, show a toast and switch light/dark through the theme runtime — with zero console errors. The
 * setup files must match what `prismora init` writes (the inline no-flash script is the package's own). The quick
 * start of the docs is built from the page itself, as a reader copies it.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { noFlashScript } from '@prismora/elements/theme';
import { type Browser, chromium } from 'playwright-core';
import ts from 'typescript';
import { checkApp } from './framework-app';
import { CHROME_PATH, serve } from '../tools/browser';

const EXAMPLES = join(import.meta.dir, '../examples');
// Starting Chrome on a busy CI runner can take longer than the 5 s default for hooks.
setDefaultTimeout(30_000);
let browser: Browser;
beforeAll(async () => { browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true }); }, 60_000);
afterAll(async () => { await browser?.close(); });

const cases: { name: string; initial: string; out: string; head: string }[] = [
  { name: 'react-vite', initial: 'Hello Ada', out: 'dist', head: 'index.html' },
  { name: 'nextjs', initial: 'Hello Barbara', out: 'out', head: 'app/layout.tsx' },
  { name: 'vue-vite', initial: 'Hello Grace', out: 'dist', head: 'index.html' },
  { name: 'nuxt', initial: 'Hello Hedy', out: '.output/public', head: 'nuxt.config.ts' },
  { name: 'sveltekit', initial: 'Hello Rosalind', out: 'build', head: 'src/app.html' },
  { name: 'solid-vite', initial: 'Hello Linus', out: 'dist', head: 'index.html' },
  { name: 'angular', initial: 'Hello Katherine', out: 'dist/browser', head: 'src/index.html' },
  { name: 'astro', initial: 'Hello Margaret', out: 'dist', head: 'src/layouts/Layout.astro' },
  { name: 'html', initial: 'Hello Hopper', out: '.', head: 'index.html' },
  { name: 'fyrqo', initial: 'Hello Fyrqo', out: 'dist/static', head: 'fyrqo.config.ts' },
];

describe('framework reference apps', () => {
  test('every example has the files prismora init writes', () => {
    for (const c of cases) {
      const dir = join(EXAMPLES, c.name);
      for (const f of ['prismora.theme.ts', 'prismora.json', 'README.md', 'package.json']) expect(existsSync(join(dir, f)), `${c.name}/${f}`).toBe(true);
      const settings = JSON.parse(readFileSync(join(dir, 'prismora.json'), 'utf8'));
      expect(existsSync(join(dir, settings.css)), `${c.name}: ${settings.css}`).toBe(true);
      const head = readFileSync(join(dir, c.head), 'utf8');
      // Literal copies must match the package's script exactly; framework files import it instead.
      if (head.includes('<script data-prismora>')) expect(head, c.name).toContain(`<script data-prismora>${noFlashScript}</script>`);
      else expect(head, c.name).toMatch(/noFlashScript/);
    }
  });

  for (const c of cases) test(c.name, () => checkApp(browser, join(EXAMPLES, c.name, c.out), c.initial), 30000);
});

test('the quick start of the docs works as printed: its imports, then its markup', async () => {
  const docs = readFileSync(join(import.meta.dir, '../apps/site/src/routes/docs/+page.tsx'), 'utf8');
  /** The first code under the heading of a step. */
  const step = (id: string) => {
    const [, code] = new RegExp(`<h3 id="${id}">[^]*?<Code code=\\{\`([^\`]+)\``).exec(docs) ?? [];
    if (!code) throw new Error(`The quick start has no step "${id}": name the heading this test should read`);
    return code;
  };
  // In the repository, so that the imports find the package as they do in an app.
  const area = join(import.meta.dir, '../.preflight');
  mkdirSync(area, { recursive: true });
  const dir = mkdtempSync(join(area, 'quick-start-'));
  const server = serve(join(dir, 'out'));
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  try {
    writeFileSync(join(dir, 'main.ts'), step('2-load-the-foundation-then-import-what-you-use'));
    const built = await Bun.build({ entrypoints: [join(dir, 'main.ts')], outdir: join(dir, 'out'), target: 'browser', conditions: ['production'] });
    expect(built.logs.map(String)).toEqual([]);
    writeFileSync(join(dir, 'out/index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Quick start</title><link rel="icon" href="data:,"><link rel="stylesheet" href="main.css"></head><body>${step('3-use-it')}<script type="module" src="main.js"></script></body></html>`);
    await page.goto(`http://localhost:${server.port}/`);
    await page.waitForFunction(() => !document.querySelector(':not(:defined)'));
    const look = (selector: string) => page.locator(selector).evaluate((el) => { const c = getComputedStyle(el); return { height: el.getBoundingClientRect().height, border: c.borderTopStyle, font: c.fontFamily }; });
    expect(await page.getByRole('textbox', { name: 'Email' }).isVisible()).toBe(true);
    expect(await look('body > button.pm-button')).toEqual(await look('pm-button button'));
    expect(errors).toEqual([]);
  } finally { await page.close(); server.stop(true); rmSync(dir, { recursive: true, force: true }); }
});

test('the printed start of each framework brings every name that it uses', () => {
  const docs = readFileSync(join(import.meta.dir, '../apps/site/src/routes/docs/frameworks/+page.tsx'), 'utf8');
  // What the framework itself gives to every file.
  const given = 'declare function $state<T>(value: T): T; declare function defineNuxtConfig(config: unknown): unknown;';
  const options: ts.CompilerOptions = { target: ts.ScriptTarget.ESNext, lib: ['lib.esnext.d.ts', 'lib.dom.d.ts'], jsx: ts.JsxEmit.Preserve, experimentalDecorators: true, noImplicitAny: true, noResolve: true, types: [] };
  // No package is read here, so none is found, and what comes from one (JSX, the event of a handler) has no type.
  const unread = [2307, 2882, 7006, 7026];
  const missing = ['react-next-js', 'vue-3-nuxt', 'svelte-5-sveltekit', 'solid', 'angular'].map((id) => {
    const section = docs.split(`<h2 id="${id}">`)[1]?.split('<h2 ')[0] ?? '';
    const starts = [...section.matchAll(/<Code(?: \w+="[^"]*")* code=\{`((?:\\.|[^`\\])*)`\}/g)].map(([, code = '']) => code.replace(/\\([`$/])/g, '$1'))
      .map((code) => { const at = code.indexOf('<script'); return at < 0 ? code : code.slice(code.indexOf('>', at) + 1, code.indexOf('</script', at)); }).filter((code) => /^\s*(?:\/\/.*\n)?import /.test(code));
    return [id, starts.length > 0, ...starts.flatMap((start) => {
      const host = ts.createCompilerHost(options);
      const read = host.getSourceFile.bind(host);
      host.getSourceFile = (name, target) => (name === 'start.tsx' ? ts.createSourceFile(name, `${start}\n${given}`, target) : read(name, target));
      const program = ts.createProgram(['start.tsx'], options, host);
      const file = program.getSourceFile('start.tsx');
      return [...program.getSyntacticDiagnostics(file), ...program.getSemanticDiagnostics(file)]
        .filter(({ code }) => !unread.includes(code)).map(({ messageText }) => ts.flattenDiagnosticMessageText(messageText, ' '));
    })];
  });
  expect(missing).toEqual(['react-next-js', 'vue-3-nuxt', 'svelte-5-sveltekit', 'solid', 'angular'].map((id) => [id, true]));
});

test('fyrqo example registers feature controls only on their pages and the dialog only on activation', async () => {
  const server = serve(join(EXAMPLES, 'fyrqo', 'dist/static'));
  const base = `http://localhost:${server.port}`;
  try {
    for (const direct of [true, false]) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const gate = Promise.withResolvers<void>();
      try {
        await page.goto(base + (direct ? '/help' : '/'));
        await page.waitForSelector('#mode:defined');
        if (direct) {
          expect(await page.evaluate(() => !!customElements.get('pm-switch'))).toBe(false);
        } else {
          await page.waitForSelector('pm-switch:defined');
          expect(await page.evaluate(() => !!customElements.get('pm-card'))).toBe(false);
          expect(await page.locator('.pm-card').evaluate((el) => getComputedStyle(el).display)).toBe('flex');
          const badge = page.locator('.pm-badge');
          await badge.waitFor();
          // A flex parent blockifies inline-flex. Both layouts must keep the badge recipe.
          expect(await badge.evaluate(el => {
            const style = getComputedStyle(el);
            return style.display.endsWith('flex') && parseFloat(style.paddingInlineStart) > 0;
          })).toBe(true);
          expect(await page.evaluate(() => !!customElements.get('pm-badge'))).toBe(false);
          await page.locator('pm-switch input').click();
          await page.waitForFunction(() => document.querySelector('#state')?.textContent?.includes('notifications on'));
          // Committing a name also sends pm-change. Only the switch controls the notification choice.
          const input = page.locator('pm-input input');
          await input.fill('Sam');
          await input.blur();
          await page.waitForFunction(() => document.querySelector('#state')?.textContent?.includes('Hello Sam'));
          expect(await page.locator('#state').textContent()).toContain('notifications on');
          await page.getByRole('link', { name: 'Help' }).click();
          await page.waitForURL('**/help');
          expect(await page.evaluate(() => !!customElements.get('pm-switch'))).toBe(true);
        }
        const button = page.getByRole('button', { name: 'Open help' });
        await button.waitFor();
        expect(await button.evaluate((el) => !!el.closest('[data-animate]'))).toBe(false);
        await button.focus();
        expect(await page.evaluate(() => !!customElements.get('pm-dialog'))).toBe(false);
        const requested = Promise.withResolvers<void>();
        await page.route('**/*.js', async (route) => {
          requested.resolve();
          await gate.promise;
          await route.continue();
        });
        if (direct) await button.tap(); else await button.press('Enter');
        await requested.promise;
        await page.getByText('Loading', { exact: true }).waitFor();
        gate.resolve();
        await page.locator('pm-dialog[open]').waitFor({ state: 'attached' });
        await page.keyboard.press('Escape');
        await page.locator('pm-dialog[open]').waitFor({ state: 'detached' });
        expect(errors).toEqual([]);
      } finally { gate.resolve(); await page.close(); }
    }
  } finally { server.stop(true); }
}, 60_000);
