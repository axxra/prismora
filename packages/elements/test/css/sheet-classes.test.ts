/**
 * An app that imports one per-component sheet (`@prismora/elements/css/components/<name>.css`) keeps what that path
 * gave it at the last release: every class the sheet styled then, it still styles at least as fully now, itself or
 * through an `@import` of the sheet the rule moved to. The record is tools/sheet-classes.ts's, taken at the release.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { type Reach, classReach, keeps, neededSheets, pageSheets, selectors } from '../../../../tools/sheet-classes';
import { classSheets } from '../../src/class-sheets';
import { PAGE_SHEETS, SHEET_CLASSES, SHEET_IMPORTS } from '../../src/sheet-classes';
import recorded from './sheet-classes.json' with { type: 'json' };

const dist = join(import.meta.dir, '../../css/dist/components');
/**
 * Classes a sheet no longer styles on its default path, each with its reason. Only what a widely used CSS bundler
 * cannot parse belongs here (test/css/bundlers.test.ts): its rules moved to an opt-in sheet that nothing imports.
 */
const LEFT: Record<string, Record<string, string>> = {
  helpers: { 'pm-sticky-inner': 'its only rule, the shadow while stuck, is a scroll-state query: css/components/sticky-stuck.css' },
};
/** A built sheet with the sheets it imports, inlined. */
function load(file: string, seen = new Set<string>()): string {
  if (seen.has(file) || !existsSync(file)) return '';
  seen.add(file);
  return readFileSync(file, 'utf8').replace(/@import\s+(?:url\()?["']([^"']+)["']\)?[^;]*;/g, (_, p: string) => load(join(dirname(file), p), seen));
}

describe(`per-component sheets keep what they styled at ${recorded.ref}`, () => {
  for (const [sheet, classes] of Object.entries(recorded.sheets)) {
    test(`css/components/${sheet}.css`, () => {
      const file = join(dist, `${sheet}.css`);
      expect(existsSync(file)).toBe(true);
      const now = classReach(load(file));
      const lost = Object.entries(classes as Record<string, Reach>).filter(([c, then]) => !LEFT[sheet]?.[c] && !keeps(then, now.get(c))).map(([c, then]) => `${c} (${then}, now ${now.get(c) ?? 'nothing'})`);
      expect(lost).toEqual([]);
    });
  }
});

test('a sheet is read as the build reads it: a brace in a string and a @position-try rule do not hide the classes after them', () => {
  const css = '.pm-a::before { content: "{"; } @position-try --below { top: anchor(bottom); } .pm-b { color: red; } .pm-c { & .pm-d { color: red; } }';
  expect(Object.fromEntries(classReach(css))).toEqual({ 'pm-a': 'own', 'pm-b': 'own', 'pm-c': 'own', 'pm-d': 'part' });
});

