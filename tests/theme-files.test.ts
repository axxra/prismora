/**
 * `buildThemeFiles()` next to `buildThemeCss()`: the stylesheet for every page and the one of a named theme give each
 * element what the one stylesheet gives it. In both orders, with and without the default theme before them, and with every
 * attribute that sets something on the element of the theme or around it.
 */
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { CURRENT_MARK_NAMES, DEFAULT_THEME, MOTION_LEVELS, SURFACES, type ThemeConfig, buildThemeCss, buildThemeFiles } from '../packages/elements/src/theme/index';
import { DENSITY_PRESETS, FONT_PAIRINGS, RADIUS_ALIASES } from '../packages/elements/src/tokens/index';
import { launch } from '../tools/browser';

const THEMES = {
  plain: { seed: '#0277bd' },
  // With an own surface and something of every attribute.
  full: {
    seed: '#2e7d32', surface: 'glass', radius: { base: 2, control: 3 }, density: 'compact', motion: { speed: 1.4 }, currentMark: 'pill',
    typography: { font: 'figtree', growth: 0.5 }, shadow: { color: '#102040' },
  },
  night: { seed: '#7c4dff', scheme: 'dark', radius: { base: 20 } },
} as const satisfies ThemeConfig['themes'];
const CONFIG: ThemeConfig = { ...DEFAULT_THEME, themes: THEMES, shadow: { color: '#203040' } };
/** The whole stylesheet of Prismora, which has a theme already. */
const WHOLE = readFileSync(join(import.meta.dir, '../packages/elements/css/dist/prismora.css'), 'utf8');

const ATTRIBUTES = [
  '', ...SURFACES.map((s) => `data-surface="${s}"`), ...Object.keys(RADIUS_ALIASES).map((r) => `data-radius="${r}"`), ...Object.keys(DENSITY_PRESETS).map((d) => `data-density="${d}"`),
  ...MOTION_LEVELS.map((m) => `data-motion="${m}"`), ...Object.keys(FONT_PAIRINGS).map((f) => `data-font="${f}"`), ...CURRENT_MARK_NAMES.map((m) => `data-current-mark="${m}"`),
  'data-mode="light"', 'data-mode="dark"', 'data-tune',
];

let browser: Browser;
beforeAll(async () => { browser = await launch(); }, 60_000);
afterAll(() => browser?.close());

/** What every element with a mark has: all properties that the stylesheets name, on the page and on parts of it. */
async function read(page: Page, sheets: readonly string[], theme: string, names: readonly string[]): Promise<string[]> {
  const styles = sheets.map((css) => `<style>${css}</style>`).join('');
  const themed = (attributes: string) => `<i data-theme="${theme}" ${attributes} data-read></i>`;
  const parts = [
    ...ATTRIBUTES.map(themed),
    ...SURFACES.map((s) => `<div data-surface="${s}">${themed('')}<div data-theme="full">${themed('')}</div><div data-theme="plain">${themed('data-radius="soft"')}</div></div>`),
    `<div data-mode="dark">${themed('')}</div>`,
  ].join('');
  await page.setContent(`<!doctype html><html><head>${styles}</head><body>${parts}</body></html>`);
  return page.evaluate(({ names, attributes, theme }) => {
    const all = [...names, 'color-scheme', 'font-family'];
    const of = (el: Element) => { const s = getComputedStyle(el); return all.map((name) => `${name}: ${s.getPropertyValue(name)}`); };
    const out = [...document.querySelectorAll('[data-read]')].flatMap((el, i) => of(el).map((line) => `part ${i} ${el.outerHTML}: ${line}`));
    // The same on the page itself.
    const root = document.documentElement;
    for (const attribute of attributes) {
      root.setAttribute('data-theme', theme);
      const [name = '', value = ''] = attribute.replaceAll('"', '').split('=');
      if (name) root.setAttribute(name, value);
      out.push(...of(root).map((line) => `page ${attribute}: ${line}`));
      if (name) root.removeAttribute(name);
    }
    root.removeAttribute('data-theme');
    out.push(...of(root).map((line) => `page: ${line}`));
    return out;
  }, { names, attributes: ATTRIBUTES, theme });
}

for (const theme of Object.keys(THEMES))
  for (const reducedMotion of ['no-preference', 'reduce'] as const)
    test(`${theme}: two stylesheets are as good as one (motion: ${reducedMotion})`, async () => {
      const one = buildThemeCss(CONFIG);
      const files = buildThemeFiles(CONFIG);
      // The page has parts in other themes too.
      const own = files.themes.map((t) => t.css);
      const names = [...new Set((WHOLE + one).match(/--pm-[\w-]+(?=:)/g))];
      expect(names.length).toBeGreaterThan(300);
      const page = await browser.newPage({ reducedMotion });
      try {
        for (const before of [[], [WHOLE]]) {
          const wanted = await read(page, [...before, one], theme, names);
          for (const sheets of [[files.css, ...own], [...own, files.css]]) {
            const got = await read(page, [...before, ...sheets], theme, names);
            expect(got.filter((line, i) => line !== wanted[i]).slice(0, 12)).toEqual([]);
            expect(got.length).toBe(wanted.length);
          }
        }
      } finally {
        await page.close();
      }
    }, 60_000);
