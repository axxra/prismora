/**
 * Surfaces in a real browser: every component and every page template is opened on a surface and every element of
 * it (inside shadow roots too) is checked. Nothing may be painted with a fixed neutral colour or a fixed shadow:
 * that is what makes a sidebar or a table look the same on every surface. The app shell is checked on all five
 * surfaces, and text contrast is measured where the surface changes the colour under the text.
 *
 * How the check works: on the neumorphic surface everything is made of one base colour. The test sets that base to a
 * colour no theme has, so whatever is still painted in one of the theme's own neutral colours did not come from the
 * surface. packages/elements/test/theme/surface-contract.test.ts checks the same rule in the stylesheets themselves.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import { type Browser, type Page } from 'playwright-core';
import { CATALOG } from '../packages/elements/src/catalog';
import { PATTERNS } from '../packages/elements/src/patterns';
import { SURFACES, surfaceTokens } from '../packages/elements/src/theme/surfaces';
import { SITE_SURFACE, SITE_THEME } from '../apps/site/src/lib/themes';
import { buildThemeCss } from '../packages/elements/src/theme';
import { BROWSER, collectGarbage, elementsDefined, eventually, hydrated, launch, serve } from './serve';
import { SITE_BUILD } from '../tools/browser';

setDefaultTimeout(30_000);
const AXE = await Bun.file(join(import.meta.dir, '../node_modules/axe-core/axe.min.js')).text();
const COMPONENTS = CATALOG.filter((e) => !e.childOf).map((e) => e.tag.replace(/^pm-/, ''));

let browser: Browser;
let server: ReturnType<typeof serve>;
let base = '';
beforeAll(async () => {
  server = serve(SITE_BUILD);
  base = `http://localhost:${server.port}`;
  browser = await launch();
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

const ready = async (page: Page) => {
  // On a timeout, says which elements are not defined and why (failed requests, the page's errors).
  await elementsDefined(page);
  // Every element has drawn itself: a busy machine does not turn a missing shadow root into a failure.
  await page.evaluate(() => Promise.all([...document.querySelectorAll('*')].map((el) => (el as { updateComplete?: Promise<unknown> }).updateComplete)));
  await page.waitForTimeout(250);
};

/** Runs in the page: elements painted with one of the theme's fixed neutral colours or shadows, not with the surface. */
function fixedPaint(drawnOnly = false): string[] {
  const root = document.documentElement;
  root.style.setProperty('--pm-neu-base', 'rgb(1, 99, 3)');
  const probe = document.createElement('div');
  document.body.append(probe);
  const colours = new Map<string, string>();
  for (const name of ['canvas', 'surface', 'subtle', 'muted', 'raised', 'hover', 'active']) {
    probe.style.backgroundColor = `var(--pm-color-bg-${name})`;
    const value = getComputedStyle(probe).backgroundColor;
    if (!colours.has(value)) colours.set(value, `--pm-color-bg-${name}`);
  }
  probe.style.backgroundColor = '';
  // The shadows of the flat surface: a box that still has one of them was not given a shadow by this surface.
  probe.dataset.surface = 'flat';
  const shadows = new Map<string, string>();
  for (const n of [1, 2, 3, 4, 5]) {
    probe.style.boxShadow = `var(--pm-elevation-${n})`;
    shadows.set(getComputedStyle(probe).boxShadow, `--pm-elevation-${n}`);
  }
  probe.remove();
  const found = new Set<string>();
  const name = (el: Element, host: string) => `${host}${el.localName}${[...el.classList].slice(0, 2).map((c) => `.${c}`).join('')}`;
  const walk = (el: Element, host: string) => {
    // A part of the page with a surface of its own draws with that surface's tokens: not what is checked here.
    if (el !== root && (el.hasAttribute('data-surface') || el.hasAttribute('surface'))) return;
    if (!['style', 'script', 'template', 'link', 'svg'].includes(el.localName)) {
      const cs = getComputedStyle(el);
      // WebKit does not work out custom properties again inside what is not displayed: a hidden row still reports
      // the page colour from before the probe colour was set. There, only what is drawn is looked at.
      if (drawnOnly && cs.display === 'none') return;
      const colour = colours.get(cs.backgroundColor);
      if (colour) found.add(`${name(el, host)} background ${colour}`);
      // A tooltip is the inverse colour on every surface, its shadow with it; a stuck sticky header says "scrolled".
      const shadow = shadows.get(cs.boxShadow);
      if (shadow && !el.matches('.pm-tooltip, .pm-sticky-inner')) found.add(`${name(el, host)} shadow ${shadow}`);
      for (const child of el.children) walk(child, host);
    }
    if (el.shadowRoot) for (const child of el.shadowRoot.children) walk(child, `${el.localName} >> `);
  };
  walk(root, '');
  return [...found];
}

