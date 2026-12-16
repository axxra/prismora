/**
 * Edge cases for every element of the component fixture, in a real browser: each parameter at its minimum and its
 * maximum, right to left, forced colours, reduced motion, long text, everything disabled, and the keyboard. Nothing
 * may scroll the page sideways, leave its parent's box, overlap the element beside it or clip its own text, and
 * every stop of the Tab key shows the focus ring. Phones are tests/mobile.test.ts and the templates' (this fixture
 * gives some elements a desktop width of their own).
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { PARAMS } from '../packages/elements/src/theme/params';
import { launch, serve } from './serve';

setDefaultTimeout(120_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

const URL = () => `http://localhost:${server.port}/tests/fixtures/components.html`;

async function open(options: Parameters<Browser['newContext']>[0] = {}): Promise<{ page: Page; errors: string[] }> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', ...options });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL());
  await page.waitForFunction(() => [...document.querySelectorAll('*')].every((el) => !el.localName.startsWith('pm-') || customElements.get(el.localName)));
  await page.evaluate(() => document.fonts.ready);
  return { page, errors };
}

/** What is wrong with the layout: sideways scroll, a box out of its parent, siblings on top of each other, clipped text. */
const problems = (page: Page) => page.evaluate(() => {
  const out: string[] = [];
  const doc = document.documentElement;
  if (doc.scrollWidth > doc.clientWidth + 1) out.push(`the page scrolls sideways by ${doc.scrollWidth - doc.clientWidth}px`);
  const shown = (el: Element) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.position !== 'fixed' && s.position !== 'absolute' && !el.closest('[popover], dialog');
  };
  const name = (el: Element) => `${el.localName}${el.id ? `#${el.id}` : ''}`;
  for (const section of document.querySelectorAll('main > section')) {
    const items = [...section.children].filter(shown);
    const box = section.getBoundingClientRect();
    for (const el of items) {
      const r = el.getBoundingClientRect();
      // A box may reach past its section by the negative margin it sets on purpose: a scroll area gives back outside
      // the room it keeps inside its edges for the focus rings of what is at them (--pm-ring-room).
      const cs = getComputedStyle(el);
      const bleedL = Math.max(0, -parseFloat(cs.marginLeft) || 0); const bleedR = Math.max(0, -parseFloat(cs.marginRight) || 0);
      if (r.left < box.left - 1 - bleedL || r.right > box.right + 1 + bleedR) out.push(`${name(el)} leaves its section (${Math.round(r.left - box.left)}, ${Math.round(r.right - box.right)})`);
    }
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const a = items[i]!.getBoundingClientRect(); const b = items[j]!.getBoundingClientRect();
      const x = Math.min(a.right, b.right) - Math.max(a.left, b.left); const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (x > 1 && y > 1) out.push(`${name(items[i]!)} overlaps ${name(items[j]!)} (${Math.round(x)}×${Math.round(y)})`);
    }
  }
  // Text cut off inside an element: a box that hides what overflows it, is wider inside than out, and does not end
  // the text with an ellipsis. Scrolling parts (a table, a carousel, a marquee) scroll on purpose.
  const walk = (root: Document | ShadowRoot, host: string) => {
    for (const el of root.querySelectorAll('*')) {
      if (el.shadowRoot) walk(el.shadowRoot, name(el));
      if (!(el instanceof HTMLElement) || !el.textContent?.trim() || el.closest('[popover], dialog')) continue;
      const s = getComputedStyle(el);
      // Text for screen readers only is a 1px box on purpose.
      if (!['hidden', 'clip'].includes(s.overflowX) || s.textOverflow === 'ellipsis' || el.clientWidth <= 1 || s.clipPath !== 'none' || s.clip !== 'auto') continue;
      if (el.scrollWidth > el.clientWidth + 1 && el.children.length === 0) out.push(`${host} ${name(el)}.${[...el.classList].join('.')} clips its text by ${el.scrollWidth - el.clientWidth}px`);
    }
  };
  walk(document, 'page');
  return out;
});

