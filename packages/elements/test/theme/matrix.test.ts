/**
 * Theme option matrix: every `defineTheme` option must compile to valid CSS and keep every text and control colour
 * pair at its required contrast, in light and dark. One option is varied at a time over a set of very different
 * seed colours, plus a few combined configurations.
 */
import { describe, expect, test } from 'bun:test';
import { DENSITY_PRESETS, FONT_PAIRINGS, RADIUS_PRESETS } from '@prismora/elements/tokens';
import { type BuildOptions, STYLE_COLORS, STYLE_CONTROLS, SURFACES, THEME_SWITCHES, type ThemeConfig, auditTheme, buildThemeCss, buildThemeFiles, decodeTheme, encodeTheme, parseThemeConfig, resolveThemes } from '../../src/theme';
import { styleRules } from '../../../../tools/css-rules';

const SEEDS = ['#7c5cff', '#e11d48', '#f59e0b', '#facc15', '#16a34a', '#06b6d4', '#2563eb', '#111827', '#f8fafc', '#ff00ff'];
const HARMONIES = ['mono', 'analogous', 'complementary', 'triadic', 'split'] as const;

/** Failing contrast pairs, as readable lines. */
const failures = (config: ThemeConfig) =>
  auditTheme(config).flatMap((t) => t.checks.filter((c) => !c.pass).map((c) => `${t.theme}/${t.mode}: ${c.fg} on ${c.bg} = ${c.ratio.toFixed(2)} (needs ${c.required})`));

