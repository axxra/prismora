import { describe, expect, test } from 'bun:test';
import {
  auditPalette,
  contrastRatio,
  extractColors,
  gamutMap,
  generatePalette,
  generateScale,
  inGamut,
  parseColor,
  toHex,
  toOklchString,
} from '../../src/color';

describe('conversion', () => {
  test('hex round-trips', () => {
    for (const hex of ['#000000', '#ffffff', '#7c5cff', '#ff0000', '#00ff00', '#0000ff', '#123456']) {
      expect(toHex(parseColor(hex))).toBe(hex);
    }
  });

  test('parses rgb(), hsl() and oklch()', () => {
    expect(toHex(parseColor('rgb(255 0 0)'))).toBe('#ff0000');
    expect(toHex(parseColor('rgb(100%, 0%, 0%)'))).toBe('#ff0000');
    expect(toHex(parseColor('hsl(120 100% 50%)'))).toBe('#00ff00');
    const c = parseColor('oklch(62% 0.21 285)');
    expect(c.l).toBeCloseTo(0.62);
    expect(c.c).toBeCloseTo(0.21);
    expect(c.h).toBe(285);
  });

  test('gamut mapping keeps hue and lightness, lands in gamut', () => {
    const wild = { l: 0.7, c: 0.4, h: 145 };
    const mapped = gamutMap(wild);
    expect(mapped.l).toBeCloseTo(0.7, 1);
    expect(mapped.h).toBeCloseTo(145, -1);
    expect(mapped.c).toBeLessThan(0.4);
    expect(inGamut(mapped)).toBe(true);
    expect(toOklchString(mapped)).toMatch(/^oklch\(7[01](\.\d+)?% /);
  });
});

describe('contrast', () => {
  test('WCAG reference values', () => {
    expect(contrastRatio(parseColor('#000'), parseColor('#fff'))).toBeCloseTo(21, 1);
    expect(contrastRatio(parseColor('#777'), parseColor('#fff'))).toBeCloseTo(4.48, 1);
  });
});

const SEEDS = [
  '#7c5cff', // violet (default)
  '#0ea5e9', // sky
  '#22c55e', // green
  '#facc15', // yellow (light seed – hard case)
  '#f97316', // orange
  '#e11d48', // rose
  '#111827', // near-black brand
  '#e5e7eb', // near-white brand
  '#14b8a6', // teal
  '#a855f7', // purple
  '#00ff00', // neon
  '#8b5e3c', // brown
];

describe('scales', () => {
  test('12 steps, monotonic lightness for steps 1-8', () => {
    for (const mode of ['light', 'dark'] as const) {
      const s = generateScale('#7c5cff', { mode });
      expect(s).toHaveLength(12);
      for (let i = 1; i < 8; i++) {
        const prev = s[i - 1]!.l;
        const cur = s[i]!.l;
        if (mode === 'light') expect(cur).toBeLessThan(prev);
        else expect(cur).toBeGreaterThan(prev);
      }
    }
  });
});

describe('palette contrast guarantees', () => {
  for (const seed of SEEDS) {
    for (const mode of ['light', 'dark'] as const) {
      for (const contrast of ['normal', 'more'] as const) {
        test(`${seed} ${mode} ${contrast}`, () => {
          const p = generatePalette({ seed, mode, contrast });
          const failures = auditPalette(p).filter((c) => !c.pass);
          expect(failures.map((f) => `${f.fg} on ${f.bg}: ${f.ratio.toFixed(2)} < ${f.required}`)).toEqual([]);
        });
      }
    }
  }

  test('pins override individual steps', () => {
    const p = generatePalette({ seed: '#7c5cff', mode: 'light', pins: { 'accent-9': '#ff0000' } });
    expect(toHex(p.scales.accent[8])).toBe('#ff0000');
  });
});

describe('extract', () => {
  test('finds the saturated brand colour in an image', () => {
    // 70% white background, 30% brand violet
    const px: number[] = [];
    for (let i = 0; i < 1000; i++) {
      const [r, g, b] = i % 10 < 7 ? [250, 250, 250] : [124, 92, 255];
      px.push(r, g, b, 255);
    }
    const [best] = extractColors(px, { count: 3 });
    expect(best).toBeDefined();
    expect(toHex(best!.color)).toBe('#7c5cff');
  });
});
