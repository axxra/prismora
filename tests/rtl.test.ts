/**
 * Right-to-left: every page template with dir="rtl" must mirror (sidebar on the right, text starting at the right)
 * and must not scroll sideways, on a desktop and on a phone. Components use logical properties, so this catches
 * any physical left/right that slipped into a component or template.
 */
import { afterAll, beforeAll, describe, expect, test, setDefaultTimeout } from 'bun:test';
import { type Browser } from 'playwright-core';
import { PATTERNS } from '../packages/elements/src/patterns';
import { collectGarbage, serve, launch } from './serve';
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
