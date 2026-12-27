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
import { DENSITY_PRESETS, FONT_PAIRINGS, type FontPairing, type FontPairingId, RADIUS_ALIASES, fontStack, lineDeclarations, lineHeight, pairingDeclarations, primitiveDeclarations, rootSize, SCRIPTS, shadowDeclarations, tunedDeclarations } from '../tokens/index';
import { DEFAULT_THEME, type MotionLevel, type NamedTheme, type PaletteOptions, type ThemeConfig, type Typography } from './config';
import { STYLE_COLORS, STYLE_CONTROLS, type StyleGroup, type StyleOptions, type TuningOptions, controlValue } from './controls';
import { CURRENT_MARK_NAMES, currentColorDeclarations, currentDerivedDeclarations, currentMarkDeclarations, currentSwitchDeclarations, currentWidthDeclarations } from './current';
import { commentText, themeAttribute } from './names';
import { type Surface, shadowColorDeclarations, surfaceDeclarations, surfacesCss } from './surfaces';
import { isNumber, parseThemeConfig } from './validate';
import { toneColorDeclarations } from './tone';
export { TONE_KEYS, toneColorDeclarations } from './tone';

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

/**
 * `--pm-tone-*` declarations pointing at a colour role. `written`: a tone set on the element or an area (data-tone), not
 * the page's default. The quiet colours (`--pm-tone-quiet`, and its fills `-hover` and `-active`) are what the quietest
 * action (a ghost button) is drawn in: the page's text unless a tone is written, then that tone. The accent is for
 * solid, soft and link actions; a toolbar of ghost buttons does not compete with them.
 */
export function toneDeclarations(role = 'accent', written = false): string[] {
  return [...toneColorDeclarations(role), ...toneDerivedDeclarations(written)];
}

/**
 * What is worked out from the tone where it is declared, the same for every role: the quiet colours and the current
 * item's colours. A sheet that declares several tones writes them once, for all of them (`[data-tone]`).
 */
export function toneDerivedDeclarations(written = false): string[] {
  return [
    `--pm-tone-quiet: ${written ? 'var(--pm-tone-text)' : 'var(--pm-color-fg)'};`,
    `--pm-tone-quiet-hover: ${written ? 'var(--pm-tone-soft)' : 'var(--pm-sf-hover)'};`,
    `--pm-tone-quiet-active: ${written ? 'var(--pm-tone-soft-hover)' : 'var(--pm-sf-active)'};`,
    ...currentColorDeclarations(),
  ];
}

