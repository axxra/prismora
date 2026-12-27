/**
 * The samples of the docs work as they are printed, also in an app that loads the foundation alone, as `prismora init`
 * sets it up: what a sample needs beside its own lines (the sheet of a class, an icon) is on the same page.
 */
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { snippetSheets } from '@prismora/elements/catalog';
import { Glob } from 'bun';
import { pageSamples } from '../../../tools/samples';

const DOCS = join(import.meta.dir, '../src/routes/docs');
/** The upgrade guide shows code of older versions. */
const pages = [...new Glob('**/+page.tsx').scanSync(DOCS)].filter((file) => file !== 'upgrading/+page.tsx').sort()
  .map((file) => ({ file, source: readFileSync(join(DOCS, file), 'utf8') }));
const samples = (source: string) => pageSamples('+page.tsx', source).map(({ code }) => code);

test('a sample takes a helper from its own entry: the root of the package registers every element', () => {
  const readme = (dir: string) => ({ file: `${dir}README.md`, source: readFileSync(join(DOCS, '../../../../..', dir, 'README.md'), 'utf8') });
  const all = [...pages.map(({ file, source }) => ({ file: `docs/${file}`, source: samples(source).join('\n') })), readme(''), readme('packages/elements/')];
  expect(all.filter(({ source }) => /from ['"]@prismora\/elements['"]/.test(source)).map(({ file }) => file)).toEqual([]);
  expect(all.filter(({ source }) => /from ['"]@prismora\/elements\//.test(source)).length).toBeGreaterThan(5);
});

test('a sample with a class of a component names the sheet of that class', () => {
  let seen = 0;
  for (const { file, source } of pages) {
    const classes = samples(source).flatMap((code) => [...code.matchAll(/class(?:Name)?="([^"]*)"/g)]).flatMap(([, names = '']) => names.split(/\s+/));
    for (const path of snippetSheets(`<p class="${classes.join(' ')}"></p>`)) {
      const sheet = path.slice(path.indexOf('components/'));
      expect(source, `docs/${file} shows a class of ${path}: name ${sheet} beside the sample`).toContain(sheet);
      seen++;
    }
  }
  expect(seen).toBeGreaterThan(2);
});

test('the icons of a sample are registered on its page', () => {
  let seen = 0;
  for (const { file, source } of pages) {
    const icons = samples(source).flatMap((code) => [...code.matchAll(/\bicon(?:-start|-end)?="([a-z][a-z0-9-]*)"|<pm-icon name="([a-z][a-z0-9-]*)"/g)]).map(([, a, b]) => a ?? b ?? '');
    for (const icon of new Set(icons)) {
      expect(source, `docs/${file} shows the icon "${icon}": register it in a sample of the page`).toMatch(new RegExp(`registerIcons\\(\\[[^\\]]*\\b${icon.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())}\\b`));
      seen++;
    }
  }
  expect(seen).toBeGreaterThan(3);
});
