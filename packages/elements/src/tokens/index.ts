/**
 * Tier-1 primitive tokens that do not depend on colour (space, radius, type, elevation, z, motion).
 * Colour primitives & semantics are generated per theme by @prismora/elements/theme + @prismora/elements/color.
 */

import { controlVar } from '../theme/params';
import { motionDeclarations } from '../motion/index';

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

/**
 * The radius scale as multiples of the base radius (`--pm-radius`, a style control, 8 px when not set). Every step is
 * worked out in CSS from it, so one number moves every corner evenly.
 */
export const radiusSteps: Record<string, number> = { xs: 0.25, sm: 0.5, md: 1, lg: 1.5, xl: 2, '2xl': 3 };

/** The scale in pixels at the default base radius (8 px). */
export const radiusBase: Record<string, number> = Object.fromEntries(Object.entries(radiusSteps).map(([k, v]) => [k, v * 8]));

/**
 * The radius roles: what each kind of part is rounded with, as a multiple of the base radius. Each ratio is a style
 * control (`--pm-radius-surface-ratio`, …); these are the defaults.
 * - `surface`: cards of every size, panels, accordions, call-to-action bands, code blocks, alerts, dialogs, drawers,
 *   popovers, menus, the command palette, table wrappers and media frames;
 * - `control`: buttons, fields, selects, tabs, segmented controls, search triggers, toggles, pagination, menu and list
 *   items (10 or more rounds them fully: pills);
 * - `chip`: keys, small tags, tooltips and inline code. Badges are pills by design.
 * A part inside another follows the outer radius less the space between them, never less than the control radius.
 */
export const RADIUS_ROLES = { surface: 2, control: 1, chip: 0.5 } as const;

/**
 * Older names of corner settings, each now a set of numbers (`radius: 'soft'` is `radius: { base: 12, control: 1 }`).
 * Every name sets both, so that it draws the same inside a page or a section with another one.
 * @deprecated Since 0.10: set `radius` to a number (the base radius in pixels) or `{ base, surface, control, chip }`.
 * `data-radius="<name>"` keeps working until 1.0.
 */
export const RADIUS_ALIASES = {
  none: { base: 0, control: 1 },
  sharp: { base: 4, control: 1 },
  rounded: { base: 8, control: 1 },
  soft: { base: 12, control: 1 },
  pill: { base: 8, control: 10 },
} as const satisfies Record<string, { base: number; control: number }>;
/** @deprecated Since 0.10, removed in 1.0: a name of `RADIUS_ALIASES`. Use a number. */
export type RadiusPreset = keyof typeof RADIUS_ALIASES;
/**
 * The factor each old corner setting multiplied the scale by.
 * @deprecated Since 0.10, removed in 1.0: corners are numbers (`RADIUS_ALIASES` for the old names).
 */
export const RADIUS_PRESETS = { none: 0, sharp: 0.5, rounded: 1, soft: 1.5, pill: 1 } as const;

/**
 * Older names of density settings, each now a number (`--pm-density`).
 * @deprecated Since 0.10, removed in 1.0: set `density` to a number (1 as designed). `data-density="<name>"` keeps working until then.
 */
export const DENSITY_PRESETS = { compact: 0.85, comfortable: 1, spacious: 1.18 } as const;
/** @deprecated Since 0.10, removed in 1.0: a name of `DENSITY_PRESETS`. Use a number. */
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

/** The steps of the type scale: how many times the ratio each is above the body size (md). */
export const TYPE_STEPS: Record<string, number> = { xs: -2, sm: -1, md: 0, lg: 1, xl: 2, '2xl': 3, '3xl': 4, '4xl': 5, '5xl': 6 };

/**
 * The size of each kind of heading, as a step of the type scale. One size per level: every page title (docs or app)
 * is `title`; `h2` is a heading in running text and `section` the larger heading of a page section's intro (they
 * share the weight, `--pm-font-weight-heading`); `h3` is never the body size; `label` is a heading that names a group
 * of links (a footer column, a navigation group); `hero` is the one larger headline.
 */
export const HEADING_STEPS = { hero: 8, section: 5, title: 4, h2: 3, h3: 1, h4: 0, label: -2 } as const;

