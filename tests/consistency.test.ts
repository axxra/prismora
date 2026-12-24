/**
 * One look everywhere: on the docs site and the catalog, at the default parameters, at their extremes and at random
 * values, every part takes its value from its role, and nothing else.
 * - every surface's corner is `--pm-radius-surface`;
 * - every control's is `--pm-radius-control` or fully round, and a control inside a box (a segment, a pill tab, a
 *   toolbar button) has the box's radius less the space around it, or less;
 * - every chip's is `--pm-radius-chip` (or round);
 * - every heading has `--pm-font-weight-heading` and the size of its level, every label heading the label size;
 * - every icon is 16, 20 or 24 px at the default (`--pm-icon-sm`, `-md`, `-lg`), a feature tile `--pm-icon-tile`;
 * - inline code is one size over its text, `--pm-code-size`;
 * - a card's padding is the default or the small one.
 * A failure names the part (its tag, classes and host) and the page. Parts inside `data-specimen` (a page that shows
 * each step of a scale on purpose) are left out.
 */
import { afterAll, afterEach, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, Locator, Page } from 'playwright-core';
import manifest from '@prismora/elements/components.json' with { type: 'json' };
import { CATALOG } from '../packages/elements/src/catalog';
import { contrastRatio, parseColor } from '../packages/elements/src/color';
import { CLOSE } from '../packages/elements/src/shapes';
import { STYLE_CONTROLS } from '../packages/elements/src/theme';
import { SURFACES } from '../packages/elements/src/theme/surfaces';
import { type Part, ROLES, collect } from './consistency';
import { type Answer, DEMOS, type Ink, answers, distance, drawn, ink, openLooks, picture, sameColour } from './looks';
import { BROWSER, eventually, launch, serve, updated } from './serve';
import { SITE_BUILD } from '../tools/browser';

setDefaultTimeout(240_000);

/** The pages measured: the docs site's kinds of page, and the catalog of every element. */
const PAGES: [server: 'site' | 'repo', path: string][] = [
  ['site', '/'], ['site', '/docs'], ['site', '/docs/theming'], ['site', '/docs/typography'], ['site', '/docs/tokens'],
  ['site', '/components'], ['site', '/components/card'], ['site', '/components/button'], ['site', '/components/tabs'],
  ['site', '/components/segmented'], ['site', '/components/menu'], ['site', '/components/table'], ['site', '/components/utilities'],
  ['repo', '/playgrounds/html/index.html'], ['repo', '/playgrounds/html/elements.html'],
];

/** A random value of a control, on its step: the same each run (a seeded generator), so a failure can be repeated. */
function randomSet(seed: number): Record<string, string> {
  let x = seed;
  const next = () => { x = (x * 1103515245 + 12345) % 2 ** 31; return x / 2 ** 31; };
  const out: Record<string, string> = {};
  for (const c of STYLE_CONTROLS) {
    if (!['radius', 'space', 'typography', 'icon'].includes(c.group)) continue;
    const steps = Math.round((c.max - c.min) / c.step);
    out[c.token] = `${+(c.min + Math.round(next() * steps) * c.step).toFixed(4)}${c.unit}`;
  }
  return out;
}

/** The parameter sets: the defaults, each end of the corners and the density, and two random sets. */
const SETS: [name: string, style: Record<string, string>][] = [
  ['the defaults', {}],
  ['square corners', { '--pm-radius': '0px' }],
  ['very round corners', { '--pm-radius': '40px', '--pm-radius-control-ratio': '10' }],
  ['the least density', { '--pm-density': '0.6' }],
  ['the most density', { '--pm-density': '1.6' }],
  ['random set 1', randomSet(7)],
  ['random set 2', randomSet(1234)],
];

let browser: Browser;
let page: Page;
let site: ReturnType<typeof serve>;
let repo: ReturnType<typeof serve>;

beforeAll(async () => {
  site = serve(SITE_BUILD);
  repo = serve(join(import.meta.dir, '..'));
  browser = await launch();
  // Reduced motion: every part is measured where it rests, not part way through a transition.
  page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })).newPage();
}, 60_000);
// Pages with every element on them: all of the suite open at once take a browser more memory than it gets.
afterEach(async () => { await Promise.all(browser.contexts().filter((context) => context !== page.context()).map((context) => context.close())); });
afterAll(async () => { await browser?.close(); site?.stop(true); repo?.stop(true); });

/** Measure a page with a set of parameters on its root. */
async function measure(server: 'site' | 'repo', path: string, style: Record<string, string>) {
  const port = (server === 'site' ? site : repo).port;
  const response = await page.goto(`http://localhost:${port}${path}`, { waitUntil: 'load' });
  // A page that is missing has nothing wrong on it.
  if (!response?.ok()) throw new Error(`${path}: ${response?.status()}. Is the site built (cd apps/site && bun run build)?`);
  await page.waitForFunction(() => document.fonts.status === 'loaded');
  await page.evaluate((style) => { for (const [k, v] of Object.entries(style)) document.documentElement.style.setProperty(k, v); }, style);
  // Two frames: the parameters drawn.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return page.evaluate(collect, ROLES);
}

/** Within half a pixel (sizes from calc() and rem round differently in different properties). */
const near = (a: number, b: number) => Math.abs(a - b) <= 0.5;
const FULL = 999;

/** What is wrong with a part, or nothing. Each part carries what its role allows where it is (`collect`). */
function check(p: Part): string | undefined {
  const one = (v: number) => p.allowed.some((a) => near(v, a));
  const list = p.allowed.map((a) => `${Math.round(a * 100) / 100}`).join(' or ');
  switch (p.role) {
    case 'surface': return one(p.value) ? undefined : `corner ${p.value}px, not the surface's ${list}px`;
    // A control's corner can be fully round (a pill button, an icon button); never anything else.
    case 'control': return one(p.value) || p.value >= FULL ? undefined : `corner ${p.value}px, not the control's ${list}px or round`;
    // Less than its box allows is fine (a pill box holds round segments); more would stick out of the box's corner.
    case 'inner': return p.extra === undefined || Math.abs(p.value - p.extra) <= 0.5 || p.value >= FULL ? undefined : `corner ${p.value}px, not ${p.extra}px (its box's corner less the space around it, at least the chip corner)`;
    case 'chip': return one(p.value) || p.value >= FULL ? undefined : `corner ${p.value}px, not the chip's ${list}px`;
    case 'label':
    case 'heading': {
      if (p.extra !== p.weight) return `weight ${p.extra}, not the heading weight ${p.weight}`;
      return !p.allowed.length || one(p.value) ? undefined : `${p.level} ${p.value}px, not ${list}px`;
    }
    case 'arrow':
    case 'icon': return one(p.value) ? undefined : `${p.value}px, not ${list}px`;
    case 'tile': return one(p.value) ? undefined : `${p.value}px, not the tile's ${list}px`;
    case 'code': return p.extra === undefined || p.allowed.some((a) => Math.abs((p.extra ?? 0) - a) <= 0.02) ? undefined : `${p.extra} of its text, not ${list}`;
    case 'card': return one(p.value) ? undefined : `padding ${p.value}px, not ${list}px`;
  }
}

describe('one look everywhere', () => {
  for (const [name, style] of SETS) {
    test(`at ${name}`, async () => {
      const problems: string[] = [];
      for (const [server, path] of PAGES) {
        const { parts, tokens } = await measure(server, path, style);
        expect(tokens.surface, 'the surface radius token').toBeGreaterThanOrEqual(0);
        expect(parts.length, `the parts of ${path}`).toBeGreaterThan(10);
        for (const p of parts) {
          const wrong = check(p);
          if (wrong) problems.push(`${path}: ${p.role} ${p.where}: ${wrong}`);
        }
      }
      // The same part repeated on a page is one problem.
      expect([...new Set(problems)]).toEqual([]);
    });
  }

  test('the defaults are the designed values: icons 16, 20 and 24 px, headings one weight', async () => {
    const { tokens } = await measure('repo', '/playgrounds/html/elements.html', {});
    expect(tokens.icons).toEqual([16, 20, 24]);
    expect(tokens.headingWeight).toBe(600);
    expect([tokens.surface, tokens.control, tokens.chip]).toEqual([16, 8, 4]);
  });

  test('site patterns: points take any column count, and a grid scrolls sideways on a narrow screen when asked', async () => {
    const items = (n: number, tag = 'li') => Array.from({ length: n }, (_, i) => `<${tag}><a href="#">Point ${i + 1}</a><p>One sentence.</p></${tag}>`).join('');
    const draw = async (width: number) => {
      await page.setViewportSize({ width, height: 900 });
      await page.setContent(`<!doctype html><html lang="en"><head><link rel="stylesheet" href="http://localhost:${repo.port}/packages/elements/css/dist/prismora.css"></head>
        <body style="margin: 0"><main class="pm-container">
          <ul class="pm-site-points" id="two" data-columns="2">${items(4)}</ul>
          <ul class="pm-site-points" id="three" data-columns="3">${items(6)}</ul>
          <ul class="pm-site-points" id="five" style="--pm-points-columns: 5">${items(5)}</ul>
          <ul class="pm-features" id="scroll" data-narrow="scroll" tabindex="0" aria-label="Features">${items(5)}</ul>
          <ul class="pm-features" id="stack">${items(5)}</ul>
          <div class="pm-grid" id="grid" data-narrow="scroll">${items(5, 'div')}</div>
        </main></body></html>`, { waitUntil: 'load' });
      return page.evaluate(() => {
        const columns = (id: string) => new Set([...document.getElementById(id)!.children].map((c) => Math.round(c.getBoundingClientRect().left))).size;
        const rows = (id: string) => new Set([...document.getElementById(id)!.children].map((c) => Math.round(c.getBoundingClientRect().top))).size;
        const list = document.getElementById('scroll')!;
        const first = list.firstElementChild!.getBoundingClientRect().width;
        const inner = list.clientWidth - Number.parseFloat(getComputedStyle(list).paddingInlineStart) - Number.parseFloat(getComputedStyle(list).paddingInlineEnd);
        return {
          points: [columns('two'), columns('three'), columns('five')],
          scroll: { rows: rows('scroll'), scrolls: list.scrollWidth > list.clientWidth, snap: getComputedStyle(list).scrollSnapType, share: Math.round((first / inner) * 100) },
          stack: rows('stack'), grid: rows('grid'),
        };
      });
    };
    const wide = await draw(1280);
    expect(wide.points).toEqual([2, 3, 5]);
    // Wide: the option changes nothing (a grid that wraps).
    expect(wide.scroll.scrolls).toBe(false);
    const narrow = await draw(390);
    expect(narrow.points).toEqual([1, 1, 1]);
    expect(narrow.scroll).toEqual({ rows: 1, scrolls: true, snap: 'x mandatory', share: 82 });
    expect(narrow.grid).toBe(1);
    expect(narrow.stack).toBe(5);
    await page.setViewportSize({ width: 1280, height: 900 });
  });

  test('choice cards: data-columns fills even rows, and data-panels shows the checked card\'s panel under every card', async () => {
    const card = (v: string, checked = false) => `<label class="pm-check-label" data-card><input type="radio" class="pm-radio" name="c" value="${v}"${checked ? ' checked' : ''}><span>${v}</span></label><div id="panel-${v}">Panel ${v}</div>`;
    const draw = async (width: number) => {
      await page.setViewportSize({ width, height: 900 });
      await page.setContent(`<!doctype html><html lang="en"><head><link rel="stylesheet" href="http://localhost:${repo.port}/packages/elements/css/dist/prismora.css"></head>
        <body style="margin: 0"><main class="pm-container">
          <fieldset class="pm-choice-grid" id="g" data-columns="4" data-panels>${['a', 'b', 'c', 'd', 'e', 'f'].map((v) => card(v, v === 'b')).join('')}</fieldset>
        </main></body></html>`, { waitUntil: 'load' });
      return page.evaluate(() => {
        const cards = [...document.querySelectorAll('#g > label')];
        const shown = [...document.querySelectorAll('#g > div')].filter((d) => getComputedStyle(d).display !== 'none').map((d) => d.id);
        const lastCard = Math.max(...cards.map((c) => c.getBoundingClientRect().bottom));
        const panel = document.getElementById('panel-b')!.getBoundingClientRect();
        return { columns: new Set(cards.map((c) => Math.round(c.getBoundingClientRect().left))).size, shown, under: panel.top >= lastCard, full: Math.round(panel.width) === Math.round(document.getElementById('g')!.clientWidth - Number.parseFloat(getComputedStyle(document.getElementById('g')!).paddingInlineStart) - Number.parseFloat(getComputedStyle(document.getElementById('g')!).paddingInlineEnd)) };
      });
    };
    const wide = await draw(1280);
    expect(wide).toEqual({ columns: 4, shown: ['panel-b'], under: true, full: true });
    await page.click('#g > label:nth-of-type(5)');
    expect(await page.evaluate(() => [...document.querySelectorAll('#g > div')].filter((d) => getComputedStyle(d).display !== 'none').map((d) => d.id))).toEqual(['panel-e']);
    expect((await draw(390)).columns).toBe(2);
    await page.setViewportSize({ width: 1280, height: 900 });
  });

  test('a list laid out as a grid has no bullets or indent, and code in a linked card sits above the link', async () => {
    await page.setContent(`<!doctype html><html lang="en"><head><link rel="stylesheet" href="http://localhost:${repo.port}/packages/elements/css/dist/prismora.css"></head>
      <body style="margin: 0"><main class="pm-container">
        <ul class="pm-grid" id="list"><li class="pm-card" id="card"><h3><a class="pm-card-link" href="#x">Card</a></h3><div class="pm-code" id="code"><pre>npm i</pre></div></li></ul>
      </main></body></html>`, { waitUntil: 'load' });
    const got = await page.evaluate(() => {
      const list = getComputedStyle(document.getElementById('list')!);
      const code = document.getElementById('code')!.getBoundingClientRect();
      const hit = document.elementFromPoint(code.left + 4, code.top + code.height / 2);
      return { style: list.listStyleType, indent: list.paddingInlineStart, margin: list.marginBlockStart, codeOnTop: Boolean(hit?.closest('#code')) };
    });
    expect(got).toEqual({ style: 'none', indent: '0px', margin: '0px', codeOnTop: true });
  });

  test('card media with data-fit="contain" shows its image whole; the default crops it to 16:9', async () => {
    const logo = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 48'%3E%3Crect width='160' height='48'/%3E%3C/svg%3E`;
    await page.setContent(`<!doctype html><html lang="en"><head><link rel="stylesheet" href="http://localhost:${repo.port}/packages/elements/css/dist/prismora.css"></head>
      <body style="margin: 0"><main style="inline-size: 30rem">
        <article class="pm-card"><div class="pm-card-media" data-fit="contain"><img id="whole" src="${logo}" alt="" width="160" height="48"></div></article>
        <article class="pm-card"><div class="pm-card-media"><img id="crop" src="${logo}" alt="" width="160" height="48"></div></article>
      </main></body></html>`, { waitUntil: 'load' });
    const got = await page.evaluate(() => {
      const box = (id: string) => { const r = document.getElementById(id)!.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; };
      const media = document.getElementById('whole')!.parentElement!.getBoundingClientRect();
      const img = document.getElementById('whole')!.getBoundingClientRect();
      return { whole: box('whole'), centred: Math.abs((img.left - media.left) - (media.right - img.right)) < 1, crop: box('crop'), fit: getComputedStyle(document.getElementById('crop')!).objectFit };
    });
    expect(got.whole).toEqual([160, 48]);
    expect(got.centred).toBe(true);
    expect(got.crop[0]! / got.crop[1]!).toBeCloseTo(16 / 9, 1);
    expect(got.fit).toBe('cover');
  });

  test('a choice grid on a fieldset draws no fieldset frame', async () => {
    await page.setContent(`<!doctype html><html lang="en"><head><link rel="stylesheet" href="http://localhost:${repo.port}/packages/elements/css/dist/prismora.css"></head>
      <body style="margin: 0"><main><fieldset class="pm-choice-grid" id="g"><legend class="pm-visually-hidden">Plan</legend>
        <label class="pm-check-label" data-card><input type="radio" class="pm-radio" name="p" checked> A</label></fieldset></main></body></html>`, { waitUntil: 'load' });
    const got = await page.evaluate(() => {
      const s = getComputedStyle(document.getElementById('g')!);
      return { border: s.borderTopWidth, padding: s.paddingTop, margin: s.marginInlineStart };
    });
    expect(got).toEqual({ border: '0px', padding: '0px', margin: '0px' });
  });

  test('two sections in a row share one section space, the larger one after a small section', async () => {
    await page.setContent(`<!doctype html><html lang="en"><head><link rel="stylesheet" href="http://localhost:${repo.port}/packages/elements/css/dist/prismora.css"></head>
      <body style="margin: 0"><main>
        <section class="pm-site-section" id="a"><p>a</p></section>
        <section class="pm-site-section" id="b"><p>b</p></section>
        <section class="pm-site-section" data-space="sm" id="c"><p>c</p></section>
        <section class="pm-site-section" id="d"><p>d</p></section>
      </main></body></html>`, { waitUntil: 'load' });
    const gap = await page.evaluate(() => {
      const p = (id: string) => document.querySelector(`#${id} p`)!.getBoundingClientRect();
      return { ab: Math.round(p('b').top - p('a').bottom), bc: Math.round(p('c').top - p('b').bottom), cd: Math.round(p('d').top - p('c').bottom) };
    });
    // One regular section space between regular sections, and after the small one as well.
    expect(gap.cd).toBe(gap.ab);
    expect(gap.bc).toBe(gap.ab);
  });

  test('loading shapes, line lengths, small grids and the svg icon take their sizes from the tokens', async () => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.setContent(`<!doctype html><html lang="en"><head><link rel="stylesheet" href="http://localhost:${repo.port}/packages/elements/css/dist/prismora.css"></head>
      <body style="margin: 0"><main style="inline-size: 800px">
        <span class="pm-skeleton" id="heading" data-shape="heading"></span>
        <span class="pm-skeleton" id="eyebrow" data-shape="eyebrow"></span>
        <span class="pm-skeleton" id="lead" data-shape="lead" data-width="long"></span>
        <span class="pm-skeleton" id="block" data-shape="block"></span>
        <span class="pm-skeleton" id="short" data-shape="text" data-width="short"></span>
        <span class="pm-skeleton" id="half" data-shape="text" data-width="half"></span>
        <p class="pm-measure" id="normal">x</p><p class="pm-measure" id="narrow" data-measure="narrow">x</p><p class="pm-measure" id="wide" data-measure="wide">x</p>
        <div class="pm-grid" id="tiles" data-min="xs">${'<div>t</div>'.repeat(12)}</div>
        <svg class="pm-icon" id="svg" viewBox="0 0 24 24" width="1em" height="1em" stroke-width="3" style="font-size: 40px"><path d="M4 4h16"/></svg>
        <span class="pm-icon" id="span"><svg viewBox="0 0 24 24"><path d="M4 4h16"/></svg></span>
      </main></body></html>`, { waitUntil: 'load' });
    const got = await page.evaluate(() => {
      const box = (id: string) => document.getElementById(id)!.getBoundingClientRect();
      const css = (id: string) => getComputedStyle(document.getElementById(id)!);
      const root = getComputedStyle(document.documentElement);
      const px = (v: string) => { const probe = document.createElement('div'); probe.style.inlineSize = v; document.body.append(probe); const w = probe.getBoundingClientRect().width; probe.remove(); return Math.round(w); };
      const round = (v: string) => Math.round(Number.parseFloat(v));
      const rem = Number.parseFloat(root.fontSize);
      return {
        heading: { font: round(css('heading').fontSize), title: px(root.getPropertyValue('--pm-font-size-title')), share: Math.round((box('heading').width / 800) * 100) },
        eyebrow: { font: round(css('eyebrow').fontSize), label: px(root.getPropertyValue('--pm-font-size-label')), width: box('eyebrow').width / rem },
        lead: { font: round(css('lead').fontSize), lg: px(root.getPropertyValue('--pm-font-size-lg')), share: Math.round((box('lead').width / 800) * 100) },
        block: { height: box('block').height / rem, radius: round(css('block').borderTopLeftRadius), surface: px(root.getPropertyValue('--pm-radius-surface')) },
        widths: [box('short').width, box('half').width].map((w) => Math.round((w / 800) * 100)),
        measure: ['normal', 'narrow', 'wide'].map((id) => css(id).maxInlineSize),
        tokens: ['normal', 'narrow', 'wide'].map((k) => root.getPropertyValue(`--pm-measure-${k}`).trim()),
        tiles: new Set([...document.getElementById('tiles')!.children].map((c) => Math.round(c.getBoundingClientRect().top))).size,
        svg: { size: box('svg').width, stroke: css('svg').strokeWidth },
        span: box('span').width,
      };
    });
    expect(got.heading.font).toBe(got.heading.title);
    expect(got.heading.share).toBe(55);
    expect(got.eyebrow.font).toBe(got.eyebrow.label);
    expect(got.eyebrow.width).toBe(7);
    expect(got.lead.font).toBe(got.lead.lg);
    expect(got.lead.share).toBe(85);
    expect(got.block).toEqual({ height: 12, radius: got.block.surface, surface: got.block.surface });
    expect(got.widths).toEqual([35, 50]);
    // The three measures are the three tokens, each different.
    expect(new Set(got.measure).size).toBe(3);
    expect(got.measure.map((m) => m !== 'none')).toEqual([true, true, true]);
    // 800px of 9rem columns (and their gaps) is five a row: twelve tiles in three rows.
    expect(got.tiles).toBe(3);
    // The svg itself is on the icon scale (16px) with the stroke token (2), whatever its attributes say.
    expect(got.svg).toEqual({ size: 16, stroke: '2px' });
    expect(got.span).toBe(16);
  });

  test('the corner roles move together with the base radius', async () => {
    const a = (await measure('repo', '/playgrounds/html/elements.html', { '--pm-radius': '4px' })).tokens;
    const b = (await measure('repo', '/playgrounds/html/elements.html', { '--pm-radius': '12px' })).tokens;
    expect([a.surface, a.control, a.chip]).toEqual([8, 4, 2]);
    expect([b.surface, b.control, b.chip]).toEqual([24, 12, 6]);
  });
});

