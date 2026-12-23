/**
 * Templates with sample data and a behaviour module live in packages/elements/src/patterns/<id>/{data,behavior}.ts.
 * The CLI and the MCP server hand those two files to the user's project, so their text has to travel inside the
 * published bundles. This writes packages/elements/src/patterns/sources.ts with each file as TypeScript and as
 * JavaScript, with the in-repo imports rewritten to the package names an app uses.
 *
 *   bun tools/build-patterns.ts          write the file
 *   bun tools/build-patterns.ts --check  exit 1 when the committed file is out of date
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { classSheets } from '../packages/elements/src/class-sheets';

const root = join(import.meta.dir, '../packages/elements');
const dir = join(root, 'src/patterns');
const out = join(dir, 'sources.ts');
const exportMap = (JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { exports: Record<string, string> }).exports;

/** The app shell's files: an app gets them in `prismora/app-shell/`, beside the folders of its templates. */
const SHELL = '../app-shell/';

/**
 * A subpath an app can import: listed in the package's exports, directly or through a `*` pattern whose file exists
 * (`./utils/*` takes `utils/download`; the star stands for one file name, never a deeper path).
 */
export const importable = (name: string) => Object.entries(exportMap).some(([key, target]) => {
  if (key === `./${name}`) return true;
  if (!key.endsWith('*') || typeof target !== 'string') return false;
  const prefix = key.slice(2, -1);
  const rest = name.slice(prefix.length);
  return name.startsWith(prefix) && rest !== '' && !rest.includes('/') && existsSync(join(root, target.split('*').join(rest)));
});

/**
 * `../../toast` → `@prismora/elements/toast`; type imports → `@prismora/elements`; files of the same template, and
 * the app shell's (`../app-shell/…`, which every application template starts), stay relative.
 */
export function rewriteImports(code: string, file: string): string {
  // `[^'";]*` lets the names run over several lines (`import {\n  a,\n  b,\n} from '…'`).
  return code.replace(/^(import\s+(type\s+)?[^'";]*?from\s+)(['"])([^'"\n]+)\3/gm, (all, head: string, typeOnly: string | undefined, quote: string, spec: string) => {
    if (!spec.startsWith('.')) return all;
    if (spec.startsWith('./') || spec.startsWith(SHELL)) return all;
    if (typeOnly) return `${head}${quote}@prismora/elements${quote}`;
    const name = spec.replace(/^(\.\.\/)+/, '').replace(/^components\//, '');
    if (!importable(name) && !existsSync(join(root, 'src/components', `${name}.ts`))) {
      throw new Error(`${file}: "${spec}" is not something an app can import. Use a module listed in packages/elements/package.json exports.`);
    }
    return `${head}${quote}@prismora/elements/${name}${quote}`;
  });
}

/** Type annotations removed, everything else (comments, layout) kept as far as the compiler allows. */
function toJs(code: string): string {
  // The file's opening comment sits on a type import the compiler removes: keep it apart.
  const head = code.match(/^\/\*\*[\s\S]*?\*\/\n/)?.[0] ?? '';
  // The compiler drops blank lines: mark them, then put them back.
  const marked = code.slice(head.length).replace(/\n[ \t]*\n/g, '\n/*__blank__*/\n');
  const js = ts.transpileModule(marked, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, verbatimModuleSyntax: true, removeComments: false, newLine: ts.NewLineKind.LineFeed },
  }).outputText;
  const body = js.replace(/^[ \t]*\/\*__blank__\*\/[ \t]*$/gm, '').replace(/^( {4})+/gm, (m) => m.replace(/ {4}/g, '  ')).replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '');
  return (head + body).replace(/\b(data|behavior)\.ts\b/g, '$1.js');
}

