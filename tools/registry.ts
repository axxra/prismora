/**
 * The test registry: every file of the repository in its place (package → area → module → file), what each file
 * uses, what the build makes from what, and every unit the preflight runs (a step of CI's check job, a browser suite
 * per engine, a group of a suite that is split by element), with what each one depends on. The preflight hashes a
 * unit by the files it reaches here (tools/preflight-cache.ts), so a change runs again exactly the units that use it.
 *
 *   bun run registry           writes tools/registry.json (also a step of `bun run build`)
 *   bun tools/registry.ts --check   exits 1 when tools/registry.json is out of date (the build writes it, and CI's
 *                                   "generated files are committed" step fails on the difference)
 *   bun tools/registry.ts --usage   prints which real app uses which element and how, the checkouts of the Fyrqo site
 *                                   and starter included when they are beside this one (writes nothing)
 *
 * Generated from the code and from tools/registry.config.ts, which holds the little the code cannot show. The edges:
 * - `imports`: what a module imports when it runs (TypeScript's parser; also `<script src>` / `<link href>` of an HTML
 *   page and `@import` / `url()` of a stylesheet); `lazy`: a dynamic `import()`; `types`: `import type` (a type
 *   check reads it, a browser never does);
 * - `reads`: a file, folder or build output a script or test names in a string (`'../packages/elements/src/x.ts'`,
 *   a fixture's address, `SITE_BUILD`), for the scripts and tests, where reading files is what they do;
 * - `loads`: a build output, through `ARTIFACTS`: what it is built from;
 * - `names`: a tag written in a file (`<pm-drawer>`): on the site, where elements load by the tags a page has, that
 *   is what loads the element;
 * - `covers`: a group of a split suite and the elements it exercises (the element, its children, the tags of its
 *   demo, from the catalog);
 * - `usedBy`: element → the apps of this repository that use it (site, examples, templates) and how: by its tag, its
 *   CSS class or an import (tools/registry-usage.ts). Not followed by any unit: it says who would notice a change.
 */
import { isRecord } from '../packages/elements/src/utils/validate';
import { jsonOf, readJson, textOf, textsOf } from './json';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import ts from 'typescript';
import { CATALOG } from '../packages/elements/src/catalog';
import { MANIFEST } from '../packages/elements/src/manifest';
import { job, matrix, plan } from './preflight';
import { type How, report, usage } from './registry-usage';
import { AGGREGATORS, AREAS, ARTIFACTS, CODE, COMPONENT_PAGE, NAMES_ARE_DATA, SPLITS, STEP_INPUTS, type StepInputs } from './registry.config';

const ROOT = join(import.meta.dir, '..');
export const REGISTRY_FILE = 'tools/registry.json';

export interface FileEntry {
  module: string;
  imports?: string[] | undefined;
  lazy?: string[] | undefined;
  types?: string[] | undefined;
  reads?: string[] | undefined;
  /** What its exports read, followed where the file is where a unit or a build starts (a route, a script). */
  entryReads?: string[] | undefined;
  names?: string[] | undefined;
}

export interface ModuleEntry { package: string; area: string; tags?: string[] | undefined; files?: string[] }

export interface UnitEntry {
  kind: 'producer' | 'step' | 'suite' | 'group' | 'results';
  /** The step's inputs (steps). */
  inputs?: StepInputs | undefined;
  /** The suite of ci.yml (suites, groups). */
  suite?: string | undefined;
  /** The engines it runs in: chromium for the browser job, firefox and webkit for the engines job. */
  engines?: string[] | undefined;
  /** Where its closure starts: the test file (a group: its suite's, and the files of a component's page). */
  roots?: string[] | undefined;
  /** The elements a group exercises. */
  covers?: string[] | undefined;
  /** Units whose results this one reads (the lists of a split suite read every group's). */
  after?: string[] | undefined;
}

export interface Registry {
  about: string;
  packages: Record<string, string>;
  areas: Record<string, { about: string; modules: number; files: number }>;
  modules: Record<string, ModuleEntry>;
  artifacts: Record<string, { out: string[]; from: string[] }>;
  units: Record<string, UnitEntry>;
  /** Element → app of this repository → how it uses it (tools/registry-usage.ts; other checkouts only in `--usage`). */
  usedBy: Record<string, Record<string, How[]>>;
  files: Record<string, FileEntry>;
}

/** Runs git; its errors stop the registry (an empty answer would read as a repository with no files). */
const git = (args: string[], cwd = ROOT) => {
  const r = Bun.spawnSync(['git', ...args], { cwd, stdout: 'pipe', stderr: 'pipe' });
  if (r.exitCode !== 0) throw new Error(`git ${args.join(' ')} failed in ${cwd}: ${r.stderr.toString().trim()}`);
  return r.stdout.toString();
};

/** Every file of the work tree that git tracks or would track (new files that are not ignored), that exists. */
export function listFiles(root = ROOT): string[] {
  const all = git(['ls-files', '-z', '--cached', '--others', '--exclude-standard'], root).split('\0').filter(Boolean);
  return [...new Set(all)].filter((f) => existsSync(join(root, f))).sort();
}

