/**
 * Motion everywhere, and none where it is not wanted. On the catalog of every element and the docs site:
 * - at the default motion every interactive part changes state with a transition (colours, a press, a ring);
 * - what moves is transforms and opacity, plus the sizes and offsets that are meant to move (a region opening to its
 *   height, an indicator sliding to the chosen tab); never `all`, and never a margin, a padding or a width that
 *   would lay the page out again on every frame;
 * - where motion is reduced (the visitor's setting, `data-motion="reduced"`, or a duration scale of 0) nothing moves:
 *   every transition of a transform, an offset or a size takes no time, and only fades and colour changes remain;
 * - each overlay enters with a fade and, at the default motion, a movement; reduced, with the fade alone.
 * A failure names the part (its tag, classes and host) and the page.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, BrowserContext, Page } from 'playwright-core';
import { launch, serve } from './serve';
import { SITE_BUILD } from '../tools/browser';

setDefaultTimeout(240_000);

const PAGES: [server: 'site' | 'repo', path: string][] = [
  ['repo', '/playgrounds/html/elements.html'], ['repo', '/playgrounds/html/index.html'],
  ['site', '/'], ['site', '/docs'], ['site', '/components/tabs'], ['site', '/components/segmented'],
];

/** What may transition: colours and the focus ring (state), transforms and opacity, and the sizes meant to move. */
const ALLOWED = [
  'color', 'background-color', 'border-color', 'border-top-color', 'border-bottom-color', 'border-left-color', 'border-right-color',
  'box-shadow', 'outline-color', 'outline-offset', 'text-decoration-color', 'fill', 'stroke', 'backdrop-filter', 'filter',
  'opacity', 'visibility', 'display', 'overlay', 'content-visibility',
  'transform', 'translate', 'scale', 'rotate', 'stroke-dashoffset', 'stroke-dasharray', 'background-position',
  // Sizes and offsets that are meant to move: a region opening, an indicator, a bar filling, a sheet or a stack.
  'block-size', 'inline-size', 'grid-template-rows', 'inset', 'inset-inline-start', 'inset-inline-end', 'inset-block-start',
  'inset-block-end', 'top', 'left', 'right', 'bottom',
];
/** What moves: none of it may take time where motion is reduced. */
const MOVING = ['transform', 'translate', 'scale', 'rotate', 'block-size', 'inline-size', 'grid-template-rows', 'inset', 'inset-inline-start',
  'inset-inline-end', 'inset-block-start', 'inset-block-end', 'top', 'left', 'right', 'bottom', 'stroke-dashoffset'];

interface Seen { where: string; interactive: boolean; transitions: [property: string, ms: number][] }

