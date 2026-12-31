/**
 * Public API contract. These snapshots are the published surface of the system: element tags with their attributes,
 * events, slots, parts and custom properties; the exports of each JavaScript package; and every `--pm-*` design token.
 *
 * A failure here means the public API changed. That is fine when intended:
 *   - something was ADDED: run `bun test packages/elements/test/contract.test.ts --update-snapshots`;
 *   - something was REMOVED or RENAMED: that breaks users. Keep the old name working with `deprecated()` where you
 *     can, write a migration note in CHANGELOG.md, then update the snapshot.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ApiManifest } from '../src/manifest';
import { MOVED } from '../../cli/src/moved';
import { MANIFEST } from '../src/manifest';
import { SSR } from '../src/ssr';
import { CONTEXT_ATTRS, sharedStyles } from '../src/base';
import * as ELEMENTS from '../src/index';
import { buildThemeCss } from '../src/theme/index';

const PACKAGES = join(import.meta.dir, '../..');
const names = (list: { name: string }[] | undefined) => (list ?? []).map((x) => x.name).sort();

describe('public API contract', () => {
  test('the public manifest describes every context key and every import migration', () => {
    expect(Object.keys(MANIFEST.contextAttributes)).toEqual([...CONTEXT_ATTRS]);
    expect(MANIFEST.moved).toEqual(MOVED);
  });

  test('an attribute that the manifest gives a property has that property on its class', () => {
    // `form` names a form, as on a native button, and `popover` is the browser's own.
    const NONE = ['pm-button form', 'pm-popover popover'];
    const classes = new Map(Object.entries(ELEMENTS));
    const without = MANIFEST.components.flatMap((c) => {
      const made = classes.get(c.className);
      if (typeof made !== 'function') return [`${c.tag} has no class ${c.className}`];
      return c.attributes.filter((a) => !(a.property in made.prototype)).map((a) => `${c.tag} ${a.property}`);
    });
    expect(without).toEqual(NONE);
  });

  test('elements: tags, attributes, events, slots, parts and custom properties', () => {
    const manifest = JSON.parse(readFileSync(join(PACKAGES, 'elements/components.json'), 'utf8')) as ApiManifest;
    const api = Object.fromEntries(manifest.components.map((c) => [c.tag, {
      attributes: (c.attributes ?? []).map((a) => `${a.name}${a.type === 'enum' ? `: ${(a.values ?? []).join(' | ')}` : `: ${a.type}`}`).sort(),
      events: names(c.events), slots: names(c.slots), parts: names(c.parts), cssProperties: names(c.cssProperties), methods: [...c.methods].sort(),
    }]).sort(([a], [b]) => (a! < b! ? -1 : 1)));
    expect(api).toMatchSnapshot();
  });

  test('package exports', async () => {
    const surface: Record<string, { paths: string[]; names: string[] }> = {};
    // Wrappers (elements/react, vue, svelte, solid, angular) are generated from the element manifest above; the CLI has no exports.
    for (const [pkg, entry] of [['mcp', 'src/tools.ts']] as const) {
      const json = JSON.parse(readFileSync(join(PACKAGES, pkg, 'package.json'), 'utf8')) as { exports: Record<string, unknown> };
      surface[`@prismora/${pkg}`] = { paths: Object.keys(json.exports).sort(), names: Object.keys(await import(join(PACKAGES, pkg, entry))).sort() };
    }
    // Subpaths of @prismora/elements with code of their own (packages of their own until 0.7, docs/rfcs/0001-one-package.md).
    for (const sub of ['color', 'tokens', 'motion', 'theme']) {
      surface[`@prismora/elements/${sub}`] = { paths: [], names: Object.keys(await import(`../src/${sub}/index`)).sort() };
    }
    const elements = JSON.parse(readFileSync(join(PACKAGES, 'elements/package.json'), 'utf8')) as { exports: Record<string, unknown> };
    surface['@prismora/elements'] = {
      paths: Object.keys(elements.exports).sort(),
      // Helper modules people import by path (base, sheet, toast, confirm, version), and two with no path of their
      // own: `deprecate` is reached through the index, `shared` is what every copy of the package on a page has to
      // agree on. The element classes are covered by the tag list.
      names: (await Promise.all(['base', 'sheet', 'toast', 'confirm', 'shared', 'deprecate', 'version'].map(async (m) => Object.keys(await import(`../src/${m}`)).map((n) => `${m}: ${n}`)))).flat().sort(),
    };
    for (const pkg of ['fonts', 'icons']) {
      const json = JSON.parse(readFileSync(join(PACKAGES, pkg, 'package.json'), 'utf8')) as { exports: Record<string, unknown> };
      surface[`@prismora/${pkg}`] = { paths: Object.keys(json.exports).sort(), names: [] };
    }
    expect(surface).toMatchSnapshot();
  });

  test('design tokens', () => {
    const css = buildThemeCss({ seed: '#7c5cff' });
    const tokens = [...new Set([...css.matchAll(/(--pm-[a-z0-9-]+)\s*:/g)].map((m) => m[1]!))].sort();
    expect(tokens.length).toBeGreaterThan(150);
    expect(tokens).toMatchSnapshot();
  });

  test('every token the CSS reads is defined', () => {
    const cssDir = join(PACKAGES, 'elements/css/src');
    const files = [...readdirSync(cssDir), ...readdirSync(join(cssDir, 'components')).map((f) => `components/${f}`)].filter((f) => f.endsWith('.css'));
    const sheets = files.map((f) => [f, readFileSync(join(cssDir, f), 'utf8')] as const);
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : d.name.endsWith('.ts') ? [join(dir, d.name)] : []));
    // Definitions: theme output, declarations and @property rules in the CSS, the combined shadow sheets (tone
    // context), and properties the elements set from script or in their own shadow styles.
    const sources = [
      buildThemeCss({ seed: '#7c5cff' }), sharedStyles.cssText, ...sheets.map(([, s]) => s),
      ...walk(join(PACKAGES, 'elements/src')).filter((f) => !f.includes('/patterns/') && !f.includes('/styles/')).map((f) => readFileSync(f, 'utf8')),
    ].join('\n');
    const defined = new Set([...sources.matchAll(/(--pm-[a-z0-9-]+)\s*:/g), ...sources.matchAll(/@property\s+(--pm-[a-z0-9-]+)/g), ...sources.matchAll(/setProperty\(\s*['"`](--pm-[a-z0-9-]+)/g), ...sources.matchAll(/['"`](--pm-[a-z0-9-]+)['"`]\s*[:,\]]/g)].map((m) => m[1]!));
    // Theme-wide token families: a misspelt name here is a bug even with a fallback, because the theme never reaches it.
    const GLOBAL = /^--pm-(color|space|radius|font|duration|ease|elevation|shadow|z|leading|tracking)-/;
    const missing: string[] = [];
    for (const [file, sheet] of sheets) {
      for (const m of sheet.matchAll(/var\(\s*(--pm-[a-z0-9-]+)\s*([,)])/g)) {
        if (!defined.has(m[1]!) && (m[2] === ')' || GLOBAL.test(m[1]!))) missing.push(`${file}: ${m[1]}`);
      }
    }
    // The same theme-wide families wherever else they are read: element styles, templates and the site.
    const walkAll = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walkAll(join(dir, d.name)) : /\.(ts|svelte|css)$/.test(d.name) ? [join(dir, d.name)] : []));
    for (const file of [...walkAll(join(PACKAGES, 'elements/src')), ...walkAll(join(PACKAGES, '../apps/site/src'))]) {
      if (file.includes('/elements/src/styles/')) continue;
      for (const m of readFileSync(file, 'utf8').matchAll(/var\(\s*(--pm-[a-z0-9-]+)\s*[,)]/g)) {
        if (!defined.has(m[1]!) && GLOBAL.test(m[1]!)) missing.push(`${file.slice(PACKAGES.length - 8)}: ${m[1]}`);
      }
    }
    expect([...new Set(missing)]).toEqual([]);
  });

  test('VERSION matches package.json in every package that exports it', () => {
    for (const pkg of readdirSync(PACKAGES)) {
      let source: string;
      try { source = readFileSync(join(PACKAGES, pkg, 'src/version.ts'), 'utf8'); } catch { continue; }
      const { version } = JSON.parse(readFileSync(join(PACKAGES, pkg, 'package.json'), 'utf8')) as { version: string };
      expect(source, pkg).toContain(`VERSION = '${version}'`);
    }
  });
});

test('every published element has exactly one rendering group', () => {
  const classified: string[] = [...SSR.shadow, ...SSR.light, ...SSR.client];
  expect(classified.sort()).toEqual(MANIFEST.components.map((c) => c.tag).sort());
});
