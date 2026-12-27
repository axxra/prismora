/**
 * The browser and the static server the browser suites (tests/) and the tools that drive a browser
 * (tools/screenshots.ts and tools/test-apps) share: which engine, where Chrome is, how a page's
 * start-up is followed, and a server for built files (module scripts need http, not file://).
 */
import { readdirSync, statSync } from 'node:fs';
import { join, normalize, relative } from 'node:path';
import { type Browser, type BrowserContextOptions, type Page, chromium, firefox, webkit } from 'playwright-core';

/** The installed Chrome the suites and tools run: `CHROME_PATH`, or where Linux installs it. */
export const CHROME_PATH = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';

/**
 * The browser engine the suites run in: `BROWSER=firefox` or `BROWSER=webkit` (Safari's engine) instead of Chrome.
 * Firefox and WebKit are Playwright's own builds (`bunx playwright-core install firefox webkit`); Chrome is the
 * installed one (`CHROME_PATH`).
 */
export const BROWSER = (() => {
  const named = process.env.BROWSER ?? 'chromium';
  const engine = (['chromium', 'firefox', 'webkit'] as const).find((e) => e === named);
  if (!engine) throw new Error(`BROWSER=${named}: use chromium, firefox or webkit`);
  return engine;
})();

/** Requests of each page that failed (Chrome's reason, and whether the service worker made them), for `startupState`. */
const failedRequests = new WeakMap<Page, string[]>();

/**
 * The environment of every browser started here: without the desktop of whoever runs the tests. A headless Chrome still
 * asks the desktop over the session bus for some things (a colour from the screen), and the desktop then waits for a
 * person's click.
 */
function apart(): Record<string, string | undefined> {
  const env = Object.entries(process.env).filter(([name]) => !/^(?:DISPLAY|WAYLAND_DISPLAY|DBUS_.*)$/.test(name));
  return { ...Object.fromEntries(env), DBUS_SESSION_BUS_ADDRESS: 'disabled:' };
}

declare global {
  interface Window {
    /** The colour a person takes from the screen, in a test. Without one they cancel. */
    pmPicked?: string;
    EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> };
  }
}

/** Runs in each page before its scripts: the screen's colour picker is one that gives what the test says. */
function standIns(): void {
  if (!('EyeDropper' in window)) return;
  window.EyeDropper = class {
    async open() {
      if (window.pmPicked === undefined) throw new DOMException('The user canceled the selection.', 'AbortError');
      return { sRGBHex: window.pmPicked };
    }
  };
}