/** Every element of the page, shadow roots included, with its transitions (in the page). */
function collect(): Seen[] {
  const INTERACTIVE = 'button, a[href], summary, select, textarea, input:not([type="hidden"]), [role="button"], [role="tab"], [role="radio"], [role="checkbox"], [role="switch"], [role^="menuitem"], [role="option"]';
  const out: Seen[] = [];
  const ms = (t: string) => t.split(',').map((d) => { const n = Number.parseFloat(d); return d.trim().endsWith('ms') ? n : n * 1000; });
  const walk = (root: Document | ShadowRoot, host: string) => {
    for (const el of root.querySelectorAll<HTMLElement>('*')) {
      if (el.shadowRoot) walk(el.shadowRoot, el.localName);
      if (el.closest('[data-specimen], .pm-visually-hidden, [inert]')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const props = cs.transitionProperty.split(',').map((p) => p.trim());
      const durs = ms(cs.transitionDuration);
      const transitions: [string, number][] = props.map((p, i) => [p, durs[i % durs.length] ?? 0]);
      const r = el.getBoundingClientRect();
      // A host draws its state in its shadow root, and an input laid over a label (opacity 0) shows it on the label.
      const drawnInside = !!el.shadowRoot && [...el.shadowRoot.querySelectorAll('*')].some((n) => getComputedStyle(n).transitionDuration.split(',').some((d) => Number.parseFloat(d) > 0));
      const drawnOutside = cs.opacity === '0' && !!el.parentElement && getComputedStyle(el.parentElement).transitionDuration.split(',').some((d) => Number.parseFloat(d) > 0);
      const interactive = el.matches(INTERACTIVE) && r.width > 0 && r.height > 0 && !el.matches(':disabled, [aria-disabled="true"]')
        && cs.pointerEvents !== 'none' && !el.matches('input[type="range"], input[type="color"], input[type="file"], [contenteditable]')
        && !drawnInside && !drawnOutside;
      const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((c) => `.${c}`).join('') : '';
      out.push({ where: `${el.localName}${cls}${host ? ` in ${host}` : ''}`, interactive, transitions });
    }
  };
  walk(document, '');
  return out;
}

let browser: Browser;
let site: ReturnType<typeof serve>;
let repo: ReturnType<typeof serve>;
const contexts: BrowserContext[] = [];

beforeAll(async () => {
  site = serve(SITE_BUILD);
  repo = serve(join(import.meta.dir, '..'));
  browser = await launch();
}, 60_000);
afterAll(async () => { for (const c of contexts) await c.close(); await browser?.close(); site?.stop(true); repo?.stop(true); });

async function open(reducedMotion: 'reduce' | 'no-preference'): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion });
  contexts.push(ctx);
  return ctx.newPage();
}

async function visit(page: Page, server: 'site' | 'repo', path: string, root: { attr?: [string, string]; style?: Record<string, string> } = {}) {
  const port = (server === 'site' ? site : repo).port;
  await page.goto(`http://localhost:${port}${path}`, { waitUntil: 'load' });
  await page.evaluate(({ attr, style }) => {
    if (attr) document.documentElement.setAttribute(attr[0], attr[1]);
    for (const [k, v] of Object.entries(style ?? {})) document.documentElement.style.setProperty(k, v);
  }, root);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return page.evaluate(collect);
}

