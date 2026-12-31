/** Read-only registration analysis. No project module is imported or evaluated by this scan. */
import { parse } from '@babel/parser';
import type { Node } from '@babel/types';
import { COMPONENTS } from '@prismora/elements/manifest';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';
import { workspaceOf } from './files';
import { fyrqoElements } from './fyrqo';
import { importAliases } from './import-aliases';
import { roots, skip } from './sources';

const ALL = new Set(['@prismora/elements', '@prismora/elements/define']);
const modules = new Map(COMPONENTS.map((c) => [c.tag, c.module]));
const tagsByModule = new Map<string, string[]>();
for (const [tag, id] of modules) {
  const tags = tagsByModule.get(id) ?? [];
  tags.push(tag);
  tagsByModule.set(id, tags);
}
const extensions = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.mts', '.cjs', '.cts', '.vue', '.svelte', '.astro', '.html'];
const displayPath = (path: string) => JSON.stringify(path.split('?')[0] ?? '').slice(1, -1);

interface Source {
  file: string;
  tags: Map<string, Set<number>>;
  imports: Map<string, number>;
  bare: Set<string>;
  lazy: Map<string, number>;
  reasons: Set<string>;
}
interface Owner {
  file: string;
  line: number;
  module: string;
  kind: 'eager' | 'deferred' | 'registry';
}
interface Usage {
  file: string;
  line: number;
  module: string;
  tag: string;
  owners: Owner[];
  status: 'registered' | 'missing' | 'uncertain' | 'duplicate';
  confidence: 'high' | 'uncertain';
  blockedBy?: string[];
}
interface Finding {
  kind: 'all' | 'shared' | 'missing' | 'uncertain' | 'duplicate';
  file: string;
  routes: string[];
  module?: string;
  tags?: string[];
  usedBy?: string[];
  deferredBy?: string[];
  suggestion?: string;
  reasons?: string[];
  blockedBy?: string[];
  line?: number;
  owners?: Owner[];
  confidence?: Usage['confidence'];
}

function isNode(value: unknown): value is Node {
  return !!value && typeof value === 'object' && 'type' in value && typeof value.type === 'string';
}

/** A syntax tree distinguishes runtime imports from comments, text, and type-only references. */
function visit(n: Node, source: Source): void {
  const { imports, lazy } = source;
  const line = n.loc?.start.line ?? 1;
  if (n.type === 'ImportDeclaration') {
    if (n.importKind === 'type') return;
    if (!n.specifiers.length) source.bare.add(n.source.value);
    if (!n.specifiers.length || n.specifiers.some((s) => s.type !== 'ImportSpecifier' || s.importKind !== 'type')) imports.set(n.source.value, line);
    return;
  }
  if ((n.type === 'ExportNamedDeclaration' || n.type === 'ExportAllDeclaration') && n.source && n.exportKind !== 'type') {
    if (n.type === 'ExportAllDeclaration' || !n.specifiers.length || n.specifiers.some((s) => s.type !== 'ExportSpecifier' || s.exportKind !== 'type')) imports.set(n.source.value, line);
  }
  if (n.type === 'JSXOpeningElement' && n.name.type === 'JSXIdentifier') recordTag(source, n.name.name, line);
  // Some compilers emit literal HTML in a JSX attribute. Do not treat arbitrary
  // script strings (including examples of markup) as rendered components.
  if (n.type === 'JSXAttribute' && n.name.type === 'JSXIdentifier' && n.name.name === 'innerHTML') {
    const value = n.value?.type === 'JSXExpressionContainer' ? n.value.expression : n.value;
    const text = value?.type === 'StringLiteral' ? value.value
      : value?.type === 'TemplateLiteral' && !value.expressions.length ? value.quasis[0]?.value.cooked : undefined;
    if (text == null) source.reasons.add('dynamic HTML');
    else markup(text, source, value?.loc?.start.line ?? line);
  }
  if (n.type === 'CallExpression') {
    const arg = n.arguments[0];
    const name = n.callee.type === 'Identifier' ? n.callee.name : n.callee.type === 'MemberExpression' && n.callee.property.type === 'Identifier' ? n.callee.property.name : '';
    if (n.callee.type === 'Import' || name === 'require') {
      if (arg?.type === 'StringLiteral') (name === 'require' ? imports : lazy).set(arg.value, line);
      else source.reasons.add('dynamic import path');
    }
    if (name === 'createElement' || name === 'define') {
      if (arg?.type === 'StringLiteral') {
        const module = modules.get(arg.value);
        if (module) {
          if (name === 'define') lazy.set(module, line);
          else recordTag(source, arg.value, line);
        }
      } else source.reasons.add(name === 'define' ? 'dynamic registration' : 'dynamic element name');
    }
  }
  if (n.type === 'TemplateElement' && !n.tail && /pm-[\w-]*$/.test(n.value.raw)) source.reasons.add('dynamic tag in a template');
  if (n.type === 'TaggedTemplateExpression') for (const part of n.quasi.quasis) markup(part.value.raw, source, part.loc?.start.line ?? line);
  for (const child of Object.values(n)) {
    if (Array.isArray(child)) {
      for (const item of child) if (isNode(item)) visit(item, source);
    } else if (isNode(child)) visit(child, source);
  }
}