/** A path of the config matches: `dir/` a folder, `*` within one folder, otherwise the file itself. */
export function matches(pattern: string, path: string): boolean {
  if (pattern.endsWith('/')) return path.startsWith(pattern);
  if (pattern.includes('*')) return new RegExp(`^${pattern.split('*').map(literally).join('[^/]*')}$`).test(path);
  return path === pattern;
}
const literally = (s: string) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&');

/** A biome `files.includes` pattern: `**` any depth, `*` within a folder, a plain path also everything under it. */
function biomeGlob(pattern: string): RegExp {
  const body = pattern.split('**').map((part) => part.split('*').map(literally).join('[^/]*')).join('.*');
  return new RegExp(`^${body}(/.*)?$`);
}

/** The files biome lints: biome.json's `files.includes`, its `!` patterns taken out. */
export function biomeFiles(files: string[], root = ROOT): string[] {
  const listed = textsOf(jsonOf(readJson(join(root, 'biome.json')).files).includes);
  const patterns = listed.length ? listed : ['**'];
  const keep = patterns.filter((p) => !p.startsWith('!')).map(biomeGlob);
  const drop = patterns.filter((p) => p.startsWith('!')).map((p) => biomeGlob(p.slice(1)));
  return files.filter((f) => keep.some((r) => r.test(f)) && !drop.some((r) => r.test(f)));
}

const ext = (path: string) => /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase() ?? '';

interface Parsed {
  imports: string[];
  lazy: string[];
  types: string[];
  /** Strings that may name a file, with the top-level declaration they are in (none: the file's own code). */
  strings: { text: string; in?: string | undefined }[];
  /** Top-level declarations and the other top-level names each one uses. */
  uses: Map<string, Set<string>>;
  /** Tags it draws: a JSX element `<pm-x>`, `<pm-x` in a string or template (Lit's `html`), or a string that is a tag. */
  tags: Set<string>;
  /** Names imported from each specifier (`*` for a namespace or a side effect). */
  bindings: { spec: string; names: string[] }[];
  exported: Set<string>;
}

const emptyParse = (): Parsed => ({ imports: [], lazy: [], types: [], strings: [], tags: new Set(), uses: new Map(), bindings: [], exported: new Set() });
const OPENING = /<(pm-[a-z0-9]+(?:-[a-z0-9]+)*)/g;
const TAG = /^pm-[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Imports, dynamic imports, type imports and strings of a script, from TypeScript's syntax tree. */
function parseScript(path: string, text: string, into = emptyParse(), withStrings = false): Parsed {
  const kind = /\.(tsx|jsx)$/.test(path) ? ts.ScriptKind.TSX : /\.(js|mjs|cjs)$/.test(path) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, false, kind);
  const literal = (node: ts.Node | undefined) => (node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) ? node.text : undefined);
  const top = new Set<string>();
  for (const statement of source.statements) for (const name of declared(statement)) top.add(name);
  /** The strings that are what an `import()` or `require()` names: edges already, not files read. */
  const specifiers = new Set<ts.Node>();
  const visit = (node: ts.Node, owner: string | undefined, refs: Set<string> | undefined): void => {
    if (ts.isImportDeclaration(node)) {
      const spec = literal(node.moduleSpecifier);
      if (spec !== undefined) {
        const clause = node.importClause;
        (clause?.isTypeOnly ? into.types : into.imports).push(spec);
        const names: string[] = [];
        if (!clause) names.push('*');
        else {
          if (clause.name) names.push('default');
          const bound = clause.namedBindings;
          if (bound && ts.isNamespaceImport(bound)) names.push('*');
          else if (bound) for (const el of bound.elements) names.push((el.propertyName ?? el.name).text);
        }
        if (!clause?.isTypeOnly) into.bindings.push({ spec, names });
      }
      return;
    }
    if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      const spec = literal(node.moduleSpecifier);
      if (spec !== undefined) {
        (node.isTypeOnly ? into.types : into.imports).push(spec);
        // `export { a, b } from` passes on those names only; `export * from` all of them.
        const clause = node.exportClause;
        const names = clause && ts.isNamedExports(clause) ? clause.elements.filter((el) => !el.isTypeOnly).map((el) => (el.propertyName ?? el.name).text) : ['*'];
        if (!node.isTypeOnly) into.bindings.push({ spec, names });
      }
      return;
    }
    if (ts.isImportTypeNode(node)) {
      const arg = node.argument;
      const spec = ts.isLiteralTypeNode(arg) ? literal(arg.literal) : undefined;
      if (spec !== undefined) into.types.push(spec);
    }
    if (ts.isCallExpression(node)) {
      const arg = literal(node.arguments[0]);
      const first = node.arguments[0];
      if (arg !== undefined && node.expression.kind === ts.SyntaxKind.ImportKeyword) { into.lazy.push(arg); if (first) specifiers.add(first); }
      else if (arg !== undefined && ts.isIdentifier(node.expression) && node.expression.text === 'require') { into.imports.push(arg); if (first) specifiers.add(first); }
    }
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && TAG.test(node.tagName.getText(source))) into.tags.add(node.tagName.getText(source));
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      if (TAG.test(node.text)) into.tags.add(node.text);
      for (const m of node.text.matchAll(OPENING)) into.tags.add(m[1] ?? '');
    }
    if (withStrings && !specifiers.has(node)) {
      if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
        into.strings.push(owner === undefined ? { text: node.text } : { text: node.text, in: owner });
      }
      if (refs && ts.isIdentifier(node) && top.has(node.text)) refs.add(node.text);
    }
    ts.forEachChild(node, (child) => visit(child, owner, refs));
  };
  for (const statement of source.statements) {
    const names = declared(statement);
    const exported = ts.canHaveModifiers(statement) && (ts.getModifiers(statement) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (exported) for (const name of names) into.exported.add(name);
    if (names.length) {
      const refs = new Set<string>();
      visit(statement, names[0], refs);
      for (const name of names) into.uses.set(name, new Set([...(into.uses.get(name) ?? []), ...refs]));
    } else {
      const refs = new Set<string>();
      visit(statement, undefined, refs);
      // What the file's own code uses is read whenever the file runs.
      into.uses.set('', new Set([...(into.uses.get('') ?? []), ...refs]));
    }
  }
  return into;
}

