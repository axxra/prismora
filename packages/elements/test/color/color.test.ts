import { describe, expect, test } from 'bun:test';
import {
  type Rgb,
  linearSrgbFromRgb,
  linearSrgbToOklab,
  toSrgb,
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

import { SERIES_COLORS, seriesDash } from '../../src/chart/series-style';

test('chart series keep distinct line dashes and colours in both modes', () => {
  expect(new Set(SERIES_COLORS.map((_, i) => seriesDash(i))).size).toBe(8);
  // Full-severity protan, deutan and tritan simulations in linear sRGB (Machado et al.).
  const matrices = [
    [1,0,0,0,1,0,0,0,1],
    [0.152286,1.052583,-0.204868,0.114503,0.786281,0.099216,-0.003882,-0.048116,1.051998],
    [0.367322,0.860646,-0.227968,0.280085,0.672501,0.047413,-0.011820,0.042940,0.968881],
    [1.255528,-0.076749,-0.178779,-0.078411,0.930809,0.147602,0.004733,0.691367,0.303900],
  ];
  for (const mode of [0, 1] as const) {
    const colors = SERIES_COLORS.map(pair => parseColor(pair[mode]));
    for (const c of colors) expect(contrastRatio(c, parseColor(mode ? '#1e1e1e' : '#f5f5f5'))).toBeGreaterThan(3);
    for (const m of matrices) {
      const seen: Rgb[] = [];
      for (const c of colors) {
        const [r, g, b] = linearSrgbFromRgb(toSrgb(c));
        const channel = (i: number) => Math.max(0, Math.min(1, m[i]! * r + m[i + 1]! * g + m[i + 2]! * b));
        const p = linearSrgbToOklab([channel(0), channel(3), channel(6)]);
        for (const [l, a, b] of seen) expect(Math.hypot(l - p[0], a - p[1], b - p[2])).toBeGreaterThan(0.07);
        seen.push(p);
      }
    }
  }
});

describe('conversion', () => {
  test('finite channel grammar, angular units and powerless components', () => {
    for (const s of ['oklch(60% 1e999 20)', 'rgb(1x 2 3)', 'hsl(40foo 20% 40%)', 'oklch(0.5 1foo 2deg)']) expect(() => parseColor(s)).toThrow();
    expect(parseColor('oklch(60% none 0.5turn)')).toEqual({ l: 0.6, c: 0, h: 180 });
    expect(parseColor('oklch(0.4 0.1 100grad)').h).toBe(90);
    expect(() => gamutMap({ l: 0.6, c: Infinity, h: 20 })).toThrow();
  });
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
          const checks = auditPalette(p);
          expect(checks.find(c => c.fg === 'accent-on-solid')?.required).toBe(contrast === 'more' ? 7 : 4.5);
          expect(checks.find(c => c.fg === 'warning-mark' && c.bg === 'bg-active')?.pass).toBe(true);
          const failures = checks.filter((c) => !c.pass);
          expect(failures.map((f) => `${f.fg} on ${f.bg}: ${f.ratio.toFixed(2)} < ${f.required}`)).toEqual([]);
        });
      }
    }
  }

  test('hold for any brand colour, with every way to choose its second one', () => {
    let state = 20;
    const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
    const harmonies = ['mono', 'analogous', 'complementary', 'triadic', 'split'] as const;
    const failures: string[] = [];
    for (let i = 0; i < 60; i++) {
      const seed = `#${Math.floor(random() * 0xffffff).toString(16).padStart(6, '0')}`;
      const harmony = harmonies[i % harmonies.length] ?? 'mono';
      for (const mode of ['light', 'dark'] as const) {
        for (const { fg, bg, pass, ratio, required } of auditPalette(generatePalette({ seed, mode, harmony, contrast: i % 4 ? 'normal' : 'more' }))) if (!pass) failures.push(`${seed} ${harmony} ${mode}: ${fg} on ${bg} ${ratio.toFixed(2)} < ${required}`);
      }
    }
    expect(failures).toEqual([]);
  });

  test('pins override individual steps', () => {
    const p = generatePalette({ seed: '#7c5cff', mode: 'light', pins: { 'accent-9': '#ff0000' } });
    expect(toHex(p.scales.accent[8])).toBe('#ff0000');
  });

  test('text in a step that an app pins is drawn as it is written, and the check names where it is hard to read', () => {
    for (const [pin, token] of [['accent-11', 'accent-text'], ['danger-11', 'danger-text'], ['accent-12', 'accent-text-strong'], ['neutral-11', 'fg-muted']] as const) {
      const p = generatePalette({ seed: '#0a7f3f', mode: 'light', pins: { [pin]: '#ffff00' } });
      const drawn = p.semantic[token];
      expect(drawn && toHex(drawn), pin).toBe('#ffff00');
      expect(auditPalette(p).filter(({ fg, pass }) => fg === token && !pass).length, pin).toBeGreaterThan(2);
    }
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