/** Start the chosen browser: the one place that does (packages/mcp/test/drift.test.ts). Context options an engine does not have are left out, so one test file serves all three. */
export async function launch(): Promise<Browser> {
  const browser = BROWSER === 'chromium'
    ? await chromium.launch({ executablePath: CHROME_PATH, env: apart() })
    : await (BROWSER === 'firefox' ? firefox : webkit).launch({ env: apart() });
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (options: BrowserContextOptions = {}) => {
    // Clipboard permissions are a Chrome concept; Firefox has no mobile emulation (the viewport and touch still apply).
    const { permissions, isMobile, ...rest } = options;
    const kept = BROWSER === 'chromium' ? permissions : permissions?.filter((p) => !p.startsWith('clipboard-'));
    // No service worker unless a test asks for one. The site's worker precaches every build file (~1,600) into each new
    // context and then answers every module request from its cache; in long Chrome runs (a11y, surfaces, props) it now
    // and then answered a page's chunks with a network error (status 0, "Failed to fetch dynamically imported module"),
    // and the page never started. Only the suites that let it run failed so; none of them tests the worker.
    const ctx = await newContext({ serviceWorkers: 'block', ...rest, ...(kept?.length ? { permissions: kept } : {}), ...(BROWSER !== 'firefox' && isMobile !== undefined ? { isMobile } : {}) });
    // What failed to load, by page: the browser's own reason names what the page's timing entries cannot (status 0).
    ctx.on('requestfailed', (request) => {
      let page: Page | undefined;
      try { page = request.serviceWorker() ? undefined : request.frame().page(); } catch { /* a worker's request has no frame */ }
      const line = `${request.failure()?.errorText ?? 'failed'} ${request.url()}`;
      for (const p of page ? [page] : ctx.pages()) {
        const list = failedRequests.get(p) ?? [];
        list.push(page ? line : `(service worker) ${line}`);
        failedRequests.set(p, list.slice(-20));
      }
    });
    // Each page load starts a new list: what the last page let go of when it was left is not this page's failure.
    ctx.on('page', (p) => p.on('framenavigated', (frame) => { if (frame === p.mainFrame()) failedRequests.delete(p); }));
    await ctx.addInitScript(standIns);
    // Every page keeps its uncaught errors and rejections, so `hydrated()` can name what stopped a start-up.
    await ctx.addInitScript(() => {
      const errors: string[] = [];
      (window as unknown as { __pmErrors: string[] }).__pmErrors = errors;
      window.addEventListener('error', (e: ErrorEvent) => errors.push(`error: ${e.message} (${e.filename}:${e.lineno})`));
      window.addEventListener('unhandledrejection', (e: PromiseRejectionEvent) => errors.push(`rejection: ${String((e.reason as Error | undefined)?.stack ?? e.reason).slice(0, 400)}`));
      window.addEventListener('fyrqo:island-error', (e) => errors.push(`island: ${String((e as CustomEvent).detail)}`));
    });
    return ctx;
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

/** A static server for a folder of built files. */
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
      if (!(await file.exists())) return new Response('Not found', { status: 404 });
      // The whole body from memory, not a file stream: under CI load a streamed module came back cut short now and then,
      // and the browser then failed the island that imported it ("Failed to fetch dynamically imported module").
      return new Response(await file.bytes(), { headers: { 'content-type': file.type } });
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

/** The docs site answers to input: its script has taken over the prerendered page. WebKit and Firefox need longer than Chrome. */
export async function hydrated(page: Page): Promise<void> {
  await page.waitForFunction(() => 'hydrated' in document.documentElement.dataset).catch(async (e: unknown) => {
    throw new Error(`${page.url()} never started up (no data-hydrated on <html>): ${JSON.stringify(await startupState(page))}`, { cause: e });
  });
}

/** Every pm- element on the page is defined; on a timeout, says which are not and why (as `hydrated` does). */
export async function elementsDefined(page: Page): Promise<void> {
  await page.waitForFunction(() => [...document.querySelectorAll('*')].every((el) => !el.localName.startsWith('pm-') || customElements.get(el.localName))).catch(async (e: unknown) => {
    throw new Error(`${page.url()}: elements never defined: ${JSON.stringify(await startupState(page))}`, { cause: e });
  });
}

/** One element is defined; on a timeout, says why not (as `hydrated` does). */
export async function elementDefined(page: Page, tag: string): Promise<void> {
  await page.waitForFunction((t) => !!customElements.get(t), tag).catch(async (e: unknown) => {
    throw new Error(`${page.url()}: <${tag}> never defined: ${JSON.stringify(await startupState(page))}`, { cause: e });
  });
}

/** Where a page's start-up stands: a timeout alone names only the line that waited. */
async function startupState(page: Page) {
  const state = await page.evaluate(() => ({
    // A page a service worker controls gets its files from the worker, not from the test server.
    controlled: !!navigator.serviceWorker?.controller,
    step: document.documentElement.dataset.startup ?? '(not started)',
    undefinedTags: [...new Set([...document.querySelectorAll('*')].map((el) => el.localName).filter((n) => n.includes('-') && !customElements.get(n)))].slice(0, 12),
    unfinished: performance.getEntriesByType('resource').filter((r) => (r as PerformanceResourceTiming).responseEnd === 0).map((r) => r.name).slice(0, 12),
    // Requests that came back with an error status, or none (Chrome's responseStatus): the module an island could not import.
    failed: performance.getEntriesByType('resource').map((r) => r as PerformanceResourceTiming & { responseStatus?: number })
      .filter((r) => r.responseStatus !== undefined && (r.responseStatus === 0 || r.responseStatus >= 400)).map((r) => `${r.responseStatus} ${r.name}`).slice(0, 12),
    // Whether Fyrqo's island loader ran, and for each island whether the browser fetched its chunk: a chunk that was
    // never fetched points at the loader, one fetched but not started at the island's own code.
    loader: !!customElements.get('fyrqo-island'),
    islands: [...document.querySelectorAll<HTMLElement>('fyrqo-island')].map((i) => ({
      chunk: i.dataset.c,
      strategy: i.dataset.s,
      fetched: performance.getEntriesByType('resource').some((r) => !!i.dataset.c && r.name.endsWith(i.dataset.c.replace(/^\./, ''))),
    })),
    errors: (window as unknown as { __pmErrors?: string[] }).__pmErrors ?? [],
  })).catch(() => undefined);
  return { ...state, requestFailures: failedRequests.get(page) ?? [] };
}