describe('the sheets a page imports for its classes', () => {
  const needs = (loaded: string, sheets: Record<string, string>) => Object.fromEntries(neededSheets(loaded, new Map(Object.entries(sheets))));

  test('a class needs the sheets with the rules it has by itself, and none for the rules the foundation has', () => {
    expect(needs('.pm-a { color: red; }', {
      one: ':where(.pm-a) { color: red; } :where(.pm-b) { color: red; } .pm-b:hover { color: blue; }',
      two: '.pm-b { margin: 0; } .pm-c { margin: 0; }',
    })).toEqual({ one: ['pm-b'], two: ['pm-b', 'pm-c'] });
  });

  test('a rule that two sheets have asks for the one that has more of the class', () => {
    expect(needs('', { shared: '.pm-a { color: red; }', own: '.pm-a { color: red; } .pm-a:focus { color: blue; }' })).toEqual({ own: ['pm-a'] });
  });

  test('a rule that needs a second class asks for nothing', () => {
    expect(needs('', { one: '.pm-a .pm-b { color: red; } :where(.pm-c.pm-d) { color: red; } .pm-e:not(.pm-f) { color: red; } .pm-g:has(.pm-h) { color: red; }' })).toEqual({ one: ['pm-e'] });
  });

  test('a list of selectors is read one by one, wherever it stands', () => {
    expect(needs('', { one: ':where(.pm-a, .pm-b > .pm-c, .pm-d:is(:hover, :focus-visible)) p { color: red; }' })).toEqual({ one: ['pm-a', 'pm-d'] });
  });

  test('a rule that waits for an attribute above the class asks for no further sheet', () => {
    const sheets = { own: '.pm-a { color: red; }', option: ':root[data-x] .pm-a { color: blue; } :where([data-y]) :where(.pm-a, .pm-b) { color: blue; }' };
    expect(needs('', sheets)).toEqual({ own: ['pm-a'], option: ['pm-b'] });
  });

  test('every class with a rule of its own that the foundation does not have is in the list, with a sheet that has it', () => {
    const css = (file: string) => readFileSync(join(dist, file), 'utf8');
    // The simple case, read another way than the list is made: a selector that names one class and no other.
    const alone = (file: string) => new Set(selectors(css(file)).flatMap((s) => { const names = new Set(s.replace(/:not\([^()]*\)/g, '').match(/(?<=\.)pm-[\w-]+/g)); return names.size === 1 ? [...names] : []; }));
    const foundation = alone('../foundation.css');
    const classes = [...alone('../core.css')].filter((c) => !foundation.has(c));
    expect(classes.length).toBeGreaterThan(250);
    expect(classes.filter((c) => !classSheets([c]).length)).toEqual([]);
    const wrong = Object.entries(SHEET_CLASSES).flatMap(([sheet, names]) => { const has = classReach(css(`${sheet}.css`)); return names.split(' ').filter((name) => !has.has(`pm-${name}`)).map((name) => `${sheet}: ${name}`); });
    expect(wrong).toEqual([]);
    // In the order of the cascade, however the page names them.
    expect(classSheets(['pm-site-header', 'pm-card', 'pm-stack', 'pm-badge'])).toEqual(['card', 'badge', 'site']);
  });

  test('the list knows what a sheet imports and what an element adds to the page', () => {
    const imports = Object.fromEntries(readdirSync(dist).flatMap((f) => { const names = [...readFileSync(join(dist, f), 'utf8').matchAll(/@import ?"\.\/([\w-]+)\.css"/g)].map((m) => m[1]); return names.length ? [[f.slice(0, -4), names.join(' ')]] : []; }));
    expect({ ...SHEET_IMPORTS }).toEqual(imports);
    expect(PAGE_SHEETS).toMatchObject({ app: 'app app-bar', menu: 'transition overlay popover sheet', 'scroll-area': 'scroll-area' });
    expect(PAGE_SHEETS.button).toBeUndefined();
    // Another way to write the call would leave an element out of the list. The marks of pm-nav-filter are its own rule, not a sheet.
    const source = join(import.meta.dir, '../../src/components');
    const calls = readdirSync(source).flatMap((f) => [...readFileSync(join(source, f), 'utf8').matchAll(/^define\w+\('pm-([\w-]+)', \w+, /gm)].map((m) => m[1] ?? ''));
    expect(Object.keys(PAGE_SHEETS).sort()).toEqual(calls.filter((tag) => tag !== 'nav-filter').sort());
    expect(() => pageSheets("defineElement('pm-a', PmA, [otherCss]);")).toThrow('pm-a: otherCss is not a sheet');
    // A sheet that a page may link steps back behind it (register.ts); one that only the element has does not.
    const a = (lists: string) => pageSheets(`import codeCss from '../styles/code';\nimport fabCss from '../styles/fab';\ndefineElement('pm-a', PmA, ${lists});`, '', (sheet) => sheet === 'code');
    expect(a('[fabCss], [codeCss]')).toEqual([['a', ['code', 'fab']]]);
    expect(() => a('[codeCss]')).toThrow('pm-a: codeCss is in the page\'s stylesheet too');
    expect(() => a('[], [fabCss]')).toThrow('pm-a: fabCss is only in the element');
  });
});

test('a sheet that loads alone has the pictures it draws: a tick is a tick, not a filled square', () => {
  const declared = (css: string) => new Set([...css.matchAll(/(--_[\w-]+): ?url\(/g)].map((m) => m[1]));
  const pictures = declared(readFileSync(join(dist, '../core.css'), 'utf8'));
  expect([...pictures].sort()).toEqual(['--_check-mask', '--_chevron', '--_cross', '--_dash-mask', '--_icon-alert', '--_tick']);
  const files = [dist, join(import.meta.dir, '../../src/styles')].flatMap((dir) => readdirSync(dir).map((f) => join(dir, f)));
  const without = files.flatMap((file) => {
    const css = readFileSync(file, 'utf8');
    return [...pictures].filter((name) => css.includes(`var(${name})`) && !declared(css).has(name)).map((name) => `${file.slice(file.lastIndexOf('/') + 1)}: ${name}`);
  });
  expect(without).toEqual([]);
});
