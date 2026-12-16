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
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { STYLE_CONTROLS } from '../packages/elements/src/theme';
import { type Part, ROLES, collect } from './consistency';
import { launch, serve } from './serve';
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
afterAll(async () => { await browser?.close(); site?.stop(true); repo?.stop(true); });

/** Measure a page with a set of parameters on its root. */
async function measure(server: 'site' | 'repo', path: string, style: Record<string, string>) {
  const port = (server === 'site' ? site : repo).port;
  await page.goto(`http://localhost:${port}${path}`, { waitUntil: 'load' });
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
