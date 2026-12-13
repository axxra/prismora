/**
 * Theme matrix in a real browser: compiled themes (different seeds, harmonies, contrast level, every surface, a
 * fixed-scheme named theme) are applied to page templates (an app screen, a form page and a marketing page), then axe checks the colour contrast actually
 * rendered, in light and dark. The token-level audit lives in packages/elements/test/theme/matrix.test.ts; this catches what
 * only shows up once components combine tokens (soft backgrounds, glass, gradients, disabled and status tones).
 */
import { afterAll, beforeAll, describe, expect, test, setDefaultTimeout } from 'bun:test';
import { join } from 'node:path';
import { type Browser } from 'playwright-core';
import { type ThemeConfig, buildThemeCss } from '../packages/elements/src/theme';
import { collectGarbage, serve, launch } from './serve';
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
beforeAll(async () => {
  repo = serve(SITE_BUILD);
  browser = await launch();
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); repo?.stop(true); });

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
          const v = await page.evaluate(async () => {
            // @ts-expect-error injected
            const r = await axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast'] } });
            return {
              checked: (r.passes[0]?.nodes.length ?? 0) as number,
              bad: r.violations.flatMap((x: { nodes: { target: string[]; failureSummary: string }[] }) =>
                x.nodes.slice(0, 6).map((n) => `${n.target.join(' ')} — ${n.failureSummary.split('\n').slice(1, 2).join(' ').trim()}`)) as string[],
            };
          });
          checked += v.checked;
          for (const f of v.bad) failures.push(`${c.name}, ${id}: ${f}`);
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