/** Fluid type scale: min at `VIEWPORT.min`, max at `VIEWPORT.base` (the defaults, as numbers: `tunedDeclarations` writes the CSS). */
export function typeScale(ratio = 1.2, base = 1): TokenGroup {
  const out: TokenGroup = {};
  for (const [name, step] of Object.entries(TYPE_STEPS)) {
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

/** Line heights at the defaults: tight and snug from the heading line height, normal and relaxed from the body's. */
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

/** Letter spacing at the defaults: tight and tighter from the heading letter spacing, the others from the body's. */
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
  body?: 'sans' | 'serif' | undefined;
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
export const shadowVector = (name = 'shadow', angle = '0deg'): [x: string, y: string] => [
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

/** Control heights as multiples of the medium height (`--pm-control-height`, 2.5rem when not set). */
export const controlSteps: Record<string, number> = { xs: 0.6, sm: 0.8, md: 1, lg: 1.2, xl: 1.4 };
/** The control heights in rem at the defaults. */
export const controlHeight: Record<string, number> = Object.fromEntries(Object.entries(controlSteps).map(([k, v]) => [k, v * 2.5]));

/** Icon sizes as multiples of the small icon (`--pm-icon-base`, 1rem when not set): 16, 20 and 24 px, and the tile an icon sits on in a feature. */
export const ICON_STEPS = { sm: 1, md: 1.25, lg: 1.5, tile: 2.5 } as const;

export const blur: TokenGroup = { sm: '6px', md: '12px', lg: '20px', xl: '32px' };

/** Emit primitive (non-colour) tokens as CSS declarations (without selector): what no parameter changes. */
export function primitiveDeclarations(opts: { rootGrowth?: number; fontSans?: string; fontDisplay?: string; fontMono?: string; fontSerif?: string; fontBody?: 'sans' | 'serif' } = {}): string[] {
  const d: string[] = [];
  d.push('--pm-space-0: 0;', '--pm-space-px: 1px;');
  d.push('--pm-radius-full: 9999px;');
  for (const [k, v] of Object.entries(fontWeight)) d.push(`--pm-font-weight-${k}: ${v};`);
  d.push(`--pm-font-sans: ${opts.fontSans ?? fontFamily['sans']};`);
  d.push(`--pm-font-display: ${opts.fontDisplay ?? fontFamily['display']};`);
  d.push(`--pm-font-mono: ${opts.fontMono ?? fontFamily['mono']};`);
  d.push(`--pm-font-serif: ${opts.fontSerif ?? fontFamily['serif']};`);
  d.push(`--pm-font-body: var(--pm-font-${opts.fontBody ?? 'sans'});`);
  for (const [k, v] of Object.entries(measure)) d.push(`--pm-measure-${k}: ${v};`);
  for (const [k, v] of Object.entries(width)) d.push(`--pm-width-${k}: ${v};`);
  for (const [k, v] of Object.entries(fluidSpace)) d.push(`--pm-${k}: ${v};`);
  d.push(`--pm-root-size: ${rootSize(opts.rootGrowth)};`);
  d.push(...shadowDeclarations());
  for (const [k, v] of Object.entries(zIndex)) d.push(`--pm-z-${k}: ${v};`);
  for (const [k, v] of Object.entries(blur)) d.push(`--pm-blur-${k}: ${v};`);
  return d;
}

const num = (v: number) => `${Math.round(v * 10000) / 10000}`;

/** One step of the type scale, worked out in CSS from the text size and the ratio, fluid between the design widths. */
function typeStep(step: number): string {
  const size = `${controlVar('--pm-type-base')} * pow(${controlVar('--pm-type-ratio')}, ${step})`;
  // Small steps stay fixed; larger ones shrink up to 30% on small screens, growing back linearly up to VIEWPORT.base.
  const d = step <= 0 ? 0 : Math.min(0.06 * step, 0.3);
  if (!d) return `calc(${size} * 1rem)`;
  const span = rem(VIEWPORT.base) - rem(VIEWPORT.min);
  return `clamp(calc(${size} * ${num(1 - d)}rem), calc(${size} * (${num(1 - d)}rem + ${num(d)} * (100vw - ${num(rem(VIEWPORT.min))}rem) / ${num(span)})), calc(${size} * 1rem))`;
}

/**
 * Line heights and letter spacing from their parameters. A language with a tall script has a least line height, and one
 * whose letters join or stack is never spaced (`scriptsCss`).
 */
export function lineDeclarations(): string[] {
  const heading = controlVar('--pm-heading-leading');
  const body = controlVar('--pm-body-leading');
  const atLeast = (value: string, kind: 'heading' | 'body') => `max(${value}, var(--pm-${kind}-leading-min, 0))`;
  const ht = controlVar('--pm-heading-tracking');
  const bt = controlVar('--pm-body-tracking');
  const spaced = (value: string) => `var(--pm-script-tracking, ${value})`;
  return [
    `--pm-line-height-tight: ${atLeast(heading, 'heading')};`,
    `--pm-line-height-snug: ${atLeast(`${heading} + 0.15`, 'heading')};`,
    `--pm-line-height-normal: ${atLeast(body, 'body')};`,
    `--pm-line-height-relaxed: ${atLeast(`${body} + 0.15`, 'body')};`,
    `--pm-tracking-tighter: ${spaced(`calc(${ht} * 2)`)};`,
    `--pm-tracking-tight: ${spaced(ht)};`,
    `--pm-tracking-normal: ${spaced(bt)};`,
    ...(['wide', 'wider', 'widest'] as const).map((k) => `--pm-tracking-${k}: ${spaced(`calc(${bt} + ${tracking[k]})`)};`),
  ];
}

/**
 * What the letters of a script need: the least line height of a heading and of text, measured with the Noto fonts so
 * that the marks of one line stay clear of the next. Every other script fits the theme's own line heights.
 */
export const SCRIPTS: readonly { languages: readonly string[]; heading: number; body: number }[] = [
  {
    // Arabic, the scripts of India and Sri Lanka, Ethiopic, Thai and Lao, Thaana.
    languages: [
      ...['ar', 'fa', 'ps', 'ckb', 'sd', 'ug', 'azb', 'dv'],
      ...['hi', 'mr', 'ne', 'sa', 'mai', 'bho', 'kok', 'doi', 'bn', 'as', 'gu', 'pa', 'or', 'ta', 'te', 'kn', 'ml', 'si'],
      ...['am', 'ti', 'th', 'lo'],
    ],
    heading: 1.55,
    body: 1.65,
  },
  // Burmese, Shan, Mon, Khmer, Tibetan and Dzongkha: vowels and stacked consonants above and below.
  { languages: ['my', 'shn', 'mnw', 'km', 'bo', 'dz'], heading: 1.8, body: 2 },
  // Nastaliq: a word runs down from its first letter to its last.
  { languages: ['ur', 'pnb', 'ks', 'skr', 'pa-Arab'], heading: 2.3, body: 2.3 },
];

/**
 * The tokens worked out from the parameters (the style controls of the groups radius, space, typography, icon and
 * motion): the radius scale and roles, the spacing scale, control heights, the type scale and heading sizes, weights,
 * line heights, letter spacing, icon sizes and durations. Every value is a calc() of a parameter, never a value looked up
 * in a table, so a parameter set anywhere (a theme, a `style`, a visitor's tuning) moves every token built from it.
 * A custom property is worked out where it is declared: the theme declares these again wherever a parameter may be
 * set (a named theme, a surface, `data-tune`).
 */
export function tunedDeclarations(): string[] {
  const d: string[] = [];
  const r = controlVar('--pm-radius');
  for (const [k, v] of Object.entries(radiusSteps)) d.push(`--pm-radius-${k}: calc(${r} * ${v});`);
  d.push(
    `--pm-radius-surface: calc(${r} * ${controlVar('--pm-radius-surface-ratio')});`,
    `--pm-radius-control: calc(${r} * ${controlVar('--pm-radius-control-ratio')});`,
    `--pm-radius-chip: calc(${r} * ${controlVar('--pm-radius-chip-ratio')});`,
    // A small label of an app's own (Prismora's badges and counts take the chip corner): round at the default corners
    // (four chips is more than half its height), square with square corners, and in between in step with every other corner.
    `--pm-radius-pill: calc(${r} * ${controlVar('--pm-radius-chip-ratio')} * 4);`,
  );
  for (const [k, v] of Object.entries(space)) if (k !== '0' && k !== 'px') d.push(`--pm-space-${k}: calc(${v} * ${controlVar('--pm-spacing')});`);
  for (const k of Object.keys(TYPE_STEPS)) d.push(`--pm-font-size-${k}: ${typeStep(TYPE_STEPS[k] ?? 0)};`);
  for (const [k, step] of Object.entries(HEADING_STEPS)) {
    const named = Object.entries(TYPE_STEPS).find(([, s]) => s === step)?.[0];
    d.push(`--pm-font-size-${k}: ${named ? `var(--pm-font-size-${named})` : typeStep(step)};`);
  }
  d.push(`--pm-font-weight-heading: ${controlVar('--pm-heading-weight')};`);
  d.push(...lineDeclarations());
  // On touch screens (pointer: coarse) base.css sets --pm-touch-min / --pm-touch-min-sm so controls meet native
  // 44 px hit targets at every size; set them to 0px to opt out.
  for (const [k, v] of Object.entries(controlSteps))
    d.push(`--pm-control-height-${k}: max(calc(${controlVar('--pm-control-height')} * ${v} * var(--pm-density, 1)), var(${v < 1 ? '--pm-touch-min-sm' : '--pm-touch-min'}, 0px));`);
  for (const [k, v] of Object.entries(ICON_STEPS)) d.push(`--pm-icon-${k}: calc(${controlVar('--pm-icon-base')} * ${v});`);
  // The focus ring, drawn by one rule (base.css, and the recipes for where it sits elsewhere): its line, and the
  // offset that puts it inside a box (rows, cells and tabs in a list or a bar, where outside it would be cut off).
  d.push(`--pm-ring: ${controlVar('--pm-ring-width')} solid var(--pm-sf-ring, var(--pm-color-ring));`, `--pm-ring-inset: calc(-1 * ${controlVar('--pm-ring-width')});`);
  // The one heavier line: a check box's edge, a thumb's rim, a chosen tab's mark, an accent bar beside a quote.
  d.push(`--pm-border-width-strong: calc(${controlVar('--pm-border-width')} * 2);`);
  // The room a focus ring needs outside its box: a box that clips (scrolls) keeps this much inside its edges, so the
  // ring of what is at its edge is drawn whole.
  d.push(`--pm-ring-room: calc(${controlVar('--pm-ring-width')} + max(0px, ${controlVar('--pm-ring-offset')}));`);
  // The ground a ring brings along, as a shadow: what floats over a picture or over what scrolls has it under its ring.
  d.push('--pm-ring-band: 0 0 0 calc(var(--pm-ring-room) + 1px) var(--pm-sf-opaque);');
  d.push(...motionDeclarations());
  return d;
}
export { VERSION } from '../version';
