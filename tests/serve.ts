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

/** Requests of each page that failed (Chrome's reason, and whether the service worker made them), for `startupState`. */
const failedRequests = new WeakMap<Page, string[]>();

/** Start the chosen browser. Context options an engine does not have are left out, so one test file serves all three. */
export async function launch(): Promise<Browser> {
  const browser = BROWSER === 'chromium'
    ? await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome' })
    : await (BROWSER === 'firefox' ? firefox : webkit).launch();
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
 * Wait until the page draws frames at a steady rate. A fresh WebKit compiles the GL shaders a page's first frames
 * need and draws nothing meanwhile; with an empty Mesa shader cache and software GL (a fresh CI container) that takes
 * seconds. An action's "stable" check waits on animation frames, so without this the first action of a suite spends
 * its timeout there ("waiting for element to be visible, enabled and stable"). Call it once the page has loaded.
 */
export async function rendering(page: Page, frames = 10): Promise<void> {
  await page.evaluate((frames) => new Promise<void>((done) => {
    let last = performance.now();
    let steady = 0;
    const frame = (time: number) => {
      // A frame within 100 ms of the last one counts; a longer gap (shaders compiling) starts the count again.
      steady = time - last < 100 ? steady + 1 : 0;
      last = time;
      if (steady >= frames) done();
      else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }), frames);
}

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
      // Not the ones that run for ever, and not the ones that follow scrolling: those are "running" and never end.
      return roots.flatMap((root) => root.getAnimations()).filter((a) => a.playState === 'running' && a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity);
    };
    for (let quiet = 0, tries = 0; quiet < 2 && tries < 60; tries++) {
      const now = running();
      if (now.length) { quiet = 0; await Promise.all(now.map((a) => a.finished.catch(() => undefined))); }
      else { quiet++; await new Promise((done) => setTimeout(done, 60)); }
    }
  });
}

/**
 * Runs `check` again until it passes, and gives what it returns. What a test reads after an action is often there a
 * moment later (an element's update, a resize observer, a frame, a slow machine): this waits for it, where a fixed
 * pause only hopes it was long enough. When `timeout` is over the check's own failure is thrown, so the report says
 * what was read. Not for showing that something does NOT happen: that takes time passing, `page.waitForTimeout()` with
 * a comment that says so (tools/waits.test.ts counts them).
 */
export async function eventually<T>(check: () => T | Promise<T>, timeout = 5_000): Promise<T> {
  const end = Date.now() + timeout;
  for (;;) {
    try { return await check(); } catch (e) {
      if (Date.now() >= end) throw e;
      await new Promise((again) => setTimeout(again, 25));
    }
  }
}

/**
 * Reads again until `ok` accepts the value, and gives the last value read: when the time is up the assertion on it
 * says what it was. For a value that a test goes on to use; `eventually()` is for assertions alone.
 */
export async function until<T>(get: () => Promise<T>, ok: (value: T) => boolean, timeout = 10_000): Promise<T> {
  const end = Date.now() + timeout;
  let value = await get();
  while (!ok(value) && Date.now() < end) {
    await new Promise((again) => setTimeout(again, 50));
    value = await get();
  }
  return value;
}

/**
 * Until an overlay has arrived: its box (its dialog's, for a dialog or a drawer) is inside the window and has been in
 * the same place for three frames. Geometry, not `getAnimations()`: WebKit does not list a top-layer element's
 * transition there, so "nothing is running" holds at the start of a slide too. When `timeout` is over it gives up
 * quietly: the assertion that follows says where the box is.
 */
export async function arrived(target: Locator, timeout = 15_000): Promise<void> {
  await target.first().evaluate((el, timeout) => new Promise<void>((done) => {
    const box = (el as Element & { dialog?: Element }).dialog ?? el.shadowRoot?.querySelector('dialog') ?? el;
    const end = performance.now() + timeout;
    let last = '';
    let held = 0;
    const frame = () => {
      const r = box.getBoundingClientRect();
      const at = [r.x, r.y, r.width, r.height].map(Math.round).join();
      held = at === last ? held + 1 : 0;
      last = at;
      const inside = r.width > 0 && Math.round(r.left) >= 0 && Math.round(r.top) >= 0 && Math.round(r.right) <= innerWidth && Math.round(r.bottom) <= innerHeight;
      if ((held >= 3 && inside) || performance.now() > end) done();
      else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }), timeout);
}

/**
 * An element (and what is inside it), or every element of the page, has drawn its last change: each update is complete
 * (Lit's `updateComplete`; an element without one has nothing to wait for), and a frame has been drawn with it, which
 * is when resize and intersection observers answer and what they change is drawn in turn.
 */
export async function updated(target: Page | Locator): Promise<void> {
  const drawn = async (el: Element | null) => {
    const pending = (root: ParentNode): unknown[] => [...root.querySelectorAll('*')].flatMap((e) => [(e as Element & { updateComplete?: Promise<unknown> }).updateComplete, ...(e.shadowRoot ? pending(e.shadowRoot) : [])]);
    const all = () => Promise.all(el ? [(el as Element & { updateComplete?: Promise<unknown> }).updateComplete, ...pending(el), ...(el.shadowRoot ? pending(el.shadowRoot) : [])] : pending(document));
    // Twice: what an observer changed on the first frame is rendered, and drawn on the next.
    for (let round = 0; round < 2; round++) {
      await all();
      await new Promise((frame) => requestAnimationFrame(() => requestAnimationFrame(frame)));
    }
    await all();
  };
  if ('goto' in target) await target.evaluate(drawn, null);
  else await target.first().evaluate(drawn);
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
