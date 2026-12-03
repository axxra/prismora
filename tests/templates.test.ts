/**
 * Templates are meant to be used as they are, so they are tested like an app (against the built site's preview pages):
 *
 *   - no template is wider than the screen at 320, 820, 1280 and 1920 px;
 *   - every application page highlights its own item in the navigation;
 *   - a template with a behaviour module works: each of its controls changes something, and its loading, empty and
 *     error states can be reached.
 *
 * Needs the site build (cd apps/site && bun run build).
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import { type Browser, type BrowserContext, type Page, chromium } from 'playwright-core';
import { PATTERNS, PATTERN_ROUTES } from '../packages/elements/src/patterns';
import { serve } from './serve';

setDefaultTimeout(60_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
const errors: string[] = [];
const contexts: BrowserContext[] = [];

beforeAll(async () => {
  server = serve(join(import.meta.dir, '../apps/site/build'));
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome' });
});
afterAll(async () => { await browser?.close(); server?.stop(true); });

async function open(id: string, width: number, query = '', height = 800): Promise<Page> {
  const touch = width < 1024;
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce', acceptDownloads: true });
  contexts.push(ctx);
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => errors.push(`${id} ${width}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(`${id} ${width}: ${m.text()}`); });
  await page.goto(`http://localhost:${server.port}/examples/${id}/preview${query ? `?${query}` : ''}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !document.querySelector(':not(:defined)'));
  await page.waitForTimeout(200);
  return page;
}
const done = async (page: Page) => { await page.context().close(); };

/** Elements whose right edge is past the viewport (scroll lanes and their content do not count). */
const overflow = (page: Page) => page.evaluate(() => {
  const wide = document.documentElement.scrollWidth - innerWidth;
  if (wide <= 1) return [];
  const out: string[] = [];
  for (const el of document.querySelectorAll<HTMLElement>('[data-pm-preview] *')) {
    const r = el.getBoundingClientRect();
    if (r.width && r.right > innerWidth + 1 && !el.closest('.pm-scroll-x, .pm-table-scroll, [data-scroll]')) out.push(`${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? `.${el.className.split(' ')[0]}` : ''} +${Math.round(r.right - innerWidth)}px`);
    if (out.length >= 4) break;
  }
  return out.length ? out : [`document is ${wide}px wider than the screen`];
});

describe('every template', () => {
  for (const width of [320, 820, 1280, 1920]) {
    test(`fits a ${width}px screen`, async () => {
      const page = await open(PATTERNS[0]!.id, width);
      const wide: Record<string, string[]> = {};
      for (const p of PATTERNS) {
        await page.goto(`http://localhost:${server.port}/examples/${p.id}/preview`, { waitUntil: 'load' });
        await page.waitForFunction(() => !document.querySelector(':not(:defined)'));
        await page.waitForTimeout(120);
        const o = await overflow(page);
        if (o.length) wide[p.id] = o;
      }
      await done(page);
      expect(wide).toEqual({});
    }, 240_000);
  }

  test('an application page highlights its own item in the navigation', async () => {
    const route = (id: string) => Object.entries(PATTERN_ROUTES).find(([, v]) => v === id)?.[0];
    const page = await open(PATTERNS[0]!.id, 1280);
    const wrong: string[] = [];
    for (const p of PATTERNS.filter((x) => x.app)) {
      await page.goto(`http://localhost:${server.port}/examples/${p.id}/preview`, { waitUntil: 'load' });
      await page.waitForFunction(() => !document.querySelector(':not(:defined)'));
      const state = await page.evaluate(() => ({
        // The preview rewrites links to other templates: the template id is the path segment after /examples/.
        current: [...document.querySelectorAll('pm-nav-item[current]')].map((i) => i.getAttribute('href')?.match(/\/examples\/([^/]+)/)?.[1] ?? ''),
        all: [...document.querySelectorAll('pm-nav-item')].map((i) => i.getAttribute('href')?.match(/\/examples\/([^/]+)/)?.[1] ?? ''),
      }));
      if (state.current.length > 1) wrong.push(`${p.id}: ${state.current.length} current items`);
      // A page that is in the navigation is the current item; a page that is not (profile) highlights nothing.
      if (state.all.includes(p.id) ? state.current[0] !== p.id : state.current.length) wrong.push(`${p.id}: current is ${state.current[0] ?? 'nothing'} (route ${route(p.id)})`);
    }
    await done(page);
    expect(wrong).toEqual([]);
  });

  test('a template with states shows each of them', async () => {
    for (const p of PATTERNS.filter((x) => x.states?.length)) {
      for (const state of p.states!) {
        const page = await open(p.id, 1280, `state=${state}`);
        const shown = await page.evaluate((s) => {
          const region = document.querySelector<HTMLElement>('[data-pm-preview] [data-state]')!;
          const visible = (el: Element) => (el as HTMLElement).getClientRects().length > 0;
          const parts = [...region.querySelectorAll('[data-show]')];
          return { state: region.dataset.state, on: parts.filter(visible).map((e) => e.getAttribute('data-show')), has: parts.some((e) => e.getAttribute('data-show')!.split(' ').includes(s)) };
        }, state);
        expect(shown.has, `${p.id} has a part for "${state}"`).toBe(true);
        expect(shown.state).toBe(state);
        expect(shown.on.length, `${p.id} ${state}: something is shown`).toBeGreaterThan(0);
        for (const on of shown.on) expect(on!.split(' ')).toContain(state);
        await done(page);
      }
    }
  });
});

