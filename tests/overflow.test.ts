/**
 * Nothing sticks out on a phone or a tablet (320, 360, 390 and 768 px wide, touch):
 * - the page never scrolls sideways (`scrollWidth > clientWidth`: a phone zooms out to the wider page, so not innerWidth);
 * - no box ends past the screen, or past a box that clips it (cut off), unless a box between them scrolls sideways on
 *   its own (wide tables, code, rows of chips: they are swiped);
 * - with a coarse pointer every control is at least 44 px each way, but a link in a line of text (WCAG 2.5.8's inline
 *   exception) and a control inside a box that scrolls sideways.
 * Every page of the built site (the component pages show every catalog demo, the theme page the generator), and the
 * docs layout under its worst case: contents whose heading is longer than a phone is wide, headings with their link.
 * The check reports itself: a 2000 px box put on the first page must be found.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { SITE_BUILD, sitePages } from '../tools/browser';
import { collectGarbage, elementsDefined, hydrated, launch, serve, settle, updated } from './serve';

setDefaultTimeout(30_000);
const WIDTHS = [320, 360, 390, 768] as const;
let browser: Browser;
let site: ReturnType<typeof serve>;
let repo: ReturnType<typeof serve>;
beforeAll(async () => {
  site = serve(SITE_BUILD);
  repo = serve(join(import.meta.dir, '..'));
  browser = await launch();
}, 60_000);
afterAll(async () => { await browser?.close(); site?.stop(true); repo?.stop(true); });

const phone = (width: number) => ({ viewport: { width, height: 800 }, hasTouch: true, isMobile: width < 768 });

/** Runs in the page: what sticks out, what is cut off, and (with a coarse pointer) what is too small to touch. */
const problems = (page: Page, selfTest = false) => page.evaluate((selfTest) => {
  if (selfTest) {
    const t = document.createElement('div');
    t.id = 'overflow-self-test'; t.style.cssText = 'inline-size: 2000px; block-size: 4px';
    (document.querySelector('main') ?? document.body).append(t);
  }
  // The layout viewport: a phone zooms out to show a page wider than the screen, which makes innerWidth that wider width.
  const vw = document.documentElement.clientWidth;
  const out: string[] = [];
  if (document.documentElement.scrollWidth > vw + 1) out.push(`the page scrolls sideways: ${document.documentElement.scrollWidth}px`);
  const name = (e: Element) => e.localName + (e.id ? `#${e.id}` : '') + (typeof e.className === 'string' && e.className.trim() ? `.${e.className.trim().split(/\s+/).slice(0, 2).join('.')}` : '');
  const up = (e: Element): Element | null => e.assignedSlot ?? e.parentElement ?? (e.parentNode instanceof ShadowRoot ? e.parentNode.host : null);
  /** The nearest box around it that scrolls sideways (its content is reached by a swipe) or clips it (cut off). */
  const around = (e: Element): { el: Element; scrolls: boolean } | undefined => {
    for (let x = up(e); x && x !== document.body; x = up(x)) {
      const o = getComputedStyle(x).overflowX;
      if (o === 'auto' || o === 'scroll') return { el: x, scrolls: true };
      if (o === 'hidden' || o === 'clip') return { el: x, scrolls: false };
    }
    return undefined;
  };
  /** Not there for a reader or a finger: hidden, inert or a picture's part, also from outside a shadow root. */
  const shut = (e: Element) => {
    for (let x: Element | null = e; x; x = up(x)) if (x.matches('[aria-hidden="true"], [inert], svg, canvas, [hidden], dialog:not([open]), details:not([open]) > :not(summary)')) return true;
    return false;
  };
  const all = (root: ParentNode): Element[] => [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.shadowRoot ? all(el.shadowRoot) : [])]);
  const coarse = matchMedia('(pointer: coarse)').matches;
  /** What a finger lands on at a point: the deepest element, through shadow roots. */
  const at = (x: number, y: number): Element | null => {
    let el = document.elementFromPoint(x, y);
    while (el?.shadowRoot) { const inner = el.shadowRoot.elementFromPoint(x, y); if (!inner || inner === el) break; el = inner; }
    return el;
  };
  const within = (hit: Element | null, e: Element) => {
    for (let x = hit; x; x = up(x)) if (x === e || (x instanceof HTMLLabelElement && x.control === e)) return true;
    return false;
  };
  /** A point under something that stays put on the screen (a floating button, a sticky bar): the page scrolls from under
   * it, so it does not count against what is below. */
  const covered = (hit: Element | null, e: Element) => {
    for (let x = hit; x; x = up(x)) if (/^(fixed|sticky)$/.test(getComputedStyle(x).position)) return !within(e, x);
    return false;
  };
  /** Its hit area is 44 px each way though its box is smaller (a target grown past its box, as a link's ::after does):
   * a finger 22 px off its centre, each way, still lands on it. Off screen points do not count against it. */
  const reaches = (e: Element, r: DOMRect, again = true): boolean => {
    const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
    if (again && (cy < 0 || cy > innerHeight)) { e.scrollIntoView({ block: 'center' }); return reaches(e, e.getBoundingClientRect(), false); }
    return [[cx - 21, cy], [cx + 21, cy], [cx, cy - 21], [cx, cy + 21]].every(([x, y]) => x! < 0 || x! > vw || y! < 0 || y! > innerHeight || within(at(x!, y!), e) || covered(at(x!, y!), e));
  };
  // What reaches furthest past the screen, the hidden and the 1 px boxes this check skips included: what makes the page
  // wider than the screen when nothing it checks is.
  const widest = () => document.documentElement.scrollWidth <= vw + 1 ? '' : `; widest: ${[...document.querySelectorAll('body *')]
    .map((x) => [x, x.getBoundingClientRect()] as const).filter(([, b]) => b.right > vw + 1).sort((a, b) => b[1].right - a[1].right).slice(0, 3)
    .map(([x, b]) => { const s = getComputedStyle(x); return `${name(x)} ${Math.round(b.left)}..${Math.round(b.right)} ${s.position} ${s.display} ${s.visibility}`; }).join(', ')}`;
  for (const e of all(document.body)) {
    const r = e.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) continue;
    const cs = getComputedStyle(e);
    if (cs.position === 'fixed' || cs.visibility === 'hidden' || cs.pointerEvents === 'none' || shut(e)) continue;
    const c = around(e);
    // Boxes that cut what is in them on purpose: text only for screen readers (a box of 1 px), a picture cropped to
    // its frame, a band that moves its content in and out at its edges (the element's and the plain CSS one).
    const meant = c && (c.el.getBoundingClientRect().width <= 1 || c.el.matches('.pm-card-media, .pm-marquee-view, .pm-marquee'));
    if (!c?.scrolls && !meant) {
      const box = c ? c.el.getBoundingClientRect() : { left: 0, right: vw };
      // Inside a box that scrolls further out (a wide table's header cell), the screen's edge is not its edge.
      let swiped = false;
      for (let a = c && around(c.el); a && !swiped; a = around(a.el)) swiped = a.scrolls;
      if (r.right > (swiped ? box.right : Math.min(box.right, vw)) + 1 || r.left < (swiped ? box.left : Math.max(box.left, 0)) - 1) {
        out.push(`${name(e)} [${Math.round(r.left)}..${Math.round(r.right)}] ${c ? `cut off by ${name(c.el)}` : `past the screen (layout ${vw}, inner ${innerWidth}, visual ${Math.round(visualViewport?.width ?? 0)}, page ${document.documentElement.scrollWidth}${widest()})`}`);
      }
    }
    // Too small to touch: a control (not a link in a line of text, not one in a row that is swiped).
    if (coarse && !c?.scrolls && e.matches('a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="tab"], [role="menuitem"], [role="option"], [role="checkbox"], [role="radio"], [role="switch"]')) {
      // A link in a line of text (WCAG 2.5.8's inline exception): other text in the same line.
      const inline = e.localName === 'a' && cs.display === 'inline' && !!e.parentElement?.textContent?.replace(e.textContent ?? '', '').replace(/[\s·|,/–—-]/g, '');
      // A code's cells share the row a phone has; a press on any empty one starts at the first empty one, so the row
      // is the target.
      const cell = e.matches('.pm-pin-cell');
      // A field's own parts are pressed through its box: a check box through its label, an input through the field.
      const label = (e as HTMLInputElement).labels?.[0];
      const target = (label?.contains(e) ? label : null) ?? (e.matches('input, select, textarea') ? e.closest('.pm-input:not(input, select, textarea)') : null) ?? e;
      const t = target.getBoundingClientRect();
      // 42: a control drawn inside a field's 1 px border (a number's steppers) has the field's 44 less its border.
      if (!inline && !cell && (t.width < 42 || t.height < 42) && !reaches(target, t)) {
        const t2 = target.getBoundingClientRect();
        const lands = [[0, -21], [0, 21], [-21, 0], [21, 0]].map(([dx, dy]) => at(t2.left + t2.width / 2 + dx!, t2.top + t2.height / 2 + dy!)).filter((h) => h && !within(h, target) && !covered(h, target)).map((h) => name(h!));
        out.push(`${e.parentElement ? `${name(e.parentElement)} > ` : ''}${name(e)} ${Math.round(t.width)}×${Math.round(t.height)} is too small to touch${lands.length ? ` (a finger lands on ${[...new Set(lands)].join(', ')})` : ''}`);
      }
    }
  }
  return [...new Set(out)];
}, selfTest);

