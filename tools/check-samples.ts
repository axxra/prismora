/**
 * Compiles every script of the docs against the published entry points, and validates every piece of markup
 * (tools/samples.ts says which there are). A sample is a part of somebody's app: its own names (`router`, `save`) and
 * its own files may be missing, but every import, property, option and argument of ours has to exist and to fit.
 *
 *   bun tools/check-samples.ts
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { validateMarkup } from '../packages/mcp/src/tools';
import { type Sample, partsOf, samples } from './samples';

const ROOT = join(import.meta.dir, '..');
// Inside @prismora/elements, as tools/check-templates.ts: imports resolve as in an app that installed it.
const DIR = join(ROOT, 'packages/elements/.sample-check');

/** What a sample may leave to its app: a name, a file or a package that is not ours, null checks, types of its own arguments. */
const FREE = new Set([
  2304, 2868, 2503, 2552, 2580, 2581, 2582, 2592, 2593, 18004, // a name of the app
  2531, 2532, 2533, 18046, 18047, 18048, 18049, // may be null
  7005, 7006, 7019, 7031, 7034, 7053, 7016, 7026, // no type written
  2300, 2451, 2393, 2528, 1184, // one sample for several frameworks says a name more than once
  1308, 1375, 1378, 1108, 2354, // await and return at the top, helpers of the compiler
  2695, 2872, 2839, // an expression that is shown for its value
]);
const OURS = /@prismora\//;
/** What only the types of one place say: any element of a page, and the JSX of a framework that is not compiled here, and an event as a sample in plain JavaScript reads it. */
const elsewhere = (text: string, { code, name }: Sample) => /on type '(?:Element|EventTarget & Element)'/.test(text) || (/JSX\.IntrinsicElements|DetailedHTMLProps/.test(text) && !/solid-js|elements\/(?:solid|react)|from 'react'/.test(code))
  || (/\.js$/.test(name ?? '') && /'detail' does not exist on type 'Event'/.test(text));

function problemsOf(all: Sample[]): string[] {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  const names = new Map<string, Sample>();
  const problems: string[] = [];
  let scripts = 0;
  let pieces = 0;
  for (const [i, sample] of all.entries()) {
    const { script, markup } = partsOf(sample);
    if (script.trim()) {
      scripts++;
      const file = join(DIR, `s${i}.tsx`);
      names.set(file, sample);
      // One line, so the numbers stay those of the sample.
      const jsx = /solid-js|@prismora\/elements\/solid/.test(script) ? '/** @jsxImportSource solid-js */ ' : '';
      writeFileSync(file, `${jsx}export {}; ${script}`);
    }
    for (const piece of markup) {
      pieces++;
      for (const issue of validateMarkup(piece).issues) if (issue.level === 'error') problems.push(`${sample.where}: ${issue.message}`);
    }
  }
  writeFileSync(join(DIR, 'env.d.ts'), "declare module '@prismora/elements/css';\ndeclare module '@prismora/elements/css/*';\ndeclare module '@prismora/fonts/*';\ndeclare module '*.css';\n");
  const program = ts.createProgram([...names.keys(), join(DIR, 'env.d.ts')], {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, lib: ['lib.es2023.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
    strict: true, noEmit: true, skipLibCheck: true, jsx: ts.JsxEmit.ReactJSX, types: [], allowImportingTsExtensions: true, resolveJsonModule: true, experimentalDecorators: true,
  });
  for (const [file, sample] of names) {
    const source = program.getSourceFile(file);
    if (!source) throw new Error(`${file} was not compiled`);
    // What cannot be read says it once: the errors after the first follow from it.
    const unread = program.getSyntacticDiagnostics(source).slice(0, 1);
    for (const d of unread.length ? unread : program.getSemanticDiagnostics(source)) {
      const text = ts.flattenDiagnosticMessageText(d.messageText, '\n');
      if (FREE.has(d.code) || ((d.code === 2307 || d.code === 2882) && !OURS.test(text)) || elsewhere(text, sample)) continue;
      const line = source.getLineAndCharacterOfPosition(d.start ?? 0).line;
      problems.push(`${sample.where}, line ${line + 1} of the sample: TS${d.code} ${text.split('\n').slice(0, 2).join(' ')}\n    ${sample.code.split('\n')[line]?.trim() ?? ''}`);
    }
  }
  if (!problems.length) rmSync(DIR, { recursive: true, force: true });
  console.log(`${all.length} samples of the docs: ${scripts} scripts and ${pieces} pieces of markup checked`);
  return problems;
}

if (import.meta.main) {
  const problems = problemsOf(samples());
  if (problems.length) { console.error(`${problems.length} problems in the samples of the docs:\n${problems.join('\n')}`); process.exit(1); }
}