describe('orders: every control works', () => {
  const rows = (page: Page) => page.locator('pm-data-table tbody:not(.pm-dt-pinned) tr').count();
  const summary = (page: Page) => page.locator('[data-ref="summary"]').innerText();
  const regionState = (page: Page) => page.locator('[data-ref="region"]').getAttribute('data-state');
  const toasts = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.pm-toast')].map((x) => x.textContent?.replace(/\s+/g, ' ').trim()).join(' | '));

  test('filters narrow the table, and the empty state clears them', async () => {
    const page = await open('orders', 1280);
    expect(await rows(page)).toBe(10);
    expect(await summary(page)).toBe('48 orders');
    expect(await page.locator('[data-ref="clear"]').isVisible()).toBe(false);

    await page.locator('pm-segment[value="Pending"]').click();
    expect(await summary(page)).toBe('8 of 48 orders');
    expect(await rows(page)).toBe(8);
    expect(await page.locator('[data-ref="clear"]').isVisible()).toBe(true);
    expect(await page.locator('pm-data-table tbody tr').first().innerText()).toContain('Pending');

    await page.locator('[data-ref="search"] input').fill('hopper');
    await page.waitForFunction(() => /^\d+ of 48 orders$/.test(document.querySelector('[data-ref="summary"]')!.textContent ?? ''));
    const narrowed = Number((await summary(page)).split(' ')[0]);
    expect(narrowed).toBeLessThan(8);

    await page.locator('[data-ref="search"] input').fill('zzzz');
    await page.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'empty');
    expect(await page.locator('pm-empty-state').isVisible()).toBe(true);
    expect(await page.locator('pm-data-table').isVisible()).toBe(false);
    await page.locator('pm-empty-state pm-button').click();
    expect(await regionState(page)).toBe('ready');
    expect(await summary(page)).toBe('48 orders');
    expect(await page.locator('[data-ref="search"] input').inputValue()).toBe('');

    // Channel select.
    await page.evaluate(() => {
      const select = document.querySelector('[data-ref="channel"]') as HTMLElement & { value: string };
      select.value = 'Store';
      select.dispatchEvent(new CustomEvent('pm-change', { bubbles: true, detail: { value: 'Store' } }));
    });
    expect(await summary(page)).toMatch(/^\d+ of 48 orders$/);
    expect((await page.locator('pm-data-table tbody tr').allInnerTexts()).every((t) => t.includes('Store'))).toBe(true);
    await done(page);
  });

  test('selection shows the bulk actions; a row opens the detail pane; refund asks first', async () => {
    const page = await open('orders', 1280);
    const bulk = page.locator('[data-action="bulk-paid"]');
    expect(await bulk.isVisible()).toBe(false);
    await page.locator('pm-segment[value="Pending"]').click();
    await page.locator('pm-data-table tbody tr .pm-select-cell input').first().check();
    await page.locator('pm-data-table tbody tr .pm-select-cell input').nth(1).check();
    await bulk.waitFor({ state: 'visible' });
    await bulk.click();
    expect(await toasts(page)).toContain('2 marked as paid');
    expect(await summary(page)).toBe('6 of 48 orders');
    expect(await bulk.isVisible()).toBe(false);

    // Detail pane.
    await page.locator('pm-segment[value="all"]').click();
    const first = page.locator('pm-data-table tbody tr').first();
    const id = (await first.locator('td').nth(1).innerText()).trim();
    await first.locator('td').nth(2).click();
    await page.waitForFunction(() => document.querySelector('pm-app')!.hasAttribute('detail-open'));
    expect(await page.locator('[data-ref="detail-title"]').innerText()).toBe(`Order ${id}`);
    expect(await page.locator('[data-ref="detail-customer"]').innerText()).not.toBe('');
    const status = await page.locator('[data-ref="detail-status"]').innerText();
    expect(['Paid', 'Shipped']).toContain(status);
    // Refund: a confirmation first, then the status changes in the pane and in the table.
    await page.locator('[data-action="refund"]').click();
    const dialog = page.locator('dialog[role="alertdialog"]');
    await dialog.waitFor({ state: 'visible' });
    expect(await dialog.innerText()).toContain(`Refund order ${id}?`);
    await dialog.locator('button', { hasText: 'Refund' }).click();
    await page.waitForFunction(() => document.querySelector('[data-ref="detail-status"]')!.textContent === 'Refunded');
    expect(await first.innerText()).toContain('Refunded');
    expect(await page.locator('[data-action="refund"]').isVisible()).toBe(false);
    await page.locator('[data-action="close-detail"]').click();
    expect(await page.evaluate(() => document.querySelector('pm-app')!.hasAttribute('detail-open'))).toBe(false);
    await done(page);
  });

  test('new order, refresh, export and the error state', async () => {
    const page = await open('orders', 1280);
    await page.locator('[data-action="new"]').click();
    const dialog = page.locator('pm-dialog[data-ref="new-order"]');
    await page.waitForFunction(() => (document.querySelector('pm-dialog[data-ref="new-order"]') as HTMLElement & { open: boolean }).open);
    await dialog.locator('pm-input[name="customer"] input').fill('Mary Jackson');
    await dialog.locator('pm-input[name="email"] input').fill('mary@example.com');
    await dialog.locator('pm-button[type="submit"]').click();
    await page.waitForFunction(() => document.querySelector('[data-ref="summary"]')!.textContent === '49 orders');
    const firstRow = await page.locator('pm-data-table tbody tr').first().innerText();
    expect(firstRow).toContain('#4822');
    expect(firstRow).toContain('Mary Jackson');
    expect(firstRow).toContain('Pending');
    expect(await toasts(page)).toContain('Order #4822 created');
    expect(await toasts(page)).not.toContain('Demo form');

    // Refresh: skeleton, then the rows again.
    await page.locator('.pm-filter-bar [data-action="refresh"]').click();
    expect(await regionState(page)).toBe('loading');
    expect(await page.locator('[data-show="loading"]').isVisible()).toBe(true);
    await page.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'ready');
    expect(await rows(page)).toBe(10);

    // Export downloads a CSV of what the filters show.
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="export"]').click()]);
    expect(download.suggestedFilename()).toBe('orders.csv');
    await done(page);

    // Error state: "Try again" loads the rows.
    const failed = await open('orders', 1280, 'state=error');
    expect(await failed.locator('pm-alert[data-show="error"]').isVisible()).toBe(true);
    await failed.locator('pm-alert [data-action="refresh"]').click();
    await failed.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'ready');
    expect(await failed.locator('pm-data-table').isVisible()).toBe(true);
    await done(failed);
  });

  test('on a phone in native mode a row opens the order full screen, with its action pinned', async () => {
    const page = await open('orders', 390, 'mobile=native', 844);
    await page.locator('pm-data-table tbody tr').first().locator('td').nth(2).click();
    await page.waitForFunction(() => document.querySelector('pm-app')!.hasAttribute('detail-open'));
    const pane = await page.locator('aside.pm-app-detail').boundingBox();
    expect(pane!.width).toBeGreaterThanOrEqual(389);
    expect(await page.locator('[data-ref="detail-title"]').isVisible()).toBe(true);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('pm-app')!.hasAttribute('detail-open'));
    await done(page);
  });

  test('no errors were logged', () => { expect(errors).toEqual([]); });
});