/**
 * Runs in the page: pieces of a component that keep their line but draw no shadow. On neumorphic everything is raised
 * or pressed in, so an outline button, a tag or a bordered panel with no shadow there looks like it skipped the surface.
 */
function flatOnNeumorphic(ticked: string): string[] {
  const found = new Set<string>();
  const ours = (el: Element) => el.localName.startsWith('pm-') || [...el.classList].some((c) => c.startsWith('pm-'));
  // Drawn as a line on every surface: a spinner is a ring.
  const lineByDesign = `.pm-spinner, ${ticked}`;
  const walk = (el: Element, host: string) => {
    if (['style', 'script', 'template', 'svg'].includes(el.localName)) return;
    if (el.hasAttribute('data-surface') || el.hasAttribute('surface')) return;
    const cs = getComputedStyle(el);
    // Not drawn at all (a native select laid invisibly over the button that shows it, as in pm-phone-input).
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return;
    const box = el.getBoundingClientRect();
    const lined = (['Top', 'Right', 'Bottom', 'Left'] as const).filter((side) =>
      parseFloat(cs[`border${side}Width`]) > 0 && cs[`border${side}Style`] !== 'none' && !/, 0\)$|transparent/.test(cs[`border${side}Color`])).length;
    // On a solid colour the surface leaves out the light and shade of a button: they are made for the page's ground.
    const flatHere = cs.getPropertyValue('--_flat') === 'none';
    if (lined >= 3 && cs.boxShadow === 'none' && !flatHere && box.width >= 14 && box.height >= 14 && ours(el)
      && !el.matches(`${lineByDesign}, :disabled, [aria-disabled="true"]`)) {
      found.add(`${host}${el.localName}${[...el.classList].slice(0, 2).map((c) => `.${c}`).join('')}`);
    }
    for (const child of el.children) walk(child, host);
    if (el.shadowRoot) for (const child of el.shadowRoot.children) walk(child, `${el.localName} >> `);
  };
  walk(document.querySelector('main') ?? document.body, '');
  return [...found];
}

/**
 * Runs in the page: pieces that take their shadow from the surface but keep the fixed hairline. On outline the
 * surface's line is strong and on glass it is a light edge, so such a piece stands out as the one that was missed.
 */
function lineOffSurface(): string[] {
  const probe = document.createElement('div');
  document.querySelector('main')?.append(probe) ?? document.body.append(probe);
  const read = (prop: 'borderTopColor' | 'boxShadow', value: string) => {
    if (prop === 'borderTopColor') { probe.style.border = `1px solid ${value}`; return getComputedStyle(probe).borderTopColor; }
    probe.style.boxShadow = value; return getComputedStyle(probe).boxShadow;
  };
  const fixed = read('borderTopColor', 'var(--pm-color-border)');
  const surface = read('borderTopColor', 'var(--pm-sf-border)');
  const shadows = new Set(['sf-shadow', 'sf-raise', 'sf-float-shadow', 'sf-region-shadow'].map((t) => read('boxShadow', `var(--pm-${t})`)));
  // A line-drawn piece (tag, key, toggle, step) keeps its own line: the line is the piece. Where its shadow is the
  // same as a raised piece's (neumorphic), raised pieces are checked on the other surfaces instead.
  for (const t of ['sf-line-raise', 'sf-line-press']) shadows.delete(read('boxShadow', `var(--pm-${t})`));
  probe.remove();
  shadows.delete('none');
  if (fixed === surface || !shadows.size) return [];
  const found = new Set<string>();
  const ours = (el: Element) => el.localName.startsWith('pm-') || [...el.classList].some((c) => c.startsWith('pm-'));
  const walk = (el: Element, host: string) => {
    if (['style', 'script', 'template', 'svg'].includes(el.localName)) return;
    if (el.hasAttribute('data-surface') || el.hasAttribute('surface')) return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none') return;
    const sides = (['Top', 'Right', 'Bottom', 'Left'] as const).filter((side) => parseFloat(cs[`border${side}Width`]) > 0 && cs[`border${side}Color`] === fixed).length;
    if (sides >= 3 && shadows.has(cs.boxShadow) && ours(el)) found.add(`${host}${el.localName}${[...el.classList].slice(0, 2).map((c) => `.${c}`).join('')}`);
    for (const child of el.children) walk(child, host);
    if (el.shadowRoot) for (const child of el.shadowRoot.children) walk(child, `${el.localName} >> `);
  };
  walk(document.querySelector('main') ?? document.body, '');
  return [...found];
}

