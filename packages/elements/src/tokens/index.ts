/**
 * Tier-1 primitive tokens that do not depend on colour (space, radius, type, elevation, z, motion).
 * Colour primitives & semantics are generated per theme by @prismora/elements/theme + @prismora/elements/color.
 */

export type TokenGroup = Record<string, string>;

/** 4px base grid. */
export const space: TokenGroup = {
  '0': '0',
  px: '1px',
  '0-5': '0.125rem',
  '1': '0.25rem',
  '1-5': '0.375rem',
  '2': '0.5rem',
  '2-5': '0.625rem',
  '3': '0.75rem',
  '4': '1rem',
  '5': '1.25rem',
  '6': '1.5rem',
  '8': '2rem',
  '10': '2.5rem',
  '12': '3rem',
  '16': '4rem',
  '20': '5rem',
  '24': '6rem',
};

/** Radius scale is multiplied by `--pm-radius-factor` (set by data-radius / theme). */
export const radiusBase: Record<string, number> = { xs: 2, sm: 4, md: 8, lg: 12, xl: 16, '2xl': 24 };

export const RADIUS_PRESETS = { none: 0, sharp: 0.5, rounded: 1, soft: 1.5, pill: 1 } as const;
export type RadiusPreset = keyof typeof RADIUS_PRESETS;

export const DENSITY_PRESETS = { compact: 0.85, comfortable: 1, spacious: 1.18 } as const;
export type Density = keyof typeof DENSITY_PRESETS;

/**
 * The screen widths (CSS px) the system is designed between. From `min` (a small phone) to `base` (a laptop) headings,
 * gutters and section spacing grow step by step; from `base` to `max` (a large desktop monitor) the whole system grows
 * evenly with the root size (`ROOT_GROWTH`), as if zoomed, so a big screen is not a small page in a wide margin.
 */
export const VIEWPORT = { min: 360, base: 1280, max: 1920 } as const;

/** How much the root size, and so everything in rem, grows from `VIEWPORT.base` to `VIEWPORT.max`. 1 turns it off. */
export const ROOT_GROWTH = 1.125;

const rem = (px: number) => px / 16;

/** The root font size: the browser's (the user's) size up to `VIEWPORT.base`, then growing to `growth` times it. */
export function rootSize(growth = ROOT_GROWTH): string {
  return fluid(1, growth, rem(VIEWPORT.base), rem(VIEWPORT.max));
}

/**
 * Layout widths. `page` is the one column a site or app lines up on (header, sections, content, footer); the others
 * are for narrower or wider content. Being in rem, they grow with the root size on large screens.
 */
export const width: TokenGroup = { form: '24rem', dialog: '26rem', narrow: '32rem', prose: '46rem', media: '72rem', page: '80rem', wide: '96rem' };

/** Space that grows with the screen: the gutter at the page's edges, the space around page sections and the hero. */
export const fluidSpace: TokenGroup = { gutter: fluid(1, 2), 'section-space': fluid(3, 5.5), 'section-space-sm': fluid(1.5, 2.5), 'hero-space': fluid(3, 6.5) };

/** Fluid type scale: min at `VIEWPORT.min`, max at `VIEWPORT.base`. */
export function typeScale(ratio = 1.2, base = 1): TokenGroup {
  const steps: Record<string, number> = { xs: -2, sm: -1, md: 0, lg: 1, xl: 2, '2xl': 3, '3xl': 4, '4xl': 5, '5xl': 6 };
  const out: TokenGroup = {};
  for (const [name, step] of Object.entries(steps)) {
    const max = base * ratio ** step;
    // Small steps stay fixed; larger ones shrink up to ~15% on small screens.
    const min = step <= 0 ? max : max * (1 - Math.min(0.06 * step, 0.3));
    out[name] = fluid(min, max);
  }
  return out;
}

function fluid(minRem: number, maxRem: number, minVw = rem(VIEWPORT.min), maxVw = rem(VIEWPORT.base)): string {
  const r = (v: number) => Math.round(v * 10000) / 10000;
  if (Math.abs(maxRem - minRem) < 0.001) return `${r(maxRem)}rem`;
  const slope = (maxRem - minRem) / (maxVw - minVw);
  const intercept = minRem - slope * minVw;
  return `clamp(${r(minRem)}rem, ${r(intercept)}rem + ${r(slope * 100)}vw, ${r(maxRem)}rem)`;
}

