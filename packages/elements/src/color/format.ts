import { type Gamut, type Oklch, type Rgb, gamutMap, oklchToRgb, rgbToOklch } from './convert';
import { channels } from './tuples';

const round = (v: number, d: number) => {
  const p = 10 ** d;
  return Math.round(v * p) / p;
};

/**
 * Parse a CSS colour string into OKLCH.
 * Supports: #rgb, #rgba, #rrggbb, #rrggbbaa, rgb()/rgba(), oklch(), hsl().
 */
export function parseColor(input: string): Oklch {
  const s = input.trim().toLowerCase();

  if (s.startsWith('#')) {
    let hex = s.slice(1);
    if (hex.length === 3 || hex.length === 4) hex = [...hex].map((ch) => ch + ch).join('');
    if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/.test(hex)) throw new Error(`Invalid hex colour: ${input}`);
    const n = (i: number) => Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    const alpha = hex.length === 8 ? n(6) : undefined;
    return rgbToOklch([n(0), n(2), n(4)], 'srgb', alpha);
  }

  const fn = /^(oklch|rgba?|hsla?)\((.*)\)$/.exec(s);
  if (!fn) throw new Error(`Unsupported colour: ${input}`);
  const [, name, body = ''] = fn;
  const [main = '', alphaPart, extra] = body.split('/');
  const comma = main.includes(',');
  const parts = comma ? main.split(',').map(v => v.trim()) : main.trim().split(/\s+/);
  const alphaRaw = comma && parts.length === 4 ? parts.pop() : alphaPart?.trim();
  if (extra !== undefined || parts.length !== 3 || (comma && (name === 'oklch' || alphaPart !== undefined))) throw new Error('Invalid colour components');
  const [first = '', second = '', third = ''] = parts;
  const alpha = alphaRaw === undefined ? undefined : Math.min(1, Math.max(0, num(alphaRaw, 1)));

  if (name === 'oklch') {
    const l = num(first, 1);
    const c = Math.max(0, num(second, 0.4));
    const h = angle(third);
    return alpha === undefined ? { l, c, h } : { l, c, h, alpha };
  }
  if (name === 'rgb' || name === 'rgba') {
    return rgbToOklch([frac(first, 255), frac(second, 255), frac(third, 255)], 'srgb', alpha);
  }
  // hsl
  const h = angle(first);
  const sat = frac(second, 100);
  const lig = frac(third, 100);
  return rgbToOklch(hslToRgb(h, sat, lig), 'srgb', alpha);
}

/** Parse a number or percentage; percentages map 100% -> `scale`. */
function num(token: string, scale: number): number {
  if (token === 'none') return 0;
  if (!/^[+-]?(?:\d+|\d*\.\d+)(?:e[+-]?\d+)?%?$/.test(token)) throw new Error('Invalid colour channel');
  const n = Number.parseFloat(token);
  if (!Number.isFinite(n)) throw new Error('Non-finite colour channel');
  return token.endsWith('%') ? n / 100 * scale : n;
}

function angle(token: string) {
  if (token.endsWith('%')) throw new Error('Expected a hue angle');
  const unit = token.match(/(deg|grad|rad|turn)$/)?.[1];
  const n = num(unit ? token.slice(0, -unit.length) : token, 1);
  return unit === 'turn' ? n % 1 * 360 : unit === 'grad' ? n % 400 * 0.9 : unit === 'rad' ? n % (2 * Math.PI) * 180 / Math.PI : n % 360;
}

/** Parse a number or percentage into a 0..1 fraction; bare numbers are divided by `max`. */
function frac(token: string, max: number): number {
  return Math.min(1, Math.max(0, num(token, max) / max));
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)];
}

/** Gamut-mapped, clipped, gamma-encoded sRGB channels 0..1. */
export function toSrgb(color: Oklch): Rgb {
  return channels(oklchToRgb(gamutMap(color, 'srgb'), 'srgb'), (v) => Math.min(1, Math.max(0, v)));
}

/** How opaque a colour is, from 0 to 1, whatever number it was given. */
const opacity = ({ alpha = 1 }: Oklch) => Math.min(1, Math.max(0, alpha));

/** Hex string (sRGB, gamut mapped). */
export function toHex(color: Oklch): string {
  const hex = toSrgb(color)
    .map((v) => Math.round(v * 255).toString(16).padStart(2, '0'))
    .join('');
  const a = opacity(color);
  return `#${hex}${a < 1 ? Math.round(a * 255).toString(16).padStart(2, '0') : ''}`;
}

/** CSS `oklch()` string, gamut-mapped to the target gamut. */
export function toOklchString(color: Oklch, gamut: Gamut = 'p3'): string {
  const m = gamutMap(color, gamut);
  const a = opacity(color);
  const alpha = a < 1 ? ` / ${round(a, 3)}` : '';
  return `oklch(${round(m.l * 100, 2)}% ${round(m.c, 4)} ${round(m.h % 360, 2)}${alpha})`;
}

export function withAlpha(color: Oklch, alpha: number): Oklch {
  return { ...color, alpha };
}
