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
  const scales = {} as Record<Role, Scale>;
  scales.accent = generateScale(seed, opts);
  scales.secondary = generateScale(secondarySeed, opts);
  scales.neutral = generateScale(seed, {
    ...opts,
    neutral: true,
    ...(config.neutralChroma !== undefined ? { neutralChroma: config.neutralChroma } : {}),
  });
  for (const role of Object.keys(STATUS_SEEDS) as StatusRole[]) {
    const override = config.status?.[role];
    const base: Oklch = override
      ? toOklch(override)
      : { ...STATUS_SEEDS[role], h: harmonizeHue(STATUS_SEEDS[role].h, seed.h) };
    scales[role] = generateScale(base, opts);
  }

  for (const [key, value] of Object.entries(config.pins ?? {})) {
    const m = /^([a-z]+)-(\d{1,2})$/.exec(key);
    if (!m) continue;
    const scale = scales[m[1] as Role];
    const idx = Number(m[2]) - 1;
    if (scale && idx >= 0 && idx < 12) scale[idx] = gamutMap(toOklch(value));
  }

  return { mode, contrast, scales, semantic: semanticTokens(scales, mode, contrast === 'more') };
}

function semanticTokens(scales: Record<Role, Scale>, mode: Mode, more: boolean): Record<string, Oklch> {
  const dark = mode === 'dark';
  const n = scales.neutral;
  const t: Record<string, Oklch> = {};
  const s = (scale: Scale, step: number) => scale[step - 1] as Oklch;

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

  for (const role of ROLES) {
    const sc = scales[role];
    const { fg, solid } = onSolid(s(sc, 9), more ? 7.15 : 4.6);
    // A button needs a legible label. A progress fill must itself stand out on the track.
    const mark = solveLightness(solid, s(n, 5), more ? 4.6 : 3.1, dark ? 'lighter' : 'darker') ?? s(sc, 11);
    t[`${role}-mark`] = gamutMap(mark);
    const hover = solidHover(solid, fg);
    t[`${role}-solid`] = solid;
    t[`${role}-solid-hover`] = hover;
    t[`${role}-on-solid`] = fg;
    t[`${role}-soft`] = s(sc, 3);
    t[`${role}-soft-hover`] = s(sc, 4);
    t[`${role}-soft-active`] = s(sc, 5);
    t[`${role}-border`] = s(sc, 7);
    t[`${role}-border-strong`] = gamutMap(solveLightness(s(sc, 8), s(n, 4), more ? 4.6 : 3.1, dark ? 'lighter' : 'darker') ?? s(sc, 8));
    t[`${role}-text`] = s(sc, 11);
    t[`${role}-text-strong`] = s(sc, 12);
  }

  // Focus ring: must reach 3:1 against the canvas and surfaces.
  const canvas = t['bg-canvas'] as Oklch;
  const accent9 = t['accent-solid'] as Oklch;
  t['ring'] =
    contrastRatio(accent9, canvas) >= (more ? 4.6 : 3.1) && contrastRatio(accent9, t['bg-surface'] as Oklch) >= (more ? 4.6 : 3.1)
      ? accent9
      : s(scales.accent, 11);
  t['selection'] = { ...s(scales.accent, 5), alpha: 0.6 };
  return t;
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

const TEXT_PAIRS: [string, string][] = [
  ['fg', 'bg-canvas'],
  ['fg', 'bg-surface'],
  ['fg', 'bg-muted'],
  ['fg-muted', 'bg-canvas'],
  ['fg-muted', 'bg-surface'],
  // Muted labels on muted tracks (segmented controls, tab lists, table headers) and subtle panels (sidebars).
  ['fg-muted', 'bg-muted'],
  ['fg-muted', 'bg-hover'],
  ['fg-muted', 'bg-subtle'],
  ['fg-inverse', 'bg-inverse'],
];
const UI_PAIRS: [string, string][] = [
  ['border-strong', 'bg-canvas'],
  ['border-strong', 'bg-surface'],
  ['border-strong', 'bg-hover'],
  ['ring', 'bg-canvas'],
  ['ring', 'bg-surface'],
];

/** Audit every meaningful fg/bg pair of a palette against WCAG 2.x. */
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
  for (const [fg, bg] of TEXT_PAIRS) push(fg, bg, text, 'text');
  for (const [fg, bg] of UI_PAIRS) push(fg, bg, ui, 'ui');
  for (const role of ROLES) {
    push(`${role}-on-solid`, `${role}-solid`, text, 'text');
    push(`${role}-on-solid`, `${role}-solid-hover`, text, 'text');
    push(`${role}-text`, 'bg-canvas', text, 'text');
    push(`${role}-text`, 'bg-surface', text, 'text');
    push(`${role}-text`, `${role}-soft`, text, 'text');
    push(`${role}-text`, `${role}-soft-hover`, text, 'text');
    for (const bg of ['bg-surface', 'bg-canvas', 'bg-hover']) push(`${role}-border-strong`, bg, ui, 'ui');
    for (const bg of ['bg-surface', 'bg-canvas', 'bg-active']) push(`${role}-mark`, bg, ui, 'ui');
  }
  return out;
}
