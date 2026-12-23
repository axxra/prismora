/** What somebody gets who asks their system for more contrast (`prefers-contrast: more`), worked out for many brands. */
import { expect, test } from 'bun:test';
import { type Oklch, type Palette, ROLES, auditPalette, generatePalette, oklabToOklch, oklchToOklab } from '../../src/color/index';
import { surfacesCss } from '../../src/theme';

const rule = /@media \(prefers-contrast: more\) \{\s*[^{]+\{([^}]*)\}/.exec(surfacesCss())?.[1] ?? '';
const colours = new Map([...rule.matchAll(/--pm-color-([\w-]+): ([^;]+);/g)].map(([, name = '', value = '']) => [name, value]));

/** The colour a declaration of the rule stands for in a palette: a mix of two steps, or the colour it follows. */
function drawn(value: string, { scales, ...palette }: Palette): Oklch {
  const followed = /^var\(--pm-color-([\w-]+)\)$/.exec(value)?.[1];
  if (followed) return drawn(colours.get(followed) ?? '', { scales, ...palette });
  const mix = /^color-mix\(in oklab, var\(--pm-(\w+)-(\d+)\) (\d+)%, var\(--pm-\1-(\d+)\)\)$/.exec(value);
  const scale = scales[ROLES.find((role) => role === mix?.[1]) ?? 'accent'];
  const [one, two] = [mix?.[2], mix?.[4]].map((step) => scale[Number(step) - 1]);
  if (!mix || !one || !two) throw new Error(`Cannot read ${value}`);
  const share = Number(mix[3]) / 100;
  const [[l1, a1, b1], [l2, a2, b2]] = [oklchToOklab(one), oklchToOklab(two)];
  const between = (from: number, to: number) => from * share + to * (1 - share);
  return oklabToOklch([between(l1, l2), between(a1, a2), between(b1, b2)]);
}

test('text reaches 7:1, and a line, a mark and the ring 4.5:1, on every ground of any brand', () => {
  expect([...colours.keys()].sort()).toEqual(['border-strong', 'fg-muted', 'ring', ...ROLES.flatMap((role) => [`${role}-border-strong`, `${role}-mark`, `${role}-text`])].sort());
  let state = 7;
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const failures: string[] = [];
  for (let i = 0; i < 24; i++) {
    const seed = i ? `#${Math.floor(random() * 0xffffff).toString(16).padStart(6, '0')}` : '#7857fa';
    // Also over a theme that has the stronger palette for everybody.
    for (const mode of ['light', 'dark'] as const) for (const contrast of ['normal', 'more'] as const) {
      const palette = generatePalette({ seed, mode, contrast });
      const stronger = Object.fromEntries([...colours].map(([name, value]) => [name, drawn(value, palette)]));
      const checks = auditPalette({ ...palette, contrast: 'more', semantic: { ...palette.semantic, ...stronger } }).filter(({ fg }) => colours.has(fg));
      expect(checks.length).toBeGreaterThan(150);
      failures.push(...checks.filter(({ pass }) => !pass).map(({ fg, bg, ratio, required }) => `${seed} ${mode} ${contrast}: ${fg} on ${bg} ${ratio.toFixed(2)} < ${required}`));
    }
  }
  expect(failures).toEqual([]);
});
