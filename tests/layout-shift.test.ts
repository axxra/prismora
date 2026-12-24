/**
 * A page stays where it was when its elements start. A visitor reads the page before the script is there: an element
 * with a height of its own holds it from its own attributes until then (css/src/held.css), so nothing under it jumps.
 *
 * Every page template, as a server sends it, on a phone and on a desktop, and those of an app on a tablet, where the
 * sidebar is a rail: the script is started after the page was painted, and the browser's own measure of what moved
 * (cumulative layout shift) stays far inside the range it calls good (0.1). What still moves is data that the script
 * brings: a table with fewer rows than its page holds. Chrome alone measures it. That each element has its height before
 * the script: tests/basics.test.ts.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import type { Browser, Page } from 'playwright-core';
import { PATTERNS } from '../packages/elements/src/patterns';
import { elementsDefined, launch, rendering, updated } from './serve';
import { templatePage } from './template-page';

setDefaultTimeout(60_000);
let browser: Browser;
let site: Awaited<ReturnType<typeof templatePage>>;
beforeAll(async () => {
  site = await templatePage();
  browser = await launch();
}, 60_000);
afterAll(async () => { await browser?.close(); site?.stop(); });

/** What moved, and how far, as Chrome reports it. */
interface Shift extends PerformanceEntry { value: number; sources: { node: Node | null }[] }
declare global { interface Window { moved: { value: number; what: string }[] } }

/** Starts the elements of a page that has been painted. */
async function start(page: Page): Promise<void> {
  await rendering(page, 2);
  await page.evaluate(() => import('/templates-entry.js' as string));
  await elementsDefined(page);
  await updated(page);
  await rendering(page, 4);
}

/** Chrome calls 0.1 good. A table holds the room of a whole page of rows, and this one has five of its ten. */
const MOST: Record<string, number> = { 'api-keys': 0.08 };

describe('a page that was painted before its script', () => {
  for (const width of [390, 768, 1280]) {
    const touch = width < 1024;
    test.each(PATTERNS.filter(({ app }) => width !== 768 || app).map(({ id }) => id))(`%s stays where it is at ${width}px`, async (id) => {
      const context = await browser.newContext({ viewport: { width, height: 844 }, isMobile: touch, hasTouch: touch });
      try {
        const page = await context.newPage();
        await page.addInitScript(() => {
          window.moved = [];
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              const { value, sources } = entry as Shift;
              window.moved.push({ value, what: sources.map(({ node }) => node instanceof Element ? `${node.localName}.${node.className}` : node?.nodeName).join(', ') });
            }
          }).observe({ type: 'layout-shift', buffered: true });
        });
        await page.goto(site.drawn(id));
        await start(page);
        const moved = await page.evaluate(() => window.moved);
        expect(moved.reduce((sum, { value }) => sum + value, 0), JSON.stringify(moved)).toBeLessThanOrEqual(MOST[id] ?? 0.06);
      } finally { await context.close(); }
    });
  }
});

test.each([false, true])('a text area has the height of its lines before its script, at every size (touch screen: %p)', async (touch) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  await page.goto(site.drawn('contact'));
  const lines = ['', 'rows="2"', 'rows="8"', 'rows="8" max-rows="3"'];
  await page.evaluate((fields) => document.body.insertAdjacentHTML('beforeend', `<div id="areas">${fields}</div>`),
    ['', 'size="sm"', 'size="lg"'].flatMap((size) => lines.map((rows) => `<pm-textarea label="Text" ${size} ${rows}></pm-textarea>`)).join(''));
  const heights = () => page.evaluate(() => [...document.querySelectorAll('#areas pm-textarea')].map((el) => [`${el.getAttribute('size')} ${el.getAttribute('rows')}`, el.getBoundingClientRect().height] as const));
  const before = await heights();
  await start(page);
  const after = await heights();
  expect(after.flatMap(([what, height], i) => (Math.abs(height - before[i]![1]) > 2 ? [`${what}: ${before[i]![1]} before, ${height} after`] : []))).toEqual([]);
  await context.close();
});

test('a split view lays its two panes out by its own attributes before its script', async () => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  await page.goto(site.drawn('contact'));
  await page.evaluate(() => {
    const panes = '<p slot="start">One</p><p slot="end">Two</p>';
    document.body.insertAdjacentHTML('beforeend', `<style>pm-splitter { inline-size: 40rem; block-size: 10rem } pm-splitter > p { margin: 0 }</style>
      <pm-splitter label="Sides" position="30">${panes}</pm-splitter><pm-splitter label="Rows" orientation="vertical" position="70">${panes}</pm-splitter><pm-splitter label="No frame" flush>${panes}</pm-splitter>`);
  });
  const places = () => page.evaluate(() => [...document.querySelectorAll('pm-splitter')].flatMap((view) => {
    const box = view.getBoundingClientRect();
    return [...view.children].map((pane) => { const { left, top } = pane.getBoundingClientRect(); return [Math.round(left - box.left), Math.round(top - box.top)]; });
  }));
  const before = await places();
  expect(before[1]?.[0]).toBeGreaterThan(190);
  expect(before[3]?.[1]).toBeGreaterThan(110);
  await start(page);
  expect(await places()).toEqual(before);
  await page.close();
});
