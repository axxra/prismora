/**
 * Accessibility: axe-core (WCAG 2.2 A/AA rules) on every prerendered site page, light and dark.
 * Pages are visited sequentially in one browser to keep memory low.
 */
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { join } from 'node:path';
import { type Browser, chromium } from 'playwright-core';
import { SITE_BUILD, serve, sitePages } from './serve';

const BUILD = SITE_BUILD;
const AXE = await Bun.file(join(import.meta.dir, '../node_modules/axe-core/axe.min.js')).text();


let browser: Browser;
let server: ReturnType<typeof serve>;
beforeAll(async () => {
  server = serve(BUILD);
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome' });
});
afterAll(async () => { await browser?.close(); server?.stop(true); });

const ROUTES = sitePages();

describe('axe', () => {
  test('found pages', () => expect(ROUTES.length).toBeGreaterThan(20));
  for (const mode of ['light', 'dark'] as const) {
    test(`all pages pass (${mode})`, async () => {
      const ctx = await browser.newContext({ colorScheme: mode, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      const failures: string[] = [];
      for (const route of ROUTES) {
        await page.goto(`http://localhost:${server.port}${route}`);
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
          const violations = (r.violations as V[]).map((x) => (x.id === 'label-content-name-mismatch'
            ? { ...x, nodes: x.nodes.filter((n) => !/pm-tree-item\b/.test(n.target[n.target.length - 1] ?? '')) }
            : x.id === 'target-size' ? { ...x, nodes: x.nodes.filter((n) => !frozen(n)) } : x)).filter((x) => x.nodes.length);
          return violations.map((x: V) =>
            `${x.id} (${x.impact}) ×${x.nodes.length}: ${x.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')} — ${x.nodes[0]?.failureSummary?.split('\n').slice(1, 2).join(' ').trim()}`);
        });
        for (const f of v) failures.push(`${route}: ${f}`);
      }
      await ctx.close();
      expect(failures).toEqual([]);
    }, 240000);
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
