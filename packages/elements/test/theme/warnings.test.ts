/**
 * What a theme config says without effect is named, with what was probably meant, and a named theme takes every option
 * the whole page takes. Both were silent: `sufrace: 'glass'` built the default theme, and so did `radius: 12` in a
 * named theme.
 */
import { describe, expect, test } from 'bun:test';
import { type NamedTheme, buildThemeCss, parseThemeConfig, themeWarnings } from '../../src/theme';
import { nearest } from '../../src/utils/nearest';

const seed = '#7c5cff';

/** One value for every option that the page and a named theme both take. The type asks for each. */
const EVERY: { [K in keyof Required<Omit<NamedTheme, 'scheme'>>]: NonNullable<NamedTheme[K]> } = {
  seed: '#0a7a3c',
  secondary: '#22d3ee',
  harmony: 'triadic',
  neutralChroma: 0.03,
  contrast: 'more',
  status: { danger: '#b00020' },
  pins: { 'accent-9': '#0a7a3c' },
  light: { seed: '#6d4aff', neutralChroma: 0.01 },
  dark: { secondary: '#f59e0b' },
  surface: 'glass',
  shadow: { angle: 90, depth: 2, softness: 0.5, strength: 2, color: '#1e1b4b' },
  border: { width: 2 },
  focus: { width: 3, offset: 1 },
  glass: { blur: 4, opacity: 80, saturation: 120, sheen: 0.5, edge: 0, backdrop: 0, tint: '#ffffff' },
  gradient: { angle: 90, strength: 0.5, sheen: 0, from: '#ede9fe', to: '#cffafe' },
  neumorphic: { highlight: 0.5, curve: 1, light: '#ffffff', base: '#eeeeee' },
  radius: { base: 12, surface: 1, control: 2, chip: 1 },
  density: 0.9,
  space: { density: 0.8, scale: 1.2, control: 3 },
  icon: { size: 1.25, stroke: 1.5 },
  motion: { speed: 0.5, spring: 0 },
  typography: {
    font: 'editorial', sans: '"My Sans", sans-serif', display: 'Display', serif: 'Serif', mono: 'Mono', body: 'serif', growth: 1, base: 1.1, scale: 1.3,
    headingWeight: 700, bodyLeading: 1.6, headingLeading: 1.2, tracking: 0.01, headingTracking: 0.01, code: 1,
  },
  currentMark: 'pill',
  components: { button: { variant: 'soft' } },
};
const isGroup = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** The config with the key at `path` written wrong: without its second letter. */
function misspelt(config: Record<string, unknown>, [key = '', ...rest]: string[]): Record<string, unknown> {
  return Object.fromEntries(Object.entries(config).map(([k, value]) => {
    if (k !== key) return [k, value];
    if (rest.length) return [k, isGroup(value) ? misspelt(value, rest) : value];
    return [`${k.slice(0, 1)}${k.slice(2)}`, value];
  }));
}
const paths = (config: Record<string, unknown>, above: string[] = []): string[][] =>
  Object.entries(config).flatMap(([key, value]) => [[...above, key], ...(isGroup(value) ? paths(value, [...above, key]) : [])]);

