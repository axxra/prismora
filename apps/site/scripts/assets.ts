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
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import { generatedFiles } from './generated-files.ts';
import { PATTERNS } from '@prismora/elements/patterns';
import { FONT_PAIRINGS, type FontPairingId, pairingFonts } from '@prismora/fonts';
import type { IconData } from '@prismora/icons';
import * as BRANDS from '@prismora/icons/brands';
import { BRAND_ICONS, ICON_WORDS } from '@prismora/icons/meta';
import { CATEGORIES, TOP_LEVEL } from '../src/lib/api.ts';
import { indexablePages, ogSlug } from '../src/lib/seo.ts';
import { renderIcon, renderOg } from '../src/lib/server/og.ts';
import { SITE_THEMES_CSS, SITE_THEMES_FILE, SITE_THEMES_PATH } from '../src/lib/server/site-themes.ts';
import { DEFAULT_CONFIG, clean, previewCss } from '../src/lib/generator/model.ts';
import { minifyCss, stripComments } from '../../../tools/css-minify.ts';
import { withoutComments } from '../../../tools/css-rules.ts';

const SITE = join(import.meta.dir, '..');
const STATIC = join(SITE, 'static');
const GENERATED = join(SITE, 'src/lib/generated');
const require = createRequire(join(SITE, 'package.json'));
const hash = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex').slice(0, 12);
const started = performance.now();
/** --modules emits just the imports needed for type checking. */
const modulesOnly = process.argv.includes('--modules');
const { write, prune } = generatedFiles();
const asset = (file: string, data: string | Uint8Array) => { if (!modulesOnly) write(file, data); };

// The catalog and full examples demonstrate every class. Elements ship their shadow CSS separately.
const css = readFileSync(require.resolve('@prismora/elements/css/core.css'));
const cssHref = `/_pm/prismora.${hash(css)}.css`;
asset(join(STATIC, cssHref), css);

const fontFiles = new Map<string, string>();
// The front pages load the shell, which is what they all show, and each what it shows besides: a first visit draws
// sooner, and the next of these pages has little left to load. tests/site.test.ts names a rule that is missing.
const SHELL = [
  'transition', 'button', 'card', 'skeleton', 'table', 'field', 'input', 'select', 'checkbox', 'switch', 'slider',
  'overlay', 'popover', 'icon', 'kbd', 'segmented', 'nav', 'indicator', 'code', 'helpers', 'app-bar', 'site',
];
const FRONT_PAGES = {
  '/': ['badge', 'progress', 'tag', 'color-picker'],
  '/docs': [],
  '/generator': ['badge', 'avatar', 'progress', 'spinner', 'tabs', 'accordion', 'tag', 'color-picker', 'toolbar', 'list', 'tooltip'],
};
/** Component sheets as one file. The package's relative @imports are put in place before it is hashed and moved. */
function sheetOf(name: string, files: readonly string[]): string {
  const css = files.map((file) => linkedCss(join(dirname(require.resolve('@prismora/elements/css/core.css')), file + '.css'))).join('\n');
  const href = `/_pm/prismora-${name}.${hash(css)}.css`;
  asset(join(STATIC, href), css);
  return href;
}
const components = (names: readonly string[]) => names.map((name) => `components/${name}`);
const shellHref = sheetOf('shell', ['foundation-core', ...components(SHELL)]);
const frontHrefs = Object.fromEntries(Object.entries(FRONT_PAGES).map(([path, own]) =>
  [path, own.length ? [shellHref, sheetOf(path.slice(1) || 'home', components(own))] : [shellHref]]));

// The pairings' fonts: @font-face rules, with the font files beside them. Not Bun.build: its CSS bundler inlines the
// fonts as data URLs (a 3 MB stylesheet every visit downloaded), where a rule's font file is fetched only when a page
// draws that face.
const fontsDir = join(STATIC, '_pm/fonts');

