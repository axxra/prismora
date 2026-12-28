/**
 * Long files, long functions and repeated blocks only go down. Each number is the exact count of a tree
 * (tools/maintainability.ts): one more fails, and so does one fewer until the number here is lowered.
 */
import { expect, test } from 'bun:test';
import { duplicates, longFunctions, measure, type Report, told, type Tree, TREES } from './maintainability';

/** Only ever lower these. */
const BUDGETS: Record<Tree, Record<keyof Report, number>> = {
  'packages/elements/src': { files: 2, functions: 22, duplicates: 1 },
  'packages/icons': { files: 0, functions: 0, duplicates: 0 },
  'packages/fonts': { files: 0, functions: 0, duplicates: 0 },
  'packages/brand': { files: 0, functions: 0, duplicates: 0 },
  'packages/cli': { files: 0, functions: 1, duplicates: 0 },
  'packages/mcp': { files: 0, functions: 1, duplicates: 0 },
  'apps/site': { files: 0, functions: 11, duplicates: 0 },
  tools: { files: 0, functions: 2, duplicates: 0 },
};

for (const tree of TREES)
  test(`long files, long functions and repeated blocks in ${tree}`, () => {
    const report = measure(tree);
    const lists = told(report);
    const wrong = (['files', 'functions', 'duplicates'] as const).flatMap((what) => {
      const max = BUDGETS[tree][what];
      const now = report[what].length;
      if (now < max) return [`${what}: ${now}, fewer than the ${max} written down. Lower it in tools/maintainability.test.ts.`];
      return now > max ? [`${what}: ${now}, ${now - max} more than the ${max} written down:`, ...lists[what]] : [];
    });
    expect(wrong).toEqual([]);
  });

const lines = (n: number, tag = '') => Array.from({ length: n }, (_, i) => `  const value${i} = compute(${i}, '${tag}');`).join('\n');

test('a block of 12 lines that mean something, in two places, is one repeated block, however long it is', () => {
  const found = duplicates([
    { file: 'a.ts', text: `${lines(12)}\n  const extra = 1 + 2 + 3;\n// a comment\n` },
    { file: 'b.ts', text: `function f() {\n${lines(12)}\n\n  const extra = 1 + 2 + 3;\n}\n` },
  ]);
  expect(found).toEqual([{ lines: 13, at: [{ file: 'a.ts', line: 1 }, { file: 'b.ts', line: 2 }] }]);
  expect(duplicates([{ file: 'a.ts', text: lines(11) }, { file: 'b.ts', text: lines(11) }])).toEqual([]);
  expect(duplicates([{ file: 'a.ts', text: lines(12, 'x') }, { file: 'b.ts', text: lines(12, 'y') }])).toEqual([]);
});

test('a function is measured with its head and its last bracket, and has the name it is known by', () => {
  const text = `export function big() {\n${lines(5)}\n}\nconst o = { method() {\n${lines(5)}\n} };\nconst arrow = () => {\n${lines(5)}\n};\nconst small = (x: number) => x;\n`;
  expect(longFunctions({ file: 'x.ts', text }, 5).map((f) => [f.name, f.line, f.lines])).toEqual([['big', 1, 7], ['method', 8, 7], ['arrow', 15, 7]]);
});
