/** The stylesheets of a theme config: one with every named theme, or one for all pages and one for each named theme. */
import { existsSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { type ThemeConfig, buildThemeCss, buildThemeFiles } from '@prismora/elements/theme';
import { type Output, isThemeCss } from './files';

/** `src/theme.css` and `Ocean (dark)` give `src/theme.Ocean-dark.css`. `taken` has the names in use, in small letters. */
function fileOf(css: string, theme: string, taken: Set<string>): string {
  const [, stem = css, end = ''] = /^(.*?)(\.css)?$/s.exec(css) ?? [];
  const name = theme.replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'theme';
  let file = name;
  // Some disks do not tell capital letters from small ones.
  for (let n = 2; taken.has(file.toLowerCase()); n++) file = `${name}-${n}`;
  taken.add(file.toLowerCase());
  return `${stem}.${file}${end || '.css'}`;
}

/** How a project has its theme CSS written, kept in prismora.json. */
export interface ThemeChoices {
  /** A stylesheet of its own for each named theme. */
  split?: boolean | undefined;
  /** The rules for `data-surface` and the like (default true). */
  switches?: boolean | undefined;
}

/** The files that a theme config becomes, the one for every page first. */
export function themeOutputs(css: string, config: ThemeConfig, { split = false, switches = true }: ThemeChoices, option?: string): Output[] {
  const output = (file: string, content: string): Output => ({ file, content, generated: true, option });
  if (!split) return [output(css, buildThemeCss(config, { switches }))];
  const files = buildThemeFiles(config, { switches });
  const taken = new Set<string>();
  return [output(css, files.css), ...files.themes.map((theme) => output(fileOf(css, theme.name, taken), theme.css))];
}

/** Stylesheets of named themes beside `css` that this config does not write (any more). */
export function leftThemeFiles(css: string, outputs: readonly Output[]): string[] {
  const dir = dirname(css);
  if (!existsSync(dir)) return [];
  const start = `${basename(css).replace(/\.css$/, '')}.`;
  const written = new Set(outputs.map((output) => basename(output.file)));
  return readdirSync(dir)
    .filter((name) => name.startsWith(start) && name.endsWith('.css') && name !== basename(css) && !written.has(name))
    .map((name) => (dir === '.' && !css.startsWith('.') ? name : join(dir, name).replaceAll('\\', '/')))
    .filter(isThemeCss);
}
