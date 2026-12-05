/**
 * Framework reference apps (examples/*): each production build must render Prismora elements, keep two-way state in
 * sync, fire events, show a toast and switch light/dark through the theme runtime — with zero console errors. The
 * setup files must match what `prismora init` writes (the inline no-flash script is the package's own).
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { noFlashScript } from '@prismora/theme';
import { type Browser, chromium } from 'playwright-core';
import { serve } from './serve';

const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const EXAMPLES = join(import.meta.dir, '../examples');
// Starting Chrome on a busy CI runner can take longer than the 5 s default for hooks.
setDefaultTimeout(30_000);
let browser: Browser;
beforeAll(async () => { browser = await chromium.launch({ executablePath: CHROME, headless: true }); });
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

  for (const c of cases) {
    test(c.name, async () => {
      const server = serve(join(EXAMPLES, c.name, c.out));
      const page = await browser.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      try {
        await page.goto(`http://localhost:${server.port}/`);
        await expect(page.locator('#state').textContent()).resolves.toContain(c.initial);
        // Two-way binding through the shadow DOM input
        await page.locator('pm-input input').fill('Prismora');
        await page.waitForFunction(() => document.querySelector('#state')?.textContent?.includes('Hello Prismora'));
        const before = await page.locator('#state').textContent();
        await page.locator('pm-switch input').click();
        await page.waitForFunction((b) => document.querySelector('#state')?.textContent !== b, before);
        await page.locator('#btn').click();
        await page.waitForFunction(() => document.querySelector('#state')?.textContent?.includes('clicks 1'));
        await expect(page.locator('.pm-toast').count()).resolves.toBe(1);
        // Light/dark through ThemeController, saved for the next visit
        const mode = () => page.evaluate(() => document.documentElement.dataset.mode ?? null);
        // Headless Chrome prefers light, so the first click must show dark.
        await page.locator('#mode').click();
        await page.waitForFunction(() => document.documentElement.dataset.mode === 'dark');
        await page.waitForFunction(() => document.querySelector('#mode')?.textContent?.includes('Light mode'));
        await page.reload();
        await expect(mode()).resolves.toBe('dark');
        await page.waitForFunction(() => /(Light|Dark) mode/.test(document.querySelector('#mode')?.textContent ?? ''));
        expect(errors).toEqual([]);
      } finally {
        await page.close();
        server.stop(true);
      }
    }, 30000);
  }
});
