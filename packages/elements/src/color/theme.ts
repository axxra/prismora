import { apcaContrast, contrastRatio, solveLightness } from './contrast';
import { type Oklch, gamutMap } from './convert';
import { parseColor, toHex, toOklchString } from './format';
import {
  HARMONY_OFFSETS,
  type Harmony,
  type Mode,
  ROLES,
  type Role,
  STATUS_SEEDS,
  type Scale,
  type StatusRole,
  generateScale,
  harmonizeHue,
  normHue,
  onSolid,
} from './palette';

export type ColorInput = string | Oklch;

export interface PaletteConfig {
  /** Brand / accent seed colour. */
  seed: ColorInput;
  /** Optional explicit secondary seed; otherwise derived from `harmony`. */
  secondary?: ColorInput | undefined;
  harmony?: Harmony | undefined;
  /** Base mode the palette is tuned for. */
  mode: Mode;
  contrast?: 'normal' | 'more' | undefined;
  /** Chroma of the neutral (tinted gray) scale. 0 = pure gray. */
  neutralChroma?: number | undefined;
  /** Seed overrides for status roles. */
  status?: Partial<Record<StatusRole, ColorInput>> | undefined;
  /** Pin individual steps, e.g. `{ 'accent-9': '#7c5cff' }`. */
  pins?: Record<string, ColorInput> | undefined;
}

export interface Palette {
  contrast?: 'normal' | 'more';
  mode: Mode;
  scales: Record<Role, Scale>;
  /** Semantic colour tokens (names without the `--pm-color-` prefix). */
  semantic: Record<string, Oklch>;
}

const toOklch = (c: ColorInput): Oklch => (typeof c === 'string' ? parseColor(c) : c);

export function generatePalette(config: PaletteConfig): Palette {
  const { mode, contrast = 'normal', harmony = 'analogous' } = config;
  const seed = toOklch(config.seed);
  const secondarySeed = config.secondary
    ? toOklch(config.secondary)
    : { ...seed, h: normHue(seed.h + HARMONY_OFFSETS[harmony]) };

  const opts = { mode, contrast } as const;
  const status = (role: StatusRole): Scale => {
    const override = config.status?.[role];
    const base: Oklch = override
      ? toOklch(override)
      : { ...STATUS_SEEDS[role], h: harmonizeHue(STATUS_SEEDS[role].h, seed.h) };
    return generateScale(base, opts);
  };
  const scales: Record<Role, Scale> = {
    accent: generateScale(seed, opts),
    secondary: generateScale(secondarySeed, opts),
    neutral: generateScale(seed, {
      ...opts,
      neutral: true,
      ...(config.neutralChroma !== undefined ? { neutralChroma: config.neutralChroma } : {}),
    }),
    success: status('success'),
    warning: status('warning'),
    danger: status('danger'),
    info: status('info'),
  };

  /** The steps that the app wrote itself. */
  const written = new Set<Oklch>();
  for (const [key, value] of Object.entries(config.pins ?? {})) {
    const m = /^([a-z]+)-(\d{1,2})$/.exec(key);
    if (!m) continue;
    const role = ROLES.find((r) => r === m[1]);
    const idx = Number(m[2]) - 1;
    if (role && idx >= 0 && idx < 12) written.add(scales[role][idx] = gamutMap(toOklch(value)));
  }

  return { mode, contrast, scales, semantic: semanticTokens(scales, mode, contrast === 'more', written) };
}

/** Where each step stands in a scale: people count them from 1. */
const INDEX = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 7, 9: 8, 10: 9, 11: 10, 12: 11 } as const;

function semanticTokens(scales: Record<Role, Scale>, mode: Mode, more: boolean, written: ReadonlySet<Oklch>): Record<string, Oklch> {
  const dark = mode === 'dark';
  const n = scales.neutral;
  const t: Record<string, Oklch> = {};
  const s = (scale: Scale, step: keyof typeof INDEX): Oklch => scale[INDEX[step]];

  // Global surfaces & text
  t['bg-canvas'] = dark ? s(n, 1) : s(n, 2);
  t['bg-surface'] = dark ? s(n, 2) : { l: 1, c: 0, h: 0 };
  t['bg-raised'] = dark ? s(n, 3) : { l: 1, c: 0, h: 0 };
  t['bg-subtle'] = dark ? s(n, 2) : s(n, 1);
  t['bg-muted'] = s(n, 3);
  t['bg-hover'] = s(n, 4);
  t['bg-active'] = s(n, 5);
  t['bg-inverse'] = s(n, 12);
  t['fg'] = s(n, 12);
  t['fg-muted'] = s(n, 11);
  t['fg-inverse'] = s(n, 1);
  t['fg-disabled'] = s(n, 8);
  t['border'] = s(n, 6);
  t['border-subtle'] = s(n, 5);
  t['border-strong'] = s(n, 8);
  t['overlay'] = { l: 0.12, c: 0.02, h: s(n, 9).h, alpha: dark ? 0.7 : 0.45 };

  let accent = s(scales.accent, 9);
  for (const role of ROLES) {
    const sc = scales[role];
    const { fg, solid } = onSolid(s(sc, 9), more ? 7.15 : 4.6);
    // A button needs a legible label. A progress fill must itself stand out on the track, by 3:1 on every surface: in the
    // grooves of neumorphic it has a tenth less than on the plain track it is worked out on, in dark mode a fifth less.
    const mark = solveLightness(solid, s(n, 5), more ? 4.6 : dark ? 3.8 : 3.5, dark ? 'lighter' : 'darker') ?? s(sc, 11);
    t[`${role}-mark`] = gamutMap(mark);
    if (role === 'accent') accent = solid;
    const hover = solidHover(solid, fg);
    t[`${role}-solid`] = solid;
    t[`${role}-solid-hover`] = hover;
    t[`${role}-on-solid`] = fg;
    t[`${role}-soft`] = s(sc, 3);
    t[`${role}-soft-hover`] = s(sc, 4);
    t[`${role}-soft-active`] = s(sc, 5);
    t[`${role}-border`] = s(sc, 7);
    // The scale is solved on its own tints. Edges and text also stand on the neutral ones, a pressed row's at last.
    t[`${role}-border-strong`] = moved(s(sc, 8), [s(n, 5)], more ? 4.6 : 3.1, mode);
    // A text step that the app wrote stays as it is written: the checker names the grounds it is hard to read on.
    const text = s(sc, 11);
    t[`${role}-text`] = written.has(text) ? text : moved(text, [s(n, 5)], more ? 7.15 : 4.65, mode);
    t[`${role}-text-strong`] = s(sc, 12);
  }

  // Focus ring: 3:1 on every ground a control can stand on. The brand's own colour where the page and a card allow it,
  // moved as far as a selected or pressed row asks for; else the text step.
  const least = more ? 4.6 : 3.1;
  const own = [t['bg-canvas'], t['bg-surface']].every((ground) => ground && contrastRatio(accent, ground) >= least);
  t['ring'] = own ? moved(accent, [s(n, 4), s(n, 5), ...ROLES.map((role) => s(scales[role], 3))], least, mode) : s(scales.accent, 11);
  t['selection'] = { ...s(scales.accent, 5), alpha: 0.6 };
  return t;
}

