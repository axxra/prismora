/**
 * Framework integration: each playground's production build must render Prismora elements,
 * keep two-way state in sync, fire events and show a toast — with zero console errors.
 */
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { join } from 'node:path';
import { type Browser, chromium } from 'playwright-core';
import { serve } from './serve';

const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
let browser: Browser;
beforeAll(async () => { browser = await chromium.launch({ executablePath: CHROME, headless: true }); });
afterAll(async () => { await browser?.close(); });

const cases = [
  { name: 'react', initial: 'Hello Ada', toggles: true },
  { name: 'vue', initial: 'Hello Grace', toggles: true },
  { name: 'solid', initial: 'Hello Linus', toggles: false },
  { name: 'astro', initial: 'Hello Margaret', toggles: true, dir: 'dist' },
  { name: 'sveltekit', initial: 'Hello Rosalind', toggles: true, dir: 'build' },
] as { name: string; initial: string; toggles: boolean; dir?: string }[];

describe('framework playgrounds', () => {
  for (const c of cases) {
    test(c.name, async () => {
      const server = serve(join(import.meta.dir, `../playgrounds/${c.name}/${c.dir ?? 'dist'}`));
      const page = await browser.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      try {
        await page.goto(`http://localhost:${server.port}/`);
        await expect(page.locator('#state').textContent()).resolves.toContain(c.initial);
        // Two-way binding through the shadow DOM input
        const input = page.locator('pm-input input');
        await input.fill('Prismora');
        await page.waitForFunction(() => document.querySelector('#state')?.textContent?.includes('Hello Prismora'));
        if (c.toggles) {
          const before = await page.locator('#state').textContent();
          await page.locator('pm-switch input').click();
          await page.waitForFunction((b) => document.querySelector('#state')?.textContent !== b, before);
        }
        await page.locator('#btn').click();
        await page.waitForFunction(() => document.querySelector('#state')?.textContent?.includes('clicks 1'));
        await expect(page.locator('.pm-toast').count()).resolves.toBe(1);
        expect(errors).toEqual([]);
      } finally {
        await page.close();
        server.stop(true);
      }
    }, 30000);
  }
});
