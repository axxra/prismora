/**
 * Which real apps use which Prismora element, and how: by its tag (`<pm-tabs>`), by its CSS class
 * (`class="pm-status"`), or by importing it (`@prismora/elements/tabs`, `Button` from `@prismora/elements/react`,
 * `@prismora/elements/css/components/badge.css`). The apps are CONSUMERS of tools/registry.config.ts. Imports of the
 * names that moved into @prismora/elements in 0.7 (`@prismora/css`, `@prismora/theme`, …) are listed as such.
 *
 * tools/registry.ts writes what the apps of this repository use into the registry (`usedBy`), and prints all of it,
 * the other checkouts included, with `--usage`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { MANIFEST } from '../packages/elements/src/manifest';
import { movedImport } from '../packages/cli/src/moved';
import { CONSUMERS } from './registry.config';

export type How = 'element' | 'class' | 'import';

/** One consumer: where it is, how many files were read, and what it imports as a whole or under an old name. */
export interface Consumer {
  dir: string;
  repo?: string | undefined;
  files: number;
  /** Imports that name no one element (`@prismora/elements`, `/css`, `/theme`, `@prismora/icons`): they say nothing of which. */
  whole: string[];
  /** Imports of a name that moved in 0.7, with the file and the import to use now. */
  old: { file: string; specifier: string; now: string }[];
}

export interface Usage {
  consumers: Record<string, Consumer>;
  /** Element (tag, or `<name>.css` for a stylesheet with no element) → consumer → how it uses it. */
  usedBy: Record<string, Record<string, How[]>>;
  /** Every element and stylesheet component that can be used. */
  items: string[];
  /** Consumers of another checkout that is not here. */
  absent: { name: string; path: string }[];
}

const ROOT = join(import.meta.dir, '..');
const READ = /\.(?:[cm]?[jt]sx?|svelte|vue|astro|html|css|scss)$/;
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', '.output', '.next', '.svelte-kit', '.astro', '.angular', 'out', '.fyrqo']);

/** The elements, and which component stylesheet each `pm-*` class comes from. */
function catalogue(root: string): { tags: Set<string>; wrappers: Map<string, string>; classes: Map<string, string>; items: string[]; sheets: Map<string, string> } {
  const tags = new Set(MANIFEST.components.map((c) => c.tag));
  const wrappers = new Map(MANIFEST.components.map((c) => [c.className.replace(/^Pm/, ''), c.tag]));
  const dir = join(root, 'packages/elements/css/src/components');
  const sheets = new Map<string, string>();
  const defined = new Map<string, string[]>();
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.css')).sort()) {
    const name = file.slice(0, -4);
    const item = tags.has(`pm-${name}`) ? `pm-${name}` : file;
    sheets.set(name, item);
    for (const m of readFileSync(join(dir, file), 'utf8').matchAll(/\.(pm-[a-z0-9]+(?:-[a-z0-9]+)*)/g)) {
      const cls = m[1] ?? '';
      const list = defined.get(cls) ?? [];
      if (!list.includes(name)) list.push(name);
      defined.set(cls, list);
    }
  }
  // A class defined in several stylesheets belongs to the one it is named after (`.pm-tabs-list` to tabs.css).
  const classes = new Map<string, string>();
  for (const [cls, names] of defined) {
    const own = names.filter((n) => cls === `pm-${n}` || cls.startsWith(`pm-${n}-`)).sort((a, b) => b.length - a.length)[0] ?? names[0];
    const item = own === undefined ? undefined : sheets.get(own);
    if (item) classes.set(cls, item);
  }
  return { tags, wrappers, classes, items: [...new Set([...tags, ...sheets.values()])].sort(), sheets };
}

/** The files of a folder: git's list (tracked and new, not ignored) in a checkout, a walk otherwise. */
function filesOf(repoRoot: string, dir: string): string[] {
  const listed = Bun.spawnSync(['git', 'ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', dir || '.'], { cwd: repoRoot, stdout: 'pipe', stderr: 'pipe' });
  if (listed.exitCode === 0) return listed.stdout.toString().split('\0').filter((f) => f && existsSync(join(repoRoot, f)));
  const out: string[] = [];
  const walk = (rel: string) => {
    for (const name of readdirSync(join(repoRoot, rel))) {
      const path = rel ? `${rel}/${name}` : name;
      if (statSync(join(repoRoot, path)).isDirectory()) { if (!SKIP_DIRS.has(name) && !name.startsWith('.')) walk(path); } else out.push(path);
    }
  };
  walk(dir);
  return out;
}

