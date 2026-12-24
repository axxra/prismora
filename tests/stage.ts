/**
 * What the suites of the fields share: a page that holds only what a test writes into it, what that page hears, and what
 * a field looks like from outside.
 */
import { afterAll, beforeAll, beforeEach, setDefaultTimeout } from 'bun:test';
import { join } from 'node:path';
import type { Browser, BrowserContext, Locator, Page } from 'playwright-core';
import { launch, serve, updated } from './serve';

/** A field as the page sees it: the browser's own and Prismora's have these in common. */
export type Field = HTMLElement & { value: string; error?: string | undefined; checked?: boolean; checkValidity(): boolean; validity: ValidityState };

export interface Opened { browser: Browser; ctx: BrowserContext; page: Page; url: string }

/** A browser with the page, for the suite that calls it. `opened` hands them over when they are there; each test starts with the page loaded anew. */
export function stage(opened: (stage: Opened) => void) {
  setDefaultTimeout(30_000);
  /** What went wrong in the page, for the last test of a suite. */
  const errors: string[] = [];
  let browser: Browser | undefined;
  let server: ReturnType<typeof serve> | undefined;
  let page: Page;
  let url = '';

  beforeAll(async () => {
    server = serve(join(import.meta.dir, '..'));
    url = `http://localhost:${server.port}/tests/fixtures/workflows.html`;
    browser = await launch();
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 } });
    page = await ctx.newPage();
    page.setDefaultTimeout(10_000);
    page.on('pageerror', (e) => errors.push(e.message));
    opened({ browser, ctx, page, url });
  }, 60_000);
  afterAll(async () => { await browser?.close(); server?.stop(true); });
  beforeEach(async () => {
    await page.goto(url);
    await page.waitForFunction(() => !!customElements.get('pm-form') && !!customElements.get('pm-input'));
  });

  return {
    errors,
    /** Write markup into the page and wait until every element in it has drawn. A form in it stays on the page when it is sent. */
    async mount(html: string, on = page): Promise<void> {
      await on.evaluate((markup) => {
        const tpl = document.createElement('template');
        tpl.innerHTML = markup;
        const stage = document.getElementById('stage')!;
        stage.replaceChildren(tpl.content);
        const heard: string[] = [];
        Object.assign(window, { heard });
        for (const form of stage.querySelectorAll('form')) form.addEventListener('submit', (e) => { e.preventDefault(); heard.push('submit'); });
      }, html);
      await updated(on);
    },
    /** From here on each of these events is written down as `type value` (its detail's, or the field's own). */
    listen: (...types: string[]): Promise<void> => page.evaluate((types) => {
      const { heard } = window as unknown as { heard: string[] };
      for (const type of types) {
        document.getElementById('stage')!.addEventListener(type, (e) => {
          const detail: unknown = e instanceof CustomEvent ? e.detail : undefined;
          const value: unknown = detail instanceof Event ? 'the event of the browser' : detail && typeof detail === 'object' ? Reflect.get(detail, 'value') : Reflect.get(e.target!, 'value');
          heard.push(`${type} ${String(value)}`);
        });
      }
    }, types),
    /** What was heard since the last look. */
    heard: (): Promise<string[]> => page.evaluate(() => (window as unknown as { heard: string[] }).heard.splice(0)),
    /** A field's value, whether it is valid, and the message that shows under it. */
    state: (at: string) => page.evaluate((at) => {
      const el = document.querySelector<Field>(at)!;
      const error = el.shadowRoot?.querySelector<HTMLElement>('[part="error"]');
      return { value: el.value, text: el.shadowRoot?.querySelector<HTMLInputElement>('[data-control]')?.value ?? el.value, valid: el.checkValidity(), message: error && !error.hidden ? error.textContent!.trim() : '' };
    }, at),
    /** The browser's field inside one of Prismora's. */
    inner: (at: string): Locator => page.locator(`${at} [data-control]`),
  };
}