const valid = (css: string) => {
  expect(css).not.toMatch(/NaN|undefined|\[object/);
  expect(css.split('{').length).toBe(css.split('}').length);
};

test('shared themes and direct generation enforce the same boundaries', async () => {
  for (const input of [
    { seed: '#fff', typography: { sans: 'Inter; } body { color: red' } },
    { seed: '#fff', themes: { blue: { seed: '#123', typography: { serif: 'url(example)' } } } },
    { seed: '#fff', components: { card: { surface: 'flat; color: red' } } },
  ]) {
    expect(() => parseThemeConfig(input)).toThrow();
    // A JSON import has no static type information. Exercise both public entry points.
    const loaded: ThemeConfig = JSON.parse(JSON.stringify(input));
    expect(() => buildThemeCss(loaded)).toThrow();
    await expect(decodeTheme(await encodeTheme(loaded))).rejects.toThrow();
  }
  expect(() => parseThemeConfig({ seed: { l: 1, c: Infinity, h: 0 } })).toThrow();
  const stack = '"A Name", var(--fallback, sans-serif)';
  expect(parseThemeConfig({ seed: '#123', typography: { sans: stack } }).typography?.sans).toBe(stack);
});
test('a named seed owns its brand, including mode-specific values and pins', () => {
  const base = { seed: '#0d9488' };
  const themes = resolveThemes({ seed: '#7c5cff', secondary: '#fff', light: { seed: '#6d4aff' }, pins: { 'accent-9': '#7c5cff' }, themes: { ocean: base } });
  for (const mode of ['light', 'dark'] as const) {
    expect(themes[1]![mode].semantic['accent-solid']).toEqual(resolveThemes(base)[0]![mode].semantic['accent-solid']);
  }
});

describe('theme matrix: colour options keep contrast', () => {
  for (const seed of SEEDS) {
    test(`seed ${seed}: every harmony and contrast level`, () => {
      for (const harmony of HARMONIES) for (const contrast of ['normal', 'more'] as const) {
        const config: ThemeConfig = { seed, harmony, contrast };
        expect(failures(config), `${seed} ${harmony} ${contrast}`).toEqual([]);
        valid(buildThemeCss(config));
      }
    });
  }
  test('neutral tint, secondary colour and status overrides', () => {
    for (const neutralChroma of [0, 0.01, 0.03]) expect(failures({ seed: '#7c5cff', neutralChroma }), `neutralChroma ${neutralChroma}`).toEqual([]);
    for (const secondary of ['#f59e0b', '#06b6d4', '#111827']) expect(failures({ seed: '#7c5cff', secondary }), `secondary ${secondary}`).toEqual([]);
    expect(failures({ seed: '#2563eb', status: { success: '#00ff88', danger: '#ff0044', warning: '#ffee00', info: '#00ccff' } })).toEqual([]);
  });
  test('per-mode overrides and named themes (following mode, fixed light, fixed dark)', () => {
    const config: ThemeConfig = {
      seed: '#7c5cff',
      light: { seed: '#2563eb' },
      dark: { seed: '#f59e0b', contrast: 'more' },
      themes: {
        forest: { seed: '#16a34a', harmony: 'triadic' },
        midnight: { seed: '#06b6d4', scheme: 'dark', surface: 'glass' },
        paper: { seed: '#e11d48', scheme: 'light', surface: 'outline' },
      },
    };
    expect(failures(config)).toEqual([]);
    const audited = auditTheme(config).map((t) => `${t.theme}/${t.mode}`);
    expect(audited).toContain('forest/light');
    expect(audited).toContain('forest/dark');
    expect(audited).toContain('midnight/dark');
    expect(audited).not.toContain('midnight/light');
    expect(audited).toContain('paper/light');
    expect(audited).not.toContain('paper/dark');
    const css = buildThemeCss(config);
    valid(css);
    for (const name of ['forest', 'midnight', 'paper']) expect(css).toContain(`[data-theme="${name}"]`);
  });
});

describe('theme matrix: every non-colour option changes the compiled CSS', () => {
  const base = buildThemeCss({ seed: '#7c5cff' });
  const differs = (config: Partial<ThemeConfig>, label: string) => {
    const css = buildThemeCss({ seed: '#7c5cff', ...config });
    valid(css);
    expect(css === base, `${label} has no effect`).toBe(false);
  };
  test('surface', () => { for (const surface of SURFACES) if (surface !== 'flat') differs({ surface }, `surface ${surface}`); });
  test('radius', () => { for (const radius of Object.keys(RADIUS_PRESETS) as (keyof typeof RADIUS_PRESETS)[]) if (radius !== 'rounded') differs({ radius }, `radius ${radius}`); });
  test('density', () => { for (const density of Object.keys(DENSITY_PRESETS) as (keyof typeof DENSITY_PRESETS)[]) if (density !== 'comfortable') differs({ density }, `density ${density}`); });
  test('motion', () => { for (const motion of ['none', 'reduced'] as const) differs({ motion }, `motion ${motion}`); });
  test('glass tuning', () => { differs({ surface: 'glass', glass: { blur: 4, opacity: 0.9 } }, 'glass'); expect(buildThemeCss({ seed: '#7c5cff', surface: 'glass', glass: { blur: 4 } })).not.toBe(buildThemeCss({ seed: '#7c5cff', surface: 'glass', glass: { blur: 30 } })); });
  test('typography: every font pairing, scale, body and explicit families', () => {
    for (const font of Object.keys(FONT_PAIRINGS) as (keyof typeof FONT_PAIRINGS)[]) if (font !== 'system') differs({ typography: { font } }, `font ${font}`);
    for (const scale of [1.125, 1.25, 1.333, 1.5]) differs({ typography: { scale } }, `scale ${scale}`);
    differs({ typography: { body: 'serif' } }, 'body serif');
    const css = buildThemeCss({ seed: '#7c5cff', typography: { sans: '"My Sans", sans-serif', mono: '"My Mono", monospace' } });
    expect(css).toContain('"My Sans", sans-serif');
    expect(css).toContain('"My Mono", monospace');
  });
  test('component defaults', () => {
    const css = buildThemeCss({ seed: '#7c5cff', components: { button: { variant: 'soft' }, card: { surface: 'glass' } } });
    expect(css).toContain('--pm-default-button-variant: soft;');
    expect(css).toContain('--pm-default-card-surface: glass;');
  });
  test('output options: no layer, custom selector, without surfaces', () => {
    expect(buildThemeCss({ seed: '#7c5cff' })).toContain('@layer pm.themes');
    expect(buildThemeCss({ seed: '#7c5cff' }, { layer: false })).not.toContain('@layer pm.themes');
    expect(buildThemeCss({ seed: '#7c5cff' }, { selector: '.brand' })).toContain('.brand');
    expect(buildThemeCss({ seed: '#7c5cff' }, { includeSurfaces: false }).length).toBeLessThan(base.length);
  });
  test('without switches: every rule but those of the switching attributes, and all that people ask their system for', () => {
    const config: ThemeConfig = { seed: '#7c5cff', surface: 'glass', themes: { ocean: { seed: '#0277bd' }, soft: { seed: '#b26a00', surface: 'neumorphic', motion: { speed: 0.8 } } } };
    const rules = (options: BuildOptions) => styleRules(buildThemeCss(config, options)).map((rule) => `${rule.at.join(' ')} ${rule.selector} { ${rule.declarations.map((d) => `${d.property}: ${d.value}`).join('; ')} }`);
    const [all, fixed] = [rules({}), rules({ switches: false })];
    // Nothing of its own, and what is left out begins with an attribute that switches (or stands in the @scope of one).
    expect(fixed.filter((rule) => !all.includes(rule))).toEqual([]);
    const left = all.filter((rule) => !fixed.includes(rule));
    const begins = new RegExp(`^(?:@scope \\()? ?\\[(${THEME_SWITCHES.join('|')})[=\\]]`);
    expect(left.filter((rule) => !begins.test(rule))).toEqual([]);
    expect(new Set(left.map((rule) => begins.exec(rule)?.[1]))).toEqual(new Set(THEME_SWITCHES));
    for (const asked of ['prefers-reduced-motion: reduce', 'prefers-contrast: more', 'prefers-reduced-transparency: reduce', 'forced-colors: active']) expect(fixed.join('\n')).toContain(asked);
    // In stylesheets of their own the named themes have nothing to give way to.
    const files = buildThemeFiles(config, { switches: false });
    for (const { css } of files.themes) expect(css).not.toMatch(/:not\(\[data-(?:surface|radius|font)/);
  });
});

describe('theme matrix: a rule declares a property once', () => {
  /** What a stylesheet declares again in the same rule. A linter in an app refuses such a file (`noDuplicateProperties`). */
  const twice = (css: string) => styleRules(css).flatMap(({ at, selector, properties }) => properties.filter((p, i) => properties.indexOf(p) !== i).map((p) => `${[...at, selector].join(' ')} { ${p} }`));
  /** Every number and every colour that a theme can set, each with a value of its own. */
  const every: Record<string, Record<string, unknown>> = {};
  for (const { group, key, min, max } of STYLE_CONTROLS) (every[group] ??= {})[key] = (min + max) / 2;
  for (const { group, key } of STYLE_COLORS) (every[group] ??= {})[key] = '#c2410c';
  const typography = { font: 'editorial', sans: 'Arial', growth: 0.1 };

  for (const surface of SURFACES) test(`${surface}: with every option set, in one stylesheet and in one for each theme`, () => {
    // Nothing but the surface, a colour for the shadows, and all there is.
    for (const own of [{ surface }, { surface, shadow: { color: '#c2410c' } }, { ...every, surface, currentMark: 'bar', typography: { ...every['typography'], ...typography } }]) {
      const config = parseThemeConfig({ seed: '#7c5cff', ...own, themes: { ocean: { seed: '#0277bd', ...own }, night: { scheme: 'dark', ...own }, plain: {} } });
      for (const options of [{}, { switches: false }, { includeSurfaces: false }, { selector: ':host' }] satisfies BuildOptions[]) expect(twice(buildThemeCss(config, options)), JSON.stringify(options)).toEqual([]);
      const { css, themes } = buildThemeFiles(config);
      for (const sheet of [css, ...themes.map((t) => t.css)]) expect(twice(sheet)).toEqual([]);
    }
  });
});
