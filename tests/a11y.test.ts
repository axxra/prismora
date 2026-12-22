/**
 * Accessibility: axe-core (WCAG 2.2 A/AA rules) on every prerendered site page, light and dark.
 * Pages are visited sequentially in one browser to keep memory low.
 */
import { afterAll, beforeAll, describe, expect, test, setDefaultTimeout } from 'bun:test';
import { join } from 'node:path';
import { type Browser } from 'playwright-core';
import { contrastRatio, parseColor } from '../packages/elements/src/color';
import { BROWSER, collectGarbage, hydrated, launch, serve } from './serve';
import { SITE_BUILD, sitePages } from '../tools/browser';

// Starting a browser and the server can take more than the default 5 s on a busy CI machine.
setDefaultTimeout(30_000);

const BUILD = SITE_BUILD;
const AXE = await Bun.file(join(import.meta.dir, '../node_modules/axe-core/axe.min.js')).text();


let browser: Browser;
let server: ReturnType<typeof serve>;
beforeAll(async () => {
  server = serve(BUILD);
  browser = await launch();
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

const ROUTES = sitePages();

describe('axe', () => {
  test('found pages', () => expect(ROUTES.length).toBeGreaterThan(20));
  // The site's service worker answered a page's chunks with network errors now and then in long runs, and the page
  // never started (see launch() in serve.ts). The test server answers every request, also on the second visit.
  test('pages come from the test server, not from the site\'s service worker', async () => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const url = `http://localhost:${server.port}/`;
    await page.goto(url);
    await hydrated(page);
    // The page registers its worker on load; a worker that installs takes over the next visit.
    await page.evaluate(() => Promise.race([navigator.serviceWorker?.ready, new Promise((done) => setTimeout(done, 3_000))]));
    await page.goto(url);
    await hydrated(page);
    expect(await page.evaluate(() => !!navigator.serviceWorker?.controller)).toBe(false);
    await ctx.close();
  });
  for (const mode of ['light', 'dark'] as const) {
    test(`home badges keep their contrast during scroll (${mode})`, async () => {
      const page = await browser.newPage({ colorScheme: mode, reducedMotion: 'no-preference' });
      try {
        await page.goto(`http://localhost:${server.port}/`);
        await hydrated(page);
        const cards = page.locator('.surfaces .pm-card');
        // Pause partway through entry. In reduced motion and after entry, fades have no effect.
        await cards.first().evaluate(async (card) => {
          await document.fonts.ready;
          const box = card.getBoundingClientRect();
          scrollBy({ top: box.top - innerHeight + box.height / 5, behavior: 'instant' });
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        });
        const badges = await cards.locator('.pm-badge').evaluateAll((nodes) => nodes.map((badge) => {
          const { color, backgroundColor } = getComputedStyle(badge);
          let opacity = 1;
          for (let el: Element | null = badge; el; el = el.parentElement) opacity *= Number(getComputedStyle(el).opacity);
          return { color, backgroundColor, opacity };
        }));
        expect(badges.length).toBeGreaterThan(0);
        for (const { color, backgroundColor, opacity } of badges) {
          // A translucent ancestor can blend even a passing token pair into the page background.
          expect(opacity).toBe(1);
          expect(contrastRatio(parseColor(color), parseColor(backgroundColor))).toBeGreaterThanOrEqual(4.5);
        }
      } finally { await page.close(); }
    });
    test(`all pages pass (${mode})`, async () => {
      const ctx = await browser.newContext({ colorScheme: mode, reducedMotion: 'reduce' });
      let page = await ctx.newPage();
      const failures: string[] = [];
      for (const [n, route] of ROUTES.entries()) {
        if (n % 8 === 7) await collectGarbage(page as never);
        // Firefox and WebKit cannot be told to free memory: a new tab every forty pages keeps them under a memory cap.
        if (BROWSER !== 'chromium' && n % 40 === 39) { await page.close(); page = await ctx.newPage(); }
        await page.goto(`http://localhost:${server.port}${route}`);
        // Until its start-up is through: leaving a page that still loads its scripts interrupts the next one.
        await hydrated(page);
        await page.waitForTimeout(250);
        await page.addScriptTag({ content: AXE });
        const v = await page.evaluate(async () => {
          // @ts-expect-error injected
          const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
          // Known axe false positive: an expanded <pm-tree-item> is named by its own label (WAI-ARIA tree pattern),
          // but axe counts the nested child items' text as the parent's "visible text". Exempt only that rule on tree items.
          type V = { id: string; impact: string; nodes: { target: string[]; failureSummary: string }[] };
          // Frozen (sticky) data-table columns cover header buttons of columns scrolled underneath them; scrolling the
          // table (or moving focus, which scrolls the cell into view) reveals them. Exempt only "partially obscured"
          // target-size results inside pm-data-table; undersized targets still fail.
          const frozen = (n: V['nodes'][number]) => String(n.target[0]).startsWith('pm-data-table,') && /partially obscured/.test(n.failureSummary);
          // Same rule: a labelled button whose only content is a <pm-avatar> (role="img", named after the person) shows
          // initials as part of an image, whose children are presentational in ARIA; axe reads them as a text label.
          // Exempt only buttons with no text outside the avatar.
          const avatarOnly = (n: V['nodes'][number]) => {
            const el = document.querySelector(String(n.target[0]));
            if (!el?.querySelector(':scope > pm-avatar')) return false;
            const copy = el.cloneNode(true) as Element;
            copy.querySelectorAll('pm-avatar').forEach((a) => a.remove());
            return !copy.textContent?.trim();
          };
          const violations = (r.violations as V[]).map((x) => (x.id === 'label-content-name-mismatch'
            ? { ...x, nodes: x.nodes.filter((n) => !/pm-tree-item\b/.test(n.target[n.target.length - 1] ?? '') && !avatarOnly(n)) }
            : x.id === 'target-size' ? { ...x, nodes: x.nodes.filter((n) => !frozen(n)) } : x)).filter((x) => x.nodes.length);
          return violations.map((x: V) =>
            `${x.id} (${x.impact}) ×${x.nodes.length}: ${x.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')} — ${x.nodes[0]?.failureSummary?.split('\n').slice(1, 2).join(' ').trim()}`);
        });
        for (const f of v) failures.push(`${route}: ${f}`);
      }
      await ctx.close();
      expect(failures).toEqual([]);
    // Every page of the site, each waited for until it has started up: minutes in Chrome, longer in Firefox and WebKit.
    }, 1_500_000);
  }
});

describe('axe: kitchen sinks (all surfaces)', () => {
  for (const file of ['index.html', 'elements.html']) {
    for (const mode of ['light', 'dark'] as const) {
      test(`${file} (${mode})`, async () => {
        const repo = serve(join(import.meta.dir, '..'));
        const ctx = await browser.newContext({ colorScheme: mode, reducedMotion: 'reduce' });
        const page = await ctx.newPage();
        try {
          await page.goto(`http://localhost:${repo.port}/playgrounds/html/${file}`);
          await page.waitForTimeout(600);
          await page.addScriptTag({ content: AXE });
          const v = await page.evaluate(async () => {
            // @ts-expect-error injected
            const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } });
            return r.violations.map((x: { id: string; nodes: { target: string[]; failureSummary: string }[] }) =>
              `${x.id} ×${x.nodes.length}: ${x.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')} — ${x.nodes[0]?.failureSummary?.split('\n').slice(1, 2).join(' ').trim()}`);
          });
          expect(v).toEqual([]);
        } finally {
          await ctx.close();
          repo.stop(true);
        }
      }, 60000);
    }
  }
});
