/**
 * A theme may have any name, and a config may hold more than the theme reads (a `$schema`, a note, `null`). A name is
 * written in a comment, in selectors and in token files: it stays text there. What becomes a CSS value is checked.
 */
import { describe, expect, test } from 'bun:test';
import { transform } from 'lightningcss';
import { EXPORT_FORMATS, type ThemeConfig, auditTheme, buildThemeCss, buildThemeFiles, decodeTheme, encodeTheme, exportTheme, parseThemeConfig } from '../../src/theme';

const seed = '#7c5cff';
const NAMES = [
  'Smith & Sons', "Ali's theme", 'Brand (dark)', 'Acme/Blue', 'v1.2 + beta', 'Sunset 🌅', 'Zoë – dark', 'हिन्दी', 'ธีมน้ำ', '#1', '$brand', '{brand}',
  'say "hi" \\ bye', 'a]b}c{d;e:f', 'end */ body { color: red } /*', '**/ x', '</style><b>', 'two\nlines\u2028three', 'constructor', '__proto__',
];

/** The CSS as a parser reads it: its rules, and every theme name its selectors ask for. */
function read(css: string) {
  const names = new Set<string>();
  let rules = 0;
  transform({
    filename: 'theme.css', code: new TextEncoder().encode(css),
    visitor: {
      Rule() { rules++; },
      Selector(selector) {
        for (const part of selector) if (part.type === 'attribute' && part.name === 'data-theme' && part.operation) names.add(part.operation.value);
      },
    },
  });
  return { rules, names: [...names] };
}
/** The config with `name` as the key of a named theme, own even when it is `__proto__`. */
const withTheme = (name: string): ThemeConfig => ({ seed, themes: Object.fromEntries([[name, { seed: '#e11d48' }], ['paper', { surface: 'glass' }]]) });
/** What a file or a link gives: JSON, with no types. */
const loaded = (config: unknown): ThemeConfig => JSON.parse(JSON.stringify(config));

