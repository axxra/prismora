import {
  type Mode,
  type Oklch,
  type Palette,
  ROLES,
  auditPalette,
  generatePalette,
  parseColor,
  toOklchString,
} from '@prismora/color';
import { DENSITY_PRESETS, FONT_PAIRINGS, type FontPairingId, RADIUS_PRESETS, elevation, fontStack, pairingDeclarations, primitiveDeclarations } from '@prismora/tokens';
import { motionDeclarations } from '@prismora/motion';
import { DEFAULT_THEME, type NamedTheme, type PaletteOptions, type ThemeConfig } from './config';
import { surfaceDeclarations, surfacesCss } from './surfaces';

export interface ResolvedTheme {
  name: string;
  scheme: 'both' | 'light' | 'dark';
  light: Palette;
  dark: Palette;
}

const css = (c: Oklch) => toOklchString(c, 'srgb');

function paletteFor(base: PaletteOptions, mode: Mode, overrides?: PaletteOptions): Palette {
  const merged: PaletteOptions = { ...base, ...overrides };
  return generatePalette({
    seed: merged.seed ?? DEFAULT_THEME.seed,
    mode,
    ...(merged.secondary !== undefined && { secondary: merged.secondary }),
    ...(merged.harmony !== undefined && { harmony: merged.harmony }),
    ...(merged.neutralChroma !== undefined && { neutralChroma: merged.neutralChroma }),
    ...(merged.contrast !== undefined && { contrast: merged.contrast }),
    ...(merged.status !== undefined && { status: merged.status }),
    ...(merged.pins !== undefined && { pins: merged.pins }),
  });
}

const paletteKeys = ['seed', 'secondary', 'harmony', 'neutralChroma', 'contrast', 'status', 'pins'] as const;
function pickPalette(o: PaletteOptions): PaletteOptions {
  const out: Record<string, unknown> = {};
  for (const k of paletteKeys) if (o[k] !== undefined) out[k] = o[k];
  return out as PaletteOptions;
}

/** Keys of the inherited tone context (`--pm-tone-*`) consumed by every component. */
export const TONE_KEYS = ['solid', 'solid-hover', 'on-solid', 'soft', 'soft-hover', 'soft-active', 'border', 'border-strong', 'text', 'text-strong'] as const;

/** `--pm-tone-*` declarations pointing at a colour role. */
export function toneDeclarations(role = 'accent'): string[] {
  return TONE_KEYS.map((k) => `--pm-tone-${k}: var(--pm-color-${role}-${k});`);
}

/** Resolve the root theme and every named theme into light & dark palettes. */
export function resolveThemes(config: ThemeConfig): ResolvedTheme[] {
  const root = pickPalette(config);
  const out: ResolvedTheme[] = [
    {
      name: 'default',
      scheme: 'both',
      light: paletteFor(root, 'light', config.light),
      dark: paletteFor(root, 'dark', config.dark),
    },
  ];
  for (const [name, t] of Object.entries(config.themes ?? {}) as [string, NamedTheme][]) {
    const base = { ...root, ...pickPalette(t) };
    out.push({
      name,
      scheme: t.scheme ?? 'both',
      light: paletteFor(base, 'light', { ...config.light, ...t.light }),
      dark: paletteFor(base, 'dark', { ...config.dark, ...t.dark }),
    });
  }
  return out;
}

/** All colour custom properties (name → [light, dark]). */
function colorPairs(t: ResolvedTheme): [string, string, string][] {
  const rows: [string, string, string][] = [];
  for (const role of ROLES) {
    t.light.scales[role].forEach((c, i) => {
      rows.push([`--pm-${role}-${i + 1}`, css(c), css(t.dark.scales[role][i] as Oklch)]);
    });
  }
  for (const [k, v] of Object.entries(t.light.semantic)) {
    rows.push([`--pm-color-${k}`, css(v), css(t.dark.semantic[k] as Oklch)]);
  }
  return rows;
}