/** What one file uses. */
function scan(text: string, css: boolean, cat: ReturnType<typeof catalogue>): { uses: [string, How][]; specifiers: string[] } {
  const uses: [string, How][] = [];
  const tag = (t: string | undefined) => { if (t && cat.tags.has(t)) uses.push([t, 'element']); };
  const cls = (c: string | undefined) => { const item = c ? cat.classes.get(c) : undefined; if (item) uses.push([item, 'class']); };
  if (css) {
    for (const m of text.matchAll(/\.(pm-[a-z0-9]+(?:-[a-z0-9]+)*)/g)) cls(m[1]);
    for (const m of text.matchAll(/(?:^|[\s,>+~(])(pm-[a-z0-9]+(?:-[a-z0-9]+)*)(?=[\s,.:[{>+~)])/gm)) tag(m[1]);
  } else {
    for (const m of text.matchAll(/<(pm-[a-z0-9]+(?:-[a-z0-9]+)*)/g)) tag(m[1]);
    // createElement('pm-toast'), querySelector('pm-dialog'), customElements.whenDefined('pm-tabs').
    for (const m of text.matchAll(/\b(?:createElement|querySelector(?:All)?|closest|whenDefined)(?:<[^>]*>)?\(\s*['"`](pm-[a-z0-9]+(?:-[a-z0-9]+)*)['"`]/g)) tag(m[1]);
    const lists = [
      ...text.matchAll(/\bclass(?:Name)?\s*=\s*\{?\s*(?:"([^"]*)"|'([^']*)'|`([^`]*)`)/g),
      ...text.matchAll(/classList\.\w+\(([^)]*)\)/g),
      ...text.matchAll(/\bclass:(pm-[a-z0-9-]+)/g),
      ...text.matchAll(/\bclass(?:Name)?\s*[:=]\s*\{\s*\{([^}]*)\}/g),
    ];
    for (const m of lists) for (const c of (m.slice(1).join(' ').match(/pm-[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? [])) cls(c);
  }
  const specifiers = [
    ...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\(\s*|@import\s+(?:url\()?\s*)['"](@prismora\/[^'"`$\s]+)['"]/g),
  ].map((m) => m[1] ?? '');
  // Named imports of a framework's wrappers: `import { Button } from '@prismora/elements/react'`.
  for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]@prismora\/(?:elements\/)?(?:react|vue|svelte|solid|angular)['"]/g)) {
    for (const name of (m[1] ?? '').split(',').map((n) => n.trim().split(/\s+as\s+/)[0]?.trim() ?? '')) {
      const t = cat.wrappers.get(name);
      if (t) uses.push([t, 'import']);
    }
  }
  return { uses, specifiers };
}

/** What an import names: one element or component stylesheet, or undefined for an import of many. */
function importedItem(specifier: string, cat: ReturnType<typeof catalogue>): string | undefined {
  const sub = specifier.replace(/^@prismora\/elements\/?/, '');
  if (sub === specifier) return undefined;
  const sheet = /^css\/(?:dist\/|src\/)?components\/([a-z0-9-]+)\.css$/.exec(sub)?.[1];
  if (sheet) return cat.sheets.get(sheet);
  const name = /^(?:components\/)?([a-z0-9-]+)(?:\.js)?$/.exec(sub)?.[1];
  if (!name) return undefined;
  // A subpath with no element of its name is its stylesheet's (`@prismora/elements/toast` draws `.pm-toast`).
  return cat.tags.has(`pm-${name}`) ? `pm-${name}` : cat.sheets.get(name);
}

/** The consumers of the config, expanded: a `*` folder gives one consumer per folder in it. */
export function consumers(root = ROOT, config = CONSUMERS): { name: string; repoRoot: string; dir: string; repo?: string | undefined; skip: string[] }[] {
  const out: { name: string; repoRoot: string; dir: string; repo?: string | undefined; skip: string[] }[] = [];
  for (const [name, c] of Object.entries(config)) {
    const repoRoot = c.repo ? join(root, '..', c.repo) : root;
    const base = { repoRoot, skip: c.skip ?? [], ...(c.repo ? { repo: c.repo } : {}) };
    if (!c.dir.endsWith('/*')) { out.push({ name, dir: c.dir, ...base }); continue; }
    const parent = c.dir.slice(0, -2);
    if (!existsSync(join(repoRoot, parent))) continue;
    for (const sub of readdirSync(join(repoRoot, parent)).sort()) {
      if (statSync(join(repoRoot, parent, sub)).isDirectory()) out.push({ name: name.replaceAll('*', sub), dir: `${parent}/${sub}`, ...base });
    }
  }
  return out;
}

/** Which consumer uses which element, and how. `outside: false` reads only this repository's (the registry's part). */
export function usage(root = ROOT, { outside = true, config = CONSUMERS }: { outside?: boolean; config?: typeof CONSUMERS } = {}): Usage {
  const cat = catalogue(root);
  const result: Usage = { consumers: {}, usedBy: {}, items: cat.items, absent: [] };
  for (const c of consumers(root, config)) {
    if (c.repo && !outside) continue;
    const where = join(c.repoRoot, c.dir);
    if (!existsSync(where)) { result.absent.push({ name: c.name, path: where }); continue; }
    const prefix = c.dir ? `${c.dir}/` : '';
    const files = filesOf(c.repoRoot, c.dir).filter((f) => f.startsWith(prefix) && READ.test(f) && !c.skip.some((s) => f.startsWith(s)) && !f.split('/').some((p) => SKIP_DIRS.has(p)));
    const consumer: Consumer = { dir: c.dir, files: files.length, whole: [], old: [], ...(c.repo ? { repo: c.repo } : {}) };
    const add = (item: string, how: How) => {
      const by = (result.usedBy[item] ??= {});
      const hows = (by[c.name] ??= []);
      if (!hows.includes(how)) hows.push(how);
    };
    for (const f of files) {
      const { uses, specifiers } = scan(readFileSync(join(c.repoRoot, f), 'utf8'), /\.s?css$/.test(f), cat);
      for (const [item, how] of uses) add(item, how);
      for (const s of specifiers) {
        const now = movedImport(s);
        if (now) consumer.old.push({ file: f.slice(prefix.length), specifier: s, now });
        const item = importedItem(now ?? s, cat);
        if (item) add(item, 'import');
        else if (!consumer.whole.includes(s)) consumer.whole.push(s);
      }
    }
    consumer.whole.sort();
    result.consumers[c.name] = consumer;
  }
  for (const by of Object.values(result.usedBy)) for (const hows of Object.values(by)) hows.sort();
  result.usedBy = Object.fromEntries(Object.entries(result.usedBy).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))]));
  return result;
}

/** The `--usage` report: per element who uses it and how, the imports of old names, and what no app uses. */
export function report(u: Usage): string {
  const lines: string[] = ['Prismora elements in real apps (the site\'s demo catalog is not counted).', '', 'Consumers:'];
  for (const [name, c] of Object.entries(u.consumers)) {
    lines.push(`  ${name}: ${c.files} file(s) in ${c.repo ? `../${c.repo}/` : ''}${c.dir || '.'}${c.whole.length ? `; other imports (no one element): ${c.whole.join(', ')}` : ''}`);
  }
  for (const a of u.absent) lines.push(`  ${a.name}: not here (${a.path}), skipped`);
  lines.push('', 'Used:');
  for (const [item, by] of Object.entries(u.usedBy)) lines.push(`  ${item}: ${Object.entries(by).map(([c, hows]) => `${c} (${hows.join(', ')})`).join('; ')}`);
  const old = Object.entries(u.consumers).flatMap(([name, c]) => c.old.map((o) => `  ${name}: ${o.specifier} in ${o.file} → ${o.now}`));
  lines.push('', `Imports of names that moved in 0.7 (${old.length}):`, ...(old.length ? old : ['  none']));
  const unused = u.items.filter((i) => !u.usedBy[i]);
  lines.push('', `Used by no real app (${unused.length} of ${u.items.length}):`, `  ${unused.join(', ') || 'none'}`);
  return lines.join('\n');
}
