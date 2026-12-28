/**
 * Every part in every state (tests/states.ts) on the pages of the docs site, as they are built.
 */
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import type { Browser } from 'playwright-core';
import { SITE_BUILD, sitePages } from '../tools/browser';
import { addLooks } from './looks';
import { BROWSER, collectGarbage, hydrated, launch, serve } from './serve';
import { add, addStates, dress, faultsOf, nothing, together } from './states';

setDefaultTimeout(BROWSER === 'chromium' ? 240_000 : 900_000);
let browser: Browser;
let site: ReturnType<typeof serve>;
beforeAll(async () => { site = serve(SITE_BUILD); browser = await launch(); }, 60_000);
afterAll(async () => { await browser?.close(); site?.stop(true); });

test('every part in every state is right on every page of the site', async () => {
  // The preview pages are those of the templates, which are measured from their source (tests/states-motion.test.ts).
  const pages = sitePages(SITE_BUILD).filter((p) => !/^\/examples\/.+\/|preview/.test(p));
  // Chrome gives its memory back when it is asked. The others do with a context that closes, so each has eight pages, one after the other.
  const [many, atOnce] = BROWSER === 'chromium' ? [3, 3] : [Math.ceil(pages.length / 8), 1];
  const lots = Array.from({ length: many }, (_, k) => pages.filter((_, i) => i % many === k));
  const found = await together(lots.map((lot) => async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'no-preference' });
    const page = await context.newPage();
    await addLooks(page);
    const got = nothing();
    const seen: string[] = [];
    for (const [i, path] of lot.entries()) {
      if (i % 8 === 7) await collectGarbage(page);
      await page.goto(`http://localhost:${site.port}${path}`, { waitUntil: 'load' });
      await hydrated(page).catch(() => { /* A page without elements has nothing to wait for. */ });
      // What a page leaves undrawn until it is scrolled to or has the focus (content-visibility: auto) is laid out first.
      await page.addStyleTag({ content: '.cats, .icon-wall, .size-cards { content-visibility: visible !important; }' });
      await dress(page, {});
      await addStates(page);
      await add(page, got, seen, path, {});
    }
    await context.close();
    return got;
  }), atOnce);
  expect(found.flatMap((s) => faultsOf(s, 'site'))).toEqual([]);
  expect(pages.length).toBeGreaterThan(150);
  expect(found.reduce((n, s) => n + s.parts, 0)).toBeGreaterThan(800);
});