describe('nothing sticks out on a phone or a tablet', () => {
  const routes = sitePages();
  for (const width of WIDTHS) {
    test(`every page of the site at ${width}px`, async () => {
      const ctx = await browser.newContext(phone(width));
      const page = await ctx.newPage();
      const found: string[] = [];
      for (const [n, route] of routes.entries()) {
        if (n % 8 === 7) await collectGarbage(page as never);
        await page.goto(`http://localhost:${site.port}${route}`, { waitUntil: 'load' });
        await hydrated(page).catch(() => {});
        await updated(page); await settle(page);
        const self = n === 0 && width === WIDTHS[0];
        const got = await problems(page, self);
        if (self) {
          expect(got.some((p) => p.includes('overflow-self-test')), 'the check finds a 2000 px box').toBe(true);
          got.splice(0, got.length, ...got.filter((p) => !p.includes('overflow-self-test') && !p.startsWith('the page scrolls')));
        }
        found.push(...got.slice(0, 6).map((p) => `${route}: ${p}`));
      }
      await ctx.close();
      expect(found).toEqual([]);
    }, 600_000);
  }

  // A window resized in place, not only the phone widths above: the header must fit at every width between them.
  for (const [layout, touch] of [['native', false], ['web', false], ['native', true], ['web', true]] as const) {
    test(`the header fits at every width from 1024 down to 320 px, resized in place (${layout} phone layout, ${touch ? 'touch' : 'mouse'})`, async () => {
      const ctx = await browser.newContext({ viewport: { width: 1024, height: 600 }, hasTouch: touch, isMobile: touch });
      const page = await ctx.newPage();
      await page.goto(`http://localhost:${site.port}/docs`, { waitUntil: 'load' });
      await hydrated(page).catch(() => {});
      await updated(page); await settle(page);
      await page.evaluate((m) => document.documentElement.setAttribute('mobile', m), layout);
      const found: string[] = [];
      for (let width = 1024; width >= 320; width -= 8) {
        await page.setViewportSize({ width, height: 600 });
        found.push(...await page.evaluate(() => new Promise<string[]>((done) => requestAnimationFrame(() => requestAnimationFrame(() => {
          const vw = document.documentElement.clientWidth;
          const past = [...document.querySelectorAll('.site-header *')].filter((e) => {
            const r = e.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && e.checkVisibility({ visibilityProperty: true }) && r.right > vw + 0.5;
          });
          const page = document.documentElement.scrollWidth > vw ? [`${vw}px: the page scrolls sideways (${document.documentElement.scrollWidth}px)`] : [];
          done([...page, ...past.slice(0, 3).map((e) => `${vw}px: ${e.localName}.${String(e.className).split(' ')[0]} ends at ${Math.round(e.getBoundingClientRect().right)}`)]);
        })))));
      }
      await ctx.close();
      expect(found).toEqual([]);
    }, 120_000);
  }

  /** A docs page at its worst: contents collapsed above the article with a heading wider than the phone, headings with
   * their link, in a page that clips sideways (as a site's main often does). */
  const docs = `<main style="overflow-x: clip"><div class="pm-docs" style="--pm-docs-top: 0px">
    <aside class="pm-docs-nav" aria-label="Docs"><a href="#a">A page</a></aside>
    <article class="pm-docs-main pm-prose">
      <h1>Security</h1>
      <h2 id="a"><a class="pm-anchor" href="#a" aria-label="Link to this section">#</a>Content-Security-Policy and the nonce of each response</h2>
      <p>Text of the section.</p>
      <h3 id="b"><a class="pm-anchor" href="#b" aria-label="Link to this section">#</a>Cookies</h3>
      <p>Text.</p>
    </article>
    <aside class="pm-docs-toc" aria-label="On this page"><pm-toc collapse="(width < 72rem)"><nav class="pm-toc" aria-label="On this page">
      <a href="#a" aria-current="location">Content-Security-Policy-Report-Only-and-the-nonce-of-each-response</a><a href="#b">Cookies</a>
    </nav></pm-toc></aside>
  </div></main>`;
  for (const width of WIDTHS) {
    test(`a docs page whose contents have a long heading, at ${width}px: the article stays on the screen, the heading links inside`, async () => {
      const ctx = await browser.newContext(phone(width));
      const page = await ctx.newPage();
      await page.goto(`http://localhost:${repo.port}/tests/fixtures/width.html`);
      await page.evaluate((html) => { document.body.innerHTML = html; }, docs);
      await elementsDefined(page);
      await updated(page); await settle(page);
      const r = await page.evaluate(() => ({
        article: document.querySelector('.pm-docs-main')!.getBoundingClientRect().right,
        anchors: [...document.querySelectorAll('.pm-anchor')].map((a) => [a.getBoundingClientRect().left, a.getBoundingClientRect().right]),
        vw: document.documentElement.clientWidth,
      }));
      expect(r.article).toBeLessThanOrEqual(r.vw);
      for (const [left, right] of r.anchors) { expect(left).toBeGreaterThanOrEqual(0); expect(right).toBeLessThanOrEqual(r.vw); }
      expect(await problems(page)).toEqual([]);
      await ctx.close();
    });
  }
});

