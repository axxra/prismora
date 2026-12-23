/**
 * A page template, the app shell and a component's example bring the style sheets for the classes in their markup.
 * An app loads the foundation once (`prismora init`); every class of a page that the foundation does not style has its
 * rule in a sheet the page imports, or, in Angular and in the answer itself, names. Read from the built sheets, not
 * from the list the snippets are made with. tests/templates.test.ts compares the pages in a browser.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FRAMEWORKS, snippet } from '@prismora/elements/catalog';
import { classReach } from '../../../tools/sheet-classes';
import { PATTERN_IDS, getComponent, listComponents, scaffoldPage, scaffoldShell } from '../src/tools';

const PATH = '@prismora/elements/css/components/';
const dist = join(import.meta.dir, '../../elements/css/dist');
/** The classes a sheet has a rule for, and those a rule of it is about. */
const cache = new Map<string, ReturnType<typeof classReach>>();
const reach = (file: string) => {
  const known = cache.get(file) ?? classReach(readFileSync(join(dist, file), 'utf8'));
  cache.set(file, known);
  return known;
};
const styles = (file: string, c: string) => { const r = reach(file).get(c); return r === 'own' || r === 'part'; };
/** The classes in a page's markup: `class`, `className` and the bound forms (`:class`, `[class]`, `class={…}`), also in a page that holds its markup as a string. */
const classesIn = (code: string) => new Set([...code.replaceAll('\\"', '"').matchAll(/\bclass(?:Name)?\]?=(?:"([^"]*)"|\{([^}]*)\})/g)].flatMap(([, text = '', bound = '']) => (text + bound).match(/pm-[a-z0-9-]+/g) ?? []));
/** The sheets a page loads itself. An Angular component names them, for its global stylesheet. */
const sheetsIn = (code: string) => [...code.matchAll(/^\s*(?:\/\/ +@)?import '([^']+)';$/gm)].flatMap(([, path = '']) => (path.startsWith(PATH) ? [path] : []));

const TARGETS = [...FRAMEWORKS, 'fyrqo'] as const;
type Page = { code: string; styles: string[]; files: string };
const page = ({ code, styles, files }: { code: string; styles: string[]; files: { code: string }[] }): Page => ({ code, styles, files: files.map((f) => f.code).join('\n') });
const pages = (framework: (typeof TARGETS)[number]): [string, Page][] => [
  ...PATTERN_IDS.map((id): [string, Page] => [id, page(scaffoldPage(id, framework))]),
  ['the app shell', page(scaffoldShell(framework))],
  ...listComponents().map(({ tag }): [string, Page] => { const c = getComponent(tag, framework); return [tag, { code: c.example ?? '', styles: c.styles, files: '' }]; }),
];

describe.each([...TARGETS])('%s', (framework) => {
  const all = pages(framework);

  test('every class has a rule in what the app and the page load', () => {
    expect(new Set(all.flatMap(([, { code }]) => [...classesIn(code)])).size).toBeGreaterThan(120);
    const missing = all.flatMap(([id, { code }]) => {
      const loaded = ['foundation.css', ...(code.includes("import '@prismora/elements/css';") ? ['core.css'] : []), ...sheetsIn(code).map((s) => s.replace(PATH, 'components/'))];
      const bare = [...classesIn(code)].filter((c) => styles('core.css', c) && reach('core.css').get(c) === 'own' && !loaded.some((file) => styles(file, c)));
      return bare.length ? [`${id}: ${bare.join(', ')}`] : [];
    });
    expect(missing).toEqual([]);
  });

  test('the answer lists the sheets of the page, and none that no class of it uses', () => {
    const wrong = all.flatMap(([id, { code, styles: listed, files }]) => {
      const inCode = sheetsIn(code);
      // An HTML page loads every sheet, so it imports none by name.
      if (framework !== 'html' && inCode.join() !== listed.join()) return [`${id}: the code has ${inCode.join(', ') || 'none'}, the answer ${listed.join(', ') || 'none'}`];
      const used = new Set([...classesIn(code), ...(files.match(/pm-[a-z0-9-]+/g) ?? [])]);
      return listed.filter((s) => ![...used].some((c) => reach(s.replace(PATH, 'components/')).get(c) === 'own')).map((s) => `${id}: ${s}`);
    });
    expect(wrong).toEqual([]);
  });
});

test('a class that a behaviour or the data adds brings its sheet too', () => {
  const sheets = (id: string) => scaffoldPage(id, 'react').styles.map((s) => s.slice(PATH.length, -4));
  // The rows of these pages are made by their behaviour: a card around a file, the picture of a post.
  expect(sheets('files')).toContain('card');
  expect(sheets('feed')).toContain('site');
  const code = snippet('<ul><template each="rows" as="row"><li class="{{row.look}}">{{row.name}}</li></template></ul>', 'react', 'Demo', { data: { rows: [{ name: 'A', look: 'pm-badge' }] } });
  expect(code).toContain(`import '${PATH}badge.css';`);
  const hidden = snippet('<div><template if="late"><p class="pm-alert">Late</p></template></div>', 'react', 'Demo', { data: { late: false } });
  expect(hidden).toContain(`import '${PATH}alert.css';`);
});
