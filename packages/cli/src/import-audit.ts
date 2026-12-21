/** Read-only registration analysis. No project module is imported or evaluated by this scan. */
import { parse } from '@babel/parser';
import type { Node } from '@babel/types';
import { COMPONENTS } from '@prismora/elements/manifest';
import { readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { importAliases } from './import-aliases';

const ALL = new Set(['@prismora/elements', '@prismora/elements/define']);
const modules = new Map(COMPONENTS.map((c) => [c.tag, c.module]));
const tagsByModule = new Map<string, string[]>();
for (const [tag, id] of modules) {
  const tags = tagsByModule.get(id) ?? [];
  tags.push(tag);
  tagsByModule.set(id, tags);
}
const extensions = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.mts', '.cjs', '.cts', '.vue', '.svelte', '.astro', '.html'];
const roots = new Set(['src', 'app', 'pages', 'routes', 'components', 'views', 'lib']);
const displayPath = (path: string) => JSON.stringify(path.split('?')[0] ?? '').slice(1, -1);
const skip = new Set(['node_modules', 'vendor', 'build', 'dist', 'coverage', 'tests', '__tests__']);

interface Source {
  file: string;
  tags: Set<string>;
  imports: Set<string>;
  bare: Set<string>;
  lazy: Set<string>;
  reasons: Set<string>;
}
interface Finding {
  kind: 'all' | 'shared' | 'missing' | 'uncertain';
  file: string;
  routes: string[];
  module?: string;
  tags?: string[];
  usedBy?: string[];
  deferredBy?: string[];
  suggestion?: string;
  reasons?: string[];
  blockedBy?: string[];
}

function isNode(value: unknown): value is Node {
  return !!value && typeof value === 'object' && 'type' in value && typeof value.type === 'string';
}

/** A syntax tree distinguishes runtime imports from comments, text, and type-only references. */
function visit(n: Node, source: Source): void {
  const { tags, imports, lazy } = source;
  if (n.type === 'ImportDeclaration') {
    if (n.importKind === 'type') return;
    if (!n.specifiers.length) source.bare.add(n.source.value);
    if (!n.specifiers.length || n.specifiers.some((s) => s.type !== 'ImportSpecifier' || s.importKind !== 'type')) imports.add(n.source.value);
    return;
  }
  if ((n.type === 'ExportNamedDeclaration' || n.type === 'ExportAllDeclaration') && n.source && n.exportKind !== 'type') {
    if (n.type === 'ExportAllDeclaration' || !n.specifiers.length || n.specifiers.some((s) => s.type !== 'ExportSpecifier' || s.exportKind !== 'type')) imports.add(n.source.value);
  }
  if (n.type === 'JSXOpeningElement' && n.name.type === 'JSXIdentifier' && modules.has(n.name.name)) tags.add(n.name.name);
  // Some compilers emit literal HTML in a JSX attribute. Do not treat arbitrary
  // script strings (including examples of markup) as rendered components.
  if (n.type === 'JSXAttribute' && n.name.type === 'JSXIdentifier' && n.name.name === 'innerHTML') {
    const value = n.value?.type === 'JSXExpressionContainer' ? n.value.expression : n.value;
    const text = value?.type === 'StringLiteral' ? value.value
      : value?.type === 'TemplateLiteral' && !value.expressions.length ? value.quasis[0]?.value.cooked : undefined;
    if (text == null) source.reasons.add('dynamic HTML');
    else markup(text, source);
  }
  if (n.type === 'CallExpression') {
    const arg = n.arguments[0];
    const name = n.callee.type === 'Identifier' ? n.callee.name : n.callee.type === 'MemberExpression' && n.callee.property.type === 'Identifier' ? n.callee.property.name : '';
    if (n.callee.type === 'Import' || name === 'require') {
      if (arg?.type === 'StringLiteral') (name === 'require' ? imports : lazy).add(arg.value);
      else source.reasons.add('dynamic import path');
    }
    if (name === 'createElement' || name === 'define') {
      if (arg?.type === 'StringLiteral') {
        const module = modules.get(arg.value);
        if (module) {
          if (name === 'define') lazy.add(module);
          else tags.add(arg.value);
        }
      } else source.reasons.add('dynamic element name');
    }
  }
  if (n.type === 'TemplateElement' && !n.tail && /pm-[\w-]*$/.test(n.value.raw)) source.reasons.add('dynamic tag in a template');
  if (n.type === 'TaggedTemplateExpression') for (const part of n.quasi.quasis) markup(part.value.raw, source);
  for (const child of Object.values(n)) {
    if (Array.isArray(child)) {
      for (const item of child) if (isNode(item)) visit(item, source);
    } else if (isNode(child)) visit(child, source);
  }
}

// Read tags in document order without joining text on either side of a comment.
// Only script blocks in source files are modules. A script in innerHTML is inert.
function markup(text: string, source: Source, script?: (code: string) => void) {
  const tokens = /<!--[\s\S]*?(?:--!?>|$)|<(script|style|textarea|title)(?=[\s/>])([^>]*)>([\s\S]*?)(?:<\/\1(?=[\s/>])[^>]*>|$)|<(pm-[\w-]+)(?=[\s/>])/gi;
  for (const [, block, attrs, body, name] of text.matchAll(tokens)) {
    const tag = name?.toLowerCase();
    if (tag && modules.has(tag)) source.tags.add(tag);
    if (!script || block?.toLowerCase() !== 'script') continue;
    const src = /\bsrc\s*=\s*["']([^"']+)/.exec(attrs ?? '')?.[1];
    if (src) source.imports.add(src); else script(body ?? '');
  }
}
function inspect(file: string, text: string): Source {
  const source: Source = { file, tags: new Set(), bare: new Set(), imports: new Set(), lazy: new Set(), reasons: new Set() };
  const script = (js: string) => {
    try {
      const tree = parse(js, { sourceType: 'unambiguous', plugins: ['typescript', ...(/\.[cm]?ts$/.test(file) ? [] : ['jsx' as const]), 'decorators-legacy'], createImportExpressions: false });
      visit(tree.program, source);
    } catch { source.reasons.add('could not parse the script'); }
  };
  if (/\.(html|vue|svelte|astro)$/.test(file)) {
    // Inspect disjoint ranges. A tag mentioned in a comment or a script string is not markup.
    const front = file.endsWith('.astro') && /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
    if (front && front[1]) script(front[1]);
    markup(front ? text.slice(front[0].length) : text, source, script);
  } else script(text);
  return source;
}

// Discover entries under conventional roots. Elsewhere, index a directory once only if an
// import leads into it. Read just the requested files and never follow a symbolic link.
function sourceIndex(root: string) {
  const sources = new Map<string, Source>();
  const folders = new Set<string>();
  const links = new Set<string>();
  const files = new Set<string>();
  function load(file: string) {
    const source = inspect(file, readFileSync(join(root, file), 'utf8'));
    sources.set(file, source);
    return source;
  }
  function walk(dir: string, discover: boolean) {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      if (entry.name.startsWith('.') || skip.has(entry.name)) continue;
      const file = posix.join(dir, entry.name);
      if (entry.isSymbolicLink()) links.add(file);
      if (entry.isDirectory()) {
        if (discover && (dir || roots.has(entry.name))) walk(file, true);
        else folders.add(file);
      }
      if (!entry.isFile() || !extensions.includes(posix.extname(file)) || /\.(test|spec|d|config)\.[^.]+$/.test(file)) continue;
      if (discover) load(file);
      else files.add(file);
    }
  }
  walk('', true);
  function lookup(file: string) {
    const cached = sources.get(file);
    if (cached) return cached;
    try {
      // Only a directory or regular file seen from its parent can be opened.
      for (let i = file.indexOf('/'); i !== -1; i = file.indexOf('/', i + 1)) {
        const dir = file.slice(0, i);
        if (folders.delete(dir)) walk(dir, false);
      }
      return files.delete(file) ? load(file) : undefined;
    } catch { return undefined; }
  }
  function unresolved(from: string, id: string) {
    const path = localPath(from, id);
    for (let part = path; part !== '.' && part !== '/'; part = posix.dirname(part)) {
      if (links.has(part)) return `skipped symbolic link ${displayPath(part)}`;
    }
    return `unresolved local import ${displayPath(id)}`;
  }
  return { sources, lookup, unresolved };
}

function scan(root: string, aliases: Record<string, unknown>) {
  const { sources, lookup, unresolved } = sourceIndex(root);
  const files = [...sources.values()];
  const edges = new Map<Source, { child: Source; lazy: boolean }[]>();
  const resolve = importAliases(root, aliases, path => resolveLocal(lookup, '', path)?.file);
  const cache = new Map<string, string | null>();
  // Map iteration visits newly reached modules, including their imports, exactly once.
  for (const source of sources.values()) {
    for (const ids of [source.imports, source.bare, source.lazy]) {
      for (const id of ids) {
        if (!cache.has(id)) cache.set(id, resolve(id));
        const target = cache.get(id);
        if (target === null) source.reasons.add(`unresolved alias ${displayPath(id)}`);
        else if (target && target !== id) { ids.delete(id); ids.add(target); }
      }
    }
    const local = [];
    for (const dep of new Set([...source.imports, ...source.lazy])) {
      if (/^(?:#|@\/|~\/)/.test(dep)) source.reasons.add(`unresolved alias ${displayPath(dep)}`);
      if (!dep.startsWith('.') && !dep.startsWith('/')) continue;
      const child = resolveLocal(lookup, source.file, dep);
      if (child) local.push({ child, lazy: !source.imports.has(dep) });
      else if (!posix.extname(dep) || extensions.includes(posix.extname(dep))) source.reasons.add(unresolved(source.file, dep));
    }
    edges.set(source, local);
  }
  return { sources, files, edges };
}

const localPath = (from: string, name: string) => name.startsWith('/') ? name.slice(1) : posix.join(posix.dirname(from), name);

function resolveLocal(lookup: (file: string) => Source | undefined, from: string, name: string) {
  const path = localPath(from, name);
  const base = path.replace(/\.[cm]?jsx?$/, '');
  const direct = lookup(path);
  if (direct) return direct;
  for (const ext of extensions) {
    const source = lookup(base + ext) ?? lookup(base + '/index' + ext);
    if (source) return source;
  }
  return undefined;
}

/** Follow each file-based page, its ancestor layouts, and conventional application entry files. */
function pages({ files, edges }: ReturnType<typeof scan>) {
  const layouts = files.filter((s) => /^(?:\+?layout|_app)\./.test(posix.basename(s.file)));
  const starts = files.filter((s) => /^(?:src\/)?(?:main|entry-client|client|index)\.[^.]+$/.test(s.file));
  const pages = files.filter((s) => !layouts.includes(s) && (/(?:^|\/)\+?page\.[^.]+$/.test(s.file)
    || /^(?:src\/)?(?:views|pages)\//.test(s.file) || /(?:^|\/)routes\/(?:.*\/)?index\.[^.]+$/.test(s.file)));
  // Single-page applications may only expose an App component. Group entry scripts with their HTML.
  const html = starts.filter((s) => s.file.endsWith('.html'));
  const entries = pages.length ? pages : html.length ? html : starts.length ? starts : files.filter((s) => /^(?:src\/)?app\.[^.]+$/i.test(s.file));
  const routes = entries.map((page) => {
    const seen = new Set<Source>();
    const deferred = new Set<Source>();
    function follow(s: Source, lazy: boolean) {
      if (seen.has(s) || (lazy && deferred.has(s))) return;
      (lazy ? deferred : seen).add(s);
      for (const edge of edges.get(s) ?? []) follow(edge.child, lazy || edge.lazy);
    }
    for (const start of starts) follow(start, false);
    for (const layout of layouts) {
      const dir = posix.dirname(layout.file);
      if (dir === '.' || page.file.startsWith(dir + '/')) follow(layout, false);
    }
    follow(page, false);
    const reachable = [...new Set([...seen, ...deferred])];
    const eager = new Set([...seen].flatMap((s) => [...s.imports]));
    const registered = new Set(reachable.flatMap((s) => [...s.imports, ...s.lazy]));
    const tags = new Set(reachable.flatMap((s) => [...s.tags]));
    const eagerTags = deferred.size ? new Set([...seen].flatMap((s) => [...s.tags])) : tags;
    const blockers = reachable.filter((s) => s.reasons.size).map((s) => s.file);
    return { file: page.file, seen, reachable, eager, registered, tags, eagerTags, blockers };
  });

  // An asynchronously loaded view can import a registration module synchronously.
  // Follow that view's static edges only. Other dynamic features may never be opened.
  function staticImports(source: Source) {
    const files = new Set([source]);
    const imports = new Set<string>();
    for (const file of files) {
      for (const id of file.imports) imports.add(id);
      for (const edge of edges.get(file) ?? []) if (!edge.lazy) files.add(edge.child);
    }
    return imports;
  }
  return { routes, staticImports };
}

const statement = (module: string) => `import '${module}'`;

/** Advisory only. Static reachability cannot prove runtime registration or justify deleting code. */
export function auditImports(root: string, allowed: readonly string[] = [], aliases: Record<string, unknown> = {}) {
  const graph = scan(root, aliases);
  const { sources } = graph;
  const { routes, staticImports } = pages(graph);
  const blockers = (items: typeof routes) => [...new Set(items.flatMap((r) => r.blockers))];
  const bySource = new Map<Source, typeof routes>();
  for (const route of routes) for (const source of route.reachable) {
    const entries = bySource.get(source) ?? [];
    entries.push(route);
    bySource.set(source, entries);
  }
  const findings: Finding[] = [];
  const allow = new Set(allowed);
  const names = (items: { file: string }[]) => items.map((s) => s.file);
  for (const source of sources.values()) {
    const relevant = bySource.get(source) ?? [];
    const active = relevant.filter((r) => r.seen.has(source));
    if (source.reasons.size) findings.push({ kind: 'uncertain', file: source.file, routes: names(relevant), reasons: [...source.reasons] });
    let blockedBy: string[] | undefined;
    for (const module of new Set([...source.imports, ...[...source.lazy].filter((id) => ALL.has(id))])) {
      if (allow.has(module)) continue;
      if (ALL.has(module)) {
        const used = new Set(relevant.flatMap((r) => [...r.tags]));
        const specific = [...new Set(COMPONENTS.filter((c) => used.has(c.tag)).map((c) => c.module))];
        findings.push({ kind: 'all', file: source.file, routes: names(relevant), module, tags: [...used], suggestion: specific.map(statement).join('\n') });
      } else if (active.length) {
        const tags = tagsByModule.get(module);
        if (!tags) continue;
        const uses = active.filter((r) => tags.some((tag) => r.tags.has(tag)));
        // A named binding may be used directly without any element in the template.
        if (!uses.length && !source.bare.has(module)) continue;
        const deferred = uses.filter((r) => !tags.some((tag) => r.eagerTags.has(tag)));
        if (uses.length === active.length && !deferred.length) continue;
        blockedBy ??= blockers(active);
        findings.push({
          kind: blockedBy.length ? 'uncertain' : 'shared', file: source.file, routes: names(active), module, tags, usedBy: names(uses),
          ...(deferred.length ? { deferredBy: names(deferred) } : {}),
          ...(blockedBy.length ? { blockedBy } : uses.length ? { suggestion: statement(module) } : {}),
        });
      }
    }
    let linked: Set<string> | undefined;
    for (const tag of source.tags) {
      const module = modules.get(tag);
      if (!module || allow.has(module)) continue;
      const matches = (ids: Set<string>) => [module, ...ALL].some((id) => ids.has(id));
      // Deferred siblings need not run together. The tag's own static registration is sufficient.
      if (matches(source.imports)) continue;
      const delayed = relevant.filter((r) => !matches(r.eager) && matches(r.registered));
      if (delayed.length && !matches(linked ??= staticImports(source))) findings.push({ kind: 'uncertain', file: source.file, routes: names(delayed), module, tags: [tag], reasons: ['registration is only reachable through a dynamic import'], suggestion: statement(module) });
      const missing = relevant.filter((r) => !matches(r.registered));
      if (!missing.length) continue;
      // Unresolved modules in one route cannot hide a definite finding on a different route.
      const finding = { file: source.file, module, tags: [tag], suggestion: statement(module) };
      const known = missing.filter((r) => !r.blockers.length);
      if (known.length) {
        const entry = { ...finding, routes: names(known) };
        if (tag === 'pm-icon') findings.push({ ...entry, kind: 'uncertain', reasons: ['icons can be registered at runtime'] });
        else findings.push({ ...entry, kind: 'missing' });
      }
      const unknown = missing.filter((r) => r.blockers.length);
      if (unknown.length) findings.push({ ...finding, kind: 'uncertain', routes: names(unknown), blockedBy: blockers(unknown) });
    }
  }
  return { files: sources.size, routes: names(routes), findings };
}

/** Group checks affected by the same file in the terminal. JSON retains every individual finding. */
export function importChecks(findings: readonly Finding[]) {
  const affected = new Map<string, { shared: number; tags: Set<string> }>();
  for (const f of findings) for (const file of f.blockedBy ?? []) {
    const group = affected.get(file) ?? { shared: 0, tags: new Set<string>() };
    if (f.usedBy) group.shared++;
    else for (const tag of f.tags ?? []) group.tags.add(tag);
    affected.set(file, group);
  }
  const checks: { level: 'warn' | 'info'; message: string }[] = [];
  for (const f of findings) {
    if (f.blockedBy) continue;
    const { file, module, routes, usedBy, deferredBy, tags, suggestion } = f;
    const why = f.kind === 'all' ? 'registers all elements'
      : f.kind === 'shared' && !usedBy?.length ? 'no matching tag found for this side-effect import'
      : f.kind === 'shared' ? `registration used by ${usedBy?.join(', ')}${deferredBy ? ` (only through dynamic imports on ${deferredBy.join(', ')})` : ''}`
      : f.kind === 'missing' ? `no registration found for ${tags?.join(', ')}`
      : f.reasons?.join(', ');
    const group = !module && affected.get(file);
    const details = group ? [
      group.shared && `${group.shared} shared import${group.shared === 1 ? '' : 's'}`,
      group.tags.size && `possible missing registrations for ${[...group.tags].sort().join(', ')}`,
      'see --json for each finding',
    ].filter(Boolean).join(' · ') : undefined;
    const where = details ?? `entries ${routes.join(', ') || 'unknown'}`;
    checks.push({ level: f.kind === 'uncertain' ? 'info' : 'warn', message: `${file}${module ? ' ' + module : ''} — ${why} (${where})${suggestion ? ` — consider locally: ${suggestion}` : ''}` });
  }
  return checks;
}