/** The names a top-level statement declares. */
function declared(statement: ts.Statement): string[] {
  if (ts.isVariableStatement(statement)) return statement.declarationList.declarations.flatMap((d) => (ts.isIdentifier(d.name) ? [d.name.text] : []));
  if ((ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) && statement.name) return [statement.name.text];
  return [];
}

const SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script\b[^>]*>/gi;
/** A page's comments and scripts, matched to be passed over, and the tags written outside them. */
const MARKUP = /<!--[\s\S]*?--!?>|<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>|<(pm-[a-z0-9]+(?:-[a-z0-9]+)*)/gi;

/** Imports of a file of any kind. `strings`: also the strings that may name files (scripts and tests). */
function parse(path: string, text: string, withStrings: boolean): Parsed {
  const e = ext(path);
  if (['ts', 'tsx', 'mts', 'cts', 'js', 'jsx', 'mjs', 'cjs'].includes(e)) return parseScript(path, text, emptyParse(), withStrings);
  const out = emptyParse();
  if (e === 'css') {
    for (const m of text.matchAll(/@import\s+(?:url\(\s*)?['"]?([^'")\s;]+)/g)) out.imports.push(m[1] ?? '');
    for (const m of text.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) out.imports.push(m[1] ?? '');
  }
  if (['svelte', 'vue', 'astro', 'html'].includes(e)) {
    for (const m of text.matchAll(MARKUP)) if (m[1]) out.tags.add(m[1].toLowerCase());
    for (const m of text.matchAll(SCRIPT)) {
      const src = /\bsrc=["']([^"']+)["']/.exec(m[1] ?? '')?.[1];
      if (src) out.imports.push(src);
      else parseScript(`${path}.ts`, m[2] ?? '', out, withStrings);
    }
    if (e === 'astro') {
      const front = /^---\n([\s\S]*?)\n---/.exec(text)?.[1];
      if (front) parseScript(`${path}.ts`, front, out, withStrings);
    }
    for (const m of text.matchAll(/<link\b[^>]*\bhref=["']([^"']+)["']/gi)) out.imports.push(m[1] ?? '');
    for (const m of text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
      for (const i of (m[1] ?? '').matchAll(/@import\s+(?:url\(\s*)?['"]?([^'")\s;]+)/g)) out.imports.push(i[1] ?? '');
    }
  }
  return out;
}

/** Where a script or a test may read files from: the strings in these are looked at as paths. */
const READERS = ['tests/', 'tools/', 'packages/*/test/', 'apps/site/', 'playgrounds/'];
const reads = (path: string) => READERS.some((p) => (p.includes('*') ? new RegExp(`^${p.replaceAll('*', '[^/]+')}`).test(path) : path.startsWith(p)));
/** A string that is a path and nothing else. */
const PATHLIKE = /^(?:\.{1,2}\/)*\/?[\w@.\-[\]]+(?:\/[\w@.\-[\]]*)*$/;

interface Resolver {
  /** A file path, `dir/` for a folder, `artifact:<name>` for a build output; undefined for a package outside. */
  resolve(spec: string, from: string): string | undefined;
  artifactOf(path: string): string | undefined;
}

/** Resolves imports among the files of the repository: relative paths, `#` imports and the workspace's packages. */
function resolver(files: Set<string>, artifacts: Record<string, { out: string[]; from: string[] }>, packages: Map<string, string>, root: string): Resolver {
  const json = new Map<string, Record<string, unknown>>();
  const pkgJson = (dir: string) => {
    let j = json.get(dir);
    if (!j) { j = readJson(join(root, dir, 'package.json')); json.set(dir, j); }
    return j;
  };
  const artifactOf = (path: string) => {
    for (const [name, a] of Object.entries(artifacts)) if (a.out.some((o) => (o.endsWith('/') ? path.startsWith(o) || `${path}/` === o : path === o))) return `artifact:${name}`;
    return undefined;
  };
  const dirs = new Set<string>();
  for (const f of files) for (let d = posix.dirname(f); d !== '.'; d = posix.dirname(d)) dirs.add(`${d}/`);
  const probe = (base: string): string | undefined => {
    const p = posix.normalize(base).replace(/^\.\//, '').replace(/\/+$/, '');
    if (p.startsWith('../')) return undefined;
    const tries = [p, ...['ts', 'tsx', 'js', 'mjs', 'json', 'css', 'svelte', 'vue'].map((x) => `${p}.${x}`), ...['ts', 'tsx', 'js'].map((x) => `${p}/index.${x}`)];
    if (/\.(js|mjs|jsx)$/.test(p)) tries.push(p.replace(/\.(m?js|jsx)$/, '.ts'), p.replace(/\.(m?js|jsx)$/, '.tsx'));
    for (const t of tries) if (files.has(t)) return t;
    const built = artifactOf(p);
    if (built) return built;
    if (dirs.has(`${p}/`)) return `${p}/`;
    return undefined;
  };
  /** The nearest folder at or above `dir` with a package.json of the workspace. */
  const owner = (path: string) => {
    for (let d = posix.dirname(path); ; d = posix.dirname(d)) {
      if (files.has(d === '.' ? 'package.json' : `${d}/package.json`)) return d;
      if (d === '.') return '.';
    }
  };
  const pick = (target: unknown): string | undefined => {
    if (typeof target === 'string') return target;
    if (isRecord(target)) for (const key of ['default', 'import', 'svelte', 'browser', 'types']) { const v = pick(target[key]); if (v) return v; }
    return undefined;
  };
  /** A subpath through an `exports` or `imports` map, with `*` patterns. */
  const through = (map: unknown, key: string): string | undefined => {
    if (!isRecord(map)) return key === '.' ? pick(map) : undefined;
    if (map[key] !== undefined) return pick(map[key]);
    for (const [pattern, target] of Object.entries(map)) {
      const star = pattern.indexOf('*');
      if (star < 0) continue;
      const [head, tail] = [pattern.slice(0, star), pattern.slice(star + 1)];
      if (key.startsWith(head) && key.endsWith(tail) && key.length >= head.length + tail.length) {
        const hit = pick(target);
        if (hit) return hit.replaceAll('*', key.slice(head.length, key.length - tail.length));
      }
    }
    return undefined;
  };
  const resolve = (raw: string, from: string): string | undefined => {
    if (/^(https?:|data:|mailto:|javascript:|blob:|node:|bun:|\{)/.test(raw) || raw === '') return undefined;
    let spec = raw.split('?')[0] ?? raw;
    if (!spec.startsWith('#')) spec = spec.split('#')[0] ?? spec;
    if (spec.startsWith('#')) {
      // A package's own `imports` map (`#lib/*`); an anchor of a page is not in it.
      const dir = owner(from);
      const target = spec.length > 1 ? through(pkgJson(dir).imports, spec) : undefined;
      return target ? probe(posix.join(dir, target)) : undefined;
    }
    if (spec.startsWith('/')) return probe(spec.slice(1));
    if (spec.startsWith('.')) return probe(posix.join(posix.dirname(from), spec));
    const parts = spec.split('/');
    const name = spec.startsWith('@') ? parts.slice(0, 2).join('/') : (parts[0] ?? '');
    const dir = packages.get(name);
    if (dir === undefined) return undefined;
    const sub = spec.slice(name.length);
    const exports = pkgJson(dir).exports;
    const target = exports === undefined ? (sub ? `.${sub}` : 'index') : through(exports, `.${sub}`);
    return target ? probe(posix.join(dir, target)) : undefined;
  };
  return { resolve, artifactOf };
}

/** The artifacts of the config, `{app}` written out for each reference app. */
function artifactsOf(files: string[]): Record<string, { out: string[]; from: string[] }> {
  const apps = [...new Set(files.filter((f) => /^examples\/[^/]+\/package\.json$/.test(f)).map((f) => f.split('/')[1] ?? ''))].sort();
  const out: Record<string, { out: string[]; from: string[] }> = {};
  for (const [name, a] of Object.entries(ARTIFACTS)) {
    if (!name.includes('{app}')) { out[name] = a; continue; }
    for (const app of apps) out[name.replace('{app}', app)] = { out: a.out.map((o) => o.replace('{app}', app)), from: a.from.map((f) => f.replace('{app}', app)) };
  }
  return out;
}

/** The element modules: each element's file, its stylesheet, its styles module and its own folder, by its tags. */
function elementModules(files: string[]): Map<string, { tags: string[]; files: string[]; area: string }> {
  const byFile = new Map<string, string[]>();
  for (const c of MANIFEST.components) {
    const file = `packages/elements/src/components/${c.module.replace('@prismora/elements/', '')}.ts`;
    byFile.set(file, [...(byFile.get(file) ?? []), c.tag]);
  }
  const top = new Set(CATALOG.filter((e) => !e.childOf).map((e) => e.tag));
  const modules = new Map<string, { tags: string[]; files: string[]; area: string }>();
  for (const [file, tags] of [...byFile].sort(([a], [b]) => a.localeCompare(b))) {
    const id = tags.find((t) => top.has(t)) ?? tags[0] ?? file;
    const base = posix.basename(file, '.ts');
    const own = files.filter((f) => f === file || f === `packages/elements/css/src/components/${base}.css` || f === `packages/elements/src/styles/${base}.ts` || f.startsWith(`packages/elements/src/${base}/`));
    const category = CATALOG.find((e) => e.tag === id)?.category;
    modules.set(id, { tags: tags.sort(), files: own, area: category ? category.toLowerCase() : 'elements core' });
  }
  return modules;
}

/** Writes the registry from the code and the config. */
export function generate(root = ROOT, files = listFiles(root)): Registry {
  const fileSet = new Set(files);
  const artifacts = artifactsOf(files);
  // Packages: every package.json of the workspace, by name.
  const rootJson = readJson(join(root, 'package.json'));
  const rootName = textOf(rootJson, 'name');
  const workspaceDirs = files.filter((f) => f.endsWith('/package.json') && textsOf(rootJson.workspaces).some((w) => new RegExp(`^${w.replaceAll('*', '[^/]+')}/package\\.json$`).test(f))).map((f) => posix.dirname(f));
  const packages = new Map<string, string>([[rootName, '.']]);
  for (const dir of workspaceDirs) packages.set(textOf(readJson(join(root, dir, 'package.json')), 'name'), dir);
  const packageOf = (path: string) => {
    let best = rootName;
    let length = -1;
    for (const [name, dir] of packages) if (dir !== '.' && path.startsWith(`${dir}/`) && dir.length > length) { best = name; length = dir.length; }
    return best;
  };

  /** The folder of the package a file is in ('.' for the root). */
  const packageDir = (path: string) => packages.get(packageOf(path)) ?? '.';
  const elements = elementModules(files);
  const elementOf = new Map<string, string>();
  for (const [id, m] of elements) for (const f of m.files) elementOf.set(f, id);
  const tagModule = new Map<string, string>();
  for (const [id, m] of elements) for (const t of m.tags) tagModule.set(t, id);

  const areaOf = (path: string): string | undefined => {
    const element = elementOf.get(path);
    if (element) return elements.get(element)?.area;
    let best: string | undefined;
    let length = -1;
    for (const [area, a] of Object.entries(AREAS)) for (const p of a.paths) if (matches(p, path) && p.length > length) { best = area; length = p.length; }
    return best;
  };
  const unassigned = files.filter((f) => !areaOf(f));
  if (unassigned.length) throw new Error(`No area for ${unassigned.length} file(s): add their folder to AREAS in tools/registry.config.ts:\n${unassigned.slice(0, 20).join('\n')}`);

  const res = resolver(fileSet, artifacts, packages, root);
  const parsed = new Map<string, Parsed>();
  const names = new Map<string, string[]>();
  for (const f of files) {
    const e = ext(f);
    if (!['ts', 'tsx', 'mts', 'cts', 'js', 'jsx', 'mjs', 'cjs', 'css', 'svelte', 'vue', 'astro', 'html'].includes(e)) continue;
    const text = readFileSync(join(root, f), 'utf8');
    parsed.set(f, parse(f, text, reads(f)));
    const p = parsed.get(f);
    const tags = [...new Set([...(p?.tags ?? [])].map((t) => tagModule.get(t)).filter((m): m is string => !!m))].sort();
    if (tags.length) names.set(f, tags);
  }

  /**
   * What one string names: a file, a folder or a build output. Only a string that is a path as a whole (one piece of
   * a template literal counts: `/tests/fixtures/app.html` in an address), never a path inside a sentence. A path
   * that starts with `/` or with a top folder is from the root (the test server serves the repository), one that
   * starts with `.` or names a file beside this one is from here.
   */
  const named = (raw: string, from: string): string[] => {
    const text = raw.trim();
    if (!PATHLIKE.test(text) || /^[./]+$/.test(text)) return [];
    // In the site's code `/docs` is an address, not a path of the repository (only a test serves the repository).
    const site = from.startsWith('apps/site/') && !from.startsWith('apps/site/test/');
    if (site && text.startsWith('/')) return [];
    const tries = text.startsWith('.') || text.startsWith('/') ? [text] : text.includes('/') ? [`./${text}`, ...(site ? [] : [`/${text}`])] : /\.[a-z]+$/.test(text) ? [`./${text}`] : [];
    // From the folder of the file's package too: a build script reads `join(ROOT, '../../CHANGELOG.md')`.
    const pkg = packageDir(from);
    if (text.startsWith('.') && pkg !== '.') tries.push(`/${posix.join(pkg, text)}`);
    // A package's file by its name: `require.resolve('@prismora/elements/components.json')`.
    if (/^@?[a-z]/.test(text) && text.includes('/')) tries.push(text);
    // A folder only when the string says where from (`../examples`) or is the start of a file's path
    // (`/playgrounds/html/${file}`): `/docs` is an address of the site.
    return tries.map((t) => res.resolve(t, from)).filter((p): p is string => !!p && p !== from && (!p.endsWith('/') || text.startsWith('.') || text.endsWith('/')));
  };
  // Reads by top-level declaration: an importer reads what the names it imports read.
  const readsBy = new Map<string, Map<string, Set<string>>>();
  for (const [f, p] of parsed) {
    const by = new Map<string, Set<string>>();
    for (const s of p.strings) {
      const key = s.in ?? '';
      for (const r of named(s.text, f)) by.set(key, new Set([...(by.get(key) ?? []), r]));
    }
    readsBy.set(f, by);
  }
  /** What reading these names of a file reads: their own strings and those of the names they use, in the file. */
  const readsOf = (f: string, wanted: string[]): Set<string> => {
    const p = parsed.get(f);
    const by = readsBy.get(f);
    const out = new Set<string>();
    if (!p || !by) return out;
    const seen = new Set<string>();
    const todo = wanted.includes('*') ? ['', ...p.uses.keys()] : ['', ...wanted];
    while (todo.length) {
      const name = todo.pop() ?? '';
      if (seen.has(name)) continue;
      seen.add(name);
      for (const r of by.get(name) ?? []) out.add(r);
      for (const u of p.uses.get(name) ?? []) todo.push(u);
    }
    return out;
  };

  const entries: Record<string, FileEntry> = {};
  const unresolved: string[] = [];
  for (const f of files) {
    const p = parsed.get(f);
    const element = elementOf.get(f);
    const entry: FileEntry = { module: element ?? (f.includes('/') ? posix.dirname(f) : '.') };
    if (p) {
      const list = (specs: string[]) => {
        const out = new Set<string>();
        for (const s of specs) {
          const r = res.resolve(s, f);
          if (r) out.add(r);
          else if (/^\.\.?\//.test(s) && !f.startsWith('examples/')) unresolved.push(`${f}: ${s}`);
        }
        out.delete(f);
        return [...out].sort();
      };
      const imports = list(p.imports);
      const lazy = list(p.lazy).filter((x) => !imports.includes(x));
      const types = list(p.types).filter((x) => !imports.includes(x) && !lazy.includes(x));
      if (imports.length) entry.imports = imports;
      if (lazy.length) entry.lazy = lazy;
      if (types.length) entry.types = types;
      // A script's or test's reads: its own strings, and what the names it imports from other scripts read.
      if (reads(f)) {
        // The file's own code, and the declarations it uses (a suite's tests use all of them; a helper module's
        // exports count only where they are imported, below).
        const r = readsOf(f, []);
        for (const b of p.bindings) {
          const target = res.resolve(b.spec, f);
          if (target && target !== f && reads(target)) for (const x of readsOf(target, b.names)) r.add(x);
        }
        for (const x of [...imports, ...lazy]) r.delete(x);
        r.delete(f);
        if (r.size) entry.reads = [...r].sort();
        const more = [...readsOf(f, [...p.exported])].filter((x) => !r.has(x) && x !== f && !imports.includes(x) && !lazy.includes(x));
        if (more.length) entry.entryReads = more.sort();
      }
    }
    const n = names.get(f)?.filter((m) => m !== element);
    if (n?.length) entry.names = n;
    entries[f] = entry;
  }
  if (unresolved.length) throw new Error(`Imports that name no file of the repository (and no build output of ARTIFACTS in tools/registry.config.ts):\n${unresolved.slice(0, 20).join('\n')}`);

  // Modules: the elements, and a folder for everything else.
  const modules: Record<string, ModuleEntry> = {};
  for (const f of files) {
    const id = entries[f]?.module ?? '.';
    if (modules[id]) continue;
    const element = elements.get(id);
    modules[id] = element ? { package: packageOf(f), area: element.area, tags: element.tags, files: element.files } : { package: packageOf(f), area: areaOf(f) ?? '' };
  }
  const areas: Registry['areas'] = {};
  for (const [name, a] of Object.entries(AREAS)) areas[name] = { about: a.about, modules: 0, files: 0 };
  for (const c of new Set(CATALOG.map((e) => e.category.toLowerCase()))) areas[c] ??= { about: `the ${c} elements of the catalog`, modules: 0, files: 0 };
  for (const m of Object.values(modules)) { const a = areas[m.area]; if (a) a.modules++; }
  for (const f of files) { const a = areas[areaOf(f) ?? '']; if (a) a.files++; }
  const stale = Object.entries(AREAS).flatMap(([name, a]) => a.paths.filter((p) => !files.some((f) => matches(p, f))).map((p) => `${name}: ${p}`));
  if (stale.length) throw new Error(`Paths of AREAS in tools/registry.config.ts that match no file:\n${stale.join('\n')}`);

  return { about: 'Generated by tools/registry.ts from the code and tools/registry.config.ts (`bun run registry`). Do not edit.', packages: Object.fromEntries([...packages].sort(([a], [b]) => a.localeCompare(b))), areas, modules: sortKeys(modules), artifacts, units: units(), usedBy: usage(root, { outside: false }).usedBy, files: entries };
}

/** Every unit the preflight can run: CI's steps and suites (read from ci.yml), and the groups of a split suite. */
export function units(root = ROOT): Record<string, UnitEntry> {
  const ci = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8');
  const all = plan({ browser: true, engines: [], slow: 0, codeql: true, suites: [] }, ci);
  const out: Record<string, UnitEntry> = {};
  const chrome = matrix(job(ci, 'browser'), 'suite');
  const engines = matrix(job(ci, 'engines'), 'browser');
  const inEngines = matrix(job(ci, 'engines'), 'suite');
  for (const step of all) {
    // size-<suite> runs a browser-job suite with no browser: its unit is the suite's, made below.
    if (step.name.startsWith('browser-') || step.name.startsWith('size-') || engines.some((e) => step.name.startsWith(`${e}-`))) continue;
    const inputs = STEP_INPUTS[step.name];
    if (!inputs) throw new Error(`No inputs for the step "${step.name}": add it to STEP_INPUTS in tools/registry.config.ts`);
    out[step.name] = inputs === 'producer' ? { kind: 'producer' } : { kind: 'step', inputs };
  }
  const top = CATALOG.filter((e) => !e.childOf);
  const knownTags = new Set(MANIFEST.components.map((c) => c.tag));
  for (const suite of [...new Set([...chrome, ...inEngines])]) {
    const on = [...(chrome.includes(suite) ? ['chromium'] : []), ...(inEngines.includes(suite) ? engines : [])];
    const roots = [`tests/${suite}.test.ts`];
    const split = SPLITS[suite];
    if (!split) { out[suite] = { kind: 'suite', suite, engines: on, roots }; continue; }
    const groups: string[] = [];
    for (const entry of top) {
      const family = CATALOG.filter((e) => e.tag === entry.tag || e.childOf === entry.tag);
      const shown = new Set(family.map((e) => e.tag));
      for (const e of family) for (const m of e.demo.matchAll(/<(pm-[a-z0-9-]+)/g)) if (knownTags.has(m[1] ?? '')) shown.add(m[1] ?? '');
      const id = `${suite}:${entry.tag}`;
      groups.push(id);
      out[id] = { kind: 'group', suite, engines: on, covers: [...shown].sort() };
    }
    if (split.from) out[`${suite}:lists`] = { kind: 'results', suite, engines: on, roots, after: groups };
  }
  return out;
}

const sortKeys = <T>(o: Record<string, T>): Record<string, T> => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

/** The registry as text: one line per entry, so a review sees one line for each file, module or unit that changed. */
export function format(reg: Registry): string {
  const section = (name: string, o: Record<string, unknown>, last = false) =>
    `  ${JSON.stringify(name)}: {\n${Object.entries(o).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n  }${last ? '' : ','}\n`;
  return `{\n  "about": ${JSON.stringify(reg.about)},\n${section('packages', reg.packages)}${section('areas', reg.areas)}${section('modules', reg.modules)}${section('artifacts', reg.artifacts)}${section('units', reg.units)}${section('usedBy', reg.usedBy)}${section('files', reg.files, true)}}\n`;
}

const isRegistry = (v: unknown): v is Registry => isRecord(v) && typeof v.about === 'string'
  && [v.packages, v.areas, v.modules, v.artifacts, v.units, v.usedBy, v.files].every((part) => isRecord(part));

/** The checked-in registry. */
export function load(root = ROOT): Registry {
  const written: unknown = readJson(join(root, REGISTRY_FILE));
  if (!isRegistry(written)) throw new Error(`${REGISTRY_FILE} has another shape: write it again with bun tools/registry.ts`);
  return written;
}

// ---------------------------------------------------------------------------------------------------------------
// Closures: what a unit depends on.

/** The edges by which a file is reached as a start: a unit's own files, a build's sources, a page's files. */
const ENTRY_EDGES = new Set(['runs', 'page', 'in', 'built from', 'input', 'everything']);

/** How a node was reached: the node before it and the kind of edge. */
export type Trail = Map<string, { from: string; edge: string }>;

/** Everything a unit depends on, as file paths, with how each was reached (for `--affected`). */
export function closure(reg: Registry, id: string, files: string[] = Object.keys(reg.files)): { files: Set<string>; trail: Trail } {
  const unit = reg.units[id];
  if (!unit) throw new Error(`No unit ${id} in the registry`);
  const trail: Trail = new Map();
  const seen = new Set<string>();
  const out = new Set<string>();
  const page = unit.kind === 'group';
  const elementFiles = new Set(Object.values(reg.modules).flatMap((m) => (m.tags ? (m.files ?? []) : [])));
  const elementEntries = new Set(Object.values(reg.modules).flatMap((m) => (m.tags ? (m.files ?? []).filter((f) => f.startsWith('packages/elements/src/components/')) : [])));
  const aggregator = (f: string) => Object.keys(AGGREGATORS).some((p) => matches(p, f));
  const namesAreData = (f: string) => Object.keys(NAMES_ARE_DATA).some((p) => matches(p, f));
  const todo: string[] = [];
  const push = (node: string, from: string, edge: string) => {
    if (seen.has(node)) return;
    seen.add(node);
    trail.set(node, { from, edge });
    todo.push(node);
  };
  const under = (prefix: string) => files.filter((f) => f.startsWith(prefix));
  const step = unit.inputs;
  if (unit.kind === 'producer' || step === 'everything' || step === 'producer') for (const f of files) push(f, id, 'everything');
  else if (step && typeof step === 'object') {
    let roots: string[] = [];
    if ('biome' in step) roots = [...biomeFiles(files), 'biome.json'];
    else if ('code' in step) roots = files.filter((f) => (CODE.includes(ext(f)) && (!step.under || step.under.some((u) => matches(u, f)))) || step.also?.some((u) => matches(u, f)));
    else roots = files.filter((f) => step.under.some((u) => matches(u, f)));
    for (const r of roots) push(r, id, 'input');
  }
  // A group opens a component's page: its suite's test file, and the files that page is made from.
  const roots = unit.kind === 'group' ? [`tests/${unit.suite}.test.ts`, ...COMPONENT_PAGE] : (unit.roots ?? []);
  for (const r of roots) {
    if (r.endsWith('/')) for (const f of under(r)) push(f, id, 'page');
    else push(r, id, r.startsWith('tests/') ? 'runs' : 'page');
  }
  for (const tag of unit.covers ?? []) {
    const m = reg.modules[tag];
    for (const f of m?.files ?? []) push(f, id, `covers ${tag}`);
  }
  while (todo.length) {
    const node = todo.pop() ?? '';
    if (node.startsWith('artifact:')) {
      const name = node.slice('artifact:'.length);
      // A group on a component's page depends on that page, not on the whole site (COMPONENT_PAGE is in its roots).
      if (page && name === 'site') continue;
      for (const f of reg.artifacts[name]?.from ?? []) {
        if (f.endsWith('/')) for (const g of under(f)) push(g, node, 'built from');
        else push(f, node, 'built from');
      }
      continue;
    }
    if (node.endsWith('/')) { for (const g of under(node)) push(g, node, 'in'); continue; }
    out.add(node);
    const entry = reg.files[node];
    // A linter reads each file alone: what a file imports is linted only when biome.json takes it too.
    if (!entry || (step && typeof step === 'object' && 'biome' in step)) continue;
    const fanOut = page && aggregator(node);
    const follow = (targets: string[] | undefined, edge: string) => {
      for (const t of targets ?? []) if (!(fanOut && elementFiles.has(t))) push(t, node, edge);
    };
    follow(entry.imports, 'imports');
    follow(entry.lazy, 'imports later');
    if (unit.kind === 'step') follow(entry.types, 'types');
    // A step reads code (a type check, a linter, a scanner) or every file; a test also reads the files it names.
    if (unit.kind !== 'step') {
      follow(entry.reads, 'reads');
      // A file a unit runs or a build starts from runs its exports too (a route's page, a script's main).
      if (ENTRY_EDGES.has(trail.get(node)?.edge ?? '')) follow(entry.entryReads, 'reads');
    }
    // On the site an element loads when a tag of it is on the page (src/lib/elements.ts): the site's files draw
    // theirs, and an element draws the ones its template has.
    if (page && entry.names && !namesAreData(node) && (node.startsWith('apps/site/') || elementEntries.has(node))) {
      for (const tag of entry.names) for (const f of reg.modules[tag]?.files ?? []) push(f, node, `shows ${tag}`);
    }
  }
  return { files: out, trail };
}

/** How a unit reaches a file: the file first, then each node up to the unit, as `a → pm-input → standalone bundle`. */
export function pathTo(reg: Registry, trail: Trail, file: string, id: string): string {
  const label = (node: string) => {
    if (node.startsWith('artifact:')) return node.slice('artifact:'.length);
    const m = reg.files[node]?.module;
    return m && reg.modules[m]?.tags ? `${m} (${node})` : node;
  };
  const chain: string[] = [file];
  for (let at = trail.get(file); at && at.from !== id && chain.length < 12; at = trail.get(at.from)) chain.push(label(at.from));
  return chain.join(' → ');
}

if (import.meta.main && process.argv.includes('--usage')) {
  // Read-only: what the apps use, the other checkouts included when they are here.
  console.log(report(usage()));
} else if (import.meta.main) {
  const text = format(generate());
  // `--file=<path>`: check another copy (the tests check a stale one).
  const path = resolve(ROOT, process.argv.find((a) => a.startsWith('--file='))?.slice('--file='.length) ?? REGISTRY_FILE);
  if (process.argv.includes('--check')) {
    if (!existsSync(path) || readFileSync(path, 'utf8') !== text) {
      console.error(`${REGISTRY_FILE} is out of date: run \`bun run registry\` and commit it.`);
      process.exit(1);
    }
  } else if (!existsSync(path) || readFileSync(path, 'utf8') !== text) writeFileSync(path, text);
}
