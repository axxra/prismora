/**
 * Builds @prismora/css:
 *   dist/prismora.css        — everything (layers + reset + base + default theme + components + utilities)
 *   dist/core.css            — everything except the theme (pair with your own generated theme CSS)
 *   dist/theme.css           — default theme only
 *   dist/typography.css      — prose (.pm-prose) and text utilities only
 *   dist/foundation.css      — tokens, default theme, base, surfaces, typography, utilities: everything except component CSS.
 *                              Pair with web components (they carry their own CSS) or with dist/components/*.css
 *   dist/components/*.css    — per-component files for selective imports
 * and packages/elements/src/styles/*.ts — one shadow stylesheet module per component, so a bundle only
 * contains the CSS of the elements it imports.
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROLES } from '@prismora/color';
import { DEFAULT_THEME, buildThemeCss, toneDeclarations } from '@prismora/theme';

const pkg = join(import.meta.dir, '../packages/css');
const src = join(pkg, 'src');
const dist = join(pkg, 'dist');
mkdirSync(join(dist, 'components'), { recursive: true });

/**
 * Source comments explain the CSS to people who edit it; they are not shipped. They were a fifth of the compressed
 * size, in the CSS files and again inside every element's stylesheet string, which no bundler can strip.
 * Quoted strings are left alone, and lines that held only a comment are removed.
 */
export function stripComments(css: string): string {
  let out = '';
  let quote = '';
  for (let i = 0; i < css.length; i++) {
    const c = css[i]!;
    if (quote) {
      out += c;
      if (c === '\\') out += css[++i] ?? '';
      else if (c === quote) quote = '';
    } else if (c === '"' || c === "'") { quote = c; out += c; }
    else if (c === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end < 0 ? css.length : end + 1;
    } else out += c;
  }
  return out.replace(/[ \t]+$/gm, '').replace(/^\n+/, '').replace(/\n{2,}/g, '\n');
}

const read = (f: string) => stripComments(readFileSync(join(src, f), 'utf8'));

/** Tone context: data-tone sets inherited --pm-tone-* tokens consumed by every component. */
function toneCss(): string {
  const decl = (role: string) => toneDeclarations(role).join(' ');
  const rules = [`:where(:root, [data-theme]) { ${decl('accent')} }`];
  for (const role of ROLES) rules.push(`:where([data-tone="${role}"]) { ${decl(role)} }`);
  return `@layer pm.components {\n  ${rules.join('\n  ')}\n}\n`;
}

/** Cascade order (all selectors are zero-specificity :where(), so source order matters). New files go here. */
export const ORDER = [
  'button', 'surface', 'card', 'badge', 'avatar', 'alert', 'progress', 'spinner', 'skeleton', 'table',
  'field', 'input', 'select', 'checkbox', 'switch', 'slider', 'tabs', 'accordion',
  'overlay', 'dialog', 'drawer', 'popover', 'tooltip', 'toast',
  'icon', 'kbd', 'separator', 'tag', 'empty-state', 'stat', 'timeline',
  'breadcrumb', 'pagination', 'steps', 'segmented', 'tree', 'carousel',
  'number-input', 'pin-input', 'rating', 'file-upload', 'listbox', 'combobox', 'calendar',
  'command', 'data-table',
  'color-picker', 'time-picker', 'toggle', 'splitter', 'toolbar', 'list', 'nav', 'range-slider', 'sortable',
  'sheet', 'indicator', 'pull-refresh',
  'chart', 'banner', 'description-list', 'image', 'meter', 'extras', 'pickers', 'scheduler', 'editor',
  'chat', 'helpers', 'app', 'app-bar',
];
const onDisk = readdirSync(join(src, 'components')).filter((f) => f.endsWith('.css')).map((f) => f.slice(0, -4));
const missing = onDisk.filter((f) => !ORDER.includes(f));
if (missing.length) throw new Error(`Add ${missing.join(', ')} to ORDER in tools/build-css.ts`);
const componentFiles = ORDER.map((n) => `${n}.css`);
const components = componentFiles.map((f) => read(`components/${f}`));
for (const f of readdirSync(join(dist, 'components'))) rmSync(join(dist, 'components', f));
for (const f of componentFiles) writeFileSync(join(dist, 'components', f), `${read('layers.css')}\n${read(`components/${f}`)}`);

const layers = read('layers.css');
const tone = toneCss();
const typography = read('typography.css');
const core = [layers, read('reset.css'), read('base.css'), tone, ...components, typography, read('utilities.css'), read('layout.css')].join('\n');
const theme = buildThemeCss(DEFAULT_THEME);

writeFileSync(join(dist, 'core.css'), core);
writeFileSync(join(dist, 'theme.css'), `${layers}\n${theme}`);
writeFileSync(join(dist, 'prismora.css'), `${layers}\n${read('reset.css')}\n${read('base.css')}\n${theme}\n${tone}\n${components.join('\n')}\n${typography}\n${read('utilities.css')}\n${read('layout.css')}`);
writeFileSync(join(dist, 'typography.css'), `${layers}\n${typography}`);
writeFileSync(join(dist, 'tone.css'), tone);
writeFileSync(join(dist, 'foundation.css'), `${layers}\n${read('reset.css')}\n${read('base.css')}\n${theme}\n${tone}\n${read('components/surface.css')}\n${typography}\n${read('utilities.css')}\n${read('layout.css')}`);

// Shadow-root stylesheet for @prismora/elements (bundler-agnostic TS string module).
const shadowBase = `@layer pm.base { :host { font: inherit; color: inherit; } :where(:focus-visible) { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; } :where(button, input, select, textarea) { font: inherit; } :where(h1, h2, h3, h4, h5, h6, p, figure, blockquote, dl, dd) { margin: 0; } :where([hidden]:not([hidden='until-found'])) { display: none !important; } *, *::before, *::after { box-sizing: border-box; } :where(a, button, input, select, textarea, label, summary, [role='button'], [role='option'], [role='gridcell'], [role='menuitem'], [tabindex]) { touch-action: manipulation; -webkit-tap-highlight-color: transparent; } :where([popover], dialog) { overscroll-behavior: contain; } }`;
const stylesDir = join(import.meta.dir, '../packages/elements/src/styles');
rmSync(stylesDir, { recursive: true, force: true });
mkdirSync(stylesDir, { recursive: true });
const HEAD = '// Generated by tools/build-css.ts from packages/css/src — do not edit.\nimport { unsafeCSS } from \'@lit/reactive-element/css-tag.js\';\n';
// Shared by every element: layer order, shadow reset, tone context, utilities.
writeFileSync(join(stylesDir, 'foundation.ts'), `${HEAD}export default unsafeCSS(${JSON.stringify([layers, shadowBase, tone, read('utilities.css')].join('\n'))});\n`);
for (const n of ORDER) {
  writeFileSync(join(stylesDir, `${n}.ts`), `${HEAD}export default unsafeCSS(${JSON.stringify(`${layers}\n${read(`components/${n}.css`)}`)});\n`);
}

const gz = (s: string) => Bun.gzipSync(new TextEncoder().encode(s)).length;
const all = readFileSync(join(dist, 'prismora.css'), 'utf8');
console.log(`css: prismora.css ${(all.length / 1024).toFixed(1)} KB (${(gz(all) / 1024).toFixed(1)} KB gzip), core ${(gz(core) / 1024).toFixed(1)} KB gzip`);