function recordTag(source: Source, tag: string, line: number) {
  if (!modules.has(tag)) return;
  const lines = source.tags.get(tag) ?? new Set<number>();
  lines.add(line);
  source.tags.set(tag, lines);
}

// Read tags in document order without joining text on either side of a comment.
// Only script blocks in source files are modules. A script in innerHTML is inert.
function markup(text: string, source: Source, line: number, script?: (code: string, line: number) => void) {
  const tokens = /<!--[\s\S]*?(?:--!?>|$)|<(script|style|textarea|title)(?=[\s/>])([^>]*)>([\s\S]*?)(?:<\/\1(?=[\s/>])[^>]*>|$)|<(pm-[\w-]+)(?=[\s/>])/gi;
  let previous = 0;
  for (const match of text.matchAll(tokens)) {
    const [, block, attrs, body, name] = match;
    line += text.slice(previous, match.index).split('\n').length - 1;
    previous = match.index;
    if (name) recordTag(source, name.toLowerCase(), line);
    if (!script || block?.toLowerCase() !== 'script') continue;
    const src = /\bsrc\s*=\s*["']([^"']+)/.exec(attrs ?? '')?.[1];
    if (src) source.imports.set(src, line);
    else script(body ?? '', line + (attrs?.split('\n').length ?? 1) - 1);
  }
}
function inspect(file: string, text: string): Source {
  const source: Source = { file, tags: new Map(), bare: new Set(), imports: new Map(), lazy: new Map(), reasons: new Set() };
  const script = (js: string, startLine = 1) => {
    try {
      const tree = parse(js, {
        sourceType: 'unambiguous', startLine, startIndex: 0, startColumn: 0,
        plugins: ['typescript', ...(/\.[cm]?ts$/.test(file) ? [] : ['jsx' as const]), 'decorators-legacy'],
        createImportExpressions: false,
      });
      visit(tree.program, source);
    } catch { source.reasons.add('could not parse the script'); }
  };
  if (/\.(html|vue|svelte|astro)$/.test(file)) {
    // Inspect disjoint ranges. A tag mentioned in a comment or a script string is not markup.
    const front = file.endsWith('.astro') && /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
    if (front && front[1]) script(front[1], 2);
    markup(front ? text.slice(front[0].length) : text, source, front ? front[0].split('\n').length : 1, script);
  } else script(text);
  return source;
}

// Discover entries under conventional roots. Elsewhere, index a directory once only if an
// import leads into it. Read just the requested files and never follow a symbolic link.
function sourceIndex(root: string) {
  const sources = new Map<string, Source>();
  const entries = new Map<string, { file: string; line: number; module?: string }>();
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
      if (!dir && entry.isFile() && /^fyrqo\.config\.[cm]?[jt]s$/.test(file)) {
        for (const [tag, item] of fyrqoElements(readFileSync(join(root, file), 'utf8'))) {
          if (modules.has(tag)) entries.set(tag, { file, ...item });
        }
      }
      if (!entry.isFile() || !extensions.includes(posix.extname(file)) || /\.(test|spec|d|config)\.[^.]+$/.test(file)) continue;
      if (discover) load(file);
      else files.add(file);
    }
  }
  walk('', true);
  // The other packages of a workspace, by a path that leads out of the app: only a regular file, never through a link.
  const above = relative(root, workspaceOf(root)).split(sep).join('/');
  const prefix = above ? `${above}/` : '';
  function beside(file: string) {
    if (!prefix || !file.startsWith(prefix) || !extensions.includes(posix.extname(file))) return undefined;
    const parts = file.slice(prefix.length).split('/');
    if (parts.some((part) => part === '..' || skip.has(part))) return undefined;
    const last = parts.length - 1;
    const real = parts.every((_, i) => {
      const at = lstatSync(join(root, prefix, ...parts.slice(0, i + 1)), { throwIfNoEntry: false });
      return i === last ? at?.isFile() : at?.isDirectory();
    });
    return real ? load(file) : undefined;
  }
  function lookup(file: string) {
    const cached = sources.get(file);
    if (cached) return cached;
    if (file.startsWith('../')) return beside(file);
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
  return { sources, lookup, unresolved, entries };
}

