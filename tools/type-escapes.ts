/**
 * The places where the type checker is told instead of asked: `any`, casts, `!`, suppressed errors. Each is a place
 * where a change can be wrong without a type error. `tools/types.test.ts` holds the count of every area.
 *
 *   bun tools/type-escapes.ts                  the counts of every area
 *   bun tools/type-escapes.ts <area> [kind]    each place in one area
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';

const ROOT = join(import.meta.dir, '..');

export const KINDS = [
  'any',
  'as unknown as',
  'as never',
  'as any',
  'cast to a named type',
  'non-null assertion',
  // `field!: Type`: a class field or a variable said to be there before anything has set it.
  'definite assignment',
  'suppressed error',
  // A type guard that answers `true` without looking: a cast by another name.
  'guard that checks nothing',
  // `JSON.parse()` gives `any`, which fits every type it is written to: a cast nobody sees. Read it as `unknown`.
  'JSON taken as a type',
] as const;
export type Escape = (typeof KINDS)[number];

/**
 * The areas, each a folder or a file. The longest match has a file, so `packages/elements/src` is what no other line
 * takes. Generated files are in them: the wrappers' types are what an app is checked with.
 */
export const AREAS = [
  'packages/elements/src',
  'packages/elements/src/react',
  'packages/elements/src/vue',
  'packages/elements/src/svelte',
  'packages/elements/src/solid',
  'packages/elements/src/angular',
  'packages/elements/src/components',
  'packages/elements/src/block-editor',
  'packages/elements/src/data-table',
  'packages/elements/src/patterns',
  'packages/elements/src/theme',
  'packages/elements/src/tokens',
  'packages/elements/src/color',
  'packages/elements/src/motion',
  'packages/elements/test',
  'packages/icons',
  'packages/fonts',
  'packages/brand',
  'packages/cli',
  'packages/mcp',
  'apps/site',
  'examples',
  'playgrounds',
  'tools',
  'tests',
] as const;
export type Area = (typeof AREAS)[number];

const SKIPPED = /(?:^|\/)(?:node_modules|dist|build|\.[^/]+|generated)(?:\/|$)/;

/** The TypeScript of the repository, by area: `.ts`, `.tsx` and the scripts of Svelte components. */
export function sources(root = ROOT): Map<Area, string[]> {
  const out = new Map<Area, string[]>(AREAS.map((area) => [area, []]));
  const longestFirst = [...AREAS].sort((a, b) => b.length - a.length);
  for (const top of new Set(AREAS.map((area) => area.split('/')[0] ?? area)))
    for (const name of readdirSync(join(root, top), { recursive: true })) {
      const file = `${top}/${String(name)}`;
      if (!/\.(?:[cm]?ts|tsx|svelte)$/.test(file) || SKIPPED.test(file)) continue;
      const area = longestFirst.find((a) => file.startsWith(`${a}/`));
      if (!area) throw new Error(`${file} is in no area of tools/type-escapes.ts`);
      out.get(area)?.push(file);
    }
  for (const files of out.values()) files.sort();
  return out;
}

/** The script of a Svelte component, on the lines where it stands. Its markup has no types. */
function script(source: string): string {
  let out = '';
  let from = 0;
  for (const m of source.matchAll(/(<script\b[^>]*>)([\s\S]*?)<\/script>/g)) {
    const start = m.index + (m[1] ?? '').length;
    out += source.slice(from, start).replace(/[^\n]/g, ' ') + (m[2] ?? '');
    from = start + (m[2] ?? '').length;
  }
  return out;
}

const targetOf = (type: ts.TypeNode): 'unknown' | 'never' | 'any' | 'const' | 'named' =>
  type.kind === ts.SyntaxKind.UnknownKeyword ? 'unknown'
  : type.kind === ts.SyntaxKind.NeverKeyword ? 'never'
  : type.kind === ts.SyntaxKind.AnyKeyword ? 'any'
  : ts.isTypeReferenceNode(type) && ts.isIdentifier(type.typeName) && type.typeName.text === 'const' ? 'const'
  : 'named';
const isCast = (node: ts.Node): node is ts.AsExpression | ts.TypeAssertion => ts.isAsExpression(node) || ts.isTypeAssertionExpression(node);
const bare = (node: ts.Expression): ts.Expression => (ts.isParenthesizedExpression(node) ? bare(node.expression) : node);

/** A function typed as a type guard whose body is `true`, or only `return true`. */
function answersTrue(node: ts.Node): boolean {
  if (!ts.isFunctionLike(node) || !node.type || !ts.isTypePredicateNode(node.type) || !('body' in node)) return false;
  const body = node.body;
  if (!body || !ts.isBlock(body)) return !!body && ts.isExpression(body) && bare(body).kind === ts.SyntaxKind.TrueKeyword;
  const only = body.statements.length === 1 ? body.statements[0] : undefined;
  return !!only && ts.isReturnStatement(only) && only.expression?.kind === ts.SyntaxKind.TrueKeyword;
}

