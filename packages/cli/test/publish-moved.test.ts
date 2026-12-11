/** tools/publish-moved.ts: the last release of each package that moved into @prismora/elements. */
import { afterAll, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { movedPackages, packageFiles, writeMoved } from '../../../tools/publish-moved';
import { MOVED_IN, MOVED_PACKAGES } from '../src/moved';

const tmp = mkdtempSync(join(tmpdir(), 'prismora-moved-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));
// A built css/ folder of @prismora/elements, as small as it gets.
const css = join(tmp, 'css');
for (const f of ['dist/prismora.css', 'dist/foundation.css', 'dist/components/button.css', 'src/base.css', 'src/components/button.css']) {
  mkdirSync(join(css, f, '..'), { recursive: true });
  writeFileSync(join(css, f), '.x{}\n');
}
const byName = (name: string) => movedPackages().find((m) => m.name === name)!;

test('one package for each moved name, at the version that moved them, depending on @prismora/elements alone', () => {
  const out = join(tmp, 'out');
  expect(writeMoved(out, MOVED_IN, css)).toEqual([...MOVED_PACKAGES].sort());
  for (const name of MOVED_PACKAGES) {
    const pkg = JSON.parse(readFileSync(join(out, name, 'package.json'), 'utf8')) as { version: string; dependencies: Record<string, string>; description: string };
    expect(pkg.version).toBe(MOVED_IN);
    // >= and not ^: the app's newer @prismora/elements satisfies it, so no second copy of the elements is installed.
    expect(pkg.dependencies).toEqual({ '@prismora/elements': `>=${MOVED_IN}` });
    expect(pkg.description).toStartWith("Moved into @prismora/elements: import from '@prismora/elements/");
    expect(readFileSync(join(out, name, 'README.md'), 'utf8')).toContain('| Before | Import instead |');
  }
  const deprecations = JSON.parse(readFileSync(join(out, 'deprecations.json'), 'utf8')) as { name: string; version: string; message: string }[];
  expect(deprecations.map((d) => d.name)).toEqual([...MOVED_PACKAGES].sort());
  expect(deprecations.find((d) => d.name === '@prismora/react')).toEqual({ name: '@prismora/react', version: MOVED_IN, message: "Moved into @prismora/elements: import from '@prismora/elements/react'" });
  expect(readFileSync(join(out, 'deprecate.sh'), 'utf8')).toContain(`npm deprecate '@prismora/css@<=${MOVED_IN}' "Moved into @prismora/elements: import from '@prismora/elements/css'"`);
});

test('JavaScript entries re-export the new path; the theme browser build by a relative path a browser follows', () => {
  const react = packageFiles(byName('@prismora/react'), MOVED_IN, css);
  expect(react['dist/index.js']).toBe("export * from '@prismora/elements/react';\n");
  expect(react['dist/index.d.ts']).toBe("export * from '@prismora/elements/react';\n");
  const theme = packageFiles(byName('@prismora/theme'), MOVED_IN, css);
  expect(theme['dist/browser.js']).toBe("export * from '../../elements/dist/theme/browser.js';\n");
  expect(JSON.parse(theme['package.json']!).exports['./browser']).toEqual({ types: './dist/browser.d.ts', default: './dist/browser.js' });
  // Svelte tooling looks for the svelte condition.
  expect(JSON.parse(packageFiles(byName('@prismora/svelte'), MOVED_IN, css)['package.json']!).exports['.'].svelte).toBe('./dist/index.js');
});

test('every stylesheet of @prismora/css is an @import of the same file in @prismora/elements, at its old path', () => {
  const files = packageFiles(byName('@prismora/css'), MOVED_IN, css);
  expect(Object.keys(files).filter((f) => f.endsWith('.css')).sort()).toEqual(['dist/components/button.css', 'dist/foundation.css', 'dist/prismora.css', 'src/base.css', 'src/components/button.css']);
  expect(files['dist/foundation.css']).toEndWith('@import url("../../elements/css/dist/foundation.css");\n');
  expect(files['dist/components/button.css']).toEndWith('@import url("../../../elements/css/dist/components/button.css");\n');
  expect(files['src/components/button.css']).toEndWith('@import url("../../../elements/css/src/components/button.css");\n');
  const pkg = JSON.parse(files['package.json']!) as { exports: Record<string, unknown>; sideEffects: string[] };
  expect(Object.keys(pkg.exports)).toEqual(['.', './core.css', './foundation.css', './theme.css', './typography.css', './utilities.css', './components/*', './src/*']);
  expect(pkg.exports['.']).toEqual({ types: './dist/stylesheet.d.ts', default: './dist/prismora.css' });
  expect(pkg.sideEffects).toEqual(['*.css']);
});
