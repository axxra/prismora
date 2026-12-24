/**
 * Fixed waits in the browser tests only go down. A test that reads the page a fixed time after an action passes on the
 * machine it was written on and fails on a slower one (CI's WebKit runner, twice in the 0.9 pull request). Wait for
 * what the test is about to read instead: `eventually()`, `updated()`, `settle()`, `hydrated()` of tests/serve.ts, a
 * locator's `waitFor()`, `page.waitForFunction()`.
 *
 * A fixed wait is right in one case: to show that something does not happen (a menu stays open, a carousel does not
 * move). Those stay, each with a comment that says so.
 *
 * Counted from the syntax tree, so a mention in a comment or a string is not counted: calls of `waitForTimeout(…)` and
 * of a helper named `pause(…)`. (A method of the page's own, `carousel.pause()`, is not a wait and not counted.) Each
 * number is the exact count: adding a wait fails, and so does removing one without lowering the number here, so a
 * gain is written down and cannot be spent later.
 */
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const TESTS = join(import.meta.dir, '..', 'tests');

/** How many fixed waits each file of tests/ has today. A file that is not here has none. Only ever lower these. */
const WAITS: Record<string, number> = {
  // Measured 2026-12-12: 239 in 20 files before, 90 after the five suites below were changed.
  // In these five every wait that is left shows that something does not happen, and says so beside it.
  'app.test.ts': 0, // was 23
  'components.test.ts': 7, // was 82
  'layers.test.ts': 3, // a finger that stays down: the menu does not open a second time, or not at all; a dialog stays open
  'mobile.test.ts': 0, // was 24
  'site.test.ts': 6, // was 30
  'templates.test.ts': 1, // was 4
  // Not looked at yet: each is to be replaced by a wait for what the test reads, or kept with its reason.
  'a11y.test.ts': 2,
  'ai.test.ts': 5,
  'basics.test.ts': 3,
  'props-behaviour.test.ts': 33,
  'props.test.ts': 3,
  'react-wrapper.test.ts': 1,
  'rtl.test.ts': 1,
  'site-components.test.ts': 5,
  'site-crawl.test.ts': 1,
  'surfaces.test.ts': 1,
  'theme-matrix.test.ts': 1,
  'utils.test.ts': 5,
  'visual.test.ts': 1,
  'workflows.test.ts': 9,
  'wrappers.test.ts': 4,
};

/** The lines of the fixed waits in one file. */
function waits(file: string, source: string): number[] {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const lines: number[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const fixed = (ts.isPropertyAccessExpression(callee) && callee.name.text === 'waitForTimeout') || (ts.isIdentifier(callee) && callee.text === 'pause');
      if (fixed) lines.push(tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1);
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return lines;
}

const files = readdirSync(TESTS, { recursive: true }).map(String).filter((f) => f.endsWith('.ts')).sort();

test('fixed waits in tests/: each file has exactly the number written down', () => {
  const wrong: string[] = [];
  for (const file of files) {
    const at = waits(file, readFileSync(join(TESTS, file), 'utf8'));
    const allowed = WAITS[file] ?? 0;
    if (at.length > allowed) wrong.push(`tests/${file}: ${at.length} fixed waits, ${at.length - allowed} more than the ${allowed} written down (lines ${at.join(', ')}). Wait for what the test reads next instead.`);
    if (at.length < allowed) wrong.push(`tests/${file}: ${at.length} fixed waits, fewer than the ${allowed} written down: lower it to ${at.length} in tools/waits.test.ts.`);
  }
  for (const file of Object.keys(WAITS)) if (!files.includes(file)) wrong.push(`tests/${file} is gone: remove it from WAITS in tools/waits.test.ts.`);
  expect(wrong).toEqual([]);
});

test('the count sees calls, not mentions', () => {
  expect(waits('x.ts', `
    // await page.waitForTimeout(100) in a comment
    const text = 'pause(300)';
    await page.waitForTimeout(100);
    await pause(300); await phone.page.waitForTimeout(50);
    await carousel.evaluate((el) => el.pause());
    await pause.getAttribute('aria-label');
  `)).toEqual([4, 5, 5]);
});