/**
 * Runs in the page: filled, rounded pieces (a chip, a count, an avatar, a bubble, the current page) that draw no shadow
 * on neumorphic, where every piece is raised or pressed in.
 */
function filledFlatOnNeumorphic(ticked: string): string[] {
  const out = new Set<string>();
  const ours = (el: Element) => el.localName.startsWith('pm-') || [...el.classList].some((c) => c.startsWith('pm-'));
  const up = (el: Element) => el.parentElement ?? ((el.getRootNode() as ShadowRoot).host ?? null);
  const clear = (c: string) => /rgba\(0, 0, 0, 0\)|transparent/.test(c);
  const under = (el: Element | null): string => { for (; el; el = up(el)) { const c = getComputedStyle(el).backgroundColor; if (!clear(c)) return c; } return ''; };
  // A row highlight in a list, a label over a picture, and what cannot be used are flat by design, and so is a button on
  // a solid colour (--_flat, as in flatOnNeumorphic).
  const flatByDesign = `.pm-option, .pm-compare-tag, :disabled, [aria-disabled="true"], ${ticked}`;
  const walk = (el: Element, host: string) => {
    if (['style', 'script', 'template', 'svg', 'canvas', 'img'].includes(el.localName)) return;
    if (el.hasAttribute('data-surface') || el.hasAttribute('surface')) return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return;
    const r = el.getBoundingClientRect();
    const filled = !clear(cs.backgroundColor) && cs.backgroundColor !== under(up(el));
    if (filled && cs.boxShadow === 'none' && cs.borderTopLeftRadius !== '0px' && r.width >= 16 && r.height >= 16 && r.width < 600
      && ours(el) && !el.matches(flatByDesign) && cs.getPropertyValue('--_flat') !== 'none') out.add(`${host}${el.localName}${[...el.classList].slice(0, 2).map((c) => `.${c}`).join('')}`);
    for (const c of el.children) walk(c, host);
    if (el.shadowRoot) for (const c of el.shadowRoot.children) walk(c, `${el.localName} >> `);
  };
  walk(document.querySelector('main') ?? document.body, '');
  return [...out];
}

/** A box that is ticked is filled, and so small that a shadow in it would lie on its tick: flat on neumorphic by design. */
const TICKED = '.pm-checkbox:is(:checked, :indeterminate), .pm-radio:checked, .pm-tree-check:is([data-state="checked"], [data-state="mixed"])';

