/**
 * A parameter set below the page (`style="--pm-radius: 16px"`) reaches the tokens built from it where `data-tune` is:
 * which parameters need it is a list (tuned.ts), compared here with the tokens themselves. What is drawn is compared in
 * a browser by tests/theme-follow.test.ts.
 */
import { describe, expect, test } from 'bun:test';
import { STYLE_CONTROLS, pmStyle } from '@prismora/elements/theme';
import { RADIUS_ALIASES, tunedDeclarations } from '@prismora/elements/tokens';
import { currentWidthDeclarations } from '../../src/theme/current';
import { tuneFromStyle, tuneOf } from '../../src/tuned';

/** As much of an element as the switch reads and writes. */
function element(attributes: Record<string, string> = {}) {
  const all = new Map(Object.entries(attributes));
  const styles = new Map<string, string>();
  const write = () => { if (styles.size) all.set('style', [...styles].map(([k, v]) => `${k}: ${v};`).join(' ')); else all.delete('style'); };
  const el = {
    getAttribute: (name: string) => all.get(name) ?? null,
    setAttribute: (name: string, value: string) => { all.set(name, value); },
    removeAttribute: (name: string) => { all.delete(name); },
    style: {
      setProperty: (name: string, value: string) => { styles.set(name, value); write(); },
      removeProperty: (name: string) => { styles.delete(name); write(); return ''; },
    },
  };
  return { el: el as unknown as HTMLElement, all };
}

describe('the switch of a tuned section', () => {
  test('it is set for exactly the parameters that other tokens are built from', () => {
    const built = [...tunedDeclarations(), ...currentWidthDeclarations()].join('\n');
    const wrong = STYLE_CONTROLS.filter(({ token }) => {
      const read = new RegExp(`var\\(${token}[,)]`).test(built);
      return read !== !!tuneOf(element({ style: `color: red; ${token}: 1` }).el);
    });
    expect(wrong.map((c) => c.token)).toEqual([]);
    expect(tuneOf(element().el)).toBeUndefined();
    expect(tuneOf(element({ style: 'color: var(--pm-radius)' }).el)).toBeUndefined();
  });

  test('an element takes its own switch off again, and leaves an author\'s', () => {
    const own = element({ style: '--pm-density: 0.8' });
    tuneFromStyle(own.el);
    expect(own.all.get('data-tune')).toBe('style');
    tuneFromStyle(own.el);
    expect(own.all.get('data-tune')).toBe('style');
    own.all.delete('style');
    tuneFromStyle(own.el);
    expect(own.all.has('data-tune')).toBe(false);

    const written = element({ 'data-tune': '' });
    tuneFromStyle(written.el);
    expect(written.all.get('data-tune')).toBe('');
    written.all.set('style', '--pm-radius: 4px');
    tuneFromStyle(written.el);
    expect(written.all.get('data-tune')).toBe('');
  });

  test('pmStyle() with an element writes the settings and the switch, and takes off what is not set any more', () => {
    const { el, all } = element();
    expect(pmStyle({ '--pm-radius': '16px', '--pm-density': 1.1 }, el)).toBe('--pm-radius: 16px; --pm-density: 1.1');
    expect(all.get('style')).toBe('--pm-radius: 16px; --pm-density: 1.1;');
    expect(all.get('data-tune')).toBe('style');
    pmStyle({ '--pm-radius': undefined, '--pm-density': undefined, '--pm-dialog-width': '40rem' }, el);
    expect(all.get('style')).toBe('--pm-dialog-width: 40rem;');
    expect(all.has('data-tune')).toBe(false);
  });

  test('each name of a corner setting sets the same numbers, so that no name keeps one of another', () => {
    const keys = Object.values(RADIUS_ALIASES).map((set) => Object.keys(set).sort().join(' '));
    expect([...new Set(keys)]).toEqual(['base control']);
  });
});
