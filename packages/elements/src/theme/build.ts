import {
  type Mode,
  type Oklch,
  type Palette,
  ROLES,
  auditPalette,
  generatePalette,
  parseColor,
  toOklchString,
} from '../color/index';
import { DENSITY_PRESETS, FONT_PAIRINGS, type FontPairingId, RADIUS_ALIASES, fontStack, pairingDeclarations, primitiveDeclarations, shadowDeclarations, tunedDeclarations } from '../tokens/index';
import { DEFAULT_THEME, type MotionLevel, type NamedTheme, type PaletteOptions, type ThemeConfig } from './config';
import { STYLE_COLORS, STYLE_CONTROLS, type StyleGroup, type StyleOptions, type TuningOptions, controlValue } from './controls';
import { CURRENT_MARK_NAMES, currentColorDeclarations, currentDerivedDeclarations, currentMarkDeclarations, currentSwitchDeclarations } from './current';
import { type Surface, shadowColorDeclarations, surfaceDeclarations, surfacesCss } from './surfaces';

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

/** The neutral tone has no colour of its own: its soft fills are the surface's, so they show on every surface. */
const NEUTRAL_FILLS: Partial<Record<(typeof TONE_KEYS)[number], string>> = { soft: 'var(--pm-sf-neutral)', 'soft-hover': 'var(--pm-sf-hover)', 'soft-active': 'var(--pm-sf-active)' };

/**
 * `--pm-tone-*` declarations pointing at a colour role. `written`: a tone set on the element or an area (data-tone), not
 * the page's default. The quiet pair (`--pm-tone-quiet`, `--pm-tone-quiet-hover`) is what the quietest action (a ghost
 * button) is drawn in: the page's text unless a tone is written, then that tone. The accent is for solid, soft and
 * link actions; a toolbar of ghost buttons does not compete with them.
 */
export function toneDeclarations(role = 'accent', written = false): string[] {
  return [...toneColorDeclarations(role), ...toneDerivedDeclarations(written)];
}

/** The `--pm-tone-*` colours of one role. */
export function toneColorDeclarations(role = 'accent'): string[] {
  return TONE_KEYS.map((k) => `--pm-tone-${k}: ${(role === 'neutral' && NEUTRAL_FILLS[k]) || `var(--pm-color-${role}-${k})`};`);
}

/**
 * What is worked out from the tone where it is declared, the same for every role: the quiet pair and the current
 * item's colours. A sheet that declares several tones writes them once, for all of them (`[data-tone]`).
 */
export function toneDerivedDeclarations(written = false): string[] {
  return [
    `--pm-tone-quiet: ${written ? 'var(--pm-tone-text)' : 'var(--pm-color-fg)'};`,
    `--pm-tone-quiet-hover: ${written ? 'var(--pm-tone-soft)' : 'var(--pm-sf-hover)'};`,
    ...currentColorDeclarations(),
  ];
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
  // What shadows are made of. `shadow.color` in a config, or this property in CSS, replaces it.
  d.push(`--pm-shadow-ink: light-dark(oklch(30% 0.04 ${hue}), oklch(0% 0 0));`, ...shadowColorDeclarations());
  return d;
}

/** The declarations a config's style options stand for. Nothing for what is not set, or is not a number or a colour. */
export function styleDeclarations(options: StyleOptions & TuningOptions | StyleOptions & { [K in keyof TuningOptions]?: unknown }): string[] {
  const out: string[] = [];
  const read = (group: StyleGroup, key: string) => (options[group] as Record<string, unknown> | undefined)?.[key];
  for (const c of STYLE_CONTROLS) {
    const value = controlValue(c, read(c.group, c.key));
    if (value !== undefined) out.push(`${c.token}: ${value};`);
  }
  for (const c of STYLE_COLORS) {
    const value = read(c.group, c.key);
    if (value === undefined || value === null || value === '') continue;
    try { out.push(`${c.token}: ${css(parseColor(value as Parameters<typeof parseColor>[0]))};`); } catch { /* not a colour: left out */ }
  }
  return out;
}

/**
 * `:root[x], [x]`: on <html> this beats the core stylesheet's `:root` defaults whatever the load order
 * (theme CSS is often inlined in <head> before the linked core CSS); on other elements it is a plain scope.
 */
export const attrSelector = (attr: string) => `:root${attr}, ${attr}`;

/**
 * The duration scale each older motion level stands for.
 * @deprecated Since 0.10, removed in 1.0: `motion` is a number (`--pm-motion-scale`). `data-motion="<name>"` keeps working until then.
 */
export const MOTION_SCALE = { none: 0, reduced: 0.5, full: 1 } as const satisfies Record<MotionLevel, number>;
/**
 * Every motion level, for option lists.
 * @deprecated Since 0.10, removed in 1.0: motion is a number.
 */
export const MOTION_LEVELS = Object.keys(MOTION_SCALE) as MotionLevel[];