/**
 * The page's header is drawn from the server as it will be: its elements hold their final size and text before they
 * start (a theme switch, the search button's shortcut), so nothing in it moves when the page's script runs. With
 * script off and on, every box in the header is where it is; with script on, no layout shift has a source in it.
 */
describe('the header does not move when the page starts', () => {
  const PAGES = ['/', '/docs/theming', '/components/button'];
  const boxes = (page: Page) => page.evaluate(() => {
    const header = document.querySelector('header')!;
    const path = (el: Element) => { const p: string[] = []; for (let e: Element | null = el; e && e !== header; e = e.parentElement) p.unshift(`${e.localName}:${[...(e.parentElement?.children ?? [])].indexOf(e)}`); return p.join('/'); };
    // The header's own boxes and the elements in it (not what an element draws inside itself once it has started).
    return Object.fromEntries([header, ...header.querySelectorAll('*')].filter((e) => {
      // Inside an element (its stand-in until it starts) or in what opens over the page: not the header's layout.
      for (let a = e.parentElement; a && a !== header; a = a.parentElement) if (a.localName.includes('-') || a.matches('[popover], dialog, template')) return false;
      return !e.closest('[hidden]') && e.getClientRects().length > 0;
    }).map((e) => { const r = e.getBoundingClientRect(); return [path(e), `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}×${Math.round(r.height)}`]; }));
  });
  for (const width of [390, 1280]) {
    for (const route of PAGES) {
      test(`${route} at ${width}px`, async () => {
        const off = await browser.newContext({ viewport: { width, height: 800 }, javaScriptEnabled: false, ...(width < 768 ? { hasTouch: true, isMobile: true } : {}) });
        const p1 = await off.newPage();
        await p1.goto(`http://localhost:${site.port}${route}`, { waitUntil: 'load' });
        const before = await boxes(p1);
        await off.close();
        const on = await browser.newContext({ viewport: { width, height: 800 }, ...(width < 768 ? { hasTouch: true, isMobile: true } : {}) });
        const p2 = await on.newPage();
        await p2.addInitScript(() => {
          const w = window as unknown as { __shifts: string[] };
          w.__shifts = [];
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries() as unknown as { value: number; sources?: { node?: Node | null }[] }[]) {
              for (const s of entry.sources ?? []) {
                const el = s.node instanceof Element ? s.node : s.node?.parentElement;
                if (el?.closest('header')) w.__shifts.push(`${el.localName}.${el.className} ${entry.value.toFixed(4)}`);
              }
            }
          }).observe({ type: 'layout-shift', buffered: true });
        });
        await p2.goto(`http://localhost:${site.port}${route}`, { waitUntil: 'load' });
        await hydrated(p2);
        await updated(p2); await settle(p2);
        const after = await boxes(p2);
        const moved = Object.entries(before).filter(([k, v]) => k in after && after[k] !== v).map(([k, v]) => `${k}: ${v} → ${after[k]}`);
        expect(moved).toEqual([]);
        expect(await p2.evaluate(() => (window as unknown as { __shifts: string[] }).__shifts)).toEqual([]);
        await on.close();
      });
    }
  }
});
