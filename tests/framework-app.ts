/**
 * What every framework app must do in the browser, built from examples/* (tests/frameworks.test.ts) or from the same
 * example against another framework version (tests/framework-versions.test.ts): render the elements, keep two-way
 * state in sync, fire events, show a toast and switch light/dark through the theme runtime, with no console errors.
 */
import { expect } from 'bun:test';
import type { Browser } from 'playwright-core';
import { serve } from './serve';

export async function checkApp(browser: Browser, dir: string, initial: string) {
  const server = serve(dir);
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  try {
    await page.goto(`http://localhost:${server.port}/`);
    await expect(page.locator('#state').textContent()).resolves.toContain(initial);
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
}