/** `const x: Type = JSON.parse(…)`, and a function that returns one: what was read is taken for the type. */
function takenAsType(call: ts.CallExpression): boolean {
  const callee = call.expression;
  if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== 'parse' || !ts.isIdentifier(callee.expression) || callee.expression.text !== 'JSON') return false;
  let node: ts.Node = call;
  while (ts.isParenthesizedExpression(node.parent) || ts.isAwaitExpression(node.parent)) node = node.parent;
  const { parent } = node;
  if ((ts.isVariableDeclaration(parent) || ts.isPropertyDeclaration(parent) || ts.isArrowFunction(parent)) && parent.type) return targetOf(parent.type) !== 'unknown';
  if (ts.isReturnStatement(parent)) {
    const fn = ts.findAncestor(parent, ts.isFunctionLike);
    return !!fn?.type && targetOf(fn.type) !== 'unknown';
  }
  return false;
}

export interface Found { kind: Escape; line: number; text: string }

/** Every escape in one file. */
export function escapes(file: string, text: string): Found[] {
  const source = file.endsWith('.svelte') ? script(text) : text;
  const tree = ts.createSourceFile(file.replace(/\.svelte$/, '.ts'), source, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: Found[] = [];
  const add = (kind: Escape, at: number, words: string) => found.push({ kind, line: tree.getLineAndCharacterOfPosition(at).line + 1, text: words.replace(/\s+/g, ' ').slice(0, 160) });
  // The words stand at the start of a comment, as the compiler reads them: a comment that speaks of them is none. In a type
  // test (`types.ts`, `events.types.ts`) an expected error is what is tested.
  const words = /(?:^|\/)(?:[\w-]+\.)?types\.(?:tsx?|svelte)$/i.test(file) ? /^\/[/*]\s*@ts-(?:ignore|nocheck)\b/ : /^\/[/*]\s*@ts-(?:ignore|expect-error|nocheck)\b/;
  const suppressed = (range: ts.CommentRange) => words.test(source.slice(range.pos, range.end));
  const seen = new Set<number>();
  const visit = (node: ts.Node): void => {
    for (const range of ts.getLeadingCommentRanges(source, node.pos) ?? [])
      if (!seen.has(range.pos)) { seen.add(range.pos); if (suppressed(range)) add('suppressed error', range.pos, source.slice(range.pos, range.end)); }
    const at = node.getStart(tree);
    if (ts.isNonNullExpression(node)) add('non-null assertion', at, node.getText(tree));
    if ((ts.isPropertyDeclaration(node) || ts.isVariableDeclaration(node)) && node.exclamationToken) add('definite assignment', at, node.getText(tree));
    if (answersTrue(node)) add('guard that checks nothing', at, node.getText(tree));
    if (ts.isCallExpression(node) && takenAsType(node)) add('JSON taken as a type', at, node.parent.getText(tree));
    if (isCast(node)) {
      const target = targetOf(node.type);
      const inner = bare(node.expression);
      if (isCast(inner) && targetOf(inner.type) === 'unknown') add('as unknown as', at, node.getText(tree));
      else if (target === 'never') add('as never', at, node.getText(tree));
      else if (target === 'any') add('as any', at, node.getText(tree));
      // `x as unknown` alone only widens, and `as const` narrows to what is written.
      else if (target === 'named') add('cast to a named type', at, node.getText(tree));
    }
    if (node.kind === ts.SyntaxKind.AnyKeyword && !(isCast(node.parent) && node.parent.type === node)) add('any', at, node.parent.getText(tree));
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return found;
}

/** Every escape of the repository, by area. */
export function measure(root = ROOT): Map<Area, (Found & { file: string })[]> {
  return new Map([...sources(root)].map(([area, files]) => [area, files.flatMap((file) => escapes(file, readFileSync(join(root, file), 'utf8')).map((f) => ({ ...f, file })))]));
}

if (import.meta.main) {
  const [only, kind] = process.argv.slice(2);
  for (const [area, found] of measure()) {
    if (only && area !== only) continue;
    if (only) for (const f of found) if (!kind || f.kind === kind) console.log(`${relative(process.cwd(), join(ROOT, f.file))}:${f.line}  ${f.kind}  ${f.text}`);
    const counts = KINDS.map((k) => [k, found.filter((f) => f.kind === k).length] as const).filter(([, n]) => n);
    console.log(`${area}: ${counts.map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}`);
  }
}