/** Resolve the root theme and every named theme into light & dark palettes. */
export function resolveThemes(input: ThemeConfig): ResolvedTheme[] {
  const config = parseThemeConfig(input);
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
    // A named brand has its own palette. Shared contrast and harmony preferences still apply.
    const independent = t.seed !== undefined;
    const base = { ...(independent ? { harmony: root.harmony, contrast: root.contrast, neutralChroma: root.neutralChroma } : root), ...pickPalette(t) };
    out.push({
      name,
      scheme: t.scheme ?? 'both',
      light: paletteFor(base, 'light', independent ? t.light : { ...config.light, ...t.light }),
      dark: paletteFor(base, 'dark', independent ? t.dark : { ...config.dark, ...t.dark }),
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
  // A theme for dark mode alone has the light colours as well: paper is white (printCss).
  const d = colorPairs(t).map(([name, l, dk]) => (t.scheme === 'light' || l === dk ? `${name}: ${l};` : `${name}: light-dark(${l}, ${dk});`));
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
 * `[x], :root[x]`: on <html> this beats the core stylesheet's `:root` defaults whatever the load order
 * (theme CSS is often inlined in <head> before the linked core CSS); on other elements it is a plain scope.
 */
export const attrSelector = (attr: string) => `${attr}, :root${attr}`;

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
  input = parseThemeConfig(input);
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
    ...currentSwitchDeclarations(config.currentMark),
    ...currentColorDeclarations(),
    ...colorDeclarations(root),
    // After the palette: a surface may need a colour of its own (muted text on glass).
    `--pm-surface: ${config.surface ?? 'flat'};`,
    ...surfaceDeclarations(config.surface ?? 'flat'),
    // After both: a shadow colour from the config replaces the one worked out from the palette.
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
  const scope = (t: ResolvedTheme) => attrSelector(themeAttribute(t.name));
  const formulas = (sf: Surface) => [...shadowDeclarations(), `--pm-surface: ${sf};`, ...surfaceDeclarations(sf)];
  for (const t of named) {
    const sf = surfaceOf(t);
    const selectors = groups.get(sf) ?? [];
    selectors.push(scope(t));
    groups.set(sf, selectors);
  }
  for (const t of named) {
    // A theme made for one scheme has no colours for the other: its scheme wins over a mode set on the same element,
    // in whatever order stylesheets come (the attribute twice is one step more specific than [data-mode]). The second
    // declaration tells a script (theme-options.ts, fixedMode) that no mode changes this one.
    if (t.scheme !== 'both') blocks.push(`${attrSelector(`${themeAttribute(t.name)}[data-theme]`)} { color-scheme: ${t.scheme}; --pm-scheme: ${t.scheme}; }`);
    const sf = surfaceOf(t);
    const set: NamedTheme = input.themes?.[t.name] ?? {};
    const own = [
      ...colorDeclarations(t),
      ...styleDeclarations({ ...set, ...tuningOptions(set) }),
      ...fontDeclarations(set.typography, typo),
      ...(set.currentMark ? currentMarkDeclarations(set.currentMark) : []),
      ...componentDefaultDeclarations(set),
    ];
    if (groups.get(sf)?.length === 1) own.push(...formulas(sf));
    blocks.push(`${scope(t)} {\n  ${own.join('\n  ')}\n}`);
  }
  for (const [sf, selectors] of groups) {
    if (selectors.length > 1) blocks.push(`${selectors.join(', ')} {\n  ${formulas(sf).join('\n  ')}\n}`);
  }

  // Share the formulas across the root and scopes that can override their inputs.
  blocks.push(`${selector}, ${TUNED_SCOPES} {\n  ${[...tunedDeclarations(), ...currentWidthDeclarations()].join('\n  ')}\n}`);

  if (selector === ':root') blocks.push(scriptsCss());

  if (includeSurfaces) {
    const fixed = named.filter((t) => input.themes?.[t.name]?.surface).map((t) => t.name);
    blocks.push(surfacesCss(fixed, named.length > fixed.length));
    blocks.push(presetAttributesCss());
  }

  blocks.push(forcedColorsCss(), printCss(selector));

  const body = blocks.join('\n\n');
  const header = `/* Prismora theme: ${commentText(config.name ?? 'custom')} — generated by @prismora/elements/theme. Do not edit by hand. */`;
  return layer ? `${header}\n@layer pm.themes {\n${indent(body)}\n}\n` : `${header}\n${body}\n`;
}

/** Theme-level pairing (`typography.font`) as primitive options; explicit sans/display/serif/mono still win. */
function pairingOptions(id: FontPairingId | undefined) {
  if (!id) return {};
  const p: FontPairing = FONT_PAIRINGS[id];
  const f = p.families;
  return { fontSans: fontStack(f.sans, 'sans'), fontDisplay: fontStack(f.display, 'sans'), fontSerif: fontStack(f.serif, 'serif'), fontMono: fontStack(f.mono, 'mono'), fontBody: p.body ?? 'sans' };
}

/** The family of long reading text: the config's choice, else its pairing's. */
const readingRole = (t: Typography = {}, otherwise: 'sans' | 'serif' = 'sans'): 'sans' | 'serif' => {
  const pairing: FontPairing | undefined = t.font && FONT_PAIRINGS[t.font];
  return t.body ?? (pairing ? pairing.body ?? 'sans' : otherwise);
};

/**
 * The fonts a named theme changes. Text has the family that the page set on `<html>`, so where the theme has another
 * one its element sets that. `growth` is the page's font size: it follows when the theme is on `<html>`.
 */
function fontDeclarations(set: Typography = {}, page?: Typography): string[] {
  const pairing: FontPairing | undefined = set.font && FONT_PAIRINGS[set.font];
  const out = (['sans', 'display', 'serif', 'mono'] as const).flatMap((role) => {
    const family = set[role] ?? (pairing && fontStack(pairing.families[role], role));
    return family === undefined ? [] : [`--pm-font-${role}: ${family};`];
  });
  const sans = !!pairing || set.sans !== undefined;
  // A custom property is worked out where it is declared: the page's reads the page's families.
  if (sans || set.serif !== undefined || set.body) out.push(`--pm-font-body: var(--pm-font-${readingRole(set, readingRole(page))});`);
  if (sans) out.push('font-family: var(--pm-font-sans);');
  if (set.growth !== undefined) out.push(`--pm-root-size: ${rootSize(set.growth)};`);
  return out;
}

/**
 * Line heights and letter spacing for the languages whose script needs them (`SCRIPTS`), on the page or on an element
 * that says its language. One language per `:lang()`: Chrome ignores a list in it. Without specificity, so that any rule
 * of an app wins. A field or a toggle is one line in a box of a fixed height: its line stays as high as elsewhere. An element in another language inside goes back to the theme's own; so does a romanized one (`hi-Latn`).
 */
function scriptsCss(): string {
  const any = (languages: readonly string[]) => `:where(${languages.map((l) => `:lang(${l})`).join(', ')})`;
  const all = any(SCRIPTS.flatMap((s) => s.languages));
  const none = ['--pm-heading-leading-min: initial;', '--pm-body-leading-min: initial;', '--pm-script-tracking: initial;', '--pm-control-leading: initial;'];
  return [
    `:where([lang])${all}, ${all} :where([lang]) {
  ${[...none, ...lineDeclarations()].join('\n  ')}
}
/* The line height of text is inherited as a number: a part in another language takes its own. */
:where(main, article, section, aside, blockquote, p):where([lang])${all}, ${all} :where(main, article, section, aside, blockquote, p):where([lang]) {
  line-height: var(--pm-line-height-normal); letter-spacing: var(--pm-tracking-normal);
}`,
    ...SCRIPTS.map((s) => `:where(:root, [lang])${any(s.languages)} { --pm-heading-leading-min: ${s.heading}; --pm-body-leading-min: ${s.body}; --pm-script-tracking: 0em; --pm-control-leading: ${lineHeight.normal}; }`),
    `:where([lang*="-Latn" i]) { ${none.join(' ')} }`,
  ].join('\n');
}

/**
 * Where a parameter may be set below the root and the tokens built from it are worked out again: a named theme, a
 * surface, `data-tune` (any element whose `style` sets parameters) and the older preset attributes.
 */
export const TUNED_SCOPES = '[data-theme], [data-surface], [data-tune], [data-radius], [data-density], [data-motion]';

/**
 * A config's parameters, with the older names read as the numbers they stand for: `radius: 'soft'` is
 * `{ base: 12, control: 1 }`, `radius: 12` is `{ base: 12 }`, `density: 'compact'` is `{ density: 0.85 }`,
 * `motion: 'reduced'` is `{ speed: 0.5 }`.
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

/**
 * Paper is white, and a browser leaves the grounds out unless the person asks for them: whatever the screen shows, a page
 * is printed in its light colours. It wins over the scheme of a mode and of a theme (:not(#_) is one step above both).
 * A theme for one part of a page leaves the page itself alone.
 */
function printCss(selector: string): string {
  const page = selector === ':root' || selector === ':host' ? ':root, ' : '';
  return `@media print { :is(${page}[data-mode], [data-theme]):not(#_) { color-scheme: light; } }`;
}

function componentDefaultDeclarations(config: Pick<ThemeConfig, 'components'>): string[] {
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
