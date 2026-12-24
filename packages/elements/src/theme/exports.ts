import { ROLES, type Oklch, toHex, toOklchString } from '../color/index';
import { type ResolvedTheme, buildThemeCss, resolveThemes } from './build';
import { DEFAULT_THEME, type ThemeConfig } from './config';
import { figmaLibrary } from './figma';
import { tokenGroup } from './names';

const ok = (c: Oklch) => toOklchString(c, 'srgb');

/** Tailwind CSS v4 preset: maps Tailwind theme variables onto Prismora tokens. */
export function toTailwind(): string {
  const lines: string[] = ['/* Prismora × Tailwind v4 — import after prismora CSS. */', '@theme inline {'];
  for (const role of ROLES) {
    for (let i = 1; i <= 12; i++) lines.push(`  --color-${role}-${i}: var(--pm-${role}-${i});`);
    for (const k of ['solid', 'solid-hover', 'on-solid', 'soft', 'soft-hover', 'border', 'text'])
      lines.push(`  --color-${role}-${k}: var(--pm-color-${role}-${k});`);
  }
  for (const k of ['bg-canvas', 'bg-surface', 'bg-subtle', 'bg-muted', 'fg', 'fg-muted', 'border', 'border-strong', 'ring'])
    lines.push(`  --color-${k}: var(--pm-color-${k});`);
  for (const k of ['xs', 'sm', 'md', 'lg', 'xl', '2xl']) lines.push(`  --radius-${k}: var(--pm-radius-${k});`);
  for (const k of ['xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl']) lines.push(`  --text-${k}: var(--pm-font-size-${k});`);
  lines.push('  --font-sans: var(--pm-font-sans);', '  --font-mono: var(--pm-font-mono);');
  for (let i = 1; i <= 5; i++) lines.push(`  --shadow-${i}: var(--pm-elevation-${i});`);
  lines.push('}');
  return lines.join('\n');
}

type DtcgToken = { $type: string; $value: unknown; $description?: string | undefined };
type DtcgGroup = { [k: string]: DtcgToken | DtcgGroup };

/** W3C Design Tokens (DTCG 2025.10) JSON with light/dark groups per theme. */
export function toDTCG(config: ThemeConfig): DtcgGroup {
  return Object.fromEntries(resolveThemes({ ...DEFAULT_THEME, ...config }).map((t) => {
    const themeGroup: DtcgGroup = {};
    for (const mode of ['light', 'dark'] as const) {
      const p = t[mode];
      const g: DtcgGroup = {};
      for (const role of ROLES) {
        const scale: DtcgGroup = {};
        p.scales[role].forEach((c, i) => {
          scale[String(i + 1)] = { $type: 'color', $value: dtcgColor(c) };
        });
        g[role] = scale;
      }
      const sem: DtcgGroup = {};
      for (const [k, v] of Object.entries(p.semantic)) sem[k] = { $type: 'color', $value: dtcgColor(v) };
      g['semantic'] = sem;
      themeGroup[mode] = g;
    }
    return [tokenGroup(t.name), themeGroup];
  }));
}

function dtcgColor(c: Oklch) {
  return {
    colorSpace: 'oklch',
    components: [round(c.l, 4), round(c.c, 4), round(c.h, 2)],
    alpha: c.alpha ?? 1,
    hex: toHex({ ...c, alpha: 1 }),
  };
}

