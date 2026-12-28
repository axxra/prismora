/**
 * Color space conversions: sRGB / Display-P3 <-> OKLab <-> OKLCH.
 * Matrices from CSS Color 4 (https://www.w3.org/TR/css-color-4/#color-conversion-code).
 */

import { channels } from './tuples';

export interface Oklch {
  /** Lightness 0..1 */
  l: number;
  /** Chroma 0..~0.4 */
  c: number;
  /** Hue in degrees 0..360 */
  h: number;
  /** Alpha 0..1 */
  alpha?: number | undefined;
}

export type Rgb = [number, number, number];
export type Gamut = 'srgb' | 'p3';

const toLinear = (v: number) => {
  const a = Math.abs(v);
  return a <= 0.04045 ? v / 12.92 : Math.sign(v) * ((a + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (v: number) => {
  const a = Math.abs(v);
  return a > 0.0031308 ? Math.sign(v) * (1.055 * a ** (1 / 2.4) - 0.055) : 12.92 * v;
};

type M3 = [number, number, number, number, number, number, number, number, number];
const mul = (m: M3, [a, b, c]: Rgb): Rgb => [
  m[0] * a + m[1] * b + m[2] * c,
  m[3] * a + m[4] * b + m[5] * c,
  m[6] * a + m[7] * b + m[8] * c,
];

// linear sRGB -> LMS (OKLab M1 combined with sRGB->XYZ)
const LRGB_TO_LMS: M3 = [
  0.4122214708, 0.5363325363, 0.0514459929, 0.2119034982, 0.6806995451, 0.1073969566,
  0.0883024619, 0.2817188376, 0.6299787005,
];
const LMS_TO_LRGB: M3 = [
  4.0767416621, -3.3077115913, 0.2309699292, -1.2684380046, 2.6097574011, -0.3413193965,
  -0.0041960863, -0.7034186147, 1.707614701,
];
const LMS_TO_LAB: M3 = [
  0.2104542553, 0.793617785, -0.0040720468, 1.9779984951, -2.428592205, 0.4505937099,
  0.0259040371, 0.7827717662, -0.808675766,
];
const LAB_TO_LMS: M3 = [
  1, 0.3963377774, 0.2158037573, 1, -0.1055613458, -0.0638541728, 1, -0.0894841775,
  -1.291485548,
];
// linear sRGB <-> linear Display P3 (via XYZ D65)
const LSRGB_TO_LP3: M3 = [
  0.8224621209, 0.177537879, 0, 0.0331941989, 0.9668058011, 0, 0.0170826307, 0.0723974407,
  0.9105199286,
];
const LP3_TO_LSRGB: M3 = [
  1.2249401763, -0.2249401763, 0, -0.0420569547, 1.0420569547, 0, -0.0196375546,
  -0.0786360456, 1.0982736002,
];

export function oklabToLinearSrgb(lab: Rgb): Rgb {
  const lms = channels(mul(LAB_TO_LMS, lab), (v) => v ** 3);
  return mul(LMS_TO_LRGB, lms);
}

export function linearSrgbToOklab(rgb: Rgb): Rgb {
  const lms = channels(mul(LRGB_TO_LMS, rgb), Math.cbrt);
  return mul(LMS_TO_LAB, lms);
}

export function oklchToOklab({ l, c, h }: Oklch): Rgb {
  const r = ((h % 360) * Math.PI) / 180;
  return [l, c * Math.cos(r), c * Math.sin(r)];
}

export function oklabToOklch([l, a, b]: Rgb, alpha?: number): Oklch {
  const c = Math.hypot(a, b);
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return alpha === undefined ? { l, c, h: c < 1e-6 ? 0 : h } : { l, c, h: c < 1e-6 ? 0 : h, alpha };
}

/** OKLCH -> gamma-encoded RGB in the requested gamut (may be out of 0..1). */
export function oklchToRgb(color: Oklch, gamut: Gamut = 'srgb'): Rgb {
  const lin = oklabToLinearSrgb(oklchToOklab(color));
  const target = gamut === 'p3' ? mul(LSRGB_TO_LP3, lin) : lin;
  return channels(target, fromLinear);
}

/** Gamma-encoded RGB (0..1) -> OKLCH. */
export function rgbToOklch(rgb: Rgb, gamut: Gamut = 'srgb', alpha?: number): Oklch {
  const lin = channels(rgb, toLinear);
  const srgbLin = gamut === 'p3' ? mul(LP3_TO_LSRGB, lin) : lin;
  return oklabToOklch(linearSrgbToOklab(srgbLin), alpha);
}

export function linearSrgbFromRgb(rgb: Rgb): Rgb {
  return channels(rgb, toLinear);
}

const EPS = 1e-4;
export function inGamut(color: Oklch, gamut: Gamut = 'srgb'): boolean {
  return oklchToRgb(color, gamut).every((v) => v >= -EPS && v <= 1 + EPS);
}

/** Perceptual distance in OKLab. */
export function deltaEOK(a: Oklch, b: Oklch): number {
  const [l1, a1, b1] = oklchToOklab(a);
  const [l2, a2, b2] = oklchToOklab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

/**
 * CSS Color 4 gamut mapping: reduce chroma (keeping L and H) until the clipped
 * colour is within a just-noticeable difference of the unclipped one.
 */
export function gamutMap(color: Oklch, gamut: Gamut = 'srgb'): Oklch {
  if (![color.l, color.c, color.h, color.alpha ?? 1].every(Number.isFinite)) throw new Error('Non-finite colour channel');
  const l = Math.min(1, Math.max(0, color.l));
  const base = { ...color, l, c: Math.max(0, Math.min(1, color.c)) };
  if (l >= 1) return { ...base, l: 1, c: 0 };
  if (l <= 0) return { ...base, l: 0, c: 0 };
  if (inGamut(base, gamut)) return base;

  const JND = 0.02;
  const clip = (c: Oklch) =>
    rgbToOklch(channels(oklchToRgb(c, gamut), (v) => Math.min(1, Math.max(0, v))), gamut);

  let lo = 0;
  let hi = base.c;
  let current = { ...base };
  for (let i = 0; i < 30 && hi - lo > 1e-4; i++) {
    const mid = (lo + hi) / 2;
    current = { ...base, c: mid };
    if (inGamut(current, gamut)) {
      lo = mid;
    } else {
      const clipped = clip(current);
      if (deltaEOK(clipped, current) < JND) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
  }
  // Final step per CSS Color 4: clip the found colour so the result is strictly in gamut.
  const found = clip({ ...base, c: lo });
  return color.alpha === undefined ? found : { ...found, alpha: color.alpha };
}