export interface BuildOptions {
  /** Wrap output in `@layer pm.themes` (default true). */
  layer?: boolean | undefined;
  /** Include surface definitions and preset attribute selectors (default true). */
  includeSurfaces?: boolean | undefined;
  /** Root selector for the default theme (default `:root`). */
  selector?: string | undefined;
}

/** Compile a theme config into a standalone CSS string. */
export function buildThemeCss(input: ThemeConfig, opts: BuildOptions = {}): string {
  const config: ThemeConfig = { ...DEFAULT_THEME, ...input, typography: { ...DEFAULT_THEME.typography, ...input.typography } };
  const { layer = true, includeSurfaces = true, selector = ':root' } = opts;
  const themes = resolveThemes(config);
  const [root, ...named] = themes as [ResolvedTheme, ...ResolvedTheme[]];
  const typo = config.typography ?? {};

  const rootDecls = [
    // Only the page follows the system: a theme scoped to a subtree keeps the scheme around it (the page's mode, or a
    // data-mode on a parent), or a light page would show the subtree dark on a dark system, and the other way round.
    ...(selector === ':root' ? ['color-scheme: light dark;'] : []),
    ...primitiveDeclarations({
      ...(typo.growth !== undefined && { rootGrowth: typo.growth }),
      ...pairingOptions(typo.font),
      ...(typo.sans !== undefined && { fontSans: typo.sans }),
      ...(typo.display !== undefined && { fontDisplay: typo.display }),
      ...(typo.serif !== undefined && { fontSerif: typo.serif }),
      ...(typo.mono !== undefined && { fontMono: typo.mono }),
      ...(typo.body !== undefined && { fontBody: typo.body }),
    }),
    ...tunedDeclarations(),
    ...currentMarkDeclarations(config.currentMark),
    `--pm-surface: ${config.surface ?? 'flat'};`,
    ...surfaceDeclarations(config.surface ?? 'flat'),
    ...colorDeclarations(root),
    // After the colours: a shadow colour from the config replaces the one worked out from the palette.
    ...styleDeclarations({ ...config, ...tuningOptions(config) }),
    // var() resolves where declared: element-scoped themes must re-point the tone context at their own colours.
    ...(selector === ':root' ? [] : toneDeclarations('accent')),
    ...componentDefaultDeclarations(config),
  ];

  const blocks: string[] = [`${selector} {\n  ${rootDecls.join('\n  ')}\n}`];

  blocks.push(
    `${attrSelector('[data-mode="light"]')} { color-scheme: light; }`,
    `${attrSelector('[data-mode="dark"]')} { color-scheme: dark; }`,
  );

  // Surface and shadow formulas resolve against each matching element's own variables.
  // Group their selectors without inheriting the resolved colours of a parent theme.
  const groups = new Map<Surface, string[]>();
  const surfaceOf = (t: ResolvedTheme) => input.themes?.[t.name]?.surface ?? config.surface ?? 'flat';
  const scope = (t: ResolvedTheme) => attrSelector(`[data-theme="${t.name}"]`);
  const formulas = (sf: Surface) => [...shadowDeclarations(), `--pm-surface: ${sf};`, ...surfaceDeclarations(sf)];
  for (const t of named) {
    const sf = surfaceOf(t);
    const selectors = groups.get(sf) ?? [];
    selectors.push(scope(t));
    groups.set(sf, selectors);
  }
  for (const t of named) {
    // A theme made for one scheme has no colours for the other: its scheme wins over a mode set on the same element,
    // in whatever order stylesheets come (the attribute twice is one step more specific than [data-mode]).
    if (t.scheme !== 'both') blocks.push(`:root[data-theme="${t.name}"][data-theme], [data-theme="${t.name}"][data-theme] { color-scheme: ${t.scheme}; }`);
    const sf = surfaceOf(t);
    const own = [...colorDeclarations(t), ...styleDeclarations(input.themes?.[t.name] ?? {})];
    if (groups.get(sf)?.length === 1) own.push(...formulas(sf));
    blocks.push(`${scope(t)} {\n  ${own.join('\n  ')}\n}`);
  }
  for (const [sf, selectors] of groups) {
    if (selectors.length > 1) blocks.push(`${selectors.join(', ')} {\n  ${formulas(sf).join('\n  ')}\n}`);
  }

  // The tokens worked out from the parameters, declared again wherever a parameter may be set below the root.
  blocks.push(`${TUNED_SCOPES} {\n  ${tunedDeclarations().join('\n  ')}\n}`);

  if (includeSurfaces) {
    blocks.push(surfacesCss(named.filter((t) => input.themes?.[t.name]?.surface).map((t) => t.name)));
    blocks.push(presetAttributesCss());
  }

  blocks.push(forcedColorsCss());

  const body = blocks.join('\n\n');
  const header = `/* Prismora theme: ${config.name ?? 'custom'} — generated by @prismora/elements/theme. Do not edit by hand. */`;
  return layer ? `${header}\n@layer pm.themes {\n${indent(body)}\n}\n` : `${header}\n${body}\n`;
}

