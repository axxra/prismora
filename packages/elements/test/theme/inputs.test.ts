/**
 * The settings of single elements and layouts (theme/inputs.ts) are one typed list. These tests keep it and the CSS
 * together: every setting a stylesheet reads is in the list, every fallback it reads one with is a default the list
 * states (no part falls back to a value nobody wrote down), and nothing in the list is stale.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { withoutComments } from '../../../../tools/css-rules';
import { INPUTS, STYLE_COLORS, STYLE_CONTROLS, buildThemeCss, toneDeclarations } from '@prismora/elements/theme';

const ROOT = join(import.meta.dir, '../..');
const CSS_DIR = join(ROOT, 'css/src');
const TS_DIR = join(ROOT, 'src/components');
const files = [
  ...readdirSync(CSS_DIR).filter((f) => f.endsWith('.css')).map((f) => join(CSS_DIR, f)),
  ...readdirSync(join(CSS_DIR, 'components')).filter((f) => f.endsWith('.css')).map((f) => join(CSS_DIR, 'components', f)),
  // An element's own styles, written in its module.
  ...readdirSync(TS_DIR).filter((f) => f.endsWith('.ts')).map((f) => join(TS_DIR, f)),
];
const text = files.map((f) => readFileSync(f, 'utf8')).join('\n');
const theme = buildThemeCss({ seed: '#7c5cff' });

/** Every `var(--pm-x, fallback)` read: the property and its fallback (null when it has none). */
function reads(css: string): { token: string; fallback: string | null }[] {
  const out: { token: string; fallback: string | null }[] = [];
  for (const m of css.matchAll(/var\((--pm-[a-z0-9-]+)(?=[\s,)])/g)) {
    let depth = 0;
    let end = m.index;
    for (let i = m.index; i < css.length; i++) {
      if (css[i] === '(') depth++;
      else if (css[i] === ')' && --depth === 0) { end = i; break; }
    }
    const rest = css.slice(m.index + 4 + (m[1] ?? '').length, end).trim();
    out.push({ token: m[1] ?? '', fallback: rest.startsWith(',') ? rest.slice(1).trim().replace(/\s+/g, ' ') : null });
  }
  return out;
}

const all = reads(text);
// What the system declares itself (the theme, the tone, the stylesheets without their comments): tokens, not
// settings. An element writing a setting from an attribute the app gave it (`per-view="3"`) is the app's choice.
const sheetsOnly = files.filter((f) => f.endsWith('.css')).map((f) => withoutComments(readFileSync(f, 'utf8'))).join('\n');
const declared = new Set([...`${theme}\n${sheetsOnly}\n${toneDeclarations().join(' ')}`.matchAll(/(--pm-[a-z0-9-]+)\s*:(?!\s*\{)/g)].map((m) => m[1] ?? ''));
const params = new Set<string>([...STYLE_CONTROLS, ...STYLE_COLORS].map((c) => c.token));
const byToken = new Map<string, (typeof INPUTS)[number]>(INPUTS.map((i) => [i.token, i]));
const defaultsOf = (i: (typeof INPUTS)[number]): readonly string[] => (typeof i.default === 'string' ? [i.default] : i.default);

describe('settings of elements and layouts', () => {
  test('each is listed once, and none is also a theme-wide parameter', () => {
    expect(new Set(INPUTS.map((i) => i.token)).size).toBe(INPUTS.length);
    expect(INPUTS.filter((i) => params.has(i.token)).map((i) => i.token)).toEqual([]);
  });

  test('every setting a stylesheet reads is in the list', () => {
    const unlisted = [...new Set(all.filter((r) => r.fallback !== null && !declared.has(r.token) && !params.has(r.token) && !byToken.has(r.token)).map((r) => r.token))];
    expect(unlisted, 'add it to INPUTS in src/theme/inputs.ts, with its type, default and one sentence').toEqual([]);
  });

  test('every fallback the CSS reads a setting with is a default the list states', () => {
    const stray = all.flatMap((r) => {
      const i = byToken.get(r.token);
      if (!i || r.fallback === null) return [];
      return defaultsOf(i).includes(r.fallback) ? [] : [`${r.token}: ${r.fallback} (the list says ${defaultsOf(i).join(' | ')})`];
    });
    expect([...new Set(stray)]).toEqual([]);
  });

  test('nothing in the list is stale: each setting and each stated default is read', () => {
    const stale = INPUTS.flatMap((i) => {
      const used = new Set(all.filter((r) => r.token === i.token).map((r) => r.fallback));
      if (!used.size) return [`${i.token}: not read`];
      return defaultsOf(i).filter((d) => !used.has(d)).map((d) => `${i.token}: default ${d} is never a fallback`);
    });
    expect(stale).toEqual([]);
  });

  test('a setting is never declared by the system: one that is set always wins', () => {
    // A layout's data-* step (`.pm-grid[data-min="sm"]`) and the old preset attributes are a page's own choice.
    const own = INPUTS.filter((i) => !('inherits' in i) && declared.has(i.token)).map((i) => i.token);
    expect(own).toEqual([]);
  });
});
