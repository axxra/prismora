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
      const lost = Object.entries(classes as Record<string, Reach>).filter(([c, then]) => !keeps(then, now.get(c))).map(([c, then]) => `${c} (${then}, now ${now.get(c) ?? 'nothing'})`);
      expect(lost).toEqual([]);
    });
  }
});
