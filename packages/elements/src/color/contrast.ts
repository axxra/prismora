import type { Oklch } from './convert';
import { toSrgb } from './format';

const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/** WCAG 2.x relative luminance of a colour (rendered in sRGB). */
export function luminance(color: Oklch): number {
  const [r, g, b] = toSrgb(color).map(lin) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio (1..21). */
export function contrastRatio(a: Oklch, b: Oklch): number {
  return ratioOf(luminance(a), luminance(b));
}
const ratioOf = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/**
 * APCA (Accessible Perceptual Contrast Algorithm, 0.0.98G-4g constants) lightness contrast Lc.
 * Positive = dark text on light bg, negative = light text on dark bg. Informational only:
 * WCAG 2.x ratio remains the pass/fail gate.
 */
export function apcaContrast(text: Oklch, background: Oklch): number {
  const y = (c: Oklch) => {
    const [r, g, b] = toSrgb(c).map((v) => v ** 2.4) as [number, number, number];
    const raw = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
    return raw > 0.022 ? raw : raw + (0.022 - raw) ** 1.414;
  };
  const yt = y(text);
  const yb = y(background);
  if (Math.abs(yb - yt) < 0.0005) return 0;
  let sapc: number;
  if (yb > yt) {
    sapc = (yb ** 0.56 - yt ** 0.57) * 1.14;
    return sapc < 0.1 ? 0 : (sapc - 0.027) * 100;
  }
  sapc = (yb ** 0.65 - yt ** 0.62) * 1.14;
  return sapc > -0.1 ? 0 : (sapc + 0.027) * 100;
}

export type ContrastLevel = 'AAA' | 'AA' | 'AA-large' | 'fail';

export function wcagLevel(ratio: number): ContrastLevel {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA-large';
  return 'fail';
}

/**
 * Find the lightness (keeping hue/chroma intent) closest to `start` that reaches `target`
 * contrast against `against`, moving in `direction`. Returns null if impossible.
 */
export function solveLightness(
  base: Oklch,
  against: Oklch,
  target: number,
  direction: 'darker' | 'lighter',
): Oklch | null {
  const end = direction === 'darker' ? 0 : 1;
  const ground = luminance(against);
  const ok = (l: number) => ratioOf(luminance({ ...base, l }), ground) >= target;
  if (ok(base.l)) return base;
  if (!ok(end)) return null;
  let lo = base.l;
  let hi = end;
  // 24 halvings leave less than a ten-millionth: far below what a display, or the CSS value, can show.
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (ok(mid)) hi = mid;
    else lo = mid;
  }
  return { ...base, l: hi };
}
