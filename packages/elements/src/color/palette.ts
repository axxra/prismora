import { contrastRatio, solveLightness } from './contrast';
import { type Oklch, gamutMap } from './convert';
import { parseColor } from './format';
import { type Steps, steps } from './tuples';

export type Mode = 'light' | 'dark';
/** 12 steps, index 0 = step 1. */
export type Scale = [Oklch, Oklch, Oklch, Oklch, Oklch, Oklch, Oklch, Oklch, Oklch, Oklch, Oklch, Oklch];

export interface ScaleOptions {
  mode: Mode;
  /** Increase text/border contrast targets (for `prefers-contrast: more` / high-contrast themes). */
  contrast?: 'normal' | 'more' | undefined;
  /** For neutral scales: constant low chroma instead of seed-relative chroma. */
  neutral?: boolean | undefined;
  neutralChroma?: number | undefined;
}

/**
 * Step roles (Radix-style):
 *  1-2 app/subtle backgrounds · 3-5 interactive component bgs (normal/hover/active)
 *  6-8 borders (subtle/normal/strong — 8 meets 3:1 vs 1-5) · 9-10 solid fills (normal/hover)
 *  11 low-contrast text (≥4.5:1 vs 1-5) · 12 high-contrast text (≥7:1 normal, ≥10:1 'more')
 */
/** Each step's lightness and its share of the seed's chroma. The solid steps (9, 10) take their lightness from the seed. */
const STEPS: Record<Mode, Steps<readonly [lightness: number, chroma: number]>> = {
  light: [[0.993, 0.06], [0.979, 0.12], [0.954, 0.25], [0.93, 0.34], [0.905, 0.44], [0.872, 0.52], [0.825, 0.62], [0.74, 0.78], [0, 1], [0, 1], [0.5, 0.9], [0.29, 0.42]],
  dark: [[0.165, 0.12], [0.195, 0.17], [0.245, 0.32], [0.283, 0.42], [0.318, 0.5], [0.362, 0.56], [0.425, 0.64], [0.53, 0.78], [0, 1], [0, 1], [0.8, 0.75], [0.94, 0.3]],
};

/** How much colour the greys carry when `neutralChroma` is not set. */
export const NEUTRAL_CHROMA = { light: 0.011, dark: 0.014 } as const;

/** Generate a 12-step perceptual scale from a seed colour. */
export function generateScale(seedInput: Oklch | string, opts: ScaleOptions): Scale {
  const seed = typeof seedInput === 'string' ? parseColor(seedInput) : seedInput;
  const { mode, contrast = 'normal', neutral = false } = opts;
  const dark = mode === 'dark';
  const h = seed.h;
  const nc = opts.neutralChroma ?? NEUTRAL_CHROMA[mode];

  // Solid (step 9): the seed itself for accents, clamped into a usable band per mode.
  const solidL = neutral
    ? dark
      ? 0.62
      : 0.56
    : dark
      ? clamp(seed.l, 0.55, 0.82)
      : clamp(seed.l, 0.42, 0.88);
  // Hover: move away from the background so it reads as "more".
  const hoverL = dark ? solidL + 0.045 : solidL > 0.75 ? solidL - 0.035 : solidL - 0.045;
  const scale: Scale = steps(STEPS[mode], ([lightness, k], i) => ({
    l: i === 8 ? solidL : i === 9 ? hoverL : lightness,
    c: clamp(neutral ? nc * (i >= 8 ? 1.25 : 1) : seed.c * k, 0, 1),
    h,
  }));

  const bg = gamutMap(scale[1]);
  const canvas = gamutMap(scale[0]);

  const hover = gamutMap(scale[3]);
  const pressed = gamutMap(scale[4]);
  // Leave headroom for CSS precision and byte rounding on 8-bit displays.
  // Step 8: strong border must meet 3:1 (WCAG 1.4.11) against every background, a pressed row's too.
  scale[7] = ensure(scale[7], [canvas, bg, hover, pressed], contrast === 'more' ? 4.6 : 3.1, dark);
  // Step 11: muted text ≥ 4.5:1 (≥ 7 for 'more') against steps 1–5.
  const s3 = gamutMap(scale[2]);
  scale[10] = ensure(scale[10], [canvas, bg, s3, hover, pressed], contrast === 'more' ? 7.15 : 4.65, dark);
  // Step 12: body text ≥ 7:1 (≥ 10 for 'more').
  scale[11] = ensure(scale[11], [canvas, bg, s3], contrast === 'more' ? 10 : 7.2, dark);

  return steps(scale, (s) => gamutMap(s));
}