/** Elements, icons and classes a template's setup adds after its initial markup was rendered. */
export function registrations(behavior: string, data: string) {
  const tags = new Set<string>();
  const icons = new Set<string>();
  const classes = new Set<string>();
  const literal = (n?: ts.Node) => n && ts.isStringLiteralLike(n) ? n.text : undefined;
  const iconKey = /^(?:icon|iconStart|iconEnd|icon-start|icon-end)$/;
  const addIcon = (n?: ts.Node) => {
    const name = literal(n);
    if (name) icons.add(name);
  };
  // Class names, also from the parts of a condition or a template string. Only those with a sheet of their own matter.
  const addClasses = (n: ts.Node) => {
    if (ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n)) for (const c of n.text.split(/\s+/)) if (classSheets([c]).length) classes.add(c);
    ts.forEachChild(n, addClasses);
  };
  const property = (n: ts.Node, name: string) => ts.isPropertyAccessExpression(n) && n.name.text === name;
  let readsIcons = false;
  function visit(node: ts.Node) {
    if (ts.isBinaryExpression(node) && property(node.left, 'className')) addClasses(node.right);
    if (ts.isPropertyAssignment(node) && /^(?:class|className)$/.test(literal(node.name) ?? node.name.getText())) addClasses(node.initializer);
    if (ts.isCallExpression(node)) {
      const fn = node.expression;
      const call = ts.isIdentifier(fn) ? fn.text : ts.isPropertyAccessExpression(fn) ? fn.name.text : '';
      const [first, second, third] = node.arguments;
      const name = literal(first);
      // make(tag, properties, 'classes', children): an object in that place is a set of attributes, read above.
      if (call === 'make' && third && !ts.isObjectLiteralExpression(third) && !ts.isArrayLiteralExpression(third)) addClasses(third);
      if (call === 'setAttribute' && name === 'class' && second) addClasses(second);
      if (ts.isPropertyAccessExpression(fn) && property(fn.expression, 'classList')) node.arguments.forEach(addClasses);
      if ((call === 'make' || call === 'createElement') && name?.startsWith('pm-')) {
        tags.add(name);
        if (name === 'pm-icon' && second && ts.isObjectLiteralExpression(second)) {
          for (const prop of second.properties) if (ts.isPropertyAssignment(prop) && prop.name.getText() === 'name') addIcon(prop.initializer);
        }
      }
      if (call === 'icon') addIcon(first);
      if (call === 'setAttribute' && name && iconKey.test(name)) addIcon(second);
    }
    if (ts.isPropertyAssignment(node) && iconKey.test(literal(node.name) ?? node.name.getText())) addIcon(node.initializer);
    if (ts.isPropertyAccessExpression(node) && node.name.text === 'icon') readsIcons = true;
    ts.forEachChild(node, visit);
  }
  visit(ts.createSourceFile('behavior.ts', behavior, ts.ScriptTarget.Latest, true));
  // Include icons in subsequent rows and states only when the template reads them.
  if (readsIcons) visit(ts.createSourceFile('data.ts', data, ts.ScriptTarget.Latest, true));
  if (!tags.size && !icons.size && !classes.size) return undefined;
  return { tags: [...tags].sort(), icons: [...icons].sort(), ...(classes.size ? { classes: [...classes].sort() } : {}) };
}

export function build(): string {
  const entries: string[] = [];
  for (const id of readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
    const files: string[] = [];
    let data = '';
    for (const name of ['data', 'behavior'] as const) {
      const file = join(dir, id, `${name}.ts`);
      if (!existsSync(file)) continue;
      const code = rewriteImports(readFileSync(file, 'utf8'), `patterns/${id}/${name}.ts`);
      if (/from\s+['"]\.\.\/(?!app-shell\/)/.test(code)) throw new Error(`patterns/${id}/${name}.ts still imports from the repo after rewriting.`);
      if (name === 'data') data = code;
      const added = name === 'behavior' ? registrations(code, data) : undefined;
      files.push(`    ${name}: { ts: ${JSON.stringify(code)}, js: ${JSON.stringify(toJs(code))}${added ? `, registrations: ${JSON.stringify(added)}` : ''} },`);
    }
    if (files.length) entries.push(`  ${JSON.stringify(id)}: {\n${files.join('\n')}\n  },`);
  }
  return `// Generated by tools/build-patterns.ts from packages/elements/src/patterns/<id>/{data,behavior}.ts — do not edit.
import type { SnippetOptions } from '../catalog';

/** One support file of a template, as TypeScript and as JavaScript. */
export interface PatternFile { ts: string; js: string; registrations?: SnippetOptions['registrations'] }

/** The data and behaviour modules of the templates that have them, as the text an app gets. */
export const PATTERN_SOURCES: Record<string, { data?: PatternFile | undefined; behavior?: PatternFile }> = {
${entries.join('\n')}
};
`;
}

/** Native HTML needs the SVGs at generation time. Only include the icons a template imports. */
async function templateIcons(): Promise<string> {
  const { PATTERN_IDS, scaffoldPage, scaffoldShell } = await import('../packages/mcp/src/tools');
  const pages = [...PATTERN_IDS.map(id => scaffoldPage(id)), scaffoldShell()];
  const exports = new Map<string, Set<string>>();
  for (const { code } of pages) {
    for (const [, names, source] of code.matchAll(/^  import \{ ([^'\n]+) \} from '(@prismora\/icons(?:\/brands)?)';$/gm)) {
      if (!names || !source) continue;
      const group = exports.get(source) ?? new Set<string>();
      for (const name of names.split(', ')) group.add(name.replace(/ as .*/, ''));
      exports.set(source, group);
    }
  }
  return ['// Generated by tools/build-patterns.ts. Only icons used in standalone HTML templates.',
    ...[...exports].map(([source, names]) => `export {\n  ${[...names].sort().join(',\n  ')},\n} from '${source}';`),
    '',
  ].join('\n');
}

if (import.meta.main) {
  const check = process.argv.includes('--check');
  function emit(file: string, code: string) {
    if (!check) writeFileSync(file, code);
    else if (!existsSync(file) || readFileSync(file, 'utf8') !== code) {
      console.error(`${file} is out of date. Run: bun run build:patterns`);
      process.exit(1);
    }
  }
  const next = build();
  emit(out, next);
  emit(join(root, '../cli/src/template-icons.ts'), await templateIcons());
  if (check) console.log('patterns: sources and template icons are up to date');
  else {
    console.log(`patterns: ${(next.length / 1024).toFixed(1)} KB of template sources`);
  }
}
