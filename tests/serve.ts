/** Tiny static server for built playgrounds / site (module scripts need http, not file://). */
import { readdirSync, statSync } from 'node:fs';
import { join, normalize, relative } from 'node:path';
import { type Browser, type BrowserContextOptions, type Locator, type Page, chromium, firefox, webkit } from 'playwright-core';

/**
 * The browser engine the suites run in: `BROWSER=firefox` or `BROWSER=webkit` (Safari's engine) instead of Chrome.
 * Firefox and WebKit are Playwright's own builds (`bunx playwright-core install firefox webkit`); Chrome is the
 * installed one (`CHROME_PATH`).
 */
export const BROWSER = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'firefox' | 'webkit';

/** Start the chosen browser. Context options an engine does not have are left out, so one test file serves all three. */
export async function launch(): Promise<Browser> {
  if (BROWSER === 'chromium') return chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome' });
  const browser = await (BROWSER === 'firefox' ? firefox : webkit).launch();
  const newContext = browser.newContext.bind(browser);
  browser.newContext = (options: BrowserContextOptions = {}) => {
    // Clipboard permissions are a Chrome concept; Firefox has no mobile emulation (the viewport and touch still apply).
    const { permissions, isMobile, ...rest } = options;
    const kept = permissions?.filter((p) => !p.startsWith('clipboard-'));
    return newContext({ ...rest, ...(kept?.length ? { permissions: kept } : {}), ...(BROWSER === 'webkit' && isMobile !== undefined ? { isMobile } : {}) });
  };
  return browser;
}

/** The static docs site build. */
export const SITE_BUILD = join(import.meta.dir, '../apps/site/build');

/** Every prerendered page of a static build as a route ("/", "/docs/theming", …), excluding 404 and _app. */
export function sitePages(build = SITE_BUILD, dir = build): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === '_app' ? [] : sitePages(build, p);
    if (!f.endsWith('.html') || f === '404.html') return [];
    return [`/${relative(build, p).replace(/\.html$/, '').replace(/(^|\/)index$/, '')}`];
  });
}

export function serve(dir: string, port = 0) {
  return Bun.serve({
    port,
    async fetch(req) {
      const url = new URL(req.url);
      let path = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
      if (path.endsWith('/')) path += 'index.html';
      let file = Bun.file(join(dir, path));
      if (!(await file.exists())) file = Bun.file(join(dir, `${path}.html`));
      if (!(await file.exists())) file = Bun.file(join(dir, path, 'index.html'));
      return (await file.exists()) ? new Response(file) : new Response('Not found', { status: 404 });
    },
  });
}

/**
 * Frees the page's memory between navigations. Chrome collects lazily, so a suite that walks every site page in one
 * tab can grow past a memory cap (CI containers, capped local runs) although nothing leaks. Call every few pages.
 */
export async function collectGarbage(page: { context(): { newCDPSession(p: unknown): Promise<{ send(m: string): Promise<unknown>; detach(): Promise<void> }> } }): Promise<void> {
  if (BROWSER !== 'chromium') return; // the protocol is Chrome's
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('HeapProfiler.collectGarbage');
  await cdp.detach();
}

/**
 * The text on the clipboard. Chrome can be asked; Firefox and WebKit do not let a page read it, so there the text is
 * pasted into a field with the keyboard, as a person would. Focus goes back to where it was.
 */
export async function clipboardText(page: Page): Promise<string> {
  if (BROWSER === 'chromium') return page.evaluate(() => navigator.clipboard.readText());
  await page.evaluate(() => {
    const field = Object.assign(document.createElement('textarea'), { id: 'pm-test-paste' });
    field.style.cssText = 'position: fixed; inset: 0 auto auto 0; opacity: 0';
    (window as unknown as { pmTestFocus?: Element | null }).pmTestFocus = document.activeElement;
    (document.querySelector('dialog[open]') ?? document.body).append(field);
    field.focus();
  });
  await page.keyboard.press('ControlOrMeta+v');
  return page.evaluate(() => {
    const field = document.getElementById('pm-test-paste') as HTMLTextAreaElement;
    const text = field.value;
    field.remove();
    ((window as unknown as { pmTestFocus?: HTMLElement | null }).pmTestFocus)?.focus?.();
    return text;
  });
}

/** Put text on the clipboard with a real copy (select and Ctrl+C), which every engine allows. */
export async function copyText(page: Page, text: string): Promise<void> {
  await page.evaluate((value) => {
    const field = Object.assign(document.createElement('textarea'), { id: 'pm-test-copy', value });
    field.style.cssText = 'position: fixed; inset: 0 auto auto 0; opacity: 0';
    document.body.append(field);
    field.select();
  }, text);
  await page.keyboard.press('ControlOrMeta+c');
  await page.evaluate(() => document.getElementById('pm-test-copy')!.remove());
}

/** A tap. Firefox has no phone emulation (a touch there is not followed by a click), so it gets a click. */
export const tap = (target: Locator): Promise<void> => (BROWSER === 'firefox' ? target.click() : target.tap());

/**
 * Wait until nothing moves: the transitions and animations that are running, in the page and in every shadow root,
 * have ended and none started for a moment after. Engines differ in when an overlay's transition starts and in how
 * long it takes, so a fixed pause that is enough in Chrome is not always enough in Safari or Firefox.
 */
export async function settle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const running = () => {
      const roots: (Document | ShadowRoot)[] = [document];
      for (const el of document.querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
      return roots.flatMap((root) => root.getAnimations()).filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity);
    };
    for (let quiet = 0, tries = 0; quiet < 2 && tries < 60; tries++) {
      const now = running();
      if (now.length) { quiet = 0; await Promise.all(now.map((a) => a.finished.catch(() => undefined))); }
      else { quiet++; await new Promise((done) => setTimeout(done, 60)); }
    }
  });
}

/** The docs site answers to input: its script has taken over the prerendered page. WebKit and Firefox need longer than Chrome. */
export async function hydrated(page: Page): Promise<void> {
  await page.waitForFunction(() => 'hydrated' in document.documentElement.dataset).catch(async (e: unknown) => {
    // Say which page never started up, at which step, and what it still waited for: a timeout alone names only the line.
    const state = await page.evaluate(() => ({
      step: document.documentElement.dataset.startup ?? '(not started)',
      undefinedTags: [...new Set([...document.querySelectorAll('*')].map((el) => el.localName).filter((n) => n.includes('-') && !customElements.get(n)))].slice(0, 12),
      unfinished: performance.getEntriesByType('resource').filter((r) => (r as PerformanceResourceTiming).responseEnd === 0).map((r) => r.name).slice(0, 12),
    })).catch(() => undefined);
    throw new Error(`${page.url()} never started up (no data-hydrated on <html>): ${JSON.stringify(state)}`, { cause: e });
  });
}