describe('an option that the theme does not know', () => {
  test('a config with every option has nothing to name', () => {
    expect(themeWarnings({ name: 'x', ...EVERY, themes: { night: { ...EVERY, scheme: 'dark' } } })).toEqual([]);
  });

  for (const [where, wrap] of [
    ['the config', (options: Record<string, unknown>) => ({ ...options, seed })],
    ['a named theme', (options: Record<string, unknown>) => ({ seed, themes: { 'High contrast': options } })],
  ] as const) {
    test(`every option of ${where}, written wrong, is named with the right one`, () => {
      const missed: string[] = [];
      for (const path of paths(EVERY)) {
        // The seed is needed, and a component or its prop has a name of its own (below).
        if ((where === 'the config' && path[0] === 'seed') || (path[0] === 'components' && path.length > 1)) continue;
        const found = themeWarnings(wrap(misspelt(EVERY, path)));
        if (found.length !== 1 || !found[0]?.message.includes(`Did you mean ${path.at(-1)}?`)) missed.push(`${path.join('.')}: ${JSON.stringify(found)}`);
      }
      expect(missed).toEqual([]);
    });
  }

  test('a value that is not on the list, a wrong kind and a number outside its range are named too', () => {
    const config = {
      seed, contrast: 'high', radius: 'round', density: 'dense', motion: 'fast', shadow: 'soft', glass: { tint: 'blurple' }, light: { surface: 'glass' },
      status: { error: '#f00' }, typography: { font: 'Inter', scale: 2 }, space: { density: '0.1' }, themes: { night: { scheme: 'night', radius: 400 } },
    };
    expect(themeWarnings(config).map(({ path, message }) => `${path}: ${message}`)).toEqual([
      'contrast: "high" is not one of its values. It takes normal, more.',
      'radius: "round" is not used. It takes a number or { base, surface, control, chip }.',
      'density: "dense" is not used. It takes a number.',
      'motion: "fast" is not used. It takes a number or { speed, spring }.',
      'shadow: "soft" is not used. It takes { angle, depth, softness, strength, color }.',
      'glass.tint: "blurple" is not used. It takes a colour: hex, rgb(), hsl(), oklch() or { l, c, h }.',
      'light.surface: unknown option. It takes seed, secondary, harmony, neutralChroma, contrast, pins, status.',
      'status.error: unknown option. It takes success, warning, danger, info.',
      'typography.font: "Inter" is not one of its values. Did you mean inter?',
      'typography.scale: 2 is outside of 1.05 to 1.6: 1.6 is used.',
      'space.density: 0.1 is outside of 0.6 to 1.6: 0.6 is used.',
      'themes.night.scheme: "night" is not one of its values. Did you mean light?',
      'themes.night.radius: 400 is outside of 0 to 40: 40 is used.',
    ]);
    // Nothing is refused for it: a config that was built before still is.
    expect(() => buildThemeCss(JSON.parse(JSON.stringify(config)))).not.toThrow();
  });

  test('notes of the author, null and empty text are none', () => {
    expect(themeWarnings({ $schema: 'x', _why: 'y', '// note': 'z', '#': 1, seed, name: null, secondary: '', radius: { base: null, _was: 8 }, themes: { night: { $note: 'x' } } })).toEqual([]);
    expect(themeWarnings({ seed, radius: '12', density: 'compact', motion: 'reduced', neutralChroma: '0.02' })).toEqual([]);
  });

  test('the names of components and their props, where the caller knows them', () => {
    const props = { button: { variant: ['solid', 'soft'], tone: undefined }, card: { surface: ['flat', 'glass'] } };
    const config = { seed, components: { buton: { variant: 'soft' }, button: { varaint: 'soft', tone: 'any' }, card: { surface: 'Glass' } }, themes: { night: { components: { car: { surface: 'flat' } } } } };
    expect(themeWarnings(config, props).map(({ path, message }) => `${path}: ${message}`)).toEqual([
      'components.buton: no component takes defaults by this name. Did you mean button?',
      'components.button.varaint: not a prop that button takes from the theme. Did you mean variant?',
      'components.card.surface: "Glass" is not one of its values. Did you mean glass?',
      'themes.night.components.car: no component takes defaults by this name. Did you mean card?',
    ]);
    expect(themeWarnings(config)).toEqual([]);
  });

  test('what cannot be used at all is refused, as the build refuses it', () => {
    for (const config of [{}, { seed: 'red' }, { seed, surface: 'shiny' }, 'text', null]) {
      let message = '';
      try { parseThemeConfig(config); } catch (e) { message = String(e); }
      expect(message).not.toBe('');
      expect(() => themeWarnings(config)).toThrow(message.replace('Error: ', ''));
    }
  });
});

describe('a named theme takes the options of the page', () => {
  /** The rules of the named theme alone. */
  const rules = (options: NamedTheme) => {
    const css = buildThemeCss({ seed, themes: { night: options } });
    return [...css.matchAll(/^ *\[data-theme="night"\][^{]*\{([^}]*)\}/gm)].map((m) => m[1]).join('\n');
  };
  const plain = rules({});
  test('each one changes its rules', () => {
    const without = Object.entries(EVERY).filter(([key, value]) => rules({ [key]: value }) === plain).map(([key]) => key);
    expect(without).toEqual([]);
  });
  test('the short forms are the numbers they are on the page', () => {
    expect(rules({ radius: 12 })).toBe(rules({ radius: { base: 12 } }));
    expect(rules({ radius: 12 })).toContain('--pm-radius: 12px;');
    expect(rules({ density: 0.9 })).toContain('--pm-density: 0.9;');
    expect(rules({ density: 'compact' })).toContain('--pm-density: 0.85;');
    expect(rules({ motion: 0.5 })).toContain('--pm-motion-scale: 0.5;');
  });
  test('its fonts reach its text, and long text keeps the family it is read in', () => {
    expect(rules({ typography: { font: 'editorial' } })).toMatch(/--pm-font-sans: 'Inter Variable'[^]*--pm-font-body: var\(--pm-font-serif\);\s*font-family: var\(--pm-font-sans\);/);
    // The page's reading family is the serif: a theme with another sans keeps it, and works it out again.
    const css = buildThemeCss({ seed, typography: { body: 'serif' }, themes: { night: { typography: { sans: 'Own' } }, code: { typography: { mono: 'Own' } } } });
    expect(css).toMatch(/--pm-font-sans: Own;\s*--pm-font-body: var\(--pm-font-serif\);\s*font-family: var\(--pm-font-sans\);/);
    expect(css).toMatch(/--pm-font-mono: Own;\s*(?!--pm-font-body)/);
    expect(plain).not.toContain('font-family');
  });
});

describe('the nearest name', () => {
  test('a slip of the finger finds it, another word finds nothing', () => {
    const names = ['surface', 'shadow', 'space', 'radius', 'neutralChroma', 'accent-9'];
    for (const [given, name] of [['sufrace', 'surface'], ['Surface', 'surface'], ['neutral-chroma', 'neutralChroma'], ['radus', 'radius'], ['acent-9', 'accent-9'], ['shadwo', 'shadow']]) {
      expect(nearest(given ?? '', names), given).toBe(name);
    }
    for (const given of ['', 'foo', 'typography', 'x'.repeat(10_000)]) expect(nearest(given, names), given.slice(0, 20)).toBeUndefined();
  });
});