describe('any text is a theme name', () => {
  for (const name of NAMES) {
    test(JSON.stringify(name), async () => {
      const [header = '', ...body] = buildThemeCss({ seed, name }).split('\n');
      const [, ...plain] = buildThemeCss({ seed, name: 'plain' }).split('\n');
      // One comment on one line, and the same theme under it.
      expect(header).toMatch(/^\/\* Prismora theme: .+ \*\/$/);
      expect(header.indexOf('*/')).toBe(header.length - 2);
      expect(body).toEqual(plain);

      const css = buildThemeCss(withTheme(name));
      expect(read(css).names.sort()).toEqual([name, 'paper'].sort());
      expect(read(css).rules).toBe(read(buildThemeCss(withTheme('plain'))).rules);
      // The sheet may stand in a `<style>`, and tools read it as text: no sign of the name is one of CSS or HTML.
      for (const text of [header, css]) expect(text).not.toContain('</');
      const scopes = css.replace(/\/\*.*?\*\//g, '').match(/\[data-theme="([^"]*)"\]/g) ?? [];
      expect(scopes).not.toBeEmpty();
      expect(scopes.filter((selector) => /[(){};*/<>']/.test(selector))).toEqual([]);

      for (const config of [loaded({ seed, name }), withTheme(name)]) {
        expect(await decodeTheme(await encodeTheme(config))).toEqual(parseThemeConfig(config));
        for (const { id } of EXPORT_FORMATS) expect(() => exportTheme(config, id)).not.toThrow();
      }
      expect((await decodeTheme(await encodeTheme({ seed, name }))).name).toBe(name);
      expect(Object.keys((await decodeTheme(await encodeTheme(withTheme(name)))).themes ?? {})).toEqual([name, 'paper']);
      // Design token files allow no braces and dots in a group's name, and no `$` before it.
      const groups = Object.keys(JSON.parse(exportTheme(withTheme(name), 'dtcg')));
      expect(groups).toHaveLength(3);
      expect(groups.join('\n')).not.toMatch(/^\$|[{}.]/m);
    });
  }
});

describe('what a theme does not read is left out', () => {
  const plain = buildThemeCss({ seed });
  for (const [what, config] of Object.entries({
    'a schema address': { $schema: 'https://example.com/theme.json', seed },
    'a note': { '// note': 'our brand, 2026', seed },
    'a note in a group': { seed, shadow: { note: 'softer than before' }, radius: { 'why?': 12 } },
    'null, as JSON writes "not set"': { seed, name: null, secondary: null, surface: null, dark: null, themes: null, radius: { base: null }, typography: { font: null }, components: { button: null } },
    'a name of a list that is not on it': { seed, contrast: 'high', scheme: 'night', radius: 'round', density: 'dense', motion: 'fast', typography: { font: 'Comic' } },
    'a pin, a status and a component that are none': { seed, pins: { 'acent-9': '#f00', 'accent-13': '#f00' }, status: { error: '#f00' }, components: { '// buttons': 'soft', 'card: red; --x': { surface: 'flat' }, card: { 'a}b': 'flat' } } },
    'an empty text, as a form gives it': { seed, name: '', secondary: '', harmony: '', typography: { font: '', sans: '' }, radius: { base: '' }, components: { button: { variant: '' } } },
  })) {
    test(what, async () => {
      expect(buildThemeCss(loaded(config))).toBe(plain);
      expect(buildThemeCss(await decodeTheme(await encodeTheme(loaded(config))))).toBe(plain);
      expect(auditTheme(loaded(config))).toEqual(auditTheme({ seed }));
      for (const { id } of EXPORT_FORMATS) expect(() => exportTheme(loaded(config), id)).not.toThrow();
    });
  }
});

describe('values', () => {
  test('a grey colour object has no hue in some colour libraries', () => {
    expect(buildThemeCss(loaded({ seed: { mode: 'oklch', l: 0.6, c: 0 } }))).toBe(buildThemeCss({ seed: { l: 0.6, c: 0, h: 0 } }));
  });
  test('a number may be written as text', () => {
    expect(buildThemeCss(loaded({ seed, radius: { base: '12' }, density: '0.9', neutralChroma: '0.02', typography: { growth: '1.1' } })))
      .toBe(buildThemeCss({ seed, radius: { base: 12 }, density: 0.9, neutralChroma: 0.02, typography: { growth: 1.1 } }));
    expect(buildThemeCss(loaded({ seed, components: { slider: { step: 0.5 } } }))).toContain('--pm-default-slider-step: 0.5;');
  });
  test('a quoted font may have any name, and a list any line breaks', () => {
    for (const font of ['M+ 1p', 'AT&T Aleck Sans', 'B&W Sans', 'Foo/Bar', "Dom's Hand", 'नोटो सान्स', 'ヒラギノ角ゴ・ProN W3', 'Grüße!'])
      expect(buildThemeCss({ seed, typography: { sans: `"${font}", sans-serif` } })).toContain(`--pm-font-sans: "${font}", sans-serif;`);
    expect(buildThemeCss({ seed, typography: { sans: 'Inter,\n    नोटो,\n    sans-serif' } })).toContain('--pm-font-sans: Inter, नोटो, sans-serif;');
  });
  test('what would write CSS of its own is refused, and the message names the field and what it takes', () => {
    for (const [config, message] of [
      [{ seed, typography: { sans: 'Inter; } body { color: red' } }, /theme\.typography\.sans\..*font names/],
      [{ seed, typography: { sans: '"a\\", b' } }, /theme\.typography\.sans\./],
      [{ seed, typography: { sans: '"a' } }, /theme\.typography\.sans\./],
      [{ seed, typography: { sans: '"</style>"' } }, /theme\.typography\.sans\./],
      [{ seed, typography: { sans: 'url(x)' } }, /theme\.typography\.sans\./],
      [{ seed, typography: { sans: 'M+ 1p' } }, /theme\.typography\.sans\..*quotes/],
      [{ seed, components: { card: { surface: 'flat; color: red' } } }, /theme\.components\.card\.surface\./],
      [{ seed, radius: { base: '12px; }' } }, /theme\.radius\.base\..*a number/],
      [{ seed, surface: 'Glass' }, /theme\.surface\..*one of flat, outline, gradient, glass, neumorphic/],
      [{ seed, harmony: 'tetradic' }, /theme\.harmony\..*mono/],
      [{ seed, currentMark: 'underline' }, /theme\.currentMark\..*track, bar/],
      [{ seed, status: { danger: 'red' } }, /theme\.status\.danger\..*colour/],
      [{ seed, themes: { 'High contrast': { seed: 'black' } } }, /theme\.themes\["High contrast"\]\.seed\..*colour/],
      [{ seed: 'red' }, /theme\.seed\..*colour/],
      [{ name: 'No seed' }, /theme\.seed\..*colour/],
    ] as const) {
      expect(() => parseThemeConfig(config)).toThrow(message);
      expect(() => buildThemeCss(loaded(config))).toThrow(message);
    }
  });
});

test('a stylesheet for each named theme keeps any name to its quotes', () => {
  const themes = Object.fromEntries(NAMES.map((name) => [name, { seed }]));
  const files = buildThemeFiles({ seed, themes });
  expect(files.themes.map((theme) => theme.name)).toEqual(Object.keys(themes));
  for (const { name, css } of files.themes) {
    expect(css, name).not.toContain('</');
    transform({ filename: 'theme.css', code: Buffer.from(css), errorRecovery: false });
  }
});
