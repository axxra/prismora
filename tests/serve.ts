/** The helpers the browser suites wait and act with; the browser and the server are tools/browser.ts's. */
import type { Locator, Page } from 'playwright-core';
import { BROWSER } from '../tools/browser';

// The site's build and its pages are imported from tools/browser.ts itself, so only the suites that use them read it.
export { BROWSER, CHROME_PATH, collectGarbage, elementDefined, elementsDefined, hydrated, launch, serve } from '../tools/browser';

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
      // Not the ones that run for ever, that follow scrolling, or that are in a part the browser does not draw yet
      // (`content-visibility: auto`): those are "running" and never end.
      const drawn = (a: Animation) => !(a.effect instanceof KeyframeEffect) || a.effect.target?.checkVisibility({ contentVisibilityAuto: true }) !== false;
      return roots.flatMap((root) => root.getAnimations()).filter((a) => a.playState === 'running' && a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity && drawn(a));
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