export const fontWeight: TokenGroup = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
};

export const lineHeight: TokenGroup = { tight: '1.15', snug: '1.3', normal: '1.5', relaxed: '1.65' };

/** System fallbacks: used as-is by the zero-download `system` pairing and appended to every web font. */
export const SYSTEM_STACKS = {
  sans: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  serif: "ui-serif, 'Iowan Old Style', 'Palatino Linotype', Georgia, Cambria, 'Times New Roman', serif",
  mono: "ui-monospace, 'SFMono-Regular', 'Cascadia Code', Menlo, Consolas, 'Liberation Mono', monospace",
  rounded: "ui-rounded, 'SF Pro Rounded', 'Hiragino Maru Gothic ProN', 'Arial Rounded MT Bold', system-ui, sans-serif",
} as const;

export const fontFamily: TokenGroup = {
  sans: `'Inter Variable', 'Inter', ${SYSTEM_STACKS.sans}`,
  display: `'Inter Variable', 'Inter', ${SYSTEM_STACKS.sans}`,
  serif: `'Source Serif 4 Variable', 'Source Serif 4', ${SYSTEM_STACKS.serif}`,
  mono: `'JetBrains Mono Variable', 'JetBrains Mono', ${SYSTEM_STACKS.mono}`,
};

/** Letter spacing. */
export const tracking: TokenGroup = { tighter: '-0.03em', tight: '-0.015em', normal: '0', wide: '0.025em', wider: '0.06em', widest: '0.12em' };

/** Comfortable line lengths for running text. */
export const measure: TokenGroup = { narrow: '45ch', normal: '65ch', wide: '80ch' };

export type FontRole = 'sans' | 'display' | 'serif' | 'mono';
/** A font pairing: one web-font family (or system stack) per role. `body` is the family of long-form reading text
 * (`.pm-prose`); UI controls always use the sans family. */
export interface FontPairing {
  label: string;
  description: string;
  /** Family name per role (null = system stack for that role). */
  families: Record<FontRole, string | null>;
  /** Role used for body text (editorial pairings read in serif). Default 'sans'. */
  body?: 'sans' | 'serif';
}

/**
 * Curated pairings, selected with `data-font="<id>"` on any element (or the theme's `typography.font`).
 * Fonts come from @prismora/fonts (self-hosted, OFL); until a font is loaded the system stack shows.
 */
export const FONT_PAIRINGS = {
  system: { label: 'System', description: 'The device\'s own UI fonts. Nothing to download.', families: { sans: null, display: null, serif: null, mono: null } },
  inter: { label: 'Inter', description: 'Neutral, highly legible UI sans (default).', families: { sans: 'Inter Variable', display: 'Inter Variable', serif: 'Source Serif 4 Variable', mono: 'JetBrains Mono Variable' } },
  figtree: { label: 'Figtree', description: 'Friendly geometric sans with clean numerals.', families: { sans: 'Figtree Variable', display: 'Figtree Variable', serif: 'Lora Variable', mono: 'JetBrains Mono Variable' } },
  jakarta: { label: 'Plus Jakarta', description: 'Modern product sans with a distinctive display.', families: { sans: 'Plus Jakarta Sans Variable', display: 'Plus Jakarta Sans Variable', serif: 'Source Serif 4 Variable', mono: 'Fira Code Variable' } },
  manrope: { label: 'Manrope', description: 'Semi-condensed, technical and compact.', families: { sans: 'Manrope Variable', display: 'Manrope Variable', serif: 'Source Serif 4 Variable', mono: 'JetBrains Mono Variable' } },
  grotesk: { label: 'Grotesk', description: 'Space Grotesk headings over DM Sans text.', families: { sans: 'DM Sans Variable', display: 'Space Grotesk Variable', serif: 'Lora Variable', mono: 'Fira Code Variable' } },
  friendly: { label: 'Friendly', description: 'Rounded Nunito for consumer and education apps.', families: { sans: 'Nunito Variable', display: 'Nunito Variable', serif: 'Lora Variable', mono: 'Fira Code Variable' } },
  editorial: { label: 'Editorial', description: 'Serif reading text with Fraunces headings and Inter UI.', body: 'serif', families: { sans: 'Inter Variable', display: 'Fraunces Variable', serif: 'Source Serif 4 Variable', mono: 'JetBrains Mono Variable' } },
} as const satisfies Record<string, FontPairing>;
export type FontPairingId = keyof typeof FONT_PAIRINGS;

