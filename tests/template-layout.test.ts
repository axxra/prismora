/**
 * How every page template lies on the screen, from a small phone to a wide desktop: no row of cards is left half empty,
 * no text is printed over another, runs out of its box or is cut where nothing shows the rest, nothing is wider than the
 * window, no column of a table is out of sight on a desktop, and every state of a page can be reached on the smallest
 * phone. The same with the longer words of another language and at the largest text size a visitor can choose. Its
 * headings, which are its outline for a screen reader, leave no level out, and its tables have a name. A link within a
 * page lands its target in view, and a footer ends the window under a short page. On a page the suite builds itself
 * (tests/template-page.ts).
 *
 * What a press opens: tests/template-presses.test.ts. That controls are large enough for a finger: tests/overflow.test.ts.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { PATTERNS } from '../packages/elements/src/patterns';
import { layoutProblems } from './layout-problems';
import { launch, updated } from './serve';
import { templatePage } from './template-page';

setDefaultTimeout(60_000);
let browser: Browser;
let site: Awaited<ReturnType<typeof templatePage>>;
beforeAll(async () => {
  site = await templatePage();
  browser = await launch();
}, 60_000);
afterAll(async () => { await browser?.close(); site?.stop(); });

/** From the smallest width that a page has to work at to a phone on its side. */
const PHONES = [320, 360, 390, 430, 480, 640] as const;
const SCREENS = [768, 900, 1024, 1180, 1280, 1440, 1600] as const;

const context = (width: number, height = 800) => browser.newContext({
  viewport: { width, height }, reducedMotion: 'reduce', ...(width < 768 ? { hasTouch: true, isMobile: true } : {}),
});
/** What is wrong with a template at some widths: "390: …". */
async function measure(page: Page, widths: readonly number[], height = 900): Promise<string[]> {
  const found: string[] = [];
  for (const width of widths) {
    await page.setViewportSize({ width, height });
    await updated(page);
    // A phone's `innerWidth` grows with what is too wide for it.
    const wider = (await page.evaluate(() => document.documentElement.scrollWidth)) - width;
    found.push(...[...await layoutProblems(page), ...(wider > 1 ? [`the page is ${wider}px wider than the window`] : [])].map((p) => `${width}: ${p}`));
  }
  return found;
}

/** Makes the words of a page forty per cent longer, as they are in another language: "Settings" is "Einstellungen". */
const lengthen = (page: Page) => page.evaluate(() => {
  const longer = (text: string) => text.replace(/\p{L}{4,}/gu, (word) => word + word.slice(-Math.ceil(word.length * 0.4)).toLowerCase());
  const texts: Node[] = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) if (!walk.currentNode.parentElement?.closest('script, style, template, code, pre')) texts.push(walk.currentNode);
  for (const text of texts) text.nodeValue = longer(text.nodeValue ?? '');
  for (const el of document.body.querySelectorAll('*')) {
    for (const name of ['heading', 'description', 'label', 'hint', 'placeholder']) {
      const text = el.getAttribute(name);
      if (text) el.setAttribute(name, longer(text));
    }
  }
});

/** What a screen reader misses: not one heading of level one, a heading two levels below the one before it, or a table without a name. */
async function outlineProblems(page: Page): Promise<string[]> {
  const read = await page.locator('body').ariaSnapshot();
  const headings = [...read.matchAll(/heading (".*?") \[level=(\d)\]/g)].map(([, name, level]) => ({ name, level: Number(level) }));
  const first = headings.filter((h) => h.level === 1).length;
  return [
    ...(first === 1 ? [] : [`${first} headings of level 1`]),
    ...(/- table:/.test(read) ? ['a table without a name'] : []),
    ...headings.flatMap((h, i) => (h.level > (headings[i - 1]?.level ?? 0) + 1 ? [`heading ${h.name} has level ${h.level} after level ${headings[i - 1]?.level ?? 0}`] : [])),
  ];
}

describe('every template lies well', () => {
  for (const [what, widths] of [['on phones', PHONES], ['on tablets and desktops', SCREENS]] as const) {
    for (const p of PATTERNS) {
      test(`${p.id} ${what}`, async () => {
        const ctx = await context(widths[0]);
        const page = await ctx.newPage();
        await page.goto(site.url(p.id));
        await page.waitForFunction(() => 'ready' in document.documentElement.dataset);
        const found = [...await measure(page, widths), ...await outlineProblems(page)];
        await ctx.close();
        expect(found).toEqual([]);
      });
    }
  }
});

describe('every template has room', () => {
  for (const p of PATTERNS) {
    test(`${p.id} for larger text and for longer words`, async () => {
      const ctx = await context(360);
      const page = await ctx.newPage();
      await page.goto(site.url(p.id));
      await page.waitForFunction(() => 'ready' in document.documentElement.dataset);
      await page.evaluate(() => { document.documentElement.dataset['textSize'] = 'xl'; });
      const found = (await measure(page, [360])).map((x) => `larger text, ${x}`);
      // The text size of a browser can be larger still: the page grows longer with it, not wider.
      await page.evaluate(() => { delete document.documentElement.dataset['textSize']; document.documentElement.style.fontSize = '26px'; });
      found.push(...(await measure(page, [390])).filter((x) => x.endsWith('wider than the window')).map((x) => `a browser's text of 26px, ${x}`));
      await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
      await lengthen(page);
      // Below 1280 px, where a table with longer words may scroll.
      found.push(...(await measure(page, [360, 1200])).map((x) => `longer words, ${x}`));
      await ctx.close();
      expect(found).toEqual([]);
    });
  }
});