describe('surfaces', () => {
  test('found the components and the templates', () => {
    expect(COMPONENTS.length).toBeGreaterThan(90);
    expect(PATTERNS.length).toBeGreaterThan(30);
  });

  test('no component is painted around the surface', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1024, height: 700 }, reducedMotion: 'reduce' });
    let page = await ctx.newPage();
    const found: string[] = [];
    for (const [n, name] of COMPONENTS.entries()) {
      if (n % 25 === 24) { await page.close(); page = await ctx.newPage(); }
      await page.goto(`${base}/components/${name}/preview?mode=dark&surface=neumorphic`);
      await ready(page);
      for (const f of await page.evaluate(fixedPaint, BROWSER === 'webkit')) found.push(`${name}: ${f}`);
    }
    await ctx.close();
    expect(found).toEqual([]);
  }, 600_000);

  test('no component piece is left flat on neumorphic', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1024, height: 700 }, reducedMotion: 'reduce' });
    let page = await ctx.newPage();
    const found: string[] = [];
    for (const [n, name] of COMPONENTS.entries()) {
      if (n % 25 === 24) { await page.close(); page = await ctx.newPage(); }
      await page.goto(`${base}/components/${name}/preview?mode=dark&surface=neumorphic`);
      await ready(page);
      for (const f of await page.evaluate(flatOnNeumorphic, TICKED)) found.push(`${name}: ${f}`);
      for (const f of await page.evaluate(filledFlatOnNeumorphic, TICKED)) found.push(`${name}: ${f}`);
    }
    await ctx.close();
    expect(found).toEqual([]);
  }, 600_000);

  test('a piece the surface shadows is outlined by the surface, on every surface', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1024, height: 700 }, reducedMotion: 'reduce' });
    let page = await ctx.newPage();
    const found: string[] = [];
    let n = 0;
    for (const surface of SURFACES.filter((s) => s !== 'flat')) {
      for (const name of COMPONENTS) {
        if (n++ % 25 === 24) { await page.close(); page = await ctx.newPage(); }
        await page.goto(`${base}/components/${name}/preview?mode=light&surface=${surface}`);
        await ready(page);
        for (const f of await page.evaluate(lineOffSurface)) found.push(`${surface} ${name}: ${f}`);
      }
    }
    await ctx.close();
    expect(found).toEqual([]);
  }, 1_200_000);

  for (const [device, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]] as const) {
    test(`no template is painted around the surface (${device})`, async () => {
      const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', ...(device === 'phone' && BROWSER !== 'firefox' && { isMobile: true, hasTouch: true }) });
      let page = await ctx.newPage();
      const found: string[] = [];
      for (const [n, p] of PATTERNS.entries()) {
        if (n % 12 === 11) { await page.close(); page = await ctx.newPage(); }
        await page.goto(`${base}/examples/${p.id}/preview?mode=dark&surface=neumorphic${device === 'phone' ? '&mobile=native' : ''}`);
        await ready(page);
        for (const f of await page.evaluate(fixedPaint, BROWSER === 'webkit')) found.push(`${p.id}: ${f}`);
      }
      await ctx.close();
      expect(found).toEqual([]);
    }, 600_000);
  }

  test('the app shell is drawn by every surface: page, sidebar, app bar, cards, table', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const looks = new Set<string>();
    for (const surface of SURFACES) {
      for (const mode of ['light', 'dark']) {
        await page.goto(`${base}/examples/dashboard/preview?mode=${mode}&surface=${surface}`);
        await ready(page);
        const drawn = await page.evaluate(() => {
          const probe = document.createElement('div');
          document.body.append(probe);
          const token = (property: 'backgroundColor' | 'boxShadow' | 'backdropFilter', value: string) => {
            probe.style[property] = value;
            const computed = getComputedStyle(probe)[property];
            probe.style[property] = '';
            return computed;
          };
          const style = (el: Element | null | undefined) => {
            if (!el) throw new Error('The dashboard has no such part');
            const cs = getComputedStyle(el);
            return { background: cs.backgroundColor, shadow: cs.boxShadow, backdrop: cs.backdropFilter };
          };
          const out = {
            want: {
              page: token('backgroundColor', 'var(--pm-sf-page)'),
              region: { background: token('backgroundColor', 'var(--pm-sf-region-bg)'), shadow: token('boxShadow', 'var(--pm-sf-region-shadow)'), backdrop: token('backdropFilter', 'var(--pm-sf-region-backdrop)') },
              container: { background: token('backgroundColor', 'var(--pm-sf-bg)'), shadow: token('boxShadow', 'var(--pm-sf-shadow)'), backdrop: token('backdropFilter', 'var(--pm-sf-backdrop)') },
            },
            page: style(document.querySelector('pm-app')).background,
            side: style(document.querySelector('.pm-app-side')),
            bar: style(document.querySelector('pm-app-bar')?.shadowRoot?.querySelector('.pm-app-bar')),
            card: style(document.querySelector('.pm-app-content pm-card:not([surface])')?.shadowRoot?.querySelector('.pm-card')),
            table: style(document.querySelector('.pm-app-content .pm-table-wrap') ?? document.querySelector('.pm-app-content pm-data-table')?.shadowRoot?.querySelector('.pm-table-wrap')).background,
          };
          probe.remove();
          return out;
        });
        const at = `${surface} ${mode}`;
        expect(drawn.page, `${at}: page`).toBe(drawn.want.page);
        expect(drawn.side, `${at}: sidebar`).toEqual(drawn.want.region);
        expect(drawn.bar, `${at}: app bar`).toEqual(drawn.want.region);
        expect(drawn.card, `${at}: card`).toEqual(drawn.want.container);
        expect(drawn.table, `${at}: table`).toBe(drawn.want.container.background);
        if (mode === 'light') looks.add(JSON.stringify([drawn.page, drawn.side, drawn.card]));
      }
    }
    // Five surfaces, five different shells.
    expect(looks.size).toBe(SURFACES.length);
    await ctx.close();
  }, 120_000);

  test('joined pieces meet without shading each other: button group, avatar group, app bar beside the sidebar', async () => {
    /** Outer shadow layers that can be seen (inset ones and transparent ones do not shade a neighbour). */
    const outer = (shadow: string) => shadow === 'none' ? [] : shadow.split(/,(?![^(]*\))/).filter((l) => !/inset/.test(l) && !/(?:rgba?\([^)]*,\s*0\)|\/ 0\)|transparent)/.test(l));
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    for (const surface of ['neumorphic', 'flat'] as const) {
      await page.goto(`${base}/components/button-group/preview?mode=light&surface=${surface}`);
      await page.waitForFunction(() => !document.querySelector(':not(:defined)'));
      // The buttons let go of their own shadow as the group takes them in, which fades.
      await page.locator('pm-button-group pm-button').evaluateAll((all) => Promise.all(all.flatMap((b) => (b.shadowRoot?.getAnimations() ?? []).map((a) => a.finished))));
      const group = await page.locator('pm-button-group').first().evaluate((el) => ({
        base: getComputedStyle(el.shadowRoot!.querySelector('[part="base"]')!).boxShadow,
        buttons: [...el.querySelectorAll('pm-button')].map((b) => getComputedStyle(b.shadowRoot!.querySelector('.pm-button')!).boxShadow),
      }));
      await page.goto(`${base}/components/avatar-group/preview?mode=light&surface=${surface}`);
      await page.waitForFunction(() => !document.querySelector(':not(:defined)'));
      const avatars = await page.locator('pm-avatar-group').first().evaluate((el) => {
        const { filter, boxShadow } = getComputedStyle(el.shadowRoot!.querySelector('[part="base"]')!);
        return {
          filter, box: boxShadow,
          items: [...el.querySelectorAll('pm-avatar')].filter((a) => !(a as HTMLElement).hidden).map((a) => getComputedStyle(a.shadowRoot!.querySelector('.pm-avatar')!).boxShadow),
        };
      });
      if (surface === 'neumorphic') {
        // The group rises as one; nothing inside it throws a shadow on the next piece.
        expect(outer(group.base).length).toBeGreaterThan(0);
        expect(group.buttons.flatMap(outer)).toEqual([]);
        // By a filter, which follows the circles: the shadow of a box would show straight edges between them.
        expect(avatars.filter).toContain('drop-shadow');
        expect(avatars.box).toBe('none');
        // An avatar keeps only its ring (no blur): it separates, it does not shade.
        expect(avatars.items.flatMap(outer).filter((l) => !/0px 0px 0px 2px/.test(l))).toEqual([]);
      } else {
        // Elsewhere every piece keeps its own look.
        expect(outer(group.base)).toEqual([]);
      }
    }
    // The app bar's shadow stops at its sides, so it does not fall on the sidebar beside it.
    await page.goto(`${base}/examples/dashboard/preview?mode=light&surface=neumorphic`);
    await page.waitForFunction(() => !document.querySelector(':not(:defined)'));
    const bar = await page.locator('pm-app-bar').first().evaluate((el) => getComputedStyle(el.shadowRoot!.querySelector('[part~="base"]')!).clipPath);
    expect(bar).toMatch(/^inset\(0(px)? 0(px)? -?\d/);
    await ctx.close();
  });

  test('a row joined to the rows beside it changes its fill on hover and does not rise: accordion heading, table row', async () => {
    // Such a row runs edge to edge in a clipped, rounded box and has no corners of its own: risen, it was a square
    // block whose shadow fell past the box's rounded edge.
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(`${base}/components/accordion/preview?mode=light&surface=neumorphic`);
    await page.waitForFunction(() => !document.querySelector(':not(:defined)'));
    const item = page.locator('pm-accordion-item').nth(1);
    await item.scrollIntoViewIfNeeded();
    const summary = () => item.evaluate((el) => {
      const s = el.shadowRoot!.querySelector('summary')!;
      const cs = getComputedStyle(s);
      return { shadow: cs.boxShadow, fill: cs.backgroundColor };
    });
    const before = await summary();
    await item.locator('[slot="heading"], :scope').first().hover();
    // The hover has taken when the fill changes (a state transition runs); then the shadow is read.
    await eventually(async () => expect((await summary()).fill).not.toBe(before.fill));
    expect((await summary()).shadow).toBe('none');
    await page.goto(`${base}/components/table/preview?mode=light&surface=neumorphic`);
    await page.waitForFunction(() => !document.querySelector(':not(:defined)'));
    const row = page.locator('pm-table').first().locator('tbody tr').nth(1);
    const rowFill = await row.evaluate((r) => getComputedStyle(r).backgroundColor);
    await row.hover();
    await eventually(async () => expect(await row.evaluate((r) => getComputedStyle(r).backgroundColor)).not.toBe(rowFill));
    expect(await row.evaluate((r) => getComputedStyle(r).boxShadow)).toBe('none');
    await ctx.close();
  });

  test("the site draws its own theme, not the stock one Prismora's stylesheet declares after it", async () => {
    // What the site's theme says and the stock one does not: its seed's accent and the way it marks where you are.
    const want = buildThemeCss({ ...SITE_THEME, themes: {} }, { includeSurfaces: false });
    const accent = /--pm-accent-9: ([^;]+);/.exec(want)?.[1];
    expect(accent, 'the site theme declares an accent').toBeTruthy();
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(`${base}/docs`);
    await hydrated(page);
    const got = await page.evaluate((accent) => {
      const probe = document.createElement('i');
      document.body.append(probe);
      probe.style.color = accent;
      const wanted = getComputedStyle(probe).color;
      probe.style.color = 'var(--pm-accent-9)';
      const drawn = getComputedStyle(probe).color;
      probe.remove();
      const root = getComputedStyle(document.documentElement);
      return { wanted, drawn, fill: root.getPropertyValue('--pm-current-fill').trim(), bar: root.getPropertyValue('--pm-current-bar').trim() };
    }, accent!);
    expect(got.drawn, 'the accent is the site seed\'s').toBe(got.wanted);
    expect({ fill: got.fill, bar: got.bar }, `currentMark: '${SITE_THEME.currentMark}'`).toEqual({ fill: '1', bar: '0' });
    await ctx.close();
  });

  test("the site's own chrome is drawn by the surface: header, docs sidebar, code block", async () => {
    // A docs page has all three. `undefined` is a first visit: the site's default surface, with no attribute.
    for (const chosen of [undefined, ...SURFACES]) {
      const surface = chosen ?? SITE_SURFACE;
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
      // A visitor's choice is in their saved preferences, applied before first paint.
      if (chosen) await ctx.addInitScript((s) => localStorage.setItem('pm-theme', JSON.stringify({ mode: 'dark', theme: null, surface: s })), chosen);
      const page = await ctx.newPage();
      await page.goto(`${base}/docs`);
      await hydrated(page);
      // A code block draws once it has come near the screen: some frames after it is registered.
      await page.waitForFunction(() => !!document.querySelector('pm-code-block')?.shadowRoot?.querySelector('[part="base"]'));
      const drawn = await page.evaluate(() => {
        const probe = document.createElement('div');
        document.body.append(probe);
        const token = (property: 'backgroundColor' | 'boxShadow' | 'backdropFilter', value: string) => {
          probe.style[property] = value;
          const computed = getComputedStyle(probe)[property];
          probe.style[property] = '';
          return computed;
        };
        const style = (selector: string) => {
          const el = document.querySelector(selector);
          if (!el) throw new Error(`The page has no ${selector}`);
          const cs = getComputedStyle(el);
          return { background: cs.backgroundColor, shadow: cs.boxShadow, backdrop: cs.backdropFilter };
        };
        const region = { background: token('backgroundColor', 'var(--pm-sf-region-bg)'), shadow: token('boxShadow', 'var(--pm-sf-region-shadow)'), backdrop: token('backdropFilter', 'var(--pm-sf-region-backdrop)') };
        const out = {
          attribute: document.documentElement.dataset.surface,
          name: getComputedStyle(document.documentElement).getPropertyValue('--pm-surface').trim(),
          want: { region, well: { background: token('backgroundColor', 'var(--pm-sf-well)'), shadow: token('boxShadow', 'var(--pm-sf-well-shadow)') } },
          header: style('.site-header'),
          sidebar: style('#doc-menu'),
          // Prismora's code block draws the well itself (its base part).
          code: (() => { const el = document.querySelector('pm-code-block')?.shadowRoot?.querySelector('[part="base"]'); if (!el) throw new Error('The page has no pm-code-block'); const cs = getComputedStyle(el); return { background: cs.backgroundColor, shadow: cs.boxShadow, backdrop: cs.backdropFilter }; })(),
        };
        probe.remove();
        return out;
      });
      await ctx.close();
      const at = chosen ?? 'first visit';
      expect(drawn.attribute, at).toBe(chosen);
      expect(drawn.name, at).toBe(surface);
      expect(drawn.header, `${at}: header`).toEqual(drawn.want.region);
      expect(drawn.sidebar, `${at}: docs sidebar`).toEqual(drawn.want.region);
      expect({ background: drawn.code.background, shadow: drawn.code.shadow }, `${at}: code block`).toEqual(drawn.want.well);
      // Where the surface gives a bar a shadow, a blur or a fill, the site's bar has one: `none` or a see-through
      // box here would mean the tokens did not reach the page.
      const tokens = surfaceTokens[surface];
      if (tokens['sf-region-shadow'] !== 'none') { expect(drawn.header.shadow, `${at}: header shadow`).not.toBe('none'); expect(drawn.sidebar.shadow, `${at}: sidebar shadow`).not.toBe('none'); }
      if (tokens['sf-region-backdrop'] !== 'none') expect(drawn.header.backdrop, `${at}: header backdrop`).toContain('blur');
      if (tokens['sf-well-shadow'] !== 'none') expect(drawn.code.shadow, `${at}: code block shadow`).not.toBe('none');
      expect(drawn.header.background, `${at}: header fill`).not.toBe('rgba(0, 0, 0, 0)');
      if (tokens['sf-well'] !== 'transparent') expect(drawn.code.background, `${at}: code block fill`).not.toBe('rgba(0, 0, 0, 0)');
    }
    // Neumorphic presses code into the page and raises the bars; glass blurs what is under them. The site is neumorphic.
    expect(surfaceTokens.neumorphic['sf-well-shadow']).toContain('inset');
    expect(surfaceTokens.glass['sf-region-backdrop']).toContain('blur');
    expect(SITE_SURFACE).toBe('neumorphic');
  }, 120_000);

  test('text keeps its contrast where the surface changes the colour under it', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    let page = await ctx.newPage();
    const failures: string[] = [];
    let n = 0;
    // Neumorphic gives the page a tone of its own and outline removes the fills: every template, light and dark.
    // Glass and gradient put text on layers a contrast check cannot read; their fills are the theme's own colours.
    for (const surface of ['neumorphic', 'outline']) {
      for (const mode of ['light', 'dark']) {
        for (const p of PATTERNS) {
          if (++n % 8 === 0) await collectGarbage(page as never);
          if (n % 30 === 0) { await page.close(); page = await ctx.newPage(); }
          await page.goto(`${base}/examples/${p.id}/preview?mode=${mode}&surface=${surface}`);
          await ready(page);
          await page.addScriptTag({ content: AXE });
          const v = await page.evaluate(async () => {
            // @ts-expect-error injected
            const r = await axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast'] } });
            type V = { id: string; nodes: { target: string[]; failureSummary: string }[] };
            return (r.violations as V[]).flatMap((x) => x.nodes.slice(0, 4).map((node) => `${node.target.join(' ')} — ${node.failureSummary.split('\n').slice(1, 2).join(' ').trim()}`));
          });
          for (const f of v) failures.push(`${p.id} ${surface} ${mode}: ${f}`);
        }
      }
    }
    await ctx.close();
    expect(failures).toEqual([]);
  }, 1_500_000);
});