function colorDeclarations(t: ResolvedTheme): string[] {
  const d = colorPairs(t).map(([name, l, dk]) => {
    if (t.scheme === 'light') return `${name}: ${l};`;
    if (t.scheme === 'dark') return `${name}: ${dk};`;
    return l === dk ? `${name}: ${l};` : `${name}: light-dark(${l}, ${dk});`;
  });
  const hue = Math.round(t.light.scales.neutral[8].h);
  d.push(`--pm-neutral-hue: ${hue};`);
  d.push(
    `--pm-shadow-color-soft: light-dark(oklch(30% 0.03 ${hue} / 0.08), oklch(0% 0 0 / 0.3));`,
    `--pm-shadow-color: light-dark(oklch(30% 0.04 ${hue} / 0.14), oklch(0% 0 0 / 0.45));`,
    `--pm-shadow-color-strong: light-dark(oklch(25% 0.05 ${hue} / 0.24), oklch(0% 0 0 / 0.6));`,
  );
  return d;
}

/**
 * `:root[x], [x]`: on <html> this beats the core stylesheet's `:root` defaults whatever the load order
 * (theme CSS is often inlined in <head> before the linked core CSS); on other elements it is a plain scope.
 */
export const attrSelector = (attr: string) => `:root${attr}, ${attr}`;

const MOTION_SCALE = { none: 0, reduced: 0.5, full: 1 } as const;

export interface BuildOptions {
  /** Wrap output in `@layer pm.themes` (default true). */
  layer?: boolean;
  /** Include surface definitions and preset attribute selectors (default true). */
  includeSurfaces?: boolean;
  /** Root selector for the default theme (default `:root`). */
  selector?: string;
}

/** Compile a theme config into a standalone CSS string. */
export function buildThemeCss(input: ThemeConfig, opts: BuildOptions = {}): string {
  const config: ThemeConfig = { ...DEFAULT_THEME, ...input, typography: { ...DEFAULT_THEME.typography, ...input.typography } };
  const { layer = true, includeSurfaces = true, selector = ':root' } = opts;
  const themes = resolveThemes(config);
  const [root, ...named] = themes as [ResolvedTheme, ...ResolvedTheme[]];
  const typo = config.typography ?? {};

  const rootDecls = [
    'color-scheme: light dark;',
    ...primitiveDeclarations({
      ...(typo.scale !== undefined && { typeRatio: typo.scale }),
      ...pairingOptions(typo.font),
      ...(typo.sans !== undefined && { fontSans: typo.sans }),
      ...(typo.display !== undefined && { fontDisplay: typo.display }),
      ...(typo.serif !== undefined && { fontSerif: typo.serif }),
      ...(typo.mono !== undefined && { fontMono: typo.mono }),
      ...(typo.body !== undefined && { fontBody: typo.body }),
    }),
    ...motionDeclarations(),
    `--pm-radius-factor: ${RADIUS_PRESETS[config.radius ?? 'rounded']};`,
    // Pill keeps the normal scale for cards and panels and rounds controls fully (same as data-radius="pill").
    ...(config.radius === 'pill' ? ['--pm-radius-control: 9999px;'] : []),
    `--pm-density: ${DENSITY_PRESETS[config.density ?? 'comfortable']};`,
    `--pm-motion-scale: ${MOTION_SCALE[config.motion ?? 'full']};`,
    ...(config.glass?.blur !== undefined ? [`--pm-glass-blur: ${config.glass.blur}px;`] : []),
    ...(config.glass?.opacity !== undefined ? [`--pm-glass-opacity: ${config.glass.opacity}%;`] : []),
    `--pm-surface: ${config.surface ?? 'flat'};`,
    ...surfaceDeclarations(config.surface ?? 'flat'),
    ...colorDeclarations(root),
    // var() resolves where declared: element-scoped themes must re-point the tone context at their own colours.
    ...(selector === ':root' ? [] : toneDeclarations('accent')),
    ...componentDefaultDeclarations(config),
  ];

  const blocks: string[] = [`${selector} {\n  ${rootDecls.join('\n  ')}\n}`];

  blocks.push(
    `${attrSelector('[data-mode="light"]')} { color-scheme: light; }`,
    `${attrSelector('[data-mode="dark"]')} { color-scheme: dark; }`,
  );

  for (const t of named) {
    const scheme = t.scheme === 'both' ? '' : `color-scheme: ${t.scheme};\n  `;
    const sf = input.themes?.[t.name]?.surface;
    const sfDecls = sf ? `\n  --pm-surface: ${sf};\n  ${surfaceDeclarations(sf).join('\n  ')}` : '';
    // Elevation shadows embed --pm-shadow-color, which is theme-tinted: re-declare so they resolve per theme.
    const elev = Object.entries(elevation).map(([k, v]) => `--pm-elevation-${k}: ${v};`);
    blocks.push(`${attrSelector(`[data-theme="${t.name}"]`)} {\n  ${scheme}${[...colorDeclarations(t), ...elev].join('\n  ')}${sfDecls}\n}`);
  }

  if (includeSurfaces) {
    blocks.push(surfacesCss());
    blocks.push(presetAttributesCss());
  }

  blocks.push(forcedColorsCss());

  const body = blocks.join('\n\n');
  const header = `/* Prismora theme: ${config.name ?? 'custom'} — generated by @prismora/theme. Do not edit by hand. */`;
  return layer ? `${header}\n@layer pm.themes {\n${indent(body)}\n}\n` : `${header}\n${body}\n`;
}