function scan(root: string, aliases: Record<string, unknown>) {
  const { sources, lookup, unresolved, entries } = sourceIndex(root);
  const files = [...sources.values()];
  const edges = new Map<Source, { child: Source; lazy: boolean }[]>();
  const resolve = importAliases(root, aliases, path => resolveLocal(lookup, '', path)?.file);
  const cache = new Map<string, string | null>();
  const registry = new Map<string, { owner: Owner; child?: Source }>();
  for (const [tag, { file, line, module }] of entries) {
    const target = module && resolve(module);
    const child = target && /^[./]/.test(target) && resolveLocal(lookup, file, target);
    registry.set(tag, {
      owner: { file, line, module: target ?? module ?? 'dynamic', kind: 'registry' },
      ...(child ? { child } : {}),
    });
  }
  // Map iteration visits newly reached modules, including their imports, exactly once.
  for (const source of sources.values()) {
    for (const ids of [source.imports, source.lazy]) {
      for (const [id, line] of ids) {
        if (!cache.has(id)) cache.set(id, resolve(id));
        const target = cache.get(id);
        if (target === null) source.reasons.add(`unresolved alias ${displayPath(id)}`);
        else if (target && target !== id) {
          ids.delete(id);
          ids.set(target, line);
          if (source.bare.delete(id)) source.bare.add(target);
        }
      }
    }
    const local = [];
    for (const dep of new Set([...source.imports.keys(), ...source.lazy.keys()])) {
      if (/^(?:#|@\/|~\/)/.test(dep)) source.reasons.add(`unresolved alias ${displayPath(dep)}`);
      if (!dep.startsWith('.') && !dep.startsWith('/')) continue;
      const child = resolveLocal(lookup, source.file, dep);
      if (child) local.push({ child, lazy: !source.imports.has(dep) });
      else if (!posix.extname(dep) || extensions.includes(posix.extname(dep))) source.reasons.add(unresolved(source.file, dep));
    }
    edges.set(source, local);
  }
  return { sources, files, edges, registry };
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
function pages({ files, edges, registry }: ReturnType<typeof scan>) {
  const layouts = files.filter((s) => /^(?:\+?layout|_app)\./.test(posix.basename(s.file)));
  const starts = files.filter((s) => /^(?:src\/)?(?:main|entry-client|client|index)\.[^.]+$/.test(s.file));
  const pages = files.filter((s) => !layouts.includes(s) && (/(?:^|\/)\+?page\.[^.]+$/.test(s.file)
    || /^(?:src\/)?(?:views|pages)\//.test(s.file) || /(?:^|\/)routes\/(?:.*\/)?index\.[^.]+$/.test(s.file)));
  // Single-page applications may only expose an App component. Group entry scripts with their HTML.
  const html = starts.filter((s) => s.file.endsWith('.html'));
  const entries = pages.length ? pages : html.length ? html : starts.length ? starts : files.filter((s) => /^(?:src\/)?app\.[^.]+$/i.test(s.file));

  function closure(roots: Source[]) {
    const group = new Set(roots);
    for (const source of group) {
      for (const edge of edges.get(source) ?? []) if (!edge.lazy) group.add(edge.child);
    }
    return group;
  }
  // A lazy view and its synchronous dependencies execute together. An independently
  // opened view (even one reached from the same page) may never register its tags.
  const groups = new Map<Source, Set<Source>>();
  function group(source: Source) {
    let found = groups.get(source);
    if (!found) groups.set(source, found = closure([source]));
    return found;
  }
  return entries.map((page) => {
    const ancestors = layouts.filter((s) => {
      const dir = posix.dirname(s.file);
      return dir === '.' || page.file.startsWith(dir + '/');
    });
    const seen = closure([...starts, ...ancestors, page]);
    const reachable = new Set(seen);
    const deferred = new Set<Set<Source>>();
    const registrations = new Map<string, Owner[]>();
    for (const source of reachable) {
      for (const edge of edges.get(source) ?? []) {
        if (!edge.lazy || seen.has(edge.child)) continue;
        const peers = group(edge.child);
        if (deferred.has(peers)) continue;
        deferred.add(peers);
        for (const peer of peers) reachable.add(peer);
      }
      for (const imports of [source.imports, source.lazy]) for (const [module, line] of imports) {
        if (!ALL.has(module) && !tagsByModule.has(module)) continue;
        const owners = registrations.get(module) ?? [];
        const kind = seen.has(source) && imports === source.imports ? 'eager' : 'deferred';
        owners.push({ file: source.file, line, module, kind });
        registrations.set(module, owners);
      }
    }
    const sources = [...reachable];
    const tags = new Set(sources.flatMap((s) => [...s.tags.keys()]));
    const eagerTags = deferred.size ? new Set([...seen].flatMap((s) => [...s.tags.keys()])) : tags;
    const incomplete = sources.filter((s) => s.reasons.size);
    // Unknown markup can hide uses of a shared registration. It cannot register another tag.
    const usageOnly = new Set(['dynamic HTML', 'dynamic element name', 'dynamic tag in a template']);
    const blockers = incomplete.filter(s => [...s.reasons].some(reason => !usageOnly.has(reason))).map(s => s.file);

    function usage(source: Source, tag: string, module: string): Omit<Usage, 'line'> {
      const entry = registry.get(tag);
      const ids = [module, ...ALL];
      const owners = ids.flatMap(id => registrations.get(id) ?? []);
      const eager = owners.some(owner => owner.kind === 'eager');
      const hasRegistration = (peers: Set<Source>) => {
        for (const peer of peers) if (ids.some(id => peer.imports.has(id))) return true;
        return false;
      };
      const fromRegistry = entry && (ids.includes(entry.owner.module) || (entry.child && hasRegistration(group(entry.child))));
      if (entry) owners.push(entry.owner);
      const registered = eager || fromRegistry || (!seen.has(source) && [...deferred].every(peers => !peers.has(source) || hasRegistration(peers)));
      const status = eager && fromRegistry ? 'duplicate'
        : registered ? 'registered'
        : owners.length || blockers.length || tag === 'pm-icon' ? 'uncertain' : 'missing';
      return {
        file: source.file, tag, module, owners, status,
        confidence: status === 'uncertain' ? 'uncertain' : 'high',
        ...(status === 'uncertain' && blockers.length ? { blockedBy: blockers } : {}),
      };
    }
    return { file: page.file, seen, reachable, tags, eagerTags, blockers: incomplete.map(s => s.file), usage };
  });
}

const statement = (module: string) => `import '${module}'`;

/** Advisory only. Static reachability cannot prove runtime registration or justify deleting code. */
export function auditImports(root: string, allowed: readonly string[] = [], aliases: Record<string, unknown> = {}) {
  const graph = scan(root, aliases);
  const { sources } = graph;
  const routes = pages(graph);
  const blockers = (items: typeof routes) => [...new Set(items.flatMap((r) => r.blockers))];
  const bySource = new Map<Source, typeof routes>();
  const findings: Finding[] = [];
  const allow = new Set(allowed);
  const byRoute = routes.map(route => {
    const uses: Usage[] = [];
    for (const source of route.reachable) {
      const entries = bySource.get(source) ?? [];
      entries.push(route);
      bySource.set(source, entries);
      for (const [tag, lines] of source.tags) {
        const module = modules.get(tag);
        if (!module || allow.has(module)) continue;
        const usage = route.usage(source, tag, module);
        for (const line of lines) {
          uses.push({ ...usage, line });
          if (usage.status !== 'registered') findings.push(usageFinding({ ...usage, line }, route.file));
        }
      }
    }
    return { route: route.file, uses };
  });
  const names = (items: { file: string }[]) => items.map((s) => s.file);
  for (const source of sources.values()) {
    const relevant = bySource.get(source) ?? [];
    const active = relevant.filter((r) => r.seen.has(source));
    if (source.reasons.size) findings.push({ kind: 'uncertain', file: source.file, routes: names(relevant), reasons: [...source.reasons] });
    let blockedBy: string[] | undefined;
    for (const module of new Set([...source.imports.keys(), ...[...source.lazy.keys()].filter((id) => ALL.has(id))])) {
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
  }
  return { files: sources.size, routes: names(routes), byRoute, findings };
}

function usageFinding(use: Usage, route: string): Finding {
  const { file, line, tag, module, owners, confidence, blockedBy } = use;
  const finding = { file, line, tags: [tag], module, routes: [route], owners, confidence };
  if (use.status === 'missing') return { ...finding, kind: 'missing', suggestion: statement(module) };
  if (use.status === 'duplicate') return { ...finding, kind: 'duplicate' };
  const reason = owners.some(owner => owner.kind === 'registry') ? 'could not verify the registry loader'
    : owners.length ? 'registration is only reachable through a dynamic import'
    : tag === 'pm-icon' ? 'icons can be registered at runtime'
    : 'registration could not be verified';
  return { ...finding, kind: 'uncertain', reasons: [reason], ...(blockedBy ? { blockedBy } : {}) };
}

/** Show each creation under its actual page. Report shared imports and unresolved files only once. */
export function importChecks(findings: readonly Finding[]) {
  const checks: { level: 'warn' | 'info'; message: string }[] = [];
  let route: string | undefined;
  for (const f of findings) {
    const { file, line, module, routes, usedBy, deferredBy, tags, suggestion } = f;
    const level = f.kind === 'uncertain' ? 'info' : 'warn';
    if (f.owners) {
      if (route !== routes[0]) {
        route = routes[0];
        checks.push({ level: 'info', message: `Page ${route}` });
      }
      const owners = f.owners.map(o => `${o.kind} ${o.file}:${o.line}`).join(', ');
      const why = f.kind === 'duplicate' ? 'both an eager import and the registry own this tag'
        : f.kind === 'missing' ? 'no registration found' : f.reasons?.join(', ');
      const blocked = f.blockedBy ? ` · check ${f.blockedBy.join(', ')}` : '';
      const owner = owners || (level === 'info' ? 'unknown' : 'none');
      checks.push({ level, message: `  ${file}:${line} <${tags?.[0]}> — ${why} · owner ${owner} · confidence ${f.confidence}${blocked}${suggestion ? ` — consider locally: ${suggestion}` : ''}` });
      continue;
    }
    const why = f.kind === 'all' ? 'registers all elements'
      : f.kind === 'shared' && !usedBy?.length ? 'no matching tag found for this side-effect import'
      : f.kind === 'shared' ? `registration used by ${usedBy?.join(', ')}${deferredBy ? ` (only through dynamic imports on ${deferredBy.join(', ')})` : ''}`
      : f.blockedBy ? `shared import, check ${f.blockedBy.join(', ')}` : f.reasons?.join(', ');
    checks.push({ level, message: `${file}${module ? ' ' + module : ''} — ${why} (entries ${routes.join(', ') || 'unknown'})${suggestion ? ` — consider locally: ${suggestion}` : ''}` });
  }
  return checks;
}
