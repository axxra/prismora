/**
 * Type escapes only go down. Each number is the exact count of an area (tools/type-escapes.ts, from the syntax tree, so
 * a `!` in a string or an `as` in a comment is not one): one more fails, and so does one fewer until the number here is
 * lowered, so a gain is written down and cannot be spent later. What is not named is 0.
 *
 * Instead of an escape: a type guard, `instanceof`, a typed query (`querySelector<PmInput>('pm-input')`), `satisfies`, a
 * `Map` with a `get`, `unknown` for what comes from outside. A cast moved into a helper is still one, and counted there.
 */
import { expect, test } from 'bun:test';
import { type Area, AREAS, type Escape, escapes, KINDS, measure } from './type-escapes';

/** Only ever lower these. */
const BUDGETS: Record<Area, Partial<Record<Escape, number>>> = {
  'packages/elements/src': { any: 1, 'as unknown as': 8, 'cast to a named type': 55, 'non-null assertion': 124 },
  'packages/elements/src/react': { 'suppressed error': 1 },
  'packages/elements/src/vue': { 'cast to a named type': 1 },
  'packages/elements/src/svelte': {},
  'packages/elements/src/solid': { 'suppressed error': 1 },
  'packages/elements/src/angular': {},
  'packages/elements/src/components': { 'as unknown as': 3, 'as never': 7, 'cast to a named type': 223, 'non-null assertion': 196 },
  'packages/elements/src/block-editor': {},
  'packages/elements/src/data-table': { 'non-null assertion': 3 },
  'packages/elements/src/patterns': { 'cast to a named type': 27, 'non-null assertion': 32 },
  'packages/elements/src/theme': { 'cast to a named type': 30 },
  'packages/elements/src/tokens': {},
  'packages/elements/src/color': { 'cast to a named type': 28, 'non-null assertion': 2 },
  'packages/elements/src/motion': { 'cast to a named type': 4 },
  'packages/elements/test': { 'as unknown as': 9, 'as never': 3, 'cast to a named type': 59, 'non-null assertion': 122, 'JSON taken as a type': 5 },
  'packages/icons': { 'as unknown as': 3, 'as never': 1, 'non-null assertion': 4 },
  'packages/fonts': { 'as unknown as': 1, 'cast to a named type': 5, 'non-null assertion': 8 },
  'packages/brand': {},
  'packages/cli': { 'cast to a named type': 30, 'non-null assertion': 33, 'JSON taken as a type': 2 },
  'packages/mcp': { 'as unknown as': 1, 'cast to a named type': 20, 'non-null assertion': 45, 'JSON taken as a type': 1 },
  'apps/site': { 'as unknown as': 1, 'cast to a named type': 88, 'non-null assertion': 74 },
  'examples': { 'cast to a named type': 8, 'non-null assertion': 3 },
  'playgrounds': {},
  'tools': { 'as unknown as': 2, 'cast to a named type': 51, 'non-null assertion': 48, 'JSON taken as a type': 1 },
  'tests': { 'as unknown as': 401, 'as never': 8, 'cast to a named type': 816, 'non-null assertion': 2710, 'definite assignment': 1, 'suppressed error': 4, 'JSON taken as a type': 2 },
};

const found = measure();
for (const area of AREAS)
  test(`type escapes in ${area}`, () => {
    const wrong = KINDS.flatMap((kind) => {
      const at = (found.get(area) ?? []).filter((f) => f.kind === kind);
      const max = BUDGETS[area][kind] ?? 0;
      if (at.length < max) return [`${kind}: ${at.length}, fewer than the ${max} written down. Lower it in tools/types.test.ts.`];
      if (at.length === max) return [];
      return [`${kind}: ${at.length}, ${at.length - max} more than the ${max} written down (all of them: bun tools/type-escapes.ts ${area} '${kind}')`, ...at.slice(-20).map((f) => `  ${f.file}:${f.line} ${f.text}`)];
    });
    expect(wrong).toEqual([]);
  });

test('each kind is seen, and only where it is code', () => {
  const kinds = (text: string, file = 'x.ts') => escapes(file, text).map((f) => f.kind);
  const cases: [string, Escape[]][] = [
    ['let a: any; let b: Record<string, any>;', ['any', 'any']],
    ['f(x as unknown as Foo); f(<Foo>(<unknown>x));', ['as unknown as', 'as unknown as']],
    ['f(x as never, x as any, x as Foo, <Foo>x)', ['as never', 'as any', 'cast to a named type', 'cast to a named type']],
    ['f(x!, a!.b![0]!)', ['non-null assertion', 'non-null assertion', 'non-null assertion', 'non-null assertion']],
    ['class A { b!: string; declare c: string }; let d!: number;', ['definite assignment', 'definite assignment']],
    ['// @ts-ignore\nf();\n/* @ts-expect-error why */ g();', ['suppressed error', 'suppressed error']],
    ['const is = (x: unknown): x is Foo => true; function has(x: unknown): x is Foo { return true; }', ['guard that checks nothing', 'guard that checks nothing']],
    ['const a: Foo = JSON.parse(t); const f = (): Foo => JSON.parse(t); function g(): Foo { return JSON.parse(t); }', ['JSON taken as a type', 'JSON taken as a type', 'JSON taken as a type']],
    // No escapes: widening, `as const`, checks that look, and words in texts.
    ["f(x as unknown, ['a'] as const, !x, x != y); const a: unknown = JSON.parse(t); // as any, x!\nconst s = 'x as any'; // see @ts-ignore", []],
    ['const is = (x: unknown): x is string => typeof x === "string"; const yes = () => true;', []],
  ];
  for (const [text, expected] of cases) expect([text, kinds(text)]).toEqual([text, expected]);
  // A component of Svelte: its script, on its own lines. The markup has no types.
  expect(escapes('X.svelte', '<!-- x as any -->\n<script lang="ts">\n  let a = b!;\n</script>\n<p>as any!</p>').map((f) => [f.kind, f.line])).toEqual([['non-null assertion', 3]]);
  expect(kinds('const a = <p>{b!}</p>;', 'x.tsx')).toEqual(['non-null assertion']);
  // An expected error is what a type test tests. Elsewhere, and any other suppressed one, it is an escape.
  expect(kinds('// @ts-expect-error no such size\nf();\n// @ts-ignore\ng();', 'test/react/types.tsx')).toEqual(['suppressed error']);
});