/** Theme-level pairing (`typography.font`) as primitive options; explicit sans/display/serif/mono still win. */
function pairingOptions(id?: string) {
  if (!id || !(id in FONT_PAIRINGS)) return {};
  const p = FONT_PAIRINGS[id as FontPairingId] as (typeof FONT_PAIRINGS)[FontPairingId] & { body?: 'sans' | 'serif' };
  const f = p.families;
  return { fontSans: fontStack(f.sans, 'sans'), fontDisplay: fontStack(f.display, 'sans'), fontSerif: fontStack(f.serif, 'serif'), fontMono: fontStack(f.mono, 'mono'), fontBody: p.body ?? 'sans' };
}

function presetAttributesCss(): string {
  const r = Object.entries(RADIUS_PRESETS).map(
    ([k, v]) => `${attrSelector(`[data-radius="${k}"]`)} { --pm-radius-factor: ${k === 'pill' ? 1 : v};${k === 'pill' ? ' --pm-radius-control: 9999px;' : ''} }`,
  );
  const d = Object.entries(DENSITY_PRESETS).map(([k, v]) => `${attrSelector(`[data-density="${k}"]`)} { --pm-density: ${v}; }`);
  const m = Object.entries(MOTION_SCALE).map(([k, v]) => `${attrSelector(`[data-motion="${k}"]`)} { --pm-motion-scale: ${v}; }`);
  // Font pairings: data-font on any element switches every family below it (and its own text).
  const f = Object.keys(FONT_PAIRINGS).map((k) => `${attrSelector(`[data-font="${k}"]`)} { ${pairingDeclarations(k as FontPairingId).join(' ')} }`);
  return [
    ...r,
    ...d,
    ...m,
    ...f,
    `${attrSelector('[data-font]')} { font-family: var(--pm-font-sans); }`,
    '@media (prefers-reduced-motion: reduce) { :root:not([data-motion]) { --pm-motion-scale: 0.5; } }',
  ].join('\n');
}

function forcedColorsCss(): string {
  return `@media (forced-colors: active) {
  :root, [data-theme] {
    --pm-color-bg-canvas: Canvas; --pm-color-bg-surface: Canvas; --pm-color-fg: CanvasText;
    --pm-color-fg-muted: CanvasText; --pm-color-border: CanvasText; --pm-color-border-strong: CanvasText;
    --pm-color-ring: Highlight;
    --pm-sf-border: CanvasText; --pm-sf-control-border: FieldText;
  }
}`;
}

function componentDefaultDeclarations(config: ThemeConfig): string[] {
  const out: string[] = [];
  for (const [comp, props] of Object.entries(config.components ?? {})) {
    for (const [prop, value] of Object.entries(props)) out.push(`--pm-default-${comp}-${prop}: ${value};`);
  }
  return out;
}

const indent = (s: string) =>
  s
    .split('\n')
    .map((l) => (l ? `  ${l}` : l))
    .join('\n');

/** Contrast audit for every theme × mode. */
export function auditTheme(config: ThemeConfig) {
  return resolveThemes({ ...DEFAULT_THEME, ...config }).flatMap((t) =>
    (['light', 'dark'] as const)
      .filter((m) => t.scheme === 'both' || t.scheme === m)
      .map((mode) => ({ theme: t.name, mode, checks: auditPalette(t[mode]) })),
  );
}

export { parseColor };
