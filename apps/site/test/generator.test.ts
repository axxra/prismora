/** The generator's own rules, without a browser (tests/site.test.ts has the page). */
import { DEFAULT_THEME, buildThemeCss } from '@prismora/elements/theme';
import { describe, expect, test } from 'bun:test';
import { DEFAULT_CONFIG, freeName, previewCss } from '../src/lib/generator/model';

describe('the preview of the theme generator', () => {
  const css = previewCss({ ...DEFAULT_CONFIG, surface: 'neumorphic', themes: { ocean: { seed: '#0369a1', surface: 'glass' } } }, '.preview');

  test('is one block for its scope: nothing in it can reach the site around', () => {
    const open = '@layer pm.themes {\n@scope (.preview) {\n';
    expect(css.startsWith(open)).toBe(true);
    let depth = 0;
    const closed: number[] = [];
    for (const [i, char] of [...css].entries()) {
      if (char === '{') depth++;
      if (char === '}' && --depth < 2) closed.push(i);
    }
    // Only the last two braces close the scope and the layer.
    expect(closed).toEqual([css.trimEnd().length - 3, css.trimEnd().length - 1]);
    expect(css).not.toMatch(/:root|\bhtml\b/);
  });

  test('starts with no parameter set: a value of the site would be taken for one of the theme', () => {
    expect(css).toContain('--pm-radius: initial;');
    expect(css).not.toContain('--pm-motion-scale: initial;');
    expect(css.indexOf('--pm-radius: initial;')).toBeLessThan(css.indexOf('--pm-accent-9:'));
  });
});

test('a theme that nobody changed is the theme every app starts with', () => {
  expect(buildThemeCss({ ...DEFAULT_CONFIG, name: '' })).toBe(buildThemeCss({ ...DEFAULT_THEME, name: '' }));
});

test('a second theme with the same name gets a number', () => {
  expect(freeName('Shop', [])).toBe('Shop');
  expect(freeName('Shop', ['Shop'])).toBe('Shop 2');
  expect(freeName('Shop', ['Shop', 'Shop 2'])).toBe('Shop 3');
});
