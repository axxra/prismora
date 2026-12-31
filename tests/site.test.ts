/**
 * Site + theme generator end-to-end on the static build (apps/site/build).
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pixelmatch from 'pixelmatch';
import { type Browser, type Page } from 'playwright-core';
import { PNG } from 'pngjs';
import { importThemeUrl } from '../packages/mcp/src/tools';
import type { PmDialog } from '../packages/elements/src/components/dialog';
import { STYLE_COLORS, STYLE_CONTROLS, type ThemeConfig, buildThemeCss, decodeTheme, encodeTheme, figmaLibrary, parseThemeConfig } from '../packages/elements/src/theme';
import { VERSION } from '../packages/elements/src/version';
import { DOC_NAV } from '../apps/site/src/lib/docs';
import { versionList } from '../apps/site/src/lib/versions';
import { BROWSER, arrived, eventually, hydrated, launch, rendering, serve, settle, tap, until, updated } from './serve';
import { SITE_BUILD, sitePages } from '../tools/browser';

declare global {
  interface Window {
    /** What changed in the site header after the served page was read (set by the test that watches it). */
    __headerChanges?: () => { changed: string[]; whenDefined: number };
  }
}

// Firefox and WebKit take a page over later than Chrome: the default of five seconds is too short for them.
// A test may take long on a busy CI runner's WebKit; its waits end as soon as the page is there, so a fast run stays fast.
setDefaultTimeout(120_000);
/** How long to wait for a transition or sheet to finish: seconds on a slow WebKit runner. */
const SETTLE = 15_000;
let browser: Browser;
let server: ReturnType<typeof serve>;
let base: string;
beforeAll(async () => {
  server = serve(join(import.meta.dir, '../apps/site/build'));
  base = `http://localhost:${server.port}`;
  browser = await launch();
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

/** How `open` shows a page: a phone, or a window of another size; `before` runs on the page before it loads anything. */
interface OpenOptions {
  phone?: boolean;
  viewport?: { width: number; height: number };
  reducedMotion?: 'reduce' | 'no-preference';
  before?: (page: Page) => Promise<unknown>;
  /** false: the page is handed back as soon as the server has answered, before its scripts have started. */
  started?: boolean;
}
async function open(path: string, how: boolean | OpenOptions = false) {
  const { phone = false, viewport, reducedMotion, before, started = true } = typeof how === 'boolean' ? { phone: how } : how;
  // No service worker: these pages are left and reloaded mid-load, and Firefox has the worker report every request
  // that was let go as a failed load. The worker is not what these tests look at.
  const ctx = await browser.newContext(phone
    ? { viewport: viewport ?? { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, serviceWorkers: 'block', ...(reducedMotion ? { reducedMotion } : {}) }
    : { viewport: viewport ?? { width: 1440, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'], serviceWorkers: 'block', ...(reducedMotion ? { reducedMotion } : {}) });
  // A document being thrown away (the page left, a gallery frame with it) can have its pending work rejected with no
  // reason: Firefox reports that as an uncaught `undefined`. Measured: every one came after the frame's pagehide. Only
  // those are let go here; a rejection while the document is still in use reaches the report as before.
  await ctx.addInitScript(() => {
    let leaving = false;
    addEventListener('pagehide', () => { leaving = true; });
    addEventListener('unhandledrejection', (e) => { if (leaving) e.preventDefault(); });
  });
  const page = await ctx.newPage();
  // An object logged as an error is turned into text in the page, as it is logged: Firefox hands the test only a handle
  // to it, which is gone once the page is left.
  await page.addInitScript(() => {
    const log = console.error.bind(console);
    const text = (v: unknown) => v instanceof Error ? `${v.name}: ${v.message} ${(v.stack ?? '').split('\n').slice(0, 3).join(' ← ')}`
      : typeof v === 'object' && v !== null ? (() => { try { return `${Object.prototype.toString.call(v)} ${JSON.stringify(v)}`; } catch { return String(v); } })() : v;
    console.error = (...args: unknown[]) => log(...args.map(text));
  });
  const errors: string[] = [];
  // A script or stylesheet download that leaving the page cut short (Firefox's and WebKit's wordings) is not an error
  // of the page; any other load failure still is.
  // Firefox's wording for a font download cut short the same way (NS_BINDING_ABORTED).
  // Firefox 162 (Playwright 1.66) crosses from one document to the next with the view transition site.css asks for
  // (`@view-transition`), and reports "Skipped ViewTransition due to document being hidden" when the page being left
  // is hidden by then: a test that goes straight to another address, not something a reader's page does wrong.
  const cutShort = /^((TypeError: )?error loading dynamically imported module|(TypeError: )?Importing a module script failed|(Error: )?Unable to preload CSS for)|downloadable font: download failed .*status=2152398850|Skipped ViewTransition due to document being hidden/;
  // Each error names the page it happened on and where it came from, so a rare one explains itself in the report.
  const where = () => new URL(page.url()).pathname;
  page.on('pageerror', (e) => { if (!cutShort.test(e.message)) errors.push(`${e.message || `${e.name}: (no message)`} [on ${where()}] ${(e.stack ?? '').split('\n').slice(0, 3).join(' ← ')}`.trim()); });
  page.on('console', async (m) => {
    if (m.type() !== 'error' || cutShort.test(m.text())) return;
    const at = m.location(), on = where();
    // Firefox gives a logged object as `JSHandle@object`: say what it holds instead.
    const text = m.text().includes('JSHandle@')
      ? (await Promise.all(m.args().map((a) => a.evaluate((v: unknown) => (v instanceof Error ? `${v.name}: ${v.message}` : (() => { try { return JSON.stringify(v); } catch { return String(v); } })())).catch(() => '(gone)')))).join(' ')
      : m.text();
    errors.push(`${text || '(empty console error)'} [on ${on}] ${at.url ? `${at.url}:${at.lineNumber}` : ''}`.trim());
  });
  await before?.(page);
  if (!started) {
    await page.goto(base + path, { waitUntil: 'commit' });
    return { page, errors, close: () => ctx.close() };
  }
  await page.goto(base + path);
  await hydrated(page);
  // Started is not drawn: each element has rendered what the start-up handed it, and a frame has shown it.
  await updated(page);
  return { page, errors, close: () => ctx.close() };
}
const seedField = (p: Page) => p.locator('.cf input.pm-input').first();
/** Display settings is Prismora's drawer: the element is the host, the box people see is the dialog inside it. */
const settingsBox = (p: Page) => p.locator('#site-settings dialog[open]').evaluate((dialog) => {
  if (!(dialog instanceof HTMLDialogElement)) throw new Error('Expected the display settings dialog');
  const box = dialog.getBoundingClientRect();
  return { open: dialog.open, x: box.x, y: box.y, width: box.width, height: box.height, backdrop: getComputedStyle(dialog).backdropFilter };
});
const accentBg = (p: Page) => p.locator('.pane pm-button .pm-button').first().evaluate((el) => getComputedStyle(el).backgroundColor);

describe('site', () => {
  test('component page: playground changes markup and code', async () => {
    const { page, errors, close } = await open('/components/button');
    try {
      // Props open from the toolbar, a dropdown that keeps the preview its whole width.
      await page.click('#pg-props-btn');
      await page.waitForFunction(() => ((e) => !!e && (e.matches(':popover-open') || (e as HTMLElement & { open?: boolean }).open === true))(document.getElementById('pg-props')));
      await page.selectOption('#pg-variant', 'outline');
      await eventually(async () => expect(await page.locator('pm-code-block pre').first().textContent()).toContain('variant="outline"'));
      await page.locator('pm-segment', { hasText: 'React' }).click();
      expect(await page.locator('pm-code-block pre').first().textContent()).toContain("from '@prismora/elements/react'");
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('display settings work with storage blocked', async () => {
    const { page, errors, close } = await open('/', {
      before: (p) => p.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Storage blocked', 'SecurityError'); } });
      }),
      reducedMotion: 'reduce',
    });
    try {
      expect(errors).toEqual([]);
      await page.getByRole('button', { name: 'Display settings' }).click();
      await page.selectOption('#ts-theme', 'rose');
      await page.waitForSelector('html[data-theme="rose"]', { timeout: SETTLE });
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('navigating to docs only registers the elements the visit needs', async () => {
    const { page, errors, close } = await open('/');
    try {
      await page.locator('a[href="/docs"]:visible').first().click();
      await page.waitForURL('**/docs');
      const preserved = await page.evaluate(async () => {
        const define = customElements.define.bind(customElements);
        customElements.define = define;
        document.body.append(document.createElement('pm-unknown-demo'), document.createElement('pm-calendar'));
        await customElements.whenDefined('pm-calendar');
        return customElements.define === define;
      });
      expect(preserved).toBe(true);
      expect(await page.evaluate(() => !!customElements.get('pm-kanban'))).toBe(false);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('header theme switch restyles the site; component stage keeps its own theme', async () => {
    const { page, errors, close } = await open('/components/button');
    try {
      const accent = (sel: string) => page.evaluate((s) => getComputedStyle(document.querySelector(s)!).getPropertyValue('--pm-color-accent-solid'), sel);
      const site0 = await accent('html');
      const stage0 = await accent('.stage');
      await page.getByRole('button', { name: 'Display settings' }).click();
      await page.selectOption('#ts-theme', 'rose');
      // Applied inside a view transition, which starts later in WebKit than a fixed pause allows for.
      await page.waitForFunction((was) => getComputedStyle(document.documentElement).getPropertyValue('--pm-color-accent-solid') !== was, site0, { timeout: SETTLE }).catch(() => undefined);
      expect(await accent('html')).not.toBe(site0);
      expect(await accent('.stage')).toBe(stage0);
      await page.keyboard.press('Escape'); // close the display settings
      // Its exit transition covers the page until it has run; a slow WebKit takes seconds.
      await page.waitForFunction(() => (document.getElementById('site-settings') as HTMLElement & { open?: boolean } | null)?.open !== true, undefined, { timeout: SETTLE });
      await page.click('#appearance-btn');
      await page.selectOption('#tp-theme', 'forest');
      await page.waitForFunction((was) => getComputedStyle(document.querySelector('.stage')!).getPropertyValue('--pm-color-accent-solid') !== was, stage0, { timeout: SETTLE }).catch(() => undefined);
      expect(await accent('.stage')).not.toBe(stage0);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('Appearance keeps the native sliders through a drag, keyboard changes and reset', async () => {
    const { page, errors, close } = await open('/components/button', { reducedMotion: 'reduce' });
    try {
      await page.click('#appearance-btn');
      for (const key of ['radius', 'density']) {
        const slider = page.locator(`#tp-${key}`);
        await slider.scrollIntoViewIfNeeded();
        const original = await slider.elementHandle();
        const box = await slider.boundingBox();
        if (!box) throw new Error(`Missing ${key} slider`);
        const move = (part: number) => page.mouse.move(box.x + part * box.width, box.y + box.height / 2, { steps: 4 });
        // A click alone still works if the first input event replaces the range under the pointer.
        await move(0.3);
        await page.mouse.down();
        const start = Number(await slider.inputValue());
        await move(0.85);
        expect(Number(await slider.inputValue())).toBeGreaterThan(start);
        await move(0.1);
        expect(Number(await slider.inputValue())).toBeLessThan(start);
        await page.mouse.up();
        // Adding a changed-count badge must not move the track away from the pointer.
        expect((await slider.boundingBox())?.x).toBeCloseTo(box.x, 0);
        await slider.press('End');
        const max = await slider.getAttribute('max');
        if (max === null) throw new Error(`Missing upper bound for ${key}`);
        expect(await slider.inputValue()).toBe(max);
        expect(await page.locator(`#tps-${key}`).inputValue()).toBe(max);
        expect(await page.locator(`output[for=tp-${key}]`).textContent()).toBe(key === 'radius' ? `${max} px` : `${max}×`);
        expect(await page.locator('.stage').evaluate((el, k) => getComputedStyle(el).getPropertyValue('--pm-' + k).trim(), key))
          .toBe(key === 'radius' ? `${max}px` : max);
        expect(await original.evaluate((el) => el.isConnected)).toBe(true);
      }
      await page.locator('#appearance').getByRole('button', { name: 'Reset' }).click();
      expect(await page.locator('#appearance output').allTextContents()).toEqual(['Theme default', 'Theme default']);
      expect(await page.locator('.stage').getAttribute('data-tune')).toBeNull();
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('narrow headers wait for desktop controls until the screen widens', async () => {
    const { page, errors, close } = await open('/', { viewport: { width: 390, height: 844 } });
    try {
      const controls = page.locator('header pm-theme-switch, header pm-menu');
      expect(await controls.count()).toBe(2);
      expect(await controls.evaluateAll((els) => els.some((el) => el.matches(':defined')))).toBe(false);
      await page.setViewportSize({ width: 1280, height: 844 });
      await page.locator('header pm-theme-switch:defined').waitFor({ state: 'visible' });
      await page.locator('header pm-menu:defined').waitFor({ state: 'attached' });
      await page.locator('.site-header .version-btn').click();
      await page.locator('#site-versions:popover-open').waitFor();
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('display settings: render the controls on first open and keep them on reopen', async () => {
    const { page, errors, close } = await open('/');
    try {
      const settings = page.locator('#site-settings');
      const fields = settings.locator('.site-settings-fields');
      const downloads = () => page.evaluate(() => performance.getEntriesByType('resource')
        .filter((entry) => /\/DisplaySettings-[^/]+\.js$/.test(entry.name)).length);
      expect(await downloads()).toBe(0);
      expect(await fields.count()).toBe(0);
      const trigger = page.getByRole('button', { name: 'Display settings' });
      await trigger.click();
      await fields.waitFor({ state: 'visible' });
      await settings.locator('pm-segmented:defined').first().waitFor({ state: 'visible' });
      await page.keyboard.press('Escape');
      await fields.waitFor({ state: 'hidden' });
      expect(await fields.count()).toBe(1);
      await trigger.click();
      await fields.waitFor({ state: 'visible' });
      expect(await fields.count()).toBe(1);
      expect(await downloads()).toBe(1);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('display settings: every option applies at once, survives a reload (before first paint) and resets', async () => {
    const { page, errors, close } = await open('/components/button');
    try {
      await page.getByRole('button', { name: 'Display settings' }).click();
      const panel = page.locator('#site-settings');
      // The drawer and its fields are independent imports on the first click.
      await panel.locator('.site-settings-fields').waitFor({ state: 'visible' });
      expect((await settingsBox(page)).open).toBe(true);
      // A drawer with regions: on a short screen the fields scroll, the title stays at the top and Reset in the footer.
      await page.setViewportSize({ width: 1440, height: 520 });
      const regions = await panel.evaluate((el) => {
        const root = el.shadowRoot!;
        const body = root.querySelector<HTMLElement>('.pm-dialog-body')!;
        const reset = el.querySelector<HTMLElement>('.site-reset')!;
        const at = () => [root.querySelector('.pm-dialog-title')!, reset].map((node) => Math.round(node.getBoundingClientRect().top));
        const before = at();
        body.scrollTop = body.scrollHeight;
        const out = { title: root.querySelector('.pm-dialog-title')!.textContent, slot: (reset.closest('[slot]') ?? reset).assignedSlot?.name, scrolled: body.scrollTop, before, after: at(), resetBottom: reset.getBoundingClientRect().bottom, height: innerHeight };
        body.scrollTop = 0;
        return out;
      });
      expect(regions.title).toBe('Display settings');
      expect(regions.slot).toBe('footer');
      expect(regions.scrolled).toBeGreaterThan(50);
      expect(regions.after).toEqual(regions.before);
      expect(regions.resetBottom).toBeLessThanOrEqual(regions.height);
      await page.setViewportSize({ width: 1440, height: 1000 });
      // The root size here: wider than 1280px it has grown past the browser's 16px, and the text size multiplies it.
      // Compared to a tenth of a pixel: Firefox keeps font sizes in sixtieths of a pixel.
      const root = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
      expect(root).toBeGreaterThan(16);
      // One panel: the discrete choices are lists or segments, every parameter a slider.
      for (const [id, v] of [['#set-font', 'editorial'], ['#ts-theme', 'ocean'], ['#ts-surface', 'glass'], ['#ts-transition', 'prism']]) await panel.locator(id!).selectOption(v!);
      // Sliders are set the way a keyboard user sets them: the value, then the input event the page listens to.
      const slide = (sel: string, value: number) => panel.locator(sel).evaluate((el, v) => { (el as HTMLInputElement).value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }, value);
      await slide('#ts-textSize', 2);
      await slide('[data-control="radius.base"]', 24);
      await slide('[data-control="space.density"]', 0.8);
      // Motion always moves once it no longer follows the device.
      await panel.locator('#ts-motion-follow').uncheck();
      await panel.locator('pm-segmented[name="set-mobile"] pm-segment[value="native"]').click();
      await panel.locator('pm-segmented[name="ts-mode"] pm-segment[value="dark"]').click();
      const attrs = () => page.evaluate(() => {
        const d = document.documentElement;
        return { font: d.dataset.font, mode: d.dataset.mode, theme: d.dataset.theme, surface: d.dataset.surface, radius: d.style.getPropertyValue('--pm-radius') || undefined, density: d.style.getPropertyValue('--pm-density') || undefined,
          textSize: d.dataset.textSize, motion: d.dataset.motion, transition: d.dataset.themeTransition, mobile: d.getAttribute('mobile'), size: Math.round(parseFloat(getComputedStyle(d).fontSize) * 10) / 10 };
      });
      const applied = { font: 'editorial', mode: 'dark', theme: 'ocean', surface: 'glass', radius: '24px', density: '0.8', textSize: 'lg', motion: 'full', transition: 'prism', mobile: '', size: Math.round(root * 1.125 * 10) / 10 };
      // Each choice is applied in a view transition, which ends a frame or more after the choice.
      await eventually(async () => expect(await attrs()).toEqual(applied));
      // The site's own panels follow the chosen surface (glass blurs what is behind them) and corner style.
      expect((await settingsBox(page)).backdrop).toContain('blur');
      expect(await page.locator('.site-header').evaluate((e) => e.hasAttribute('data-surface'))).toBe(false);
      // Reload: the inline head script restores everything before the app loads.
      await page.goto(base + '/docs', { waitUntil: 'commit' });
      await page.waitForSelector('html[data-theme]', { state: 'attached' });
      // The attributes are back before the stylesheet has loaded; the text size they choose is drawn once it has.
      expect({ ...(await attrs()), size: applied.size }).toEqual(applied);
      await page.waitForLoadState('load');
      expect((await attrs()).size).toBe(applied.size);
      // The drawer is an element: it opens once the page has started up.
      await hydrated(page);
      await page.getByRole('button', { name: 'Display settings' }).click();
      expect(await page.locator('#site-settings [data-control="radius.base"]').inputValue()).toBe('24');
      expect(await page.locator('#ts-textSize').inputValue()).toBe('2');
      expect(await page.locator('#ts-theme').inputValue()).toBe('ocean');
      await page.getByRole('button', { name: 'Reset to defaults' }).click();
      await eventually(async () => expect(await attrs()).toEqual({ font: undefined, mode: undefined, theme: undefined, surface: undefined, radius: undefined, density: undefined, textSize: undefined, motion: undefined, transition: undefined, mobile: null, size: Math.round(root * 10) / 10 }));
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('theme transitions: every choice in Display settings plays its own movement; none and reduced motion change at once', async () => {
    const { page, errors, close } = await open('/docs');
    try {
      await page.getByRole('button', { name: 'Display settings' }).click();
      const panel = page.locator('#site-settings');
      const choices = await panel.locator('#ts-transition').evaluate((select) =>
        Array.from(select.querySelectorAll('option'), (option) => option.value));
      expect(choices).toEqual(['', 'fade', 'circle', 'wipe', 'prism', 'blur', 'none']);
      // What the next change of theme animates: every animation the page starts on a view-transition snapshot and
      // what it changes (WebKit does not list them in getAnimations(), so the calls are recorded).
      await page.evaluate(() => {
        const w = window as unknown as { seen: string[] };
        w.seen = [];
        const animate = Element.prototype.animate;
        Element.prototype.animate = function (this: Element, frames: Keyframe[] | PropertyIndexedKeyframes | null, o?: number | KeyframeAnimationOptions) {
          const pseudo = typeof o === 'object' ? o.pseudoElement ?? '' : '';
          if (pseudo.includes('view-transition')) for (const p of ['clipPath', 'filter']) if (frames && p in frames) w.seen.push(`${pseudo.replace(/^::view-transition-|\(root\)$/g, '')}:${p}`);
          return animate.call(this, frames, o);
        };
        const start = document.startViewTransition?.bind(document);
        const ended = window as unknown as { running: number };
        ended.running = 0;
        if (start) document.startViewTransition = ((cb: ViewTransitionUpdateCallback) => {
          w.seen.push('vt');
          ended.running++;
          const vt = start(cb);
          // Its own movement starts once the snapshots are ready, then runs out.
          void vt.finished.catch(() => undefined).then(() => setTimeout(() => ended.running--, 50));
          return vt;
        }) as typeof document.startViewTransition;
      });
      const next = async (kind: string) => {
        await panel.locator('#ts-transition').selectOption(kind);
        await page.evaluate(() => { (window as unknown as { seen: string[] }).seen = []; });
        const theme = (await panel.locator('#ts-theme').inputValue()) === 'ocean' ? 'forest' : 'ocean';
        await panel.locator('#ts-theme').selectOption(theme);
        // The theme is on the page: its transition, when there is one, has been started by then (the page is changed
        // inside it). Then every transition has run its course before the next change (WebKit takes over a second to
        // start the first).
        await page.waitForFunction((t) => document.documentElement.dataset.theme === t, theme, { timeout: 45_000 });
        // A starved WebKit can take many seconds just to take the two pictures.
        await page.waitForFunction(() => (window as unknown as { running: number }).running === 0, undefined, { timeout: 45_000 });
        return page.evaluate(() => [...new Set((window as unknown as { seen: string[] }).seen)].sort());
      };
      const supported = await page.evaluate(() => 'startViewTransition' in document);
      if (supported) {
        expect(await next('circle')).toEqual(['new:clipPath', 'vt']);
        expect(await next('wipe')).toEqual(['new:clipPath', 'vt']);
        expect(await next('prism')).toEqual(['new:clipPath', 'new:filter', 'old:filter', 'vt']);
        expect(await next('blur')).toEqual(['new:filter', 'old:filter', 'vt']);
        expect(await next('fade')).toEqual(['vt']);
      }
      expect(await next('none')).toEqual([]);
      // Reduced motion on the device (followed by default): no transition, whatever was chosen.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      expect(await next('prism')).toEqual([]);
      await page.getByRole('button', { name: 'Reset to defaults' }).click();
      expect(errors).toEqual([]);
    } finally { await close(); }
  // Seven theme changes, each played out: WebKit on a CI machine takes over a second just to start one.
  }, 400_000);

  test('keyboard navigation enters the offscreen component index from the last template', async () => {
    const { page, errors, close } = await open('/');
    try {
      await page.locator('.tpl-strip .strip-title').last().evaluate((el) => el.focus({ preventScroll: true }));
      await page.keyboard.press('Tab');
      const first = page.locator('.cats .chip').first();
      await eventually(async () => expect(await first.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return document.activeElement === el && box.bottom > 0 && box.top < innerHeight;
      })).toBe(true));
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('the code sample below the fold wraps on first use', async () => {
    const { page, errors, close } = await open('/', { viewport: { width: 390, height: 844 } });
    try {
      const sample = page.locator('.size-cards pm-code-block');
      await sample.scrollIntoViewIfNeeded();
      const toggle = sample.getByRole('button', { name: 'Wrap', exact: true });
      const was = await toggle.getAttribute('aria-pressed');
      await toggle.focus();
      await page.keyboard.press('Enter');
      await updated(sample);
      expect(await toggle.getAttribute('aria-pressed')).toBe(String(was !== 'true'));
      expect(await sample.locator('pre').textContent()).toContain('@prismora/elements/button');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('the homepage framework example loads on scroll and switches its code', async () => {
    const { page, errors, close } = await open('/');
    try {
      const example = page.locator('.fw-copy');
      expect(await page.evaluate(() => !!customElements.get('pm-select'))).toBe(false);
      await example.scrollIntoViewIfNeeded();
      await page.locator('.fw-live pm-select:defined').waitFor();
      await page.locator('.fw-live pm-input:defined').waitFor();
      await example.locator('pm-segment[value="vue"]').click();
      await example.locator('pm-code-block[label="Vue example"]').waitFor();
      expect(errors).toEqual([]);
    } finally {
      await close();
    }
  });

  test('search and the header drawers wait for activation, including a first keyboard shortcut', async () => {
    const { page, errors, close } = await open('/');
    try {
      const search = page.locator('#site-search');
      const button = page.getByRole('button', { name: 'Search', exact: true }).first();
      await button.focus();
      expect(await page.evaluate(() => performance.getEntriesByType('resource').some((r) => r.name.endsWith('/search.json')))).toBe(false);
      expect(await page.evaluate(() => ['pm-command', 'pm-drawer'].filter((tag) => customElements.get(tag)))).toEqual([]);
      await page.keyboard.press(await page.evaluate(() => 'apple' in document.documentElement.dataset ? 'Meta+k' : 'Control+k'));
      await search.locator('input').waitFor({ state: 'visible' });
      for (const [query, title] of [
        ['Button', 'Button'], ['doctor', 'CLI reference'], ['--imports', 'CLI reference'],
        ['localization', 'Component languages'], ['foundation-core', 'Theming & modes'],
      ] as const) {
        await search.locator('input').fill(query);
        await search.locator('[role=option][data-active]', { hasText: title }).waitFor();
      }
      await page.keyboard.press('Escape');
      await search.locator('input').waitFor({ state: 'hidden' });
      await button.click();
      await search.locator('input').waitFor({ state: 'visible' });
      await page.keyboard.press('Escape');
      await search.locator('input').waitFor({ state: 'hidden' });
      expect(await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => r.name.endsWith('/search.json')).length)).toBe(1);
      expect(await page.evaluate(() => !!customElements.get('pm-drawer'))).toBe(false);
      await page.getByRole('button', { name: 'Display settings' }).click();
      await page.locator('#site-settings .site-settings-fields').waitFor();
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('search says that its index is on the way or did not come, and tries again', async () => {
    let answer: 'late' | 'none' | 'there' = 'late';
    const asked: string[] = [];
    let release = () => {};
    const { page, close } = await open('/docs', { before: (p) => p.route('**/search.json', async (route) => {
      asked.push(answer);
      if (answer === 'late') await new Promise<void>((done) => { release = done; });
      if (answer === 'there') await route.continue();
      else await route.abort();
    }) });
    try {
      const search = page.locator('#site-search');
      const says = search.locator('[role=status]');
      await page.getByRole('button', { name: 'Search', exact: true }).first().click();
      await search.locator('input').waitFor({ state: 'visible' });
      expect(await says.textContent()).toBe('Loading…');
      await page.keyboard.type('mod');
      expect(await says.textContent()).toBe('Loading…');
      release();
      await eventually(async () => expect(await says.textContent()).toContain("didn't load"));
      answer = 'none';
      await page.keyboard.type('a');
      await eventually(async () => { expect(asked).toEqual(['late', 'none']); expect(await says.textContent()).toContain("didn't load"); });
      answer = 'there';
      await page.keyboard.type('l');
      await search.locator('[role=option][data-active]', { hasText: 'Dialog' }).waitFor();
      await page.keyboard.type(' xyzzy');
      await eventually(async () => expect(await says.textContent()).toContain('Nothing found'));
      expect(asked).toEqual(['late', 'none', 'there']);
    } finally { await close(); }
  });

  test('decoration waits for visibility and a single pause stops every visible scene', async () => {
    const { page, errors, close } = await open('/', { phone: true, reducedMotion: 'no-preference' });
    try {
      const animated = (selector: string) => page.locator(selector).evaluateAll((els) =>
        els.some((el) => el.getAnimations({ subtree: true }).some((a) => a.playState === 'running' && a instanceof CSSAnimation)));
      const offscreen = '.s-hero-scene, .s-gallery-skeleton, .pf:not(.hero .pf)';
      expect(await page.locator('.s-gallery-skeleton').count()).toBeGreaterThan(0);
      expect(await page.locator('.pf').count()).toBeGreaterThan(1);
      expect(await animated(offscreen)).toBe(false);
      expect(await page.locator('.hero .pf .pulse').first().isVisible()).toBe(false);
      const scene = page.locator('.s-hero-scene');
      await scene.scrollIntoViewIfNeeded();
      await eventually(async () => expect(await animated('.s-hero-scene')).toBe(true));
      const original = await scene.getAttribute('data-theme');
      await eventually(async () => expect(await scene.getAttribute('data-theme')).not.toBe(original), SETTLE);
      await page.evaluate(() => document.documentElement.dataset.motion = 'reduced');
      await eventually(async () => expect(await animated('.s-hero-scene, .pf')).toBe(false));
      await page.evaluate(() => { delete document.documentElement.dataset.motion; });
      await eventually(async () => expect(await animated('.s-hero-scene')).toBe(true));
      await page.locator('.hero .pause').click();
      await scene.scrollIntoViewIfNeeded();
      await eventually(async () => expect(await animated('.s-hero-scene, .pf')).toBe(false));
      await page.locator('.pf').last().scrollIntoViewIfNeeded();
      await eventually(async () => expect(await page.locator('.pf .pause').last().getAttribute('aria-label')).toBe('Play background animation'));
      await page.locator('.pf .pause').last().click();
      await eventually(async () => expect(await animated('.pf .art')).toBe(true));
      expect(await animated('.s-hero-scene')).toBe(false);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('backdrop: light through a prism behind the hero and page headers; the pause button stops it on every page', async () => {
    const { page, errors, close } = await open('/');
    try {
      // Entrance presets begin at zero opacity. Keep the first heading, lead and actions visible at first paint.
      const intro = page.locator('.hero .home-section-body');
      expect(await intro.locator('h1').count()).toBe(1);
      expect(await page.locator('fyrqo-island .hero h1').count()).toBe(0);
      expect(await intro.locator('[data-animate]').count()).toBe(0);
      // A standalone field has an island wrapper. It must cover its section, not the whole document.
      expect(await page.locator('.hero .pf').evaluate((field) => field.getBoundingClientRect().height === field.closest('.hero')?.getBoundingClientRect().height)).toBe(true);
      // Pulses of light running along the lattice (twelve of them), the glow and the two pools.
      const moving = () => page.locator('.pf').first().evaluate((el) => el.querySelector('.art')!.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length);
      // After a press the change lands through the page's state and its stylesheet, a frame or more later on a busy
      // machine: wait for the count, and on a timeout say what it was.
      const movingBecomes = async (n: number) => {
        await page.waitForFunction((want) => document.querySelector('.pf .art')!.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length === want, n, { timeout: 5000 }).catch(() => {});
        expect(await moving()).toBe(n);
      };
      for (const path of ['/', '/components', '/examples', '/docs']) {
        await page.goto(base + path);
        await hydrated(page);
        expect(await page.locator('.pf').count(), path).toBeGreaterThan(0);
        // The docs keep still behind what people read: lattice, glow and pools, no light running across the text.
        expect(await page.locator('.pf').first().locator('.pulse').count(), path).toBe(path === '/docs' ? 0 : 12);
        // Decorative: hidden from assistive technology, and it takes no clicks from the page.
        expect(await page.locator('.pf .art').first().getAttribute('aria-hidden'), path).toBe('true');
        expect(await page.locator('.pf').first().evaluate((el) => getComputedStyle(el).pointerEvents), path).toBe('none');
        await movingBecomes(path === '/docs' ? 3 : 15);
      }
      await page.getByRole('button', { name: 'Pause background animation' }).click();
      await movingBecomes(0);
      // Stopped from before the first paint on the next page, until played again.
      await page.goto(base + '/components', { waitUntil: 'commit' });
      await page.waitForSelector('html[data-field="still"]', { state: 'attached' });
      await hydrated(page);
      expect(await moving()).toBe(0);
      await page.getByRole('button', { name: 'Play background animation' }).click();
      await movingBecomes(15);
      // Reduced motion: nothing moves, and there is nothing to pause.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      expect(await moving()).toBe(0);
      expect(await page.locator('.pf .pause').first().isVisible()).toBe(false);
      // The pulses are gone, not frozen part-way: the lattice and the glow stay.
      expect(await page.locator('.pf .pulse').first().isVisible()).toBe(false);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('display settings, fine-tune: a style control changes what is drawn, is saved, survives a reload and resets', async () => {
    const { page, errors, close } = await open('/docs/surfaces');
    try {
      const shadow = () => page.locator('.site-demo-box .pm-card[data-surface="flat"]').first().evaluate((e) => getComputedStyle(e).boxShadow);
      const tuned = () => page.evaluate(() => [...document.documentElement.style].filter((p) => p.startsWith('--pm-')).map((p) => `${p}: ${document.documentElement.style.getPropertyValue(p)}`).sort());
      const usual = await shadow();
      await page.getByRole('button', { name: 'Display settings' }).click();
      const panel = page.locator('#site-settings');
      // Sliders are set the way a keyboard user sets them: the value, then the input event the page listens to.
      const slide = (id: string, value: number) => panel.locator(`[data-control="${id}"]`).evaluate((el, v) => { (el as HTMLInputElement).value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }, value);
      await slide('shadow.depth', 2.5);
      await slide('shadow.angle', 315);
      await slide('border.width', 2);
      expect(await tuned()).toEqual(['--pm-border-width: 2px', '--pm-light-angle: 315deg', '--pm-shadow-depth: 2.5']);
      // A surface set further down the page (the demos of this guide) follows the control set on the root.
      expect(await shadow()).not.toBe(usual);
      expect(await panel.locator('output[for="tune-shadow-depth"]').textContent()).toBe('2.5×');
      // The surface's own controls follow the surface in use: the site's default (neumorphic), then the chosen one.
      expect(await panel.locator('#ts-surface option').first().textContent()).toBe('Theme default (neumorphic)');
      expect(await panel.locator('input[data-control^="neumorphic."]').count()).toBe(2);
      // And its colours, as colour fields: every parameter is a slider or a colour.
      expect(await panel.locator('pm-color-picker[data-control^="neumorphic."]').count()).toBe(2);
      await panel.locator('#ts-surface').selectOption('flat');
      expect(await panel.locator('input[data-control^="neumorphic."]').count()).toBe(0);
      await panel.locator('#ts-surface').selectOption('neumorphic');
      expect(await panel.locator('input[data-control^="neumorphic."]').count()).toBe(2);
      expect(await panel.locator('output[for="tune-shadow-angle"]').textContent()).toBe('315°');
      // Reload: the inline head script puts them back before the app loads.
      await page.goto(base + '/docs', { waitUntil: 'commit' });
      await page.waitForSelector('html[data-surface]', { state: 'attached' });
      expect(await tuned()).toEqual(['--pm-border-width: 2px', '--pm-light-angle: 315deg', '--pm-shadow-depth: 2.5']);
      await hydrated(page);
      await page.getByRole('button', { name: 'Display settings' }).click();
      // One control back to the theme's value, then everything.
      await page.getByRole('button', { name: "Border width: back to the theme's value" }).click();
      expect(await tuned()).toEqual(['--pm-light-angle: 315deg', '--pm-shadow-depth: 2.5']);
      await page.getByRole('button', { name: 'Reset to defaults' }).click();
      await page.waitForFunction(() => !document.documentElement.hasAttribute('data-surface'));
      expect(await tuned()).toEqual([]);
      // Nothing is left of what was chosen.
      expect(await page.evaluate(() => localStorage.getItem('pm-theme'))).toBe('{}');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('phone: header menu, docs and component sidebars, settings sheet', async () => {
    for (const mobile of ['web', 'native'] as const) {
      const { page, errors, close } = await open('/components/table', true);
      try {
        await page.evaluate((m) => localStorage.setItem('pm-theme', JSON.stringify({ mode: 'system', theme: null, mobile: m })), mobile);
        await page.reload();
        // Every page here is waited for until it has started up: one left while it still loads its scripts reports them as failed.
        await hydrated(page);
        // The menus are Prismora's drawers (open while their dialog is) on narrow screens.
        const open_ = (id: string) => page.evaluate((x) => ((e) => !!e && (e as HTMLElement & { open?: boolean }).open === true)(document.getElementById(x)), id);
        // Closed once its slide-out has played: where the browser cannot animate a top layer out (Firefox, WebKit) the
        // drawer plays it first and reports closed after, so wait for that rather than a fixed pause.
        const closed_ = async (id: string) => { await page.waitForFunction((x) => (document.getElementById(x) as HTMLElement & { open?: boolean } | null)?.open !== true, id, { timeout: SETTLE }).catch(() => {}); return !(await open_(id)); };
        // A drawer's box is its dialog's.
        const drawerBox = (id: string) => page.evaluate((x) => { const h = document.getElementById(x)!; const r = (h.shadowRoot?.querySelector('dialog') ?? h).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }, id);
        // Open and settled where it slides to: fully on screen, and unmoved for three frames. WebKit doesn't list these
        // transitions in getAnimations(), so "no running animation" held at the start of the slide; geometry works
        // everywhere. On a timeout the next expect reports where the drawer really is.
        // Checked every frame (polling: 'raf'); a predicate must not be async, as waitForFunction would take its promise as
        // true. The last position and how many frames it has held are kept on the dialog itself.
        const settledIn = (id: string) => page.waitForFunction((x) => {
          const h = document.getElementById(x) as (HTMLElement & { dialog?: HTMLDialogElement }) | null;
          const d = h?.dialog ?? h?.shadowRoot?.querySelector('dialog') ?? null;
          if (!d?.open) return false;
          const r = d.getBoundingClientRect();
          const at = [r.x, r.y, r.width, r.height].map(Math.round).join();
          const held = Reflect.get(d, '__settledAt') === at ? Number(Reflect.get(d, '__settledFor')) + 1 : 0;
          Reflect.set(d, '__settledAt', at);
          Reflect.set(d, '__settledFor', held);
          const inside = Math.round(r.left) >= 0 && Math.round(r.top) >= 0 && Math.round(r.right) <= innerWidth && Math.round(r.bottom) <= innerHeight;
          return held >= 3 && inside;
        }, id, { timeout: SETTLE, polling: 'raf' }).catch(() => undefined);
        if (mobile === 'web') {
          // Web: a menu button opens a slide-in panel.
          expect(await page.locator('#site-menu').isVisible()).toBe(false);
          await tap(page.getByRole('button', { name: 'Menu', exact: true }));
          // Open and slid in (Prismora's app sidebar as a drawer).
          await settledIn('site-menu');
          expect(await open_('site-menu')).toBe(true);
          expect(await page.locator('pm-drawer#site-menu .pm-nav-link:not(.nav-version)').count()).toBe(4);
          expect((await drawerBox('site-menu')).x).toBe(0);
        } else {
          // Native: no menu button; the main nav is a bottom tab bar with icons, current tab highlighted.
          expect(await page.getByRole('button', { name: 'Menu', exact: true }).count()).toBe(0);
          const bar = (await page.locator('#site-nav').boundingBox())!;
          expect(Math.round(bar.y + bar.height)).toBe(844);
          expect(Math.round(bar.width)).toBe(390);
          // Prismora's tab bar (class="pm-nav" data-bar): short labels, an icon on every tab.
          expect(await page.locator('#site-nav .pm-nav[data-bar]').count()).toBe(1);
          expect(await page.locator('#site-nav .pm-nav[data-bar] a[aria-current="page"] .pm-nav-label').textContent()).toBe('Components');
          expect(await page.locator('#site-nav a .pm-nav-icon svg').count()).toBe(4);
          // Only the four tabs: the web panel's link to other versions stays out of the bar.
          expect(await page.locator('#site-nav a:visible').count()).toBe(4);
          // Page content is not hidden behind the bar.
          expect(await page.evaluate(() => parseFloat(getComputedStyle(document.body).paddingBlockEnd))).toBeGreaterThanOrEqual(bar.height - 1);
        }
        await tap(page.locator(mobile === 'web' ? '#site-menu' : '#site-nav').getByRole('link', { name: 'Docs' }));
        await page.waitForURL('**/docs');
        // Closed once its exit transition has run, which takes longer in WebKit.
        await page.waitForFunction(() => !((e) => !!e && (e.matches(':popover-open') || (e as HTMLElement & { open?: boolean }).open === true))(document.getElementById('site-menu')), undefined, { timeout: SETTLE }).catch(() => undefined);
        expect(await closed_('site-menu')).toBe(true);
        // Docs sidebar: slide-in panel (web) or bottom sheet (native)
        await tap(page.getByRole('button', { name: 'Docs menu' }));
        await settledIn('doc-menu-sheet');
        expect(await open_('doc-menu-sheet')).toBe(true);
        const side = await drawerBox('doc-menu-sheet');
        if (mobile === 'native') { expect(Math.round(side.y + side.height)).toBe(844); expect(Math.round(side.width)).toBe(390); }
        else { expect(side.x).toBe(0); expect(side.width).toBeLessThan(390); }
        await tap(page.locator('#doc-menu a').nth(1));
        // Closed once its exit transition has run, which a slow WebKit takes seconds over.
        await eventually(async () => expect(await closed_('doc-menu-sheet')).toBe(true), SETTLE);
        // Component sidebar: filter, then follow a link
        await page.goto(base + '/components/data-table');
        await hydrated(page);
        await tap(page.getByRole('button', { name: 'Components', exact: true }));
        await settledIn('doc-menu-sheet');
        await page.locator('#comp-filter').fill('tree');
        await tap(page.locator('#doc-menu a', { hasText: /^\s*Tree\s*$/ }).first());
        await page.waitForURL('**/components/tree');
        // Closed once its exit transition has run, which a slow WebKit takes seconds over.
        await page.waitForFunction(() => (document.getElementById('doc-menu-sheet') as HTMLElement & { open?: boolean } | null)?.open !== true, undefined, { timeout: SETTLE }).catch(() => undefined);
        expect(await closed_('doc-menu-sheet')).toBe(true);
        // Settings is a bottom sheet
        await tap(page.getByRole('button', { name: 'Display settings' }));
        await settledIn('site-settings');
        const box = await settingsBox(page);
        expect(Math.round(box.y + box.height)).toBe(844);
        expect(Math.round(box.width)).toBe(390);
        await page.keyboard.press('Escape');
        expect(errors, mobile).toEqual([]);
      } finally { await close(); }
    }
  }, 240_000);

  test('phone: nothing scrolls sideways, on the site pages and on templates with every device and layout', async () => {
    for (const mobile of ['web', 'native'] as const) {
      const { page, errors, close } = await open('/components/table', true);
      try {
        await page.evaluate((m) => localStorage.setItem('pm-theme', JSON.stringify({ mode: 'system', theme: null, mobile: m })), mobile);
        for (const path of ['/', '/docs', '/docs/mobile', '/components', '/components/data-table', '/components/table', '/components/tabs', '/generator', '/examples']) {
          await page.goto(base + path);
          await hydrated(page);
          const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          expect(over, `${mobile} ${path} overflows by ${over}px`).toBeLessThanOrEqual(0);
        }
        // Template pages fit too, with each device and phone layout selected.
        for (const id of ['dashboard', 'pricing', 'onboarding']) {
          await page.goto(`${base}/examples/${id}`);
          await hydrated(page);
          const choices = page.locator('.toolbar pm-segment');
          for (let i = 0; i < await choices.count(); i++) {
            if (!(await choices.nth(i).isVisible())) continue;
            await choices.nth(i).click();
            // The choice is drawn (the frame takes its new width in a transition) before the page is measured.
            await updated(page);
            await settle(page);
            const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
            expect(over, `${mobile} /examples/${id} choice ${i} overflows by ${over}px`).toBeLessThanOrEqual(0);
          }
        }
        expect(errors, mobile).toEqual([]);
      } finally { await close(); }
    }
  }, 240_000);

  test('phone: a reference table of two columns shows its texts without scrolling, each name above its own', async () => {
    const { page, errors, close } = await open('/docs/cli', true);
    try {
      const tables = page.locator('.site-prose .pm-table');
      expect(await tables.count()).toBeGreaterThan(1);
      expect(await tables.evaluateAll((all) => all.flatMap((table) => [...table.querySelectorAll('tbody tr')].filter((row) => {
        const [name, text] = [...row.children].map((cell) => cell.getBoundingClientRect());
        return !name || !text || text.top < name.bottom - 1 || text.right > innerWidth || table.scrollWidth > table.clientWidth;
      }).map((row) => row.firstElementChild?.textContent)))).toEqual([]);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('header: right before any script runs, on phone, tablet and desktop', async () => {
    // The server cannot know the width: what the header shows is CSS's choice, so the first paint is the final one.
    for (const [width, nav] of [[390, false], [820, false], [1280, true]] as const) {
      const ctx = await browser.newContext({ viewport: { width, height: 800 }, javaScriptEnabled: false });
      try {
        const page = await ctx.newPage();
        await page.goto(base + '/');
        expect(await page.locator('#site-nav').isVisible(), `${width}px: the bar's nav`).toBe(nav);
        const out = await page.evaluate(() => [...document.querySelectorAll('.site-bar > *, .site-controls > *')]
          .map((el) => ({ el: `${el.localName}.${el.className}`, r: el.getBoundingClientRect() }))
          .filter(({ r }) => r.width > 0 && (r.right > innerWidth + 0.5 || r.left < -0.5)).map(({ el }) => el));
        expect(out, `${width}px: nothing in the header runs past the screen`).toEqual([]);
        // The docs menu: beside the page from 52rem; narrower, its button and drawer need scripts, so without them
        // the menu stays in the page and the button does not show.
        await page.goto(base + '/docs');
        expect(await page.locator('#doc-menu').isVisible(), `${width}px: the docs menu`).toBe(true);
        expect(await page.locator('pm-fab.doc-menu-btn').isVisible(), `${width}px: the docs menu button`).toBe(false);
      } finally { await ctx.close(); }
    }
  });

  test('layout by width: phone and desktop each get their own version from the first paint', async () => {
    // Markup picked by the width in a script swapped after the page started; CSS picks it now (site.css .site-from-*).
    for (const [width, wide] of [[390, false], [1280, true]] as const) {
      const ctx = await browser.newContext({ viewport: { width, height: 800 } });
      try {
        const page = await ctx.newPage();
        // Before any of the page's scripts run: the stylesheets have applied, nothing has been swapped.
        await page.route('**/*.js', (r) => r.abort());
        await page.goto(base + '/components');
        expect(await page.locator('search.gallery-filter:not(.narrow)').isVisible(), `${width}px: the row of categories`).toBe(wide);
        expect(await page.locator('search.gallery-filter.narrow').isVisible(), `${width}px: search beside a filter button`).toBe(!wide);
        await page.goto(base + '/docs');
        expect(await page.locator('#doc-menu').isVisible(), `${width}px: the docs menu beside the page`).toBe(wide);
        expect(await page.locator('pm-fab.doc-menu-btn').count(), `${width}px: the docs menu button is in the page`).toBe(1);
        await page.goto(base + '/components/button');
        expect(await page.locator('.toolbar-box').isVisible(), `${width}px: the preview toolbar with its device choice`).toBe(wide);
        expect(await page.locator('.toolbar.narrow').isVisible(), `${width}px: the one-row phone toolbar`).toBe(!wide);
        await page.goto(base + '/docs/icons');
        expect(await page.locator('.controls #icon-q').isVisible(), `${width}px: the icon search with its sliders`).toBe(wide);
        expect(await page.locator('.narrow-find').isVisible(), `${width}px: the icon search beside a filter button`).toBe(!wide);
      } finally { await ctx.close(); }
    }
  });

  test('fonts: a page loads only the pairings it uses, and a saved one stays after a client navigation', async () => {
    const { page, errors, close } = await open('/');
    try {
      const sheets = () => page.evaluate(() => [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')]
        .map((l) => new URL(l.href).pathname).filter((p) => p.startsWith('/_pm/fonts/')));
      // The default pairing comes with the page's own stylesheet: no other pairing's fonts on a first visit.
      expect(await sheets()).toEqual([]);
      await page.evaluate(() => localStorage.setItem('pm-theme', JSON.stringify({ ...JSON.parse(localStorage.getItem('pm-theme') ?? '{}'), font: 'editorial' })));
      await page.reload();
      await hydrated(page);
      const first = await sheets();
      expect(first).toHaveLength(1);
      expect(first[0]).toMatch(/^\/_pm\/fonts\/pairing-editorial\.[a-z0-9]+\.css$/);
      // No stylesheet of font data: the rules point at font files.
      const size = await page.evaluate(async (href) => (await (await fetch(href)).text()).length, first[0]!);
      expect(size).toBeLessThan(32 * 1024);
      await page.click('a[href="/components"]');
      await page.waitForURL('**/components');
      // A fixed wait, on purpose: this shows that the navigation does NOT take the stylesheet out, which it could do
      // at any moment after the address has changed.
      await page.waitForTimeout(500);
      expect(await sheets(), 'the saved pairing is still drawn after a client navigation').toEqual(first);
      // Another pairing set on the page loads just that one.
      await page.evaluate(() => { document.documentElement.dataset.font = 'grotesk'; });
      await page.waitForFunction(() => !!document.getElementById('pm-fonts-grotesk'));
      expect((await sheets()).filter((p) => p.includes('pairing-'))).toHaveLength(2);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('fonts: self-hosted fonts load; pairings switch families; typography page and prose', async () => {
    const { page, errors, close } = await open('/docs/typography');
    try {
      await page.evaluate(() => document.fonts.ready);
      const loaded = await page.evaluate(async () => {
        await Promise.all(['Inter Variable', 'Fraunces Variable', 'Source Serif 4 Variable', 'JetBrains Mono Variable', 'Nunito Variable']
          .map((f) => document.fonts.load(`16px "${f}"`)));
        return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, ''));
      });
      for (const f of ['Inter Variable', 'Fraunces Variable', 'Source Serif 4 Variable', 'JetBrains Mono Variable', 'Nunito Variable']) expect(loaded).toContain(f);
      // Fonts are served from this site, never a third party.
      const fontUrls = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /\.woff2?($|\?)/.test(n)));
      expect(fontUrls.length).toBeGreaterThan(0);
      for (const u of fontUrls) expect(new URL(u).origin).toBe(base);
      // Body text uses Inter by default; a pairing card switches every role.
      expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/^"?Inter Variable/);
      const card = (id: string, sel: string) => page.locator(`.pair[data-font="${id}"] ${sel}`).evaluate((e) => getComputedStyle(e).fontFamily);
      expect(await card('grotesk', '.pm-heading')).toMatch(/^"?Space Grotesk Variable/);
      expect(await card('grotesk', '.pm-font-body')).toMatch(/^"?DM Sans Variable/);
      expect(await card('system', '.pm-heading')).toMatch(/^ui-sans-serif/);
      expect(await card('friendly', 'code')).toMatch(/^"?Fira Code Variable/);
      // Prose sample: editorial reads in serif with Fraunces headings; controls change size and measure.
      await page.locator('.controls select').first().selectOption('editorial');
      const prose = page.locator('article.pm-prose');
      expect(await prose.locator('p').nth(1).evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/^"?Source Serif 4 Variable/);
      expect(await prose.locator('h2').evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/^"?Fraunces Variable/);
      const w0 = await prose.evaluate((e) => getComputedStyle(e).maxInlineSize);
      await page.locator('.controls select').nth(2).selectOption('narrow');
      expect(await prose.evaluate((e) => getComputedStyle(e).maxInlineSize)).not.toBe(w0);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('component descriptions render Markdown lists and emphasis', async () => {
    const { page, errors, close } = await open('/components/data-table');
    try {
      // Short summary as the intro; the feature list renders as a real list in the Overview section.
      expect((await page.locator('.pm-lead').first().textContent())!.length).toBeLessThanOrEqual(200);
      const desc = page.locator('#overview + .desc');
      expect(await desc.locator('ul > li').count()).toBeGreaterThan(3);
      expect(await desc.locator('li strong').first().textContent()).toBe('Find');
      expect(await page.locator('main').textContent()).not.toContain('**');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('header: a bar of the surface in use that stays readable over what scrolls under it (desktop and phone web)', async () => {
    for (const phone of [false, true]) {
      const { page, errors, close } = await open('/components/steps', phone);
      try {
        const h = await page.locator('.site-header').evaluate((e) => {
          const c = getComputedStyle(e);
          const alpha = c.backgroundColor.match(/\/\s*([\d.]+)\)/)?.[1];
          return { blur: c.backdropFilter, alpha: alpha === undefined ? 1 : +alpha };
        });
        // Opaque enough for its text, or blurring what is under it (the bars of flat, outline, gradient and glass).
        expect(h.alpha >= 0.8 || h.blur.includes('blur'), `phone=${phone}: ${JSON.stringify(h)}`).toBe(true);
        expect(errors).toEqual([]);
      } finally { await close(); }
    }
  });

  test('component preview: device frames get the props and options; a dialog is a bottom sheet on a native phone', async () => {
    const { page, errors, close } = await open('/components/dialog');
    try {
      // Desktop: the demo is part of the page, no frame.
      expect(await page.locator('.device-stage').count()).toBe(0);
      expect(await page.locator('.layout-mode').count()).toBe(0);
      await page.click('#pg-props-btn');
      await page.selectOption('#pg-size', 'lg');
      await page.keyboard.press('Escape');
      await page.locator('pm-segmented[name=device] pm-segment[value=phone]').click();
      const frame = page.frameLocator('.device-stage iframe');
      await frame.locator('pm-dialog[size="lg"]').waitFor({ state: 'attached', timeout: 8000 });
      // A mode change keeps the dialog and its props. Observe same-value writes
      // too, since those still invoke custom element attribute callbacks.
      const updates = await frame.locator('pm-dialog').evaluateHandle((dialog) => {
        const redundant: string[] = [];
        const observer = new MutationObserver((changes) => {
          for (const change of changes) if (change.attributeName) redundant.push(change.attributeName);
        });
        observer.observe(document.documentElement, { attributeFilter: ['mobile', 'data-theme'] });
        addEventListener('message', (e) => { if (e.source === parent && e.data?.type === 'pm-preview-props') redundant.push('props'); });
        return { dialog, redundant, observer };
      });
      // A Tablet or Phone preview: its layout is a choice in Appearance.
      await page.click('#appearance-btn');
      expect(await page.locator('#appearance .layout-mode').isVisible()).toBe(true);
      await page.keyboard.press('Escape');
      // The frame is a phone: 390 px wide whatever its scale on this page, in native mode, with the chosen colour mode.
      await page.locator('.toolbar:not(.narrow) pm-segmented[name=mode] pm-segment[value=dark]').click();
      await eventually(async () => expect(await frame.locator('html').evaluate((html) => ({ width: innerWidth, mobile: html.getAttribute('mobile'), mode: html.dataset.mode }))).toEqual({ width: 390, mobile: '', mode: 'dark' }));
      // Open the dialog inside the frame and measure it there.
      const sheet = () => frame.locator('pm-dialog').evaluate(async (el) => {
        const host = el as PmDialog;
        // The responsive dialog intentionally never reaches the bottom. Both
        // layouts report when their actual entry and exit are complete.
        const opened = new Promise<void>((resolve) => host.addEventListener('pm-open-end', () => resolve(), { once: true }));
        host.show();
        await opened;
        if (!host.dialog?.open) throw new Error('The dialog closed before measurement');
        const box = host.dialog.getBoundingClientRect();
        const out = { full: Math.round(box.width) === innerWidth, atBottom: Math.round(box.bottom) === innerHeight };
        await host.close();
        return out;
      });
      expect(await sheet()).toEqual({ full: true, atBottom: true });
      expect(await updates.evaluate(({ dialog, redundant, observer }) => {
        observer.disconnect();
        return { kept: dialog === document.querySelector('pm-dialog'), redundant };
      })).toEqual({ kept: true, redundant: [] });
      await updates.dispose();
      // Responsive web: the same dialog is a centred box.
      await page.click('#appearance-btn');
      await page.locator('pm-segmented[name=mobile] pm-segment[value=web]').click();
      await page.keyboard.press('Escape');
      await eventually(async () => expect(await frame.locator('html').getAttribute('mobile')).toBe('false'));
      expect(await sheet()).toEqual({ full: false, atBottom: false });
      // Full screen carries the options and the changed props.
      const link = (await page.locator('.toolbar:not(.narrow) a[aria-label="Full screen"]').getAttribute('href'))!;
      expect(link).toStartWith('/components/dialog/preview?');
      expect(Object.fromEntries(new URLSearchParams(link.split('?')[1]))).toMatchObject({ mode: 'dark', theme: 'default', mobile: 'web', 'p.size': 'lg' });
      expect(errors).toEqual([]);
    } finally { await close(); }
    // The preview alone: props from the address, and only values a control could have produced.
    const alone = await open('/components/button/preview?mode=dark&theme=forest&p.variant=outline&p.loading=1&p.size=%22%3E%3Cimg%20src%3Dx%3E&p.onclick=alert(1)');
    try {
      const button = alone.page.locator('.site-demo-content pm-button').first();
      expect(await button.getAttribute('variant')).toBe('outline');
      expect(await button.evaluate((el) => el.hasAttribute('loading'))).toBe(true);
      expect(await button.evaluate((el) => [el.getAttribute('size'), el.hasAttribute('onclick')])).toEqual([null, false]);
      expect(await alone.page.locator('.site-demo-content img').count()).toBe(0);
      expect(await alone.page.evaluate(() => [document.documentElement.dataset.mode, document.documentElement.dataset.theme])).toEqual(['dark', 'forest']);
      // No site chrome around it, one heading for assistive technology.
      expect(await alone.page.locator('.site-header, .site-footer').count()).toBe(0);
      expect(await alone.page.locator('h1').count()).toBe(1);
      expect(alone.errors).toEqual([]);
    } finally { await alone.close(); }
  });

  test('the version menu lists this version and the site of every earlier line', async () => {
    const list = versionList(VERSION);
    expect(await (await fetch(`${base}/versions.json`)).json()).toEqual(list);
    const { page, errors, close } = await open('/docs/versioning');
    try {
      expect((await page.locator('.version-btn').innerText()).replace(/\s+/g, ' ').replace(' ,', ',').trim()).toBe(`v${VERSION}, choose a version`);
      await page.click('.version-btn');
      // The menu is open and in its place: its rows are measured against its box.
      await page.waitForFunction(() => !!document.querySelector('#site-versions a[role="menuitem"]')?.closest('pm-menu')?.matches(':popover-open'));
      await settle(page);
      const rows = await page.locator('#site-versions a[role="menuitem"]').evaluateAll((items) => items.map((a) => {
        const menu = a.closest('pm-menu')!.getBoundingClientRect();
        const box = a.getBoundingClientRect();
        return { text: (a as HTMLElement).innerText.replace(/\s+/g, ' ').trim(), href: a.getAttribute('href'), current: a.getAttribute('aria-current'), inside: box.left >= menu.left && box.right <= menu.right && box.width > 0 };
      }));
      expect(rows.map((r) => r.href)).toEqual(['/', ...list.versions.slice(1).map((v) => v.url), '/docs/changelog', '/docs/versioning#docs']);
      expect(rows[0]).toMatchObject({ text: `v${VERSION} Latest (this site)`, current: 'true' });
      // A link as a menu item stays inside the menu (it used to be wider by its padding).
      expect(rows.every((r) => r.inside)).toBe(true);
      // The latest site has no "earlier version" notice and is indexed.
      expect(await page.locator('.site-old-version').count()).toBe(0);
      expect(await page.locator('meta[name="robots"]').getAttribute('content')).toContain('index, follow');
      expect(await page.locator('.site-footer a[href="/docs/versioning#docs"]').count()).toBe(1);
      expect(await page.locator('#docs + p').innerText()).toContain(`v${VERSION}`);
      expect(errors).toEqual([]);
    } finally { await close(); }
    // A phone has no room for the menu in the bar: the navigation panel links to the list.
    const phone = await open('/', true);
    try {
      expect(await phone.page.locator('.version-btn').isVisible()).toBe(false);
      await phone.page.click('.site-menu-btn');
      await eventually(async () => expect(await phone.page.locator('.nav-version').isVisible()).toBe(true));
      expect((await phone.page.locator('.nav-version').innerText()).replace(/\s+/g, ' ')).toBe(`v${VERSION} Other versions`);
    } finally { await phone.close(); }
  });

  test('the galleries draw components and templates live, from when they come near the window, keep them, and follow the colour mode', async () => {
    const { page, errors, close } = await open('/components');
    try {
      // Only the first rows are drawn; a card further down gets its demo once it comes near.
      await page.waitForFunction(() => document.querySelectorAll('.live[data-ready]').length > 0, undefined, { timeout: 10000 });
      const drawn = () => page.evaluate(() => document.querySelectorAll('.live .stage').length);
      const total = await page.locator('.live').count();
      expect(await drawn()).toBeLessThan(total / 2);
      const last = page.locator('.live').last();
      await last.scrollIntoViewIfNeeded();
      await page.waitForFunction(() => { const l = [...document.querySelectorAll('.live')].at(-1)!; return l.hasAttribute('data-ready'); }, undefined, { timeout: 10000 });
      // Live, so the site's mode reaches it at once: its colours are the page's.
      await page.evaluate(() => { document.documentElement.dataset.mode = 'dark'; });
      const bg = await last.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(document.body).backgroundColor]);
      expect(bg[0]).not.toBe('rgba(0, 0, 0, 0)');
      // Templates: a frame only once a card comes near the window, then kept: scrolling away never draws it again.
      await page.goto(base + '/examples');
      await hydrated(page);
      await page.waitForFunction(() => document.querySelectorAll('.live iframe').length > 0, undefined, { timeout: 10000 });
      const frames = () => page.evaluate(() => document.querySelectorAll('.live iframe').length);
      const cards = await page.locator('.live').count();
      expect(await frames()).toBeLessThan(cards / 2);
      const first = await page.evaluate(() => { const f = document.querySelector('.live iframe')!; (window as unknown as { kept: Element }).kept = f; return !!f; });
      expect(first).toBe(true);
      const near = await frames();
      await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
      // The cards at the end have their frames: the page has been told what is near the window now.
      await page.waitForFunction((n) => document.querySelectorAll('.live iframe').length > n, near, { timeout: 10000 });
      await page.evaluate(() => scrollTo(0, 0));
      // A fixed wait, on purpose: this shows that coming back does NOT draw the first card again, nor the rest.
      await page.waitForTimeout(300);
      expect(await page.evaluate(() => (window as unknown as { kept: Element }).kept === document.querySelector('.live iframe'))).toBe(true);
      expect(await frames()).toBeLessThan(cards);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('a template card\'s skeleton stays inside the card while its preview loads (one animation name per sweep)', async () => {
    const { page, errors, close } = await open('/');
    try {
      // Previews that never answer: the skeletons stay up to be measured.
      await page.route(/\/examples\/[^/]+\/preview/, () => {});
      // The previews never answer, so the page's load event never comes: wait for the document only.
      await page.goto(base + '/examples', { waitUntil: 'domcontentloaded' });
      await hydrated(page);
      const card = page.locator('.s-live-template').first();
      await card.scrollIntoViewIfNeeded();
      // The card draws its skeleton once it is near the window.
      const blocks = await until(() => card.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return [...el.querySelectorAll<HTMLElement>('.pm-skeleton')].map((b) => {
          const r = b.getBoundingClientRect();
          return { translate: getComputedStyle(b).translate, inside: r.left >= box.left - 1 && r.right <= box.right + 1 && r.top >= box.top - 1 && r.bottom <= box.bottom + 1, height: r.height };
        });
      }), (blocks) => blocks.length > 5);
      expect(blocks.length).toBeGreaterThan(5);
      // The sweep moves a band of light over each block, never the block (a utility's keyframes of the same name did).
      for (const b of blocks) expect(b).toMatchObject({ translate: 'none', inside: true });
      // Nothing of the site's own chrome reaches in: the top bar is a thin line, not the header's height.
      expect(blocks[0]!.height).toBeLessThan(24);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
  // The page's own script for a template (`/examples/<id>`), not its preview's (`/examples/<id>/preview`).
  const TEMPLATE_PAGE_SCRIPT = /\/examples\/(\[id\]|%5Bid%5D)\/(\+|%2B)page-[^/]*\.js$/;
  const PREVIEW_PAGE_SCRIPT = /\/examples\/(\[id\]|%5Bid%5D)\/preview\/(\+|%2B)page-[^/]*\.js$/;
  /**
   * Notes, in the page, what a template's own page can miss while its script is on its way: the preview's "ready"
   * message and the frame's load event (the gallery's cards hold previews too, and they are not the ones waited
   * for). A page script starts after this one. A load event does not reach `window`: it is caught on the document.
   */
  const recordPreview = (page: Page) => page.addInitScript(() => {
    const seen: { ready?: boolean; load?: boolean } = {};
    (window as { previewSeen?: typeof seen }).previewSeen = seen;
    const template = () => document.querySelector<HTMLIFrameElement>('.s-id-page .s-preview-frame iframe');
    addEventListener('message', (e) => {
      if ((e.data as { type?: unknown } | null)?.type === 'pm-preview-ready' && e.source === template()?.contentWindow) seen.ready = true;
    });
    document.addEventListener('load', (e) => {
      if (e.target instanceof HTMLIFrameElement && e.target === template()) seen.load = true;
    }, true);
  });
  /** The preview is ready and its frame has loaded: neither event comes again. */
  const previewSettled = (page: Page) => page.waitForFunction(() => {
    const seen = (window as { previewSeen?: { ready?: boolean; load?: boolean } }).previewSeen;
    return seen?.ready === true && seen.load === true;
  }, undefined, { timeout: SETTLE });
  /** Whether the template page shows its preview: the frame visible, its skeleton gone. */
  const previewShown = (page: Page) => page.waitForFunction(() => {
    // The template's own page: the gallery's cards are preview frames too, and are still there as a click lands.
    const box = document.querySelector('.s-id-page .s-preview-frame');
    const frame = box?.querySelector('iframe');
    return !!frame && box!.hasAttribute('data-loaded') && getComputedStyle(frame).visibility === 'visible' && !box!.querySelector('.wait');
  }, undefined, { timeout: SETTLE });

  test('a template\'s preview is shown when it was ready and loaded before the page\'s own script ran', async () => {
    const { page, errors, close } = await open('/');
    try {
      // The frame is in the server's HTML and loads at once. Here the page's script is held back until the preview has
      // said it is ready: the order a cached preview, or a page script that arrives late, gives. Its message and the
      // frame's load event then came before anything listened, and the frame stayed hidden behind its skeleton.
      await recordPreview(page);
      let held = 0;
      let ready: Promise<unknown> | undefined;
      await page.route(TEMPLATE_PAGE_SCRIPT, async (route) => {
        held++;
        // One wait for every request of the script (a preload and the import).
        await (ready ??= previewSettled(page));
        await route.continue();
      });
      await page.goto(base + '/examples/analytics', { waitUntil: 'domcontentloaded' });
      await previewShown(page);
      expect(held, 'the page\'s script was held back').toBeGreaterThan(0);
      // The options reached the preview too (the frame is told the mode the page shows it in).
      const mode = await page.evaluate(() => document.querySelector<HTMLIFrameElement>('.s-preview-frame iframe')?.contentDocument?.documentElement.dataset.mode);
      expect(mode === 'light' || mode === 'dark', `the preview's mode is ${mode}`).toBe(true);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('a template\'s preview is shown when it was ready and loaded before the page\'s own script ran, after a click in the templates list', async () => {
    // Show one column. Loading every neighbouring preview competes with the frame this test holds back.
    const { page, errors, close } = await open('/examples', { viewport: { width: 620, height: 540 }, before: recordPreview });
    try {
      // From here on the template page's script is held back until the preview in the new page's frame is ready.
      let held = 0;
      let ready: Promise<unknown> | undefined;
      await page.route(TEMPLATE_PAGE_SCRIPT, async (route) => {
        held++;
        await (ready ??= previewSettled(page));
        await route.continue();
      });
      await page.locator('a.pm-card-link[href="/examples/analytics"]').click();
      await page.waitForURL(base + '/examples/analytics', { waitUntil: 'commit' });
      await previewSettled(page);
      await previewShown(page);
      expect(held, 'the page\'s script was held back').toBeGreaterThan(0);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('the live templates of the gallery load one after the other, so a click is not held up', async () => {
    const { page, close } = await open('/');
    try {
      await page.addInitScript(() => {
        new MutationObserver(() => {
          const now = document.querySelectorAll('.s-preview-frame:not([data-loaded])').length;
          document.documentElement.dataset.most = String(Math.max(now, Number(document.documentElement.dataset.most ?? 0)));
        }).observe(document, { subtree: true, childList: true, attributeFilter: ['data-loaded'] });
      });
      await page.goto(base + '/examples');
      await page.waitForFunction(() => document.querySelectorAll('.s-preview-frame[data-loaded]').length >= 6);
      expect(await page.evaluate(() => document.documentElement.dataset.most)).toBe('1');
    } finally { await close(); }
  });

  test('a template opens from anywhere on its card: its picture, its text and its foot', async () => {
    const { page, close } = await open('/examples');
    try {
      for (const [x, y] of [[0.4, 0.4], [0.5, 0.85], [0.5, 0.98]] as const) {
        await page.goto(base + '/examples');
        const card = page.locator('article:has(> .name a[href="/examples/dashboard"])');
        await card.scrollIntoViewIfNeeded();
        const box = await card.boundingBox();
        if (!box) throw new Error('no card');
        await page.mouse.click(box.x + box.width * x, box.y + box.height * y, { delay: 60 });
        await page.waitForURL(base + '/examples/dashboard', { waitUntil: 'commit' });
      }
    } finally { await close(); }
  });

  test('a template\'s preview that loaded early shows the server markup and accepts a late ready message', async () => {
    const { page, close } = await open('/');
    try {
      // The preview's own script fails, so no "ready" ever comes; the frame's load event came before the page's script.
      await page.route(PREVIEW_PAGE_SCRIPT, (route) => route.abort());
      await page.route(TEMPLATE_PAGE_SCRIPT, async (route) => {
        await page.waitForFunction(() => document.querySelector<HTMLIFrameElement>('.s-preview-frame iframe')?.contentDocument?.readyState === 'complete', undefined, { timeout: SETTLE });
        await route.continue();
      });
      await page.goto(base + '/examples/analytics', { waitUntil: 'domcontentloaded' });
      await previewShown(page);
      const text = await page.evaluate(() => document.querySelector<HTMLIFrameElement>('.s-preview-frame iframe')?.contentDocument?.body.innerText.length ?? 0);
      expect(text).toBeGreaterThan(100);
      // The fallback must not consume the handshake of a slow preview.
      const html = page.frameLocator('.s-preview-frame iframe').locator('html');
      const mode = await html.getAttribute('data-mode');
      expect(mode === 'dark' || mode === 'light').toBe(true);
      await html.evaluate((root) => {
        addEventListener('message', (e) => {
          if (e.source === parent && e.data?.type === 'pm-preview-options') root.setAttribute('data-ack', e.data.options.mode);
        });
        root.setAttribute('data-pm-preview-ready', '');
        parent.postMessage({ type: 'pm-preview-ready' }, location.origin);
      });
      await eventually(async () => expect(await html.getAttribute('data-ack')).toBe(mode));
    } finally { await close(); }
  });

  test('full screen opens a dialog on the same page (a new tab only when asked), and a changed prop keeps the drawn demo', async () => {
    const isOpen = (page: Page, id: string) => page.evaluate((x) => (document.getElementById(x) as HTMLElement & { open?: boolean } | null)?.open === true, id);
    const gallery = await open('/examples');
    try {
      await gallery.page.locator('.card .full').first().click();
      await gallery.page.waitForFunction(() => (document.getElementById('preview-dialog') as HTMLElement & { open?: boolean })?.open === true, undefined, { timeout: SETTLE });
      expect(new URL(gallery.page.url()).pathname).toBe('/examples');
      expect(await gallery.page.locator('#preview-dialog iframe').getAttribute('src')).toMatch(/^\/examples\/[\w-]+\/preview/);
      expect(await gallery.page.locator('#preview-dialog a[target="_blank"]').innerText()).toContain('Open in a new tab');
      await gallery.page.keyboard.press('Escape');
      // The template in the frame starts up on the page's own thread: on a starved CI machine it holds that thread for
      // many seconds (18 s measured at one CPU), and the dialog's exit only runs after it.
      await gallery.page.waitForFunction(() => (document.getElementById('preview-dialog') as HTMLElement & { open?: boolean })?.open !== true, undefined, { timeout: 45_000 });
      expect(await isOpen(gallery.page, 'preview-dialog')).toBe(false);
      expect(gallery.errors).toEqual([]);
    } finally { await gallery.close(); }
    const comp = await open('/components/button');
    try {
      const page = comp.page;
      await page.evaluate(() => { (window as unknown as { drawn: Element }).drawn = document.querySelector('.site-demo-content pm-button')!; });
      await page.locator('#pg-props-btn').click();
      await page.locator('#pg-variant').selectOption('outline');
      await page.waitForFunction(() => document.querySelector('.site-demo-content pm-button')?.getAttribute('variant') === 'outline');
      expect(await page.evaluate(() => (window as unknown as { drawn: Element }).drawn === document.querySelector('.site-demo-content pm-button'))).toBe(true);
      await page.locator('#pg-reset').click();
      await page.waitForFunction(() => document.querySelector('.site-demo-content pm-button')?.getAttribute('variant') === 'soft' || !document.querySelector('.site-demo-content pm-button')?.hasAttribute('variant'));
      await page.keyboard.press('Escape');
      await page.locator('a[aria-label="Full screen"]').first().click();
      await page.waitForFunction(() => (document.getElementById('full-preview') as HTMLElement & { open?: boolean })?.open === true, undefined, { timeout: SETTLE });
      expect(new URL(page.url()).pathname).toBe('/components/button');
      expect(await page.locator('#full-preview iframe').getAttribute('src')).toMatch(/^\/components\/button\/preview\?/);
      expect(comp.errors).toEqual([]);
    } finally { await comp.close(); }
  });

  test('a search in a gallery and its filters stay in the address: Back, a reload and a sent link show the same cards', async () => {
    for (const [path, word, category, more] of [['/components', 'snackbar', 'Overlays', ''], ['/examples', 'log in', 'Account', 'validation']] as const) {
      const { page, errors, close } = await open(path);
      try {
        const field = page.locator('search.gallery-filter:not(.narrow) input');
        const cards = () => page.locator('main .grid .pm-card-title').allTextContents();
        const all = (await cards()).length;
        await field.fill(word);
        await page.locator('search.gallery-filter:not(.narrow) .cats button', { hasText: category }).click();
        if (more) await page.locator('select[name="tag"]').selectOption(more);
        const found = await cards();
        expect(found.length).toBeGreaterThan(0);
        expect(found.length).toBeLessThan(all / 4);
        const address = new URL(page.url());
        expect(Object.fromEntries(address.searchParams)).toEqual({ q: word, cat: category, ...(more && { tag: more }) });
        const same = async (p: Page) => {
          // Without a graphics card WebKit takes seconds for the view transition of a hundred cards.
          await eventually(async () => expect(await p.locator('main .grid .pm-card-title').allTextContents()).toEqual(found), SETTLE);
          expect(await p.locator('search.gallery-filter:not(.narrow) input').inputValue()).toBe(word);
          expect(await p.locator('search.gallery-filter:not(.narrow) .cats [aria-pressed="true"]').textContent()).toContain(category);
          if (more) expect(await p.locator('select[name="tag"]').inputValue()).toBe(more);
          expect(p.url()).toBe(address.href);
        };
        await page.locator('main .grid .pm-card-title').first().click();
        await page.waitForURL((url) => url.pathname.startsWith(`${path}/`));
        await page.goBack();
        await same(page);
        await page.reload();
        await same(page);
        // Taken back, the address is the plain one again; a category that does not exist is none.
        await field.fill('');
        await page.locator('search.gallery-filter:not(.narrow) .cats button').first().click();
        if (more) await page.locator('select[name="tag"]').selectOption('');
        await eventually(() => expect(page.url()).toBe(address.origin + path));
        await page.goto(`${address.origin}${path}?cat=Nowhere`);
        await hydrated(page);
        expect((await cards()).length).toBe(all);
        expect(errors).toEqual([]);
      } finally { await close(); }
    }
  });

  test('a link to the gallery that is open shows all of it, and Back what was searched for', async () => {
    for (const path of ['/components', '/examples']) {
      const { page, errors, close } = await open(`${path}?q=table`, { reducedMotion: 'reduce' });
      const state = async () => ({
        address: page.url().slice(base.length),
        text: await page.locator('search.gallery-filter:not(.narrow) input').inputValue(),
        cards: await page.locator('main .grid .pm-card-title').count(),
      });
      try {
        await eventually(async () => expect((await state()).text).toBe('table'));
        const searched = await state();
        await page.locator(`header a[href="${path}"]:visible`).first().click();
        await eventually(async () => expect(await state()).toMatchObject({ address: path, text: '' }));
        expect((await state()).cards).toBeGreaterThan(searched.cards * 2);
        await page.goBack();
        await eventually(async () => expect(await state()).toEqual(searched));
        expect(errors).toEqual([]);
      } finally { await close(); }
    }
  });

  test('a search in a gallery stays when Back is pressed before the page of a card has started', async () => {
    const { page, close } = await open('/components', { reducedMotion: 'reduce' });
    const shown = page.locator('main .grid .pm-card-title');
    const held = async (what: RegExp) => {
      const { promise, resolve } = Promise.withResolvers<void>();
      await page.route(what, async (route) => { await promise; await route.continue(); });
      return resolve;
    };
    try {
      await page.locator('search.gallery-filter:not(.narrow) input').fill('snackbar');
      await page.waitForURL(/\/components\?q=snackbar$/);
      const found = await shown.allTextContents();
      // The card's page starts while the gallery is on its way back.
      const start = await held(/\/components\/(\[tag\]|%5Btag%5D)\/(\+|%2B)page-[^/]*\.js$/);
      const arrive = await held(/\/components\?q=snackbar$/);
      await shown.first().click();
      await page.waitForURL((url) => url.pathname.startsWith('/components/'));
      const script = await page.locator('fyrqo-island[data-e="TagPage"]').getAttribute('data-c');
      await page.goBack();
      start();
      await page.evaluate(async (src) => { await import(String(src)); await new Promise((done) => setTimeout(done)); }, script);
      arrive();
      await eventually(async () => expect(await shown.allTextContents()).toEqual(found));
      expect(page.url()).toBe(`${base}/components?q=snackbar`);
    } finally { await close(); }
  });

  test('the components and templates pages have the same search and filter, and the numbers add up', async () => {
    const read = async (path: string, word: string, none: string) => {
      const { page, errors, close } = await open(path);
      try {
        const state = () => page.evaluate(() => {
          // Both layouts are in the page (CSS shows one); a wide window shows the row of chips.
          const bar = document.querySelector('search.gallery-filter:not(.narrow)')!;
          const chips = [...bar.querySelectorAll<HTMLButtonElement>('.cats button')];
          const number = (el: Element) => Number(el.querySelector('.n')!.textContent);
          const cards = [...document.querySelectorAll('main .grid')].filter((g) => !g.closest('section')!.querySelector('h2')!.textContent!.startsWith('Foundations'));
          return {
            // What the bar is made of: a page that builds its own would differ here.
            shape: [...bar.children].map((c) => `${c.localName}.${c.className.replace(/ s-\S+| svelte-\S+/g, '')}`),
            field: getComputedStyle(bar.querySelector('input')!).height, chip: chips[0]!.className.replace(/ s-\S+| svelte-\S+/g, '') + '/' + chips[0]!.dataset.size,
            all: number(chips[0]!), parts: chips.slice(1).map(number).reduce((a, b) => a + b, 0),
            pressed: chips.filter((c) => c.getAttribute('aria-pressed') === 'true').map((c) => [...c.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim())!.textContent!.trim()),
            cards: cards.reduce((n, g) => n + g.children.length, 0),
            groups: cards.map((g) => Number(g.closest('section')!.querySelector('h2 span')!.textContent) === g.children.length),
            heading: Number(document.querySelector('h1')!.textContent!.match(/\d+/)?.[0] ?? document.querySelector('main .pm-lead')!.textContent!.match(/\d+/)![0]),
            status: document.querySelector('search.gallery-filter ~ [role="status"]')!.textContent!.trim(),
            empty: document.querySelector('main .gallery-empty')?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
          };
        });
        const start = await state();
        // Every number on the page is the same number: the heading, "All", the categories added up, the cards.
        expect([start.all, start.parts, start.cards]).toEqual([start.heading, start.heading, start.heading]);
        expect(start.groups.every(Boolean)).toBe(true);
        expect(start.pressed).toEqual(['All']);
        expect(start.status).toMatch(new RegExp(`^${start.heading} \\w+ shown$`));
        await page.locator('search.gallery-filter:not(.narrow) input').fill(word);
        const found = await state();
        expect(found.all).toBeGreaterThan(0);
        expect(found.all).toBeLessThan(start.all);
        expect([found.parts, found.cards]).toEqual([found.all, found.all]);
        // A category narrows it; one that has nothing for the search cannot be chosen.
        const chip = page.locator('search.gallery-filter:not(.narrow) .cats button:not([disabled])').nth(1);
        const name = (await chip.evaluate((c) => [...c.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim())!.textContent!)).trim();
        await chip.click();
        const one = await state();
        expect(one.pressed).toEqual([name]);
        expect(one.cards).toBeLessThanOrEqual(found.cards);
        expect(one.cards).toBeGreaterThan(0);
        // Nothing found: the same message and the same way back on both pages.
        await page.locator('search.gallery-filter:not(.narrow) input').fill('zzqx');
        const nothing = await state();
        expect(nothing.cards).toBe(0);
        expect(nothing.empty).toContain(`${none} matches “zzqx” in ${name}.`);
        await page.locator('main .gallery-empty button').click();
        expect((await state()).cards).toBe(start.cards);
        expect(errors).toEqual([]);
        return { shape: start.shape, field: start.field, chip: start.chip };
      } finally { await close(); }
    };
    const components = await read('/components', 'date', 'No component');
    const templates = await read('/examples', 'table', 'No template');
    expect(components).toEqual(templates);
    expect(components.shape).toEqual(['label.find', 'div.pm-toggle-group cats']);
  });

  test('generator: the settings column fits the window at every scroll, and its colour fields are field-high', async () => {
    const { page, errors, close } = await open('/generator');
    try {
      const box = () => page.evaluate(() => { const r = document.getElementById('gen-settings')!.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, header: document.querySelector('.site-header')!.getBoundingClientRect().bottom }; });
      for (const y of [0, 300, 900]) {
        await page.evaluate((y) => scrollTo(0, y), y);
        // Drawn where it was sent: a sticky panel is in its place on that frame.
        await updated(page);
        const b = await box();
        // Under the header and above the bottom edge: nothing of it is out of reach.
        expect(b.top).toBeGreaterThanOrEqual(b.header);
        expect(b.bottom).toBeLessThanOrEqual(1000);
      }
      await page.evaluate(() => { for (const d of document.querySelectorAll('#gen-settings details')) (d as HTMLDetailsElement).open = true; });
      // A colour picker in the style controls is as high as its field (a page-wide class once made it a tall box).
      const heights = await page.evaluate(() => [...document.querySelectorAll('#gen-settings pm-color-picker.color-field')].map((p) => Math.round(p.getBoundingClientRect().height - p.shadowRoot!.querySelector('.pm-field')!.getBoundingClientRect().height)));
      expect(heights.length).toBeGreaterThan(0);
      expect(heights.every((h) => Math.abs(h) <= 1)).toBe(true);

      // Going from two previews to one should keep the light pane, including input the reader entered.
      const name = page.locator('.pane[data-mode="light"] pm-input[label="Full name"] input');
      await name.fill('Test name');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForFunction(() => document.querySelectorAll('.gen-scope > .pane').length === 1);
      expect(await name.inputValue()).toBe('Test name');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('phone: a template\'s preview controls are one row, the rest in one Preview sheet', async () => {
    const { page, errors, close } = await open('/examples/dashboard', true);
    try {
      // Nothing stacked above the preview: one button for the options, one for full screen.
      expect(await page.locator('.toolbar.narrow').isVisible()).toBe(true);
      expect(await page.locator('.toolbar.narrow > pm-segmented, .toolbar.narrow > .layout-mode').count()).toBe(0);
      const row = await page.locator('.toolbar.narrow').boundingBox();
      // One row: less than two of its buttons high (each a finger's size on touch).
      const button = await page.locator('.toolbar.narrow > .pm-button, .toolbar.narrow > pm-button').first().boundingBox();
      expect(row!.height).toBeLessThan(2 * button!.height);
      await tap(page.locator('#appearance-sheet-btn'));
      await page.waitForFunction(() => ((e) => !!e && (e.matches(':popover-open') || (e as HTMLElement & { open?: boolean }).open === true))(document.getElementById('appearance-sheet')));
      const sheet = page.locator('#appearance-sheet');
      for (const name of ['Layout', 'State', 'Colour mode']) expect(await sheet.getByRole('radiogroup', { name }).isVisible()).toBe(true);
      // Prismora's segmented control: its options are the pm-segment elements in it.
      await tap(sheet.locator('pm-segmented[label="Colour mode"] pm-segment[value=dark]'));
      await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.documentElement.dataset.mode === 'dark');
      const corners = sheet.locator('#tps-radius');
      const input = await corners.elementHandle();
      await corners.fill('0');
      await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.documentElement.style.getPropertyValue('--pm-radius') === '0px');
      expect(await input.evaluate((el) => el.isConnected)).toBe(true);
      expect(await page.locator('#tp-radius').inputValue()).toBe('0');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('component pages: On this page (a column when wide, a button and sheet on a phone); full screen keeps its controls', async () => {
    const wide = await open('/components/button');
    try {
      const links = await wide.page.locator('.site-doc-toc .pm-nav-link').allInnerTexts();
      expect(links).toContain('Variants');
      expect(links).toContain('Attributes');
      // Only the page's own sections, never the title of a sheet or a popover.
      expect(links).not.toContain('Props');
      // The section being read is the one a link to it lands on (Prismora's followHeadings), then the next one.
      expect(await wide.page.locator('.site-doc-toc .pm-nav-link[aria-current="location"]').allInnerTexts()).toEqual([links[0] ?? '']);
      await wide.page.evaluate(() => document.getElementById('attributes')?.scrollIntoView());
      await wide.page.waitForFunction(() => document.querySelector('.site-doc-toc .pm-nav-link[aria-current="location"]')?.textContent?.trim() === 'Attributes');
      expect(wide.errors).toEqual([]);
    } finally { await wide.close(); }
    const phone = await open('/components/button', true);
    try {
      await tap(phone.page.locator('pm-fab.site-toc-btn'));
      await phone.page.waitForFunction(() => ((e) => !!e && (e.matches(':popover-open') || (e as HTMLElement & { open?: boolean }).open === true))(document.getElementById('doc-toc-sheet')));
      await tap(phone.page.locator('#doc-toc-sheet .pm-nav-link', { hasText: 'Attributes' }));
      await phone.page.waitForFunction(() => !((e) => !!e && (e.matches(':popover-open') || (e as HTMLElement & { open?: boolean }).open === true))(document.getElementById('doc-toc-sheet')));
      expect(new URL(phone.page.url()).hash).toBe('#attributes');
      expect(phone.errors).toEqual([]);
    } finally { await phone.close(); }
    // Full screen on its own: back to the docs, light or dark, and the props beside the demo.
    const full = await open('/components/button/preview?full=1&p.variant=soft');
    try {
      expect(await full.page.locator('.fs-bar a', { hasText: 'Button' }).getAttribute('href')).toBe('/components/button?variant=soft');
      expect(await full.page.locator('#fs-variant').inputValue()).toBe('soft');
      await full.page.locator('#fs-variant').selectOption('outline');
      await full.page.waitForFunction(() => document.querySelector('.site-demo-content pm-button')?.getAttribute('variant') === 'outline');
      expect(new URL(full.page.url()).searchParams.get('p.variant')).toBe('outline');
      // The preview starts in the system's mode (a browser may report dark): pick the other one.
      const other = (await full.page.locator('.fs-bar pm-segmented').getAttribute('value')) === 'dark' ? 'light' : 'dark';
      await full.page.locator(`.fs-bar pm-segment[value="${other}"]`).click();
      await full.page.waitForFunction((m) => document.documentElement.dataset.mode === m, other, { timeout: SETTLE }).catch(() => {});
      expect(await full.page.evaluate(() => document.documentElement.dataset.mode)).toBe(other);
      expect(full.errors).toEqual([]);
    } finally { await full.close(); }
    const fullPhone = await open('/components/button/preview?full=1', true);
    try {
      await tap(fullPhone.page.locator('#fs-props-btn'));
      await fullPhone.page.waitForFunction(() => ((e) => !!e && (e.matches(':popover-open') || (e as HTMLElement & { open?: boolean }).open === true))(document.getElementById('fs-props')));
      expect(await fullPhone.page.locator('#fs-props #fs-variant').isVisible()).toBe(true);
    } finally { await fullPhone.close(); }
  });

  for (const trigger of ['scroll', 'focus']) {
    test(`generator: offscreen examples register on ${trigger}`, async () => {
      const { page, errors, close } = await open('/generator', true);
      try {
        const demo = page.locator('.gen .ex-show').first();
        expect(await demo.locator('pm-button:defined').count()).toBeGreaterThan(0);
        expect(await demo.locator('pm-tabs:not(:defined)').count()).toBe(1);
        if (trigger === 'focus') await demo.getByRole('button', { name: 'Solid', exact: true }).focus();
        else await demo.locator('pm-alert').first().scrollIntoViewIfNeeded();
        await demo.locator('pm-tabs:defined').waitFor();
        expect(await demo.locator('section[data-defer-elements]').count()).toBe(0);
        await demo.getByRole('tab', { name: 'Preview' }).click();
        await demo.getByRole('tab', { name: 'Preview', selected: true }).waitFor();
        expect(errors).toEqual([]);
      } finally { await close(); }
    });
  }

  test('generator: the screen it starts with comes back whole after another one, and after the other mode', async () => {
    for (const phone of [false, true]) {
      const { page, errors, close } = await open('/generator', phone);
      try {
        const shown = () => page.locator('.pane').evaluateAll((panes) => panes.map((pane) => [pane.getAttribute('data-mode'), pane.querySelectorAll('.ex-show > section > h2').length, pane.querySelectorAll('pm-alert').length]));
        const pick = (label: string) => page.locator('pm-select[label="Preview screen"] select').selectOption({ label });
        // A wide screen gets its second pane when the page starts: the server's HTML holds the light one.
        await eventually(async () => expect((await shown()).map(([mode]) => mode)).toEqual(phone ? ['light'] : ['light', 'dark']));
        const both = await shown();
        const [light] = both;
        expect(light![1]).toBeGreaterThan(5);
        for (let round = 0; round < 2; round++) {
          await pick('Pricing');
          await eventually(async () => expect((await shown()).map(([, sections]) => sections)).toEqual(both.map(() => 0)));
          await pick('All components');
          await eventually(async () => expect(await shown()).toEqual(both));
        }
        // Its elements are alive, also those that register when they come near the screen: a tab can be chosen.
        const tabs = page.locator('.pane[data-mode="light"] pm-tabs').first();
        await tabs.scrollIntoViewIfNeeded();
        await tabs.getByRole('tab', { name: 'Preview' }).click();
        await tabs.getByRole('tab', { name: 'Preview', selected: true }).waitFor();
        if (!phone) {
          const mode = (name: string) => page.locator('.gen-toolbar').getByRole('radio', { name, exact: true }).click();
          await mode('Dark');
          await eventually(async () => expect((await shown()).map(([m, sections]) => [m, sections])).toEqual([['dark', light![1]]]));
          await mode('Light');
          await eventually(async () => expect(await shown()).toEqual([light!]));
          await mode('Light + dark');
          await eventually(async () => expect(await shown()).toEqual(both));
        }
        expect(errors).toEqual([]);
      } finally { await close(); }
    }
  });

  test('generator: a first tap during loading keeps the saved theme in history exactly once', async () => {
    const gate = Promise.withResolvers<void>();
    const seed = '#029899';
    const { page, errors, close } = await open('/generator', {
      started: false,
      phone: true,
      before: async (p) => {
        await p.addInitScript((seed) => localStorage.setItem('pm-gen-config', JSON.stringify({ seed })), seed);
        await p.route(/\/routes\/generator\/[^/]+\.js$/, async (route) => {
          await gate.promise;
          await route.continue();
        });
      },
    });
    try {
      await hydrated(page);
      expect(await page.locator('link[rel="modulepreload"][href*="/routes/generator/"]').count()).toBe(0);
      expect(await page.locator('.gen-head h1').textContent()).toBe('Theme generator');
      await tap(page.getByRole('button', { name: 'Randomize', exact: true }));
      expect(await page.evaluate(() => localStorage.getItem('pm-gen-history'))).toBeNull();
      gate.resolve();
      await page.waitForFunction(() => localStorage.getItem('pm-gen-history'));
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pm-gen-history') ?? '[]'))).toEqual([
        expect.objectContaining({ config: expect.objectContaining({ seed }) }),
      ]);
      expect(errors).toEqual([]);
    } finally { gate.resolve(); await close(); }
  });

  // These pages load the sheets of what they show. (assets.ts of the site: SHELL and FRONT_PAGES.) What this names is
  // of a component whose sheet the page does not have.
  for (const path of ['/', '/docs', '/generator']) test(`${path} looks the same with the stylesheet of every component`, async () => {
    const whole = readdirSync(join(SITE_BUILD, '_pm')).find((file) => /^prismora\.[a-f0-9]+\.css$/.test(file));
    expect(whole).toBeDefined();
    for (const phone of [false, true]) {
      // The previews in frames get no answer: one that came between the two looks would be a change of its own.
      const before = (p: Page) => p.route('**/examples/*/preview*', () => {});
      const { page, errors, close } = await open(path, { phone, reducedMotion: 'reduce', before });
      try {
        // Further down, more islands start.
        await page.evaluate(async () => {
          for (let y = document.body.scrollHeight; y > -innerHeight; y -= innerHeight) {
            scrollTo(0, y);
            await new Promise(requestAnimationFrame);
          }
        });
        await updated(page);
        const changed = await page.evaluate(async (href) => {
          const names = [...getComputedStyle(document.body)].filter((name) => !name.startsWith('--'));
          const looks = () => {
            // Laid out anew, at the start of every animation.
            document.documentElement.style.display = 'none';
            void document.body.offsetWidth;
            document.documentElement.style.display = '';
            for (const animation of document.getAnimations()) if (animation.timeline === document.timeline) {
              animation.pause();
              animation.currentTime = 0;
            }
            return [...document.body.querySelectorAll('*')].flatMap((el) => ['', '::before', '::after'].map((part) => {
              const style = getComputedStyle(el, part);
              const drawn = !part || !['none', 'normal'].includes(style.content);
              return { of: `${el.localName}.${el.classList}${part}`, values: drawn ? names.map((name) => style.getPropertyValue(name)) : [] };
            }));
          };
          const before = looks();
          const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href });
          const loaded = new Promise((done) => { link.onload = done; });
          document.querySelector('link[href*="/_pm/prismora-shell."]')?.after(link);
          await loaded;
          return looks().flatMap(({ of, values }, i) => {
            const old = before[i]?.values ?? [];
            const other = names.flatMap((name, n) => values[n] === old[n] ? [] : [`${name}: ${old[n]} -> ${values[n]}`]);
            return other.length ? [`${of} { ${other.join('; ')} }`] : [];
          });
        }, `/_pm/${whole}`);
        expect(changed).toEqual([]);
        expect(errors).toEqual([]);
      } finally { await close(); }
    }
  });

  test('generator: the preview follows its page heading and ships only the component choices', async () => {
    const { page, errors, close } = await open('/generator', {
      phone: true,
      before: (p) => p.addInitScript(() => {
        // Any class rewrite on the scope forces every example to read its theme again.
        new MutationObserver((records, observer) => {
          if (records.some((r) => r.target instanceof Element && r.target.matches('.gen-scope'))) {
            document.documentElement.dataset.previewRestyled = 'true';
            observer.disconnect();
          }
        }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
      }),
    });
    try {
      const headings = await page.locator('.gen h1, .gen .ex-show :is(h2,h3,h4)').evaluateAll((items) =>
        items.filter((el) => el.getBoundingClientRect().height).map((el) => el.localName));
      expect(headings.slice(0, 2)).toEqual(['h1', 'h2']);
      expect(await page.locator('#cd-button-variant option').count()).toBe(0);
      expect(await page.locator('.below .report').count()).toBe(0);
      expect(await page.locator('.gen-scope.gen-default > .pane').count()).toBe(1);
      expect(await page.locator('html').getAttribute('data-preview-restyled')).toBeNull();
      expect(await page.locator('.gen-head pm-button > svg[slot="start"]').count()).toBe(4);
      expect(await page.evaluate(() => performance.getEntriesByType('resource')
        .some((e) => /\/ExportPanel-[^/]+\.js/.test(e.name)))).toBe(false);
      // The manifest alone was over 400 KiB decoded. The initial scripts also include all preview examples.
      const scripts = await page.evaluate(() => performance.getEntriesByType('resource')
        .filter((e): e is PerformanceResourceTiming => e instanceof PerformanceResourceTiming && e.name.endsWith('.js'))
        .reduce((sum, e) => sum + e.decodedBodySize, 0));
      expect(scripts).toBeLessThan(600 * 1024);
      await page.locator('.below').scrollIntoViewIfNeeded();
      await page.locator('.below .report').waitFor();
      await page.setViewportSize({ width: 1280, height: 800 });
      await seedField(page).waitFor({ state: 'visible' });
      expect(await page.locator('#cd-button-variant option').count()).toBeGreaterThan(1);
      await page.locator('.gen-scope > .pane[data-mode="dark"]').waitFor({ state: 'attached' });
      expect(await page.locator('.gen-scope > .pane').count()).toBe(2);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('phone: the generator\'s settings sheet is closed until asked for, and nothing is drawn over the page', async () => {
    const { page, errors, close } = await open('/generator', true);
    try {
      // Prismora's bottom drawer, closed until asked for: nothing of it drawn over the page.
      await page.waitForFunction(() => document.getElementById('gen-controls')?.localName === 'pm-drawer');
      const shown = () => page.evaluate(() => { const d = (document.getElementById('gen-controls') as HTMLElement & { open?: boolean }); return [!!d.open, getComputedStyle(d.shadowRoot?.querySelector('dialog') ?? d).display]; });
      expect(await shown()).toEqual([false, 'none']);
      expect(await page.locator('#gen-settings pm-color-picker:defined').count()).toBe(0);
      await tap(page.locator('pm-fab.gen-open'));
      await page.locator('#gen-settings pm-color-picker:defined').first().waitFor({ state: 'visible' });
      await page.waitForFunction(() => (document.getElementById('gen-controls') as HTMLElement & { open?: boolean }).open === true);
      await tap(page.getByRole('button', { name: 'Done' }));
      await page.waitForFunction(() => getComputedStyle(document.getElementById('gen-controls')!.shadowRoot!.querySelector('dialog')!).display === 'none');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('phone: generator actions fit with a full history and Export stays reachable', async () => {
    const { page, errors, close } = await open('/generator', {
      phone: true,
      before: (p) => p.addInitScript(() => {
        const history = Array.from({ length: 10 }, (_, i) => ({ at: Date.now() - i * 60_000, config: { seed: `#22445${i}` } }));
        localStorage.setItem('pm-gen-history', JSON.stringify(history));
      }),
    });
    try {
      const actions = page.locator('.gen-head > .pm-cluster');
      await actions.locator('.hist-btn .pm-badge').waitFor();
      expect(await actions.locator('.hist-btn .pm-badge').textContent()).toBe('10');
      for (const width of [360, 352, 375, 390, 320]) {
        await page.setViewportSize({ width, height: 800 });
        const overflow = await actions.evaluate((row) => {
          const root = document.documentElement;
          const bounds = row.getBoundingClientRect();
          const outside = [...row.querySelectorAll('button, pm-button, pm-button-group, pm-theme-switch, .pm-badge')]
            .filter((el) => {
              const r = el.getBoundingClientRect();
              return r.width && (r.left < bounds.left - 0.5 || r.right > bounds.right + 0.5);
            }).map((el) => el.localName);
          return { page: root.scrollWidth - root.clientWidth, outside };
        });
        expect(overflow, `actions at ${width}px`).toEqual({ page: 0, outside: [] });
      }
      await tap(page.getByRole('button', { name: 'Export', exact: true }));
      await page.locator('#export-dlg .exp pre').waitFor({ state: 'visible' });
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('phone: the generator never gets wider than the screen, whatever theme Randomize makes', async () => {
    const { page, errors, close } = await open('/generator', true);
    try {
      // How far the page scrolls sideways and, when it does, the outermost parts that reach past the screen.
      const wide = () => page.evaluate(() => {
        const w = document.documentElement.clientWidth;
        const past = (el: Element | null) => !!el && el.getBoundingClientRect().right > w + 0.5;
        const over = document.documentElement.scrollWidth - w;
        const parts = over ? [...document.body.querySelectorAll('*')].filter((el) => past(el) && !past(el.parentElement))
          .map((el) => `${el.localName}${[...el.classList].slice(0, 2).map((c) => `.${c}`).join('')} to ${el.getBoundingClientRect().right.toFixed(1)}`) : [];
        return { over, parts: parts.slice(0, 6) };
      });
      expect(await wide()).toEqual({ over: 0, parts: [] });
      // History gets a count and each theme brings its own sizes: the action row stays one row inside the screen.
      const count = () => page.locator('.hist-btn button').getAttribute('aria-label');
      let before = await count();
      for (let i = 0; i < 6; i++) {
        await tap(page.getByRole('button', { name: /^Randomize$/ }));
        // The new theme is on the page: the history has counted the one it replaced, and its view transition is over.
        const after = await until(count, (label) => label !== before);
        expect(after, `Randomize ${i + 1} added to the history`).not.toBe(before);
        before = after;
        await settle(page);
        expect(await wide(), `Randomize ${i + 1}`).toEqual({ over: 0, parts: [] });
        const row = await page.locator('.gen-head > .pm-cluster').evaluate((el) => { const r = el.getBoundingClientRect(); return [r.right <= innerWidth, r.height < 80]; });
        expect(row).toEqual([true, true]);
      }
      // The settings are behind the button at the bottom, not laid out over the preview.
      expect(await page.locator('pm-fab.gen-open').isVisible()).toBe(true);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('the button of On this page lies over no menu, at every width that has one', async () => {
    const page = await browser.newPage();
    await page.goto(base + '/docs/theming');
    await hydrated(page);
    for (const width of [390, 840, 960, 1100, 1270]) {
      await page.setViewportSize({ width, height: 760 });
      await rendering(page);
      const over = await page.evaluate(() => {
        const box = document.querySelector('.site-toc-btn')?.getBoundingClientRect();
        if (!box?.width) return ['no button'];
        return [...document.querySelectorAll('.site-doc-nav, .doc-menu-btn')]
          .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left < box.right && r.right > box.left; })
          .map((e) => e.className);
      });
      expect({ width, over }).toEqual({ width, over: [] });
    }
    await page.close();
  }, 30_000);

  test('phone: search beside a filter sheet; playground props and appearance in sheets that leave the preview in sight; On this page', async () => {
    const { page, errors, close } = await open('/components', true);
    try {
      // The categories are behind a filter button beside the search, not a wall of chips.
      expect(await page.locator('search.gallery-filter .cats').isVisible()).toBe(false);
      expect(await page.locator('search.gallery-filter.narrow').isVisible()).toBe(true);
      await tap(page.locator('.filter-btn'));
      const sheet = page.locator('#gallery-cats');
      await page.waitForFunction(() => ((e) => !!e && (e.matches(':popover-open') || (e as HTMLElement & { open?: boolean }).open === true))(document.getElementById('gallery-cats')));
      expect(await sheet.locator('[aria-current="true"]').innerText()).toContain('All');
      await tap(sheet.getByRole('button', { name: /^Forms/ }));
      await page.waitForFunction(() => !((e) => !!e && (e.matches(':popover-open') || (e as HTMLElement & { open?: boolean }).open === true))(document.getElementById('gallery-cats')));
      expect(await page.locator('.chosen').innerText()).toContain('Forms');
      expect(await page.locator('main section h2').first().innerText()).toContain('Forms');
      await tap(page.getByRole('button', { name: 'Show all components' }));
      expect(await page.locator('.chosen').count()).toBe(0);

      // The playground: icon buttons; Props opens a sheet that leaves the preview above it in sight.
      await page.goto(base + '/components/button');
      await hydrated(page);
      expect(await page.locator('.playground form.controls').isVisible()).toBe(false);
      await tap(page.locator('#pg-props-sheet-btn'));
      await page.waitForFunction(() => ((e) => !!e && (e.matches(':popover-open') || (e as HTMLElement & { open?: boolean }).open === true))(document.getElementById('pg-props')));
      // The sheet slides up: what it leaves in sight is measured once it has arrived (on its way it covers less).
      await arrived(page.locator('#pg-props'));
      const seen = await page.evaluate(() => {
        const stage = document.querySelector('[data-peek-target]')!.getBoundingClientRect();
        const host = document.getElementById('pg-props')!; const sheet = (host.shadowRoot?.querySelector('dialog') ?? host).getBoundingClientRect();
        const header = document.querySelector('.site-header')!.getBoundingClientRect();
        return { stageTop: stage.top >= header.bottom - 1, visible: sheet.top - Math.max(stage.top, header.bottom) };
      });
      expect(seen.stageTop).toBe(true);
      expect(seen.visible).toBeGreaterThan(120);
      await page.locator('#pg-variant').selectOption('outline');
      expect(await page.locator('#pg-props-sheet-btn .pm-badge').innerText()).toBe('1');
      await page.keyboard.press('Escape');
      await tap(page.locator('#appearance-sheet-btn'));
      await page.waitForFunction(() => ((e) => !!e && (e.matches(':popover-open') || (e as HTMLElement & { open?: boolean }).open === true))(document.getElementById('appearance-sheet')));
      expect(await page.locator('#appearance-sheet #tps-surface').isVisible()).toBe(true);
      await page.keyboard.press('Escape');

      // Docs: "On this page" has a button of its own, beside the docs menu, and a link closes its sheet.
      await page.goto(base + '/docs/theming');
      await hydrated(page);
      const toc = page.getByRole('button', { name: 'On this page' });
      const menu = page.getByRole('button', { name: 'Docs menu' });
      const [a, b] = [await toc.boundingBox(), await menu.boundingBox()];
      expect(a!.x + a!.width).toBeLessThan(b!.x);
      await tap(toc);
      await page.waitForFunction(() => ((e) => !!e && (e.matches(':popover-open') || (e as HTMLElement & { open?: boolean }).open === true))(document.getElementById('doc-toc-sheet')));
      const link = page.locator('#doc-toc-sheet a').nth(1);
      const hash = await link.getAttribute('href');
      await tap(link);
      await page.waitForFunction(() => !((e) => !!e && (e.matches(':popover-open') || (e as HTMLElement & { open?: boolean }).open === true))(document.getElementById('doc-toc-sheet')));
      expect(new URL(page.url()).hash).toBe(hash!);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('light / dark / system switch sets the colour mode', async () => {
    const { page, errors, close } = await open('/');
    try {
      // The mode changes inside a view transition, which starts later in WebKit than a fixed pause allows for.
      const mode = (want: string | undefined) => page.waitForFunction((w) => document.documentElement.dataset.mode === w, want, { timeout: SETTLE }).catch(() => undefined);
      await page.getByRole('radio', { name: 'Dark' }).check();
      await mode('dark');
      expect(await page.evaluate(() => document.documentElement.dataset.mode)).toBe('dark');
      await page.getByRole('radio', { name: /^System/ }).check();
      await mode(undefined);
      expect(await page.evaluate(() => document.documentElement.dataset.mode)).toBeUndefined();
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('a mode picked on the site wins over the system one in component stages too (no opposite background)', async () => {
    for (const [os, site] of [['dark', 'light'], ['light', 'dark']] as const) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: os });
      try {
        await ctx.addInitScript((m) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('pm-theme', JSON.stringify({ mode: m })); sessionStorage.setItem('seeded', '1'); } }, site);
        const page = await ctx.newPage();
        await page.goto(`${base}/components/button`);
        await hydrated(page);
        const scheme = await page.evaluate(() => {
          const lum = (c: string) => { const m = /oklch\(([\d.]+)|oklab\(([\d.]+)/.exec(c); return m ? Number(m[1] ?? m[2]) : NaN; };
          const stage = document.querySelector('.stage')!;
          return { root: document.documentElement.dataset.mode, stage: getComputedStyle(stage).colorScheme, light: lum(getComputedStyle(stage).backgroundColor) > 0.6 };
        });
        expect(scheme.root).toBe(site);
        expect(scheme.stage).toBe(site);
        expect(scheme.light).toBe(site === 'light');
      } finally { await ctx.close(); }
    }
  });

  test('dialog opens from a pm-button invoker and closes with its close button', async () => {
    const { page, errors, close } = await open('/components/dialog');
    try {
      await page.locator('.site-demo-content pm-button', { hasText: 'Open dialog' }).click();
      await eventually(async () => expect(await page.evaluate(() => (document.querySelector('#demo-dialog') as HTMLElement & { open: boolean }).open)).toBe(true));
      await arrived(page.locator('#demo-dialog'));
      await page.locator('#demo-dialog').getByRole('button', { name: 'Close' }).click();
      // Closed once its exit transition has run, which takes longer in WebKit.
      await page.waitForFunction(() => !(document.querySelector('#demo-dialog') as HTMLElement & { open: boolean }).open, undefined, { timeout: SETTLE }).catch(() => undefined);
      expect(await page.evaluate(() => (document.querySelector('#demo-dialog') as HTMLElement & { open: boolean }).open)).toBe(false);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});

describe('theme generator', () => {
  test('seed change restyles the preview; share URL round-trips; export equals CLI/MCP output', async () => {
    const { page, errors, close } = await open('/generator');
    try {
      // The shell can finish before the editor. Both palettes belong to the editor.
      const buttons = page.locator('.pal button[aria-label^="accent-9 "]');
      await buttons.nth(1).waitFor({ state: 'attached' });
      const before = await accentBg(page);
      const swatches = () => buttons.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
      const colors = await swatches();
      expect(colors).toHaveLength(2);
      const address = await page.evaluate(() => location.href);
      // Prismora's colour picker applies a typed colour on Enter (or when the field is left).
      await seedField(page).fill('#0ea5e9');
      await seedField(page).press('Enter');
      // The theme is applied in a view transition, and the address follows the theme.
      await eventually(async () => expect(await accentBg(page)).not.toBe(before));
      await eventually(async () => {
        const next = await swatches();
        expect(next).toHaveLength(2);
        expect(next[0]).not.toBe(colors[0]);
        expect(next[1]).not.toBe(colors[1]);
      });
      const url = await until(() => page.evaluate(() => location.href), (href) => href !== address && href.includes('#t=1.'));
      expect(url).not.toBe(address);
      expect(url).toContain('#t=1.');
      const fresh = await open(url.replace(base, ''));
      try {
        await eventually(async () => expect(await seedField(fresh.page).inputValue()).toBe('#0ea5e9'));
      } finally { await fresh.close(); }

      await page.locator('pm-button[commandfor="export-dlg"]').click();
      // The code block holds the text without its final line break (and has it once the dialog has drawn it).
      const viaMcp = await importThemeUrl(url);
      const exported = await until(async () => (await page.locator('.exp pre').textContent()) ?? '', (text) => text.trimEnd() === viaMcp.css.trimEnd());
      expect(exported.trimEnd()).toBe(viaMcp.css.trimEnd());
      // Figma reads a file per mode, so its download is those files together.
      await page.locator('.exp pm-segment', { hasText: 'Figma' }).click();
      await eventually(async () => expect(await page.locator('.exp pre').textContent()).toContain('"colorSpace": "srgb"'));
      const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download' }).click()]);
      expect(download.suggestedFilename()).toBe('my-theme-figma.zip');
      const archive = readFileSync(await download.path(), 'latin1');
      for (const [name, mode] of figmaLibrary(viaMcp.config)) expect(archive).toContain(`${name}${JSON.stringify(mode, null, 2)}`);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('the address is left as it is until the theme changes; then it holds the changed theme only', async () => {
    // The Firefox CI flake of the test above: the page wrote the default theme's link a moment after it opened, and a
    // test (or a reader) that read the address before then took that link for the one of its change.
    const { page, errors, close } = await open('/generator', { before: async (p) => {
      await p.clock.install();
      await p.addInitScript(() => {
        const links: string[] = [];
        Reflect.set(window, '__links', links);
        const replace = history.replaceState.bind(history);
        history.replaceState = (data, unused, url) => { if (String(url ?? '').includes('#t=')) links.push(String(url)); replace(data, unused, url); };
      });
    } });
    try {
      const links = () => page.evaluate(() => [...(Reflect.get(window, '__links') as string[])]);
      // Past the moment the theme is saved after a change (350 ms), with nothing changed.
      await page.clock.runFor(2000);
      await seedField(page).fill('#0ea5e9');
      await seedField(page).press('Enter');
      await page.clock.runFor(2000);
      const written = await until(links, (list) => list.length > 0);
      // Before: the default theme's link, then the new one.
      expect(written).toHaveLength(1);
      expect(JSON.stringify((await importThemeUrl(`${base}/generator${written[0]}`)).config)).toContain('#0ea5e9');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('a pending generator edit stays saved without adding a theme link to the next page', async () => {
    const { page, errors, close } = await open('/generator', { before: (p) => p.clock.install() });
    try {
      await seedField(page).fill('#0ea5e9');
      await seedField(page).press('Enter');
      await page.evaluate(() => document.querySelector<HTMLAnchorElement>('a[href="/docs"]')?.click());
      await page.waitForURL(`${base}/docs`);
      await page.clock.runFor(2000);
      await updated(page);
      expect(await page.evaluate(() => localStorage.getItem('pm-gen-config'))).toContain('#0ea5e9');
      expect(page.url()).toBe(`${base}/docs`);
      // (The test's clock also holds the frames in which an element answers a new size: WebKit can tell so.)
      expect(errors.filter((e) => !e.startsWith('ResizeObserver loop'))).toEqual([]);
    } finally { await close(); }
  });

  test('a broken generator link preserves the last saved theme', async () => {
    const stored = JSON.stringify({ seed: '#029899' });
    const { page, errors, close } = await open('/generator#t=broken', {
      before: (p) => p.addInitScript((s) => localStorage.setItem('pm-gen-config', s), stored),
    });
    try {
      expect(await seedField(page).inputValue()).toBe('#029899');
      expect(await page.evaluate(() => localStorage.getItem('pm-gen-config'))).toBe(stored);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('the generator can edit and share when storage is full and reports an unsuccessful save', async () => {
    const { page, errors, close } = await open('/generator', {
      before: (p) => p.addInitScript(() => {
        const write = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
          if (key.startsWith('pm-gen-')) throw new DOMException('Full', 'QuotaExceededError');
          write.call(this, key, value);
        };
      }),
    });
    try {
      await seedField(page).fill('#0ea5e9');
      await seedField(page).press('Enter');
      await page.waitForURL(/#t=/, { timeout: SETTLE });
      expect((await importThemeUrl(page.url())).config.seed).toBe('#0ea5e9');
      await page.locator('summary:text-is("Presets")').click();
      await page.getByRole('button', { name: 'Save current' }).click();
      expect(await page.locator('p.s-generator-page[aria-live]').textContent()).toContain('Could not save');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('a theme with any name is drawn, shared, saved and there again after a reload', async () => {
    const { page, errors, close } = await open('/generator');
    const saved = () => page.evaluate((): string[] => JSON.parse(localStorage.getItem('pm-gen-saved') ?? '[]').map((s: { name: string }) => s.name));
    const name = page.locator('#g-name');
    const save = async () => {
      if (!await page.getByRole('button', { name: 'Save current' }).isVisible()) await page.locator('summary:text-is("Presets")').click();
      await page.getByRole('button', { name: 'Save current' }).click();
    };
    try {
      await name.waitFor({ state: 'attached' });
      for (const [i, [label, colour]] of ([['Smith & Sons (dark)', '#0ea5e9'], ["Ali's v1.2 / beta 🌅", '#e11d48'], ['हिन्दी */ </style>', '#15803d']] as const).entries()) {
        const before = await accentBg(page);
        await name.fill(label);
        // The preview still follows the controls.
        await seedField(page).fill(colour);
        await seedField(page).press('Enter');
        await eventually(async () => expect(await accentBg(page)).not.toBe(before));
        await save();
        expect(await until(saved, (names) => names[0] === label)).toHaveLength(i + 1);
        await page.waitForURL(/#t=1\./, { timeout: SETTLE });
        await eventually(async () => expect((await importThemeUrl(page.url())).config.name).toBe(label));
        await page.goto(`${base}/generator`);
        await hydrated(page);
        await eventually(async () => expect(await name.inputValue()).toBe(label));
        await page.locator('summary:text-is("Presets")').click();
        await page.getByRole('button', { name: label, exact: true }).waitFor({ timeout: SETTLE });
      }
      expect(await saved()).toHaveLength(3);
      // A named theme too: chosen in the preview, it is drawn in its own colours.
      await page.locator('summary', { hasText: 'Named themes' }).click();
      await page.getByLabel('New theme name').fill("Ocean's «blue» [2]");
      await page.getByRole('button', { name: 'Add', exact: true }).click();
      await eventually(async () => expect(await page.locator('.pane').first().getAttribute('data-theme')).toBe("preview Ocean's «blue» [2]"));
      expect(await page.locator('.pane').first().evaluate((el) => getComputedStyle(el).colorScheme)).toBe('dark');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  // The names a theme writes, and those it leaves to the defaults of the elements. The speed of motion is the visitor's own.
  const TOKENS = [...new Set([
    ...buildThemeCss({ seed: '#6d4aff' }, { includeSurfaces: false }).matchAll(/--pm-[\w-]+(?=:)/g),
  ].map((m) => m[0]).concat([...STYLE_CONTROLS, ...STYLE_COLORS].map((c) => c.token)))].filter((name) => name !== '--pm-motion-scale');
  /** What the tokens give to the properties that use them. Their text can differ for the same value: the site's own sheets are minified. */
  const tokensOf = (p: Page, selector: string) => p.locator(selector).first().evaluate((el, names) => {
    const uses = ['color', 'width', 'opacity', 'z-index', 'box-shadow', 'background-image', 'filter', 'border-style', 'font-family', 'font-weight', 'line-height', 'letter-spacing', 'transition', 'outline', 'corner-shape'];
    const probe = (name?: string) => {
      const i = document.createElement('i');
      if (name) i.style.cssText = uses.map((use) => `${use}: var(${name})`).join('; ');
      return i;
    };
    const box = document.createElement('div');
    box.style.cssText = 'all: initial; display: none';
    const none = probe();
    const probes = names.map((name) => [name, probe(name)] as const);
    box.append(none, ...probes.map(([, i]) => i));
    el.append(box);
    try {
      const unset = getComputedStyle(none);
      return Object.fromEntries(probes.map(([name, i]) => {
        const style = getComputedStyle(i);
        const given = uses.filter((use) => style.getPropertyValue(use) !== unset.getPropertyValue(use)).map((use) => `${use}: ${style.getPropertyValue(use)}`);
        // The site draws its text in faces with the measure of Inter until that has loaded. Engines write the names of
        // fonts with and without quotes. A value that no property here takes stays as the file has it, spaces and all.
        return [name, (given.join('; ') || style.getPropertyValue(name).replace(/\s+/g, ' ').replace(/ ?, ?/g, ', ').trim()).replace(/["']?Inter Arial["']?, ["']?Inter DejaVu["']?, /g, '')];
      }));
    } finally { box.remove(); }
  }, TOKENS);
  /** The same names in an app that loads only the exported theme, in a window of the size of `like`. `html`: attributes of its first tag. */
  const appTokens = async (like: Page, config: ThemeConfig, html = '') => {
    const app = await browser.newContext({ viewport: like.viewportSize() });
    try {
      const page = await app.newPage();
      await page.setContent(`<!DOCTYPE html><html data-mode="light" ${html}><body></body></html>`);
      for (const content of [readFileSync(join(import.meta.dir, '../packages/elements/css/dist/foundation.css'), 'utf8'), buildThemeCss(config)]) await page.addStyleTag({ content });
      return await tokensOf(page, 'html');
    } finally { await app.close(); }
  };
  /** A visitor of the site with a theme and settings of their own. */
  const settled = JSON.stringify({ mode: 'light', theme: 'ocean', surface: 'glass', tune: { '--pm-radius': '20px', '--pm-density': '0.7', '--pm-shadow-strength': '2' } });

  test.each<[string, ThemeConfig]>([
    ['one colour', { seed: '#0a7f3f' }],
    ['neumorphic with corners', { seed: '#b45309', surface: 'neumorphic', radius: { base: 12 }, neutralChroma: 0.025, currentMark: 'bar' }],
    ['a named theme that the site has, too', { seed: '#0a7f3f', density: 1.2, shadow: { depth: 2 }, themes: { ocean: { seed: '#d9480f', radius: { base: 0 } } } }],
  ])('the preview is the exported theme, and the site around it stays as the visitor has set it: %s', async (_, config) => {
    const { page, errors, close } = await open('/generator', { before: (p) => p.addInitScript((theme) => localStorage.setItem('pm-theme', theme), settled) });
    try {
      const around = await tokensOf(page, 'html');
      expect(around['--pm-radius']).toContain('width: 20px');
      expect(around['--pm-density']).toContain('opacity: 0.7');
      await page.goto(`${base}/generator#t=${await encodeTheme(config)}`);
      await page.reload();
      await hydrated(page);
      const exported = await appTokens(page, config);
      await until(() => tokensOf(page, '.gen-scope'), (now) => now['--pm-accent-9'] === exported['--pm-accent-9']);
      expect(await tokensOf(page, '.gen-scope')).toEqual(exported);
      expect(await tokensOf(page, 'html')).toEqual(around);
      if (config.themes) {
        await page.locator('pm-select[label="Preview theme"]').evaluate((el) => { (el as HTMLElement & { value: string }).value = 'ocean'; el.dispatchEvent(new CustomEvent('pm-change', { detail: { value: 'ocean' } })); });
        await eventually(async () => expect((await tokensOf(page, '.pane'))['--pm-radius']).toContain('width: 0px'));
        expect(await tokensOf(page, '.pane')).toEqual(await appTokens(page, config, 'data-theme="ocean"'));
        expect(await tokensOf(page, 'html')).toEqual(around);
      }
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test.each<[string, Record<string, unknown>]>([
    ['nothing changed', {}],
    ['every kind of choice', { theme: 'sunset', surface: 'glass', font: 'figtree', textSize: 'lg', tune: { '--pm-radius': '6px', '--pm-density': '0.9', '--pm-glass-blur': '30px', '--pm-type-ratio': '1.25' } }],
  ])('Export of Display settings is the look on screen: %s', async (_, prefs) => {
    const { page, errors, close } = await open('/docs', { before: (p) => p.addInitScript((saved) => localStorage.setItem('pm-theme', saved), JSON.stringify({ mode: 'light', theme: null, ...prefs })) });
    try {
      await page.getByRole('button', { name: 'Display settings' }).click();
      const text = await until(async () => (await page.locator('.site-export-out').textContent()) ?? '', (config) => config.includes('defineTheme('));
      const config = parseThemeConfig(JSON.parse(text.slice(text.indexOf('defineTheme(') + 12, text.lastIndexOf(');'))));
      const onScreen = await tokensOf(page, 'html');
      const inApp = await appTokens(page, config, /<html ([^>]*)>/.exec(text)?.[1]);
      // Until a font is chosen, the site draws code in the face of the device. An app may load the theme's own.
      if (!prefs.font) inApp['--pm-font-mono'] = onScreen['--pm-font-mono'] ?? '';
      expect(onScreen).toEqual(inApp);
      if (prefs.textSize) expect(text).toContain('<html data-text-size="lg">');
      const css = await page.locator('pm-copy-button[label="Copy CSS"]').evaluate((el) => el.getAttribute('value') ?? (el as HTMLElement & { value: string }).value);
      expect(css).toContain(`--pm-radius: ${prefs.tune ? '6px' : '15px'};`);
      expect(css).toContain(prefs.surface ? 'data-surface="glass" data-font="figtree" data-text-size="lg"' : 'data-surface="neumorphic"');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('a link is opened as it is, and the theme it replaces is in the History', async () => {
    const own = { name: 'my shop', seed: '#d946ef' };
    const config: ThemeConfig = { seed: { l: 0.55, c: 0.18, h: 30 } };
    const link = `/generator#t=${await encodeTheme(config)}`;
    const { page, errors, close } = await open(link, { before: (p) => p.addInitScript((stored) => {
      if (!localStorage.getItem('pm-gen-config')) localStorage.setItem('pm-gen-config', stored);
    }, JSON.stringify(own)) });
    const past = () => page.evaluate((): { config: ThemeConfig }[] => JSON.parse(localStorage.getItem('pm-gen-history') ?? '[]'));
    const exported = async () => {
      await page.locator('pm-button[commandfor="export-dlg"]').click();
      const text = await until(async () => (await page.locator('.exp pre').textContent()) ?? '', (css) => css.includes('--pm-accent-9'));
      await page.keyboard.press('Escape');
      return text.trimEnd();
    };
    try {
      await eventually(async () => expect((await past()).map((h) => h.config)).toEqual([own]));
      expect(await exported()).toBe(buildThemeCss(config).trimEnd());
      // The same link again is the theme that is open: nothing is replaced.
      await page.reload();
      await hydrated(page);
      expect(await past()).toHaveLength(1);
      // Colours given as numbers have a name in the list, too.
      await page.locator('.rand-main').click();
      await eventually(async () => expect(await past()).toHaveLength(2));
      await page.locator('.hist-btn').click();
      expect(await page.locator('.history .pm-list-heading').allTextContents()).toEqual([expect.stringMatching(/^#[0-9a-f]{6}$/), '#d946ef']);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('a link pasted into the address of the open generator opens its theme, and Back opens the one before it', async () => {
    const { page, errors, close } = await open('/generator');
    const seed = async (value: string) => { await eventually(async () => expect(await seedField(page).inputValue()).toBe(value)); };
    try {
      await seedField(page).fill('#0ea5e9');
      await seedField(page).press('Enter');
      await page.waitForURL(/#t=1\./, { timeout: SETTLE });
      await page.goto(`${base}/generator#t=${await encodeTheme({ name: 'theirs', seed: '#15803d' })}`);
      await seed('#15803d');
      await page.goBack();
      await seed('#0ea5e9');
      // What is changed now is stored and written into the address, as before.
      await page.locator('#g-name').fill('mine');
      await eventually(async () => expect((await importThemeUrl(page.url())).config.name).toBe('mine'));
      await page.locator('.hist-btn').click();
      expect(await page.locator('.history .pm-list-heading').allTextContents()).toEqual(['#15803d', '#0ea5e9']);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('two tabs of the generator keep what is saved in the other one', async () => {
    const { page, errors, close } = await open('/generator');
    const other = await page.context().newPage();
    other.on('pageerror', (e) => errors.push(e.message));
    const stored = (key: string) => page.evaluate((k): number => (JSON.parse(localStorage.getItem(k) ?? '[]') as unknown[]).length, key);
    const saved = (tab: Page) => tab.locator('#gen-settings [aria-label^="Delete "]').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
    try {
      await other.goto(`${base}/generator`);
      await hydrated(other);
      for (const [i, tab] of [page, other, page].entries()) {
        await tab.locator('#g-name').fill(`Theme ${i}`);
        if (i < 2) await tab.locator('summary:text-is("Presets")').click();
        await tab.getByRole('button', { name: 'Save current' }).click();
        await tab.locator('.rand-main').click();
        for (const one of [page, other]) await eventually(async () => expect(await saved(one)).toHaveLength(i + 1));
        await eventually(async () => expect(await stored('pm-gen-history')).toBe(i + 1));
      }
      expect(await saved(other)).toEqual(['Delete Theme 2', 'Delete Theme 1', 'Delete Theme 0']);
      await other.getByRole('button', { name: 'Delete Theme 0' }).click();
      await eventually(async () => expect(await saved(page)).toEqual(['Delete Theme 2', 'Delete Theme 1']));
      expect(await stored('pm-gen-saved')).toBe(2);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('a logo as SVG gives its colours, and a picture that cannot be read says so', async () => {
    const { page, errors, close } = await open('/generator');
    const give = (name: string, mimeType: string, text: string) => page.locator('.controls input[type="file"]').setInputFiles({ name, mimeType, buffer: Buffer.from(text) });
    const says = async (text: string) => { await eventually(async () => expect(await page.locator('p.s-generator-page[aria-live]').textContent()).toContain(text)); };
    const svg = (inside: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${inside}</svg>`;
    try {
      await page.locator('summary:text-is("From an image")').click();
      await give('logo.svg', 'image/svg+xml', svg('<path fill="#0a7f3f" d="M0 0h24v24H0z"/>'));
      await eventually(async () => expect(await seedField(page).inputValue()).toBe('#0a7f3f'));
      await give('photo.png', 'image/png', 'no picture');
      await says('Could not read that picture');
      await give('blank.svg', 'image/svg+xml', svg(''));
      await says('That picture is empty');
      expect(await seedField(page).inputValue()).toBe('#0a7f3f');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('the keyboard keeps its place when an earlier theme is restored and when one is deleted', async () => {
    const { page, errors, close } = await open('/generator');
    const kept = page.locator('#gen-settings [aria-label^="Delete "]');
    const place = async (text: string) => { await eventually(async () => expect(await page.evaluate(() => document.activeElement?.textContent)).toContain(text)); };
    try {
      await page.locator('.rand-main').click();
      await page.locator('.hist-btn button').press('Enter');
      await page.locator('.hist-restore').press('Enter');
      await place('History');
      await page.locator('.hist-btn button').press('Enter');
      await page.getByRole('button', { name: 'Clear history' }).press('Enter');
      await place('History');
      await page.locator('summary:text-is("Presets")').press('Enter');
      await page.getByRole('button', { name: 'Save current' }).press('Enter');
      await kept.press('Enter');
      await eventually(async () => expect(await kept.count()).toBe(0));
      await place('Presets');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('an earlier theme without the named theme on show is shown as itself', async () => {
    const { page, errors, close } = await open('/generator', { before: (p) => p.addInitScript(() => {
      localStorage.setItem('pm-gen-config', JSON.stringify({ name: 'shop', seed: '#d946ef', themes: { night: { scheme: 'dark', seed: '#a78bfa' } } }));
      localStorage.setItem('pm-gen-history', JSON.stringify([{ at: 1, config: { name: 'plain', seed: '#15803d' } }]));
    }) });
    const pane = page.locator('.pane').first();
    try {
      await page.locator('summary', { hasText: 'Named themes' }).click();
      await page.getByRole('button', { name: 'Preview', exact: true }).click();
      await eventually(async () => expect(await pane.locator('.pane-label').textContent()).toBe('light · night'));
      await page.locator('.hist-btn').click();
      await page.locator('.hist-restore').click();
      await eventually(async () => expect(await pane.locator('.pane-label').textContent()).toBe('light'));
      expect(await pane.getAttribute('data-theme')).toBeNull();
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  for (const what of ['the theme of a link', 'a link without a theme']) test(`what is pressed while ${what} is still being read counts, and loses nothing`, async () => {
    const theme = (seed: string): ThemeConfig => ({ name: seed, seed });
    const link = `/generator#t=${what === 'the theme of a link' ? await encodeTheme(theme('#0a7f3f')) : `1.${Buffer.from(Bun.deflateSync('no theme')).toString('base64url')}`}`;
    const kept = { 'pm-gen-config': theme('#0a7f3f'), 'pm-gen-saved': [{ name: 'shop', config: theme('#d946ef') }], 'pm-gen-history': [{ at: 1, config: theme('#111111') }] };
    const { page, errors, close } = await open(link, { started: false, before: async (p) => {
      await p.addInitScript((stored) => {
        for (const [key, value] of Object.entries(stored)) if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
        // Reading the link ends when the test says so.
        const Real = DecompressionStream;
        const gate = new Promise<void>((go) => addEventListener('test-read', () => go(), { once: true }));
        window.DecompressionStream = class extends Real {
          constructor(format: CompressionFormat) {
            super(format);
            const { readable } = this;
            Object.defineProperty(this, 'readable', { value: readable.pipeThrough(new TransformStream({ transform: async (chunk, to) => { await gate; to.enqueue(chunk); } })) });
          }
        };
      }, kept);
    } });
    const themes = (key: string) => page.evaluate((k): string[] => (JSON.parse(localStorage.getItem(k) ?? '[]') as { config: { seed: string } }[]).map((t) => t.config.seed), key);
    try {
      await hydrated(page);
      await page.locator('summary:text-is("Presets")').click();
      await page.getByRole('button', { name: 'Save current' }).click();
      await eventually(async () => expect(await themes('pm-gen-saved')).toEqual(['#0a7f3f', '#d946ef']));
      await page.locator('.rand-main').click();
      await page.evaluate(() => dispatchEvent(new Event('test-read')));
      await eventually(async () => expect(await themes('pm-gen-history')).toEqual(['#0a7f3f', '#111111']));
      // The theme the visitor asked for is the one on the page, in the browser's storage and in the address.
      const made = await until(() => page.evaluate(() => JSON.parse(localStorage.getItem('pm-gen-config') ?? '{}') as ThemeConfig), (c) => c.seed !== '#0a7f3f');
      await eventually(async () => expect(await decodeTheme(new URL(page.url()).hash.slice('#t='.length))).toEqual(made));
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('"Auto-fix", a picture and a second save with the same name leave the theme before them to go back to', async () => {
    const pinned = { name: 'my-theme', seed: '#0a7f3f', pins: { 'accent-11': '#ffff00' } };
    const { page, errors, close } = await open('/generator', { before: (p) => p.addInitScript((stored) => {
      if (!localStorage.getItem('pm-gen-config')) localStorage.setItem('pm-gen-config', stored);
    }, JSON.stringify(pinned)) });
    const seeds = (key: string) => page.evaluate((k): string[] => (JSON.parse(localStorage.getItem(k) ?? '[]') as { name?: string; config: { seed: string } }[]).map((t) => `${t.name ?? ''} ${t.config.seed}`.trim()), key);
    try {
      await page.locator('summary:text-is("Presets")').click();
      const save = page.getByRole('button', { name: 'Save current' });
      await save.click();
      await eventually(async () => expect(await seeds('pm-gen-saved')).toEqual(['my-theme #0a7f3f']));
      await page.getByRole('button', { name: /Auto-fix/ }).click();
      await eventually(async () => expect(await seeds('pm-gen-history')).toEqual(['#0a7f3f']));
      await save.click();
      await eventually(async () => expect(await seeds('pm-gen-saved')).toEqual(['my-theme 2 #0a7f3f', 'my-theme #0a7f3f']));
      // The same theme again is saved already.
      await save.click();
      await eventually(async () => expect(await page.locator('p.s-generator-page[aria-live]').textContent()).toContain('saved as “my-theme 2”'));
      expect(await seeds('pm-gen-saved')).toHaveLength(2);
      await page.locator('summary:text-is("From an image")').click();
      const picture = new PNG({ width: 8, height: 8 });
      for (let i = 0; i < picture.data.length; i += 4) picture.data.set([255, 0, 0, 255], i);
      await page.locator('.controls input[type="file"]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG.sync.write(picture) });
      await eventually(async () => expect(await seeds('pm-gen-history')).toHaveLength(2));
      expect(await seedField(page).inputValue()).toMatch(/^#f/);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('the settings have the same layout beside the preview and in the sheet of a phone, and a preset shows its colours', async () => {
    const layout = (p: Page) => p.evaluate(() => {
      const fields = document.querySelector('#gen-settings .sec')!.children;
      const [first, second] = [fields[0]!.getBoundingClientRect(), fields[1]!.getBoundingClientRect()];
      const presets = document.querySelector<HTMLElement>('#gen-settings .presets')!;
      presets.closest('details')!.open = true;
      return {
        gap: Math.round(second.top - first.bottom),
        columns: getComputedStyle(presets).gridTemplateColumns.split(' ').length,
        colours: [...presets.querySelectorAll('.dots > *')].map((dot) => dot.getBoundingClientRect().width > 6),
      };
    });
    const wide = await open('/generator');
    const phone = await open('/generator', true);
    try {
      await wide.page.locator('#gen-settings .presets').waitFor({ state: 'attached' });
      const beside = await layout(wide.page);
      expect(beside).toEqual({ gap: 12, columns: 2, colours: Array.from({ length: 16 }, () => true) });
      await tap(phone.page.locator('pm-fab.gen-open'));
      await phone.page.locator('#gen-settings .sec').first().waitFor({ state: 'visible' });
      await eventually(async () => expect(await layout(phone.page)).toEqual(beside));
      expect([...wide.errors, ...phone.errors]).toEqual([]);
    } finally { await wide.close(); await phone.close(); }
  });

  test('a stored theme that cannot be read is shown, kept by the next save, and deleted only by a person', async () => {
    const odd = { name: 'From another version', config: { seed: 'color(display-p3 1 0 0)' } };
    const last = { seed: '#0ea5e9', typography: { sans: 'Foo; bar' } };
    const { page, errors, close } = await open('/generator', {
      before: (p) => p.addInitScript(({ list, config }) => {
        if (localStorage.getItem('pm-gen-saved')) return;
        localStorage.setItem('pm-gen-saved', list);
        localStorage.setItem('pm-gen-config', config);
      }, { list: JSON.stringify([odd, { name: 'Good', config: { seed: '#15803d' } }]), config: JSON.stringify(last) }),
    });
    const stored = () => page.evaluate((): unknown[] => JSON.parse(localStorage.getItem('pm-gen-saved') ?? '[]'));
    const lost = page.locator('.unread');
    try {
      // The theme last worked on is the next to be written over, so it is among the saved ones now.
      await eventually(async () => expect(await page.locator('p.s-generator-page[aria-live]').textContent()).toContain('Your last theme cannot be read'));
      await page.locator('summary:text-is("Presets")').click();
      expect(await lost.allTextContents()).toEqual([expect.stringMatching(/^Your last theme cannot be read by this version\. It is kept\..*typography\.sans/), expect.stringMatching(/^From another version cannot be read .*theme\.seed/)]);
      await page.locator('#g-name').fill('Next');
      await page.getByRole('button', { name: 'Save current' }).click();
      const kept = await until(stored, (list) => list.length === 4);
      expect(kept).toEqual([{ name: 'Next', config: expect.anything() }, { name: 'Good', config: { seed: '#15803d' } }, { name: 'Your last theme', config: last }, odd]);
      await page.reload();
      await hydrated(page);
      await page.locator('summary:text-is("Presets")').click();
      await eventually(async () => expect(await lost.count()).toBe(2));
      await page.getByRole('button', { name: 'Delete From another version' }).click();
      expect(await until(stored, (list) => list.length === 3)).not.toContainEqual(odd);
      expect(await lost.count()).toBe(1);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('randomize: icons, not emoji; one part at a time; history of the last 10 to restore or save, kept on reload', async () => {
    const { page, errors, close } = await open('/generator');
    // The theme is applied in a view transition, which ends a frame or more after the click: wait for the result
    // (up to 10 s: a busy CI machine runs twelve transitions back to back below).
    try {
      const rand = page.getByRole('button', { name: 'Randomize', exact: true });
      const histBtn = page.locator('.hist-btn');
      // The server supplies the icon in the start slot, outside the button's shadow tree.
      expect(await page.locator('.rand-main > svg[slot="start"]:visible').count()).toBe(1);
      expect(await page.locator('.gen-head').textContent()).not.toMatch(/\p{Extended_Pictographic}/u);
      // Closed popovers draw nothing over the buttons.
      expect(await page.locator('#rand-menu, #gen-history').evaluateAll((els) => els.map((e) => e.matches(':popover-open') || !!e.getClientRects().length))).toEqual([false, false]);
      expect(await until(() => histBtn.locator('button').getAttribute('aria-label'), (v) => v === 'History: no earlier themes yet')).toBe('History: no earlier themes yet');
      const seed = () => seedField(page).inputValue();
      const first = await seed();
      await rand.click();
      expect(await until(seed, (v) => v !== first)).not.toBe(first);
      // Only surface & corners: the colours stay.
      const second = await seed();
      await page.getByRole('button', { name: 'Randomize only part of the theme' }).click();
      await page.getByRole('menuitem', { name: 'Only surface & corners' }).click();
      expect(await until(seed, (v) => v === second)).toBe(second);
      expect(await until(() => histBtn.locator('button').getAttribute('aria-label'), (v) => v === 'History: 2 earlier themes')).toBe('History: 2 earlier themes');
      // Restore the first theme; the one on screen goes into the history, nothing is lost.
      await histBtn.click();
      await page.waitForFunction(() => { const m = document.getElementById('gen-history'); return !!m?.matches(':popover-open') && !m.getAnimations({ subtree: true }).some((a) => a.playState === 'running'); });
      const rows = page.locator('#gen-history .hist-restore');
      expect(await rows.count()).toBe(2);
      await rows.last().click();
      expect(await until(seed, (v) => v === first)).toBe(first);
      expect(await until(() => histBtn.locator('button').getAttribute('aria-label'), (v) => v === 'History: 2 earlier themes')).toBe('History: 2 earlier themes');
      // Save one from the history into Saved in this browser.
      await histBtn.click();
      await page.locator('#gen-history').getByRole('button', { name: /^Save / }).first().click();
      expect(await until(() => page.evaluate(() => JSON.parse(localStorage.getItem('pm-gen-saved') ?? '[]').length as number), (v) => v === 1)).toBe(1);
      // At most 10, and kept after a reload.
      await page.keyboard.press('Escape');
      for (let i = 0; i < 12; i++) await rand.click();
      expect(await until(() => histBtn.locator('button').getAttribute('aria-label'), (v) => v === 'History: 10 earlier themes')).toBe('History: 10 earlier themes');
      // Kept means stored: the reload reads what the browser holds by then.
      expect(await until(() => page.evaluate(() => (JSON.parse(localStorage.getItem('pm-gen-history') ?? '[]') as unknown[]).length), (n) => n === 10)).toBe(10);
      await page.reload();
      await hydrated(page);
      expect(await until(() => histBtn.locator('button').getAttribute('aria-label'), (v) => v === 'History: 10 earlier themes')).toBe('History: 10 earlier themes');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('image extraction sets the seed; auto-fix repairs a bad pin', async () => {
    const { page, errors, close } = await open('/generator');
    try {
      const logo = new PNG({ width: 60, height: 60 });
      const split = 45 * logo.width * 4;
      logo.data.fill(Buffer.from([0xe1, 0x1d, 0x48, 0xff]), 0, split);
      logo.data.fill(Buffer.from([0xfa, 0xcc, 0x15, 0xff]), split);
      // The picker arrives when the editor mounts and the upload element upgrades.
      await page.locator('#gen-settings pm-file-upload input[type=file]').setInputFiles({
        name: 'logo.png', mimeType: 'image/png', buffer: PNG.sync.write(logo),
      });
      await eventually(async () => expect((await seedField(page).inputValue()).toLowerCase()).toBe('#e11d48'));
      // A notification should load the toast helper without registering the rest of the catalog.
      await page.locator('.pm-toast').filter({ hasText: 'Extracted' }).first().waitFor({ state: 'attached' });
      expect(await page.evaluate(() => !!customElements.get('pm-qr-code'))).toBe(false);

      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
      await page.selectOption('#pin-role', 'neutral');
      await page.selectOption('#pin-step', '12');
      await page.locator('.cf', { hasText: 'Colour' }).last().locator('input.pm-input').fill('#bbbbbb');
      await page.getByRole('button', { name: /^Pin neutral-12/ }).click();
      await eventually(async () => expect(await page.locator('.report .pm-badge').first().textContent()).toContain('failing'));
      await page.getByRole('button', { name: 'Auto-fix' }).click();
      await eventually(async () => expect(await page.locator('.report .pm-badge').first().textContent()).toContain('pass'));
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});

describe('load', () => {
  test('a phone loads no script for what it does not show: the menu of versions, which a wide screen loads when someone points at it', async () => {
    for (const phone of [true, false]) {
      const asked: string[] = [];
      const { page, errors, close } = await open('/docs', { phone, before: async (p) => { p.on('request', (r) => { if (/\/VersionMenu-[^/]*\.js$/.test(r.url())) asked.push(r.url()); }); } });
      try {
        await page.waitForLoadState('networkidle');
        expect(asked, phone ? 'phone' : 'wide').toEqual([]);
        expect(await page.locator('.version-btn').isVisible()).toBe(!phone);
        if (!phone) {
          await page.locator('.version-btn').hover();
          await eventually(async () => expect(asked).toHaveLength(1));
          // The first press opens it, whether its script is there yet or not.
          await page.locator('.version-btn').click();
          await page.locator('#site-versions:popover-open').waitFor();
        }
        expect(errors).toEqual([]);
      } finally { await close(); }
    }
  });

  // The server cannot know the width or what the scripts will define, so the page it sends must already have the
  // layout the started page will have: nothing may move when the scripts run (the "flicker" after load). Layout shift
  // is measured by Chromium only; elsewhere this test has nothing to read and passes.
  test('nothing moves when the scripts start: layout shift on load, wide and phone', async () => {
    const PAGES = ['/', '/docs', '/docs/color', '/components', '/components/button', '/templates', '/examples', '/generator'];
    const shifts: string[] = [];
    for (const profile of ['wide', 'phone', 'phone with late fonts']) {
      const phone = profile !== 'wide';
      const late = profile === 'phone with late fonts';
      if (late && BROWSER !== 'chromium') continue;
      const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 860 }, serviceWorkers: 'block' });
      await ctx.addInitScript(() => {
        const w = window as unknown as { __cls: number; __moved: string[] };
        w.__cls = 0; w.__moved = [];
        if (!PerformanceObserver.supportedEntryTypes.includes('layout-shift')) return;
        type Shift = PerformanceEntry & { value: number; hadRecentInput: boolean; sources: { node: Node | null }[] };
        new PerformanceObserver((list) => {
          for (const s of list.getEntries() as Shift[]) {
            if (s.hadRecentInput) continue;
            w.__cls += s.value;
            w.__moved.push(...s.sources.map((x) => (x.node as Element | null)?.className?.toString().split(' ')[0] || (x.node as Element | null)?.localName || '?'));
          }
        }).observe({ type: 'layout-shift', buffered: true });
      });
      const page = await ctx.newPage();
      for (const path of late ? ['/docs', '/examples', '/generator'] : PAGES) {
        if (late) {
          // Reproduce a cold visit even when the test server can deliver a font before first paint.
          const gate = Promise.withResolvers<void>();
          await page.route('**/*.woff2', async (route) => { await gate.promise; await route.continue(); });
          try {
            await page.goto(base + path, { waitUntil: 'domcontentloaded' });
            await page.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length > 0);
          } finally {
            gate.resolve();
          }
          await page.unrouteAll({ behavior: 'wait' });
          await page.evaluate(() => document.fonts.ready);
        } else await page.goto(base + path);
        // A page with no islands (the template gallery) has nothing to start.
        if (await page.locator('fyrqo-island').count()) await hydrated(page);
        // A fixed wait, on purpose: this shows that nothing moves after the start, and a late shift needs time to come.
        await page.waitForTimeout(500);
        const { cls, moved } = await page.evaluate(() => { const w = window as unknown as { __cls: number; __moved: string[] }; return { cls: w.__cls, moved: w.__moved }; });
        // "Good" is under 0.1; a page here stays well under it (a component's live demo may settle inside its stage).
        if (cls > 0.05) shifts.push(`${path} (${profile}): ${cls.toFixed(3)}, moved ${[...new Set(moved)].join(', ')}`);
      }
      await ctx.close();
    }
    expect(shifts).toEqual([]);
  });

  // The header is laid out by the width, by what a visitor saved (the mode, a theme, the phone layout, the reading
  // direction) and by the keyboard. The server knows none of it: CSS decides, from the width and from attributes
  // the inline script in <head> puts on <html> before the first paint. So the header that is served is the final one.
  const SCREENS = [['wide', 1440, 900], ['tablet', 820, 1100], ['phone', 390, 844]] as const;
  const SAVED: { name: string; theme?: Record<string, string | null>; rtl?: boolean; apple?: boolean }[] = [
    { name: 'nothing saved' },
    { name: 'dark mode and a theme', theme: { mode: 'dark', theme: 'ocean' } },
    { name: 'the native phone layout', theme: { mode: 'system', theme: null, mobile: 'native' } },
    { name: 'light mode, glass and the native phone layout', theme: { mode: 'light', theme: null, surface: 'glass', mobile: 'native' } },
    { name: 'right to left', rtl: true },
    { name: 'an Apple keyboard', apple: true },
  ];
  /** A visitor's saved choices and keyboard, in place before the page's first script (the one in <head>) reads them. */
  const visitor = (saved: (typeof SAVED)[number]) => ({ theme: saved.theme ? JSON.stringify(saved.theme) : '', rtl: !!saved.rtl, apple: !!saved.apple });
  const arrive = (v: ReturnType<typeof visitor>) => {
    if (v.theme) localStorage.setItem('pm-theme', v.theme);
    if (v.rtl) localStorage.setItem('pm-site-dir', 'rtl');
    if (v.apple) Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'MacIntel' });
  };

  test('the header is drawn once: nothing in it changes when the scripts start, on any screen and whatever is saved', async () => {
    const changes: string[] = [];
    for (const [screen, width, height] of SCREENS) for (const saved of SAVED) {
      const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block' });
      await ctx.addInitScript(arrive, visitor(saved));
      // Every change to the document and to each shadow root is kept from the start; `__headerChanges()` then says
      // which of them touched the header after the served page had been read.
      await ctx.addInitScript(() => {
        // What an element writes on itself, or a group on its own options, the moment it is defined: its role and
        // state for assistive technology, and the popover it is. Written once and not changed after; nothing of it
        // is drawn differently (the test below compares the pictures).
        const WHEN_DEFINED: Record<string, string[]> = {
          'pm-menu': ['class', 'role', 'popover'],
          'pm-segmented': ['value'],
          'pm-segment': ['role', 'tabindex', 'aria-checked', 'value'],
        };
        // The search button names its shortcut for assistive technology: Meta+K on an Apple keyboard, which only
        // the started page can say (the key shown is CSS's, from `data-apple`, and does not change).
        const KEYBOARD = (el: Element, attribute: string) => el.matches('button.search-btn') && attribute === 'aria-keyshortcuts';
        type Seen = { record: MutationRecord; host?: Element; draw: number };
        const seen: Seen[] = [];
        const all = { subtree: true, childList: true, attributes: true, characterData: true, attributeOldValue: true, characterDataOldValue: true };
        let served = false;
        const page = new MutationObserver((records) => { if (served) for (const record of records) seen.push({ record, draw: 0 }); });
        page.observe(document, all);
        // The parser's own additions end here, before any deferred script runs (every script of the page is a module).
        document.addEventListener('readystatechange', () => { if (document.readyState === 'interactive') { page.takeRecords(); served = true; } });
        const attach = Element.prototype.attachShadow;
        Element.prototype.attachShadow = function (init) {
          const root = attach.call(this, init);
          // An element draws its shadow root in one go: the first batch of changes is that drawing, a later one is a redraw.
          let draw = 0;
          new MutationObserver((records) => { for (const record of records) seen.push({ record, host: this, draw }); draw++; }).observe(root, all);
          return root;
        };
        const name = (node: Node | null): string => node instanceof Element ? `${node.localName}${node.id ? `#${node.id}` : ''}${typeof node.className === 'string' && node.className ? `.${node.className.split(' ')[0]}` : ''}` : node?.nodeType === Node.TEXT_NODE ? `"${node.nodeValue}"` : (node?.nodeName ?? '?');
        /** The element of the header's own markup a node belongs to (from inside a shadow root: its outermost host). */
        const inHeader = (node: Node): Element | undefined => {
          let el = node instanceof Element ? node : node.parentElement;
          for (let root = el?.getRootNode(); el && root instanceof ShadowRoot; root = el.getRootNode()) el = root.host;
          return el?.closest('header[data-site-chrome]') ? el : undefined;
        };
        window.__headerChanges = () => {
          const changed: string[] = [];
          let whenDefined = 0;
          for (const { record, host, draw } of seen) {
            const el = inHeader(host ?? record.target);
            if (!el) continue;
            const { target, type, attributeName } = record;
            const what = type === 'attributes' && target instanceof Element && attributeName ? `${attributeName}: ${JSON.stringify(record.oldValue)} → ${JSON.stringify(target.getAttribute(attributeName))}`
              : type === 'characterData' ? `text: ${JSON.stringify(record.oldValue)} → ${JSON.stringify(target.nodeValue)}`
              : `added [${[...record.addedNodes].map(name).join(', ')}], removed [${[...record.removedNodes].map(name).join(', ')}]`;
            // The moving indicator of a segmented control or tabs is placed once the row is laid out (its box in
            // --_ind-*, and data-indicator): the same picture (the test below compares them), drawn by the indicator.
            const indicator = type === 'attributes' && target instanceof Element && (attributeName === 'data-indicator' || (attributeName === 'style' && /^(--_ind-[xywh]: [\d.-]+px; ?)*$/.test(target.getAttribute('style') ?? '')));
            if (host) { if (draw > 0 && !indicator) changed.push(`${name(host)} drew again: ${name(target)} ${what}`); continue; }
            if (type === 'attributes' && target instanceof Element && attributeName) {
              // Written once: from nothing, or the value it has again. A second value is a change. An element's own
              // class is added to the page's (`class="s-version-menu"` becomes `class="s-version-menu pm-menu"`).
              const now = target.getAttribute(attributeName);
              const once = record.oldValue === null || record.oldValue === now || (attributeName === 'class' && now === `${record.oldValue} ${target.localName}`);
              if (once && WHEN_DEFINED[target.localName]?.includes(attributeName)) { whenDefined++; continue; }
              if (KEYBOARD(target, attributeName)) continue;
            }
            changed.push(`${name(el)}${el === target ? '' : ` › ${name(target)}`} ${what}`);
          }
          return { changed, whenDefined };
        };
      });
      const page = await ctx.newPage();
      for (const path of ['/', '/docs/theming']) {
        await page.goto(base + path);
        await hydrated(page);
        // Started, with the saved theme handed over and the fonts in: anything later would be a late change too.
        // A fixed wait, on purpose: this shows that the header does NOT change, and a late change needs time to come.
        await page.waitForTimeout(300);
        const { changed, whenDefined } = await page.evaluate(() => window.__headerChanges?.() ?? { changed: ['the page was not watched'], whenDefined: 0 });
        // The observers were in place when the elements started: their own attributes were seen.
        expect(whenDefined, `${path}, ${screen}, ${saved.name}: the elements of the header were defined while watched`).toBeGreaterThan(0);
        changes.push(...[...new Set(changed)].map((line) => `${path} (${screen}, ${saved.name}): ${line}`));
      }
      await ctx.close();
    }
    expect(changes).toEqual([]);
  }, 600_000);

  test('the bar has room for all it shows, at every width', async () => {
    const page = await browser.newPage({ reducedMotion: 'reduce', serviceWorkers: 'block' });
    await page.goto(base + '/docs');
    await hydrated(page);
    const tight: string[] = [];
    for (let width = 320; width <= 1440; width += 16) {
      await page.setViewportSize({ width, height: 700 });
      await rendering(page, 2);
      tight.push(...await page.evaluate((width) => {
        const parts = [...document.querySelectorAll<HTMLElement>('.site-bar > *, .site-nav .pm-nav-link, .site-controls > *')].filter((el) => el.getClientRects().length && getComputedStyle(el.closest('.site-nav') ?? el).position !== 'fixed');
        const name = (el: Element) => el.textContent?.trim().slice(0, 20) || el.className;
        const cut = parts.filter((el) => el.matches('.pm-nav-link') && el.scrollWidth > el.clientWidth + 1).map((el) => `${width}: ${name(el)} is cut`);
        const beside = parts.flatMap((el, i) => parts.slice(i + 1).filter((next) => next.parentElement === el.parentElement || (el.matches('.pm-nav-link') && next.matches('.pm-nav-link, .site-controls')))
          .filter((next) => next.getBoundingClientRect().left < el.getBoundingClientRect().right - 1).map((next) => `${width}: ${name(next)} over ${name(el)}`));
        const out = parts.filter((el) => el.getBoundingClientRect().right > innerWidth + 1).map((el) => `${width}: ${name(el)} leaves the window`);
        return [...cut, ...beside, ...out];
      }, width));
    }
    expect(tight).toEqual([]);
    await page.close();
  }, 120_000);

  test('the install command, saved choice and controls are in place before registration', async () => {
    for (const [width, choice] of [[1320, 'npm'], [390, 'pnpm']] as const) {
      const page = await browser.newPage({ viewport: { width, height: 960 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      try {
        await page.addInitScript((name) => {
          localStorage.setItem('pm-site-field', 'still');
          if (name !== 'npm') localStorage.setItem('pm-site-pm', name);
        }, choice);
        // Finish both navigations. Firefox keeps document.fonts.ready pending while modules are in flight.
        // The first visit runs the inline preference scripts in the head but leaves the modules inert.
        await page.route(base + '/', async (route) => {
          const response = await route.fetch();
          const body = (await response.text()).replaceAll('<script type="module"', '<script type="text/plain"');
          await route.fulfill({ response, body });
        }, { times: 1 });
        await page.goto(base + '/');
        const block = page.locator('.install pm-code-block');
        expect(await block.evaluate((el) => el.matches(':defined'))).toBe(false);
        await page.evaluate(() => document.fonts.ready);
        const command = block.locator('pre:visible');
        expect(await command.allTextContents()).toEqual([choice === 'npm' ? 'npx @prismora/cli init' : 'pnpm dlx @prismora/cli init']);
        const picture = async () => {
          const clip = await block.boundingBox();
          if (!clip) throw new Error('The install command is missing');
          return PNG.sync.read(await page.screenshot({ clip, animations: 'disabled' }));
        };
        const before = await picture();
        await page.reload();
        await hydrated(page);
        await page.evaluate(() => document.fonts.ready);
        await block.locator('button[aria-pressed="true"]').waitFor();
        const after = await picture();
        expect([after.width, after.height]).toEqual([before.width, before.height]);
        expect(pixelmatch(before.data, after.data, undefined, after.width, after.height)).toBe(0);
        await block.getByRole('button', { name: 'bun', exact: true }).click();
        await block.locator('pre[data-variant="bun"]').waitFor();
        expect(await command.allTextContents()).toEqual(['bunx @prismora/cli init']);
      } finally { await page.close(); }
    }
  }, 90_000);

  test('the header looks the same before any script has run and once the page has started', async () => {
    // What the test above cannot see: an element that draws in a shadow root shows nothing of it until it is defined
    // (the colour mode switch was an empty box, the phone layout switch had no checked choice), and a page a few
    // pixels too wide until then moves what is fixed to the screen (the tab bar). Two pictures of each header: the
    // served page with its scripts blocked, and the started page. They are the same picture.
    const different: string[] = [];
    for (const [screen, width, height] of SCREENS) for (const saved of SAVED) {
      const pictures: PNG[] = [];
      const boxes: Record<string, string>[] = [];
      const drawings: string[][] = [];
      const keys: string[][] = [];
      for (const started of [false, true]) {
        // A phone as the other phone tests have it: there Chrome lays the page out as wide as its content, so a
        // page that is too wide moves what is fixed to the screen.
        const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, serviceWorkers: 'block', ...(screen === 'phone' ? { isMobile: true, hasTouch: true } : {}) });
        await ctx.addInitScript(arrive, visitor(saved));
        const page = await ctx.newPage();
        if (!started) await page.route('**/*.js', (r) => r.abort());
        await page.goto(base + '/');
        // Started, with the saved theme handed over and the fonts in. Not `settle()`: the home page's backdrop never rests.
        // A fixed wait, on purpose: this shows that the header does NOT move once the page has started, and a late
        // move needs time to come.
        if (started) { await hydrated(page); await page.waitForTimeout(300); }
        await page.evaluate(() => document.fonts.ready);
        // Where each part of the header is, with the page's own content in place (it is what can widen the page).
        boxes.push(await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('header[data-site-chrome], header[data-site-chrome] :is(a, button, nav, kbd, pm-theme-switch, pm-segmented, pm-segment, .pm-indicator-badge)')]
          .map((el, i) => { const r = el.getBoundingClientRect(); return [`${i} ${el.localName}.${String(el.className).split(' ')[0]}`, [r.x, r.y, r.width, r.height].map((n) => n.toFixed(2)).join(' ')]; }))));
        // The three drawings of the colour mode switch: the stand-in's are the element's own.
        // The desktop switch stays a stand-in on narrower screens.
        drawings.push(await page.evaluate((upgraded) => {
          const control = document.querySelector('header pm-theme-switch')!;
          return [...(upgraded ? control.shadowRoot! : control).querySelectorAll('path')].map((p) => p.getAttribute('d') ?? '');
        }, started && screen === 'wide'));
        // The first key of the search shortcut: both are in the page, and one is shown.
        keys.push(await page.evaluate(() => [...document.querySelectorAll('header .search-btn kbd span')].filter((key) => getComputedStyle(key).display !== 'none').map((key) => key.textContent ?? '')));
        // The picture is of the chrome alone: the page's content starts on its own (a hero, a backdrop that moves).
        await page.addStyleTag({ content: '#main, .site-footer { display: none !important; }' });
        pictures.push(PNG.sync.read(await page.screenshot({ animations: 'disabled', caret: 'hide' })));
        await ctx.close();
      }
      const [served, final] = pictures;
      const at = `${screen}, ${saved.name}`;
      expect(drawings[0], `${at}: the stand-in of the colour mode switch has its three drawings`).toHaveLength(3);
      expect(drawings[0], `${at}: the stand-in of the colour mode switch draws what the element draws`).toEqual(drawings[1]!);
      expect(keys, `${at}: the search shortcut names one key, the keyboard's, before and after`).toEqual(saved.apple ? [['⌘'], ['⌘']] : [['Ctrl+'], ['Ctrl+']]);
      const moved = Object.keys(boxes[1]!).filter((part) => boxes[0]![part] !== boxes[1]![part]).map((part) => `${part}: ${boxes[0]![part]} → ${boxes[1]![part]}`);
      if (moved.length) different.push(`${at}: moved or resized: ${moved.join('; ')}`);
      expect({ width: served!.width, height: served!.height }, at).toEqual({ width: final!.width, height: final!.height });
      // Pixels that differ to the eye (pixelmatch's default threshold lets the rounding of an edge through).
      const pixels = pixelmatch(served!.data, final!.data, undefined, final!.width, final!.height, { threshold: 0.1 });
      if (pixels) different.push(`${at}: ${pixels} pixels of the header are drawn differently once the page has started`);
    }
    expect(different).toEqual([]);
  }, 600_000);

  test('phone: a page is no wider than the screen before its scripts run', async () => {
    // An element that is not defined yet lays out its children itself: a row of options wider than a phone (the
    // frameworks of the install box, a preview's devices) made the page a few pixels wider until it started, and the
    // tab bar of the native phone layout, fixed to the screen, jumped into place when it did.
    const wide: string[] = [];
    for (const mobile of ['web', 'native']) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
      await ctx.addInitScript((m) => localStorage.setItem('pm-theme', JSON.stringify({ mode: 'system', theme: null, mobile: m })), mobile);
      const page = await ctx.newPage();
      await page.route('**/*.js', (r) => r.abort());
      for (const path of ['/', '/docs', '/docs/color', '/components', '/components/button', '/examples', '/generator']) {
        await page.goto(base + path);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (over > 0) wide.push(`${path} (${mobile}): ${over}px wider than the screen`);
      }
      await ctx.close();
    }
    expect(wide).toEqual([]);
  });
});

/** What the docs navigation tests count on a page, kept on `window` from before its first script. */
interface DocsWatch { starts: number; ends: number; mismatches: string[]; scrolls: number[] }
const watchDocs = () => {
  const seen: DocsWatch = { starts: 0, ends: 0, mismatches: [], scrolls: [] };
  Reflect.set(window, '__docs', seen);
  document.addEventListener('fyrqo:navigate-start', () => { seen.starts++; });
  document.addEventListener('fyrqo:navigate-end', () => { seen.ends++; });
  // An island whose first render in the browser is not what the server sent is thrown away and drawn again.
  document.addEventListener('fyrqo:mismatch', (e) => { seen.mismatches.push((e.target as HTMLElement).dataset.e ?? '?'); });
  // Every place the document was scrolled to (one entry per place, not per event).
  addEventListener('scroll', () => { const y = Math.round(scrollY); if (seen.scrolls.at(-1) !== y) seen.scrolls.push(y); }, { passive: true });
};
const seenOn = (page: Page) => page.evaluate(() => Reflect.get(window, '__docs') as DocsWatch);
/** The releases of the built changelog, newest first, each with the ids of its areas. */
const RELEASES = existsSync(join(SITE_BUILD, 'docs/changelog.html'))
  ? readFileSync(join(SITE_BUILD, 'docs/changelog.html'), 'utf8').split('<section class="release').slice(1).map((part) => ({
    id: /aria-labelledby="([^"]+)"/.exec(part)?.[1] ?? '',
    areas: [...(part.split('</section>')[0] ?? '').matchAll(/<h3 id="([^"]+)"/g)].map((m) => m[1] ?? ''),
  }))
  : [];
describe('docs navigation', () => {
  // Match the inline module separately from the router, independent of async, nonces and attribute order.
  function rewriteLoader(html: string, mode: 'hold' | 'insert') {
    let source = '', count = 0;
    const body = new HTMLRewriter().on('script[type="module"]:not([src])', {
      element(script) {
        count++;
        if (mode === 'hold') script.remove();
        else script.before('<script data-cfasync="false" src="/cdn-cgi/scripts/5c5dd728/cloudflare-static/email-decode.min.js"></script>', { html: true });
      },
      text(chunk) { source += chunk.text; },
    }).transform(html);
    if (count !== 1 || !source) throw new Error(`expected one inline island loader, found ${count}`);
    return { body, source };
  }

  /** A docs page in a window of a given size, with `watchDocs` running in it. */
  const docs = (path: string, how: OpenOptions = {}) => open(path, { ...how, before: async (page) => { await page.addInitScript(watchDocs); await how.before?.(page); } });
  /** The next two frames have been drawn: what a script put off to the next frame has run. */
  const frames = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  /**
   * The client navigation number `n` of this page has ended, and so has its cross-fade. While a view transition runs
   * its picture of the page lies over the page: a click then finds its link covered, and Playwright scrolls the link
   * (here, the docs menu) to try again from another place, which is not the site moving its menu.
   */
  const navigated = async (page: Page, n: number) => {
    await page.waitForFunction((count) => (Reflect.get(window, '__docs') as DocsWatch).ends >= count, n);
    // The cross-fade starts with the frame after the navigation has ended.
    await frames(page);
    await page.waitForFunction(() => !document.getAnimations().some((a) => a.effect instanceof KeyframeEffect && a.effect.pseudoElement?.startsWith('::view-transition')));
  };
  /** The open version menu has its history entry (Fyrqo gives it one when the browser tells of the opening, a moment after it). */
  const versionsOpen = async (page: Page) => {
    await page.locator('.site-header .version-btn').click();
    await page.waitForFunction(() => document.getElementById('site-versions')?.matches(':popover-open') && !!(history.state as { fyrqoLayer?: number } | null)?.fyrqoLayer);
  };
  /** The docs menu as a reader meets it: the rows of each group that show, the page it marks, and how far it is scrolled. */
  const menu = (page: Page) => page.evaluate(() => {
    const nav = document.getElementById('doc-menu')!;
    return {
      groups: [...nav.querySelectorAll(':scope > .pm-nav-group')].map((g) => [...g.querySelectorAll<HTMLElement>(':scope > [role="list"] > .pm-nav-item > a')].filter((a) => a.checkVisibility()).map((a) => a.getAttribute('href') ?? '')),
      current: [...nav.querySelectorAll('[aria-current="page"]')].map((a) => a.getAttribute('href')),
      scrollTop: Math.round(nav.scrollTop),
      scrolls: nav.scrollHeight > nav.clientHeight + 1,
    };
  });
  /** Whether a row of the docs menu is whole inside the menu's own window. */
  const rowInView = (page: Page, selector: string) => page.evaluate((sel) => {
    const nav = document.getElementById('doc-menu')!;
    const row = nav.querySelector(sel);
    if (!row) return null;
    const box = nav.getBoundingClientRect(), r = row.getBoundingClientRect();
    return r.top >= box.top - 0.5 && r.bottom <= box.bottom + 0.5;
  }, selector);
  /** The changelog as a reader meets it. */
  const reading = (page: Page) => page.evaluate(() => {
    const top = (id: string) => { const el = id ? document.getElementById(id) : null; return el ? Math.round(el.getBoundingClientRect().top) : null; };
    const hash = decodeURIComponent(location.hash.slice(1));
    // A release that is put away is `hidden="until-found"`: in the page for find-in-page, and not drawn.
    const shown = [...document.querySelectorAll('section.release')].filter((s) => s.querySelector('h2')?.checkVisibility()).map((s) => s.getAttribute('aria-labelledby') ?? '');
    return {
      hash, shown,
      header: Math.round(document.querySelector('.site-header')!.getBoundingClientRect().bottom),
      y: Math.round(scrollY),
      h1: Math.round(document.querySelector('main h1')!.getBoundingClientRect().top),
      heading: top(shown[0] ?? ''),
      target: top(hash),
      marked: [...document.querySelectorAll('#doc-menu a[aria-current="true"]')].map((a) => (a.getAttribute('href') ?? '').slice(1)),
      picked: (document.getElementById('release-pick') as HTMLSelectElement | null)?.value,
    };
  });
  /** One release shows, the one asked for, and the sidebar and the picker name it. */
  const shows = (page: Page, id: string) => page.waitForFunction((want) => {
    const shown = [...document.querySelectorAll('section.release')].filter((s) => s.querySelector('h2')?.checkVisibility()).map((s) => s.getAttribute('aria-labelledby'));
    const marked = [...document.querySelectorAll('#doc-menu a[aria-current="true"]')].map((a) => a.getAttribute('href'));
    return shown.length === 1 && shown[0] === want && marked.length === 1 && marked[0] === `#${want}`;
  }, id).catch(async (e: unknown) => { throw new Error(`the changelog never showed ${id} alone: ${JSON.stringify(await reading(page))}`, { cause: e }); });
  /** A heading the reader was sent to is under the header's bottom edge, near the top of the window. */
  const belowHeader = (at: { header: number; target: number | null }, what: string) => {
    expect(at.target, what).not.toBeNull();
    expect(at.target!, `${what}: below the header`).toBeGreaterThanOrEqual(at.header);
    expect(at.target!, `${what}: near the top of the window`).toBeLessThanOrEqual(at.header + 64);
  };
  const forgetScrolls = (page: Page) => page.evaluate(() => { (Reflect.get(window, '__docs') as DocsWatch).scrolls.length = 0; });
  const groupSizes = DOC_NAV.map((group) => group.items.length);
  const [newest] = RELEASES;
  // A patch release can have only one area, which has no table of contents.
  const pair = RELEASES.findIndex((release, i) => release.areas.length >= 3 && (RELEASES[i + 1]?.areas.length ?? 0) >= 2);
  const [pager, second] = RELEASES.slice(pair, pair + 2);
  const oldest = RELEASES.at(-1);
  /** A release in the middle with several areas, and the oldest that has areas. */
  const middle = RELEASES.slice(2, -1).find((r) => r.areas.length >= 3);
  const early = RELEASES.findLast((r) => r.areas.length >= 2 && r !== middle);

  test('the built changelog lists its releases', () => {
    expect(RELEASES.length).toBeGreaterThan(5);
    expect(newest?.id && second?.id && oldest?.id && middle?.id && early?.id).toBeTruthy();
    expect(pair).toBeGreaterThanOrEqual(0);
  });

  test('docs menu: its rows are built once; a navigation changes what they are marked with, not the rows', async () => {
    // A window short enough for the menu to scroll.
    const { page, errors, close } = await docs('/docs', { viewport: { width: 1440, height: 640 } });
    try {
      expect((await menu(page)).groups.map((g) => g.length)).toEqual(groupSizes);
      await page.evaluate(() => {
        const nav = document.getElementById('doc-menu')!;
        const count = { added: 0, removed: 0 };
        Reflect.set(window, '__rows', count);
        Reflect.set(window, '__firstRows', [...nav.querySelectorAll('.pm-nav-item')]);
        const rows = (n: Node) => n instanceof Element ? (n.matches('.pm-nav-item') ? 1 : 0) + n.querySelectorAll('.pm-nav-item').length : 0;
        new MutationObserver((list) => { for (const m of list) { for (const n of m.addedNodes) count.added += rows(n); for (const n of m.removedNodes) count.removed += rows(n); } }).observe(nav, { childList: true, subtree: true });
        // The rows of "Foundations" at the top of the menu's window: each of them shows before it is chosen.
        nav.scrollTop = 96;
      });
      const start = await menu(page);
      expect(start.scrolls, 'the menu scrolls in this window').toBe(true);
      expect(start.scrollTop).toBe(96);
      let n = 0;
      for (const to of ['/docs/color', '/docs/typography', '/docs/surfaces', '/docs/motion', '/docs/tokens']) {
        expect(await rowInView(page, `a[href="${to}"]`), `${to} shows before it is chosen`).toBe(true);
        await page.locator(`#doc-menu a[href="${to}"]`).click();
        await navigated(page, ++n);
        const now = await menu(page);
        expect(new URL(page.url()).pathname).toBe(to);
        expect(now.current, `after ${to}: one current page`).toEqual([to]);
        expect(now.groups.map((g) => g.length), `after ${to}`).toEqual(groupSizes);
        expect(now.scrollTop, `after ${to}: the menu stays where it was`).toBe(96);
      }
      const rows = await page.evaluate(() => {
        const first = Reflect.get(window, '__firstRows') as Element[];
        const now = [...document.querySelectorAll('#doc-menu .pm-nav-item')];
        return { ...(Reflect.get(window, '__rows') as { added: number; removed: number }), same: now.length === first.length && now.every((row, i) => row === first[i]), count: now.length };
      });
      expect(rows, 'five navigations between docs pages').toEqual({ added: 0, removed: 0, same: true, count: groupSizes.reduce((sum, count) => sum + count, 0) });
      const seen = await seenOn(page);
      expect(seen.starts, 'one navigation per click').toBe(5);
      expect(seen.mismatches).toEqual([]);

      // While the next page loads, the link that was followed is still the link in the page, with the focus on it.
      await page.route('**/docs/icons', async (route) => { await new Promise((done) => setTimeout(done, 400)); await route.continue(); });
      const link = page.locator('#doc-menu a[href="/docs/icons"]');
      await link.evaluate((a) => Reflect.set(window, '__followed', a));
      await link.click();
      await page.waitForFunction(() => document.querySelector('#doc-menu [aria-current="page"]')?.getAttribute('href') === '/docs/icons');
      expect(await page.evaluate(() => { const a = Reflect.get(window, '__followed') as Element; return a.isConnected && document.activeElement === a; }), 'the followed link keeps the focus while its page loads').toBe(true);
      await navigated(page, ++n);

      // Opening the changelog adds its releases under its row, and leaving takes them away: the rows of the pages stay.
      await page.locator('#doc-menu a[href="/docs/changelog"]').click();
      await navigated(page, ++n);
      await page.waitForFunction((count) => document.querySelectorAll('#doc-menu [aria-label="Releases"] > .pm-nav-item').length === count, RELEASES.length);
      expect((await menu(page)).current).toEqual(['/docs/changelog']);
      const releaseRows = await page.evaluate(() => {
        const first = Reflect.get(window, '__firstRows') as Element[];
        Reflect.set(window, '__releaseRows', [...document.querySelectorAll('#doc-menu [aria-label="Releases"] > .pm-nav-item')]);
        return first.every((row) => row.isConnected);
      });
      expect(releaseRows, 'the rows of the pages are the ones the menu started with').toBe(true);
      // A release chosen in the menu: every row is the row it was.
      await page.locator(`#doc-menu a[href="#${middle!.id}"]`).click();
      await shows(page, middle!.id);
      expect(await page.evaluate(() => {
        const first = Reflect.get(window, '__firstRows') as Element[];
        const releases = Reflect.get(window, '__releaseRows') as Element[];
        const now = [...document.querySelectorAll('#doc-menu [aria-label="Releases"] > .pm-nav-item')];
        return first.every((row) => row.isConnected) && now.length === releases.length && now.every((row, i) => row === releases[i]);
      }), 'choosing a release keeps every row').toBe(true);
      await page.locator('#doc-menu a[href="/docs/upgrading"]').click();
      await navigated(page, ++n);
      expect(await page.evaluate(() => (Reflect.get(window, '__firstRows') as Element[]).every((row) => row.isConnected) && !document.querySelector('#doc-menu [aria-label="Releases"]'))).toBe(true);
      expect((await seenOn(page)).mismatches).toEqual([]);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('docs and component menus, On this page: the first render in the browser is the server\'s at every width, whenever their code arrives', async () => {
    const paths = ['/docs', '/docs/changelog', `/docs/changelog#${middle!.id}`, `/docs/changelog#${middle!.areas[1]}`, '/components/button', '/examples/dashboard'];
    const failed: string[] = [];
    const MENUS = /\/(DocsMenu|DocsToc|PageToc|ComponentNav|SideMenu)-[a-z0-9]+\.js$/;
    for (const width of [1500, 1100, 390]) for (const late of [false, true]) for (const path of paths) {
      let held = 0, landed = 0;
      const { page, errors, close } = await docs(path, {
        viewport: { width, height: 900 },
        // On a real network the menus' code can arrive after the header has measured the window.
        before: async (p) => {
          if (!late) return;
          p.on('requestfinished', (request) => { if (MENUS.test(request.url())) landed++; });
          await p.route(MENUS, async (route) => { held++; await new Promise((done) => setTimeout(done, 300)); await route.continue(); });
        },
      });
      try {
        // The code that was held back is here.
        await until(async () => landed, (n) => n >= held);
        // Fixed wait, on purpose: a menu drawn again is reported when its code has run, and nothing on the page says
        // that it has. Time has to pass for "none was drawn again" to mean it (the page's start-up waited this long
        // before every test until 2026-12-12).
        await page.waitForTimeout(700);
        const seen = await seenOn(page);
        if (seen.mismatches.length) failed.push(`${width}px ${path}${late ? ' (menus last)' : ''}: ${seen.mismatches.join(', ')} drawn again`);
        if (errors.length) failed.push(`${width}px ${path}: ${errors.join('; ')}`);
        if (path === '/docs/changelog') {
          // The width is applied once the menu has started: under 80rem the areas of the release shown are in the menu.
          const areas = await page.evaluate(() => [...document.querySelectorAll('#doc-menu [aria-label="On this page"] a')].map((a) => (a.getAttribute('href') ?? '').slice(1)));
          expect(areas, `${width}px: the areas of the newest release in the menu`).toEqual(width < 1280 ? newest!.areas : []);
        }
      } finally { await close(); }
    }
    expect(failed).toEqual([]);
  }, 600_000);

  test('every page keeps a host from rewriting text shaped like an address: its body is between <!--email_off--> and <!--/email_off-->', async () => {
    // Cloudflare's email obfuscation replaces what looks like an address ("@prismora/elements@0.8.0", "ada@example.com")
    // with a link a script decodes, and puts that script before Fyrqo's. It leaves alone what is between the two comments.
    const shaped = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
    const pages = [...sitePages(), '/404'];
    const outside: string[] = [];
    let withAddress = 0;
    for (const route of pages) {
      const file = [join(SITE_BUILD, `${route === '/' ? 'index' : route.slice(1)}.html`), join(SITE_BUILD, route.slice(1), 'index.html')].find((f) => existsSync(f));
      if (!file) throw new Error(`${route}: no file in the build`);
      const html = readFileSync(file, 'utf8');
      const body = html.indexOf('<body');
      const open_ = html.indexOf('<!--email_off-->'), close_ = html.lastIndexOf('<!--/email_off-->');
      if (html.split('<!--email_off-->').length !== 2 || html.split('<!--/email_off-->').length !== 2) { outside.push(`${route}: not one pair of comments`); continue; }
      // The pair holds everything in the body: it opens right after <body> and closes right before </body>.
      if (!/^<body[^>]*><!--email_off-->/.test(html.slice(body)) || !html.endsWith('<!--/email_off--></body></html>')) outside.push(`${route}: the pair is not around the whole body`);
      let any = false;
      for (const m of html.slice(body).matchAll(shaped)) {
        any = true;
        const at = body + m.index;
        if (at < open_ || at > close_) outside.push(`${route}: "${m[0]}" is outside the pair`);
      }
      if (any) withAddress++;
    }
    expect(outside).toEqual([]);
    // The check has something to check: the CDN and versioning pages, the input's demo, the templates' sample people.
    expect(withAddress).toBeGreaterThanOrEqual(19);

    // Client navigation keeps the pair where it is: first and last in the body the server sent.
    const { page, errors, close } = await docs('/docs/versioning');
    try {
      const pair = () => page.evaluate(() => {
        const comments = [...document.body.childNodes].filter((n) => n.nodeType === Node.COMMENT_NODE).map((n) => n.nodeValue);
        const served = [...document.body.childNodes].filter((n) => !(n instanceof Element && n.hasAttribute('data-fyrqo-keep')));
        return { comments, first: document.body.firstChild?.nodeValue, lastServed: served.at(-1)?.nodeValue };
      });
      expect(await pair()).toEqual({ comments: ['email_off', '/email_off'], first: 'email_off', lastServed: '/email_off' });
      let n = 0;
      for (const [selector, to] of [['#doc-menu a[href="/docs/cdn"]', '/docs/cdn'], ['#site-nav [data-top] a[href="/components"]', '/components'], ['.site-foot a[href="/docs/versioning#docs"]', '/docs/versioning'], ['a.brand', '/']] as const) {
        await page.locator(selector).first().click();
        await navigated(page, ++n);
        expect(new URL(page.url()).pathname).toBe(to);
        expect(await pair(), `after ${to}`).toEqual({ comments: ['email_off', '/email_off'], first: 'email_off', lastServed: '/email_off' });
      }
      expect((await seenOn(page)).mismatches).toEqual([]);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  // Fyrqo 0.8.0 ran its island loader again after a page whose host had put a script before it (Cloudflare's email
  // decoder, on the pages with text shaped like an address): every island already on the page then had two owners,
  // and the menu's rows were drawn twice. Fyrqo 0.9.0 runs the loader once (fyrqo/fyrqo#100); the pages are opted
  // out of the rewriting as well (the test above), so no such script is added in the first place.
  test('docs menu: a script the host puts before Fyrqo\'s leaves one menu, one current page and one navigation per click', async () => {
    const { page, errors, close } = await docs('/docs/changelog', {
      viewport: { width: 1480, height: 780 },
      before: async (p) => {
        // The Versioning page as Cloudflare serves it: its decoder script right before the island loader.
        await p.route('**/docs/versioning', async (route) => {
          const response = await route.fetch();
          const { body } = rewriteLoader(await response.text(), 'insert');
          await route.fulfill({ response, body });
        });
        await p.route('**/cdn-cgi/scripts/**', (route) => route.fulfill({ contentType: 'text/javascript', body: '/* email-decode.min.js */' }));
      },
    });
    try {
      // A few releases first, as in the report.
      for (const release of [RELEASES[6]!, RELEASES[3]!, oldest!]) { await page.selectOption('#release-pick', release.id); await shows(page, release.id); }
      let n = 0;
      const follow = async (to: string) => {
        const before = await menu(page);
        const visible = await rowInView(page, `a[href="${to}"]`);
        await page.locator(`#doc-menu a[href="${to}"]`).click();
        await navigated(page, ++n);
        await frames(page);
        const now = await menu(page);
        expect(new URL(page.url()).pathname).toBe(to);
        expect(now.groups.map((g) => g.length), `${to}: rows in each group`).toEqual(groupSizes);
        expect(now.groups.map((g) => new Set(g).size), `${to}: destinations in each group`).toEqual(groupSizes);
        expect(now.current, `${to}: one current page link`).toEqual([to]);
        expect((await seenOn(page)).starts, `${to}: one navigation per click`).toBe(n);
        // The islands that came with the page (the menu stays from page to page) were started once each too.
        const toc = await page.evaluate(() => [...document.querySelectorAll('.site-doc-toc a')].map((a) => a.getAttribute('href')));
        expect(toc.length, `${to}: On this page`).toBeGreaterThan(1);
        expect(new Set(toc).size, `${to}: On this page lists each section once`).toBe(toc.length);
        expect(await page.locator('main article h1').count(), `${to}: one page heading`).toBe(1);
        if (visible) expect(now.scrollTop, `${to}: its row showed, so the menu stays where it was`).toBe(before.scrollTop);
      };
      await follow('/docs/versioning');
      await follow('/docs/accessibility');
      await follow('/docs/mobile');
      // Back to the page with the host's script, and on again: still one of everything.
      await follow('/docs/versioning');
      await follow('/docs/accessibility');
      expect(await page.evaluate(() => document.querySelectorAll('.site-header').length)).toBe(1);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  /**
   * Whether the current page's row of the docs menu is whole inside the box that shows it: the menu beside the page, or
   * the drawer's scrolling body. The box is the nearest ancestor that scrolls (across shadow roots).
   */
  const currentInView = (page: Page) => page.evaluate(() => {
    const row = document.querySelector<HTMLElement>('#doc-menu a[aria-current="page"]');
    if (!row?.checkVisibility()) return false;
    let box: Element | null = row.parentElement;
    const up = (el: Element): Element | null => el.assignedSlot ?? el.parentElement ?? ((el.getRootNode() as ShadowRoot).host ?? null);
    while (box && !(box.scrollHeight > box.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = up(box);
    const view = box ? box.getBoundingClientRect() : { top: 0, bottom: innerHeight };
    const r = row.getBoundingClientRect();
    return r.top >= view.top - 0.5 && r.bottom <= view.bottom + 0.5;
  });
  /**
   * Empty the docs search from the keyboard, as a reader does: select what is typed and delete it. The field is
   * focused without scrolling: Playwright's `selectText()` scrolls it into view first, which in Firefox moves the
   * document under the sticky menu (a reader clicks the field where it shows).
   */
  const clearSearch = async (page: Page) => {
    await page.evaluate(() => { const field = document.getElementById('doc-search'); field?.focus({ preventScroll: true }); if (field instanceof HTMLInputElement) field.select(); });
    await page.keyboard.press('Backspace');
    await frames(page);
  };

  test('docs menu: a search is cleared, and the current page\'s row shows again in the menu; the page and the focus stay (B1)', async () => {
    // A short window: the menu scrolls, and Versioning's row is below its fold.
    const { page, errors, close } = await docs('/docs/accessibility', { viewport: { width: 1480, height: 650 } });
    try {
      await page.locator('#doc-search').fill('Accessibility');
      await page.locator('.site-foot a[href="/docs/versioning#docs"]').first().click();
      await navigated(page, 1);
      expect(new URL(page.url()).pathname).toBe('/docs/versioning');
      // The search hides the page now marked current.
      expect(await currentInView(page)).toBe(false);
      const where = await page.evaluate(() => Math.round(scrollY));
      await clearSearch(page);
      // Before: the row stayed below the menu's fold (y 968 in a menu ending at 633), with the menu at its top.
      await eventually(async () => expect(await currentInView(page), 'the current row once the search is cleared').toBe(true));
      // Firefox's editor scrolls the document after a key deletes the search (144 px here) when the menu grows back,
      // before the menu brings its row in: a field cleared from script does not move it, nor does the row's reveal
      // (it sets the menu's scrollTop only). Chrome and Safari keep the page where it was.
      const kept = BROWSER === 'firefox' ? [expect.any(Number), 'doc-search'] : [where, 'doc-search'];
      expect(await page.evaluate(() => [Math.round(scrollY), document.activeElement?.id])).toEqual(kept);

      // Typing does not move the menu: each keystroke leaves it where the reader scrolled it.
      await page.evaluate(() => { document.getElementById('doc-menu')!.scrollTop = 0; });
      await page.locator('#doc-search').pressSequentially('ver');
      await frames(page);
      expect(await page.evaluate(() => document.getElementById('doc-menu')!.scrollTop)).toBe(0);
      await clearSearch(page);
      expect(await page.evaluate(() => document.getElementById('doc-menu')!.scrollTop), 'the row was not hidden: the menu stays').toBe(0);

      // Back and Forward with a search that hides the page come back to: clearing it shows the row.
      await page.locator('#doc-search').fill('Accessibility');
      await page.goBack();
      await navigated(page, 2);
      expect(new URL(page.url()).pathname).toBe('/docs/accessibility');
      await page.goForward();
      await navigated(page, 3);
      expect(new URL(page.url()).pathname).toBe('/docs/versioning');
      await page.evaluate(() => { document.getElementById('doc-menu')!.scrollTop = 0; });
      await clearSearch(page);
      await eventually(async () => expect(await currentInView(page), 'after Back and Forward').toBe(true));
      expect(await page.evaluate(() => document.activeElement?.id)).toBe('doc-search');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('docs menu in the drawer: a search is cleared, and the current page\'s row shows in the drawer (B1)', async () => {
    const { page, errors, close } = await docs('/docs/versioning', { viewport: { width: 760, height: 560 } });
    try {
      await page.locator('pm-fab.doc-menu-btn').click();
      await page.waitForFunction(() => (document.getElementById('doc-menu-sheet') as HTMLElement & { open?: boolean }).open === true);
      await page.locator('#doc-search').fill('Accessibility');
      expect(await currentInView(page)).toBe(false);
      await clearSearch(page);
      await eventually(async () => expect(await currentInView(page), 'the current row in the drawer').toBe(true));
      expect(await page.evaluate(() => document.activeElement?.id)).toBe('doc-search');
      expect(errors).toEqual([]);
    } finally { await close(); }
  });

  test('changelog: each way of choosing a release sends the reader to one place, under the header; Back and Forward return to where they were', async () => {
    const { page, errors, close } = await docs('/docs/changelog', { viewport: { width: 1440, height: 800 } });
    try {
      // The picker: the reader is at the picker and stays there, with the chosen release under it.
      const start = await reading(page);
      expect(start).toMatchObject({ y: 0, shown: [newest!.id], marked: [newest!.id], picked: newest!.id });
      await forgetScrolls(page);
      await page.selectOption('#release-pick', oldest!.id);
      await shows(page, oldest!.id);
      await frames(page);
      let now = await reading(page);
      expect(now).toMatchObject({ hash: oldest!.id, picked: oldest!.id, y: 0 });
      expect(now.heading, 'hidden releases leave no gaps above the selected release').toBe(start.heading);
      expect(now.h1, 'the picker: the page heading stays out from under the header').toBeGreaterThanOrEqual(now.header);
      expect(now.heading!, 'the picker: the release shows in the window').toBeLessThan(800);
      expect((await seenOn(page)).scrolls, 'the picker: the page is not scrolled').toEqual([]);

      // The pager at the end of a long release: the next release opens at its heading.
      await page.selectOption('#release-pick', pager!.id);
      await shows(page, pager!.id);
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await frames(page);
      const end = (await reading(page)).y;
      expect(end, 'the selected release is longer than the window').toBeGreaterThan(800);
      await forgetScrolls(page);
      await page.locator('main nav[aria-label="Releases"] a[rel="next"]').click();
      await shows(page, second!.id);
      await frames(page);
      now = await reading(page);
      expect(now.hash).toBe(second!.id);
      belowHeader(now, 'the pager: the heading of the older release');
      expect((await seenOn(page)).scrolls, 'the pager: one place').toHaveLength(1);

      // Back near the end of the release that was left: its reading position, not its top.
      await forgetScrolls(page);
      await page.goBack();
      await shows(page, pager!.id);
      await frames(page);
      now = await reading(page);
      expect(now.hash).toBe(pager!.id);
      expect(Math.abs(now.y - end), `Back: the reading position (${end}) of the release that was left, not ${now.y}`).toBeLessThanOrEqual(2);
      expect((await seenOn(page)).scrolls.length, 'Back: one place').toBeLessThanOrEqual(1);
      // Forward: the older release where it was left, at its heading.
      await page.goForward();
      await shows(page, second!.id);
      await frames(page);
      belowHeader(await reading(page), 'Forward: the heading of the older release');

      // A link to an area in On this page: the area, once, under the header.
      await forgetScrolls(page);
      await page.locator(`.site-doc-toc a[href="#${second!.areas.at(-1)}"]`).click();
      await page.waitForFunction((id) => location.hash === `#${id}`, second!.areas.at(-1)!);
      await frames(page);
      now = await reading(page);
      expect(now.shown).toEqual([second!.id]);
      belowHeader(now, 'On this page: the area');
      expect((await seenOn(page)).scrolls.length, 'On this page: one place').toBeLessThanOrEqual(1);

      // Another page and Back: the release and the place the reader left.
      await page.evaluate(() => scrollBy(0, -120));
      await frames(page);
      const left = (await reading(page)).y;
      await page.locator('#doc-menu a[href="/docs/upgrading"]').click();
      await navigated(page, 1);
      await page.goBack();
      await navigated(page, 2);
      await shows(page, second!.id);
      await frames(page);
      now = await reading(page);
      expect(now.hash).toBe(second!.areas.at(-1)!);
      expect(Math.abs(now.y - left), `Back from another page: the reading position (${left}), not ${now.y}`).toBeLessThanOrEqual(2);
      expect((await seenOn(page)).mismatches).toEqual([]);
      expect(errors).toEqual([]);
    } finally { await close(); }

    // A link to an area of an older release, opened from elsewhere: that release, at the area.
    const deep = await docs(`/docs/changelog#${middle!.areas[1]}`, { viewport: { width: 1440, height: 800 } });
    try {
      await shows(deep.page, middle!.id);
      await frames(deep.page);
      const now = await reading(deep.page);
      belowHeader(now, 'a link to an area');
      expect(now.picked).toBe(middle!.id);
      expect(deep.errors).toEqual([]);
    } finally { await deep.close(); }
  });

  test('changelog: the release that shows is in view in the docs menu (the oldest, an area on a tablet, after Back) and the page does not move for it', async () => {
    const { page, errors, close } = await docs('/docs/changelog', { viewport: { width: 1440, height: 800 } });
    try {
      expect((await menu(page)).scrolls, 'the menu scrolls in this window').toBe(true);
      await forgetScrolls(page);
      await page.selectOption('#release-pick', oldest!.id);
      await shows(page, oldest!.id);
      await frames(page);
      expect(await rowInView(page, 'a[aria-current="true"]'), 'the oldest release, chosen in the picker').toBe(true);
      expect((await seenOn(page)).scrolls, 'the page does not move').toEqual([]);
      await page.selectOption('#release-pick', newest!.id);
      await shows(page, newest!.id);
      await frames(page);
      expect(await rowInView(page, 'a[aria-current="true"]'), 'the newest release, chosen in the picker').toBe(true);
      await page.goBack();
      await shows(page, oldest!.id);
      await frames(page);
      expect(await rowInView(page, 'a[aria-current="true"]'), 'the oldest release, after Back').toBe(true);
      expect(errors).toEqual([]);
    } finally { await close(); }

    // A tablet has the menu beside the page and no On this page column: the areas of the release are in the menu.
    const tablet = await docs(`/docs/changelog#${early!.areas.at(-1)}`, { viewport: { width: 1024, height: 700 } });
    try {
      await shows(tablet.page, early!.id);
      // A late layout change used to move Firefox back to the previous section after a correct first paint.
      await tablet.page.evaluate(() => document.fonts.ready);
      await frames(tablet.page);
      await tablet.page.waitForFunction((id) => document.querySelector('#doc-menu a[aria-current="location"]')?.getAttribute('href') === `#${id}`, early!.areas.at(-1)!);
      await frames(tablet.page);
      expect(await rowInView(tablet.page, 'a[aria-current="location"]'), 'an area of an early release, from its address').toBe(true);
      const initial = await reading(tablet.page);
      belowHeader(initial, 'the area from the address');
      const before = initial.y;
      // Another area of another release, chosen from the address: its row comes into view, the page goes to the area and nowhere else.
      await forgetScrolls(tablet.page);
      await tablet.page.evaluate((id) => { location.hash = id; }, middle!.areas.at(-1)!);
      await shows(tablet.page, middle!.id);
      await tablet.page.waitForFunction((id) => document.querySelector('#doc-menu a[aria-current="location"]')?.getAttribute('href') === `#${id}`, middle!.areas.at(-1)!);
      await frames(tablet.page);
      expect(await rowInView(tablet.page, 'a[aria-current="location"]'), 'an area of a release in the middle').toBe(true);
      expect(await rowInView(tablet.page, 'a[aria-current="true"]'), 'its release').toBe(true);
      belowHeader(await reading(tablet.page), 'the area');
      expect((await seenOn(tablet.page)).scrolls.length, `one place (from ${before})`).toBeLessThanOrEqual(1);
      expect(tablet.errors).toEqual([]);
    } finally { await tablet.close(); }
  });

  test('phone: a release or an area chosen in the docs menu closes the menu and shows it', async () => {
    for (const mobile of ['web', 'native'] as const) {
      const { page, errors, close } = await docs('/docs/changelog', { phone: true, viewport: { width: 390, height: 780 }, before: (p) => p.addInitScript((m) => localStorage.setItem('pm-theme', JSON.stringify({ mode: 'system', theme: null, mobile: m })), mobile) });
      try {
        const sheet = () => page.evaluate(() => (document.getElementById('doc-menu-sheet') as HTMLElement & { open?: boolean }).open === true);
        const openMenu = async () => {
          await tap(page.getByRole('button', { name: 'Docs menu' }));
          await page.waitForFunction(() => (document.getElementById('doc-menu-sheet') as HTMLElement & { open?: boolean }).open === true, undefined, { timeout: SETTLE });
          await settle(page);
        };
        const closed = () => page.waitForFunction(() => (document.getElementById('doc-menu-sheet') as HTMLElement & { open?: boolean }).open !== true && !document.querySelector('dialog[open]'), undefined, { timeout: SETTLE }).catch(() => undefined);
        /** What is drawn at the middle of a heading is the heading: nothing lies over it. */
        const uncovered = (id: string) => page.evaluate((x) => { const r = document.getElementById(x)!.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!hit?.closest('main') && !hit.closest('pm-drawer'); }, id);
        const entries = await page.evaluate(() => history.length);
        const release = RELEASES.find((r) => r.id.startsWith('v0-2-0'))!;

        await openMenu();
        await tap(page.locator(`#doc-menu-sheet a[href="#${release.id}"]`));
        await closed();
        expect(await sheet(), `${mobile}: the menu closes after a release is chosen`).toBe(false);
        await shows(page, release.id);
        await settle(page);
        let now = await reading(page);
        expect(now.hash).toBe(release.id);
        belowHeader(now, `${mobile}: the release`);
        expect(await uncovered(release.id), `${mobile}: the release is not behind the menu`).toBe(true);
        expect(await page.evaluate(() => document.activeElement?.id), `${mobile}: the focus is on the release`).toBe(release.id);
        expect(await page.evaluate(() => history.length), `${mobile}: one history entry for the choice`).toBe(entries + 1);

        // An area of that release: under 80rem the menu lists them under the release.
        const area = release.areas.at(-1)!;
        await openMenu();
        await tap(page.locator(`#doc-menu-sheet a[href="#${area}"]`));
        await closed();
        expect(await sheet(), `${mobile}: the menu closes after an area is chosen`).toBe(false);
        await page.waitForFunction((id) => location.hash === `#${id}`, area);
        await settle(page);
        now = await reading(page);
        expect(now.shown).toEqual([release.id]);
        belowHeader(now, `${mobile}: the area`);
        expect(await uncovered(area), `${mobile}: the area is not behind the menu`).toBe(true);
        expect(await page.evaluate(() => document.activeElement?.id), `${mobile}: the focus is on the area`).toBe(area);
        expect(await page.evaluate(() => history.length), `${mobile}: one history entry for each choice`).toBe(entries + 2);

        // Back walks through the choices, one step each.
        await page.goBack();
        await page.waitForFunction((id) => location.hash === `#${id}`, release.id);
        await shows(page, release.id);
        await page.goBack();
        await page.waitForFunction(() => location.hash === '');
        await shows(page, newest!.id);
        expect(await sheet()).toBe(false);
        expect(errors, mobile).toEqual([]);
      } finally { await close(); }
    }

    // On this page, in its sheet: a section chosen there closes the sheet and is one step of history as well (it was
    // two: the sheet's own entry stayed under the section's, and the first Back from the section changed nothing).
    const { page, errors, close } = await docs('/docs/theming', { phone: true, viewport: { width: 390, height: 780 } });
    try {
      const entries = await page.evaluate(() => history.length);
      const open_ = () => page.evaluate(() => (document.getElementById('doc-toc-sheet') as HTMLElement & { open?: boolean }).open === true);
      await tap(page.getByRole('button', { name: 'On this page' }));
      await page.waitForFunction(() => (document.getElementById('doc-toc-sheet') as HTMLElement & { open?: boolean }).open === true, undefined, { timeout: SETTLE });
      await settle(page);
      const section = await page.locator('#doc-toc-sheet a[href^="#"]').nth(2).getAttribute('href');
      await tap(page.locator(`#doc-toc-sheet a[href="${section}"]`));
      await page.waitForFunction((hash) => location.hash === hash, section);
      await page.waitForFunction(() => (document.getElementById('doc-toc-sheet') as HTMLElement & { open?: boolean }).open !== true, undefined, { timeout: SETTLE });
      expect(await open_()).toBe(false);
      expect(await page.evaluate(() => `#${document.activeElement?.id}`), 'the focus is on the section').toBe(section!);
      expect(await page.evaluate(() => history.length), 'one history entry for the section').toBe(entries + 1);
      await page.goBack();
      await page.waitForFunction(() => location.hash === '');
      expect(await open_()).toBe(false);
      expect(errors).toEqual([]);
    } finally { await close(); }
  }, 240_000);

  test('the version menu: the page chosen in it is the page that stays, whether it was fetched before, comes late or as the menu closes; Back alone closes the menu', async () => {
    /**
     * Every traversal the page has asked for has arrived: history steps are taken in order, so one more of our own,
     * over an entry of our own, comes back after them.
     */
    const historySettled = (page: Page) => page.evaluate(() => new Promise<void>((done) => {
      history.pushState(history.state, '');
      addEventListener('popstate', function arrived() { removeEventListener('popstate', arrived); done(); });
      history.back();
    }));
    const choose = async (page: Page, name: string, how: 'fetched' | 'late' | 'closing') => {
      await versionsOpen(page);
      const item = page.locator('#site-versions').getByRole('menuitem', { name, exact: true });
      const path = new URL((await item.getAttribute('href'))!, base).pathname;
      await page.evaluate(([gate, path_]) => { Reflect.set(window, '__gate', gate ? path_ : ''); Reflect.set(window, '__stepped', false); }, [how === 'closing', path] as const);
      if (how === 'late') await page.route(`**${path}`, async (route) => { await new Promise((done) => setTimeout(done, 350)); await route.continue(); }, { times: 1 });
      if (how === 'fetched') {
        // The pointer rests on the item: Fyrqo fetches its page before the click (unless it did moments ago).
        await item.hover();
        await page.waitForLoadState('networkidle');
      }
      const ends = (await seenOn(page)).ends;
      await item.click();
      await navigated(page, ends + 1);
      await historySettled(page);
      return path;
    };
    for (const reducedMotion of ['no-preference', 'reduce'] as const) for (const how of ['fetched', 'late', 'closing'] as const) {
      const where = `${reducedMotion === 'reduce' ? 'no view transitions' : 'view transitions'}, ${how}`;
      const { page, errors, close } = await docs(`/docs/changelog#${middle!.id}`, {
        viewport: { width: 1440, height: 900 }, reducedMotion,
        // "closing": the page that was asked for answers at the moment the closed menu's own history step starts.
        before: (p) => p.addInitScript(() => {
          const stepped = () => { Reflect.set(window, '__stepped', true); (Reflect.get(window, '__release') as (() => void) | undefined)?.(); };
          const back = history.back.bind(history);
          const go = history.go.bind(history);
          history.back = () => { back(); stepped(); };
          history.go = (steps) => { go(steps); if (steps) stepped(); };
          const send = window.fetch.bind(window);
          Reflect.set(window, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
            const url = new URL(input instanceof Request ? input.url : String(input), location.href);
            const gate = Reflect.get(window, '__gate') as string | undefined;
            if (!gate || url.pathname !== gate) return send(input, init);
            const answer = await send(input, init);
            const body = await answer.text();
            if (!Reflect.get(window, '__stepped')) await new Promise<void>((release) => Reflect.set(window, '__release', release));
            return new Response(body, { status: answer.status, headers: answer.headers });
          });
        }),
      });
      try {
        await shows(page, middle!.id);
        const starts = () => seenOn(page).then((s) => s.starts);
        for (let round = 1; round <= 2; round++) {
          const before = await starts();
          expect(await choose(page, 'About versions', how), where).toBe('/docs/versioning');
          expect(new URL(page.url()).pathname + new URL(page.url()).hash, `${where}, round ${round}: About versions stays`).toBe('/docs/versioning#docs');
          expect(await page.locator('main article h1').innerText(), `${where}, round ${round}: its page is the one drawn`).toContain('Versioning');
          expect(await starts(), `${where}, round ${round}: one navigation for the choice`).toBe(before + 1);
          expect(await choose(page, 'Changelog', how), where).toBe('/docs/changelog');
          expect(new URL(page.url()).pathname, `${where}, round ${round}: Changelog stays`).toBe('/docs/changelog');
          expect(await page.locator('main article h1').innerText(), `${where}, round ${round}: its page is the one drawn`).toBe('Changelog');
          expect(await starts(), `${where}, round ${round}: one navigation for each choice`).toBe(before + 2);
          expect(await page.evaluate(() => !document.querySelector(':popover-open')), `${where}: the menu is closed`).toBe(true);
        }
        // Each choice is one step of history: Back walks them in turn.
        for (const [path, hash] of [['/docs/versioning', '#docs'], ['/docs/changelog', ''], ['/docs/versioning', '#docs'], ['/docs/changelog', `#${middle!.id}`]] as const) {
          const ends = (await seenOn(page)).ends;
          await page.goBack();
          await navigated(page, ends + 1);
          expect(new URL(page.url()).pathname + new URL(page.url()).hash, `${where}: Back`).toBe(path + hash);
        }
        // Back with the menu open closes the menu, and the page stays.
        await shows(page, middle!.id);
        const before = await starts();
        await versionsOpen(page);
        await page.goBack();
        await page.waitForFunction(() => !document.querySelector(':popover-open'));
        await historySettled(page);
        expect(new URL(page.url()).pathname + new URL(page.url()).hash, `${where}: Back with the menu open`).toBe(`/docs/changelog#${middle!.id}`);
        expect(await starts(), `${where}: Back with the menu open is not a navigation`).toBe(before);
        expect(errors, where).toEqual([]);
      } finally { await close(); }
    }
  }, 600_000);

  test('changelog: a release chosen before the page has started shows alone, where the reader was sent, until the page has started and after', async () => {
    let loader = '';
    const release = RELEASES.find((r) => r.id.startsWith('v0-3-1'))!;
    const { page, errors, close } = await docs('/docs/changelog', {
      viewport: { width: 1024, height: 768 }, started: false,
      // The page as a slow connection delivers it: its markup is there, drawn, and can be clicked; the script that
      // starts its islands (the last thing in the document) has not run. It is taken out and added when the page
      // starts, not held back in the document: a document that has not finished loading is not drawn in WebKit until
      // enough of its text is (text laid out while its web font loads does not count), and a changelog whose newest
      // release is short (an "Unreleased" one) never was. Nothing can be clicked there, and the click waited for a frame.
      before: async (p) => {
        await p.route('**/docs/changelog', async (route) => {
          const response = await route.fetch();
          const { source, body } = rewriteLoader(await response.text(), 'hold');
          loader = source;
          await route.fulfill({ response, body });
        });
      },
    });
    try {
      const link = page.locator(`#doc-menu a[href="#${release.id}"]`);
      await link.waitFor();
      await page.waitForFunction(() => !!document.querySelector('.site-footer'));
      expect(await page.evaluate(() => !!customElements.get('fyrqo-island')), 'nothing has started').toBe(false);
      // Every frame from the click on: what shows, what the menu marks and where the reader is.
      await page.evaluate((want) => {
        const samples: { shown: string[]; marked: string[]; top: number | null }[] = [];
        Reflect.set(window, '__samples', samples);
        const sample = () => {
          if (location.hash === `#${want}`) samples.push({
            shown: [...document.querySelectorAll('section.release')].filter((s) => s.querySelector('h2')?.checkVisibility()).map((s) => s.getAttribute('aria-labelledby') ?? ''),
            marked: [...document.querySelectorAll('#doc-menu a[aria-current="true"]')].map((a) => (a.getAttribute('href') ?? '').slice(1)),
            top: Math.round(document.getElementById(want)!.getBoundingClientRect().top),
          });
          requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      }, release.id);
      await link.click();
      await page.waitForFunction((id) => location.hash === `#${id}`, release.id);
      await frames(page);
      const early = await reading(page);
      expect(early.shown, 'before the page has started: the chosen release alone').toEqual([release.id]);
      expect(early.marked, 'before the page has started: the menu marks it').toEqual([release.id]);
      belowHeader(early, 'before the page has started: its heading');
      // The page starts.
      await page.addScriptTag({ type: 'module', content: loader });
      await hydrated(page);
      await shows(page, release.id);
      await frames(page);
      const late = await reading(page);
      expect(late).toMatchObject({ hash: release.id, shown: [release.id], marked: [release.id], picked: release.id });
      belowHeader(late, 'once the page has started: its heading');
      const samples = await page.evaluate(() => Reflect.get(window, '__samples') as { shown: string[]; marked: string[]; top: number | null }[]);
      expect(samples.length).toBeGreaterThan(3);
      const wrong = samples.filter((s) => s.shown.length !== 1 || s.shown[0] !== release.id || s.marked.length !== 1 || s.marked[0] !== release.id || s.top === null || s.top < early.header || s.top > early.header + 64);
      expect(wrong.slice(0, 3), `${wrong.length} of ${samples.length} frames showed something else`).toEqual([]);
      expect((await seenOn(page)).mismatches).toEqual([]);
      expect(errors).toEqual([]);
    } finally { await close(); }
  });
});

test('wide reference tables are keyboard accessible only while they scroll', async () => {
  const { page, close } = await open('/docs', { viewport: { width: 320, height: 800 } });
  try {
    const table = page.locator('.site-prose table.pm-table').first();
    for (const width of [320, 360, 390, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await eventually(async () => expect(await table.evaluate((t) =>
        t.scrollWidth > t.clientWidth ? t.tabIndex === 0 : !t.hasAttribute('tabindex'))).toBe(true));
    }
  } finally { await close(); }
});

test('template tags narrow the gallery and reset to the full list', async () => {
  const { page, close } = await open('/examples');
  try {
    const cards = page.locator('article a.pm-card-link');
    const initial = await cards.count();
    expect(initial).toBeGreaterThan(1);
    const tags = page.locator('select[name="tag"]');
    await tags.selectOption('kanban');
    await eventually(async () => {
      expect(await cards.count()).toBeLessThan(initial);
      expect(await page.locator('a.pm-card-link[href="/examples/board"]').count()).toBe(1);
    });
    await tags.selectOption('');
    await eventually(async () => expect(await cards.count()).toBe(initial));
  } finally { await close(); }
});
