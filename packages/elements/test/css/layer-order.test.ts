/**
 * The order of Prismora's layers is set once where the sheets of an element meet: the foundation, first in every
 * shadow root (every element's styles start from PmElement's), and layers.ts, first of what register.ts adopts into
 * the document. An element's own sheets do not repeat it.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROLES } from '../../src/color/palette';
import shadowTones from '../../src/styles/tone';
import { toneColorDeclarations } from '../../src/theme/build';

const styles = join(import.meta.dir, '../../src/styles');
const components = join(import.meta.dir, '../../src/components');
const sheet = (name: string) => readFileSync(join(import.meta.dir, '../../css/dist', name), 'utf8');

describe('layer order', () => {
  test('both document foundations reserve the theme layer before component rules', () => {
    const base = sheet('base.css');
    const layout = sheet('layout.css');
    expect(base).not.toContain('--pm-color-accent-solid:');
    expect(base).not.toContain('.pm-stack');
    expect(base).not.toContain('.pm-prose');
    expect(base).not.toContain('@font-face');
    expect(base).toContain('.pm-visually-hidden');
    expect(base).toContain('[data-elevation=');
    expect(layout).toContain('.pm-stack');
    expect(layout).not.toContain('.pm-visually-hidden');
    const core = sheet('foundation-core.css');
    const original = sheet('foundation.css');
    for (const css of [core, original]) {
      const theme = css.indexOf('@layer pm.themes');
      expect(theme).toBeGreaterThan(css.indexOf('@layer pm.base'));
      expect(theme).toBeLessThan(css.indexOf('@layer pm.components'));
      expect(css).toContain('.pm-stack');
      expect(css).toContain('.pm-prose');
      expect(css).toContain('[data-elevation=');
      expect(css).not.toContain('.pm-button{');
    }
    expect(core).not.toContain('@layer pm.themes{');
    expect(core).not.toContain('--pm-color-accent-solid:');
    expect(original).toContain('--pm-color-accent-solid:');
  });

  test('document recipes keep public selectors and leave shadow-only parts to their own sheets', () => {
    for (const css of [sheet('core.css'), sheet('prismora.css')]) {
      expect(css).not.toContain('.pm-wizard-title');
      expect(css).not.toContain('.pm-kanban-card');
      expect(css).toContain('.pm-chart-plot');
      expect(css).toContain('.pm-command-search');
    }
    expect(sheet('components/wizard.css')).toContain('.pm-wizard-title');
    expect(sheet('components/kanban.css')).toContain('.pm-kanban-card');
  });

  test('the foundation and layers.ts declare it, and no other element sheet does', async () => {
    const declared: string[] = [];
    for (const file of readdirSync(styles)) {
      if (!file.endsWith('.ts')) continue;
      const sheet: { default: { cssText: string } } = await import(join(styles, file));
      if (/^@layer pm\.reset[,;]/.test(sheet.default.cssText)) declared.push(file.slice(0, -3));
    }
    expect(declared.sort()).toEqual(['foundation', 'layers']);
  });

  test('every shadow tone matches its document declarations, including neutral surface fills', () => {
    for (const role of ROLES) {
      const declarations = toneColorDeclarations(role).join('').replaceAll(': ', ':').slice(0, -1);
      expect(shadowTones.cssText).toContain(`:where([data-tone=${role}]){${declarations}}`);
    }
  });

  test('every element\'s styles start from those of PmElement (the foundation first)', () => {
    const own = readdirSync(components).filter((f) => f.endsWith('.ts')).flatMap((f) =>
      [...readFileSync(join(components, f), 'utf8').matchAll(/static override styles = \[(?!\.\.\.Pm[A-Za-z]+\.styles)/g)].map(() => f));
    expect(own).toEqual([]);
  });

  test('every shadow template that sets its own tone adopts the local tone rules', () => {
    const missing: string[] = [];
    for (const file of readdirSync(components).filter((f) => f.endsWith('.ts'))) {
      const source = readFileSync(join(components, file), 'utf8').replace(/^\s*(?:\*|\/\/).*$/gm, '');
      for (const part of source.split('export class Pm')) {
        if (part.includes('static override styles') && part.includes('data-tone') && !/\.styles, toneCss,/.test(part)) missing.push(file);
      }
    }
    expect(missing).toEqual([]);
  });

  test('the document gets the order before a light-DOM element\'s sheets', () => {
    expect(readFileSync(join(import.meta.dir, '../../src/register.ts'), 'utf8')).toContain('[layersCss, ...styles]');
  });
});
