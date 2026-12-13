/**
 * An app that imports one per-component sheet (`@prismora/elements/css/components/<name>.css`) keeps what that path
 * gave it at the last release: every class the sheet styled then, it still styles at least as fully now, itself or
 * through an `@import` of the sheet the rule moved to. The record is tools/sheet-classes.ts's, taken at the release.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { type Reach, classReach, keeps } from '../../../../tools/sheet-classes';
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
