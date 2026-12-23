/**
 * noFlashScript runs inline in <head> before first paint: it must apply every saved preference to <html>, ignore
 * malformed or hostile values, and never throw (private mode, corrupt storage).
 */
import { describe, expect, test } from 'bun:test';
import { noFlashScript, themeSwitchFallback } from '@prismora/elements/theme';
import { savedByController } from '../../../../tests/fixtures/inline-scripts';

function run(stored: string | null, initial: Record<string, string> = {}, opts: { throws?: boolean } = {}) {
  const attrs = new Map(Object.entries(initial));
  const root = {
    getAttribute: (k: string) => attrs.get(k) ?? null,
    setAttribute: (k: string, v: string) => attrs.set(k, v),
    removeAttribute: (k: string) => attrs.delete(k),
  };
  const localStorage = { getItem: () => { if (opts.throws) throw new Error('denied'); return stored; } };
  new Function('document', 'localStorage', noFlashScript)({ documentElement: root }, localStorage);
  return { attrs: Object.fromEntries(attrs) };
}

describe('noFlashScript', () => {
  test('applies mode, theme and visual preferences', () => {
    const r = run(JSON.stringify({ mode: 'dark', theme: 'midnight', surface: 'glass', radius: 'pill', density: 'compact', font: 'editorial', textSize: 'lg' }));
    expect(r.attrs).toEqual({ 'data-mode': 'dark', 'data-theme': 'midnight', 'data-surface': 'glass', 'data-radius': 'pill', 'data-density': 'compact', 'data-font': 'editorial', 'data-text-size': 'lg' });
  });

  test('system mode leaves the page to prefers-color-scheme, also one that was written with a mode', () => {
    expect(run(JSON.stringify({ mode: 'system' })).attrs).toEqual({});
    expect(run(JSON.stringify({ mode: 'system' }), { 'data-mode': 'dark' }).attrs).toEqual({});
    // A controller up to 0.16 saved `system` when nobody had chosen a mode, and null for every other choice not made.
    expect(run(savedByController({ surface: 'glass' }), { 'data-mode': 'dark' }).attrs).toEqual({ 'data-mode': 'dark', 'data-surface': 'glass' });
  });

  test('phone layout: native adds mobile, web overrides markup with mobile="false", unset keeps markup', () => {
    expect(run(JSON.stringify({ mobile: 'native' })).attrs).toEqual({ mobile: '' });
    expect(run(JSON.stringify({ mobile: 'web' }), { mobile: '' }).attrs).toEqual({ mobile: 'false' });
    expect(run(JSON.stringify({}), { mobile: '' }).attrs).toEqual({ mobile: '' });
  });

  test('what the page was written with is kept where a saved choice goes over it, for a reset to put back', () => {
    const run2 = (stored: object, mobile: string | null, depth: string) => {
      const inline: Record<string, string> = depth ? { '--pm-shadow-depth': depth } : {};
      const root: Record<string, unknown> = {
        dataset: {},
        getAttribute: () => mobile,
        setAttribute() {},
        style: { getPropertyValue: (k: string) => inline[k] ?? '', setProperty: (k: string, v: string) => { inline[k] = v; } },
      };
      new Function('document', 'localStorage', noFlashScript)({ documentElement: root }, { getItem: () => JSON.stringify(stored) });
      return root.__pmAuthored;
    };
    expect(run2({ mobile: 'web', tune: { '--pm-shadow-depth': '1.5' } }, '', '0.4')).toEqual({ mobile: '', tune: { '--pm-shadow-depth': '0.4' }, prefs: {} });
    expect(run2({ mobile: 'native', tune: { '--pm-shadow-depth': '1.5' } }, null, '')).toEqual({ mobile: null, tune: { '--pm-shadow-depth': '' }, prefs: {} });
    // The page's forced mode and named theme also survive a preference reset.
    expect(run2({ mode: 'dark' }, 'light', '0.4')).toEqual({ tune: {}, prefs: { 'data-mode': 'light' } });
    expect(run2({ theme: 'ocean' }, 'forest', '0.4')).toEqual({ tune: {}, prefs: { 'data-theme': 'forest' } });
    // A saved preference over one the page has (data-motion="reduced" here): the page's is kept for a reset.
    expect(run2({ motion: 'full' }, 'reduced', '')).toEqual({ tune: {}, prefs: { 'data-motion': 'reduced' } });
  });

  test('ignores values that are not simple tokens', () => {
    const r = run(JSON.stringify({ mode: 'purple', theme: 5, surface: 'a b', radius: 'x'.repeat(40), mobile: 'yes' }));
    expect(r.attrs).toEqual({});
    expect(run(JSON.stringify({ theme: '' })).attrs).toEqual({});
  });

  test('a theme may have any name', () => {
    for (const theme of ['Midnight', 'brand_2', "Ali's theme", 'समुद्र 🌊', '"><script>', 'a name that is longer than thirty-two letters'])
      expect(run(JSON.stringify({ theme })).attrs).toEqual({ 'data-theme': theme });
  });

  test('never throws on corrupt storage or blocked storage', () => {
    expect(() => run('{not json')).not.toThrow();
    expect(() => run(null, {}, { throws: true })).not.toThrow();
  });
});

test('a server can render the default switch without registering an element', () => {
  const markup = themeSwitchFallback();
  expect(markup).toContain('aria-hidden="true"');
  expect([...markup.matchAll(/data-pm-mode="(\w+)"/g)].map((entry) => entry[1])).toEqual(['light', 'dark', 'system']);
  expect(markup.match(/<path d=/g)).toHaveLength(3);
  expect(markup).not.toContain('<input');
});
