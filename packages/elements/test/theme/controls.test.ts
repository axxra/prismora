/**
 * The style controls (controls.ts) are the one list of what an app may tune on a surface. These tests keep the
 * list and the CSS together: every control is read by the CSS, the CSS reads nothing tunable that is not in the
 * list, the system never declares a control itself (so setting one always wins), and a config can only put numbers
 * in range and real colours into the CSS.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { STYLE_COLORS, STYLE_CONTROLS, SURFACES, buildThemeCss, cleanTune, controlDefault, controlValue, controlsFor, noFlashScript, styleDeclarations, toneDeclarations } from '@prismora/elements/theme';

const CSS_DIR = join(import.meta.dir, '../../css/src');
const sheets = [...readdirSync(CSS_DIR), ...readdirSync(join(CSS_DIR, 'components')).map((f) => `components/${f}`)].filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(CSS_DIR, f), 'utf8')).join('\n');
const theme = buildThemeCss({ seed: '#7c5cff' });
const ALL = [...STYLE_CONTROLS, ...STYLE_COLORS];

describe('style controls', () => {
  test('ids and custom properties are unique, defaults are inside the range and on a step', () => {
    expect(new Set(ALL.map((c) => c.id)).size).toBe(ALL.length);
    expect(new Set(ALL.map((c) => c.token)).size).toBe(ALL.length);
    for (const c of STYLE_CONTROLS) {
      for (const value of [c.default, ...Object.values(c.defaults ?? {})]) {
        expect(value).toBeGreaterThanOrEqual(c.min);
        expect(value).toBeLessThanOrEqual(c.max);
        expect(Math.abs(Math.round((value - c.min) / c.step) * c.step + c.min - value)).toBeLessThan(1e-9);
      }
    }
  });

  test('a colour is written in every form that a theme takes: text and { l, c, h }', () => {
    for (const { group, key, token } of STYLE_COLORS) {
      for (const colour of ['oklch(0.3 0.1 20)', { l: 0.3, c: 0.1, h: 20 }]) {
        expect(styleDeclarations({ [group]: { [key]: colour } })).toEqual([`${token}: oklch(30% 0.1 20);`]);
        expect(buildThemeCss({ seed: '#7c5cff', [group]: { [key]: colour } })).toContain(`${token}: oklch(30% 0.1 20);`);
      }
    }
  });

  test('every control is read by the CSS, with what applies when it is not set', () => {
    const css = `${theme}\n${sheets}`;
    for (const c of STYLE_CONTROLS) {
      const read = [...css.matchAll(new RegExp(`var\\(${c.token}, ([^)]+)\\)`, 'g'))].map((m) => m[1]!);
      expect(read.length, c.id).toBeGreaterThan(0);
      // The default the list states is one the CSS really falls back to (the light angle has one per use).
      const stated = [c.default, ...Object.values(c.defaults ?? {})].map((v) => `${v}${c.unit}`);
      expect(read.some((fallback) => stated.includes(fallback)), `${c.id}: ${[...new Set(read)].join(' | ')}`).toBe(true);
    }
    for (const c of STYLE_COLORS) expect(css.includes(`var(${c.token}`), c.id).toBe(true);
  });

  test('the system never declares a control: one that is set always wins', () => {
    // The shadow ink is the theme's own colour (it is declared, per theme); the accessibility fallbacks set the glass opacity.
    // The older preset attributes (data-radius="soft", data-density, data-motion) are a page's own choice of values,
    // deprecated aliases that set controls on purpose: what is left is what the theme declares by itself.
    const own = theme.replace(/[^{}]*\[data-(radius|density|motion)="[a-z]+"\][^{]*\{[^}]*\}/g, '').replace(/@media \(prefers-reduced-motion: reduce\) \{[^{]*\{[^}]*\} *\}/g, '');
    const declared = new Set([...own.matchAll(/(--pm-[a-z0-9-]+)\s*:/g)].map((m) => m[1]!));
    for (const c of ALL) if (c.token !== '--pm-shadow-ink' && c.token !== '--pm-glass-opacity') expect(declared.has(c.token), c.token).toBe(false);
  });

  test('the theme reads nothing tunable that is not a control', () => {
    // The tone (`--pm-tone-*`) is declared by the tone sheet the build writes beside the theme (tools/build-css.ts).
    const declared = new Set([...`${theme}\n${sheets}\n${toneDeclarations().join(' ')}`.matchAll(/(--pm-[a-z0-9-]+)\s*:/g)].map((m) => m[1]!));
    const known = new Set(ALL.map((c) => c.token as string));
    const unknown = [...new Set([...theme.matchAll(/var\((--pm-[a-z0-9-]+)/g)].map((m) => m[1]!))].filter((t) => !declared.has(t) && !known.has(t));
    expect(unknown).toEqual([]);
  });

  test('each surface has the shared controls and its own', () => {
    for (const surface of SURFACES) {
      const ids = controlsFor(STYLE_CONTROLS, surface).map((c) => c.id);
      expect(ids).toContain('shadow.depth');
      expect(ids).toContain('border.width');
      expect(ids.filter((id) => /^(glass|gradient|neumorphic)\./.test(id)).every((id) => id.startsWith(`${surface}.`))).toBe(true);
    }
    expect(controlDefault(STYLE_CONTROLS[0]!, 'neumorphic')).toBe(315);
    expect(controlDefault(STYLE_CONTROLS[0]!, 'flat')).toBe(0);
  });

  test('a config writes numbers in range and real colours, and nothing else', () => {
    expect(styleDeclarations({ shadow: { angle: 315, depth: 1.5 }, border: { width: 2 }, glass: { blur: 4, opacity: 80 }, neumorphic: { curve: -0.5 } })).toEqual([
      '--pm-light-angle: 315deg;', '--pm-shadow-depth: 1.5;', '--pm-border-width: 2px;', '--pm-glass-blur: 4px;', '--pm-glass-opacity: 80%;', '--pm-neu-curve: -0.5;',
    ]);
    // Out of range is brought back in; what is not a number or not a colour is left out (a share link is not trusted).
    expect(styleDeclarations({ shadow: { depth: 99, strength: -4, softness: 'x' as never, color: 'red; } body { display: none' as never }, glass: { tint: '#ff0000' } }))
      .toEqual(['--pm-shadow-depth: 3;', '--pm-shadow-strength: 0;', expect.stringMatching(/^--pm-glass-tint: oklch\([^;{}]+\);$/)]);
    const css = buildThemeCss({ seed: '#7c5cff', surface: 'glass', shadow: { color: '#102040' }, gradient: { from: 'zzz; } body { display: none' as never } });
    expect(css).toMatch(/--pm-shadow-ink: oklch\(/);
    expect(css).not.toContain('zzz');
  });

  test('every named theme draws its surface again, from its own colours and style options', () => {
    const css = buildThemeCss({ seed: '#7c5cff', surface: 'neumorphic', themes: { deep: { shadow: { depth: 2 } }, plain: { seed: '#0ea5e9' } } });
    // A theme can match one rule for its values and another for shared formulas.
    const block = (name: string) => [...css.matchAll(/([^{}]+)\{([^{}]+)\}/g)]
      .filter(([, selectors]) => selectors?.split(',').some((s) => s.trim() === `[data-theme="${name}"]`))
      .map(([, , declarations]) => declarations).join('\n');
    expect(block('plain')).not.toContain('--pm-shadow-depth: 2;');
    expect(block('deep')).toContain('--pm-shadow-depth: 2;');
    expect(block('deep')).toContain('--pm-sf-shadow:');
    expect(block('deep')).toContain('--pm-elevation-3:');
    expect(block('plain')).toContain('--pm-sf-shadow:');
    expect(block('plain')).toContain('--pm-sf-page:');
  });

  test('saved fine-tuning: only controls, as numbers in range', () => {
    expect(cleanTune({ '--pm-shadow-depth': 1.5, '--pm-light-angle': '315deg', '--pm-glass-blur': '999', '--pm-color-fg': 'red', '--pm-shadow-strength': 'url(x)', onload: 'x' }))
      .toEqual({ '--pm-shadow-depth': '1.5', '--pm-light-angle': '315deg', '--pm-glass-blur': '60px' });
    expect(cleanTune({})).toBeNull();
    expect(cleanTune('x')).toBeNull();
    expect(controlValue(STYLE_CONTROLS[1]!, 0.123456)).toBe('0.1235');
  });

  test('the no-flash script applies saved fine-tuning before first paint, and nothing that is not a number', () => {
    const set: Record<string, string> = {};
    const root = { dataset: {}, setAttribute() {}, removeAttribute() {}, style: { getPropertyValue: () => '', setProperty: (k: string, v: string) => { set[k] = v; } } };
    const stored = JSON.stringify({ tune: { '--pm-shadow-depth': '1.5', '--pm-light-angle': '315deg', '--pm-glass-opacity': '80%', '--pm-x': 'red', 'color': '1', '--pm-shadow-ink': 'url(x)', '--pm-border-width': 3 } });
    new Function('document', 'localStorage', noFlashScript)({ documentElement: root }, { getItem: () => stored });
    expect(set).toEqual({ '--pm-shadow-depth': '1.5', '--pm-light-angle': '315deg', '--pm-glass-opacity': '80%' });
  });
});