/** CSS font-family value for a role of a pairing (web font first, then the system stack). */
export function fontStack(family: string | null, role: FontRole): string {
  const sys = role === 'serif' ? SYSTEM_STACKS.serif : role === 'mono' ? SYSTEM_STACKS.mono : SYSTEM_STACKS.sans;
  return family ? `'${family}', ${sys}` : sys;
}

/** Declarations that apply a pairing: --pm-font-sans/display/serif/mono and --pm-font-body. */
export function pairingDeclarations(id: FontPairingId): string[] {
  const p: FontPairing = FONT_PAIRINGS[id];
  const roles: FontRole[] = ['sans', 'display', 'serif', 'mono'];
  const d = roles.map((r) => `--pm-font-${r}: ${fontStack(p.families[r], r)};`);
  d.push(`--pm-font-body: var(--pm-font-${p.body ?? 'sans'});`);
  return d;
}

/**
 * Where shadows fall, as numbers every shadow multiplies its own sizes with. They are worked out from three style
 * controls, which are never declared by the system (each `var()` carries what applies when it is not set):
 * - `--pm-light-angle`: where the light comes from. 0deg is above (shadows fall straight down), 90deg is from the
 *   right, 315deg from the top left;
 * - `--pm-shadow-depth`: how far shadows reach (1 as designed, 0 none, 2 twice as far);
 * - `--pm-shadow-softness`: how much they blur (1 as designed, 0 a hard edge).
 *
 * A custom property is worked out on the element that declares it. So these, and everything built from them, are
 * declared again wherever a theme or a surface is set: a control changed there moves the shadows below it.
 */
export const shadowVector = (name = 'shadow', angle = '0deg'): string[] => [
  `--pm-${name}-x: calc((0 - sin(var(--pm-light-angle, ${angle}))) * var(--pm-shadow-depth, 1));`,
  `--pm-${name}-y: calc(cos(var(--pm-light-angle, ${angle})) * var(--pm-shadow-depth, 1));`,
];
export const SHADOW_BLUR = '--pm-shadow-blur: calc(var(--pm-shadow-depth, 1) * var(--pm-shadow-softness, 1));';

/**
 * One shadow: `reach` pixels away from the light, blurred by `blur`, in a colour (a full CSS value). `reach` may be
 * negative (towards the light), `spread` follows the depth, and `vector` names the numbers above (`shadow`, or a
 * surface's own).
 */
export function shadowLayer(reach: number, blur: number, color: string, opts: { spread?: number; inset?: boolean; vector?: string } = {}): string {
  const v = opts.vector ?? 'shadow';
  const spread = opts.spread ? ` calc(var(--pm-shadow-depth, 1)*${opts.spread}px)` : '';
  return `${opts.inset ? 'inset ' : ''}calc(var(--pm-${v}-x)*${reach}px) calc(var(--pm-${v}-y)*${reach}px) calc(var(--pm-shadow-blur)*${blur}px)${spread} ${color}`;
}

const soft = 'var(--pm-shadow-color-soft)';
const mid = 'var(--pm-shadow-color)';
const strong = 'var(--pm-shadow-color-strong)';
const layers = (...list: [reach: number, blur: number, color: string, spread?: number][]) =>
  list.map(([reach, blur, color, spread]) => shadowLayer(reach, blur, color, spread ? { spread } : {})).join(', ');

