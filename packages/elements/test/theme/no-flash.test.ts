/**
 * noFlashScript runs inline in <head> before first paint: it must apply every saved preference to <html>, ignore
 * malformed or hostile values, and never throw (private mode, corrupt storage).
 */
import { describe, expect, test } from 'bun:test';
import { noFlashScript } from '@prismora/elements/theme';

function run(stored: string | null, initial: Record<string, string> = {}, opts: { throws?: boolean } = {}) {
  const attrs = new Map(Object.entries(initial));
  const dataset: Record<string, string> = {};
  const root = {
    dataset,
    setAttribute: (k: string, v: string) => attrs.set(k, v),
    removeAttribute: (k: string) => attrs.delete(k),
  };
  const localStorage = { getItem: () => { if (opts.throws) throw new Error('denied'); return stored; } };
  new Function('document', 'localStorage', noFlashScript)({ documentElement: root }, localStorage);
  return { attrs: Object.fromEntries(attrs), dataset };
}

describe('noFlashScript', () => {
  test('applies mode, theme and visual preferences', () => {
    const r = run(JSON.stringify({ mode: 'dark', theme: 'midnight', surface: 'glass', radius: 'pill', density: 'compact', font: 'editorial', textSize: 'lg' }));
    expect(r.dataset).toEqual({ mode: 'dark', theme: 'midnight' });
    expect(r.attrs).toEqual({ 'data-surface': 'glass', 'data-radius': 'pill', 'data-density': 'compact', 'data-font': 'editorial', 'data-text-size': 'lg' });
  });

  test('system mode leaves the page to prefers-color-scheme', () => {
    expect(run(JSON.stringify({ mode: 'system' })).dataset).toEqual({});
  });

  test('phone layout: native adds mobile, web overrides markup with mobile="false", unset keeps markup', () => {
    expect(run(JSON.stringify({ mobile: 'native' })).attrs).toEqual({ mobile: '' });
    expect(run(JSON.stringify({ mobile: 'web' }), { mobile: '' }).attrs).toEqual({ mobile: 'false' });
    expect(run(JSON.stringify({}), { mobile: '' }).attrs).toEqual({ mobile: '' });
  });

  test('ignores values that are not simple tokens', () => {
    const r = run(JSON.stringify({ mode: 'purple', theme: '"><script>', surface: 'a b', radius: 'x'.repeat(40), mobile: 'yes' }));
    expect(r.dataset).toEqual({});
    expect(r.attrs).toEqual({});
  });

  test('never throws on corrupt storage or blocked storage', () => {
    expect(() => run('{not json')).not.toThrow();
    expect(() => run(null, {}, { throws: true })).not.toThrow();
  });
});
