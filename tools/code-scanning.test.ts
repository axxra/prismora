/**
 * What the code scanning on a pull request refuses, refused here first: a finding there costs a CI round trip, a
 * failure here costs a second. Read from the syntax tree (TypeScript's own parser, which the tools already load), over
 * every TypeScript and JavaScript file the scanner reads: what git tracks, tests and tools included, without the
 * folders `.github/workflows/codeql.yml` leaves out.
 *
 * - `text.replace('*', …)`: a string pattern replaces the first occurrence only. For a single mark (`*`, `>`, `:`, a
 *   quote, a slash) that is rarely what was meant, and it is reported as an incomplete sanitization
 *   (`js/incomplete-sanitization`). Write `replaceAll`; where one occurrence is the point, name the place with a
 *   regular expression (`/^\//`, `/:$/`).
 * - `value % n` on bytes from `crypto.getRandomValues` favours the low results unless `n` divides 256
 *   (`js/biased-cryptographic-random`). Mask the bits (`byte & 31`) and draw again when the result is out of range.
 *
 * These are two of the scanner's rules, checked in a second. `bun run preflight --codeql` runs the scanner itself.
 */
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { workflowConfig } from './codeql';

const ROOT = join(import.meta.dir, '..');

type Finding = 'replace of one mark, first occurrence only' | 'remainder of a random byte';

/** The text of a string written in the source (quoted, or a template without `${}`); `undefined` for anything else. */
const textOf = (node: ts.Node | undefined): string | undefined => (node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) ? node.text : undefined);

/**
 * One character that is not a letter or a digit (`*`, `>`, `"`, `/`): what escaping and sanitizing replace, and what
 * the scanner reports. A longer text (`'__ENTRY__'`, a line of a fixture) names one known place.
 */
const isMark = (text: string | undefined): boolean => text !== undefined && /^[^\p{L}\p{N}\s]$/u.test(text);

const KIND: Record<string, ts.ScriptKind> = { tsx: ts.ScriptKind.TSX, jsx: ts.ScriptKind.JSX, js: ts.ScriptKind.JS, mjs: ts.ScriptKind.JS, cjs: ts.ScriptKind.JS };

/** Every finding in one file, with its line. */
function findings(file: string, source: string): [Finding, number][] {
  const found: [Finding, number][] = [];
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, KIND[file.split('.').pop() ?? ''] ?? ts.ScriptKind.TS);
  const line = (node: ts.Node) => tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1;
  // How many of the functions around the place being read draw random bytes. A call of it, not its name in a text;
  // looked for only in a file that has the name at all.
  let drawing = 0;
  const random = source.includes('getRandomValues');
  const callsRandom = (node: ts.Node): boolean => (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'getRandomValues')
    || !!ts.forEachChild(node, (child) => callsRandom(child) || undefined);
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'replace'
      && node.arguments.length === 2 && isMark(textOf(node.arguments[0]))) found.push(['replace of one mark, first occurrence only', line(node)]);
    // Only in a function that draws random bytes: a remainder elsewhere is arithmetic.
    if (drawing > 0 && ts.isBinaryExpression(node) && (node.operatorToken.kind === ts.SyntaxKind.PercentToken || node.operatorToken.kind === ts.SyntaxKind.PercentEqualsToken)) {
      const fair = ts.isNumericLiteral(node.right) && 256 % Number(node.right.text) === 0;
      if (!fair) found.push(['remainder of a random byte', line(node)]);
    }
    const draws = random && ts.isFunctionLike(node) && callsRandom(node);
    if (draws) drawing++;
    ts.forEachChild(node, visit);
    if (draws) drawing--;
  };
  visit(tree);
  return found;
}

/** The files the scanner reads: tracked or new, TypeScript or JavaScript, outside the folders the workflow leaves out. */
function sources(): string[] {
  const ignored = [...workflowConfig(readFileSync(join(ROOT, '.github/workflows/codeql.yml'), 'utf8')).matchAll(/^\s*- '\*\*\/([^']+)'$/gm)].map((m) => m[1] ?? '');
  return Bun.spawnSync(['git', 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: ROOT }).stdout.toString().split('\0')
    .filter((f) => /\.(?:[cm]?[jt]s|[jt]sx)$/.test(f) && !f.endsWith('.d.ts') && !f.split('/').some((part) => ignored.includes(part)));
}

test('nothing the code scanning refuses is in the sources', () => {
  const files = sources();
  // The list is the repository's, not a few files of it: a wrong pattern above would pass by reading nothing.
  expect(files.length).toBeGreaterThan(500);
  for (const dir of ['packages/', 'tools/', 'tests/', 'apps/', 'examples/']) expect(files.some((f) => f.startsWith(dir)), `no file of ${dir} was read`).toBe(true);
  const at: string[] = [];
  for (const file of files) {
    let source: string;
    try { source = readFileSync(join(ROOT, file), 'utf8'); } catch { continue; } // tracked, deleted and not yet committed
    for (const [kind, line] of findings(file, source)) at.push(`${file}:${line}: ${kind}`);
  }
  expect(at, 'see the top of tools/code-scanning.test.ts for what to write instead').toEqual([]);
});

test('the check sees what it is for', () => {
  const kinds = (source: string, file = 'x.ts'): Finding[] => findings(file, source).map(([kind]) => kind);
  expect(kinds("export const a = (s: string) => s.replace('*', 'x')")).toEqual(['replace of one mark, first occurrence only']);
  expect(kinds('export const a = (s: string) => s.replace(`>`, "x")')).toEqual(['replace of one mark, first occurrence only']);
  expect(kinds("export const a = (s) => <b>{s.replace(':', '/')}</b>", 'x.jsx')).toEqual(['replace of one mark, first occurrence only']);
  // A longer text names one known place: that is a replacement of that place, not an escape.
  expect(kinds("export const a = (s: string) => s.replace('__ENTRY__', 'x')")).toEqual([]);
  // A letter or a digit is not a mark, and neither is a pattern that is not written out.
  expect(kinds("export const a = (s: string, mark: string) => s.replace('a', 'x').replace(mark, 'x')")).toEqual([]);
  expect(kinds("export const a = (s: string) => s.replace(/\\*/, 'x').replaceAll('*', 'x')")).toEqual([]);
  expect(kinds('export const a = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b % 31)')).toEqual(['remainder of a random byte']);
  expect(kinds('export function a(n: number) { let b = crypto.getRandomValues(new Uint8Array(1))[0]!; b %= n; return b; }')).toEqual(['remainder of a random byte']);
  expect(kinds('export const a = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b % 16)')).toEqual([]);
  // A remainder in a function that draws nothing is arithmetic, and so is one beside the name in a text.
  expect(kinds("export const a = (s: string, n: number) => (s.includes('getRandomValues(') ? n % 31 : n)")).toEqual([]);
  expect(kinds('export const even = (n: number) => n % 2 === 0; export const b = () => crypto.getRandomValues(new Uint8Array(8))')).toEqual([]);
});
