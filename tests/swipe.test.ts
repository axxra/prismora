/**
 * A row that swipes (pm-scroll-area orientation="horizontal"): on a phone its content stays on one row the reader
 * swipes, arrows show at a side only while more is past it and move the row, `when` turns it on and off with a media
 * query, and none of it moves the page when the script starts.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import { type Browser, type Page, devices } from 'playwright-core';
import { eventually, launch, serve } from './serve';

setDefaultTimeout(20_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
let page: Page;
const errors: string[] = [];
const url = () => `http://localhost:${server.port}/tests/fixtures/swipe.html`;

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
  const { defaultBrowserType: _, ...phone } = devices['iPhone 13'];
  page = await (await browser.newContext({ ...phone, reducedMotion: 'reduce' })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url());
  await page.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready);
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

/** The row's state once it has measured: which sides have more, which arrows show, and its sizes. */
const state = (id: string) => page.evaluate(async (id) => {
  const el = document.getElementById(id) as HTMLElement & { updateComplete: Promise<unknown> };
  await el.updateComplete;
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  await el.updateComplete;
  const box = el.shadowRoot?.querySelector<HTMLElement>('.pm-scroll-area');
  const shown = [...(el.shadowRoot?.querySelectorAll<HTMLElement>('.pm-scroll-arrow') ?? [])]
    .filter((b) => b.hasAttribute('data-shown') && getComputedStyle(b).opacity !== '0').map((b) => b.dataset.side);
  const row = el.querySelector<HTMLElement>('.pm-cluster');
  return {
    more: box?.dataset.more ?? '', shown, tabindex: box?.getAttribute('tabindex') ?? null,
    scroll: Math.round(box?.scrollLeft ?? 0), overflow: (box?.scrollWidth ?? 0) - (box?.clientWidth ?? 0),
    rowHeight: row?.getBoundingClientRect().height ?? 0, itemHeight: row?.firstElementChild?.getBoundingClientRect().height ?? 0,
    pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
}, id);

describe('a row that swipes, on a phone', () => {
  test('its content stays on one row inside it, and the page does not scroll sideways', async () => {
    const s = await state('phone');
    expect(s.overflow).toBeGreaterThan(0);
    expect(s.rowHeight).toBeLessThan(s.itemHeight * 1.5);
    expect(s.pageOverflow).toBe(0);
    expect(errors).toEqual([]);
  });

  test('at the start only the end arrow shows; it moves the row, then both show; at the end only the start one', async () => {
    expect((await state('phone')).shown).toEqual(['end']);
    await page.locator('#phone').locator('.pm-scroll-arrow[data-side="end"]').click();
    const mid = await state('phone');
    expect(mid.scroll).toBeGreaterThan(0);
    expect(mid.shown).toEqual(mid.scroll >= mid.overflow - 1 ? ['start'] : ['start', 'end']);
    await page.locator('#phone').evaluate((el) => el.shadowRoot?.querySelector('.pm-scroll-area')?.scrollTo({ left: 1e5 }));
    expect((await state('phone')).shown).toEqual(['start']);
    await page.locator('#phone').locator('.pm-scroll-arrow[data-side="start"]').click();
    expect((await state('phone')).scroll).toBeLessThan(mid.overflow);
  });

  // A swipe is the browser's own scrolling: the box overflows sideways and lets touch pan it. (Headless Chrome does
  // not turn synthetic touches into scrolling, so the swipe itself is not driven here.)
  test('a swipe pans it: the box scrolls sideways and touch may pan it', async () => {
    const css = await page.locator('#always').evaluate((el) => {
      const box = el.shadowRoot?.querySelector<HTMLElement>('.pm-scroll-area');
      const cs = box ? getComputedStyle(box) : null;
      return { x: cs?.overflowX, y: cs?.overflowY, touch: cs?.touchAction };
    });
    expect(css.x).toBe('auto');
    expect(css.y).toBe('hidden');
    expect(['auto', 'manipulation', 'pan-x', 'pan-x pan-y']).toContain(css.touch ?? '');
    expect((await state('always')).overflow).toBeGreaterThan(0);
  });

  test('the box can be focused and scrolled with the keyboard; the arrows are not tab stops', async () => {
    const s = await state('always');
    expect(s.tabindex).toBe('0');
    const arrows = await page.locator('#always').evaluate((el) => [...(el.shadowRoot?.querySelectorAll('.pm-scroll-arrow') ?? [])].map((b) => b.getAttribute('tabindex')));
    expect(arrows).toEqual(['-1', '-1']);
  });

  test('right to left: the end arrow shows at the start, and moves the row toward its end', async () => {
    await page.evaluate(() => { document.documentElement.dir = 'rtl'; });
    await page.locator('#always').evaluate((el) => el.shadowRoot?.querySelector('.pm-scroll-area')?.scrollTo({ left: 0 }));
    expect((await state('always')).shown).toEqual(['end']);
    const side = await page.locator('#always').evaluate((el) => {
      const box = el.getBoundingClientRect();
      const end = el.shadowRoot?.querySelector('.pm-scroll-arrow[data-side="end"]')?.getBoundingClientRect();
      return end ? (end.left - box.left < box.width / 2 ? 'left' : 'right') : 'none';
    });
    expect(side).toBe('left');
    await page.locator('#always').locator('.pm-scroll-arrow[data-side="end"]').click();
    const left = await page.locator('#always').evaluate((el) => el.shadowRoot?.querySelector('.pm-scroll-area')?.scrollLeft ?? 0);
    expect(left).toBeLessThan(0);
    await page.evaluate(() => { document.documentElement.dir = 'ltr'; });
  });

  test('a row that fits has no arrows and no tab stop', async () => {
    const s = await state('fits');
    expect(s.shown).toEqual([]);
    expect(s.tabindex).toBeNull();
  });
});

describe('when its media query does not match', () => {
  test('a wide screen lays the row out as usual: it wraps, no box, no arrows', async () => {
    // A media query's change reaches the page at a frame of the browser's choosing: on a busy machine after a measure.
    await page.setViewportSize({ width: 1200, height: 800 });
    await eventually(async () => {
      const s = await state('phone');
      expect(s.overflow).toBeLessThanOrEqual(0);
      expect(s.shown).toEqual([]);
      expect(s.tabindex).toBeNull();
    });
    await page.setViewportSize({ width: 390, height: 664 });
    await eventually(async () => expect((await state('phone')).shown).toEqual(['end']));
  });
});

describe('before the script runs', () => {
  /** Where each row sits and how tall it is, on a page whose script is blocked (as before it runs) or runs. */
  const rows = async (script: boolean) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 664 } });
    const p = await ctx.newPage();
    // Blocked, the elements stay undefined: the page as the stylesheet alone lays it out, for as long as needed.
    if (!script) await p.route('**/prismora.standalone.js', (route) => route.abort());
    await p.goto(url(), { waitUntil: script ? 'load' : 'commit' });
    await p.waitForFunction((script) => !!document.getElementById('fits') && document.fonts.status === 'loaded'
      && getComputedStyle(document.body).display === 'grid' && (!script || (window as unknown as { __ready?: boolean }).__ready), script);
    await p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const out = await p.evaluate(() => ['phone', 'always'].map((id) => {
      const r = document.getElementById(id)?.getBoundingClientRect();
      return { id, top: Math.round(r?.top ?? 0), height: Math.round(r?.height ?? 0) };
    }));
    await ctx.close();
    return out;
  };

  test('a row is one already, so nothing moves when it starts', async () => {
    expect(await rows(false)).toEqual(await rows(true));
  });
});