/** A stylesheet with its @imports in place and every url() pointing at a copy under /_pm/fonts/. */
function linkedCss(file: string): string {
  const dir = dirname(file);
  return readFileSync(file, 'utf8')
    .replace(/@import\s+(?:url\()?['"]([^'"]+)['"]\)?\s*;/g, (_, spec: string) =>
      linkedCss(spec.startsWith('.') ? join(dir, spec) : Bun.resolveSync(spec, dir)),
    )
    .replace(/url\((['"]?)([^'")]+)\1\)/g, (whole, _q: string, ref: string) => {
      if (/^(data:|https?:|\/)/.test(ref)) return whole;
      const source = join(dir, ref);
      let href = fontFiles.get(source);
      if (!href) {
        const bytes = readFileSync(source);
        const name = basename(source).replace(/(\.[a-z0-9]+)$/i, `.${hash(bytes)}$1`);
        asset(join(fontsDir, name), bytes);
        href = `/_pm/fonts/${name}`;
        fontFiles.set(source, href);
      }
      return `url(${href})`;
    });
}
// One stylesheet per pairing, loaded only where that pairing is shown (#lib/other-fonts.ts). The default pairing's
// fonts come with the page's own stylesheet; a pairing with no font files (system) has no stylesheet.
const pairingFontsHref: Record<string, string> = {};
// The pairing the layout imports is in every page's stylesheet: a second copy of its rules would fetch its fonts twice.
const layout = readFileSync(join(SITE, 'src/routes/+layout.tsx'), 'utf8');
const inPage = [...layout.matchAll(/import '@prismora\/fonts\/pairing-([a-z0-9-]+)\.css'/g)].flatMap((m) => pairingFonts(m[1] as FontPairingId));
if (!inPage.length) throw new Error('src/routes/+layout.tsx imports no @prismora/fonts pairing: say which fonts every page has');
for (const id of Object.keys(FONT_PAIRINGS) as FontPairingId[]) {
  if (pairingFonts(id).every((font) => inPage.includes(font))) continue;
  const text = withoutComments(linkedCss(require.resolve(`@prismora/fonts/pairing-${id}.css`)))
    .replace(/\n\s*\n/g, '\n')
    .trim();
  if (!text.includes('@font-face')) continue;
  // The guard: a data URL here is a whole font every visit downloads.
  if (text.includes('data:font') || text.length > 32 * 1024) throw new Error(`The fonts of pairing "${id}" hold font data: the stylesheet must only point at files`);
  const href = `/_pm/fonts/pairing-${id}.${hash(text)}.css`;
  asset(join(STATIC, href), text);
  pairingFontsHref[id] = href;
}

// Draw the unedited preview from the build. A first visit needs no palette compilation.
const base = minifyCss(stripComments(previewCss(clean(DEFAULT_CONFIG), '.gen-default')), 'generator.css');
const previewHref = `/site-themes/${hash(base)}.css`;
asset(join(STATIC, previewHref), base);

// The showcase themes.
asset(join(STATIC, 'site-themes', SITE_THEMES_FILE), SITE_THEMES_CSS);

if (!modulesOnly) {
  // App icons (some platforms ignore SVG icons; Safari's home screen does).
  for (const size of [192, 512]) write(join(STATIC, `app-icon-${size}.png`), renderIcon('@prismora/brand/app-icon.svg', size));
  write(join(STATIC, 'apple-touch-icon.png'), renderIcon('@prismora/brand/app-icon.svg', 180));

  // Preview images: one per indexable page, rendered again only when its card changes.
  const ogDir = join(STATIC, 'og');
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
  write(cacheFile, JSON.stringify(cache));

  // Brand marks: the index the icons page fetches, and each mark as its own file (drawn as a CSS mask).
  const brandDir = join(STATIC, 'docs/icons/brand');
  const byName = new Map(Object.values(BRANDS as unknown as Record<string, IconData>).map((d) => [d.name, d]));
  for (const b of BRAND_ICONS) {
    const d = byName.get(b.name);
    if (d) write(join(brandDir, `${b.name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${d.body}</svg>`);
  }
  write(
    join(STATIC, 'docs/icons/search.json'),
    JSON.stringify({ words: ICON_WORDS, brands: [...BRAND_ICONS].sort((a, b) => a.title.localeCompare(b.title, 'en')).map((b) => [b.name, b.title]) }),
  );
  // Drop superseded generated assets only after all replacements are ready.
  prune(join(STATIC, '_pm'), /^prismora(?:-[a-z]+)?\.[a-f0-9]{12}\.css$/);
  prune(fontsDir, /\.[a-f0-9]{12}\.(?:css|woff2?)$/);
  prune(join(STATIC, 'site-themes'), /^[a-f0-9]{12}\.css$/);
  prune(brandDir, /\.svg$/);
}

// Each preview needs one behaviour paired with its own sample data. Keeping
// the pair in a module lets the type checker verify the arguments, and keeps
// every other template and its HTML out of the browser's dependency graph.
const previews = join(GENERATED, 'previews');
const imports = [];
for (const { id, behavior } of PATTERNS) {
  if (!behavior) continue;
  const path = '../../../../../../packages/elements/src/patterns/' + id;
  write(join(previews, id + '.ts'), `import { setup } from '${path}/behavior';\nimport { data } from '${path}/data';\nexport const start = (root: HTMLElement) => setup(root, data);\n`);
  imports.push(`  "${id}": () => import('./previews/${id}.ts'),`);
}
prune(previews, /^[a-z0-9-]+\.ts$/);
write(join(GENERATED, 'previews.ts'), `export const previews: Record<string, () => Promise<{ start(root: HTMLElement): () => void }>> = {\n${imports.join('\n')}\n};\n`);

// The sidebar needs only category names and top-level tags. Keep demos and controls out of its module graph.
const categories = CATEGORIES.map((category) => ({
  category,
  tags: TOP_LEVEL.filter((entry) => entry.category === category).map((entry) => entry.tag),
}));
write(
  join(GENERATED, 'component-groups.ts'),
  `// Written by scripts/assets.ts. Do not edit.\nexport const COMPONENT_GROUPS = ${JSON.stringify(categories)};\n`,
);

// Generated modules.
const manifest = JSON.parse(readFileSync(require.resolve('@prismora/elements/components.json'), 'utf8')) as { components: { tag: string; module: string }[] };
write(
  join(GENERATED, 'element-loaders.ts'),
  `// Written by scripts/assets.ts from @prismora/elements/components.json. Do not edit.\nconst LOADERS: Record<string, () => Promise<unknown>> = {\n${manifest.components.map((c) => `  ${JSON.stringify(c.tag)}: () => import(${JSON.stringify(c.module)}),`).join('\n')}\n};\nexport default LOADERS;\n`,
);
write(
  join(GENERATED, 'assets.ts'),
  `// Written by scripts/assets.ts. Do not edit.\nexport const PRISMORA_CSS_HREF = ${JSON.stringify(cssHref)};\nexport const PREVIEW_CSS_HREF = ${JSON.stringify(previewHref)};\nexport const FRONT_CSS_HREFS: Readonly<Record<string, readonly string[]>> = ${JSON.stringify(frontHrefs)};\nexport const PAIRING_FONTS_HREF: Readonly<Record<string, string>> = ${JSON.stringify(pairingFontsHref)};\nexport const SITE_THEMES_PATH = ${JSON.stringify(SITE_THEMES_PATH)};\n`,
);
console.log(modulesOnly ? `assets: modules, in ${Math.round(performance.now() - started)} ms` : `assets: ${BRAND_ICONS.length} brand marks, ${indexablePages().length} preview images, in ${Math.round(performance.now() - started)} ms`);
