/**
 * What makes code hard to change, counted: files over `MAX_FILE_LINES`, functions over `MAX_FUNCTION_LINES`, and
 * blocks of `DUPLICATE_LINES` or more lines that stand in two places. `tools/maintainability.test.ts` holds the counts.
 *
 *   bun tools/maintainability.ts          every file, function and repeated block over the bar, largest first
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

export const MAX_FILE_LINES = 800;
export const MAX_FUNCTION_LINES = 120;
export const DUPLICATE_LINES = 12;

const ROOT = join(import.meta.dir, '..');

/** What is measured: the code that ships, the site and the tools. Not tests: a suite is a long list by nature. */
export const TREES = ['packages/elements/src', 'packages/icons', 'packages/fonts', 'packages/brand', 'packages/cli', 'packages/mcp', 'apps/site', 'tools'] as const;
export type Tree = (typeof TREES)[number];

/** Written by a tool, which is measured instead. */
const GENERATED = /^packages\/(?:elements\/src\/(?:react|vue|svelte|solid|angular|styles)\/|elements\/src\/(?:patterns\/sources|catalog-data|version)\.ts$|icons\/src\/|cli\/src\/template-)/;
const SKIPPED = /(?:^|\/)(?:node_modules|dist|build|test|\.[^/]+|generated)\/|\.test\.tsx?$|\.d\.ts$/;

export interface Source { file: string; text: string }
export const sources = (tree: Tree, root = ROOT): Source[] =>
  readdirSync(join(root, tree), { recursive: true }).map((name) => `${tree}/${String(name)}`)
    .filter((file) => /\.tsx?$/.test(file) && !SKIPPED.test(file) && !GENERATED.test(file)).sort()
    .map((file) => ({ file, text: readFileSync(join(root, file), 'utf8') }));

export interface Span { file: string; line: number; lines: number; name: string }

/** A function's name: its own, or that of the variable or property it is given to. */
function nameOf(node: ts.SignatureDeclaration): string {
  const own = node.name ?? (ts.isVariableDeclaration(node.parent) || ts.isPropertyAssignment(node.parent) || ts.isPropertyDeclaration(node.parent) ? node.parent.name : undefined);
  return own && ts.isIdentifier(own) ? own.text : '(anonymous)';
}

/** The functions of a file with more than `max` lines. */
export function longFunctions({ file, text }: Source, max = MAX_FUNCTION_LINES): Span[] {
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const lineAt = (at: number) => tree.getLineAndCharacterOfPosition(at).line + 1;
  const out: Span[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isFunctionLike(node) && 'body' in node && node.body) {
      const line = lineAt(node.getStart(tree));
      const lines = lineAt(node.end) - line + 1;
      if (lines > max) out.push({ file, line, lines, name: nameOf(node) });
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return out;
}

/** A line as repetition sees it: trimmed. Blank lines, comments, imports and lone brackets do not count. */
function meaning(line: string): string | undefined {
  const t = line.trim();
  return t.length < 4 || /^(?:\/\/|\/\*|\*|import |export \{|\} from )/.test(t) ? undefined : t;
}

export interface Duplicate { lines: number; at: { file: string; line: number }[] }

/** Blocks of at least `size` meaningful lines that stand more than once in the files. The longest run is told once, with every place it stands. */
export function duplicates(files: Source[], size = DUPLICATE_LINES): Duplicate[] {
  const docs = files.map(({ file, text }) => text.split('\n').flatMap((l, i) => {
    const words = meaning(l);
    return words === undefined ? [] : [{ file, line: i + 1, words }];
  }));
  const key = (doc: (typeof docs)[number], at: number) => doc.slice(at, at + size).map((l) => l.words).join('\n');
  const windows = new Map<string, { doc: number; at: number }[]>();
  for (const [d, doc] of docs.entries())
    for (let at = 0; at + size <= doc.length; at++) {
      const places = windows.get(key(doc, at));
      if (places) places.push({ doc: d, at });
      else windows.set(key(doc, at), [{ doc: d, at }]);
    }
  const out: Duplicate[] = [];
  const told = new Set<string>();
  for (const [d, doc] of docs.entries())
    for (let at = 0; at + size <= doc.length; at++) {
      const places = windows.get(key(doc, at)) ?? [];
      if (places.length < 2 || told.has(`${d}:${at}`)) continue;
      let lines = size;
      const sameNext = () => {
        const next = doc[at + lines]?.words;
        return next !== undefined && places.every((p) => docs[p.doc]?.[p.at + lines]?.words === next);
      };
      while (sameNext()) lines++;
      for (const p of places) for (let k = 0; k <= lines - size; k++) told.add(`${p.doc}:${p.at + k}`);
      out.push({ lines, at: places.flatMap((p) => docs[p.doc]?.[p.at] ?? []).map(({ file, line }) => ({ file, line })) });
    }
  return out;
}

export interface Report { files: Span[]; functions: Span[]; duplicates: Duplicate[] }

export function measure(tree: Tree, root = ROOT): Report {
  const all = sources(tree, root);
  return {
    files: all.map(({ file, text }) => ({ file, line: 1, lines: text.split('\n').length, name: '' })).filter((f) => f.lines > MAX_FILE_LINES),
    functions: all.flatMap((source) => longFunctions(source)),
    duplicates: duplicates(all),
  };
}

/** One line for each thing over the bar, largest first. */
export const told = (r: Report): Record<keyof Report, string[]> => {
  const largest = <T extends { lines: number }>(list: T[]) => [...list].sort((a, b) => b.lines - a.lines);
  return {
    files: largest(r.files).map((f) => `${f.file} (${f.lines} lines)`),
    functions: largest(r.functions).map((f) => `${f.file}:${f.line} ${f.name} (${f.lines} lines)`),
    duplicates: largest(r.duplicates).map((d) => `${d.lines} lines at ${d.at.map((p) => `${p.file}:${p.line}`).join(', ')}`),
  };
};

if (import.meta.main)
  for (const tree of TREES) {
    console.log(`\n${tree}`);
    for (const [what, list] of Object.entries(told(measure(tree)))) for (const line of list) console.log(`  ${what.padEnd(11)}${line}`);
  }
