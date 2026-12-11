import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MOVED, MOVED_PACKAGES, movedImport, movedMessage } from '../src/moved';

test('every import path of a moved package has its new path', () => {
  expect(movedImport('@prismora/css')).toBe('@prismora/elements/css');
  expect(movedImport('@prismora/css/foundation.css')).toBe('@prismora/elements/css/foundation.css');
  expect(movedImport('@prismora/css/components/app-bar.css')).toBe('@prismora/elements/css/components/app-bar.css');
  expect(movedImport('@prismora/css/src/components/app.css')).toBe('@prismora/elements/css/src/components/app.css');
  expect(movedImport('@prismora/theme/browser')).toBe('@prismora/elements/theme/browser');
  expect(movedImport('@prismora/react')).toBe('@prismora/elements/react');
  // Not moved, or not an entry point the package had.
  expect(movedImport('@prismora/icons')).toBeUndefined();
  expect(movedImport('@prismora/elements/button')).toBeUndefined();
  expect(movedImport('@prismora/reactive')).toBeUndefined();
  expect(movedImport('@prismora/theme/runtime')).toBeUndefined();
});

test('each moved package has a main entry and a deprecation that names it', () => {
  expect(MOVED_PACKAGES).toHaveLength(10);
  for (const name of MOVED_PACKAGES) {
    expect(MOVED[name]?.['.']).toStartWith('@prismora/elements/');
    expect(movedMessage(name)).toBe(`Moved into @prismora/elements: import from '${MOVED[name]?.['.']}'`);
  }
});

test('the new paths are exports of @prismora/elements', async () => {
  const pkg = (await Bun.file(new URL('../../elements/package.json', import.meta.url)).json()) as { exports: Record<string, unknown> };
  for (const entries of Object.values(MOVED)) {
    for (const target of Object.values(entries)) expect(Object.keys(pkg.exports), target).toContain(`.${target.slice('@prismora/elements'.length)}`);
  }
});

test('the upgrade guide has a row for every moved import path', () => {
  const guide = readFileSync(join(import.meta.dir, '../../../apps/site/src/routes/docs/upgrading/+page.tsx'), 'utf8');
  const code = (path: string) => `<code>${path.replace('src/*', 'src/<file>.css').replace('/*', '/<name>.css').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}</code>`;
  for (const [name, entries] of Object.entries(MOVED)) {
    for (const [entry, next] of Object.entries(entries)) {
      const old = `${name}${entry === '.' ? '' : entry.slice(1)}`;
      expect(guide).toContain(`<td>${code(old)}</td><td>${code(next)}</td>`);
    }
  }
});
