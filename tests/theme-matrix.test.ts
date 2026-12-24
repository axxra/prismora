/**
 * Theme matrix in a real browser: compiled themes (different seeds, harmonies, contrast level, every surface, a
 * fixed-scheme named theme) are applied to page templates (an app screen, a form page and a marketing page), then axe checks the colour contrast actually
 * rendered, in light and dark. The token-level audit lives in packages/elements/test/theme/matrix.test.ts; this catches what
 * only shows up once components combine tokens (soft backgrounds, glass, gradients, disabled and status tones).
 *
 * And sections: one with a mode or a theme of its own (`data-mode`, `data-theme`) is drawn as a page with that mode or
 * theme, whatever the page around it shows. `<html>` sets text, accent and scroll bar colours as finished values, and
 * those inherit: a section that only changed the tokens would keep the page's text on its own ground. Every demo of the
 * catalogue is drawn on a page in the mode and in a section in that mode on a page in the other one: every colour of
 * every element is the same, selected text too, and axe finds the text at 4.5:1 or more.
 */
import { afterAll, beforeAll, describe, expect, test, setDefaultTimeout } from 'bun:test';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { CATALOG } from '../packages/elements/src/catalog';
import { type ThemeConfig, buildThemeCss } from '../packages/elements/src/theme';
import { collectGarbage, elementsDefined, launch, serve, settle, updated } from './serve';
import { SITE_BUILD } from '../tools/browser';

// Starting a browser and the server can take more than the default 5 s on a busy CI machine.
setDefaultTimeout(30_000);

const AXE = await Bun.file(join(import.meta.dir, '../node_modules/axe-core/axe.min.js')).text();

const CASES: { name: string; config: ThemeConfig; attrs?: Record<string, string> }[] = [
  { name: 'rose, complementary', config: { seed: '#e11d48', harmony: 'complementary' } },
  { name: 'yellow (light seed), triadic', config: { seed: '#facc15', harmony: 'triadic' } },
  { name: 'near-black seed, mono', config: { seed: '#111827', harmony: 'mono' } },
  { name: 'cyan, more contrast', config: { seed: '#06b6d4', contrast: 'more' } },
  { name: 'green, tinted neutrals, split', config: { seed: '#16a34a', harmony: 'split', neutralChroma: 0.03 } },
  { name: 'surface outline', config: { seed: '#2563eb', surface: 'outline', radius: 'sharp', density: 'compact' } },
  { name: 'surface gradient', config: { seed: '#f59e0b', surface: 'gradient', radius: 'soft' } },
  { name: 'surface glass', config: { seed: '#7c5cff', surface: 'glass', radius: 'pill', density: 'spacious' } },
  { name: 'surface neumorphic', config: { seed: '#06b6d4', surface: 'neumorphic' } },
  { name: 'named theme with a fixed dark scheme', config: { seed: '#7c5cff', themes: { midnight: { seed: '#f59e0b', scheme: 'dark', surface: 'glass' } } }, attrs: { 'data-theme': 'midnight' } },
];

/** Templates that between them use most tones, soft and solid fills, cards, forms, tables, charts and badges. */
const PAGES = ['dashboard', 'contact', 'pricing', 'billing'];

let browser: Browser;
let repo: ReturnType<typeof serve>;
/** The repository, for the fixtures and the standalone build. */
let sources: ReturnType<typeof serve>;
beforeAll(async () => {
  repo = serve(SITE_BUILD);
  sources = serve(join(import.meta.dir, '..'));
  browser = await launch();
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); repo?.stop(true); sources?.stop(true); });

/** Runs in the page, with axe in it: how many texts below `root` were measured, and those with too little contrast. */
async function contrast(root: string): Promise<{ checked: number; low: string[] }> {
  // @ts-expect-error injected
  const r = await axe.run(root, { runOnly: { type: 'rule', values: ['color-contrast'] } });
  return {
    checked: r.passes[0]?.nodes.length ?? 0,
    low: r.violations.flatMap((x: { nodes: { target: string[]; failureSummary: string }[] }) => x.nodes.map((n) => `${n.target.join(' ')}: ${n.failureSummary.split('\n')[1]?.trim()}`)),
  };
}

