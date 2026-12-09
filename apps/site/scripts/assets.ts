/**
 * Files the site serves that are made at build time rather than written by hand, into static/ (git-ignored paths)
 * and their hashed names into src/lib/generated/:
 * - Prismora's stylesheet, linked as it ships (it is built already, and uses CSS that Bun's CSS bundler cannot read
 *   yet, such as `scroll-state()` container queries);
 * - the fonts of the other pairings, bundled with their files (Display settings loads them when asked);
 * - the showcase themes, one stylesheet named by its content;
 * - the app icons and a 1200 × 630 preview image for every indexable page;
 * - the brand marks for the icons page: a name index and one SVG per mark;
 * - for each Prismora tag, the import that registers it (from the elements manifest).
 *
 *   bun scripts/assets.ts         (run by `bun run dev` and `bun run build`)
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { IconData } from '@prismora/icons';
import * as BRANDS from '@prismora/icons/brands';
import { BRAND_ICONS } from '@prismora/icons/meta';
import { indexablePages, ogSlug } from '../src/lib/seo.ts';
import { renderIcon, renderOg } from '../src/lib/server/og.ts';
import { SITE_THEMES_CSS, SITE_THEMES_FILE, SITE_THEMES_PATH } from '../src/lib/server/site-themes.ts';

const SITE = join(import.meta.dir, '..');
const STATIC = join(SITE, 'static');
const GENERATED = join(SITE, 'src/lib/generated');
const require = createRequire(join(SITE, 'package.json'));
const hash = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex').slice(0, 12);
const write = (file: string, data: string | Uint8Array) => {
  mkdirSync(dirname(file), { recursive: true });
  // Unchanged files keep their time, so a dev server watching static/ does not reload for nothing.
  if (existsSync(file) && Buffer.from(readFileSync(file)).equals(Buffer.from(data))) return;
  writeFileSync(file, data);
};
const started = performance.now();
/** `--modules`: only what the code imports (src/lib/generated), for type checks; no images. */
const modulesOnly = process.argv.includes('--modules');

// Prismora's stylesheet, as it ships.
rmSync(join(STATIC, '_pm'), { recursive: true, force: true });
const css = readFileSync(require.resolve('@prismora/css'));
const cssHref = `/_pm/prismora.${hash(css)}.css`;
write(join(STATIC, cssHref), css);

// The other pairings' fonts: Bun bundles the stylesheet and copies the font files it names.
const fonts = await Bun.build({
  entrypoints: [require.resolve('@prismora/fonts/all.css')],
  outdir: join(STATIC, '_pm/fonts'),
  naming: { entry: '[name].[hash].[ext]', asset: '[name].[hash].[ext]' },
  minify: true,
});
if (!fonts.success) throw new AggregateError(fonts.logs, 'Could not bundle @prismora/fonts/all.css');
const fontsCss = fonts.outputs.find((o) => o.path.endsWith('.css'));
if (!fontsCss) throw new Error('No stylesheet came out of @prismora/fonts/all.css');
const fontsHref = `/_pm/fonts/${fontsCss.path.split('/').pop()}`;

// The showcase themes.
rmSync(join(STATIC, 'site-themes'), { recursive: true, force: true });
write(join(STATIC, 'site-themes', SITE_THEMES_FILE), SITE_THEMES_CSS);

if (!modulesOnly) {
  // App icons (some platforms ignore SVG icons; Safari's home screen does).
  for (const size of [192, 512]) write(join(STATIC, `app-icon-${size}.png`), renderIcon('@prismora/brand/app-icon.svg', size));
  write(join(STATIC, 'apple-touch-icon.png'), renderIcon('@prismora/brand/app-icon.svg', 180));

  // Preview images: one per indexable page, rendered again only when its card changes.
  const ogDir = join(STATIC, 'og');
  mkdirSync(ogDir, { recursive: true });
  const cacheFile = join(SITE, '.fyrqo/og-cache.json');
  const cache: Record<string, string> = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, 'utf8')) : {};
  for (const m of indexablePages()) {
    const card = { section: m.section, heading: m.heading ?? m.title, description: m.cardText ?? m.description, code: m.code, path: m.path };
    const file = join(ogDir, `${ogSlug(m.path)}.png`);
    const key = hash(JSON.stringify(card));
    if (cache[file] === key && existsSync(file)) continue;
    write(file, await renderOg(card));
    cache[file] = key;
  }
  mkdirSync(dirname(cacheFile), { recursive: true });
  writeFileSync(cacheFile, JSON.stringify(cache));

  // Brand marks: the index the icons page fetches, and each mark as its own file (drawn as a CSS mask).
  const brandDir = join(STATIC, 'docs/icons/brand');
  rmSync(brandDir, { recursive: true, force: true });
  const byName = new Map(Object.values(BRANDS as unknown as Record<string, IconData>).map((d) => [d.name, d]));
  for (const b of BRAND_ICONS) {
    const d = byName.get(b.name);
    if (d) write(join(brandDir, `${b.name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${d.body}</svg>`);
  }
  write(
    join(STATIC, 'docs/icons/brands.json'),
    JSON.stringify([...BRAND_ICONS].sort((a, b) => a.title.localeCompare(b.title, 'en')).map((b) => [b.name, b.title])),
  );
}

// Generated modules.
const manifest = JSON.parse(readFileSync(require.resolve('@prismora/elements/components.json'), 'utf8')) as { components: { tag: string; module: string }[] };
write(
  join(GENERATED, 'element-loaders.ts'),
  `// Written by scripts/assets.ts from @prismora/elements/components.json. Do not edit.\nconst LOADERS: Record<string, () => Promise<unknown>> = {\n${manifest.components.map((c) => `  ${JSON.stringify(c.tag)}: () => import(${JSON.stringify(c.module)}),`).join('\n')}\n};\nexport default LOADERS;\n`,
);
write(
  join(GENERATED, 'assets.ts'),
  `// Written by scripts/assets.ts. Do not edit.\nexport const PRISMORA_CSS_HREF = ${JSON.stringify(cssHref)};\nexport const OTHER_FONTS_HREF = ${JSON.stringify(fontsHref)};\nexport const SITE_THEMES_PATH = ${JSON.stringify(SITE_THEMES_PATH)};\n`,
);
console.log(modulesOnly ? `assets: modules, in ${Math.round(performance.now() - started)} ms` : `assets: ${BRAND_ICONS.length} brand marks, ${indexablePages().length} preview images, in ${Math.round(performance.now() - started)} ms`);