/** Layered shadows. The colour comes from `--pm-shadow-color` (theme-aware), the geometry from the numbers above. */
export const elevation: TokenGroup = {
  '0': 'none',
  '1': layers([1, 2, soft], [1, 1, soft]),
  '2': layers([1, 2, soft], [4, 8, soft, -2], [2, 4, soft]),
  '3': layers([2, 4, soft], [8, 16, mid, -4], [4, 8, soft]),
  '4': layers([4, 8, soft], [16, 32, mid, -8], [8, 16, soft]),
  '5': layers([8, 16, soft], [32, 64, strong, -12], [16, 32, soft]),
};

/** The shadow numbers and every elevation: what has to be declared again where a style control may change. */
export const shadowDeclarations = (): string[] => [
  ...shadowVector(),
  SHADOW_BLUR,
  ...Object.entries(elevation).map(([k, v]) => `--pm-elevation-${k}: ${v};`),
];

export const zIndex: TokenGroup = {
  base: '0',
  raised: '1',
  sticky: '100',
  overlay: '1000',
  toast: '1100',
};

export const breakpoints: TokenGroup = { sm: '40rem', md: '48rem', lg: '64rem', xl: '80rem', '2xl': '96rem' };

export const controlHeight: Record<string, number> = { xs: 1.5, sm: 2, md: 2.5, lg: 3, xl: 3.5 };

export const blur: TokenGroup = { sm: '6px', md: '12px', lg: '20px', xl: '32px' };

/** Emit primitive (non-colour) tokens as CSS declarations (without selector). */
export function primitiveDeclarations(opts: { typeRatio?: number; rootGrowth?: number; fontSans?: string; fontDisplay?: string; fontMono?: string; fontSerif?: string; fontBody?: 'sans' | 'serif' } = {}): string[] {
  const d: string[] = [];
  for (const [k, v] of Object.entries(space)) d.push(`--pm-space-${k}: ${v};`);
  for (const [k, v] of Object.entries(radiusBase))
    d.push(`--pm-radius-${k}: calc(${v}px * var(--pm-radius-factor, 1));`);
  d.push('--pm-radius-full: 9999px;');
  for (const [k, v] of Object.entries(typeScale(opts.typeRatio))) d.push(`--pm-font-size-${k}: ${v};`);
  for (const [k, v] of Object.entries(fontWeight)) d.push(`--pm-font-weight-${k}: ${v};`);
  for (const [k, v] of Object.entries(lineHeight)) d.push(`--pm-line-height-${k}: ${v};`);
  d.push(`--pm-font-sans: ${opts.fontSans ?? fontFamily.sans};`);
  d.push(`--pm-font-display: ${opts.fontDisplay ?? fontFamily.display};`);
  d.push(`--pm-font-mono: ${opts.fontMono ?? fontFamily.mono};`);
  d.push(`--pm-font-serif: ${opts.fontSerif ?? fontFamily.serif};`);
  d.push(`--pm-font-body: var(--pm-font-${opts.fontBody ?? 'sans'});`);
  for (const [k, v] of Object.entries(tracking)) d.push(`--pm-tracking-${k}: ${v};`);
  for (const [k, v] of Object.entries(measure)) d.push(`--pm-measure-${k}: ${v};`);
  for (const [k, v] of Object.entries(width)) d.push(`--pm-width-${k}: ${v};`);
  for (const [k, v] of Object.entries(fluidSpace)) d.push(`--pm-${k}: ${v};`);
  d.push(`--pm-root-size: ${rootSize(opts.rootGrowth)};`);
  d.push(...shadowDeclarations());
  for (const [k, v] of Object.entries(zIndex)) d.push(`--pm-z-${k}: ${v};`);
  for (const [k, v] of Object.entries(blur)) d.push(`--pm-blur-${k}: ${v};`);
  // On touch screens (pointer: coarse) base.css sets --pm-touch-min / --pm-touch-min-sm so controls meet native
  // 44 px (md+) / 36 px (xs, sm) hit targets; set them to 0px to opt out.
  for (const [k, v] of Object.entries(controlHeight))
    d.push(`--pm-control-height-${k}: max(calc(${v}rem * var(--pm-density, 1)), var(${v < 2.5 ? '--pm-touch-min-sm' : '--pm-touch-min'}, 0px));`);
  return d;
}
export { VERSION } from '../version';