/** A colour as it is where it reaches the contrast on each ground, else a little darker (light mode) or lighter (dark). */
function moved(colour: Oklch, grounds: Oklch[], target: number, mode: Mode): Oklch {
  return gamutMap(grounds.reduce((at, ground) => solveLightness(at, ground, target, mode === 'dark' ? 'lighter' : 'darker') ?? at, colour));
}

/**
 * Hover fill: step away from the foreground so the on-solid text keeps (and gains) contrast.
 * White text → darker hover; dark text → lighter hover.
 */
function solidHover(solid: Oklch, fg: Oklch): Oklch {
  const delta = fg.l > solid.l ? -0.05 : 0.05;
  return gamutMap({ ...solid, l: Math.min(0.97, Math.max(0.05, solid.l + delta)) });
}

/* ------------------------------------------------------------------ */
/* Contrast audit                                                      */
/* ------------------------------------------------------------------ */

export interface ContrastCheck {
  fg: string;
  bg: string;
  ratio: number;
  apca: number;
  required: number;
  pass: boolean;
  kind: 'text' | 'ui';
}

/** What text and controls stand on: the page, a card, a side panel, a track, a row under the pointer and a pressed one. */
const PLAIN = ['bg-canvas', 'bg-surface', 'bg-subtle', 'bg-muted', 'bg-hover', 'bg-active'] as const;
type Pairs = readonly (readonly [fg: string, bg: string])[];
const on = (fg: string, ...grounds: string[]): Pairs => grounds.map((bg) => [fg, bg] as const);

/**
 * Every text colour with the grounds the stylesheets draw it on. `*` is each role: in both names the same one, in the
 * ground alone every one. A pair that a stylesheet draws and this list lacks fails packages/elements/test/css/colours.test.ts.
 */
export const TEXT_PAIRS: Pairs = [
  ...on('fg', ...PLAIN, '*-soft'),
  ...on('fg-muted', ...PLAIN, '*-soft'),
  ...on('fg-inverse', 'bg-inverse'),
  ...on('*-on-solid', '*-solid', '*-solid-hover'),
  ...on('*-text', ...PLAIN, '*-soft', '*-soft-hover', '*-soft-active'),
  ...on('*-text-strong', 'bg-canvas', 'bg-surface', '*-soft'),
];
/** The same for what is seen by its line or shape: edges of controls, marks and the focus ring. */
export const UI_PAIRS: Pairs = [
  ...on('border-strong', ...PLAIN, '*-soft'),
  ...on('ring', ...PLAIN, '*-soft', '*-soft-hover'),
  ...on('*-border-strong', ...PLAIN),
  ...on('*-mark', ...PLAIN),
];
/** A pair for each role it stands for. */
const forRoles = ([fg, bg]: Pairs[number]) => (/\*/.test(fg + bg) ? ROLES.map((role) => [fg.replaceAll('*', role), bg.replaceAll('*', role)] as const) : [[fg, bg] as const]);

/** Audit every pair of a palette that Prismora draws against WCAG 2.x. */
export function auditPalette(p: Palette): ContrastCheck[] {
  const out: ContrastCheck[] = [];
  // Test the colours people actually see after both CSS and sRGB channel rounding.
  const t = Object.fromEntries(Object.entries(p.semantic).map(([key, c]) =>
    [key, parseColor(toHex(parseColor(toOklchString(c))))]));
  const text = p.contrast === 'more' ? 7 : 4.5;
  const ui = p.contrast === 'more' ? 4.5 : 3;
  const push = (fg: string, bg: string, required: number, kind: 'text' | 'ui') => {
    const a = t[fg];
    const b = t[bg];
    if (!a || !b) return;
    const ratio = contrastRatio(a, b);
    out.push({ fg, bg, ratio, apca: apcaContrast(a, b), required, pass: ratio >= required, kind });
  };
  for (const [fg, bg] of TEXT_PAIRS.flatMap(forRoles)) push(fg, bg, text, 'text');
  for (const [fg, bg] of UI_PAIRS.flatMap(forRoles)) push(fg, bg, ui, 'ui');
  return out;
}
