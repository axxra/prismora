import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildThemeCss } from '@prismora/elements/theme';
import { FONTS, FONT_PAIRINGS, type FontPairingId, pairingFonts } from '../src';

const css = (f: string) => readFileSync(join(import.meta.dir, '../css', f), 'utf8');
const fontsource = (slug: string, file: string) => join(import.meta.dir, '../node_modules/@fontsource-variable', slug, file);

describe('fonts', () => {
  test('every font file imports a Fontsource file that exists and registers the family we name', () => {
    for (const [name, info] of Object.entries(FONTS)) {
      const imports = [...css(`${name}.css`).matchAll(/@import '@fontsource-variable\/([^/]+)\/([^']+)'/g)];
      expect(imports.length, name).toBe(info.italic ? 2 : 1);
      for (const [, slug, file] of imports) {
        expect(existsSync(fontsource(slug!, file!)), `${slug}/${file}`).toBe(true);
        expect(readFileSync(fontsource(slug!, file!), 'utf8')).toContain(`font-family: '${info.family}'`);
      }
      const range = readFileSync(fontsource(name, 'index.css'), 'utf8').match(/font-weight: (\d+) (\d+)/)!;
      expect([+range[1]!, +range[2]!], name).toEqual(info.weights as unknown as number[]);
    }
  });

  test('every pairing uses only bundled fonts, and its CSS file imports exactly those', () => {
    const families = new Set(Object.values(FONTS).map((f) => f.family as string));
    for (const id of Object.keys(FONT_PAIRINGS) as FontPairingId[]) {
      for (const fam of Object.values(FONT_PAIRINGS[id].families)) if (fam) expect(families.has(fam), `${id}: ${fam}`).toBe(true);
      const imported = [...css(`pairing-${id}.css`).matchAll(/@import '\.\/([^']+)\.css'/g)].map((m) => m[1]).sort();
      expect(imported, id).toEqual([...pairingFonts(id)].sort());
    }
    expect(pairingFonts('system')).toEqual([]);
    expect([...css('all.css').matchAll(/@import '\.\/([^']+)\.css'/g)].map((m) => m[1]).sort()).toEqual(Object.keys(FONTS).sort());
  });

  test('themes: data-font rules for every pairing; typography.font sets the families; explicit families win', () => {
    const base = buildThemeCss({ seed: '#7c5cff' });
    for (const id of Object.keys(FONT_PAIRINGS)) expect(base).toContain(`[data-font="${id}"]`);
    expect(base).toContain("--pm-font-serif: 'Source Serif 4 Variable'");
    const editorial = buildThemeCss({ seed: '#7c5cff', typography: { font: 'editorial' } });
    expect(editorial).toMatch(/:root[^{]*\{[^}]*--pm-font-display: 'Fraunces Variable'/);
    expect(editorial).toMatch(/:root[^{]*\{[^}]*--pm-font-body: var\(--pm-font-serif\)/);
    const custom = buildThemeCss({ seed: '#7c5cff', typography: { font: 'editorial', display: "'Acme', serif" } });
    expect(custom).toMatch(/:root[^{]*\{[^}]*--pm-font-display: 'Acme', serif/);
  });
});