describe('motion', () => {
  test('at the default motion every interactive part transitions, and only what may move', async () => {
    const page = await open('no-preference');
    const still: string[] = [];
    const wrong: string[] = [];
    for (const [server, path] of PAGES) {
      for (const s of await visit(page, server, path)) {
        const timed = s.transitions.filter(([, ms]) => ms > 0);
        if (s.interactive && !timed.length) still.push(`${path}: ${s.where}`);
        for (const [p] of timed) if (!ALLOWED.includes(p) && !p.startsWith('--')) wrong.push(`${path}: ${s.where} transitions ${p}`);
      }
    }
    expect([...new Set(wrong)]).toEqual([]);
    expect([...new Set(still)]).toEqual([]);
  });

  for (const [name, reduced, root] of [
    ['the visitor asks for reduced motion', 'reduce', {}],
    ['data-motion="reduced"', 'no-preference', { attr: ['data-motion', 'reduced'] }],
    ['a duration scale of 0', 'no-preference', { style: { '--pm-motion-scale': '0' } }],
  ] as const) {
    test(`nothing moves where ${name}`, async () => {
      const page = await open(reduced);
      const moving: string[] = [];
      for (const [server, path] of PAGES) {
        for (const s of await visit(page, server, path, root as { attr?: [string, string]; style?: Record<string, string> })) {
          for (const [p, ms] of s.transitions) if (ms > 0 && MOVING.includes(p)) moving.push(`${path}: ${s.where} moves ${p} (${ms}ms)`);
        }
      }
      expect([...new Set(moving)]).toEqual([]);
    });
  }

  /** Open each kind of overlay and read what its opening animates. */
  async function overlays(page: Page) {
    return page.evaluate(async () => {
      const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
      type Opens = HTMLElement & { show?: () => unknown; hide?: () => unknown };
      const found: Record<string, string[]> = {};
      for (const sel of ['pm-popover', 'pm-menu', 'pm-drawer', 'pm-dialog', 'pm-command']) {
        const el = document.querySelector<Opens>(sel);
        if (!el) continue;
        for (const a of document.getAnimations()) a.finish();
        if (typeof el.show === 'function') el.show(); else el.showPopover();
        await frame();
        // Its own animations and those in its shadow roots, however deep (a command palette holds a dialog).
        const roots: (Document | ShadowRoot)[] = [];
        const add = (r: ShadowRoot | null) => { if (!r) return; roots.push(r); for (const n of r.querySelectorAll('*')) add(n.shadowRoot); };
        add(el.shadowRoot);
        const own = document.getAnimations().filter((a) => { const t = (a.effect as KeyframeEffect | null)?.target; return t instanceof Node && el.contains(t); });
        found[sel] = [...new Set([...own, ...roots.flatMap((r) => r.getAnimations())]
          .map((a) => (a as CSSTransition).transitionProperty).filter(Boolean))].sort();
        if (typeof el.hide === 'function') el.hide(); else el.hidePopover();
        await frame();
        for (const a of document.getAnimations()) a.finish();
        await frame();
      }
      return found;
    });
  }

  test('each overlay enters with a fade and a movement, and with the fade alone where motion is reduced', async () => {
    const full = await open('no-preference');
    await visit(full, 'repo', '/tests/fixtures/components.html');
    const moving = await overlays(full);
    const reduced = await open('reduce');
    await visit(reduced, 'repo', '/tests/fixtures/components.html');
    const fading = await overlays(reduced);
    expect(Object.keys(moving).length).toBeGreaterThanOrEqual(3);
    for (const [kind, props] of Object.entries(moving)) {
      expect(props, `${kind} fades in`).toContain('opacity');
      expect(props.some((p) => ['translate', 'scale', 'transform'].includes(p)), `${kind} moves in (${props.join(', ')})`).toBe(true);
    }
    for (const [kind, props] of Object.entries(fading)) {
      expect(props, `${kind} fades in`).toContain('opacity');
      expect(props.filter((p) => MOVING.includes(p)), `${kind} does not move`).toEqual([]);
    }
  });

  test('the indicator of tabs and of a segmented control slides to the chosen one', async () => {
    const page = await open('no-preference');
    await visit(page, 'repo', '/tests/fixtures/components.html');
    const slid = await page.evaluate(async () => {
      const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
      const out: Record<string, boolean> = {};
      const seg = document.querySelector<HTMLElement & { value?: string | undefined }>('pm-segmented');
      const segs = seg ? [...seg.querySelectorAll<HTMLElement & { value: string }>('pm-segment')] : [];
      const row = seg?.shadowRoot?.querySelector<HTMLElement>('.pm-segmented');
      if (seg && row && segs.length > 1) {
        const before = row.style.getPropertyValue('--_ind-x');
        seg.value = segs.find((s) => s.value !== seg.value)?.value;
        await frame();
        out.segmented = row.hasAttribute('data-indicator') && row.style.getPropertyValue('--_ind-x') !== before;
      }
      const tabs = document.querySelector<HTMLElement & { selected: number }>('pm-tabs');
      const list = tabs?.shadowRoot?.querySelector<HTMLElement>('.pm-tablist');
      if (tabs && list && tabs.querySelectorAll(':scope > pm-tab').length > 1) {
        const before = list.style.getPropertyValue('--_ind-x');
        // One that can be chosen: a number of a disabled tab waits until it can.
        tabs.selected = [...tabs.querySelectorAll(':scope > pm-tab')].findIndex((tab, i) => i !== tabs.selected && !tab.hasAttribute('disabled'));
        await frame();
        const ind = getComputedStyle(list, '::before');
        out.tabs = list.hasAttribute('data-indicator') && list.style.getPropertyValue('--_ind-x') !== before && ind.transitionProperty.includes('translate');
      }
      return out;
    });
    expect(slid).toEqual({ segmented: true, tabs: true });
  });
});