describe('one look on every element (each demo of the catalog)', () => {
  test('every corner has one shape: round, or what --pm-corner-shape says; a circle stays a circle and is never an egg', async () => {
    // With motion: the ring that goes out from a dot is a part too.
    const { page, errors } = await openLooks(browser, repo.port, undefined, { reducedMotion: 'no-preference' });
    // Every part that draws a corner, by the shape it has with these settings on the page. A browser without
    // corner-shape draws round corners and has no value to read.
    const shapes = (settings: Record<string, string>) => page.evaluate((settings) => {
      const root = document.documentElement;
      for (const [k, v] of Object.entries(settings)) root.style.setProperty(k, v);
      const found: Record<string, string[]> = {};
      for (const el of window.looks.all()) for (const pseudo of [undefined, '::before', '::after']) {
        const s = getComputedStyle(el, pseudo);
        if (pseudo && (s.content === 'none' || s.content === 'normal')) continue;
        // An app's own markup in a demo (a style attribute) is not ours to shape, and a native box under a drawn one
        // (opacity 0) shows no corner.
        if (s.opacity === '0' || (el instanceof HTMLElement && el.style.borderRadius)) continue;
        // What is not drawn at all (an option in a list that renders its own) has no style to read.
        const side = (['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const).find((c) => !/^(?:0px|$)/.test(s.getPropertyValue(`border-${c}-radius`)));
        if (!side) continue;
        // A dot of a carousel is a circle that grows long while it is the current one.
        const circle = s.getPropertyValue(`border-${side}-radius`) === '50%';
        if (circle && Math.abs(parseFloat(s.width) - parseFloat(s.height)) > 0.5) (found.egg ??= []).push(`${window.looks.name(el, pseudo)}: ${s.width} by ${s.height}`);
        (found[`${circle || (pseudo && el.matches('.pm-carousel-dot')) ? 'circle' : 'corner'} ${s.getPropertyValue(`corner-${side}-shape`)}`] ??= []).push(window.looks.name(el, pseudo));
      }
      root.removeAttribute('style');
      return found;
    }, settings);
    if (!(await page.evaluate(() => CSS.supports('corner-shape', 'round')))) return;
    const keys = (found: Record<string, string[]>) => Object.keys(found).sort();
    const usual = await shapes({});
    expect(usual['corner superellipse(1)']?.length).toBeGreaterThan(500);
    expect(keys(usual), JSON.stringify(usual, null, 1)).toEqual(['circle superellipse(1)', 'corner superellipse(1)']);
    const chosen = await shapes({ '--pm-corner-shape': 'squircle' });
    expect({ missed: chosen['corner superellipse(1)'] ?? [], bent: chosen['circle superellipse(2)'] ?? [] }).toEqual({ missed: [], bent: [] });
    expect(keys(chosen)).toEqual(['circle superellipse(1)', 'corner superellipse(2)']);
    // The older name still shapes the controls it was for, and the new one wins over it.
    const older = await shapes({ '--pm-corner-control': 'bevel' });
    expect([...new Set(older['corner superellipse(0)']?.map((n) => /\.pm-(?:button|input|select|search-trigger)\b/.exec(n)?.[0] ?? n))].sort()).toEqual(['.pm-button', '.pm-input', '.pm-select']);
    expect(keys(await shapes({ '--pm-corner-control': 'bevel', '--pm-corner-shape': 'squircle' }))).toEqual(['circle superellipse(1)', 'corner superellipse(2)']);
    expect(errors).toEqual([]);
  });

  /** The boxes controls stand in, and the controls. */
  const BOXES: [box: string, controls: string][] = [
    ['.pm-toolbar', '.pm-button, .pm-input, .pm-toggle, .pm-segmented, .pm-tablist'], ['.pm-menubar', 'button'], ['.pm-segmented', '.pm-segment'],
    ['.pm-tablist[data-variant="pills"]', '[role="tab"]'], ['.pm-scheduler-views', 'button'], ['.pm-code-switch', 'button'],
  ];
  const SEGMENTS = '<pm-segmented label="View" value="a"><pm-segment value="a">Day</pm-segment><pm-segment value="b">Week</pm-segment></pm-segmented>';
  const PILLS = '<pm-tabs label="Views" variant="pills"><pm-tab>Day</pm-tab><pm-tab>Week</pm-tab><pm-tab-panel>1</pm-tab-panel><pm-tab-panel>2</pm-tab-panel></pm-tabs>';
  const BAR = `<pm-button>Save</pm-button><pm-input label="Name" hide-label></pm-input><pm-toggle-group label="Format"><pm-toggle value="b">B</pm-toggle></pm-toggle-group>${SEGMENTS}${PILLS}`;
  const PLAIN_PILLS = '<div class="pm-tablist" role="tablist" data-variant="pills"><button role="tab" aria-selected="true">Day</button><button role="tab">Week</button></div>';
  const PLAIN_SEGMENTS = '<div class="pm-segmented" role="radiogroup" aria-label="View"><button class="pm-segment" role="radio" aria-checked="true">Day</button><button class="pm-segment" role="radio" aria-checked="false">Week</button></div>';

  test('a dot is a circle, whatever corners the theme has', async () => {
    const { page } = await openLooks(browser, repo.port, `${DEMOS}
      ${['sm', 'md', 'lg'].map((s) => `<pm-indicator dot pulse size="${s}"><pm-avatar name="Ada Byron"></pm-avatar></pm-indicator>`).join('')}
      <pm-nav label="Wide"><pm-nav-item icon="bell" dot>News</pm-nav-item></pm-nav>
      <pm-nav label="Folded" collapsed><pm-nav-item icon="bell" dot>News</pm-nav-item><pm-nav-item icon="check" count="3">Tasks</pm-nav-item></pm-nav>`);
    for (const radius of ['0px', '10px', '40px']) {
      const { dots, square } = await page.evaluate((radius) => {
        document.documentElement.style.setProperty('--pm-radius', radius);
        const { looks } = window;
        const dots: string[] = [], square: string[] = [];
        for (const el of looks.inside(document.body)) for (const pseudo of [undefined, '::before', '::after']) {
          const s = getComputedStyle(el, pseudo);
          if (pseudo ? s.content !== '""' : !el.checkVisibility() || el.childElementCount || (el.textContent!.trim() && s.fontSize !== '0px')) continue;
          // A small, even box with a colour of its own: no tick or icon cut out of the colour, no sample of a colour.
          const [wide, high] = [parseFloat(s.inlineSize), parseFloat(s.blockSize)];
          if (!(wide > 2 && wide < 14 && Math.abs(wide - high) < 0.5) || s.maskImage !== 'none' || /(?:^|, )0\)$/.test(s.backgroundColor) || el.matches('.pm-chart-swatch')) continue;
          const corner = s.borderTopLeftRadius;
          dots.push(looks.name(el, pseudo));
          if ((corner.endsWith('%') ? parseFloat(corner) / 100 * wide : parseFloat(corner)) < wide / 2 - 0.1) square.push(`${looks.name(el, pseudo)}: ${corner} of ${wide} px`);
        }
        return { dots, square };
      }, radius);
      expect(dots.length).toBeGreaterThan(20);
      expect(square, `with a radius of ${radius}`).toEqual([]);
    }
  }, 60_000);

  test('a box to tick has the corner of a chip, but never so round that it looks like a radio', async () => {
    const { page, errors } = await openLooks(browser, repo.port, `${DEMOS}${SIZES.map((s) => `<pm-checkbox size="${s}">A</pm-checkbox><pm-radio-group label="A" size="${s}"><pm-radio value="a">A</pm-radio></pm-radio-group>`).join('')}
      <pm-tree-select id="folders" label="Folders" multiple options='[{"value":"a","label":"A"}]'></pm-tree-select>`);
    await page.locator('#folders button').first().click();
    await updated(page);
    // The default theme, one with round corners (a card's and a control's are 15 px), and very round ones.
    for (const radius of ['', '15px', '40px']) {
      const { boxes, radios, chip } = await page.evaluate((radius) => {
        document.documentElement.style.setProperty('--pm-radius', radius);
        const probe = document.body.appendChild(document.createElement('div'));
        probe.style.borderRadius = 'var(--pm-radius-chip)';
        const chip = parseFloat(getComputedStyle(probe).borderTopLeftRadius);
        probe.remove();
        const drawn = (selector: string, pseudo?: string) => window.looks.all().filter((el) => el.matches(selector)).map((el) => {
          const s = getComputedStyle(el, pseudo);
          const side = parseFloat(s.inlineSize);
          // Read as written, "min(4px, 30%)": the least of its parts.
          return { name: window.looks.name(el, pseudo), side, corner: Math.min(...[...s.borderTopLeftRadius.matchAll(/([\d.]+)(px|%)/g)].map(([, n, unit]) => (unit === '%' ? (Number(n) / 100) * side : Number(n)))) };
        });
        return { boxes: [...drawn('.pm-checkbox, .pm-tree-check, .pm-tree-box'), ...drawn('[data-checklist] > li', '::before')], radios: drawn('.pm-radio'), chip };
      }, radius);
      for (const part of ['.pm-checkbox', '.pm-tree-check', '.pm-tree-box', 'li']) expect(boxes.filter(({ name }) => name.includes(part)).length, part).toBeGreaterThan(0);
      expect(boxes.filter(({ side, corner }) => Math.abs(corner - (radius ? Math.min(chip, side * 0.3) : chip)) > 0.1), `with a radius of ${radius || 'the default theme'}`).toEqual([]);
      expect(radios.length).toBeGreaterThan(SIZES.length);
      expect(radios.filter(({ side, corner }) => corner < side / 2 - 0.1)).toEqual([]);
    }
    expect(errors).toEqual([]);
  });

  test('what stands in a bar or a well has the corner of its box, less the room between them', async () => {
    const { page, errors } = await openLooks(browser, repo.port, `<pm-toolbar label="Bar">${BAR}</pm-toolbar><div class="pm-toolbar" data-plain>${BAR}</div>
      <div class="pm-menubar" role="menubar"><button role="menuitem">File</button></div>${SEGMENTS}${PLAIN_SEGMENTS}${PILLS}${PLAIN_PILLS}<pm-scheduler label="Week"></pm-scheduler>
      <pm-code-block label="Install"><pre data-variant="npm">npm install a</pre><pre data-variant="bun">bun add a</pre></pm-code-block>`);
    for (const radius of ['', '2px', '16px']) {
      const { wrong, seen } = await page.evaluate(([boxes, radius]) => {
        document.documentElement.style.setProperty('--pm-radius', radius);
        const px = (el: Element, name: string) => parseFloat(getComputedStyle(el).getPropertyValue(name));
        const probe = document.body.appendChild(document.createElement('div'));
        probe.style.borderRadius = 'var(--pm-radius-chip)';
        const chip = px(probe, 'border-top-left-radius');
        probe.remove();
        const wrong: string[] = [];
        const seen = new Set<string>();
        for (const el of window.looks.all()) for (const [boxes_, controls] of boxes) {
          if (!el.matches(controls) || !window.looks.visible(el)) continue;
          let box = window.looks.up(el);
          while (box && !boxes.some(([b]) => box?.matches(b)) && !box.matches('[popover], dialog')) box = window.looks.up(box);
          if (!box?.matches(boxes_)) continue;
          seen.add(boxes_);
          const outer = px(box, 'border-top-left-radius');
          const room = px(box, 'padding-top') + px(box, 'border-top-width');
          const [is, should] = [px(el, 'border-top-left-radius'), box.matches('[data-plain]') ? outer : Math.max(Math.min(chip, outer), outer - room)];
          if (Math.abs(is - should) > 0.1) wrong.push(`${window.looks.name(el)} in ${window.looks.name(box)}: ${is}px, not ${should}px`);
        }
        return { wrong, seen: [...seen].sort() };
      }, [BOXES, radius] as const);
      expect({ radius, wrong }).toEqual({ radius, wrong: [] });
      expect(seen).toEqual(BOXES.map(([box]) => box).sort());
    }
    expect(errors).toEqual([]);
  });

  test('what opens from a bar has the corners it has anywhere else', async () => {
    const FIELDS = `<button class="pm-button" id="menu" popovertarget="m">Menu</button><pm-menu id="m"><button role="menuitem">Rename</button></pm-menu>
      <span><button class="pm-button" id="more" popovertarget="p">More</button><pm-popover id="p" aria-label="More"><pm-input label="Name"></pm-input><pm-button>Save</pm-button></pm-popover></span>
      <pm-combobox label="Who" hide-label></pm-combobox><pm-date-picker label="Day" hide-label value="2026-12-22"></pm-date-picker>
      <pm-time-picker label="Time" hide-label value="10:30"></pm-time-picker><pm-color-picker label="Colour" hide-label></pm-color-picker>`;
    const corners = async (box: (html: string) => string) => {
      const { page, errors } = await openLooks(browser, repo.port, box(FIELDS));
      await page.locator('pm-combobox').evaluate((el: HTMLElement & { options?: unknown }) => { el.options = [{ value: '1', label: 'Ada' }]; });
      const found: Record<string, string[]> = {};
      for (const at of ['#menu', '#more', 'pm-combobox input', 'pm-date-picker', 'pm-time-picker', 'pm-color-picker']) {
        await page.locator(at).first().evaluate((el: HTMLElement & { show?: () => void }) => { if (el.show) el.show(); else el.click(); });
        await updated(page);
        found[at] = await page.evaluate(() => {
          const over = (el: Element | null): boolean => !!el && (el.matches(':popover-open, dialog[open]') || over(window.looks.up(el)));
          return [...new Set(window.looks.all().filter((el) => window.looks.visible(el) && over(el)).map((el) => `${window.looks.name(el)} ${getComputedStyle(el).borderTopLeftRadius}`))].sort();
        });
        await page.keyboard.press('Escape');
        await updated(page);
      }
      expect(errors).toEqual([]);
      return found;
    };
    const alone = await corners((html) => `<div class="pm-cluster">${html}</div>`);
    for (const [at, parts] of Object.entries(alone)) expect(parts.filter((p) => !p.endsWith(' 0px')).length, `${at}: ${parts.join(', ')}`).toBeGreaterThan(1);
    expect(await corners((html) => `<pm-toolbar label="Bar">${html}</pm-toolbar>`)).toEqual(alone);
  });

  test('what is filled under the mouse stays inside the corners of the field or box it stands in', async () => {
    const { page } = await openLooks(browser, repo.port);
    await page.addStyleTag({ content: '#stage { display: block; }' });
    const { over, seen } = await page.evaluate((parts) => {
      const over: string[] = [];
      let seen = 0;
      for (const el of window.looks.all()) {
        if (!el.matches(parts) || !window.looks.visible(el)) continue;
        const own = getComputedStyle(el);
        const p = el.getBoundingClientRect();
        // The boxes around it, and a field it lies on (the steps of a number), up to the first one that clips it.
        const boxes: Element[] = [];
        for (let from = el, box = window.looks.up(el); box && !el.matches('[popover], dialog'); from = box, box = window.looks.up(box)) {
          for (const beside of box.children) {
            const b = beside.getBoundingClientRect();
            if (beside !== from && !beside.contains(el) && b.left <= p.left + 1 && b.right >= p.right - 1 && b.top <= p.top + 1 && b.bottom >= p.bottom - 1) boxes.push(beside);
          }
          const { overflowX, borderTopLeftRadius } = getComputedStyle(box);
          if (overflowX !== 'visible' && parseFloat(borderTopLeftRadius)) break;
          boxes.push(box);
        }
        for (const box of boxes) {
          const s = getComputedStyle(box);
          const b = box.getBoundingClientRect();
          const line = parseFloat(s.borderTopWidth);
          if (!line && s.boxShadow === 'none' && s.backgroundColor === 'rgba(0, 0, 0, 0)') continue;
          for (const v of ['top', 'bottom'] as const) for (const h of ['left', 'right'] as const) {
            const radius = (style: CSSStyleDeclaration) => parseFloat(style.getPropertyValue(`border-${v}-${h}-radius`));
            const outer = radius(s);
            if (!outer) continue;
            seen++;
            // The middle of the part's corner, measured from the centre of the box's.
            const cut = Math.min(radius(own), p.width / 2, p.height / 2) * (1 - Math.SQRT1_2);
            const x = h === 'left' ? b.left + outer - (p.left + cut) : p.right - cut - (b.right - outer);
            const y = v === 'top' ? b.top + outer - (p.top + cut) : p.bottom - cut - (b.bottom - outer);
            if (x > 0 && y > 0 && Math.hypot(x, y) > outer - line + 0.6) over.push(`${window.looks.name(el)} at the ${v} ${h} of ${window.looks.name(box)}`);
          }
        }
      }
      return { over: [...new Set(over)], seen };
    }, 'button, summary, a, [role="button"], [role="option"], [role^="menuitem"], [role="tab"], .pm-day, .pm-segment, .pm-toggle, .pm-tree-row, td, th');
    expect(over).toEqual([]);
    expect(seen).toBeGreaterThan(150);
  });

  test('a chosen pill is a chosen segment: raised out of the well, at the same height', async () => {
    for (const mode of ['light', 'dark'] as const) {
      const { page } = await openLooks(browser, repo.port, `${SEGMENTS}${PLAIN_SEGMENTS}${PILLS}<div style="--pm-default-tabs-variant: pills">${PILLS.replace(' variant="pills"', '')}</div>${PLAIN_PILLS}`, { mode });
      const got = await page.evaluate(() => window.looks.all().filter((el) => el.matches('[role="tab"][aria-selected="true"], .pm-segment[aria-checked="true"], .pm-segment[data-checked]')).map((el) => {
        const box = (e: Element | null): Element | null => (!e || e.matches('.pm-segmented, .pm-tablist') ? e : box(window.looks.up(e)));
        const s = getComputedStyle(el);
        const mark = getComputedStyle(el, '::after');
        return {
          name: window.looks.name(el), row: Math.round(box(el)?.getBoundingClientRect().height ?? 0), colour: s.color, ground: s.background, shadow: s.boxShadow, outline: s.outlineStyle,
          mark: mark.content === 'none' || mark.opacity === '0' ? 'none' : mark.content,
        };
      }));
      expect(got).toHaveLength(5);
      for (const { name, ...look } of got) {
        const { name: _, ...first } = got[0]!;
        expect({ name, ...look }).toEqual({ name, ...first });
      }
    }
  });
});

/** Every control that has sizes, at one of them: what is written in it reads "Hx". The first ones are markup of the page. */
const CONTROLS: Record<string, (size: string) => string> = {
  '.pm-button': (s) => `<button class="pm-button" data-size="${s}"><svg viewBox="0 0 24 24"></svg>Hx</button>`,
  '.pm-button[data-icon]': (s) => `<button class="pm-button" data-size="${s}" data-icon aria-label="A"><svg viewBox="0 0 24 24"></svg></button>`,
  '.pm-input': (s) => `<input class="pm-input" data-size="${s}" value="Hx" aria-label="A">`,
  '.pm-select': (s) => `<select class="pm-select" data-size="${s}" aria-label="A"><option>Hx</option></select>`,
  '.pm-search-trigger': (s) => `<button class="pm-search-trigger" data-size="${s}"><span class="pm-search-trigger-text">Hx</span></button>`,
  'pm-button': (s) => `<pm-button size="${s}" icon-start="star">Hx</pm-button>`,
  'pm-copy-button': (s) => `<pm-copy-button size="${s}" value="a"></pm-copy-button>`,
  'pm-share-button': (s) => `<pm-share-button size="${s}" value="a"></pm-share-button>`,
  'pm-input': (s) => `<pm-input size="${s}" value="Hx" label="A" hide-label clearable><span slot="start">Hx</span></pm-input>`,
  'pm-number-input': (s) => `<pm-number-input size="${s}" value="11" label="A" hide-label></pm-number-input>`,
  'pm-select': (s) => `<pm-select size="${s}" label="A" hide-label><option>Hx</option></pm-select>`,
  'pm-combobox': (s) => `<pm-combobox size="${s}" label="A" hide-label value="a" clearable><option value="a">Hx</option></pm-combobox>`,
  'pm-date-picker': (s) => `<pm-date-picker size="${s}" label="A" hide-label placeholder="Hx"></pm-date-picker>`,
  'pm-time-picker': (s) => `<pm-time-picker size="${s}" label="A" hide-label placeholder="Hx"></pm-time-picker>`,
  'pm-color-picker': (s) => `<pm-color-picker size="${s}" label="A" hide-label value="#7c5cff"></pm-color-picker>`,
  'pm-phone-input': (s) => `<pm-phone-input size="${s}" label="A" hide-label country="GB" value="+4411"></pm-phone-input>`,
  'pm-cascader': (s) => `<pm-cascader size="${s}" label="A" hide-label placeholder="Hx"></pm-cascader>`,
  'pm-tree-select': (s) => `<pm-tree-select size="${s}" label="A" hide-label placeholder="Hx"></pm-tree-select>`,
  'pm-segmented': (s) => `<pm-segmented size="${s}" label="A"><pm-segment value="a"><pm-icon name="star"></pm-icon>Hx</pm-segment><pm-segment value="b">Hx</pm-segment></pm-segmented>`,
  'pm-theme-switch': (s) => `<pm-theme-switch size="${s}" show-labels></pm-theme-switch>`,
  'pm-toggle': (s) => `<pm-toggle size="${s}"><pm-icon name="star"></pm-icon>Hx</pm-toggle>`,
  'pm-toggle-group': (s) => `<pm-toggle-group size="${s}" label="A"><pm-toggle value="a">Hx</pm-toggle></pm-toggle-group>`,
};
/** What else has a size: not a control in a row of controls, or a scale of its own. */
const OTHER_SIZES = {
  'a picture or a mark': ['pm-avatar', 'pm-avatar-group', 'pm-icon', 'pm-indicator', 'pm-spinner', 'pm-status'],
  'a box': ['pm-card', 'pm-dialog', 'pm-drawer'],
  'a chip, a key or a figure': ['pm-badge', 'pm-countdown', 'pm-kbd', 'pm-stat', 'pm-tag'],
  'a track': ['pm-meter', 'pm-progress', 'pm-range-slider', 'pm-slider'],
  'a mark beside its text': ['pm-checkbox', 'pm-checkbox-group', 'pm-radio-group', 'pm-rating', 'pm-switch'],
  'its own scale: page numbers are a size smaller, a code box and a floating button larger, a text field has lines': ['pm-fab', 'pm-pagination', 'pm-pin-input', 'pm-textarea'],
};
/** The size of a control's text, as a step of the type scale. */
const TEXT = { xs: 'xs', sm: 'sm', md: 'sm', lg: 'md', xl: 'lg' } as const;
/** The size of its icons, on the icon scale: the first beside a text, the second where the icon is all there is. */
const ICON = { xs: ['sm', 'sm'], sm: ['sm', 'sm'], md: ['sm', 'md'], lg: ['md', 'lg'], xl: ['md', 'lg'] } as const;
/** Pictures and arrows in a control, which are as large as its text. */
const LIKE_TEXT = '.pm-phone-flag, .pm-combobox-icon > svg, .pm-phone-country > svg';
const SIZES = Object.keys(TEXT) as (keyof typeof TEXT)[];
/** The values an attribute takes on each element that has it, as the reference lists them. */
const valuesOf = (name: string) => new Map(manifest.components.flatMap(({ tag, attributes }) => {
  const values = attributes.flatMap((a): readonly string[] => (a.name === name && 'values' in a ? a.values : []));
  return values.length ? [[tag as string, values] as const] : [];
}));
const sizesOf = valuesOf('size');

describe('one size on every control', () => {
  const at = (control: string) => sizesOf.get(control) ?? SIZES;
  const sheet = (sizes: (control: string) => readonly string[]) => Object.entries(CONTROLS).flatMap(([control, html]) => sizes(control).map((s) => `<div data-control="${control}" data-at="${s}">${html(s)}</div>`)).join('');

  test('a size is one height, one size of text and one of icons, whatever the size of the text around it', async () => {
    const other = Object.values(OTHER_SIZES).flat();
    expect([...sizesOf.keys()].filter((tag) => !CONTROLS[tag] && !other.includes(tag))).toEqual([]);
    expect(other.filter((tag) => !sizesOf.has(tag))).toEqual([]);
    for (const around of ['12px', '22px']) {
      const { page, errors } = await openLooks(browser, repo.port, `<div style="font-size: ${around}">${sheet(at)}</div>`);
      const wrong = await page.evaluate(({ TEXT, ICON, LIKE_TEXT }) => {
        const root = getComputedStyle(document.documentElement);
        const px = (value: string) => { const probe = document.body.appendChild(document.createElement('div')); probe.style.cssText = `position: absolute; inline-size: ${value}`; const { width } = probe.getBoundingClientRect(); probe.remove(); return width; };
        return [...document.querySelectorAll<HTMLElement>('[data-control]')].flatMap((cell) => {
          const size = cell.dataset.at as keyof typeof TEXT;
          const control = cell.firstElementChild!;
          const high = px(root.getPropertyValue(`--pm-control-height-${size}`));
          const text = px(root.getPropertyValue(`--pm-font-size-${TEXT[size]}`));
          const { height } = control.getBoundingClientRect();
          const texts = window.looks.texts(control);
          const icon = px(root.getPropertyValue(`--pm-icon-${ICON[size][texts.length ? 0 : 1]}`));
          return [
            ...(Math.abs(height - high) > 0.1 ? [`${cell.dataset.control} ${size}: ${height} px high, not ${high}`] : []),
            ...texts.filter((t) => !t.by.matches(LIKE_TEXT) && Math.abs(t.size - text) > 0.1).map((t) => `${size}: ${t.name} has text of ${t.size} px, not ${text}`),
            ...window.looks.inside(control).filter((el) => el.matches('svg[viewBox="0 0 24 24"]') && !el.matches(LIKE_TEXT) && Math.abs(el.getBoundingClientRect().width - icon) > 0.1)
              .map((el) => `${size}: ${window.looks.name(el)} is an icon of ${el.getBoundingClientRect().width} px, not ${icon}`),
          ];
        });
      }, { TEXT, ICON, LIKE_TEXT });
      expect(errors).toEqual([]);
      expect([...new Set(wrong)]).toEqual([]);
    }
  });

  test('on a touch screen every text in a field has the size that keeps the page from zooming in, also what stands before and after it', async () => {
    const FIELDS = Object.keys(CONTROLS).filter((control) => /input|select|combobox|picker|cascader/.test(control));
    expect(FIELDS.length).toBeGreaterThan(10);
    const { page } = await openLooks(browser, repo.port, sheet((control) => (FIELDS.includes(control) ? at(control) : [])), { hasTouch: true, isMobile: true });
    const wrong = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-control]')].flatMap((cell) => {
      const sizes = new Set(window.looks.texts(cell.firstElementChild!).filter((t) => !t.by.matches('.pm-phone-flag')).map((t) => t.size));
      return sizes.size === 1 && Math.min(...sizes) >= 16 ? [] : [`${cell.dataset.control} ${cell.dataset.at}: ${[...sizes].join(', ')} px`];
    }));
    expect(wrong).toEqual([]);
    // Whatever is typed in, in every demo. The characters of a code are as large as with a mouse.
    const demos = async (touch: boolean) => {
      const { page } = await openLooks(browser, repo.port, DEMOS, touch ? { hasTouch: true, isMobile: true } : {});
      return page.evaluate(() => window.looks.all().filter((el) => el.matches('input:not([type="checkbox"], [type="radio"], [type="range"], [type="file"]), textarea, select, [contenteditable="true"]'))
        .map((el) => ({ name: window.looks.name(el), size: parseFloat(getComputedStyle(el).fontSize) })));
    };
    const [finger, mouse] = [await demos(true), await demos(false)];
    expect(finger.length).toBeGreaterThan(30);
    expect(finger.filter(({ size }) => size < 16).map(({ name, size }) => `${name}: ${size} px`)).toEqual([]);
    const codes = (fields: typeof finger) => fields.filter(({ name }) => name.includes('pm-pin-cell')).map(({ size }) => size);
    expect(codes(finger).length).toBeGreaterThan(3);
    expect(codes(finger)).toEqual(codes(mouse));
  });

  test('controls beside each other in a line of text are in the middle of it, also those that draw only icons', async () => {
    const icon = '<svg viewBox="0 0 24 24"></svg>';
    const { page } = await openLooks(browser, repo.port, ['12px', '16px', '22px'].map((size) => `<p style="font-size: ${size}; white-space: nowrap"><pm-button>Save</pm-button> <pm-button icon="star" label="Star"></pm-button>
      <pm-copy-button value="a"></pm-copy-button> <pm-share-button value="a"></pm-share-button> <pm-theme-switch></pm-theme-switch> <pm-notification-center></pm-notification-center>
      <pm-segmented label="A"><pm-segment value="a">Hx</pm-segment></pm-segmented> <pm-toggle>Bold</pm-toggle> <pm-toggle><pm-icon name="star"></pm-icon></pm-toggle>
      <pm-toggle-group label="A"><pm-toggle value="a"><pm-icon name="star"></pm-icon></pm-toggle></pm-toggle-group> <pm-rating label="A" value="3"></pm-rating>
      <pm-avatar-group><pm-avatar name="Ada Lovelace"></pm-avatar></pm-avatar-group> <pm-avatar name="Ada Lovelace"></pm-avatar> <pm-tag>New</pm-tag> <pm-badge>New</pm-badge> <pm-status>New</pm-status>
      <button class="pm-button">Save</button> <button class="pm-button" data-icon aria-label="A">${icon}</button> <button class="pm-toggle">Bold</button> <button class="pm-toggle" aria-label="A">${icon}</button>
      <button class="pm-search-trigger"><span class="pm-search-trigger-text">Search</span></button></p>`).join(''));
    const off = await page.evaluate(() => [...document.querySelectorAll('p')].flatMap((p) => {
      const middle = (el: Element) => { const { top, bottom } = el.getBoundingClientRect(); return (top + bottom) / 2; };
      return [...p.children].filter((el) => Math.abs(middle(el) - middle(p.children[0]!)) > 0.6).map((el) => `${p.style.fontSize}: ${el.localName}.${el.className} ${el.textContent?.trim()} ${(middle(el) - middle(p.children[0]!)).toFixed(1)}`);
    }));
    expect(off).toEqual([]);
  });

  test('in a row that centres its parts every control is in the middle of it, a box and a switch too', async () => {
    const label = 'label="A" hide-label';
    const { page } = await openLooks(browser, repo.port, SIZES.map((s) => `<div data-at="${s}" style="display: flex; align-items: center; gap: 1rem"><pm-button size="${s}">Hx</pm-button>
      <pm-checkbox size="${s}">Hx</pm-checkbox><pm-checkbox size="${s}" ${label}></pm-checkbox><pm-switch size="${s}">Hx</pm-switch><pm-switch size="${s}" ${label}></pm-switch>
      <pm-radio-group size="${s}" ${label}><pm-radio value="a">Hx</pm-radio></pm-radio-group><pm-input size="${s}" ${label}></pm-input><pm-select size="${s}" ${label}></pm-select><pm-slider size="${s}" ${label}></pm-slider></div>`).join(''));
    const off = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-at]')].flatMap((row) => {
      const middle = (el: Element) => { const { top, bottom } = el.getBoundingClientRect(); return (top + bottom) / 2; };
      const line = middle(row.children[0]!);
      return [...row.children].flatMap((el) => {
        const seen = el.shadowRoot!.querySelector('.pm-check-label, [data-control]') ?? el;
        return Math.abs(middle(seen) - line) > 0.6 ? [`${row.dataset.at}: ${el.localName} ${(middle(seen) - line).toFixed(1)}`] : [];
      });
    }));
    expect(off).toEqual([]);
    // One below the other they are at least a line of the page apart.
    const low = await page.evaluate(() => [...document.querySelectorAll('pm-checkbox, pm-switch')].filter((el) => el.getBoundingClientRect().height < parseFloat(getComputedStyle(el).lineHeight) - 0.1).length);
    expect(low).toBe(0);
  });

  test('the text of a field starts at one place and stands on one line at each size, in each density', async () => {
    const FIELDS = ['.pm-input', '.pm-select', '.pm-search-trigger', 'pm-select', 'pm-combobox', 'pm-date-picker', 'pm-time-picker', 'pm-cascader', 'pm-tree-select'];
    for (const density of ['compact', 'default', 'comfortable']) {
      const { page } = await openLooks(browser, repo.port, `<div data-density="${density}">${sheet((control) => (FIELDS.includes(control) ? at(control) : []))}</div>`);
      const got = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-control]')].map((cell) => {
        const box = cell.firstElementChild!.getBoundingClientRect();
        const [text] = window.looks.texts(cell.firstElementChild!);
        return { control: cell.dataset.control!, size: cell.dataset.at!, start: (text?.start ?? 0) - box.left, line: (text?.middle ?? 0) - box.top };
      }));
      const wrong = got.filter(({ size, start, line }) => {
        const input = got.find((g) => g.control === '.pm-input' && g.size === size)!;
        // The browser puts the letters of a line on a whole pixel: with some fonts they are up to one off its middle.
        return Math.abs(start - input.start) > 0.6 || Math.abs(line - input.line) >= 1;
      });
      expect(wrong.map((g) => ({ ...g, density, input: got.find((i) => i.control === '.pm-input' && i.size === g.size) }))).toEqual([]);
      // A denser field has less room beside its text at every size.
      if (density === 'compact') for (const size of SIZES) expect(got.find((g) => g.control === '.pm-input' && g.size === size)!.start).toBeLessThan({ xs: 6.9, sm: 8.7, md: 12.5, lg: 16.5, xl: 20.5 }[size]);
    }
  });

  test('a button in a field is as far from its line above, below and at the end, at every size, pressed over its whole height and no smaller target than 24 px', async () => {
    const PARTS = { 'pm-input': '.pm-input-action', 'pm-date-picker': '.pm-input-action', 'pm-time-picker': '.pm-input-action', 'pm-color-picker': '.pm-color-swatch', 'pm-combobox': '.pm-input-action', 'pm-number-input': '.pm-number-step' };
    for (const density of ['compact', 'default', 'comfortable']) {
      const { page } = await openLooks(browser, repo.port, `<div data-density="${density}">${sheet((control) => (control in PARTS ? at(control) : []))}</div>`);
      const wrong = await page.evaluate((PARTS) => [...document.querySelectorAll<HTMLElement>('[data-control]')].flatMap((cell) => {
        const control = cell.dataset.control as keyof typeof PARTS;
        const field = cell.firstElementChild!;
        field.scrollIntoView({ block: 'center' });
        const box = field.getBoundingClientRect();
        const part = field.shadowRoot!.querySelector(PARTS[control])!;
        const b = part.getBoundingClientRect();
        // In a small field its box is larger than what is seen of it: its ground, or the colour in it.
        const colour = part.querySelector('.pm-color-preview');
        const room = colour ? colour.getBoundingClientRect().top - b.top : control === 'pm-number-input' ? 0 : parseFloat(getComputedStyle(part).paddingTop);
        const top = b.top - box.top + room, bottom = box.bottom - b.bottom + room, side = Math.min(b.left - box.left, box.right - b.right) + room;
        const hit = field.shadowRoot!.elementFromPoint((b.left + b.right) / 2, box.top + 2);
        const say = `${control} ${cell.dataset.at}: ${top.toFixed(1)} above, ${bottom.toFixed(1)} below, ${side.toFixed(1)} beside`;
        return [
          ...(Math.min(b.width, b.height) < Math.min(24, box.height - (control === 'pm-number-input' ? 2 : 0)) - 0.1 ? [`${control} ${cell.dataset.at}: a target of ${b.width.toFixed(1)} by ${b.height.toFixed(1)}`] : []),
          // The cross of a combobox stands where its arrow does, so it is further from the end.
          ...(top < 0.9 || Math.abs(top - bottom) > 0.6 || (control === 'pm-combobox' ? side < 0.9 : Math.abs(top - side) > 0.6) ? [say] : []),
          ...(part.contains(hit) || control === 'pm-color-picker' ? [] : [`${say}: a press at the field's edge misses it`]),
        ];
      }), PARTS);
      expect(wrong).toEqual([]);
    }
  });

  test('a slider and a range slider have one thumb at each size, as large as a checkbox and of one shape, on a groove from edge to edge', async () => {
    const wrong: string[] = [];
    const shapes: number[] = [];
    // With a mouse and on a touch screen, where the box around both is as high as a finger needs it.
    for (const [height, touch] of [[24, {}], [44, { hasTouch: true, isMobile: true }]] as const) {
      const { page } = await openLooks(browser, repo.port, SIZES.map((s) => `<div data-at="${s}" style="inline-size: 20rem; padding: 1rem"><pm-checkbox size="${s}">A</pm-checkbox>
        <pm-slider size="${s}" label="A" value="25"></pm-slider><pm-range-slider size="${s}" label="A" value="25,75"></pm-range-slider></div>`).join(''), { deviceScaleFactor: 4, ...touch });
      for (const density of ['1', '0.8']) {
        await page.evaluate((density) => document.documentElement.style.setProperty('--pm-density', density), density);
        for (const size of SIZES) for (const part of ['.pm-slider', '.pm-range']) {
          const row = page.locator(`[data-at="${size}"]`);
          const want = (await row.locator('.pm-checkbox').boundingBox())!.height;
          await row.locator(part).evaluate((el) => el.scrollIntoView({ block: 'center' }));
          const box = (await row.locator(part).boundingBox())!;
          const seen = await picture(page, { ...box, y: box.y - 3, height: height + 6 });
          /** Where the ink of one line of pixels begins and ends. The line of a thumb is as strong as the groove before it. */
          const line = (y: number, to: number, least: number) => { const all = Array.from({ length: to }, (_, x) => x).filter((x) => distance(seen.at(x, y), seen.at(0, 0)) > least); return [all[0] ?? to, (all.at(-1) ?? 0) + 1] as const; };
          // The first thumb is in the first half.
          const half = Math.floor(seen.width / 2);
          const rows = Array.from({ length: seen.height }, (_, y) => y).filter((y) => { const [from, to] = line(y, half, 150); return to > from; });
          const [top = 0, bottom = 0] = [rows[0], rows.at(-1)];
          const [from, to] = line(top + Math.round(rows.length / 8), half, 150);
          shapes.push((to - from) / rows.length);
          const middle = (top + bottom + 1) / 2;
          const groove = line(Math.round(middle), seen.width, 40);
          const at = { box: box.height, size: rows.length / seen.scale, middle: middle / seen.scale - 3, start: groove[0] / seen.scale, end: (seen.width - groove[1]) / seen.scale };
          if (at.box !== height || Math.abs(at.size - want) > 1.1 || Math.abs(at.middle - height / 2) > 0.6 || at.start > 1 || at.end > 1) wrong.push(`${part} ${size}, density ${density}: ${JSON.stringify(at)}, a checkbox ${want}`);
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(Math.max(...shapes) - Math.min(...shapes), shapes.map((s) => s.toFixed(2)).join(' ')).toBeLessThan(0.1);
  });

  test('a link button begins and ends with its words at every size, before the element starts too', async () => {
    const html = SIZES.map((size) => `<p><pm-button variant="link" size="${size}">All orders</pm-button></p><p><a class="pm-button" data-variant="link" data-size="${size}" href="#orders">All orders</a></p>`).join('');
    /** Each button: how far its words are from its start and its end, and how wide it is. */
    const read = (page: Page) => page.evaluate(() => [...document.querySelectorAll('#stage p')].map((p) => {
      const el = p.firstElementChild!, box = el.getBoundingClientRect(), words = document.createRange();
      words.selectNodeContents(el);
      const text = words.getBoundingClientRect();
      return { size: el.getAttribute('size') ?? el.getAttribute('data-size'), start: Math.round(text.left - p.getBoundingClientRect().left), end: Math.round(box.right - text.right), width: Math.round(box.width) };
    }));
    const { page } = await openLooks(browser, repo.port, html);
    const drawn = await read(page);
    const line = await page.evaluate(() => Math.round(parseFloat(getComputedStyle(document.querySelector('a.pm-button')!).borderInlineStartWidth)));
    expect(drawn.filter(({ start, end }) => start !== line || end !== line)).toEqual([]);
    const before = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    await before.route(/prismora\.standalone\.js$/, (route) => route.abort());
    await before.goto(`http://localhost:${repo.port}/tests/fixtures/workflows.html`);
    await before.evaluate((html) => { document.getElementById('stage')!.innerHTML = html; }, html);
    expect(await before.evaluate(() => document.querySelector('pm-button')!.matches(':defined'))).toBe(false);
    expect(await read(before)).toEqual(drawn);
  });

  test('a value beside a label goes under it as a whole where there is no room for both', async () => {
    const { page, errors } = await openLooks(browser, repo.port, `<div id="narrow" style="display: grid; gap: 1rem"><pm-meter label="API calls" value="21300" max="20000" value-text="21,300 of 20,000"></pm-meter>
      <pm-progress label="Uploading the photographs" value="62" show-value></pm-progress><pm-range-slider label="Price" min="0" max="10000" value="[1000, 8000]" show-value></pm-range-slider></div>`);
    const broken: string[] = [];
    let under = 0;
    for (const width of [400, 260, 200, 170, 150, 130, 118]) {
      await page.evaluate((width) => { document.getElementById('narrow')!.style.inlineSize = `${width}px`; }, width);
      await updated(page);
      const heads = await page.evaluate(() => window.looks.all().filter((el) => el.matches('.pm-meter-head, .pm-progress-head, .pm-range-head')).map((head) => {
        const [label, value] = [...head.children].map((el) => {
          const text = document.createRange();
          text.selectNodeContents(el);
          return { ...text.getBoundingClientRect().toJSON() as DOMRect, lines: new Set([...text.getClientRects()].map((r) => Math.round(r.top))).size };
        });
        return { name: head.className, label: label!, value: value!, box: head.getBoundingClientRect().toJSON() as DOMRect };
      }));
      expect(heads).toHaveLength(3);
      for (const { name, label, value, box } of heads) {
        if (value.lines > 1) broken.push(`${name} at ${width} px: the value stands on ${value.lines} lines`);
        const beside = value.top < label.bottom - 1;
        // Beside a label that has its whole line, at the end; or below it, at the start.
        if (beside ? label.lines > 1 || Math.abs(value.right - box.right) > 1 : Math.abs(value.left - box.left) > 1) broken.push(`${name} at ${width} px: ${JSON.stringify({ label, value })}`);
        if (!beside) under++;
      }
    }
    expect(errors).toEqual([]);
    expect(broken).toEqual([]);
    expect(under).toBeGreaterThan(5);
  });

  test('an empty select is as quiet as an empty field, and its options are not', async () => {
    for (const mode of ['light', 'dark'] as const) {
      const options = '<option value="a">Admin</option><option value="b">Guest</option>';
      const { page } = await openLooks(browser, repo.port, `<input class="pm-input" placeholder="A role"><pm-select id="empty" label="A" placeholder="A role">${options}</pm-select>
        <pm-select id="full" label="A" placeholder="A role" value="b">${options}</pm-select><select class="pm-select"><option value="" disabled hidden selected>A role</option>${options}</select>`, { mode });
      const got = await page.evaluate(() => {
        const colour = (el: Element) => window.looks.look(el).text;
        const quiet = window.looks.colours(document.querySelector('.pm-input')!, [getComputedStyle(document.querySelector('.pm-input')!, '::placeholder').color])[0];
        const of = (id: string) => document.querySelector(id)!.shadowRoot!.querySelector('select')!;
        return { quiet, loud: colour(document.querySelector('.pm-input')!), empty: colour(of('#empty')), full: colour(of('#full')), page: colour(document.querySelector('select')!), option: colour(document.querySelector('select option:last-child')!) };
      });
      expect(got.quiet).not.toBe(got.loud);
      expect(got).toEqual({ ...got, empty: got.quiet!, page: got.quiet!, full: got.loud, option: got.loud });
    }
  });
});

/** Whatever is pressed or typed in, as a person meets it: by its tag, or by the role it says it has. */
const PARTS = `a[href], button, summary, select, textarea, input:not([type="file"]), label:has(input, select), canvas, .pm-check-label, [role="button"], [role="option"], [role="tab"], [role="gridcell"]:not(td), [role="treeitem"],
  [role^="menuitem"], .pm-segment, .pm-toggle, .pm-tree-row, .pm-dropzone, .pm-kanban-card`;
/** The colours a part takes from the theme, whatever element draws it. */
const COLOURS = {
  fill: 'var(--pm-sf-hover)', pressed: 'var(--pm-sf-active)', text: 'var(--pm-color-fg)', line: 'var(--pm-color-accent-border-strong)', tick: 'var(--pm-tone-border-strong)', focus: 'var(--pm-color-ring)',
  solid: 'var(--pm-tone-solid-hover)', soft: 'var(--pm-tone-soft-hover)', softer: 'var(--pm-tone-soft)', share: 'color-mix(in oklab, currentColor 10%, transparent)', neutral: 'var(--pm-sf-neutral)',
  float: 'color-mix(in oklab, var(--pm-sf-raise-bg), var(--pm-color-fg) 6%)', subtle: 'color-mix(in oklab, var(--pm-sf-subtle), var(--pm-color-fg) 5%)',
};
const OFF = ':disabled, [aria-disabled="true"], [data-disabled]';
/** Chosen already: the mouse has nothing more to say. */
const CHOSEN = '[aria-selected="true"], [aria-current]:not([aria-current="false"]), [aria-checked="true"], :checked, [aria-pressed="true"], label:has(:checked)';
/** What does not change its colours under the mouse, and why. It may only get shorter. */
const STILL: Record<string, string> = {
  '.pm-check-label': 'the box in it answers', '.pm-dt-hit': 'the box in it answers', '.pm-dt-search': 'the field in it answers', '.pm-list-main': 'its row answers', '.pm-image-zoom': 'a picture keeps its colours, and the cursor says it opens',
  '.pm-slider': 'its thumb answers', '.pm-combobox > input': 'the box around it answers', '.pm-composer textarea': 'the box around it answers', 'canvas': 'the box around it answers',
};
/** Pressed, but not by a change of size: a heading, a track, a field and a part of one, and words in a text. It may only get shorter. */
const FIRM = ['.pm-check-label:not([data-card])', '.pm-dt-hit', '.pm-list-main', '.pm-image-zoom', '.pm-slider', '.pm-switch', 'select', 'summary', '.pm-collapsible-trigger', '.pm-picker-trigger', '.pm-dt-select', '.pm-phone-country', '.pm-number-step', '.pm-toc a', 'a:not([class])'];

/** How a part answers the mouse, in the words of the recipes; `other` says what it did instead. */
function answer({ rest, hover, colours: c }: Answer): string {
  const is = (colour: string, ...names: (keyof typeof COLOURS)[]) => names.some((n) => sameColour(colour, c[n] ?? ''));
  // A line under it that is not drawn changes with the text, and a line around it that has the text's colour too.
  const changed = (Object.keys(rest) as (keyof typeof rest)[]).filter((k) => rest[k] !== hover[k] && !(k === 'line' && hover.line === hover.text) && !(k === 'under' && hover.under.startsWith('none')));
  const only = (...keys: string[]) => changed.every((k) => keys.includes(k));
  if (!changed.length) return 'still';
  if (only('fill', 'text', 'line') && is(hover.fill, 'fill', 'soft', 'softer', 'solid', 'share', 'float', 'subtle') && (hover.line === rest.line || is(hover.line, 'line', 'text'))) return 'filled';
  if (only('line') && is(hover.line, 'line', 'tick')) return 'outlined';
  if (only('text', 'under') && (hover.text === rest.text || is(hover.text, 'text'))) return 'words';
  if (only('size', 'text') && hover.size === '1.1') return 'grown';
  return `other: ${changed.map((k) => `${k} ${rest[k]} → ${hover[k]}`).join(', ')}`;
}

/** Sets `attr` on every element that takes it, and marks each part in them with the elements it is in (`data-its`, the nearest first). Gives their tags. */
async function turnOn(page: Page, attr: 'disabled' | 'readonly'): Promise<string[]> {
  const tags = await page.evaluate((attr) => {
    const on = window.looks.all().filter((el) => el.localName.startsWith('pm-') && attr in el);
    for (const el of on) el.setAttribute(attr, '');
    return [...new Set(on.map((el) => el.localName))];
  }, attr);
  await updated(page);
  await page.evaluate((attr) => {
    for (const el of window.looks.all()) {
      const its: string[] = [];
      for (let up: Element | null = el; up; up = window.looks.up(up)) if (up.localName.startsWith('pm-') && up.hasAttribute(attr) && !its.includes(up.localName)) its.push(up.localName);
      if (its.length) el.setAttribute('data-its', its.join(' '));
    }
  }, attr);
  return tags;
}
/** How far a part's fill goes under the mouse, as it is seen over what it lies on: 0 to 255, in the colour that goes furthest. */
function step({ rest, hover }: Answer, ground: string): number {
  const [from, to, under] = [rest.fill, hover.fill, ground].map((colour) => colour.split(' ').map(Number));
  const seen = (fill: number[] = []) => [0, 1, 2].map((i) => (fill[i]! * fill[3]! + under![i]! * (255 - fill[3]!)) / 255);
  return Math.max(...seen(from).map((v, i) => Math.abs(v - seen(to)[i]!)));
}
const quiet = (p: Answer) => (Object.keys(p.rest) as (keyof typeof p.rest)[]).filter((k) => k !== 'cursor' && p.rest[k] !== p.hover[k]);

/** Everything that has an arrow: where it stands (in the whole of `box`, or at the end of its line), where it points (`after`: to the end of the line, `before`: to its start) and what is pressed first, and to open it. */
const OPTIONS = '[{"value":"a","label":"A","children":[{"value":"b","label":"B"}]}]';
const ARROWS: Record<string, { html: string; box: string; end?: true; first?: string; points: 'down' | 'after' | 'before'; press?: string; then?: 'up' | 'down' }> = {
  'a part of an accordion': { html: '<pm-accordion><pm-accordion-item heading="More">Text.</pm-accordion-item></pm-accordion>', box: 'summary', end: true, points: 'down', press: 'summary', then: 'up' },
  'a heading that folds': { html: '<details class="pm-details"><summary>More</summary><p>Text.</p></details>', box: 'summary', end: true, points: 'down', press: 'summary', then: 'up' },
  'a collapsible': { html: '<pm-collapsible heading="More">Text.</pm-collapsible>', box: '.pm-collapsible-chevron', points: 'down', press: '.pm-collapsible-trigger', then: 'up' },
  'a folded table of contents': { html: '<pm-toc label="Here" collapse><nav class="pm-toc" aria-label="Here"><a href="#a">A</a></nav></pm-toc>', box: '.pm-toc-toggle > svg', points: 'down', press: '.pm-toc-toggle', then: 'up' },
  'the months of a calendar': { html: '<pm-calendar></pm-calendar>', box: '.pm-calendar-title > svg', points: 'down', press: '.pm-calendar-title', then: 'up' },
  'a submenu': { html: '<button popovertarget="menu">Open</button><pm-menu id="menu"><button role="menuitem" popovertarget="sub">Move</button><pm-menu id="sub"><button role="menuitem">Here</button></pm-menu></pm-menu>', first: 'button[popovertarget="menu"]', box: '[popovertarget="sub"]', end: true, points: 'after' },
  'the field of a cascader': { html: '<pm-cascader label="A"></pm-cascader>', box: '.pm-picker-trigger', end: true, points: 'down' },
  'the field of a list with branches': { html: '<pm-tree-select label="A"></pm-tree-select>', box: '.pm-picker-trigger', end: true, points: 'down' },
  'the next column of a cascader': { html: `<pm-cascader label="A" options='${OPTIONS}'></pm-cascader>`, first: '.pm-picker-trigger', box: '.pm-option', end: true, points: 'after' },
  'a branch of a list': { html: `<pm-tree-select label="A" options='${OPTIONS}'></pm-tree-select>`, first: '.pm-picker-trigger', box: '.pm-tree-twist', points: 'after', press: '.pm-tree-twist', then: 'down' },
  'a branch of a tree': { html: '<pm-tree label="A"><pm-tree-item label="A"><pm-tree-item label="B"></pm-tree-item></pm-tree-item></pm-tree>', box: '.pm-tree-toggle', points: 'after', press: '.pm-tree-toggle', then: 'down' },
  'a part of a navigation': { html: '<pm-nav label="A"><pm-nav-item label="A"><pm-nav-item href="#b" label="B"></pm-nav-item></pm-nav-item></pm-nav>', box: '.pm-nav-chevron', points: 'after', press: '.pm-nav-link', then: 'down' },
  'a row of a table': { html: `<pm-data-table label="A" expandable columns='[{"key":"id","label":"A"}]' rows='[{"id":"1"}]'></pm-data-table>`, box: '.pm-dt-expand', points: 'after', press: '.pm-dt-expand', then: 'down' },
  'the way back in a bar': { html: '<pm-app-bar heading="A" back="#a" show-back="always" data-static></pm-app-bar>', box: '.pm-app-bar-btn', points: 'before' },
  'the month before': { html: '<pm-calendar></pm-calendar>', box: '.pm-calendar-btn:not(.pm-calendar-title) >> nth=0', points: 'before' },
  'the month after': { html: '<pm-calendar></pm-calendar>', box: '.pm-calendar-btn:not(.pm-calendar-title) >> nth=1', points: 'after' },
  'the page before': { html: '<pm-pagination pages="9" page="4"></pm-pagination>', box: '.pm-page-btn svg >> nth=0', points: 'before' },
  'the page after': { html: '<pm-pagination pages="9" page="4"></pm-pagination>', box: '.pm-page-btn svg >> nth=1', points: 'after' },
  'the picture after': { html: '<pm-carousel label="A" style="inline-size: 20rem"><div style="block-size: 6rem">1</div><div>2</div></pm-carousel>', box: '.pm-carousel-nav[data-dir="next"] > svg', points: 'after' },
};

/** Every list that opens: what is pressed for it, and its rows. One of them is chosen. */
const PEOPLE = ['Admin', 'Editor', 'Guest'];
const PEOPLE_JSON = JSON.stringify(PEOPLE.map((label) => ({ value: label, label })));
const GROUP = `<optgroup label="Team">${PEOPLE.map((n) => `<option value="${n}"${n === 'Editor' ? ' selected' : ''}>${n}</option>`).join('')}</optgroup>`;
const LISTS: Record<string, { html: string; first: string; row: string; group?: true }> = {
  'a combobox': { html: `<pm-combobox label="A" value="Editor">${GROUP}</pm-combobox>`, first: 'input', row: '.pm-option', group: true },
  'a select': { html: `<pm-select label="A" value="Editor">${GROUP}</pm-select>`, first: 'select', row: 'option', group: true },
  'a large select': { html: `<pm-select size="xl" label="A" value="Editor">${GROUP}</pm-select>`, first: 'select', row: 'option', group: true },
  'a select of the page': { html: `<select class="pm-select" aria-label="A">${GROUP}</select>`, first: 'select', row: 'option', group: true },
  'a cascader': { html: `<pm-cascader label="A" value="Editor" options='${PEOPLE_JSON}'></pm-cascader>`, first: '.pm-picker-trigger', row: '.pm-option' },
  'a tree select': { html: `<pm-tree-select label="A" value="Editor" options='${PEOPLE_JSON}'></pm-tree-select>`, first: '.pm-picker-trigger', row: '.pm-option' },
  'the countries of a phone number': { html: '<pm-phone-input label="A" country="GB"></pm-phone-input>', first: '.pm-phone-country', row: '.pm-option' },
  'a transfer list': { html: `<pm-transfer label="A" options='${PEOPLE_JSON}'></pm-transfer>`, first: '.pm-option >> nth=1', row: '.pm-option' },
  'a menu': { html: `<button popovertarget="people">A</button><pm-menu id="people">${PEOPLE.map((n) => `<button role="menuitemcheckbox" aria-checked="${n === 'Editor'}">${n}</button>`).join('')}</pm-menu>`, first: 'button', row: '[role="menuitemcheckbox"]' },
};

describe('one drawing for each meaning', () => {
  test('messages of every tone start at one place, their icon and their cross in the middle of the first line', async () => {
    const TONES = ['neutral', 'accent', 'secondary', 'info', 'success', 'warning', 'danger'];
    const { page, errors } = await openLooks(browser, repo.port, `<div style="inline-size: 22rem">${TONES.map((t) => `<pm-alert tone="${t}" heading="Saved" dismissible>A line of text.</pm-alert>
      <pm-alert tone="${t}" dismissible>Only a line.</pm-alert><pm-banner tone="${t}" dismissible>News</pm-banner>`).join('')}</div>`);
    for (const button of ['as with a mouse', '2.75rem']) {
      const got = await page.evaluate(async ({ TONES, button }) => {
        // A finger needs a larger button than the line is high.
        if (button.endsWith('rem')) document.documentElement.style.setProperty('--pm-control-height-xs', button);
        const { Prismora } = window as unknown as { Prismora: { toast(options: object): () => Promise<void> } };
        const read = () => window.looks.all().filter((el) => el.matches('.pm-alert, .pm-banner, .pm-toast') && window.looks.visible(el)).map((el) => {
          const box = el.getBoundingClientRect();
          // What is written in an element is its own, and only drawn in the box of its shadow root.
          const root = el.getRootNode();
          const whole = root instanceof ShadowRoot ? root.host : el;
          const parts = window.looks.inside(whole);
          const text = window.looks.texts(whole).filter((t) => !t.by.closest('button, .pm-alert-icon')).sort((a, b) => a.middle - b.middle)[0];
          const middles = parts.filter((p) => p.matches('svg')).map((p) => { const b = p.getBoundingClientRect(); return { width: b.width, off: (b.top + b.bottom) / 2 - (text?.middle ?? 0) }; });
          return { of: el.classList[0]!, start: Math.round(((text?.start ?? 0) - box.left) * 10) / 10, drawn: middles.length, off: middles.filter((m) => Math.abs(m.off) > 1 || m.width !== 16), letters: parts.filter((p) => p.matches('button, .pm-alert-icon, .pm-toast-icon') && p.textContent!.trim()).length };
        });
        const out = read();
        for (const tone of TONES) {
          const dismiss = Prismora.toast({ title: 'Saved', description: 'A line of text.', tone, duration: 0 });
          for (let k = 0; k < 3; k++) await new Promise(requestAnimationFrame);
          out.push(...read().filter((m) => m.of === 'pm-toast'));
          await dismiss();
        }
        return out;
      }, { TONES, button });
      for (const [of, drawn, count] of [['pm-alert', 2, 14], ['pm-toast', 2, 7], ['pm-banner', 1, 7]] as const) {
        const these = got.filter((m) => m.of === of);
        expect(these.length, `${of}, ${button}`).toBeGreaterThanOrEqual(count);
        expect(these.filter((m) => m.drawn !== drawn || m.off.length || m.letters || m.start !== these[0]!.start), `${of}, ${button}`).toEqual([]);
      }
    }
    // A text of the app's own for a tone stays.
    const own = await page.evaluate(async () => {
      const Alert = customElements.get('pm-alert') as unknown as { new (): HTMLElement & { updateComplete: Promise<unknown> }; icons: Record<string, string> };
      Alert.icons.info = 'i';
      const alert = document.body.appendChild(new Alert());
      await alert.updateComplete;
      return alert.shadowRoot?.querySelector('.pm-alert-icon')?.textContent?.trim();
    });
    expect(own).toBe('i');
    expect(errors).toEqual([]);
  });

  test('the buttons of an alert are a row with one gap: in the line of the title, or, as large as a finger needs them, with the room of the message', async () => {
    const buttons = (...names: string[]) => names.map((name) => `<pm-button slot="actions" size="xs" variant="outline">${name}</pm-button>`).join('');
    const html = `<pm-alert heading="Saved">A line.${buttons('Undo', 'View')}</pm-alert><pm-alert heading="Saved" dismissible>A line.${buttons('Undo')}</pm-alert><pm-alert heading="Saved" dismissible>A line.</pm-alert>`;
    for (const touch of [false, true]) {
      const { page } = await openLooks(browser, repo.port, html, touch ? { hasTouch: true, isMobile: true } : {});
      const alerts = await page.evaluate(() => [...document.querySelectorAll('pm-alert')].map((alert) => {
        const root = alert.shadowRoot!;
        const [box, title] = ['.pm-alert', '.pm-alert-title'].map((part) => root.querySelector(part)!.getBoundingClientRect());
        const row = [...alert.querySelectorAll('pm-button'), ...root.querySelectorAll('.pm-button')].map((b) => (b.shadowRoot?.querySelector('.pm-button') ?? b).getBoundingClientRect());
        const round = (value: number) => Math.round(value * 10) / 10 + 0; // no -0
        return {
          // Of each button: how far its middle is from the middle of the title, and the gap before it.
          off: row.map((b) => round((b.top + b.bottom - title!.top - title!.bottom) / 2)), gaps: row.slice(1).map((b, i) => round(b.left - row[i]!.right)),
          above: round(row[0]!.top - box!.top), beside: round(box!.right - row.at(-1)!.right),
        };
      }));
      const [two, both, cross] = alerts;
      expect([two!.gaps, both!.gaps], `one gap, touch ${touch}`).toEqual([[8], [8]]);
      expect(cross!.off, `a cross alone is in the line of the title, touch ${touch}`).toEqual([0]);
      for (const { off, above, beside } of [two!, both!]) {
        expect(new Set(off).size, `one line, touch ${touch}`).toBe(1);
        if (touch) expect(above, 'the room of the message above a button and beside it').toBe(beside);
        else expect(off[0]).toBe(0);
      }
    }
  });

  test('what closes, removes or clears has one cross', async () => {
    const { page } = await openLooks(browser, repo.port, `${DEMOS}<section data-demo="more"><pm-input label="A" value="a" clearable></pm-input><pm-tag removable>A</pm-tag><pm-alert dismissible>A</pm-alert><pm-banner dismissible>A</pm-banner>
      <pm-combobox label="A" value="a" clearable><option value="a">A</option></pm-combobox><pm-combobox label="A" multiple value="a"><option value="a">A</option></pm-combobox><pm-tabs label="A"><pm-tab closable>A</pm-tab><pm-tab-panel>A</pm-tab-panel></pm-tabs></section>`);
    await page.evaluate(() => { (window as unknown as { Prismora: { toast(options: object): void } }).Prismora.toast({ title: 'A', duration: 0 }); });
    await updated(page);
    // Moving something back to the other list and taking the format off a text are other things.
    const crosses = await page.evaluate(() => window.looks.all().filter((el) => el.matches('button[aria-label], .pm-tab-close') && !el.closest('.pm-transfer-actions, .pm-editor-toolbar') && !/\p{L}/u.test(el.textContent ?? '') && /^(?:Close|Dismiss|Remove|Clear|$)/.test(el.getAttribute('aria-label') ?? '')).map((el) => {
      const [drawing, ...more] = el.querySelectorAll('svg');
      return { name: window.looks.name(el), draws: more.length || el.textContent!.trim() ? 'something else' : `${drawing?.querySelector('path')?.getAttribute('d')}, ${drawing?.getAttribute('stroke-width')} wide` };
    }));
    const kinds = new Set(crosses.map((c) => c.name.replace(/^.*: /, '')));
    expect(kinds.size).toBeGreaterThan(9);
    expect(crosses.filter((c) => c.draws !== `${CLOSE}, 2 wide`)).toEqual([]);
    // Whatever an element draws can be seen (a path that is not part of the drawing draws nothing), in lines as wide as
    // the theme says for icons. A tick in a small box is bolder.
    const other = await page.evaluate(() => {
      document.documentElement.style.setProperty('--pm-icon-stroke', '1.25');
      return window.looks.all().flatMap((el) => {
        if (!(el instanceof SVGSVGElement) || el.getRootNode() === document || !window.looks.visible(el)) return [];
        const { width, height } = el.getBBox();
        const lines = el.matches('[viewBox="0 0 24 24"][stroke="currentColor"]:not([stroke-width="3"])') ? getComputedStyle(el).strokeWidth : '1.25px';
        return width + height === 0 || lines !== '1.25px' ? [`${window.looks.name(el)}: ${width} by ${height}, lines of ${lines}`] : [];
      });
    });
    expect(other).toEqual([]);
  });

  test('an icon alone in its box is in the middle of it, in every demo at every size', async () => {
    const { page, errors } = await openLooks(browser, repo.port);
    const off = new Set<string>();
    for (const size of ['', 'xs', 'sm', 'lg', 'xl']) {
      if (size) await page.evaluate((size) => { for (const el of window.looks.all()) { if (el.localName.startsWith('pm-') && el.localName !== 'pm-icon' && 'size' in el) el.setAttribute('size', size); if (el.localName === 'pm-tag') el.setAttribute('removable', ''); } }, size);
      await updated(page);
      const found = await page.evaluate(() => {
        const icons = window.looks.all().filter((el) => el.localName === 'svg' && window.looks.visible(el) && el.getBoundingClientRect().width < 40);
        const wrong = icons.flatMap((icon) => {
          // The first box around it that is pressed, filled or drawn by a line. One that is about square has nothing else in it.
          let box = window.looks.up(icon);
          for (; box; box = window.looks.up(box)) { const s = getComputedStyle(box); if (box.matches('button, a[href]') || !/, 0\)$|^transparent$/.test(s.backgroundColor) || parseFloat(s.borderTopWidth)) break; }
          if (!box) return [];
          const [i, b] = [icon.getBoundingClientRect(), box.getBoundingClientRect()];
          if (Math.abs(b.width - b.height) > 2 || b.width > 90) return [];
          const [x, y] = [(i.left + i.right - b.left - b.right) / 2, (i.top + i.bottom - b.top - b.bottom) / 2];
          return Math.max(Math.abs(x), Math.abs(y)) > 0.6 ? [`${window.looks.name(box)}: ${x.toFixed(1)}, ${y.toFixed(1)}`] : [];
        });
        return { icons: icons.length, wrong };
      });
      expect(found.icons).toBeGreaterThan(100);
      for (const f of found.wrong) off.add(`${size || 'as in the demo'}: ${f}`);
    }
    expect([...off]).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('a field that opens a list has one arrow at every size, also while it is off or only to be read: as far from its end, on the line of its text, and turned while it is open', async () => {
    const LIKE = 'pm-cascader', FIELDS = [LIKE, '.pm-select', 'pm-select', 'pm-tree-select', 'pm-combobox', 'pm-phone-input'];
    const wrong: string[] = [];
    // On a phone, with the patterns of one, pm-select is a button that opens a sheet.
    for (const [device, touch] of [['', {}], ['mobile', { viewport: { width: 390, height: 1200 }, hasTouch: true, isMobile: true }]] as const) {
      const { page } = await openLooks(browser, repo.port, ['md', 'lg'].map((s) => FIELDS.map((f) => `<div ${device} data-control="${f}" data-at="${s}">${CONTROLS[f]!(s).replace(' clearable', '')}</div>`).join('')).join(''), { deviceScaleFactor: 2, ...touch });
      const styled = await page.evaluate(() => CSS.supports('appearance', 'base-select'));
      for (const size of ['md', 'lg']) {
        const field = (f: string) => page.locator(`[data-control="${f}"][data-at="${size}"] > *`);
        const { height } = (await field(LIKE).boundingBox())!;
        const like = await ink(page, field(LIKE), height);
        expect(like).toMatchObject({ points: 'down' });
        for (const f of FIELDS.slice(1)) {
          // Where a browser draws a select and its list itself, the arrow is a picture: in one grey for light and dark, and it does not turn.
          const fixed = !styled && await field(f).evaluate((el) => !!(el.shadowRoot ?? el.parentElement!).querySelector('select'));
          // The country of a phone number stands before the number, so its arrow has another end.
          const [at, room] = f === 'pm-phone-input' ? [field(f).locator('.pm-phone-country > svg')] : [field(f), height];
          const differs = (got: Ink, from: Ink) => (['width', 'height', ...(room ? ['top', 'end'] as const : [])] as const).some((k) => Math.abs(got[k] - from[k]) > 0.6) || (!fixed && distance(got.colour, from.colour) > 24) || got.points !== 'down';
          const got = await ink(page, at, room);
          if (differs(got, like)) wrong.push(`${device} ${f} ${size}: ${JSON.stringify(got)}, a cascader ${JSON.stringify(like)}`);
          for (const state of ['disabled', 'readonly']) {
            for (const el of [field(LIKE), field(f)]) await el.evaluate((el, state) => el.setAttribute(state, ''), state);
            await updated(page);
            const [now, want] = [await ink(page, at, room), await ink(page, field(LIKE), height)];
            if (differs(now, want)) wrong.push(`${device} ${f} ${size}, ${state}: ${JSON.stringify(now)}, a cascader ${JSON.stringify(want)}`);
            for (const el of [field(LIKE), field(f)]) await el.evaluate((el, state) => el.removeAttribute(state), state);
            await updated(page);
          }
          if (!room || fixed || device) continue;
          await (f === '.pm-select' ? field(f) : field(f).locator('select, .pm-picker-trigger, input').first()).click();
          await updated(page);
          const open = await ink(page, field(f), height);
          if (open.points !== 'up') wrong.push(`${f} ${size}, open: points ${open.points}`);
          await page.keyboard.press('Escape');
          await updated(page);
        }
      }
      if (device) {
        // The sheet lies over the page, so this one is read from its style.
        const trigger = page.locator('[data-control="pm-select"][data-at="md"] [data-trigger]');
        await trigger.tap();
        await updated(page);
        expect(await trigger.evaluate((el) => getComputedStyle(el, '::after').rotate)).toBe('180deg');
      }
      await page.context().close();
    }
    expect(wrong).toEqual([]);
  });

  test('an arrow in the markup of a page is the one the elements draw, whichever style sheet comes last', async () => {
    const { page } = await openLooks(browser, repo.port, `<nav class="pm-nav"><button class="pm-nav-link">A<svg class="pm-icon pm-nav-chevron" viewBox="0 0 24 24" width="24" height="24"></svg></button></nav>
      <pm-nav label="B"><pm-nav-item label="B"><pm-nav-item href="#c" label="C"></pm-nav-item></pm-nav-item></pm-nav>`);
    const arrows = () => page.evaluate(() => window.looks.all().filter((el) => el.matches('.pm-nav-chevron')).map((el) => { const { inlineSize, blockSize, color } = getComputedStyle(el); return [inlineSize, blockSize, color].join(' '); }));
    // A site can load the sheets of the parts it uses one by one, in any order.
    for (const last of [undefined, 'nav', 'icon']) {
      if (last) await page.addStyleTag({ url: `/packages/elements/css/dist/components/${last}.css` });
      const [own, element, ...more] = await arrows();
      expect(more).toEqual([]);
      expect(own, `${last ?? 'the whole style sheet'} last`).toBe(element!);
    }
  });

  test('a list that opens has one kind of row, whatever opens it: one height, one text, one tick before it, and one look for the name of a group', async () => {
    const { page, errors } = await openLooks(browser, repo.port, Object.entries(LISTS).map(([name, { html }]) => `<section data-list="${name}" style="inline-size: 18rem">${html}</section>`).join(''), { deviceScaleFactor: 2 });
    await page.evaluate(() => { document.documentElement.style.setProperty('--pm-motion-scale', '0'); });
    const native = !(await page.evaluate(() => CSS.supports('appearance', 'base-select')));
    const got: Record<string, Record<string, number | string>> = {};
    for (const [name, { first, row, group }] of Object.entries(LISTS)) {
      // Where a browser draws the list of a select itself, its rows are the browser's.
      if (native && row === 'option') continue;
      await page.evaluate((name) => { for (const el of document.querySelectorAll<HTMLElement>('[data-list]')) el.hidden = el.dataset.list !== name; }, name);
      const at = page.locator(`[data-list="${name}"]`);
      await at.locator(first).first().click();
      await updated(page);
      await page.mouse.move(0, 0);
      const rows = at.locator(`${row}:visible`);
      expect(await rows.count(), name).toBeGreaterThan(2);
      const read = await rows.evaluateAll((els) => els.map((el) => {
        // The flag of a country is a text too, and stands where the name of others does.
        const texts = window.looks.all().filter((e) => e.closest('option, li, [role^="menuitem"]') === el).flatMap((e) => [...e.childNodes].filter((n): n is Text => n instanceof Text && !!n.data.trim()));
        const edge = (text?: Text) => { const range = document.createRange(); if (text) range.selectNodeContents(text); return range.getBoundingClientRect().left; };
        const { fontSize, fontWeight } = getComputedStyle(el.querySelector('.pm-option-label') ?? el);
        const { x, y, width, height } = el.getBoundingClientRect();
        return { box: { x, y, width, height }, text: `${parseFloat(fontSize).toFixed(2)}px, ${fontWeight}`, start: Math.min(...texts.map(edge)), chosen: el.matches('[aria-selected="true"], [aria-checked="true"], :checked') };
      }));
      const chosen = read.find((r) => r.chosen)!;
      const inset = 5; // inside the corners of its fill
      const tick = await drawn(page, { x: chosen.box.x + inset, y: chosen.box.y + inset, width: chosen.start - chosen.box.x - inset - 2, height: chosen.box.height - 2 * inset });
      got[name] = {
        texts: [...new Set(read.map((r) => r.text))].join(' | '), lowest: Math.min(...read.map((r) => r.box.height)), highest: Math.max(...read.map((r) => r.box.height)),
        'tick, width': tick.width, 'tick, height': tick.height, 'tick to text': chosen.start - tick.x - tick.width, 'tick, under the middle': tick.y + tick.height / 2 - chosen.box.y - chosen.box.height / 2,
        // A tree keeps room for the arrow of a branch before the tick.
        ...(name === 'a tree select' ? {} : { 'text, from the start': chosen.start - chosen.box.x }),
      };
      // Safari's engine draws the name of a group in a select itself, smaller and paler.
      if (group && !(row === 'option' && BROWSER === 'webkit')) {
        const { x, y } = read[0]!.box;
        const label = await drawn(page, { x, y: y - 22, width: 100, height: 21 });
        Object.assign(got[name]!, { 'group, from the start': label.x - x, 'group, over the first row': y - label.y - label.height, 'group, width': label.width, 'group, height': label.height, 'group, colour': label.colour.join(' ') });
      }
      await page.keyboard.press('Escape');
      await updated(page);
    }
    const like = got['a combobox']!;
    expect(like).toMatchObject({ texts: '13.33px, 400', lowest: 34 });
    expect(Math.abs(Number(like['tick, under the middle']))).toBeLessThan(0.6);
    // To half a pixel: a list may stand between two.
    const same = (a: number | string, b?: number | string) => a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= 0.6);
    expect(Object.entries(got).flatMap(([name, row]) => Object.entries(row).filter(([k, v]) => !same(v, like[k])).map(([k, v]) => `${name}, ${k}: ${v}, in a combobox ${like[k]}`))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('an arrow points where the next thing is, in text from left to right and from right to left', async () => {
    const { page, errors } = await openLooks(browser, repo.port, Object.entries(ARROWS).map(([name, { html }], i) => `<section data-arrow="${name}" style="padding: 1rem">${html.replaceAll('"menu"', `"menu${i}"`)}</section>`).join(''), { deviceScaleFactor: 2 });
    page.setDefaultTimeout(2000);
    const wrong: string[] = [];
    for (const dir of ['ltr', 'rtl'] as const) {
      const side = { after: { ltr: 'right', rtl: 'left' }, before: { ltr: 'left', rtl: 'right' } } as const;
      for (const [name, { box, end, first, points, press, then }] of Object.entries(ARROWS)) {
        // Each opens anew, whatever was open before.
        await page.evaluate(({ name, dir }) => {
          document.documentElement.dir = dir;
          for (const el of document.querySelectorAll<HTMLElement>('[data-arrow]')) el.hidden = el.dataset.arrow !== name;
        }, { name, dir });
        await updated(page);
        const part = (sel: string) => page.locator(`[data-arrow="${name}"]`).locator(sel).first();
        if (first) await part(first.replace('"menu"', `"menu${Object.keys(ARROWS).indexOf(name)}"`)).click();
        await updated(page);
        const see = async (when: string, want: string) => { const got = await ink(page, part(box), end && 30).then((i) => i.points, () => 'nowhere'); if (got !== want) wrong.push(`${dir}, ${name}${when}: points ${got}, not ${want}`); };
        await see('', points === 'down' ? 'down' : side[points][dir]);
        if (press && then) {
          await part(press).click();
          await updated(page);
          await see(', open', then);
          // Shut again (a calendar goes on from its months to its years).
          if (name !== 'the months of a calendar') await part(press).click();
        }
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
      }
    }
    expect(wrong).toEqual([]);
    expect(errors).toEqual([]);
  });
});

describe('one answer to the mouse on every element (each demo of the catalog)', () => {
  test('what is pressed has the hand, is filled, outlined, underlined or grown under the mouse, and gives while it is pressed', async () => {
    const { page, errors } = await openLooks(browser, repo.port, undefined, { reducedMotion: 'no-preference' });
    const TYPED = 'input:not([type="checkbox"], [type="radio"], [type="range"]), textarea';
    const groups = [OFF, CHOSEN, TYPED, ...FIRM, ...Object.keys(STILL)];
    /** The exceptions that a part has asked for. */
    const asked = new Set<string>();
    const parts = await answers(page, PARTS, groups, COLOURS);
    expect(parts.length).toBeGreaterThan(200);
    const wrong: string[] = [];
    for (const p of parts.filter((p) => !p.is.includes(OFF))) {
      const how = answer(p);
      const reason = Object.keys(STILL).find((k) => p.is.includes(k));
      if (how === 'still' && reason) asked.add(reason);
      if (how.startsWith('other') || (how === 'still' && !reason && !p.is.includes(CHOSEN))) wrong.push(`${p.name} under the mouse: ${how}`);
      if (!reason && !p.is.includes(TYPED) && !p.is.includes(CHOSEN) && !/^(?:pointer|grab|text)$/.test(p.rest.cursor)) wrong.push(`${p.name}: cursor ${p.rest.cursor}`);
      if (p.rest.cursor !== 'pointer') continue;
      const gives = p.pressed.size !== p.hover.size && ['0.97', '0.99'].includes(p.pressed.size);
      const firm = FIRM.filter((k) => p.is.includes(k));
      if (!gives) for (const k of firm) asked.add(k);
      if (firm.length ? p.pressed.size !== p.hover.size : !gives && how !== 'grown') wrong.push(`${p.name} while pressed: size ${p.hover.size} → ${p.pressed.size}`);
    }
    expect(wrong).toEqual([]);
    // What no part asks for any more goes out of its list.
    expect([...Object.keys(STILL), ...FIRM].filter((k) => !asked.has(k))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('a link gives as softly as a button of the same class while it is pressed', async () => {
    const KINDS = ['pm-badge', 'pm-button', 'pm-card', 'pm-list-item', 'pm-nav-link', 'pm-page-btn', 'pm-tag'];
    const { page } = await openLooks(browser, repo.port, KINDS.map((kind) => `<a class="${kind}" href="#a">A</a><button class="${kind}">A</button>`).join(''), { reducedMotion: 'no-preference' });
    const moves = await page.evaluate(() => [...document.querySelectorAll('#stage > *')].map((el) => { const s = getComputedStyle(el); return `${s.transitionProperty}: ${s.transitionDuration}, ${s.transitionTimingFunction}`; }));
    KINDS.forEach((kind, i) => {
      expect(moves[2 * i + 1], kind).toContain('scale');
      expect(moves[2 * i], kind).toBe(moves[2 * i + 1]!);
    });
  });

  test('what is off is at 55 %, once, says so with the cursor, and does not answer', async () => {
    const { page, errors } = await openLooks(browser, repo.port, undefined, { reducedMotion: 'no-preference' });
    const tags = await turnOn(page, 'disabled');
    expect(tags.length).toBeGreaterThan(45);
    const parts = await answers(page, `:is(${PARTS}, .pm-splitter-bar, .pm-step-hit, .pm-range)[data-its]`, ['.pm-check-label:not([data-card])', ...tags.flatMap((t) => [`[data-its~="${t}"]`, `[data-its^="${t}"]`])]);
    // Turned off, these only stop being moved or opened: what is in them can be read and used.
    const READ = ['pm-kanban', 'pm-sortable', 'pm-context-menu', 'pm-pull-refresh'];
    // The words beside a tick box stay readable; the box shows that it is off.
    const words = (p: Answer) => p.is.includes('.pm-check-label:not([data-card])');
    const wrong = parts.filter((p) => !READ.some((t) => p.is.includes(`[data-its^="${t}"]`)) && (p.rest.strength !== (words(p) ? 1 : 0.55) || p.rest.cursor !== 'not-allowed' || quiet(p).length));
    expect(wrong.map((p) => `${p.name}: ${Math.round(p.rest.strength * 100)} %, cursor ${p.rest.cursor}${quiet(p).length ? `, changes its ${quiet(p).join(' and ')}` : ''}`)).toEqual([]);
    // Each of them shows it. The options of a group and the rows of a tree are drawn by the element around them, and so counted there.
    const inner = new Set(CATALOG.filter((c) => c.childOf).map((c) => c.tag));
    expect(tags.filter((t) => !READ.includes(t) && !inner.has(t) && !parts.some((p) => p.is.includes(`[data-its~="${t}"]`) && p.rest.strength === 0.55))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('what is off is drawn in its own colours on glass', async () => {
    // Without a graphics card a browser once painted a clipped, faded, see-through box yellow.
    const fields = ['editor', 'block-editor', 'composer', 'textarea', 'input', 'file-upload', 'signature'].map((t) => `<pm-${t} label="Notes" disabled></pm-${t}>`).join('');
    const { page } = await openLooks(browser, repo.port, `<div style="display: grid; gap: 1rem; inline-size: 40rem">${fields}</div>`, { viewport: { width: 700, height: 800 } });
    await page.evaluate(() => { document.documentElement.dataset.surface = 'glass'; });
    await updated(page);
    const seen = await picture(page);
    let yellow = 0;
    for (let y = 0; y < seen.height; y++) for (let x = 0; x < seen.width; x++) { const [red, green, blue] = seen.at(x, y); if (red > 200 && green > 200 && blue < 120) yellow++; }
    expect(yellow).toBe(0);
  });

  test('what can only be read has the grey ground of a field that is only read, no hand and no answer', async () => {
    for (const surface of ['flat', 'neumorphic']) {
      const { page, errors } = await openLooks(browser, repo.port, undefined, { reducedMotion: 'no-preference' });
      await page.evaluate((s) => { document.documentElement.dataset.surface = s; }, surface);
      const tags = await turnOn(page, 'readonly');
      expect(tags.length).toBeGreaterThan(20);
      const BOX = '.pm-input, .pm-select, .pm-dropzone, .pm-signature, .pm-transfer-pane, .pm-be, .pm-editor-box, .pm-phone-country';
      const parts = await answers(page, `:is(${PARTS}, ${BOX})[data-its]`, [OFF, BOX, '[part="password-toggle"]', ...tags.map((t) => `[data-its^="${t}"]`)], { neutral: COLOURS.neutral });
      const wrong = parts.flatMap((p) => [
        ...(p.is.includes(BOX) && !p.is.includes(OFF) && !sameColour(p.rest.fill, p.colours.neutral ?? '') ? [`${p.name}: ground ${p.rest.fill}, not ${p.colours.neutral}`] : []),
        // A password that can only be read can still be shown. The field's other buttons are off.
        ...(!p.is.includes('[part="password-toggle"]') && (/pointer|grab/.test(p.rest.cursor) || quiet(p).length) ? [`${p.name}: cursor ${p.rest.cursor}, changes its ${quiet(p).join(' and ') || 'nothing'}`] : []),
        ...(p.is.includes(OFF) && p.rest.strength !== 0.55 ? [`${p.name}: ${Math.round(p.rest.strength * 100)} %`] : []),
      ]);
      expect(wrong, surface).toEqual([]);
      const boxed = (t: string) => parts.some((p) => p.is.includes(`[data-its^="${t}"]`) && p.is.includes(BOX));
      // The ones with no box of their own: a tick, a track, stars, and a set of buttons.
      expect(tags.filter((t) => !boxed(t)).sort(), surface).toEqual(['pm-checkbox', 'pm-checkbox-group', 'pm-radio-group', 'pm-range-slider', 'pm-rating', 'pm-segmented', 'pm-slider', 'pm-switch', 'pm-toggle-group']);
      expect(errors).toEqual([]);
    }
  });

  test('a button in an alert or a banner is seen under the mouse, in every tone', async () => {
    const TONES = ['neutral', 'accent', 'info', 'success', 'warning', 'danger'];
    const buttons = ['ghost', 'outline', 'soft'].map((v) => `<pm-button variant="${v}" size="sm">Undo</pm-button>`).join('');
    const html = TONES.map((t) => `<section data-demo="${t}-alert"><pm-alert tone="${t}" heading="Saved" dismissible>${buttons}</pm-alert></section><section data-demo="${t}-banner"><pm-banner tone="${t}" dismissible>Saved ${buttons}</pm-banner></section>`).join('');
    for (const mode of ['light', 'dark'] as const) {
      const { page, errors } = await openLooks(browser, repo.port, html, { mode, reducedMotion: 'no-preference' });
      const grounds = await page.evaluate(() => window.looks.all().filter((el) => el.matches('.pm-alert, .pm-banner')).map((el) => [window.looks.name(el).split(' ')[0], el.localName, window.looks.look(el).fill].join(' ')));
      const parts = await answers(page, 'button', [], COLOURS);
      expect(parts.length).toBeGreaterThan(40);
      // Over the box it stands in.
      const unseen = parts.filter((p) => step(p, grounds.find((g) => g.startsWith(p.name.split(' ')[0]!))!.split(' ').slice(2).join(' ')) < 6);
      expect(unseen.map((p) => `${mode} ${p.name}: ${p.rest.fill} → ${p.hover.fill}`)).toEqual([]);
      expect(errors).toEqual([]);
    }
  });

  test('a field that is open has the line of one with the focus, wherever the mouse is', async () => {
    const CHOICES = `options='[{"value":"a","label":"A"},{"value":"b","label":"B"}]'`;
    const OPENS: Record<string, string> = { 'pm-select': CHOICES, 'pm-combobox': CHOICES, 'pm-cascader': CHOICES, 'pm-tree-select': CHOICES, 'pm-date-picker': '', 'pm-time-picker': '', 'pm-color-picker': 'value="#7c5cff"', 'pm-phone-input': '' };
    const wrong: string[] = [];
    for (const touch of [false, true]) {
      const { page, errors } = await openLooks(browser, repo.port, `<div style="display: grid; gap: 1rem; inline-size: 18rem">${Object.entries(OPENS).map(([tag, attributes]) => `<${tag} label="A" ${attributes}></${tag}>`).join('')}</div>`,
        touch ? { hasTouch: true, isMobile: true, viewport: { width: 390, height: 900 } } : {});
      // Where a browser opens the list of a select outside the page, a test cannot see it.
      const own = await page.evaluate(() => { document.documentElement.style.setProperty('--pm-motion-scale', '0'); return CSS.supports('appearance', 'base-select'); });
      for (const tag of Object.keys(OPENS)) {
        if (tag === 'pm-select' && !own) continue;
        const field = page.locator(tag);
        /** The parts of its box whose line has the colour of the ring, or has not. */
        const lines = (ring: boolean) => field.evaluate((el, ring) => window.looks.inside(el).filter((part) => part.matches('.pm-input, .pm-select, .pm-phone-country')
          && (window.looks.look(part).line === window.looks.colours(part, ['var(--pm-color-ring)'])[0]) === ring).map((part) => window.looks.name(part)), ring);
        const at = `${tag}${touch ? ' on a touch screen' : ''}`;
        expect((await lines(false)).length, at).toBe(tag === 'pm-phone-input' ? 2 : 1);
        for (const part of await lines(true)) wrong.push(`${at}, closed: ${part}`);
        const opener = field.locator('select, button[aria-expanded], input[role="combobox"]').first();
        await (touch ? opener.tap() : opener.click());
        if (!touch) await page.mouse.move(0, 0);
        await updated(page);
        for (const part of await lines(false)) wrong.push(`${at}, open: ${part}`);
        await page.keyboard.press('Escape');
        await updated(page);
      }
      expect(errors).toEqual([]);
    }
    expect(wrong).toEqual([]);
  });

  test('a part with a grey ground of its own is seen under the mouse on every surface, light and dark', async () => {
    const html = `<pm-button variant="soft" tone="neutral">Save</pm-button><pm-toggle variant="soft">Bold</pm-toggle><button class="pm-tag" data-tone="neutral">New</button>
      <a class="pm-badge" data-tone="neutral" href="#new">New</a><pm-phone-input label="Phone"></pm-phone-input>`;
    const unseen: string[] = [];
    for (const surface of SURFACES) for (const mode of ['light', 'dark'] as const) {
      const { page, errors } = await openLooks(browser, repo.port, html, { mode });
      // At once: a fill on its way to another surface is no fill to measure.
      await page.evaluate((surface) => { document.documentElement.style.setProperty('--pm-motion-scale', '0'); document.documentElement.dataset.surface = surface; }, surface);
      await updated(page);
      const parts = await answers(page, 'button, a, .pm-toggle', [], { page: 'var(--pm-sf-page)' });
      expect(parts).toHaveLength(5);
      unseen.push(...parts.filter((p) => step(p, p.colours.page!) < 6).map((p) => `${surface}, ${mode}: ${p.name}: ${p.rest.fill} → ${p.hover.fill}`));
      expect(errors).toEqual([]);
      await page.context().close();
    }
    expect(unseen).toEqual([]);
  });

  test('in a list of options one row is marked: the one under the mouse, and the keys go on from it', async () => {
    const names = ['Ada', 'Bob', 'Cleo', 'Dan', 'Eve'];
    const FIELDS: Record<string, string> = {
      'pm-combobox': 'input', 'pm-cascader': 'button', 'pm-tree-select': 'button', 'pm-transfer': '[data-side="source"] [role="listbox"]', 'pm-phone-input': '.pm-phone-country', 'pm-select': 'select', 'pm-command': 'input',
    };
    const { page, errors } = await openLooks(browser, repo.port, `${Object.keys(FIELDS).slice(0, 5).map((tag) => `<${tag} label="Person"></${tag}>`).join('')}<pm-select label="Person">${names.map((l) => `<option>${l}</option>`).join('')}</pm-select>
      <pm-command>${names.map((l) => `<pm-command-item value="${l}">${l}</pm-command-item>`).join('')}</pm-command>`);
    await page.evaluate((names) => {
      document.documentElement.style.setProperty('--pm-motion-scale', '0');
      for (const el of document.querySelectorAll<HTMLElement & { options?: unknown }>('pm-combobox, pm-cascader, pm-tree-select, pm-transfer')) el.options = names.map((label) => ({ value: label, label }));
    }, names);
    await updated(page);
    for (const [tag, field] of Object.entries(FIELDS)) {
      // Where a browser draws the list of a select itself, its rows are the browser's.
      if (tag === 'pm-select' && !(await page.evaluate(() => CSS.supports('appearance', 'base-select')))) continue;
      const at = page.locator(tag);
      if (tag === 'pm-command') await at.evaluate((el: HTMLElement & { show(): void }) => el.show());
      else if (tag === 'pm-transfer') await at.locator(field).focus();
      else await at.locator(field).first().click();
      await updated(page);
      const rows = at.locator(tag === 'pm-transfer' ? `${field} [role="option"]` : '[role="option"]:visible, [role="treeitem"]:visible, option:visible');
      expect(await rows.count(), tag).toBeGreaterThan(4);
      /** The rows with a ground under them, by their place in the list. */
      const marked = () => rows.evaluateAll((els) => els.flatMap((el, i) => (window.looks.look(el).fill.endsWith(' 0') ? [] : [i])));
      for (const row of [2, 1]) {
        await rows.nth(row).hover();
        await updated(page);
        expect(await marked(), `${tag}, row ${row} under the mouse`).toEqual([row]);
      }
      await page.keyboard.press('ArrowDown');
      await updated(page);
      expect(await marked(), `${tag}, a key down from row 1`).toEqual([2]);
      await page.keyboard.press('Escape');
      await updated(page);
    }
    expect(errors).toEqual([]);
  });
});

/** Invoices in both tables: badges, a frozen column at each side, numbers at the end, one column in the middle, a pinned row. */
const INVOICES = JSON.stringify(([['A1', 'Acme', 'Paid', 3, 1200], ['A2', 'Globex', 'Pending', 14, 86.5], ['A3', 'Initech', 'Late', 125, 23100], ['A4', 'Hooli', 'Paid', 8, 475], ['A5', 'Umbrella', 'Late', 60, 7.25]] as const)
  .map(([id, customer, state, seats, amount]) => ({ id, customer, state, seats, price: amount, amount })));
const COLUMNS = JSON.stringify([
  { key: 'id', label: 'Invoice', sortable: true, pin: 'start' }, { key: 'customer', label: 'Customer' },
  { key: 'state', label: 'State', type: 'badge', tones: { Paid: 'success', Pending: 'warning', Late: 'danger' }, sortable: true },
  { key: 'seats', label: 'Seats', align: 'center', sortable: true }, { key: 'price', label: 'Price', type: 'currency' },
  { key: 'amount', label: 'Amount', type: 'number', sortable: true, pin: 'end' },
]);
const TABLES = {
  'pm-table': `<pm-table label="Invoices" striped columns='${COLUMNS}' rows='${INVOICES}'></pm-table>`,
  'pm-data-table': `<pm-data-table label="Invoices" striped selectable pinned-rows='["A5"]' columns='${COLUMNS}' rows='${INVOICES}'></pm-data-table>`,
};

describe('an element among others', () => {
  test('the two ends of a button group have round corners, whatever is hidden in it, leaves it or opens from it', async () => {
    const { page, errors } = await openLooks(browser, repo.port, `<style>@media (width < 40rem) { .wide { display: none; } }</style><div id="outside"></div>
      <pm-button-group id="group"><pm-button hidden>Pin</pm-button><pm-button>Edit</pm-button><pm-button>Copy</pm-button><pm-button class="wide">Print</pm-button><pm-button hidden>Delete</pm-button>
        <pm-menu id="more"><button role="menuitem">Rename</button></pm-menu><pm-tooltip>More</pm-tooltip></pm-button-group><pm-button-group id="other"><pm-button>Add</pm-button><pm-button>Import</pm-button></pm-button-group>`);
    /** The buttons that are seen, each with its four corners from the first above to the last below: round or square. */
    const corners = () => page.evaluate(() => [...document.querySelectorAll('pm-button')].filter((b) => b.checkVisibility()).map((b) => {
      const s = getComputedStyle(b.shadowRoot!.querySelector('.pm-button')!);
      return `${b.textContent} ${[s.borderStartStartRadius, s.borderEndStartRadius, s.borderStartEndRadius, s.borderEndEndRadius].map((r) => (parseFloat(r) > 0 ? 'round' : 'square')).join(' ')}`;
    }));
    const [first, middle, last, alone] = ['round round square square', 'square square square square', 'square square round round', 'round round round round'];
    const others = [`Add ${first}`, `Import ${last}`];
    await eventually(async () => expect(await corners()).toEqual([`Edit ${first}`, `Copy ${middle}`, `Print ${last}`, ...others]));
    await page.setViewportSize({ width: 390, height: 800 });
    await eventually(async () => expect(await corners(), 'one hidden by a style sheet').toEqual([`Edit ${first}`, `Copy ${last}`, ...others]));
    await page.evaluate(() => document.querySelector('pm-button')!.toggleAttribute('hidden', false));
    await eventually(async () => expect(await corners(), 'one shown again').toEqual([`Pin ${first}`, `Edit ${middle}`, `Copy ${last}`, ...others]));
    await page.evaluate(() => { document.getElementById('outside')!.append(document.querySelector('pm-button')!); document.getElementById('other')!.append(document.querySelectorAll('#group pm-button')[1]!); });
    await eventually(async () => expect(await corners(), 'one that left, and one that went to another group').toEqual([`Pin ${alone}`, `Edit ${alone}`, `Add ${first}`, `Import ${middle}`, `Copy ${last}`]));
    expect(errors).toEqual([]);
  });

  test('the magnifier of a search field has the same room before it and after it, in every kind of search field', async () => {
    const icon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" aria-hidden="true"><path d="M20 20l-3.5-3.5"/></svg>';
    const { page, errors } = await openLooks(browser, repo.port, Object.entries({
      'pm-input': '<pm-input label="Find" icon-start="search"></pm-input>', 'pm-input, slotted': `<pm-input label="Find"><span slot="start">${icon}</span></pm-input>`,
      '.pm-input-group': `<div class="pm-input-group"><span data-slot="start">${icon}</span><input class="pm-input" aria-label="Find"></div>`,
      '.pm-search-trigger': `<button class="pm-search-trigger">${icon}<span class="pm-search-trigger-text">Find</span></button>`,
      'pm-filter-bar': '<pm-filter-bar></pm-filter-bar>', 'pm-nav-filter': '<pm-nav-filter><nav><a href="#a">A</a></nav></pm-nav-filter>',
      'pm-input, small': '<pm-input size="sm" label="Find" icon-start="search"></pm-input>', 'pm-data-table, small': '<pm-data-table label="Orders" searchable></pm-data-table>',
    }).map(([name, html]) => `<div data-box="${name}" style="inline-size: 20rem">${html}</div>`).join(''));
    for (const dir of ['ltr', 'rtl']) {
      const rooms = await page.evaluate((dir) => {
        document.documentElement.dir = dir;
        return [...document.querySelectorAll<HTMLElement>('[data-box]')].map((box) => {
          const parts = window.looks.all(box);
          const field = parts.find((el) => el.matches('input, .pm-search-trigger'))!, words = parts.find((el) => el.matches('.pm-search-trigger-text'));
          const icon = parts.find((el) => el.localName === 'svg' && el.getBoundingClientRect().width > 0)!.getBoundingClientRect();
          const f = field.getBoundingClientRect(), s = getComputedStyle(field), line = parseFloat(s.borderInlineStartWidth);
          const start = (r: DOMRect) => (dir === 'rtl' ? f.right - r.right : r.left - f.left) - line;
          const text = words ? start(words.getBoundingClientRect()) : parseFloat(s.paddingInlineStart);
          return `${box.dataset.box}: ${Math.round(start(icon))}, ${Math.round(icon.width)}, ${Math.round(text - start(icon) - icon.width)}`;
        });
      }, dir);
      expect(rooms, dir).toEqual(['pm-input', 'pm-input, slotted', '.pm-input-group', '.pm-search-trigger', 'pm-filter-bar', 'pm-nav-filter', 'pm-input, small', 'pm-data-table, small'].map((name) => `${name}: ${name.endsWith('small') ? '8, 16, 8' : '12, 16, 12'}`));
    }
    expect(errors).toEqual([]);
  });

  test('a placeholder is as high as its lines in a row, a column, a grid and a block, and takes the room that is left in a row', async () => {
    const SHAPES = ['shape="text"', 'shape="text" lines="3"', 'height="2rem"', 'shape="circle" width="2rem" height="2rem"', 'width="12rem" height="1rem"'];
    const lines = SHAPES.map((s) => `<pm-skeleton ${s}></pm-skeleton>`).join('');
    const { page } = await openLooks(browser, repo.port, `${['display: block', 'display: flex; align-items: start', 'display: flex; flex-wrap: wrap; align-items: start', 'display: flex; flex-direction: column', 'display: flex; flex-direction: column; align-items: start', 'display: grid', 'display: inline-block']
      .map((style) => `<div data-box="${style}" style="inline-size: 60rem; gap: 1rem; ${style}">${lines}</div>`).join('')}
      <div class="pm-stack" data-box="a stack with room to spare" style="block-size: 40rem">${lines}</div><pm-card data-box="a card with room to spare" style="block-size: 40rem">${lines}</pm-card>`);
    const wrong = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-box]')].flatMap((box) => [...box.children].flatMap((el, i) => {
      const lines = [...el.shadowRoot!.querySelectorAll('.pm-skeleton')].map((line) => { const { top, bottom } = line.getBoundingClientRect(); const margin = parseFloat(getComputedStyle(line).marginBlockStart); return { top: top - margin, bottom: bottom + margin }; });
      const drawn = lines.at(-1)!.bottom - lines[0]!.top;
      const { height, width } = el.getBoundingClientRect();
      const of = `${box.dataset.box}, ${i}`;
      // In a block the margins of two lines fall together.
      return [...(height - drawn > 0.5 || (drawn - height > 9) ? [`${of}: ${Math.round(height)} px high, ${Math.round(drawn)} drawn`] : []), ...(width < 32 ? [`${of}: ${Math.round(width)} px wide`] : [])];
    })));
    expect(wrong).toEqual([]);
    const row = await page.evaluate(() => { const box = document.querySelectorAll('[data-box]')[1]!; const [first, last] = [box.firstElementChild!, box.lastElementChild!].map((el) => el.getBoundingClientRect()); return { start: first!.left - box.getBoundingClientRect().left, end: box.getBoundingClientRect().right - last!.right }; });
    expect(row.start).toBeCloseTo(0, 0);
    expect(row.end).toBeCloseTo(0, 0);
  });

  test('the count on an avatar leaves its letters free, at every size of both, on every corner', async () => {
    const CORNERS = ['top-end', 'top-start', 'bottom-end', 'bottom-start'];
    const { page } = await openLooks(browser, repo.port, `<div style="display: grid; grid-template-columns: repeat(12, 1fr); gap: 2rem; justify-items: center">${(sizesOf.get('pm-avatar') ?? []).flatMap((size) => ['', 'size="sm"', 'size="lg"'].flatMap((count) => CORNERS.flatMap((corner) =>
      ['count="3"', 'count="12"', 'count="120"', 'dot'].map((what) => `<pm-indicator ${what} ${count} placement="${corner}"><pm-avatar size="${size}" name="Berit Coldwell"></pm-avatar></pm-indicator>`)))).join('')}</div>`);
    const wrong = await page.evaluate(() => [...document.querySelectorAll('pm-indicator')].flatMap((el) => {
      const avatar = el.querySelector('pm-avatar')!;
      const count = el.shadowRoot!.querySelector('.pm-indicator-badge')!;
      const { x, y, width: wide, height: high } = count.getBoundingClientRect();
      // With the ring in the colour of the page around it.
      const ring = parseFloat(getComputedStyle(count).getPropertyValue('--pm-border-width-strong'));
      const badge = new DOMRect(x - ring, y - ring, wide + 2 * ring, high + 2 * ring);
      const { left, top, width } = avatar.getBoundingClientRect();
      // What the capitals take: as high as they are in the font, in the middle of the circle.
      const { by, middle } = window.looks.texts(avatar)[0]!;
      const range = document.createRange();
      range.selectNodeContents(by);
      const context = document.createElement('canvas').getContext('2d')!;
      const s = getComputedStyle(by);
      context.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      const m = context.measureText('BC');
      const line = middle + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
      const over = Math.min(badge.bottom, line) - Math.max(badge.top, line - m.actualBoundingBoxAscent);
      const letters = range.getBoundingClientRect();
      const beside = Math.min(badge.right, letters.right) - Math.max(badge.left, letters.left);
      const of = `${avatar.getAttribute('size')} avatar, ${count.textContent || 'dot'} ${el.getAttribute('size') ?? ''} at ${el.getAttribute('placement')}`;
      // It hangs over the edge, with no more than half of itself, or a little more on the smallest.
      const out = Math.max(top - y, y + high - top - width);
      return [...(over > 1 && beside > 1 ? [`${of}: over ${Math.round(over)} px of the letters' ${Math.round(m.actualBoundingBoxAscent)}`] : []), ...(out > high * 0.6 ? [`${of}: ${Math.round(out)} px outside, ${Math.round(high)} high`] : []),
        ...(count.textContent && (high < 12 || x > left + width || x + wide < left) ? [`${of}: ${Math.round(high)} px high`] : [])];
    }));
    expect(wrong).toEqual([]);
  });

  test('the count of a tab is seen in a well too, and can be read', async () => {
    for (const surface of SURFACES) for (const mode of ['light', 'dark'] as const) {
      const { page } = await openLooks(browser, repo.port, ['line', 'pills'].map((variant) => `<pm-tabs variant="${variant}" label="A"><pm-tab>Inbox</pm-tab><pm-tab count="12">Later</pm-tab><pm-tab-panel>A</pm-tab-panel><pm-tab-panel>B</pm-tab-panel></pm-tabs>`).join(''), { mode, viewport: { width: 500, height: 300 } });
      await page.evaluate((surface) => { document.documentElement.dataset.surface = surface; document.documentElement.style.setProperty('--pm-motion-scale', '0'); }, surface);
      await updated(page);
      const boxes = await page.evaluate(() => window.looks.all().filter((el) => el.matches('.pm-tab-count')).map((el) => { const { left, top, width, height } = el.getBoundingClientRect(); return { left, top, width, height, text: window.looks.look(el).text }; }));
      expect(boxes).toHaveLength(2);
      const image = await picture(page);
      for (const [i, { left, top, width, height, text }] of boxes.entries()) {
        const at = (x: number, y: number) => image.at(Math.round(x * image.scale), Math.round(y * image.scale));
        // Between its line and its digits, and beside it.
        const [ground, around] = [at(left + width / 2, top + 3), at(left - 3, top + height / 2)];
        const of = `${surface}, ${mode}, ${i ? 'pills' : 'line'}`;
        // On neumorphic it is raised, with a light and a dark edge.
        if (i && surface !== 'neumorphic') expect(distance(ground, around), `${of}: ${ground} on ${around}`).toBeGreaterThanOrEqual(12);
        const colour = parseColor(`rgb(${text.split(' ').slice(0, 3).join(' ')})`), under = parseColor(`rgb(${ground.join(' ')})`);
        expect(contrastRatio(colour!, under!), `${of}: its digits`).toBeGreaterThanOrEqual(4.5);
      }
      await page.context().close();
    }
  });
});

/** Where controls stand. In a toolbar their corners follow the bar (`BOXES`). */
const PLACES: Record<string, (html: string) => string> = {
  'the page': (html) => `<div>${html}</div>`,
  'a card': (html) => `<pm-card>${html}</pm-card>`,
  'a popover': (html) => `<button class="pm-button" popovertarget="more">More</button><pm-popover id="more" label="More">${html}</pm-popover>`,
  'a dialog': (html) => `<pm-dialog open heading="Edit">${html}</pm-dialog>`,
  'a drawer': (html) => `<pm-drawer open heading="Edit">${html}</pm-drawer>`,
  'a toolbar': (html) => `<pm-toolbar label="Bar">${html}</pm-toolbar>`,
};

describe('an element in another', () => {
  /** What stands in a row or a form beside the controls that have a size. */
  const MORE = {
    'pm-checkbox': '<pm-checkbox checked>Hx</pm-checkbox>', 'pm-switch': '<pm-switch>Hx</pm-switch>', 'pm-radio-group': '<pm-radio-group label="A" value="a"><pm-radio value="a">Hx</pm-radio><pm-radio value="b">Hx</pm-radio></pm-radio-group>',
    'pm-slider': '<pm-slider label="A" value="40"></pm-slider>', 'pm-rating': '<pm-rating label="A" value="2"></pm-rating>', 'pm-tag': '<pm-tag removable>Hx</pm-tag>', 'pm-badge': '<pm-badge tone="success" dot>Hx</pm-badge>', 'pm-kbd': '<pm-kbd>H</pm-kbd>',
  };
  const all = [...Object.entries(CONTROLS).map(([name, html]) => [name, html('md')] as const), ...Object.entries(MORE)];

  test('a control is drawn alike wherever it stands: in the page, a card, a popover, a dialog, a drawer and a toolbar', async () => {
    const at = async (place: string) => {
      const { page, errors } = await openLooks(browser, repo.port, PLACES[place]!(all.map(([name, html]) => `<div data-demo="${name.replace(/"/g, '')}">${html}</div>`).join('')), { reducedMotion: 'no-preference' });
      await page.evaluate(() => { document.documentElement.style.setProperty('--pm-motion-scale', '0'); });
      if (place === 'a popover') await page.locator('[popovertarget]').click();
      await updated(page);
      const sizes = await page.evaluate(() => [...document.querySelectorAll('[data-demo]')].flatMap((demo) => window.looks.inside(demo).filter((el) => el !== demo && !el.closest('svg *')).map((el): [name: string, high: number, text: string, corner: string] => {
        const s = getComputedStyle(el);
        return [window.looks.name(el), el.getBoundingClientRect().height, `${s.fontSize} ${s.fontWeight}`, s.borderTopLeftRadius];
      })));
      const looks = (await answers(page, PARTS)).filter((p) => all.some(([name]) => p.name.startsWith(`${name.replace(/"/g, '')}: `))).map((p): [string, string] => [p.name, JSON.stringify([p.rest, p.hover, p.pressed])]);
      // Safari's engine reports this where a field in a shrinking box grows by the room for its cross. Nothing is drawn wrong.
      expect(errors.filter((e) => !e.startsWith('ResizeObserver loop'))).toEqual([]);
      await page.context().close();
      return { sizes, looks };
    };
    const alone = await at('the page');
    expect(alone.sizes.length).toBeGreaterThan(100);
    expect(alone.looks.length).toBeGreaterThan(30);
    for (const place of Object.keys(PLACES).slice(1)) {
      const here = await at(place);
      expect(here.sizes.map(([name]) => name), place).toEqual(alone.sizes.map(([name]) => name));
      const other = here.sizes.flatMap(([name, high, text, corner], i) => {
        const [, height, letters, round] = alone.sizes[i]!;
        return Math.abs(high - height) > 0.2 || text !== letters || (corner !== round && place !== 'a toolbar') ? [`${name}: ${high} px high, ${text}, corner ${corner}, not ${height} px, ${letters}, ${round}`] : [];
      });
      expect(other, place).toEqual([]);
      expect(here.looks, place).toEqual(alone.looks);
    }
  });
});

describe('a setting of an element', () => {
  test('a size, a look, a tone or a direction that comes later is drawn as one that was there from the start', async () => {
    const { page } = await openLooks(browser, repo.port, '');
    await page.evaluate(() => document.documentElement.style.setProperty('--pm-motion-scale', '0'));
    /** Every part of these demos as it is drawn, with the attribute in the markup, or set once they are drawn. */
    const drawnWith = async (name: string, these: { tag: string; demo: string; value: string }[], late: boolean) => {
      const set = () => page.evaluate(({ name, these }) => { for (const { tag, value } of these) document.querySelector(`[data-demo="${tag}"] ${tag}`)?.setAttribute(name, value); }, { name, these });
      await page.evaluate(({ name, these, late }) => {
        const tpl = document.createElement('template');
        tpl.innerHTML = these.map(({ tag, demo }) => `<section data-demo="${tag}">${demo}</section>`).join('');
        for (const { tag, value } of these) {
          const el = tpl.content.querySelector(`[data-demo="${tag}"] ${tag}`);
          if (late) el?.removeAttribute(name); else el?.setAttribute(name, value);
        }
        document.getElementById('stage')?.replaceChildren(tpl.content);
      }, { name, these, late });
      await updated(page);
      if (late) { await set(); await updated(page); }
      return page.evaluate(() => [...document.querySelectorAll('[data-demo]')].map((demo) => window.looks.inside(demo).filter((el) => !el.closest('svg')).map((el) => {
        const size = el instanceof HTMLElement ? `${el.offsetWidth} by ${el.offsetHeight} px` : '';
        return `${window.looks.name(el).replace(/#[\w-]+/g, '')}: ${size}, ${Object.values(window.looks.look(el)).join(', ')}`;
      })));
    };
    const wrong: string[] = [];
    for (const name of ['size', 'variant', 'tone', 'orientation']) {
      const values = valuesOf(name);
      expect(values.size, name).toBeGreaterThan(5);
      // The first and the last value: no element is drawn with both unless it is told to be.
      for (const i of [0, -1]) {
        const these = CATALOG.flatMap(({ tag, demo, childOf }) => { const value = values.get(tag)?.at(i); return value && !childOf ? [{ tag, demo, value }] : []; });
        const [first, later] = [await drawnWith(name, these, false), await drawnWith(name, these, true)];
        for (const [k, { tag, value }] of these.entries()) {
          const at = first[k]?.findIndex((part, n) => part !== later[k]?.[n]) ?? 0;
          if (at >= 0) wrong.push(`${tag} ${name}="${value}": ${first[k]?.[at]}, later ${later[k]?.[at]}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });
});

/** What a default slot takes, for the elements that take other elements in it and no text. */
const PARTS_ONLY = ['pm-app', 'pm-avatar-group', 'pm-breadcrumb', 'pm-bulk-bar', 'pm-button-group', 'pm-carousel', 'pm-chat', 'pm-description-list', 'pm-fab', 'pm-filter-bar', 'pm-list', 'pm-menu', 'pm-menubar', 'pm-nav',
  'pm-nav-filter', 'pm-nav-group', 'pm-nav-item', 'pm-segmented', 'pm-sortable', 'pm-steps', 'pm-timeline', 'pm-toc', 'pm-toggle-group', 'pm-tree', 'pm-tree-item', 'pm-wizard'];
/** Those that show a text as it is, without the markup in it, or only when they are done. */
const PLAIN_TEXT = ['pm-choice', 'pm-code-block', 'pm-countdown', 'pm-radio'];
/** What an element needs around it, and to show its content. */
const AROUND: Record<string, [before: string, after: string]> = {
  'pm-accordion-item': ['<pm-accordion>', '</pm-accordion>'], 'pm-list-item': ['<pm-list>', '</pm-list>'], 'pm-tab-panel': ['<pm-tabs label="A"><pm-tab>A</pm-tab>', '</pm-tabs>'],
  'pm-timeline-item': ['<pm-timeline>', '</pm-timeline>'], 'pm-wizard-step': ['<pm-wizard>', '</pm-wizard>'],
};
const SHOWN: Record<string, string> = { 'pm-accordion-item': 'open', 'pm-collapsible': 'open', 'pm-dialog': 'open', 'pm-drawer': 'open', 'pm-qr-code': 'value="a" size="400"' };

describe('texts', () => {
  test('the foot of a letter is seen in every text that is cut short at its end', async () => {
    const font = '/packages/fonts/node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2';
    // The theme's font, and one whose letters stand lower in a higher line.
    for (const measures of ['', 'ascent-override: 107.9%; descent-override: 25.1%;']) {
      const { page } = await openLooks(browser, repo.port, `<style>@font-face { font-family: Letters; src: url(${font}); font-weight: 100 900; ${measures} } :root { --pm-font-sans: Letters; --pm-font-display: Letters; }</style>${DEMOS}
        ${['sm', 'md', 'lg'].map((size) => `<button class="pm-search-trigger" data-size="${size}"><span class="pm-search-trigger-text">Jump</span></button><pm-tag size="${size}">Shipping</pm-tag>`).join('')}`);
      expect(await page.evaluate(async () => (await document.fonts.load('16px Letters')).length)).toBe(1);
      const { boxes, cut } = await page.evaluate(() => {
        const { looks } = window;
        const context = document.createElement('canvas').getContext('2d')!;
        const cut = new Set<string>();
        let boxes = 0;
        for (const { by, name, middle } of looks.texts(document.body)) {
          let box: Element | null = by;
          for (let k = 0; box && k < 3 && getComputedStyle(box).textOverflow !== 'ellipsis'; k++) box = looks.up(box);
          const s = box && getComputedStyle(box);
          if (!box || !s || s.textOverflow !== 'ellipsis' || s.overflowY === 'visible' || by.matches('input, select')) continue;
          boxes++;
          const { fontWeight, fontSize, fontFamily } = getComputedStyle(by);
          context.font = `${fontWeight} ${fontSize} ${fontFamily}`;
          const m = context.measureText('gjpqy');
          // The line of the letters is as far below the middle of the text as its font says.
          const under = middle + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.actualBoundingBoxDescent - (box.getBoundingClientRect().bottom - parseFloat(s.borderBottomWidth));
          if (under > 0.1) cut.add(`${name}: ${Math.round(under * 10) / 10} px of a "g" at ${fontSize}`);
        }
        return { boxes, cut: [...cut] };
      });
      expect(boxes).toBeGreaterThan(30);
      expect(cut).toEqual([]);
      await page.context().close();
    }
  });

  test('a sentence with a bold word and a link in it is one line in every element that takes a text', async () => {
    const tags = manifest.components.filter((c) => c.slots.some((slot) => !slot.name) && ![...PARTS_ONLY, ...PLAIN_TEXT].includes(c.tag)).map((c) => c.tag);
    expect(tags.length).toBeGreaterThan(40);
    const { page, errors } = await openLooks(browser, repo.port, '');
    const read = (tags: readonly string[]) => page.evaluate((tags) => tags.flatMap((tag) => {
      const el = document.querySelector<HTMLElement>(tag);
      if (el?.matches('[popover]')) el.showPopover();
      const middles = [...(el?.childNodes ?? [])].filter((node) => node.textContent?.trim() && !(node instanceof HTMLElement && node.slot)).map((node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        const { top, bottom, width } = range.getBoundingClientRect();
        return width ? Math.round((top + bottom) / 2) : NaN;
      });
      return middles.length === 5 && Math.max(...middles) - Math.min(...middles) <= 5 ? [] : [`${tag}: at ${middles.join(', ')}`];
    }), tags);
    const wrong: string[] = [];
    // A few at a time: what is open over the page is not in the way of the next.
    for (let i = 0; i < tags.length; i += 12) {
      const these = tags.slice(i, i + 12);
      await page.evaluate(async (html) => { document.getElementById('stage')!.innerHTML = html; }, these.map((tag) => {
        const [before, after] = AROUND[tag] ?? ['', ''];
        return `<div style="inline-size: 50rem">${before}<${tag} ${SHOWN[tag] ?? ''}>You are on the <b>Team</b> plan. <a href="#x">Upgrade</a> it.</${tag}>${after}</div>`;
      }).join(''));
      await updated(page);
      wrong.push(...await read(these));
    }
    expect(wrong).toEqual([]);
    // One that is written later, piece by piece.
    await page.evaluate(() => { document.getElementById('stage')!.innerHTML = '<pm-card heading="Plan"></pm-card>'; });
    await updated(page);
    await page.evaluate(() => document.querySelector('pm-card')!.append('You are on the ', Object.assign(document.createElement('b'), { textContent: 'Team' }), ' plan. ', Object.assign(document.createElement('a'), { textContent: 'Upgrade' }), ' it.'));
    await updated(page);
    expect(await read(['pm-card'])).toEqual([]);
    // What is no sentence stands in a column as ever: a text of its own, a field, a button as wide as the card.
    await page.evaluate(() => { document.getElementById('stage')!.innerHTML = '<div style="inline-size: 20rem"><pm-card>Your plan<pm-input label="Name"></pm-input><pm-button>Save</pm-button></pm-card></div>'; });
    await updated(page);
    const column = await page.evaluate(() => [...document.querySelectorAll('pm-input, pm-button')].map((el) => { const { top, bottom, width } = el.getBoundingClientRect(); return { top, bottom, width: Math.round(width) }; }));
    expect(column[1]!.top - column[0]!.bottom).toBeCloseTo(16.4, 0);
    expect(column[1]!.width).toBe(column[0]!.width);
    expect(errors).toEqual([]);
  });

  test('the name of a field stands as near to its control in every field, a group of choices too, also after the page has hidden and shown it', async () => {
    const demos = CATALOG.filter((c) => !c.childOf && manifest.components.some((m) => m.tag === c.tag && m.attributes.some((a) => a.name === 'label')));
    const { page } = await openLooks(browser, repo.port, demos.map(({ tag, demo }) => `<section data-demo="${tag}">${demo}</section>`).join(''));
    await updated(page);
    const rooms = () => page.evaluate((tags) => tags.flatMap((tag) => window.looks.inside(document.querySelector(`[data-demo="${tag}"] ${tag}`)!).flatMap((name) => {
      if (!name.matches('.pm-field > :is(label, legend, .pm-label)') || name.getBoundingClientRect().height < 2) return [];
      let control = name.nextElementSibling;
      while (control && !control.getBoundingClientRect().height) control = control.nextElementSibling;
      return control ? [{ tag, room: control.getBoundingClientRect().top - name.getBoundingClientRect().bottom }] : [];
    })), demos.map((d) => d.tag));
    const drawn = await rooms();
    const like = drawn.find((r) => r.tag === 'pm-input')!.room;
    expect(like).toBeGreaterThan(4);
    expect(drawn.length).toBeGreaterThan(20);
    expect(drawn.filter((r) => Math.abs(r.room - like) > 0.5)).toEqual([]);
    // Safari's engine sets the legend of a grid in another way once the grid was laid out before.
    await page.evaluate(() => { document.body.style.display = 'none'; void document.body.offsetHeight; document.body.style.display = ''; });
    await updated(page);
    expect((await rooms()).filter((r) => Math.abs(r.room - like) > 0.5)).toEqual([]);
  });

  test('a hint and what is wrong look the same under every field, and what is wrong has a red line, also under the mouse', async () => {
    const LINES = '.pm-input, .pm-select, .pm-dropzone, .pm-signature, .pm-editor-box, .pm-be, .pm-phone-country, .pm-transfer-pane:last-child, :is(.pm-checkbox, .pm-radio, .pm-switch):not(:checked)';
    const fields = manifest.components.filter((c) => ['hint', 'error'].every((name) => c.attributes.some((a) => a.name === name))).map((c) => c.tag);
    const demos = CATALOG.filter((c) => fields.includes(c.tag) && !c.childOf);
    expect(demos.length).toBeGreaterThan(20);
    const { page } = await openLooks(browser, repo.port, demos.map(({ tag, demo }) => `<section data-demo="${tag}">${demo}</section>`).join(''));
    await page.evaluate((tags) => { for (const el of document.querySelectorAll(tags.join())) { el.setAttribute('hint', 'Once a month'); el.setAttribute('error', 'Not right'); } }, fields);
    await updated(page);
    const read = () => page.evaluate(({ tags, LINES }) => tags.map((tag) => {
      const { looks } = window;
      const parts = looks.inside(document.querySelector(`[data-demo="${tag}"] ${tag}`)!);
      const message = (name: string, colour: string) => {
        const part = parts.find((el) => el.matches(name))!;
        const s = getComputedStyle(part);
        const { top, bottom } = part.getBoundingClientRect();
        return { top, bottom, drawn: `${s.display} ${s.fontSize} ${s.fontWeight} ${getComputedStyle(part, '::before').inlineSize}`, colours: [looks.look(part).text, ...looks.colours(part, [colour])] };
      };
      const [hint, error] = [message('.pm-hint', 'var(--pm-color-fg-muted)'), message('.pm-error', 'var(--pm-color-danger-text)')];
      const lines = parts.filter((el) => el.matches(LINES) && !el.closest('[popover], dialog') && looks.look(el).line).map((el) => ({ name: looks.name(el), colours: [looks.look(el).line, ...looks.colours(el, ['var(--pm-color-danger-border-strong)'])] }));
      return { tag, hint, error, gap: error.top - hint.bottom, lines };
    }), { tags: demos.map((d) => d.tag), LINES });
    const same = ([drawn = '', wanted = '']: string[]) => sameColour(drawn, wanted);
    const grey = (at: Awaited<ReturnType<typeof read>>) => at.flatMap((f) => f.lines.filter((l) => !same(l.colours)).map((l) => l.name));
    const at = await read();
    const like = at.find((f) => f.tag === 'pm-input')!;
    expect(like.error.drawn).toStartWith('flex');
    expect(like.gap).toBeGreaterThan(4);
    expect(at.filter((f) => f.hint.drawn !== like.hint.drawn || f.error.drawn !== like.error.drawn || !same(f.hint.colours) || !same(f.error.colours) || Math.abs(f.gap - like.gap) > 0.5).map(({ tag, hint, error, gap }) => ({ tag, hint, error, gap }))).toEqual([]);
    expect(at.reduce((sum, f) => sum + f.lines.length, 0)).toBeGreaterThan(20);
    expect(grey(at)).toEqual([]);
    for (const { tag } of demos) {
      const part = page.locator(`[data-demo="${tag}"] :is(${LINES})`).first();
      if (!await part.count()) continue;
      await part.hover({ force: true });
      expect(grey(await read()), `the mouse over ${tag}`).toEqual([]);
    }
  });
});

describe('tables', () => {
  /** The colour of each cell of a row, in its middle just under its upper edge, where nothing stands. */
  const cells = async (page: Page, row: Locator) => {
    const box = (await row.boundingBox())!;
    const middles = await row.locator('td').evaluateAll((all) => all.map((td) => { const { left, width } = td.getBoundingClientRect(); return left + width / 2; }));
    const seen = await picture(page, box);
    return middles.map((x) => seen.at(Math.round((x - box.x) * seen.scale), Math.round(5 * seen.scale)));
  };

  test('a row has one colour from edge to edge, over frozen columns and in a pinned row too: striped, under the mouse, chosen', async () => {
    const wrong: string[] = [];
    for (const mode of ['light', 'dark'] as const) for (const [tag, html] of Object.entries(TABLES)) {
      const { page, errors } = await openLooks(browser, repo.port, html, { mode });
      await page.evaluate(() => document.documentElement.style.setProperty('--pm-motion-scale', '0'));
      const row = (name: string) => page.locator(tag).locator('tbody tr', { hasText: name });
      /** One colour over the row, and not that of a plain row. */
      const look = async (state: string, name: string, plain?: readonly number[]) => {
        const colours = await cells(page, row(name));
        if (colours.some((c) => distance(c, colours[0]!) > 6)) wrong.push(`${tag} ${mode}: a ${state} row is ${colours.map((c) => c.join(' ')).join(' | ')}`);
        if (plain && distance(colours[0]!, plain) < 15) wrong.push(`${tag} ${mode}: a ${state} row looks like any other`);
        return colours[0]!;
      };
      await page.mouse.move(0, 0);
      const plain = await look('plain', 'Acme');
      await look('striped', 'Globex', plain);
      await row('Initech').locator('td').nth(1).hover();
      await updated(page);
      await look('hovered', 'Initech', plain);
      if (tag === 'pm-data-table') {
        for (const name of ['Acme', 'Umbrella']) await row(name).locator('input[type="checkbox"]').click();
        await page.mouse.move(0, 0);
        await updated(page);
        await look('chosen', 'Acme', plain);
        await look('pinned and chosen', 'Umbrella', plain);
      }
      expect(errors).toEqual([]);
      await page.context().close();
    }
    expect(wrong).toEqual([]);
  });

  test('on a phone the head of a table has one line, its own, and none under each of its buttons', async () => {
    const DATA = `columns='[{"key":"a","label":"A","sortable":true},{"key":"b","label":"B","sortable":true}]' rows='[{"a":"1","b":"2"}]'`;
    const { page } = await openLooks(browser, repo.port, `<div style="inline-size: 20rem"><pm-table caption="T" ${DATA}></pm-table></div>`, { deviceScaleFactor: 2 });
    const head = (await page.locator('pm-table thead').boundingBox())!;
    const at = await picture(page, head);
    const lines: number[] = [];
    for (const button of await page.locator('pm-table thead .pm-sort').all()) {
      const box = (await button.boundingBox())!;
      // Down from the end of the button, in the middle of it: how often something begins that is not the ground of the head.
      const x = Math.round((box.x + box.width / 2 - head.x) * at.scale);
      const strip = Array.from({ length: Math.round((head.y + head.height - box.y - box.height + 3) * at.scale) }, (_, i) => at.at(x, Math.floor(head.height * at.scale) - 1 - i)).reverse();
      const drawn = strip.map((c) => distance(c, strip[0]!) > 20);
      lines.push(drawn.filter((is, i) => is && !drawn[i - 1]).length);
    }
    expect(lines).toEqual([1, 1]);
    // That of a data table, with its filters, opens from a button.
    const { page: data } = await openLooks(browser, repo.port, `<div style="inline-size: 20rem"><pm-data-table caption="T" searchable ${DATA.replace('"label":"B"', '"label":"B","filter":"text"')}></pm-data-table></div>`);
    await data.locator('pm-data-table .pm-dt-tools').click();
    await updated(data);
    const own = await data.locator('pm-data-table thead :is(th, td)').evaluateAll((all) => all.filter((cell) => cell.checkVisibility()).map((cell) => {
      const { boxShadow, borderBottomWidth } = getComputedStyle(cell);
      return `${cell.localName} ${boxShadow.startsWith('rgba(0, 0, 0, 0)') ? 'none' : boxShadow} ${borderBottomWidth}`;
    }));
    expect(own).toEqual(['th none 0px', 'th none 0px', 'td none 0px']);
  });

  test('stripes are seen on every surface, light and dark', async () => {
    const { page } = await openLooks(browser, repo.port, `${TABLES['pm-table']}<table class="pm-table" data-striped><tbody><tr><td>Acme</td></tr><tr><td>Globex</td></tr></tbody></table>`);
    const faint: string[] = [];
    for (const surface of SURFACES) for (const mode of ['light', 'dark']) {
      await page.evaluate(([surface, mode]) => Object.assign(document.documentElement.dataset, { surface, mode }), [surface, mode] as const);
      await updated(page);
      for (const table of ['pm-table', 'table.pm-table']) {
        const row = page.locator(`${table} >> tbody tr`).nth(1);
        const stripes = (on: boolean) => page.locator(table).first().evaluate((el, on) => el.toggleAttribute(el instanceof HTMLTableElement ? 'data-striped' : 'striped', on), on).then(() => updated(page));
        const [striped] = await cells(page, row);
        await stripes(false);
        const [plain] = await cells(page, row);
        await stripes(true);
        if (distance(striped!, plain!) < 15) faint.push(`${table}, ${surface} ${mode}: ${plain!.join(' ')} and ${striped!.join(' ')}`);
      }
    }
    expect(faint).toEqual([]);
  });

  test('a tone is one colour in the page and in every element that sets it on a part', async () => {
    const { page } = await openLooks(browser, repo.port, `${DEMOS}${Object.values(TABLES).join('')}`);
    const { parts, off } = await page.evaluate(() => {
      const { all, colours, name } = window.looks;
      const drawn = (el: Element) => colours(el, ['var(--pm-tone-solid)', 'var(--pm-tone-soft)', 'var(--pm-tone-text)']).join(', ');
      const inPage = new Map<string, string>();
      const page = (tone: string) => {
        let got = inPage.get(tone);
        if (got === undefined) {
          const probe = document.body.appendChild(Object.assign(document.createElement('i'), { hidden: true }));
          probe.dataset['tone'] = tone;
          inPage.set(tone, (got = drawn(probe)));
          probe.remove();
        }
        return got;
      };
      const parts = all().filter((el) => el.getRootNode() instanceof ShadowRoot && el.getAttribute('data-tone'));
      return { parts: parts.length, off: [...new Set(parts.filter((el) => drawn(el) !== page(el.getAttribute('data-tone')!)).map((el) => `${name(el)} (${el.getAttribute('data-tone')})`))] };
    });
    expect(off).toEqual([]);
    expect(parts).toBeGreaterThan(50);
  });

  test('the head of a column stands over its values: at the start, in the middle, at the end, with its arrow and its menu on the inner side', async () => {
    const { page, errors } = await openLooks(browser, repo.port, Object.values(TABLES).join(''));
    const wrong: string[] = [];
    for (const dir of ['ltr', 'rtl']) for (const [width, density] of [[1200, 1], [760, 0.8], [1000, 1.3]] as const) {
      await page.evaluate(([dir, width, density]) => {
        document.documentElement.dir = dir;
        document.documentElement.style.setProperty('--pm-density', String(density));
        for (const table of document.querySelectorAll<HTMLElement>('pm-table, pm-data-table')) table.style.inlineSize = `${width}px`;
      }, [dir, width, density] as const);
      await updated(page);
      const heads = await page.evaluate(() => [...document.querySelectorAll('pm-table, pm-data-table')].flatMap((table) => {
        const rtl = getComputedStyle(table).direction === 'rtl';
        // From the start of the line to its end, in either direction of text.
        const along = ({ left, right }: { left: number; right: number }) => (rtl ? { start: -right, end: -left } : { start: left, end: right });
        const words = (el: Element) => {
          const range = document.createRange();
          range.selectNodeContents(el.querySelector('.pm-badge') ?? el);
          const badge = el.querySelector('.pm-badge');
          return along(badge ? badge.getBoundingClientRect() : range.getBoundingClientRect());
        };
        const root = table.shadowRoot!;
        return [...root.querySelectorAll('thead th:not(.pm-select-cell)')].map((th, i) => {
          const label = th.querySelector('.pm-dt-label') ?? th.querySelector('.pm-sort') ?? th;
          const text = document.createRange();
          text.selectNodeContents([...label.childNodes].find((n) => n instanceof Text && n.data.trim())!);
          const part = (which: string) => { const el = th.querySelector(which); return el && along(el.getBoundingClientRect()); };
          const { top, bottom } = text.getBoundingClientRect();
          return {
            line: Math.round(((top + bottom) / 2 - th.getBoundingClientRect().top) * 10) / 10, table: table.localName,
            name: `${table.localName}, ${label.textContent?.trim()}`, align: th.getAttribute('data-align') ?? 'start', label: along(text.getBoundingClientRect()), arrow: part('.pm-sort svg'), menu: part('.pm-dt-colmenu'),
            // The empty edge of an arrow counts for nothing.
            edge: th.querySelector('.pm-sort') ? -parseFloat(getComputedStyle(th.querySelector('.pm-sort svg')!).marginInlineEnd) : 0,
            values: [...root.querySelectorAll('tbody tr')].map((tr) => words(tr.querySelectorAll('td:not(.pm-select-cell)')[i]!)),
          };
        });
      }));
      expect(heads).toHaveLength(12);
      // Whether a column sorts or not, its label is on the line of the others.
      for (const table of Object.keys(TABLES)) expect(new Set(heads.filter((head) => head.table === table).map((head) => head.line)).size, `${table}, ${dir}, density ${density}`).toBe(1);
      for (const { name, align, label, arrow, menu, edge, values } of heads) {
        const at = `${name} at the ${align}, ${dir}, ${width} px, density ${density}`;
        const middle = (box: { start: number; end: number }) => (box.start + box.end) / 2;
        for (const value of values) {
          const off = align === 'end' ? label.end - value.end : align === 'center' ? middle({ start: label.start, end: arrow!.end - edge }) - middle(value) : label.start - value.start;
          if (Math.abs(off) > 1) { wrong.push(`${at}: ${Math.round(off * 10) / 10} px off its values`); break; }
        }
        for (const [part, box] of Object.entries({ arrow, menu })) if (box && (align === 'end' ? box.end > label.start : box.start < label.end)) wrong.push(`${at}: its ${part} stands on the outer side`);
      }
    }
    expect(wrong).toEqual([]);
    // The keyboard goes in the order of the document: the label that sorts, then the menu.
    await page.locator('pm-data-table th[data-col="amount"] .pm-sort').focus();
    await page.keyboard.press('Tab');
    expect(await page.locator('pm-data-table').evaluate((el) => { const on = el.shadowRoot!.activeElement; return `${on?.className} of ${on?.closest('th')?.dataset['col']}`; })).toBe('pm-dt-icon pm-dt-colmenu of amount');
    // In a narrow box the heads are a row of buttons, over no column: each arrow after its label.
    await page.evaluate(() => { document.documentElement.dir = 'ltr'; document.querySelector<HTMLElement>('pm-table')!.style.inlineSize = '480px'; });
    await updated(page);
    expect(await page.locator('pm-table .pm-sort').evaluateAll((all) => all.map((b) => { const text = document.createRange(); text.selectNodeContents(b.firstChild!.nextSibling ?? b); return b.querySelector('svg')!.getBoundingClientRect().left > b.getBoundingClientRect().left + b.getBoundingClientRect().width / 2; }))).toEqual([true, true, true, true]);
    expect(errors).toEqual([]);
  });

  /** The heads of a data table: how wide each column is, what is seen of its label, its arrow and its menu. */
  const heads = (page: Page) => page.evaluate(() => {
    const root = document.querySelector('pm-data-table')!.shadowRoot!;
    const box = (el: Element) => { const { left, right, top, bottom } = el.getBoundingClientRect(); return { left, right, top, bottom }; };
    return Object.fromEntries([...root.querySelectorAll<HTMLElement>('thead th[data-col]')].map((th) => {
      const cell = box(th), label = th.querySelector('.pm-dt-label')!, arrow = th.querySelector('.pm-sort svg'), menu = th.querySelector('.pm-dt-colmenu')!, words = document.createRange();
      words.selectNodeContents(label);
      const seen = box(label), at = box(menu), a = arrow && box(arrow), button = a && box(th.querySelector('.pm-sort')!);
      return [th.dataset['col']!, {
        width: cell.right - cell.left, room: parseFloat(getComputedStyle(th).paddingInlineStart) * 2, icon: a ? a.right - a.left : 0,
        label: { left: seen.left - cell.left, right: seen.right - cell.left, width: words.getBoundingClientRect().width },
        // What does not fit is not drawn: it stands under the line that is seen.
        arrow: a && button && a.top < button.bottom - 1 ? { left: a.left - cell.left, right: a.right - cell.left } : null,
        menu: {
          left: at.left - cell.left, right: at.right - cell.left, high: at.bottom - at.top, shown: getComputedStyle(menu).opacity === '1',
          pressed: root.elementFromPoint((at.left + at.right) / 2, (at.top + at.bottom) / 2)?.closest('.pm-dt-colmenu') === menu,
        },
      }];
    }));
  });
  type Head = Awaited<ReturnType<typeof heads>>[string];
  /** What is wrong with a head whose menu is shown: a hidden or a small button, or one over the label or the arrow. */
  const crowded = ({ width, label, arrow, menu }: Head) => {
    const over = (part: { left: number; right: number }) => Math.min(part.right, menu.right) - Math.max(part.left, menu.left) > 0.6;
    return [
      ...(menu.shown && menu.pressed ? [] : ['the menu is not there']), ...(menu.left < 0 || menu.right > width || menu.right - menu.left < 24 || menu.high < 24 ? ['the menu is cut or small'] : []),
      ...(over(label) ? ['the menu lies over the label'] : []), ...(arrow && over({ left: arrow.left + 2, right: arrow.right - 2 }) ? ['the menu lies over the arrow'] : []),
    ];
  };
  const cut = ({ label }: Head) => label.width - (label.right - label.left) > 0.6;

  test('a column is as wide as its label and one icon, and stands still while a person points at its head, sorts it or opens its menu', async () => {
    // A value that does not break makes the table wider than its frame: the columns without values are as narrow as they can be.
    const columns = (['start', 'center', 'end'] as const).flatMap((align) => [
      { key: align, label: 'Status', align, sortable: true, ...(align === 'start' && { pin: 'start' }) }, { key: `${align} with room`, label: 'Status', align, sortable: true }, { key: `${align}, not sorted`, label: 'Status', align },
    ]);
    const row = Object.fromEntries(columns.map(({ key }) => [key, key.includes('room') ? 'x'.repeat(20) : '']));
    const html = `<pm-data-table label="Tickets" style="inline-size: 1100px" columns='${JSON.stringify([...columns, { key: 'long', label: 'Long' }])}' rows='${JSON.stringify([{ ...row, long: 'x'.repeat(160) }])}'></pm-data-table>`;
    const wrong: string[] = [];
    for (const dir of ['ltr', 'rtl']) {
      const { page, errors } = await openLooks(browser, repo.port, html);
      await page.evaluate((dir) => { document.documentElement.dir = dir; document.documentElement.style.setProperty('--pm-motion-scale', '0'); }, dir);
      await updated(page);
      const rest = await heads(page);
      expect(Object.keys(rest)).toHaveLength(10);
      const icon = rest['start']!.icon;
      for (const { key } of columns) {
        const { width, label, room } = rest[key]!;
        // The arrow or the menu, and the pin of a pinned column; a label in the middle has the room of the menu on both sides.
        const icons = 1 + Number(key === 'start') + Number(key === 'center, not sorted');
        if (!key.includes('room') && width - label.width - room > icons * (icon + 4.5)) wrong.push(`${key}, ${dir}: ${Math.round(width - label.width - room)} px wider than its label, for ${icons} of ${Math.round(icon)} px`);
        const head = page.locator(`pm-data-table th[data-col="${key}"]`);
        const sorts = !key.includes('not sorted');
        const look = async (state: string, menu: boolean) => {
          await updated(page);
          const now = await heads(page), it = now[key]!;
          const moved = Object.keys(rest).filter((k) => Math.abs(now[k]!.width - rest[k]!.width) > 0.1);
          if (moved.length) wrong.push(`${key}, ${dir}, ${state}: ${moved.join(', ')} moved`);
          if (menu) wrong.push(...crowded(it).map((what) => `${key}, ${dir}, ${state}: ${what}`));
          const sorted = state !== 'under the mouse' && sorts;
          if (sorted && !it.arrow) wrong.push(`${key}, ${dir}, ${state}: no arrow says how it is sorted`);
          // Two things beside the label of a sorted column: only there it gives way, and only if there is no other room.
          if (!(sorted && menu && !key.includes('room')) && (cut(it) || Math.abs(it.label.left - rest[key]!.label.left) > 0.6)) wrong.push(`${key}, ${dir}, ${state}: its label is cut or has moved`);
        };
        await head.scrollIntoViewIfNeeded();
        await head.hover({ position: { x: 14, y: 4 } });
        await look('under the mouse', true);
        if (sorts) {
          await head.locator('.pm-dt-label').click();
          await look('sorted', true);
        }
        await head.locator('.pm-dt-colmenu').click();
        await look('with its menu open', true);
        await page.keyboard.press('Escape');
        await page.evaluate(() => { let on: Element | null = document.activeElement; while (on?.shadowRoot?.activeElement) on = on.shadowRoot.activeElement; (on as HTMLElement | null)?.blur(); });
        if (sorts) await head.locator('.pm-dt-label').click();
        await page.mouse.move(0, 0);
        // The mouse pressed it last, so it has the focus still: the menu is for the keyboard and the mouse that is there.
        await look('sorted, and left', false);
        if ((await heads(page))[key]!.menu.shown) wrong.push(`${key}, ${dir}: its menu stays when the mouse has left`);
      }
      // The keyboard finds the menu at the label.
      await page.locator('pm-data-table th[data-col="center"] .pm-sort').focus();
      await page.keyboard.press('Tab');
      await updated(page);
      wrong.push(...crowded((await heads(page))['center']!).map((what) => `for the keyboard, ${dir}: ${what}`));
      expect(errors).toEqual([]);
      await page.context().close();
    }
    if (BROWSER === 'chromium') { // a touch screen has no mouse to point with: every menu is there
      const { page } = await openLooks(browser, repo.port, html, { hasTouch: true, isMobile: true, viewport: { width: 1280, height: 900 } });
      for (const [key, head] of Object.entries(await heads(page))) {
        if (head.menu.right < 0 || key === 'long') continue;
        wrong.push(...crowded({ ...head, menu: { ...head.menu, pressed: true } }).map((what) => `${key}, on a touch screen: ${what}`), ...(cut(head) ? [`${key}, on a touch screen: its label is cut`] : []));
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe('what lies under a part', () => {
  test('nothing shines through a row that slides over its buttons: at rest, chosen, under the mouse and pressed', async () => {
    const row = (more: string) => `<pm-list-item heading="Ada Lovelace" description="Weekly report" href="#ada" ${more}><pm-button slot="swipe-start" size="lg">Read</pm-button><pm-button slot="swipe-end" tone="danger" size="lg">Delete</pm-button></pm-list-item>`;
    const { page, errors } = await openLooks(browser, repo.port, ['', 'bordered'].map((kind) => `<pm-list label="Mail" ${kind}>${row('')}${row('selected')}</pm-list>`).join(''));
    await page.evaluate(() => document.documentElement.style.setProperty('--pm-motion-scale', '0'));
    const through: string[] = [];
    for (const [n, surface] of SURFACES.entries()) {
      const mode = n % 2 ? 'dark' : 'light';
      await page.evaluate(([surface, mode]) => Object.assign(document.documentElement.dataset, { surface, mode }), [surface, mode] as const);
      await updated(page);
      for (const [i, name] of ['a row', 'a chosen row', 'a row in a frame', 'a chosen row in a frame'].entries()) {
        const button = page.locator('[slot="swipe-start"]').nth(i);
        const box = (await button.boundingBox())!;
        /** The part of the row over the button, as it is drawn with the button and without it. */
        const look = async (state: string) => {
          await updated(page);
          const seen = await picture(page, box);
          await button.evaluate((el: HTMLElement) => { el.style.visibility = 'hidden'; });
          await updated(page);
          const alone = await picture(page, box);
          await button.evaluate((el: HTMLElement) => { el.style.visibility = ''; });
          const most = Math.max(...Array.from({ length: seen.width * seen.height }, (_, n) => [n % seen.width, Math.floor(n / seen.width)] as const).map(([x, y]) => distance(seen.at(x, y), alone.at(x, y))));
          // A flat colour in a layer has a grain of one or two steps in each channel.
          if (most > 9) through.push(`${name} ${state}, ${surface} ${mode}: ${most}`);
        };
        await page.mouse.move(0, 0);
        await look('at rest');
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await look('under the mouse');
        await page.mouse.down();
        await look('pressed');
        await page.mouse.move(0, 0);
        await page.mouse.up();
      }
    }
    expect(through).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('a part that blurs what is under it stands in no box that is clipped, masked, filtered or faded: there is nothing to blur in one', async () => {
    const { page } = await openLooks(browser, repo.port, DEMOS);
    await page.evaluate(() => document.documentElement.style.setProperty('--pm-motion-scale', '0'));
    await updated(page);
    const blurred: string[] = [];
    for (const surface of ['flat', 'glass']) {
      await page.evaluate((surface) => { document.documentElement.dataset['surface'] = surface; }, surface);
      const { parts, held } = await page.evaluate(() => {
        const { all, name, up } = window.looks;
        const parts = all().filter((el) => getComputedStyle(el).backdropFilter !== 'none' && el.checkVisibility() && !el.matches(':popover-open, :modal'));
        const held = parts.flatMap((el) => {
          for (let box = up(el); box && box !== document.documentElement && !box.matches(':popover-open, :modal'); box = up(box)) {
            const { display, clipPath, maskImage, filter, opacity, mixBlendMode } = getComputedStyle(box);
            if (display !== 'contents' && (clipPath !== 'none' || maskImage !== 'none' || filter !== 'none' || opacity !== '1' || mixBlendMode !== 'normal')) return [`${name(el)} in ${name(box)}`];
          }
          return [];
        });
        return { parts: parts.map((el) => name(el)), held };
      });
      blurred.push(...held);
      expect(parts.join(' ')).toContain('pm-app-bar');
    }
    expect([...new Set(blurred)]).toEqual([]);
    // The shadow of the bar still ends at its sides, where it meets the sidebar.
    const bar = page.locator('.pm-app-main pm-app-bar').first();
    expect(await bar.evaluate((el) => getComputedStyle(el.shadowRoot!.querySelector('.pm-app-bar')!).clipPath)).toMatch(/^inset\(0(px)? 0(px)? -/);
  });
});

describe('what is filled with a colour', () => {
  const TONES = ['accent', 'secondary', 'neutral', 'success', 'warning', 'danger', 'info'];
  /** Filled parts that no demo shows. */
  const MORE = `<section data-demo="filled"><pm-tag variant="solid">A</pm-tag><button class="pm-tag" aria-pressed="true">A</button><pm-alert variant="solid" heading="Saved"></pm-alert><pm-banner variant="solid">A</pm-banner>
    <pm-indicator count="8"><pm-avatar name="Ada Lovelace"></pm-avatar></pm-indicator><pm-chat-message from="me" name="Ada">Hello</pm-chat-message><pm-scheduler label="This month" view="month"></pm-scheduler>
    <pm-tree label="Files" selection="checkbox"><pm-tree-item label="A" checked></pm-tree-item></pm-tree></section>`;

  test('it has the sheen of its surface over the colour; a dot, a line and what is full of text have their colour alone', async () => {
    const { page, errors } = await openLooks(browser, repo.port, `${DEMOS}${MORE}`);
    for (const surface of ['gradient', 'glass']) {
      await page.evaluate((surface) => Object.assign(document.documentElement.dataset, { surface }), surface);
      await updated(page);
      const { filled, odd } = await page.evaluate((tones) => {
        const { all, colours, look, name, visible } = window.looks;
        const MARKS = '.pm-chart-swatch'; // the colour of a line in the chart, as the line has it
        // A message or a count: any light under the text would take from its contrast.
        const WORDS = '.pm-alert, .pm-banner, .pm-message-bubble, .pm-dt-count, .pm-indicator-badge, .pm-nav-count';
        const probe = document.body.appendChild(document.createElement('i'));
        probe.style.backgroundImage = 'var(--pm-sf-solid-image)';
        const sheen = getComputedStyle(probe).backgroundImage;
        probe.remove();
        const solids = ['tone', ...tones.map((tone) => `color-${tone}`)].flatMap((role) => [`var(--pm-${role}-solid)`, `var(--pm-${role}-mark)`]);
        const parts = all().filter((el) => {
          const { width, height } = el.getBoundingClientRect();
          return Math.min(width, height) >= 12 && !el.matches(MARKS) && visible(el) && look(el).fill.endsWith(' 255') && colours(el, solids).includes(look(el).fill);
        });
        return { filled: parts.length, odd: [...new Set(parts.filter((el) => getComputedStyle(el).backgroundImage.startsWith(sheen) === el.matches(WORDS)).map((el) => name(el)))] };
      }, TONES);
      expect(filled, surface).toBeGreaterThan(30);
      expect(odd, surface).toEqual([]);
    }
    expect(errors).toEqual([]);
  });

  test('a slider, a range slider, a progress bar and a meter are filled alike on every surface', async () => {
    const { page } = await openLooks(browser, repo.port, `<div style="display: grid; gap: 1rem; inline-size: 20rem"><pm-slider label="A" value="60"></pm-slider><pm-range-slider label="A" value="0,60"></pm-range-slider>
      <pm-progress label="A" value="60"></pm-progress><pm-meter label="A" value="60"></pm-meter></div>`, { deviceScaleFactor: 2 });
    const BARS: Record<string, string> = { 'pm-slider': '.pm-slider', 'pm-range-slider': '.pm-range-track', 'pm-progress': '.pm-progress', 'pm-meter': '.pm-meter-track' };
    const unlike: string[] = [];
    for (const surface of SURFACES) for (const mode of ['light', 'dark']) {
      await page.evaluate(([surface, mode]) => Object.assign(document.documentElement.dataset, { surface, mode }), [surface, mode] as const);
      await updated(page);
      const seen: Record<string, (readonly number[])[]> = {};
      for (const [tag, bar] of Object.entries(BARS)) {
        const box = (await page.locator(tag).locator(bar).boundingBox())!;
        const groove = tag === 'pm-slider' ? (await page.locator('pm-range-slider .pm-range-track').boundingBox())!.height : box.height;
        const at = await picture(page, box);
        // Along the filled part, below its middle, where the lit edge of a groove would lie over it.
        seen[tag] = [0.12, 0.3, 0.48].map((x) => at.at(Math.round(box.width * x * at.scale), Math.round((box.height / 2 + groove * 0.2) * at.scale)));
      }
      for (const [tag, colours] of Object.entries(seen)) colours.forEach((c, i) => { if (distance(c, seen['pm-range-slider']![i]!) > 30) unlike.push(`${surface} ${mode}, ${tag} at ${i}: ${c.join(' ')}, a range ${seen['pm-range-slider']![i]!.join(' ')}`); });
    }
    expect(unlike).toEqual([]);
  });

  test('the empty part of a meter has one ground, in steps too', async () => {
    const { page } = await openLooks(browser, repo.port, '<pm-meter label="A" value="20"></pm-meter><pm-meter label="A" value="1" max="4" segments="4"></pm-meter>');
    const unlike: string[] = [];
    // On outline a track has a line around it, which the gaps between the steps would cut: there the steps have some of its colour.
    for (const surface of SURFACES.filter((s) => s !== 'outline')) for (const mode of ['light', 'dark']) {
      const [track, steps] = await page.evaluate(([surface, mode]) => {
        Object.assign(document.documentElement.dataset, { surface, mode });
        return window.looks.all().filter((el) => el.matches('.pm-meter-track')).map((el, i) => window.looks.colours(el, [getComputedStyle(el, i ? '::before' : undefined).backgroundColor])[0]!);
      }, [surface, mode] as const);
      if (!sameColour(track!, steps!)) unlike.push(`${surface} ${mode}: ${steps}, not ${track}`);
    }
    expect(unlike).toEqual([]);
  });

  test('how strong a password is looks like a meter: its ground, its colours and its height', async () => {
    const LEVELS = { bad: 'abcdefgh', ok: 'Abcdefgh1', good: 'Abcdefgh-123' };
    const { page } = await openLooks(browser, repo.port, Object.entries(LEVELS).map(([level, password]) => `<div data-level="${level}"><div class="pm-meter" data-size="sm" data-level="${level}"><div class="pm-meter-track"><div class="pm-meter-fill" style="--pm-value: 40"></div></div></div>
      <pm-input label="A" type="password" strength value="${password}"></pm-input></div>`).join(''));
    await page.evaluate(() => document.documentElement.style.setProperty('--pm-motion-scale', '0'));
    const unlike: string[] = [];
    for (const surface of SURFACES) for (const mode of ['light', 'dark']) {
      await page.evaluate(([surface, mode]) => Object.assign(document.documentElement.dataset, { surface, mode }), [surface, mode] as const);
      await updated(page);
      unlike.push(...(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#stage > [data-level]')].flatMap((at) => {
        const look = (el: Element) => { const { backgroundColor, backgroundImage, boxShadow } = getComputedStyle(el); return `${window.looks.colours(el, [backgroundColor])[0]}, ${backgroundImage}, ${boxShadow}, ${el.getBoundingClientRect().height} px`; };
        const [track, fill] = ['.pm-meter-track', '.pm-meter-fill'].map((part) => look(at.querySelector(part)!));
        const steps = [...at.querySelector('pm-input')!.shadowRoot!.querySelectorAll('[part="strength"] > :not([aria-live])')].map(look);
        const [first, last] = [steps[0]!, steps.at(-1)!];
        return [...(steps.length === 4 && last !== track ? [`${at.dataset.level}, empty: ${last}, a meter ${track}`] : []), ...(first !== fill ? [`${at.dataset.level}, full: ${first}, a meter ${fill}`] : [])];
      }))).map((s) => `${surface} ${mode}, ${s}`));
    }
    expect(unlike).toEqual([]);
  });

  test('what is on keeps its colour where the surface presses it in, so its tick or its words are seen in every tone', async () => {
    const parts = ['<input type="checkbox" class="pm-checkbox" checked>', '<input type="radio" class="pm-radio" checked>', '<input type="checkbox" role="switch" class="pm-switch" checked>',
      '<button class="pm-tag" aria-pressed="true">Chosen</button>', '<nav class="pm-pagination"><button class="pm-page-btn" aria-current="page">3</button></nav>'];
    const { page } = await openLooks(browser, repo.port, TONES.map((tone) => `<p data-tone="${tone}" style="display: flex; gap: 1rem">${parts.join('')}</p>`).join(''), { deviceScaleFactor: 2 });
    await page.addStyleTag({ content: '[data-tone] :is(input, button) { color: transparent !important }' }); // the ground, without the tick and the words
    const faint: string[] = [];
    for (const mode of ['light', 'dark']) {
      await page.evaluate((mode) => Object.assign(document.documentElement.dataset, { surface: 'neumorphic', mode }), mode);
      await updated(page);
      for (const part of await page.locator('[data-tone] :is(input, button)').all()) {
        const { name, ink, box, least } = await part.evaluate((el) => {
          const words = document.createRange();
          words.selectNodeContents(el);
          const { x, y, width, height } = el.textContent ? words.getBoundingClientRect() : el.getBoundingClientRect();
          // Words are as high as their font. A tick and a dot are half as wide as their box; of a switch the side without its thumb.
          const font = parseFloat(getComputedStyle(el).fontSize);
          const box = el.textContent ? { x, y: y + (height - font) / 2, width, height: font } : { x: x + height / 4, y: y + height / 4, width: height / 2, height: height / 2 };
          return { name: `${el.closest('p')!.dataset['tone']} ${el.className}`, ink: window.looks.colours(el, ['var(--pm-tone-on-solid)'])[0]!, box, least: el.textContent ? 4.5 : 3 };
        });
        const ground = await picture(page, box);
        const text = parseColor(`rgb(${ink.split(' ').slice(0, 3).join(' ')})`);
        const worst = Math.min(...Array.from({ length: ground.width * ground.height }, (_, i) => contrastRatio(parseColor(`rgb(${ground.at(i % ground.width, Math.floor(i / ground.width)).join(' ')})`), text)));
        if (worst < least) faint.push(`${name}, ${mode}: ${worst.toFixed(2)}`);
      }
    }
    expect(faint).toEqual([]);
  });
});

// Safari has no forced colours.
if (BROWSER !== 'webkit') describe('in forced colours (Windows high contrast), which take every ground away', () => {
  /** What no demo shows: what is checked, finished, still written, loading or now. */
  const MORE = `<section data-demo="more"><div class="pm-menu" role="menu" popover="manual"><button role="menuitemcheckbox" aria-checked="true">Bold</button><button role="menuitemradio" aria-checked="true">Left</button></div>
    <ol class="pm-steps"><li class="pm-step" data-status="complete"><span class="pm-step-marker"></span><span class="pm-step-text">Cart</span></li><li class="pm-step"><span class="pm-step-marker"></span></li></ol>
    <pm-chat-message name="Ada" streaming>Hello</pm-chat-message><pm-ai-response streaming value="Hello"></pm-ai-response><span class="pm-file-progress"><span style="inline-size: 40%"></span></span>
    <pm-scheduler label="Today" view="day" start-hour="0" end-hour="24"></pm-scheduler><pm-color-picker inline label="Colour" value="#7c5cff"></pm-color-picker></section>`;
  /** What may go, and why nothing is lost with it. */
  const GONE: Record<string, string> = {
    '.pm-skeleton': 'the place kept for what loads',
    '.pm-meter-track::before': 'the steps still to go: the track has a line around each',
    '[part="strength"] > span': 'how strong a password is: the word beside it says so',
  };

  test('what is nothing but a ground is still drawn: every dot, line, caret, tick and bar of every demo', async () => {
    const { page, errors } = await openLooks(browser, repo.port, `${DEMOS}${MORE}`);
    await page.evaluate(() => document.documentElement.style.setProperty('--pm-motion-scale', '0'));
    await page.locator('pm-notification-center').evaluate((el) => { el.setAttribute('open', ''); });
    await page.locator('[data-demo="more"] > .pm-menu').evaluate((el: HTMLElement) => { el.showPopover(); });
    await updated(page);
    const grounds = await page.evaluateHandle(() => {
      const { all, rgba, up } = window.looks;
      const clear = (colour: string) => rgba(colour).endsWith(' 0');
      const same = (a: string, b: string) => { const other = b.split(' ').map(Number); return a.split(' ').every((v, i) => Math.abs(Number(v) - other[i]!) <= 2); };
      /** The ground under a part: the first around it that covers what is behind. (The colour of a choice lets a little through in Chrome.) */
      const under = (el: Element | null) => { for (let e = el; e; e = up(e)) { const ground = rgba(getComputedStyle(e).backgroundColor); if (Number(ground.split(' ')[3]) > 127) return ground; } return '255 255 255 255'; };
      /** The parts of ours with nothing in them, neither words nor another part: whether their ground is seen, and whether they have a line. */
      const read = () => {
        const found = new Map<Element, Record<string, { ground: boolean; line: boolean }>>();
        for (const el of all()) for (const pseudo of ['', '::before', '::after']) {
          const s = getComputedStyle(el, pseudo || null);
          if (pseudo ? !s.content.startsWith('""') : el.textContent?.trim() || el.children.length || el.shadowRoot || el.matches('svg, svg *, img, canvas, slot, style, td')) continue;
          // A box of a demo's own has the ground the demo gives it.
          if (!pseudo && !(el.getRootNode() instanceof ShadowRoot) && !/(?:^| )pm-/.test(el.getAttribute('class') ?? '')) continue;
          const { width, height } = pseudo ? { width: parseFloat(s.width), height: parseFloat(s.height) } : el.getBoundingClientRect();
          if (!(width > 0 && height > 0) || s.display === 'none' || s.scale === '0' || Number(s.opacity) < 0.05 || !el.checkVisibility({ visibilityProperty: true })) continue;
          const ground = rgba(s.backgroundColor);
          const lines = [[s.borderTopWidth, s.borderTopColor], [s.borderBottomWidth, s.borderBottomColor], [s.borderLeftWidth, s.borderLeftColor], [s.outlineStyle === 'none' ? '0' : s.outlineWidth, s.outlineColor]] as const;
          found.set(el, { ...found.get(el), [pseudo]: {
            ground: s.backgroundImage.includes('gradient') || (!clear(ground) && !same(ground, under(pseudo ? el : up(el)))),
            line: lines.some(([width, colour]) => parseFloat(width) > 0 && !clear(colour)),
          } });
        }
        return found;
      };
      return { read, usual: read() };
    });
    await page.emulateMedia({ forcedColors: 'active' });
    await updated(page);
    const { drawn, lost } = await grounds.evaluate(({ read, usual }, gone) => {
      const now = read();
      const drawn = [...usual].flatMap(([el, parts]) => Object.entries(parts).filter(([, part]) => part.ground && !part.line).map(([pseudo]) => ({ el, pseudo })));
      const lost = drawn.filter(({ el, pseudo }) => { const part = now.get(el)?.[pseudo]; return part && !part.ground && !part.line; });
      return { drawn: drawn.length, lost: lost.map(({ el, pseudo }) => ({ name: window.looks.name(el, pseudo), may: gone.find((part) => part.endsWith(pseudo) && part.includes('::') === !!pseudo && el.matches(part.replace(/::.*/, ''))) })) };
    }, Object.keys(GONE));
    expect(drawn).toBeGreaterThan(50);
    expect([...new Set(lost.filter(({ may }) => !may).map(({ name }) => name))]).toEqual([]);
    // What nothing asks for any more goes out of its list.
    expect(Object.keys(GONE).filter((part) => !lost.some(({ may }) => may === part))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('what is on or chosen is filled, or has a bar, in the colour the system has for it, and the focus is still seen on it', async () => {
    const pressed = (kind: string, around = '') => `<div class="${around}"><button class="${kind}" aria-pressed="true" data-it>A</button><button class="${kind}">B</button></div>`;
    const FILLED = [
      ...['pm-be-tool', 'pm-button', 'pm-code-btn', 'pm-listbox-btn', 'pm-tag', 'pm-toggle'].map((kind) => pressed(kind)), pressed('', 'pm-editor-toolbar'), pressed('', 'pm-scheduler-views'),
      `<div class="pm-code"><div class="pm-code-switch"><button aria-pressed="true" data-it>A</button></div></div><button class="pm-page-btn" aria-current="page" data-it>1</button>`,
      `<div class="pm-segmented"><label class="pm-segment" data-checked data-it><input type="radio" checked>A</label></div>`,
      ...['aria-selected="true"', 'aria-selected="true" data-today', 'data-in-range', 'data-in-range data-today'].map((state) => `<span class="pm-day" role="gridcell" tabindex="0" ${state} data-it>1</span>`),
      `<span class="pm-calendar-cell" role="gridcell" aria-selected="true" data-today tabindex="0" data-it>May</span>`,
      `<div class="pm-time-col" role="listbox" aria-label="A"><div class="pm-option" role="option" tabindex="0" aria-selected="true" data-it>10</div></div>`,
      `<ol class="pm-steps"><li class="pm-step" data-status="current"><span class="pm-step-marker" data-it></span></li></ol>`,
    ].join('');
    // What the theme marks: also with a mark that is no bar.
    const MARKED = ['bar', 'pill'].map((mark) => `<div data-current-mark="${mark}"><a class="pm-list-item" data-selected data-it href="#a">A</a><a class="pm-nav-link" aria-current="page" data-it href="#a">A</a>
      <nav class="pm-site-nav"><a aria-current="page" data-it href="#a">A</a></nav><div class="pm-tree-row" data-selected tabindex="0" data-it>A</div>
      <a class="pm-nav-link" data-bar aria-current="page" href="#a"><span class="pm-nav-icon" data-it>A</span></a></div>`).join('');
    const SEGMENTED = '<pm-segmented label="A" value="a"><pm-segment value="a" data-it>A</pm-segment><pm-segment value="b">B</pm-segment></pm-segmented>'; // draws the ring itself
    const { page } = await openLooks(browser, repo.port, `<div id="filled">${FILLED}</div><div id="marked">${MARKED}</div>${SEGMENTED}`, { forcedColors: 'active' });
    await page.evaluate(() => document.documentElement.style.setProperty('--pm-motion-scale', '0'));
    const plain = await page.evaluate(() => {
      const { colours, rgba, name } = window.looks, [ground = '', text = ''] = colours(document.body, ['Highlight', 'HighlightText']);
      const filled = [...document.querySelectorAll('#filled [data-it]')].filter((el) => {
        const s = getComputedStyle(el), dot = getComputedStyle(el, '::after');
        return rgba(s.backgroundColor) !== ground || rgba(s.color) !== text || s.boxShadow !== 'none' || (el.matches('.pm-toggle, .pm-button') && rgba(s.borderTopColor) !== ground)
          || (el.matches('.pm-day[data-today]') && rgba(dot.backgroundColor) !== text);
      });
      const marked = [...document.querySelectorAll('#marked [data-it]')].filter((el) => !['::before', '::after'].some((part) => {
        const s = getComputedStyle(el, part);
        return rgba(s.backgroundColor) === ground && Math.min(parseFloat(s.inlineSize), parseFloat(s.blockSize)) >= 2;
      }));
      return [...filled, ...marked].map((el) => `${el.closest('[data-current-mark]')?.getAttribute('data-current-mark') ?? ''} ${name(el)}`.trim());
    });
    expect(plain).toEqual([]);
    // The focus: its picture is another one. It shows after a key.
    const unseen: string[] = [];
    let stops = 0;
    for (const part of await page.locator('[data-it]:is(a, button, [tabindex])').all()) {
      await part.scrollIntoViewIfNeeded();
      const { x, y, width, height } = (await part.boundingBox())!;
      const picture = () => page.screenshot({ clip: { x: x - 6, y: y - 6, width: width + 12, height: height + 12 }, animations: 'disabled' });
      const without = await picture();
      await page.keyboard.press('Shift');
      await part.focus();
      // A ring inside its part has another colour than the ground there. The picture does not tell: Chrome's highlight is not quite opaque.
      const sunk = await part.evaluate((el) => {
        const s = getComputedStyle(el.shadowRoot?.querySelector('[part="base"]') ?? el), { rgba } = window.looks;
        return s.outlineStyle === 'solid' && parseFloat(s.outlineOffset) < 0 && rgba(s.outlineColor) === rgba(s.backgroundColor);
      });
      if (sunk || without.equals(await picture())) unseen.push(await part.evaluate((el) => window.looks.name(el)));
      await part.evaluate((el: HTMLElement) => el.blur());
      stops++;
    }
    expect(unseen).toEqual([]);
    expect(stops).toBeGreaterThan(20);
  });

  test('a line that is moved, between two panes or two columns, is seen under the mouse and with the focus', async () => {
    const { page } = await openLooks(browser, repo.port, `<pm-splitter style="block-size: 6rem"><p>A</p><p>B</p></pm-splitter>
      <pm-data-table label="A" resizable columns='[{"key":"a","label":"A","width":160},{"key":"b","label":"B","width":160}]' rows='[{"id":1,"a":"x","b":"y"}]'></pm-data-table>`, { forcedColors: 'active' });
    await page.evaluate(() => document.documentElement.style.setProperty('--pm-motion-scale', '0'));
    const unseen: string[] = [];
    for (const [line, pseudo] of [['.pm-splitter-bar', '::before'], ['.pm-dt-resizer', '::after']] as const) {
      const at = page.locator(line).first();
      const seen = () => at.evaluate((el, pseudo) => { const { colours, rgba } = window.looks; const ground = rgba(getComputedStyle(el, pseudo).backgroundColor); return !ground.endsWith(' 0') && ground !== colours(document.body, ['Canvas'])[0]; }, pseudo);
      await at.hover();
      if (!await seen()) unseen.push(`${line} under the mouse`);
      await page.mouse.move(0, 0);
      // The focus shows after a key.
      await page.keyboard.press('Tab');
      await at.focus();
      if (!await seen()) unseen.push(`${line} with the focus`);
    }
    expect(unseen).toEqual([]);
  });

  test('a bar shows how long it is and how far it is filled', async () => {
    const BARS = ['pm-slider .pm-slider', 'pm-range-slider .pm-range-track', 'pm-progress .pm-progress', 'pm-meter .pm-meter-track', '.pm-file-progress'];
    const { page } = await openLooks(browser, repo.port, `<div style="display: grid; gap: 1rem; inline-size: 20rem"><pm-slider label="A" value="60"></pm-slider><pm-range-slider label="A" value="0,60"></pm-range-slider>
      <pm-progress label="A" value="60"></pm-progress><pm-meter label="A" value="60"></pm-meter><span class="pm-file-progress"><span style="inline-size: 60%"></span></span></div>`, { deviceScaleFactor: 2, forcedColors: 'active' });
    const unseen: string[] = [];
    for (const bar of BARS) {
      const at = await picture(page, (await page.locator(bar).boundingBox())!);
      const [full, empty, end] = [0.3, 0.85, 1].map((x) => at.at(Math.min(at.width - 1, Math.round(at.width * x)), Math.floor(at.height / 2)));
      if (distance(full!, empty!) < 100) unseen.push(`${bar}: ${full} where it is filled, ${empty} where it is not`);
      if (distance(end!, empty!) < 100) unseen.push(`${bar}: no line at its end`);
    }
    expect(unseen).toEqual([]);
  });
});

describe('"nothing here"', () => {
  const NAMES = JSON.stringify(['Ada', 'Bob', 'Cleo'].map((label) => ({ id: label, value: label, label })));
  const COLUMN = JSON.stringify([{ key: 'plan', label: 'Plan', sortable: true }]);
  /** What is empty as it stands, by its text. */
  const AT_REST: Record<string, string[]> = {
    'Nothing here': [
      `<pm-table label="Plans" columns='${COLUMN}' rows="[]"></pm-table>`, `<div style="inline-size: 20rem"><pm-table label="Plans in cards" columns='${COLUMN}' rows="[]"></pm-table></div>`,
      `<pm-data-table label="Invoices" columns='${COLUMN}' rows="[]"></pm-data-table>`, `<div style="inline-size: 20rem"><pm-data-table label="Invoices in cards" columns='${COLUMN}' rows="[]"></pm-data-table></div>`,
      '<pm-virtual-list label="Log" height="8rem"></pm-virtual-list>', `<pm-kanban label="Board" columns='[{"id":"todo","title":"To do"}]' items="[]"></pm-kanban>`,
      '<pm-scheduler label="Calendar" date="2026-12-14" height="10rem"></pm-scheduler>', '<pm-chart type="bar" label="Sales"></pm-chart>', `<pm-transfer label="Team" options='${NAMES}'></pm-transfer>`,
    ],
    'No results': [
      `<pm-data-table label="Found" searchable filter="zzz" columns='${COLUMN}' rows='[{"plan":"Team"}]'></pm-data-table>`, '<pm-tree label="Files" filter="zzz"><pm-tree-item label="src"></pm-tree-item></pm-tree>',
    ],
  };
  /** Where words are typed that nothing has: how the field is reached, and what is typed. */
  const SEARCHED: Record<string, [html: string, open: string, words: string]> = {
    'pm-combobox': [`<pm-combobox label="Person" options='${NAMES}'></pm-combobox>`, 'input', 'zzz'],
    'pm-tree-select': [`<pm-tree-select label="Person" searchable options='${NAMES}'></pm-tree-select>`, 'button', 'zzz'],
    'pm-phone-input': ['<pm-phone-input label="Phone"></pm-phone-input>', '.pm-phone-country', 'zzz'],
    'pm-transfer.searched': [`<pm-transfer class="searched" label="Team" searchable value='["Ada"]' options='${NAMES}'></pm-transfer>`, 'input', 'zzz'],
    'pm-composer': [`<pm-composer label="Message" mentions='${NAMES}'></pm-composer>`, 'textarea', '@zzz'],
    'pm-block-editor': ['<pm-block-editor label="Page"></pm-block-editor>', '[contenteditable="true"]', '/zzz'],
    'pm-command': ['<pm-command><pm-command-item value="a">Ada</pm-command-item></pm-command>', '', 'zzz'],
  };
  /** Every empty part that is seen: its words, its look, and how far its words are from its middle. */
  const empties = (page: Page) => page.evaluate(() => {
    const { all, colours, name } = window.looks;
    const muted = colours(document.body, ['var(--pm-color-fg-muted)'])[0];
    return all().filter((el) => /(^| )pm-[a-z]+-empty( |$)/.test(el.className?.toString() ?? '') && el.checkVisibility()).map((el) => {
      const text = document.createRange();
      const words = el.querySelector('slot') ?? el;
      text.selectNodeContents(words);
      const [box, line, style] = [el.getBoundingClientRect(), text.getBoundingClientRect(), getComputedStyle(el)];
      return {
        name: name(el), words: words.textContent!.trim(), size: style.fontSize, quiet: colours(el, ['currentColor'])[0] === muted,
        room: `${style.paddingBlockStart} ${style.paddingBlockEnd}`, aside: Math.round(Math.abs((line.left + line.right) / 2 - (box.left + box.right) / 2)),
      };
    });
  });

  test('it is one small, quiet line in the middle, in two texts: "No results" after a search and "Nothing here" otherwise', async () => {
    const { page, errors } = await openLooks(browser, repo.port, [...Object.values(AT_REST).flat(), ...Object.values(SEARCHED).map(([html]) => html)].join(''));
    await page.evaluate(() => document.documentElement.style.setProperty('--pm-motion-scale', '0'));
    await updated(page);
    const seen = await empties(page);
    for (const [words, html] of Object.entries(AT_REST)) expect(seen.filter((e) => e.words === words).length, words).toBeGreaterThanOrEqual(html.length);
    for (const [tag, [, field, words]] of Object.entries(SEARCHED)) {
      const at = page.locator(tag).first();
      if (field) await at.locator(field).first().click(); else await at.evaluate((el: HTMLElement & { show(): void }) => el.show());
      await updated(page);
      const found = async () => (await empties(page)).filter((e) => e.words === 'No results');
      const before = (await found()).length;
      await page.keyboard.type(words);
      await eventually(async () => {
        const now = await found();
        expect(now.length, `${tag}: ${JSON.stringify(now.map((e) => e.name))}`).toBe(before + 1);
        seen.push(...now);
      });
      await page.keyboard.press('Escape');
      await updated(page);
    }
    expect([...new Set(seen.map((e) => e.words))].sort()).toEqual(['No results', 'Nothing here']);
    expect([...new Set(seen.map(({ size, quiet, room, aside }) => `${parseFloat(size).toFixed(2)}px, ${quiet ? 'quiet' : 'loud'}, ${room} above and below, ${aside > 1 ? `${aside} px aside` : 'in the middle'}`))], JSON.stringify(seen)).toEqual(['13.33px, quiet, 24px 24px above and below, in the middle']);
    expect(errors).toEqual([]);
  });
});
