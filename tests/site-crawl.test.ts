/**
 * Site-wide integrity: every prerendered page, on desktop and on a phone, must
 * - run without script or console errors,
 * - link only to pages, files and anchors that exist,
 * - show no leaked values (`undefined`, `[object Object]`, `NaN`) or raw Markdown outside code samples,
 * - have exactly one h1, unique ids and loaded images,
 * - never scroll sideways on a phone.
 * Pages are visited one at a time in a single browser to keep memory low.
 */
import { afterAll, beforeAll, describe, expect, test, setDefaultTimeout } from 'bun:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { type Browser } from 'playwright-core';
import { BROWSER, collectGarbage, hydrated, launch, serve } from './serve';
import { SITE_BUILD, sitePages } from '../tools/browser';

// Starting a browser and the server can take more than the default 5 s on a busy CI machine.
setDefaultTimeout(30_000);

const ROUTES = sitePages();
let browser: Browser;
let server: ReturnType<typeof serve>;
beforeAll(async () => {
  server = serve(SITE_BUILD);
  browser = await launch();
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

/** A same-site path resolves to a prerendered page or a static file. */
const exists = (path: string) => {
  const p = decodeURIComponent(path).replace(/\/$/, '') || '/';
  return ROUTES.includes(p) || existsSync(join(SITE_BUILD, p)) || existsSync(join(SITE_BUILD, `${p}.html`));
};

interface Report { links: string[]; anchors: string[]; leaks: string[]; h1: number; dupIds: string[]; brokenImgs: string[]; overflow: number }

const VIEWPORTS = {
  desktop: { viewport: { width: 1280, height: 900 } },
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
} as const;

describe('site crawl', () => {
  test('found pages', () => expect(ROUTES.length).toBeGreaterThan(60));

  for (const [name, opts] of Object.entries(VIEWPORTS)) {
    test(`every page is sound (${name})`, async () => {
      const ctx = await browser.newContext(opts);
      const problems: string[] = [];
      let errors: string[] = [];
      const fresh = async () => {
        const tab = await ctx.newPage();
        tab.on('pageerror', (e) => errors.push(e.message));
        tab.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
        return tab;
      };
      let page = await fresh();
      for (const [n, route] of ROUTES.entries()) {
        if (n % 8 === 7) await collectGarbage(page as never);
        // Firefox and WebKit cannot be told to free memory: a new tab every forty pages keeps them under a memory cap.
        if (BROWSER !== 'chromium' && n % 40 === 39) { await page.close(); page = await fresh(); }
        // True once the page's start-up is through: a page that is left while it still loads its scripts reports them
        // as failed. False when it never gets there (a dropped script fetch stops SvelteKit's start-up).
        const visit = async () => {
          errors = [];
          await page.goto(`http://localhost:${server.port}${route}`, { waitUntil: 'load' });
          const started = await hydrated(page).then(() => true, () => false);
          await page.waitForTimeout(250);
          return started;
        };
        // A busy CI machine can drop one fetch of a script chunk that exists (SvelteKit loads the error page's chunk on
        // every start-up), after start-up or during it. Visit such a page once more: a chunk that is really missing or
        // broken fails again, and a page that does not start twice is reported with its errors.
        let started = await visit();
        if (!started || (errors.length && errors.every((e) => e.includes('Failed to fetch dynamically imported module')))) started = await visit();
        if (!started) { problems.push(`${route}: never started (${errors.join(' | ') || 'no error reported'})`); continue; }
        const r: Report = await page.evaluate(() => {
          const links = [...document.querySelectorAll<HTMLAnchorElement>('a[href]')]
            .filter((a) => a.origin === location.origin && !a.hasAttribute('download'))
            .map((a) => ({ path: a.pathname, hash: a.hash, same: a.pathname === location.pathname }));
          const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
          // Visible prose only: code samples, form fields and scripts may legitimately contain these tokens.
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
            acceptNode: (n) => n.parentElement?.closest('pre, code, pm-code-block, textarea, script, style, template, [hidden]')
              ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
          });
          const leaks: string[] = [];
          for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const t = n.textContent ?? '';
            const m = t.match(/\bundefined\b|\[object Object\]|\bNaN\b|\*\*\S|\{\{\s*\w+\s*\}\}/);
            if (m) leaks.push(t.trim().slice(0, 80));
          }
          return {
            links: links.filter((l) => !l.same).map((l) => l.path),
            anchors: links.filter((l) => l.same && l.hash.length > 1 && !document.getElementById(decodeURIComponent(l.hash.slice(1)))).map((l) => l.hash),
            leaks,
            h1: document.querySelectorAll('h1').length,
            dupIds: [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))],
            brokenImgs: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src),
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          };
        });
        const add = (what: string, list: unknown[]) => { if (list.length) problems.push(`${route}: ${what}: ${[...new Set(list)].slice(0, 5).join(', ')}`); };
        add('errors', errors);
        add('broken links', r.links.filter((l) => !exists(l)));
        add('missing anchors', r.anchors);
        // The changelog quotes such text when it describes a fix.
        if (route !== '/docs/changelog') add('leaked text', r.leaks);
        add('duplicate ids', r.dupIds);
        add('broken images', r.brokenImgs);
        if (r.h1 !== 1) problems.push(`${route}: ${r.h1} h1 elements`);
        if (name === 'phone' && r.overflow > 1) problems.push(`${route}: scrolls sideways by ${r.overflow}px`);
      }
      await ctx.close();
      expect(problems).toEqual([]);
    }, 600_000);
  }
});