describe('theme matrix: rendered contrast on page templates', () => {
  for (const mode of ['light', 'dark'] as const) {
    test(`every case (${mode})`, async () => {
      const ctx = await browser.newContext({ colorScheme: mode, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      const failures: string[] = [];
      let checked = 0;
      try {
        for (const c of CASES) for (const id of PAGES) {
          await page.goto(`http://localhost:${repo.port}/examples/${id}/preview?mode=${mode}`);
          // Unlayered, so it replaces the page's own theme exactly as a user's generated theme file would.
          await page.addStyleTag({ content: buildThemeCss(c.config, { layer: false }) });
          await page.evaluate((attrs) => { for (const [k, v] of Object.entries(attrs)) document.documentElement.setAttribute(k, v); }, c.attrs ?? {});
          await page.waitForTimeout(500);
          await page.addScriptTag({ content: AXE });
          const text = await page.evaluate(contrast, 'html');
          checked += text.checked;
          for (const f of text.low.slice(0, 6)) failures.push(`${c.name}, ${id}: ${f}`);
          await collectGarbage(page as never);
        }
      } finally {
        await ctx.close();
      }
      expect(failures).toEqual([]);
      // Guards against the check silently measuring nothing.
      expect(checked).toBeGreaterThan(CASES.length * PAGES.length * 20);
    }, 240000);
  }
});

const DEMOS = CATALOG.filter((entry) => !entry.childOf);
/** A named theme for each fixed scheme: its colours do not follow a mode. */
const FIXED = buildThemeCss({ seed: '#7c5cff', themes: { midnight: { seed: '#8b5cf6', scheme: 'dark' }, paper: { seed: '#b45309', scheme: 'light' } } });

/**
 * A page with `root` on `<html>` and every demo in sections of its own, one inside the other in the order given. Each
 * section paints only a ground: its text is what it inherits.
 */
async function open(root: Record<string, string>, scopes: string[]): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 }, reducedMotion: 'reduce' });
  await page.goto(`http://localhost:${sources.port}/tests/fixtures/theme-follow.html`);
  await page.addStyleTag({ content: FIXED });
  const sections = DEMOS.map(({ tag, demo }) => scopes.reduceRight(
    (inner, scope) => `<section ${scope} style="background: var(--pm-color-bg-canvas)">${inner}</section>`, `<div data-demo="${tag}">${demo}</div>`)).join('');
  await page.evaluate(([root, html]) => {
    for (const [name, value] of Object.entries(root)) document.documentElement.setAttribute(name, value);
    const stage = document.getElementById('stage');
    if (!stage) throw new Error('the page has no #stage');
    stage.innerHTML = html;
  }, [root, sections] as const);
  await elementsDefined(page);
  await updated(page);
  await settle(page);
  return page;
}

/** Runs in the page: the colours of every element of every demo, shadow trees and drawn pseudo-elements too. */
function colours(): Record<string, string[]> {
  const PROPS = ['color', 'background-color', 'background-image', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'outline-color',
    'box-shadow', 'caret-color', 'accent-color', 'scrollbar-color', 'text-decoration-color', 'fill', 'stroke'];
  const all = (root: ParentNode): Element[] => [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.shadowRoot ? all(el.shadowRoot) : [])]);
  const look = (el: Element, pseudo: string, props: string[]) => { const s = getComputedStyle(el, pseudo || undefined); return `${el.localName}${pseudo} { ${props.map((p) => `${p}: ${s.getPropertyValue(p)}`).join('; ')} }`; };
  return Object.fromEntries([...document.querySelectorAll<HTMLElement>('[data-demo]')].map((demo) => [demo.dataset.demo ?? '', [demo, ...all(demo)].flatMap((el) => [
    ...['', '::before', '::after', '::placeholder', '::marker'].map((pseudo) => look(el, pseudo, PROPS)),
    // Only the ground: the text of a selection keeps its own colour, and Chrome reports another element's for it.
    look(el, '::selection', ['background-color']),
  ])]));
}

/** These show the page's own mode and theme, wherever they stand: another option is chosen, with that option's colours. */
const SHOWS_THE_PAGE = ['pm-theme-switch', 'pm-theme-settings'];

describe('a section draws as a page with the same mode or theme', () => {
  for (const [name, root, scopes, alone] of [
    ['a dark section of a light page', { 'data-mode': 'light' }, ['data-mode="dark"'], { 'data-mode': 'dark' }],
    ['a light section of a dark page', { 'data-mode': 'dark' }, ['data-mode="light"'], { 'data-mode': 'light' }],
    ['dark in light in dark, on a light page', { 'data-mode': 'light' }, ['data-mode="dark"', 'data-mode="light"', 'data-mode="dark"'], { 'data-mode': 'dark' }],
    ['a section with a theme that is always dark', { 'data-mode': 'light' }, ['data-theme="midnight"'], { 'data-mode': 'light', 'data-theme': 'midnight' }],
    ['a section with a theme that is always light', { 'data-mode': 'dark' }, ['data-theme="paper"'], { 'data-mode': 'dark', 'data-theme': 'paper' }],
  ] as const) {
    test(name, async () => {
      const page = await open(alone, ['']);
      const want = await page.evaluate(colours);
      await page.close();
      const nested = await open(root, [...scopes]);
      const got = await nested.evaluate(colours);
      await nested.addScriptTag({ content: AXE });
      const text = await nested.evaluate(contrast, '#stage');
      await nested.close();
      // The first element of each demo that differs, as the page draws it and as the section does.
      const differ = Object.entries(want).filter(([tag]) => !SHOWS_THE_PAGE.includes(tag)).flatMap(([tag, lines]) => {
        const at = lines.findIndex((line, i) => line !== got[tag]?.[i]);
        return at < 0 ? [] : [`${tag}\n  page    ${lines[at]}\n  section ${got[tag]?.[at] ?? '(nothing)'}`];
      });
      expect(differ).toEqual([]);
      expect(text.low).toEqual([]);
      // Guards against a check that measures nothing.
      expect(Object.keys(want)).toHaveLength(DEMOS.length);
      expect(text.checked).toBeGreaterThan(DEMOS.length * 3);
    }, 120_000);
  }
});