/** Theme-level pairing (`typography.font`) as primitive options; explicit sans/display/serif/mono still win. */
function pairingOptions(id?: string) {
  if (!id || !(id in FONT_PAIRINGS)) return {};
  const p = FONT_PAIRINGS[id as FontPairingId] as (typeof FONT_PAIRINGS)[FontPairingId] & { body?: 'sans' | 'serif' | undefined };
  const f = p.families;
  return { fontSans: fontStack(f.sans, 'sans'), fontDisplay: fontStack(f.display, 'sans'), fontSerif: fontStack(f.serif, 'serif'), fontMono: fontStack(f.mono, 'mono'), fontBody: p.body ?? 'sans' };
}

/**
 * Where a parameter may be set below the root and the tokens built from it are worked out again: a named theme, a
 * surface, `data-tune` (any element whose `style` sets parameters) and the older preset attributes.
 */
export const TUNED_SCOPES = '[data-theme], [data-surface], [data-tune], [data-radius], [data-density], [data-motion]';

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * A config's parameters, with the older names read as the numbers they stand for: `radius: 'soft'` is
 * `{ base: 12 }`, `radius: 12` is `{ base: 12 }`, `density: 'compact'` is `{ density: 0.85 }`, `motion: 'reduced'` is
 * `{ speed: 0.5 }`.
 */
export function tuningOptions(config: Pick<ThemeConfig, 'radius' | 'density' | 'motion' | 'space' | 'typography' | 'icon'>): TuningOptions {
  const { radius, density, motion } = config;
  const r = isNumber(radius) ? { base: radius } : typeof radius === 'string' ? (RADIUS_ALIASES as Record<string, TuningOptions['radius']>)[radius] : radius;
  const dens = isNumber(density) ? density : typeof density === 'string' ? (DENSITY_PRESETS as Record<string, number>)[density] : undefined;
  const speed = isNumber(motion) ? motion : typeof motion === 'string' ? (MOTION_SCALE as Record<string, number>)[motion] : motion?.speed;
  const spring = typeof motion === 'object' ? motion.spring : undefined;
  const { scale, base, headingWeight, bodyLeading, headingLeading, tracking, headingTracking, code } = config.typography ?? {};
  const out: TuningOptions = {
    space: { ...(dens !== undefined && { density: dens }), ...config.space },
    typography: Object.fromEntries(Object.entries({ scale, base, headingWeight, bodyLeading, headingLeading, tracking, headingTracking, code }).filter(([, v]) => v !== undefined)),
  };
  if (r) out.radius = { ...r };
  if (config.icon) out.icon = config.icon;
  if (speed !== undefined || spring !== undefined) out.motion = { ...(speed !== undefined && { speed }), ...(spring !== undefined && { spring }) };
  return out;
}

/** Declarations of a set of parameters (custom property → CSS value). */
const paramDecls = (o: TuningOptions) => styleDeclarations(o).join(' ');

function presetAttributesCss(): string {
  // The older preset attributes, each a set of parameters now. Deprecated: listed for removal in 1.0.
  const r = Object.entries(RADIUS_ALIASES).map(([k, v]) => `${attrSelector(`[data-radius="${k}"]`)} { ${paramDecls({ radius: v })} }`);
  const d = Object.entries(DENSITY_PRESETS).map(([k, v]) => `${attrSelector(`[data-density="${k}"]`)} { ${paramDecls({ space: { density: v } })} }`);
  // data-motion is the visitor's own setting: reduced and none also stop movement (only fades remain, or nothing).
  const m = Object.entries(MOTION_SCALE).map(([k, v]) => `${attrSelector(`[data-motion="${k}"]`)} { ${paramDecls({ motion: { speed: v } })} --pm-motion-moves: ${k === 'full' ? 1 : 0}; }`);
  // Font pairings: data-font on any element switches every family below it (and its own text).
  const f = Object.keys(FONT_PAIRINGS).map((k) => `${attrSelector(`[data-font="${k}"]`)} { ${pairingDeclarations(k as FontPairingId).join(' ')} }`);
  // data-current-mark on any element: how the navigation in it marks where you are (see theme/current.ts).
  const c = [
    ...CURRENT_MARK_NAMES.map((k) => `${attrSelector(`[data-current-mark="${k}"]`)} { ${currentSwitchDeclarations(k).join(' ')} }`),
    `${attrSelector('[data-current-mark]')} { ${currentDerivedDeclarations().join(' ')} }`,
  ];
  return [
    ...r,
    ...d,
    ...m,
    ...f,
    ...c,
    `${attrSelector('[data-font]')} { font-family: var(--pm-font-sans); }`,
    '@media (prefers-reduced-motion: reduce) { :root:not([data-motion]) { --pm-motion-scale: 0.5; --pm-motion-moves: 0; } }',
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
    for (const [prop, value] of Object.entries(props ?? {})) if (value !== undefined && value !== null) out.push(`--pm-default-${comp}-${prop}: ${value};`);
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