test('a table shows every column on a small laptop', async () => {
  // In the font of the theme: a machine's own fonts are wider or narrower.
  const inter = readFileSync(Bun.resolveSync('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', join(import.meta.dir, '../packages/fonts'))).toString('base64');
  const ctx = await context(1024);
  const page = await ctx.newPage();
  const found: string[] = [];
  for (const { id } of PATTERNS.filter((p) => p.html.includes('<pm-data-table'))) {
    await page.goto(site.url(id));
    await page.waitForFunction(() => 'ready' in document.documentElement.dataset);
    await page.addStyleTag({ content: `@font-face { font-family: 'Inter Variable'; font-weight: 100 900; src: url(data:font/woff2;base64,${inter}); }` });
    await page.evaluate(() => document.fonts.load("16px 'Inter Variable'"));
    await updated(page);
    const wider = await page.locator('pm-data-table .pm-data-table-scroll').evaluateAll((all) => all.map((el) => el.scrollWidth - el.clientWidth));
    expect(wider.length, id).toBeGreaterThan(0);
    if (wider.some((px) => px > 1)) found.push(`${id}: ${wider.join(', ')}px`);
  }
  await ctx.close();
  expect(found).toEqual([]);
});

test('tracking: the number and the button that copies it stand on one line on a phone', async () => {
  const ctx = await context(360);
  const page = await ctx.newPage();
  await page.goto(site.url('tracking'));
  await page.waitForFunction(() => 'ready' in document.documentElement.dataset);
  for (const width of [320, 360, 390, 430]) {
    await page.setViewportSize({ width, height: 800 });
    await updated(page);
    expect(await page.getByRole('button', { name: 'Copy the tracking number' }).evaluate((button) => {
      const host = button.getRootNode() instanceof ShadowRoot ? (button.getRootNode() as ShadowRoot).host : button;
      const number = host.previousElementSibling!.getBoundingClientRect(), box = host.getBoundingClientRect();
      return box.top < number.bottom && box.bottom > number.top;
    }), `${width}px`).toBe(true);
  }
  await ctx.close();
});

describe('every state of a template on the smallest phone', () => {
  for (const p of PATTERNS.filter((x) => x.states?.length)) {
    test(p.id, async () => {
      const ctx = await context(360, 640);
      const page = await ctx.newPage();
      const found: string[] = [];
      for (const state of p.states ?? []) {
        await page.goto(site.url(p.id, `state=${state}`));
        await page.waitForFunction(() => 'ready' in document.documentElement.dataset);
        await updated(page);
        found.push(...[...await layoutProblems(page), ...await outlineProblems(page)].map((x) => `${state}: ${x}`));
      }
      await ctx.close();
      expect(found).toEqual([]);
    });
  }
});

describe('a page with a header and a footer', () => {
  test('ends with its footer at the bottom of the window, however short it is', async () => {
    const page = await (await context(1440, 3000)).newPage();
    const above: string[] = [];
    for (const p of PATTERNS.filter((x) => x.html.includes('pm-site-footer'))) {
      for (const state of ['', ...p.states ?? []]) {
        await page.goto(site.url(p.id, state && `state=${state}`));
        await page.waitForFunction(() => 'ready' in document.documentElement.dataset);
        const gap = await page.evaluate(() => innerHeight - document.querySelector('.pm-site-footer')!.getBoundingClientRect().bottom);
        if (gap > 1) above.push(`${p.id} ${state}: ${Math.round(gap)} px`);
      }
    }
    await page.context().close();
    expect(above).toEqual([]);
  });

  test('lands what a link or a choice jumps to below what stays at the top', async () => {
    const wrong: string[] = [];
    for (const [width, height] of [[1280, 800], [390, 844]] as const) {
      const page = await (await context(width, height)).newPage();
      for (const p of PATTERNS.filter((x) => /<main[\s\S]*href="#|data-section=/.test(x.html))) {
        await page.goto(site.url(p.id));
        await page.waitForFunction(() => 'ready' in document.documentElement.dataset);
        const jumps = await page.evaluate(() => [...document.querySelectorAll('main [href^="#"], [data-ref="jump"] pm-segment')]
          .filter((el) => el.checkVisibility()).map((el) => el.getAttribute('href') ?? el.getAttribute('value') ?? ''));
        for (const jump of jumps) {
          await page.evaluate(() => scrollTo(0, 0));
          await page.locator(jump.startsWith('#') ? `main [href="${jump}"]` : `pm-segment[value="${jump}"]`).filter({ visible: true }).first().click();
          await updated(page);
          const under = await page.evaluate((to) => {
            const target = to.startsWith('#') ? document.getElementById(to.slice(1)) : document.querySelector(`[data-section="${to}"] h2`);
            if (!target) return 'there is no such part';
            const { top, bottom } = target.getBoundingClientRect();
            const bar = document.querySelector('.pm-site-header, pm-app-bar')!.getBoundingClientRect().bottom;
            return top < bar || bottom > innerHeight ? `at ${Math.round(top)} px, with the bar to ${Math.round(bar)} px` : '';
          }, jump);
          if (under) wrong.push(`${p.id} ${width}, ${jump}: ${under}`);
        }
      }
      await page.context().close();
    }
    expect(wrong).toEqual([]);
  });
});