describe('edge cases', () => {
  test('every parameter at its minimum and at its maximum', async () => {
    const { page, errors } = await open();
    const usual = new Set(await problems(page));
    const found: string[] = [];
    for (const p of PARAMS) for (const value of [p.min, p.max]) {
      await page.evaluate(([token, v]) => { document.documentElement.removeAttribute('style'); document.documentElement.style.setProperty(token, v); }, [p.token, `${value}${p.unit}`] as const);
      for (const x of await problems(page)) if (!usual.has(x)) found.push(`${p.id} = ${value}${p.unit}: ${x}`);
    }
    expect(usual.size === 0 ? [] : [...usual]).toEqual([]);
    expect(found).toEqual([]);
    expect(errors).toEqual([]);
  });

  for (const [name, options, setup] of [
    ['right to left', {}, () => { document.documentElement.dir = 'rtl'; }],
    ['forced colours', { forcedColors: 'active' as const }, () => {}],
    ['motion not reduced', { reducedMotion: 'no-preference' as const }, () => {}],
  ] as const) {
    test(name, async () => {
      const { page, errors } = await open(options);
      await page.evaluate(setup);
      expect(await problems(page)).toEqual([]);
      expect(errors).toEqual([]);
    });
  }

  test('long text in labels, buttons, badges, tags and tabs', async () => {
    const { page, errors } = await open();
    await page.evaluate(() => {
      const long = 'A label much longer than anyone would plan for, written to see what wraps and what is cut';
      for (const el of document.querySelectorAll('[label]')) el.setAttribute('label', long);
      for (const el of document.querySelectorAll('pm-button, pm-badge, pm-tag, pm-tab')) if (!el.children.length && el.textContent?.trim()) el.textContent = long;
      return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    expect(await problems(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  // A grid or flex column stretches its children (justify-self: stretch). An element whose host grows with it must
  // keep what it pins to its corners (a status dot, a count, a close button) on its own visible box, not on the
  // stretched host: an avatar's status dot became a long ellipse at the far end of the column.
  test('stretched by its container, an element keeps its pinned parts on its own box', async () => {
    const { page, errors } = await open();
    const off = await page.evaluate(async () => {
      const out: string[] = [];
      const hosts = [...document.querySelectorAll('*')].filter((el): el is HTMLElement => el.localName.startsWith('pm-') && !!el.shadowRoot?.querySelector('[part~="base"]'));
      for (const el of hosts) {
        const cell = document.createElement('div');
        cell.style.cssText = 'display:grid;justify-items:stretch;align-items:stretch;inline-size:40rem;block-size:12rem';
        el.before(cell);
        cell.append(el);
      }
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      for (const el of hosts) {
        const base = el.shadowRoot!.querySelector('[part~="base"]')!.getBoundingClientRect();
        if (!base.width || !base.height) continue;
        for (const part of el.shadowRoot!.querySelectorAll<HTMLElement>('*')) {
          if (getComputedStyle(part).position !== 'absolute' || part.closest('[part~="base"]')) continue;
          const r = part.getBoundingClientRect();
          // Text for screen readers only (1 × 1, off the box by design) is not a pinned part.
          if (r.width <= 1 || r.height <= 1) continue;
          const apart = r.left > base.right + 2 || r.right < base.left - 2 || r.top > base.bottom + 2 || r.bottom < base.top - 2;
          const squashed = r.width > 4 * r.height && r.height < 12 && base.width < 4 * base.height;
          if (apart || squashed) out.push(`${el.localName} ${part.getAttribute('part') ?? part.className}: ${Math.round(r.width)}×${Math.round(r.height)} at ${Math.round(r.left - base.left)},${Math.round(r.top - base.top)} from a ${Math.round(base.width)}×${Math.round(base.height)} base`);
        }
      }
      return out;
    });
    expect(off).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('everything that can be disabled is, and is dimmed the same way', async () => {
    const { page, errors } = await open();
    const dims = await page.evaluate(async () => {
      const off = [...document.querySelectorAll('*')].filter((el) => el.localName.startsWith('pm-') && 'disabled' in el && 'formAssociated' in el.constructor && el.constructor.formAssociated === true);
      for (const el of off) el.setAttribute('disabled', '');
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      // The control inside each element that the recipe dims.
      const seen = new Set<string>();
      for (const el of off) {
        const inner = el.shadowRoot?.querySelector(':disabled, [aria-disabled="true"], [data-disabled]');
        if (inner) seen.add(`${el.localName} ${getComputedStyle(inner).opacity}`);
      }
      return [...seen];
    });
    const opacities = new Set(dims.map((d) => d.split(' ')[1]));
    expect(dims.length).toBeGreaterThan(10);
    expect([...opacities].filter((o) => o !== '0.55' && o !== '1'), dims.join('\n')).toEqual([]);
    expect(await problems(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('every stop of the Tab key shows the focus ring', async () => {
    const { page } = await open();
    const missing = new Set<string>();
    for (let i = 0; i < 120; i++) {
      await page.keyboard.press('Tab');
      const r = await page.evaluate(() => {
        let el: Element | null = document.activeElement;
        while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
        if (!el || el === document.body) return null;
        // The ring is on the element, or on a part around it (a field's box, a card around its link).
        const chain: Element[] = [];
        for (let x: Element | null = el, k = 0; x && k < 6; k++) {
          chain.push(x);
          const root = x.getRootNode();
          x = x.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
        }
        const ringed = chain.some((x) => { const s = getComputedStyle(x); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0; });
        const root = el.getRootNode();
        const host = root instanceof ShadowRoot ? root.host.localName : 'page';
        return ringed ? '' : `${host} ${el.localName}.${[...el.classList].join('.')}`;
      });
      if (r === null) break;
      if (r) missing.add(r);
    }
    expect([...missing]).toEqual([]);
  });
});