/** Push lightness away from the backgrounds until contrast target is met against all of them. */
function ensure(color: Oklch, against: Oklch[], target: number, dark: boolean): Oklch {
  let out = color;
  for (const bg of against) {
    const solved = solveLightness(out, bg, target, dark ? 'lighter' : 'darker');
    if (solved) out = solved;
  }
  return out;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const WHITE: Oklch = { l: 1, c: 0, h: 0 };

/**
 * Choose the foreground for text on a solid fill, adjusting the fill itself if neither
 * white nor a dark tint of the hue can reach 4.5:1.
 */
export function onSolid(solid: Oklch, target = 4.6): { fg: Oklch; solid: Oklch } {
  const darkFg: Oklch = gamutMap({ l: 0.2, c: Math.min(solid.c, 0.06), h: solid.h });
  const cw = contrastRatio(WHITE, solid);
  const cd = contrastRatio(darkFg, solid);
  if (cw >= target && cw >= cd * 0.9) return { fg: WHITE, solid };
  if (cd >= target) return { fg: darkFg, solid };
  // Neither works: darken the solid until white passes (keeps the brand hue).
  const fixed = solveLightness(solid, WHITE, target, 'darker');
  return { fg: WHITE, solid: gamutMap(fixed ?? { ...solid, l: 0.45 }) };
}

/* ------------------------------------------------------------------ */
/* Hues & harmony                                                      */
/* ------------------------------------------------------------------ */

export type Harmony = 'mono' | 'analogous' | 'complementary' | 'triadic' | 'split';

/** Every harmony, for option lists. */
export const HARMONIES = ['mono', 'analogous', 'complementary', 'triadic', 'split'] as const satisfies readonly Harmony[];
export const HARMONY_OFFSETS: Record<(typeof HARMONIES)[number], number> = {
  mono: 0,
  analogous: 35,
  complementary: 180,
  triadic: 120,
  split: 150,
};

export const normHue = (h: number) => ((h % 360) + 360) % 360;

/** Shortest signed hue distance from a to b. */
export const hueDelta = (a: number, b: number) => ((b - a + 540) % 360) - 180;

/** Status roles keep their recognisable hue but drift slightly toward the brand hue. */
export const STATUS_SEEDS = {
  success: { l: 0.6, c: 0.16, h: 150 },
  warning: { l: 0.78, c: 0.16, h: 75 },
  danger: { l: 0.58, c: 0.21, h: 25 },
  info: { l: 0.6, c: 0.15, h: 240 },
} as const satisfies Record<string, Oklch>;

export type StatusRole = keyof typeof STATUS_SEEDS;
/** Every colour role. The type comes from this list; `StatusRole` keeps it in step with the status seeds. */
export const ROLES = ['accent', 'secondary', 'neutral', 'success', 'warning', 'danger', 'info'] as const satisfies readonly ('accent' | 'secondary' | 'neutral' | StatusRole)[];
export type Role = (typeof ROLES)[number];

export function harmonizeHue(statusHue: number, brandHue: number, amount = 0.12): number {
  // Limit drift so "danger" never becomes orange/purple.
  const d = clamp(hueDelta(statusHue, brandHue) * amount, -12, 12);
  return normHue(statusHue + d);
}
