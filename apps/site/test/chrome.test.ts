/**
 * The site header is drawn once, from what is on `<html>` before the first paint (tests/site.test.ts checks that in a
 * browser). Here: the parts of it that a stylesheet or the inline script must keep in step with the theme code.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { noFlashScript, type ThemeState } from '@prismora/elements/theme';
import { EARLY_INSTALL, NO_FLASH } from '../src/lib/head-scripts.ts';
import { samePrefs } from '../src/lib/prefs.ts';
import { withoutComments } from '../../../tools/css-rules.ts';

const css = withoutComments(readFileSync(join(import.meta.dir, '../src/site.css'), 'utf8'));

describe('the dot on Display settings', () => {
  // site.css shows it while <html> carries a saved choice. A choice the theme code learns to save must be in that
  // list, or it leaves no dot.
  const rule = css.match(/:root:not\(([^{]+)\) \.site-changed-dot \{ display: none; \}/)?.[1] ?? '';
  test('is hidden only when <html> has none of the attributes a saved choice is written to', () => {
    expect(rule).not.toBe('');
    // Every attribute the no-flash script writes: the mode and theme (as dataset properties), each preference, the phone layout.
    const written = [...noFlashScript.matchAll(/"(data-[a-z-]+)"/g)].map((m) => m[1]!);
    expect(written.length).toBeGreaterThan(5);
    for (const attribute of ['data-mode', 'data-theme', ...written, 'mobile']) expect(rule, attribute).toContain(`[${attribute}]`);
    // The style controls are inline custom properties, and the site's own choice is the reading direction.
    expect(rule).toContain('[style*="--pm-"]');
    expect(rule).toContain('[dir="rtl"]');
  });
});

describe('the script in <head>', () => {
  function run(stored: Record<string, string>, platform: string) {
    const dataset: Record<string, string> = {};
    const root = { dataset, dir: '', setAttribute() {}, style: { setProperty() {} } };
    new Function('document', 'localStorage', 'navigator', NO_FLASH)({ documentElement: root }, { getItem: (key: string) => stored[key] ?? null }, { platform });
    return root;
  }
  test('puts a saved reading direction and an Apple keyboard on <html> before the first paint', () => {
    expect(run({}, 'Linux x86_64')).toMatchObject({ dir: '', dataset: {} });
    expect(run({ 'pm-site-dir': 'rtl' }, 'Win32').dir).toBe('rtl');
    expect(run({ 'pm-site-dir': 'ltr' }, 'Win32').dir).toBe('');
    expect(run({}, 'MacIntel').dataset).toEqual({ apple: '' });
    expect(run({}, 'iPhone').dataset).toEqual({ apple: '' });
  });
});

describe('samePrefs', () => {
  const untouched: ThemeState = { mode: 'system', theme: null, font: null, surface: null, radius: null, density: null, motion: null, textSize: null, transition: null, mobile: null, tune: null };
  test('what the site starts from is what a ThemeController holds for a visitor who saved nothing', () => {
    expect(samePrefs({ mode: 'system', theme: null }, untouched)).toBe(true);
    expect(samePrefs(untouched, { mode: 'system', theme: null })).toBe(true);
  });
  test('any saved choice is a difference', () => {
    expect(samePrefs({ mode: 'system', theme: null }, { ...untouched, mode: 'dark' })).toBe(false);
    expect(samePrefs({ mode: 'system', theme: null }, { ...untouched, theme: 'ocean' })).toBe(false);
    expect(samePrefs({ mode: 'system', theme: null }, { ...untouched, mobile: 'native' })).toBe(false);
    expect(samePrefs({ mode: 'system', theme: null }, { ...untouched, font: 'editorial' })).toBe(false);
    expect(samePrefs({ mode: 'system', theme: null }, { ...untouched, tune: { '--pm-shadow-depth': '1.5' } })).toBe(false);
    expect(samePrefs({ ...untouched, tune: { '--pm-shadow-depth': '1.5' } }, { ...untouched, tune: { '--pm-shadow-depth': '2' } })).toBe(false);
  });
  test('the order of the choices does not matter', () => {
    expect(samePrefs({ mode: 'dark', theme: 'ocean', tune: { '--pm-shadow-depth': '1.5', '--pm-light-angle': '315deg' } }, { tune: { '--pm-light-angle': '315deg', '--pm-shadow-depth': '1.5' }, theme: 'ocean', mode: 'dark' })).toBe(true);
  });
});

test('the install command adopts an older selection once and ignores invalid or blocked storage', () => {
  const run = new Function('document', 'localStorage', EARLY_INSTALL);
  const stored = new Map([['pm-site-pm', 'pnpm']]);
  const storage = { getItem: (key: string) => stored.get(key), setItem: (key: string, value: string) => stored.set(key, value) };
  const choice = () => {
    const dataset: Record<string, string> = {};
    run({ documentElement: { dataset } }, storage);
    return dataset['manager'];
  };
  expect(choice()).toBe('pnpm');
  expect(stored.get('pm-code-variants')).toBe('{"install":"pnpm"}');
  stored.set('pm-code-variants', '{"install":"bun"}');
  expect(choice()).toBe('bun');
  stored.set('pm-code-variants', '{"install":["yarn"]}');
  expect(choice()).toBeUndefined();
  stored.set('pm-code-variants', 'invalid');
  expect(choice()).toBeUndefined();
  expect(() => run({}, { getItem() { throw new Error('blocked'); } })).not.toThrow();
});