/** The colours in one JSON file, all modes together, for tools that make variables of them. Figma itself imports the files of `figmaLibrary`. */
export function toFigmaVariables(config: ThemeConfig) {
  const themes = resolveThemes({ ...DEFAULT_THEME, ...config });
  const modes = themes.flatMap((t) => (['light', 'dark'] as const).map((m) => ({ t, m, name: `${t.name}/${m}` })));
  const first = themes[0] as ResolvedTheme;
  const names = [
    ...ROLES.flatMap((r) => Array.from({ length: 12 }, (_, i) => `${r}/${i + 1}`)),
    ...Object.keys(first.light.semantic).map((k) => `semantic/${k}`),
  ];
  return {
    collection: 'Prismora',
    modes: modes.map((m) => m.name),
    variables: names.map((name) => ({
      name,
      type: 'COLOR',
      valuesByMode: Object.fromEntries(
        modes.map(({ t, m, name: modeName }) => {
          const [group, key] = name.split('/') as [string, string];
          const c =
            group === 'semantic'
              ? t[m].semantic[key]
              : t[m].scales[group as (typeof ROLES)[number]][Number(key) - 1];
          return [modeName, c ? figmaRgba(c) : null];
        }),
      ),
    })),
  };
}

function figmaRgba(c: Oklch) {
  const hex = toHex({ ...c, alpha: 1 });
  const n = (i: number) => round(Number.parseInt(hex.slice(i, i + 2), 16) / 255, 4);
  return { r: n(1), g: n(3), b: n(5), a: c.alpha ?? 1 };
}

/** SCSS variables (light + dark maps) for legacy pipelines. */
export function toScss(config: ThemeConfig): string {
  const [t] = resolveThemes({ ...DEFAULT_THEME, ...config }) as [ResolvedTheme];
  const lines = ['// Prismora — generated SCSS. Prefer the CSS custom properties at runtime.'];
  for (const mode of ['light', 'dark'] as const) {
    lines.push(`$pm-${mode}: (`);
    for (const [k, v] of Object.entries(t[mode].semantic)) lines.push(`  "${k}": ${ok(v)},`);
    lines.push(');');
  }
  return lines.join('\n');
}

/** `defineTheme()` source for the config. */
export function toThemeSource(config: ThemeConfig): string {
  return `import { defineTheme } from '@prismora/elements/theme';

export default defineTheme(${JSON.stringify(config, null, 2)});
`;
}

/** Every export format. `ExportFormat` comes from this list. */
export const EXPORT_FORMATS = [
  { id: 'css', label: 'CSS', filename: 'prismora.theme.css' },
  { id: 'ts', label: 'defineTheme()', filename: 'prismora.theme.ts' },
  { id: 'tailwind', label: 'Tailwind v4', filename: 'prismora.tailwind.css' },
  { id: 'dtcg', label: 'Design Tokens (DTCG)', filename: 'prismora.tokens.json' },
  { id: 'figma', label: 'Figma Variables', filename: 'prismora.figma.json' },
  { id: 'scss', label: 'SCSS', filename: '_prismora.scss' },
  { id: 'json', label: 'Config JSON', filename: 'prismora.config.json' },
] as const satisfies readonly { id: string; label: string; filename: string }[];
export type ExportFormat = (typeof EXPORT_FORMATS)[number]['id'];

/** A file of an export: its name, and the text in it. */
export interface ExportFile { name: string; content: string }

/** The files to save for a format. It is one, except for Figma: that imports a file per mode. */
export function exportFiles(config: ThemeConfig, format: ExportFormat): ExportFile[] {
  if (format === 'figma') return [...figmaLibrary(config)].map(([name, mode]) => ({ name, content: `${JSON.stringify(mode, null, 2)}\n` }));
  return EXPORT_FORMATS.filter((f) => f.id === format).map((f) => ({ name: f.filename, content: exportTheme(config, format) }));
}

/** An export as one text. For Figma that is the single file of `toFigmaVariables`; `exportFiles` has those it imports. */
export function exportTheme(config: ThemeConfig, format: ExportFormat): string {
  switch (format) {
    case 'css':
      return buildThemeCss(config);
    case 'tailwind':
      return toTailwind();
    case 'dtcg':
      return JSON.stringify(toDTCG(config), null, 2);
    case 'figma':
      return JSON.stringify(toFigmaVariables(config), null, 2);
    case 'scss':
      return toScss(config);
    case 'ts':
      return toThemeSource(config);
    case 'json':
      return JSON.stringify(config, null, 2);
  }
}

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;
