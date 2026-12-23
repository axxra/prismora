/**
 * Right-to-left: every page template with dir="rtl" must mirror (sidebar on the right, text starting at the right)
 * and must not scroll sideways, on a desktop and on a phone. Components use logical properties, so this catches
 * any physical left/right that slipped into a component or template.
 */
import { afterAll, beforeAll, describe, expect, test, setDefaultTimeout } from 'bun:test';
import { type Browser } from 'playwright-core';
import { PATTERNS } from '../packages/elements/src/patterns';
import { join } from 'node:path';
import { DEMOS, openLooks } from './looks';
import { collectGarbage, launch, serve, until, updated } from './serve';
import { SITE_BUILD } from '../tools/browser';

// Starting a browser and the server can take more than the default 5 s on a busy CI machine.
setDefaultTimeout(30_000);

let browser: Browser;
let server: ReturnType<typeof serve>;
beforeAll(async () => {
  server = serve(SITE_BUILD);
  browser = await launch();
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

describe('right-to-left templates', () => {
  for (const [name, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]] as const) {
    test(`every template mirrors without sideways scroll (${name})`, async () => {
      const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', hasTouch: name === 'phone', isMobile: name === 'phone' });
      const page = await ctx.newPage();
      const problems: string[] = [];
      try {
        for (const [n, p] of PATTERNS.entries()) {
          await page.goto(`http://localhost:${server.port}/examples/${p.id}/preview?dir=rtl${name === 'phone' ? '&mobile=web' : ''}`);
          await page.waitForFunction(() => document.documentElement.dir === 'rtl' && [...document.querySelectorAll('*')].every((el) => !el.localName.startsWith('pm-') || customElements.get(el.localName)));
          await page.waitForTimeout(250);
          const r = await page.evaluate(() => {
            const d = document.documentElement;
            const h1 = document.querySelector('h1');
            const side = document.querySelector('.pm-app-side');
            const box = side?.getBoundingClientRect();
            // Elements whose box leaves the viewport on the inline axis (ignoring scroll containers and off-canvas drawers).
            const escaped = [...document.querySelectorAll('main *')].filter((el) => {
              const b = el.getBoundingClientRect();
              if (!b.width || !b.height) return false;
              if (el.closest('[popover], dialog, .pm-table-wrap, pm-table, pm-data-table, pm-carousel, pm-marquee, pm-tabs, pm-chat, .pm-scroll-area, .pm-scroll-x, pm-segmented, pm-steps, pm-kanban, [style*="overflow"]')) return false;
              return b.left < -1 || b.right > d.clientWidth + 1;
            }).slice(0, 3).map((el) => `${el.localName}${el.className && typeof el.className === 'string' ? `.${el.className.split(' ')[0]}` : ''}`);
            return {
              overflow: d.scrollWidth - d.clientWidth,
              h1Align: h1 ? getComputedStyle(h1).direction : 'rtl',
              sideRight: box && box.width > 0 && box.width < d.clientWidth / 2 ? box.left > d.clientWidth / 2 : null,
              escaped,
            };
          });
          if (r.overflow > 1) problems.push(`${p.id}: scrolls sideways by ${r.overflow}px`);
          if (r.h1Align !== 'rtl') problems.push(`${p.id}: heading is not right-to-left`);
          if (name === 'desktop' && r.sideRight === false) problems.push(`${p.id}: sidebar stayed on the left`);
          if (r.escaped.length) problems.push(`${p.id}: outside the viewport: ${r.escaped.join(', ')}`);
          if (n % 8 === 7) await collectGarbage(page as never);
        }
      } finally {
        await ctx.close();
      }
      expect(problems).toEqual([]);
    }, 240000);
  }
});

describe('right-to-left elements', () => {
  test('every part of every element is mirrored: its padding, its margins, its lines and its corners', async () => {
    const repo = serve(join(import.meta.dir, '..'));
    // All parts of all demos, by name, in the order they stand in the page.
    const parts = async (dir: 'ltr' | 'rtl') => {
      const { page } = await openLooks(browser, repo.port, DEMOS);
      await page.evaluate((dir) => { document.documentElement.dir = dir; }, dir);
      await updated(page);
      const read = () => page.evaluate(() => {
        const { looks } = window;
        const px = (value: string) => Math.round(parseFloat(value) * 10) / 10 || 0;
        const seen = new Map<string, number>();
        return looks.inside(document.body).filter((el) => !el.closest('svg, canvas')).map((el): [name: string, sides: Record<string, [left: number, right: number]>] => {
          const s = getComputedStyle(el);
          const name = looks.name(el);
          seen.set(name, (seen.get(name) ?? 0) + 1);
          return [`${name} (${seen.get(name)})`, {
            padding: [px(s.paddingLeft), px(s.paddingRight)], margin: [px(s.marginLeft), px(s.marginRight)], line: [px(s.borderLeftWidth), px(s.borderRightWidth)],
            'corner above': [px(s.borderTopLeftRadius), px(s.borderTopRightRadius)], 'corner below': [px(s.borderBottomLeftRadius), px(s.borderBottomRightRadius)],
          }];
        });
      });
      // What measures itself (a table, tabs that scroll) has done so once two readings are alike.
      let last = '';
      const drawn = await until(read, (now) => { const same = JSON.stringify(now) === last; last = JSON.stringify(now); return same; });
      await page.context().close();
      return new Map(drawn);
    };
    try {
      const [ltr, rtl] = [await parts('ltr'), await parts('rtl')];
      expect(ltr.size).toBeGreaterThan(2000);
      const wrong = new Set<string>();
      for (const [name, sides] of ltr) for (const [side, [left, right]] of Object.entries(sides)) {
        const now = rtl.get(name)?.[side];
        // The margin at the end is, in one browser, all the room that is left beside a narrow box.
        if (now && (Math.abs(now[1] - left) > 1 || (side !== 'margin' && Math.abs(now[0] - right) > 1))) wrong.add(`${name.replace(/ \(\d+\)$/, '')}: ${side} ${left} and ${right}, right to left ${now[0]} and ${now[1]}`);
      }
      expect([...wrong]).toEqual([]);
    } finally { repo.stop(true); }
  }, 120_000);

  test('a calling code has its plus before the digits, in the field and in the list of countries', async () => {
    const repo = serve(join(import.meta.dir, '..'));
    try {
      const { page } = await openLooks(browser, repo.port, '<pm-phone-input label="Phone" value="+442071234567" countries="GB,DE"></pm-phone-input>');
      await page.evaluate(() => { document.documentElement.dir = 'rtl'; });
      await page.locator('.pm-phone-country').click();
      await page.locator('.pm-option').first().waitFor();
      const codes = await page.evaluate(() => window.looks.all().filter((el) => !el.childElementCount && /^\+\d+$/.test(el.textContent!.trim())).map((el) => {
        const letters = [...el.childNodes].flatMap((node) => (node instanceof Text ? [...node.data].map((letter, i) => ({ node, letter, i })) : [])).filter(({ letter }) => letter.trim());
        return letters.map(({ node, letter, i }) => {
          const range = document.createRange();
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          return { letter, left: range.getBoundingClientRect().left };
        }).sort((a, b) => a.left - b.left).map(({ letter }) => letter).join('');
      }));
      expect(codes).toEqual(['+44', '+44', '+49']);
    } finally { repo.stop(true); }
  });
});
