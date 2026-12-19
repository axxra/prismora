/**
 * What each element's stylesheet weighs (brotli), against a recorded size that can only fall (sheets.json), and
 * the shared part every element carries. Custom properties inherit into shadow roots, so a shadow sheet reads the
 * parameters and the tokens worked out from them (`var(--pm-…)`) and never declares them: that is the document's
 * stylesheet's job, once.
 */
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync } from 'node:zlib';
import { sharedStyles } from '../../src/base';
import foundation from '../../src/styles/foundation';
import { PARAMS } from '../../src/theme/params';
import { tunedDeclarations } from '../../src/tokens/index';
import recorded from './sheets.json' with { type: 'json' };

const dir = join(import.meta.dir, '../../src/styles');
const sheets = readdirSync(dir).filter((f) => f.endsWith('.ts')).map((f) => ({ name: f.replace(/\.ts$/, ''), text: readFileSync(join(dir, f), 'utf8') }));
const br = (s: string) => brotliCompressSync(Buffer.from(s)).length;
const budgets: Record<string, number> = recorded;

describe('element stylesheets', () => {
  test('the shared reset and the full set with tone rules and utilities stay small', () => {
    const shared = sheets.find((s) => s.name === 'foundation');
    expect(shared).toBeDefined();
    // sheets.json tracks generated modules. Also limit the CSS after expanding
    // the colour rules. The Vite fixtures measure the whole import with Lit.
    expect(br(shared?.text ?? '')).toBeLessThanOrEqual(1060);
    expect(br(foundation.cssText)).toBeLessThanOrEqual(521);
    expect(br(sharedStyles.cssText)).toBeLessThanOrEqual(964);
  });

  // The one exception, each with its reason: the controls inside a well (segments, tabs in pills, a menubar, a
  // toolbar, the scheduler's view switch) take the inner corner of the well, its corner less the space around them,
  // by setting the control corner for what is inside it. That is a role given a new value for a part, not the token
  // worked out again.
  const INNER_CORNER = new Set(['segmented', 'tabs', 'popover', 'toolbar', 'scheduler']);
  test('no shadow sheet declares a parameter or a token worked out from one', () => {
    const declared = [...PARAMS.map((p) => p.token), ...tunedDeclarations().map((d) => d.slice(0, d.indexOf(':')))];
    const found = sheets.flatMap((s) => declared
      .filter((t) => new RegExp(`[{;]\\s*${t}\\s*:`).test(s.text) && !(t === '--pm-radius-control' && INNER_CORNER.has(s.name)))
      .map((t) => `${s.name}: ${t}`));
    expect(found).toEqual([]);
  });

  test('each sheet weighs no more than recorded, and a sheet that got lighter has its record lowered', () => {
    const heavier: string[] = [];
    const lighter: string[] = [];
    for (const s of sheets) {
      const size = br(s.text);
      const max = budgets[s.name];
      if (max === undefined) heavier.push(`${s.name}: ${size} bytes, not in test/budget/sheets.json (add it)`);
      else if (size > max) heavier.push(`${s.name}: ${size} bytes, over its ${max}`);
      else if (size < max * 0.95) lighter.push(`${s.name}: ${size} bytes, recorded ${max} (lower it)`);
    }
    for (const name of Object.keys(budgets)) if (!sheets.some((s) => s.name === name)) lighter.push(`${name}: no such sheet any more (remove it)`);
    expect(heavier).toEqual([]);
    expect(lighter).toEqual([]);
  });
});
