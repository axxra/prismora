/**
 * Screenshots of the built site for a visual review, and what changed between two sets of them.
 *
 *   bun tools/screenshots.ts <out-dir> [--pages /,/docs,…] [--all] [--widths 390,1280] [--modes light,dark]
 *                            [--surfaces flat,neumorphic] [--compare <earlier-out-dir>]
 *
 * By default it takes the site's own pages (home, docs, galleries, generator) and one component and template page,
 * at a phone and a desktop width, light and dark, flat and neumorphic; `--all` takes every prerendered page.
 * `--compare` writes nothing new over the earlier set: it lists every shot that differs from it (share of pixels
 * changed) and writes the differences as `<name>.diff.png` next to the new shot, so a refactor that should change
 * nothing can be checked page by page. Needs `bun run build:apps` (or the site's own build) first.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { THEME_STORAGE_KEY } from '../packages/elements/src/theme-options';
import { collectGarbage, hydrated, launch, serve, sitePages } from './browser';

const args = process.argv.slice(2);
const out = args[0];
if (!out || out.startsWith('--')) throw new Error('usage: bun tools/screenshots.ts <out-dir> [options] (see the top of this file)');
const option = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const list = (name: string, fallback: string[]): string[] => option(name)?.split(',').filter(Boolean) ?? fallback;

const DEFAULT_PAGES = ['/', '/docs', '/docs/tokens', '/docs/surfaces', '/components', '/components/button', '/examples', '/examples/dashboard', '/generator', '/docs/icons'];
const pages = args.includes('--all') ? sitePages() : list('pages', DEFAULT_PAGES);
const built = new Set(sitePages());
const missing = pages.filter((p) => !built.has(p));
if (missing.length) throw new Error(`Not pages of the build: ${missing.join(', ')} (see apps/site/build)`);
const widths = list('widths', ['390', '1280']).map(Number);
const modes = list('modes', ['light', 'dark']);
const surfaces = list('surfaces', ['flat', 'neumorphic']);
const earlier = option('compare');

/** Share of pixels that differ (a channel off by more than a rounding step), and an image of where. */
function difference(a: PNG, b: PNG): { share: number; image: PNG } {
  const width = Math.max(a.width, b.width);
  const height = Math.max(a.height, b.height);
  const image = new PNG({ width, height });
  let changed = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const inA = x < a.width && y < a.height;
      const inB = x < b.width && y < b.height;
      const ia = (y * a.width + x) * 4;
      const ib = (y * b.width + x) * 4;
      const off = !inA || !inB || [0, 1, 2].some((c) => Math.abs((a.data[ia + c] ?? 0) - (b.data[ib + c] ?? 0)) > 8);
      if (off) changed++;
      image.data[i] = off ? 255 : (inB ? b.data[ib] ?? 0 : 0) / 4;
      image.data[i + 1] = off ? 0 : (inB ? b.data[ib + 1] ?? 0 : 0) / 4;
      image.data[i + 2] = off ? 0 : (inB ? b.data[ib + 2] ?? 0 : 0) / 4;
      image.data[i + 3] = 255;
    }
  }
  return { share: changed / (width * height), image };
}

mkdirSync(out, { recursive: true });
const server = serve(join(import.meta.dir, '../apps/site/build'));
const base = `http://localhost:${server.port}`;
const browser = await launch();
const changed: string[] = [];
const slow: string[] = [];
let shots = 0;
try {
  for (const width of widths) {
    for (const mode of modes) {
      for (const surface of surfaces) {
        const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: mode === 'dark' ? 'dark' : 'light', reducedMotion: 'reduce', serviceWorkers: 'block', ...(width < 640 ? { isMobile: true, hasTouch: true } : {}) });
        await ctx.addInitScript(({ key, m, s }) => localStorage.setItem(key, JSON.stringify({ mode: m, surface: s })), { key: THEME_STORAGE_KEY, m: mode, s: surface });
        const page = await ctx.newPage();
        for (const [n, path] of pages.entries()) {
          await page.goto(base + path, { waitUntil: 'load' });
          // A page that has not started up in time is still shot (as it shows then) and named in the report.
          const started = await hydrated(page).then(() => true, () => false);
          if (!started) slow.push(`${path} (${width}px)`);
          // Fonts and the first drawing of live previews.
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(600);
          const name = `${(path === '/' ? 'home' : path.slice(1).replaceAll('/', '_'))}.${width}.${mode}.${surface}.png`;
          const shot = await page.screenshot({ fullPage: true });
          writeFileSync(join(out, name), shot);
          shots++;
          if (earlier && existsSync(join(earlier, name))) {
            const { share, image } = difference(PNG.sync.read(readFileSync(join(earlier, name))), PNG.sync.read(shot));
            if (share > 0.001) {
              changed.push(`${(share * 100).toFixed(2).padStart(6)}%  ${name}`);
              writeFileSync(join(out, name.replace(/\.png$/, '.diff.png')), PNG.sync.write(image));
            }
          }
          if (n % 8 === 7) await collectGarbage(page);
        }
        await ctx.close();
      }
    }
  }
} finally {
  await browser.close();
  server.stop(true);
}
console.log(`${shots} screenshots in ${out}`);
if (slow.length) console.log(`Not started up within 30 s: ${[...new Set(slow)].join(', ')}`);
if (earlier) console.log(changed.length ? `Different from ${earlier}:\n${changed.join('\n')}` : `Same as ${earlier}.`);
