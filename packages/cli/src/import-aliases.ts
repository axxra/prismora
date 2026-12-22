/** Local import maps for the advisory audit. Never import a project's compiler or bundler config. */
import { isRecord } from '@prismora/elements/utils/validate';
// The package default is UMD and leaves runtime require() calls in the self-contained Node CLI.
import { parse, type ParseError } from 'jsonc-parser/lib/esm/main.js';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';

type Aliases = Record<string, unknown>;
interface Options {
  baseUrl?: string;
  paths?: { dir: string; entries: Aliases };
}

const local = (path: string) => !posix.isAbsolute(path) && path !== '..' && !path.startsWith('../') && !path.includes('\\');

/** Keep the defining directory of inherited paths. Only follow relative JSON inside this project. */
function options(root: string): Options {
  const configs = new Map<string, Options>();
  function read(file: string): Options {
    if (!local(file) || !file.endsWith('.json') || file.split('/').includes('node_modules')) return {};
    const cached = configs.get(file);
    if (cached) return cached;
    const result: Options = {};
    configs.set(file, result);
    const path = join(root, file);
    let data: unknown;
    try {
      if (!existsSync(path) || realpathSync(path) !== path || !statSync(path).isFile()) return result;
      const errors: ParseError[] = [];
      data = parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''), errors, { allowTrailingComma: true });
      if (errors.length) return result;
    } catch { return result; }
    if (!isRecord(data)) return result;
    const dir = posix.dirname(file);
    const parents: unknown[] = Array.isArray(data.extends) ? data.extends : [data.extends];
    for (const parent of parents) {
      if (typeof parent !== 'string' || !/^\.\.?\//.test(parent)) continue;
      const path = posix.join(dir, parent);
      Object.assign(result, read(path.endsWith('.json') ? path : path + '.json'));
    }
    const opts = data.compilerOptions;
    if (isRecord(opts)) {
      if (typeof opts.baseUrl === 'string') result.baseUrl = posix.join(dir, opts.baseUrl);
      if (isRecord(opts.paths)) result.paths = { dir, entries: opts.paths };
    }
    return result;
  }
  return read(existsSync(join(root, 'tsconfig.json')) ? 'tsconfig.json' : 'jsconfig.json');
}

/** Exact keys precede patterns. Prefer the longest literal prefix before the single wildcard. */
function matcher(entries: Aliases, pkg = false) {
  const patterns = Object.keys(entries).flatMap(key => {
    const [prefix, suffix, extra] = key.split('*');
    return prefix !== undefined && suffix !== undefined && extra === undefined ? [{ key, prefix, suffix }] : [];
  }).sort((a, b) => b.prefix.length - a.prefix.length || (pkg ? b.key.length - a.key.length : 0));
  return (id: string) => {
    if (Object.hasOwn(entries, id)) return { key: id, value: entries[id], star: '' };
    for (const { key, prefix, suffix } of patterns) {
      if (id.length < prefix.length + suffix.length || !id.startsWith(prefix) || !id.endsWith(suffix)) continue;
      return { key, value: entries[key], star: id.slice(prefix.length, id.length - suffix.length) };
    }
    return undefined;
  };
}

/** A matched but ambiguous alias returns null. Local matches use the same project index as relative imports. */
export function importAliases(root: string, aliases: Aliases, lookup: (file: string) => string | undefined) {
  const { baseUrl, paths } = options(realpathSync(root));
  const packages = matcher(aliases, true);
  const typescript = matcher(paths?.entries ?? {});
  return (id: string): string | null => {
    if (id.startsWith('.') || id.startsWith('/')) return id;
    const seen = new Set<string>();
    while (id.startsWith('#')) {
      const entry = packages(id);
      if (!entry) break;
      if (seen.has(entry.key)) return null;
      seen.add(entry.key);
      if (typeof entry.value !== 'string') return null;
      const target = entry.value.replaceAll('*', () => entry.star);
      if (target.startsWith('./') && !target.split('/').includes('..')) return target.slice(1);
      if (!target.startsWith('#')) return target === '@prismora/elements' || target.startsWith('@prismora/elements/') ? target : null;
      id = target;
    }
    const match = typescript(id);
    if (Array.isArray(match?.value)) for (const path of match.value) {
      if (typeof path !== 'string' || posix.isAbsolute(path) || path.indexOf('*') !== path.lastIndexOf('*')) continue;
      const file = posix.join(baseUrl ?? paths?.dir ?? '.', path.replaceAll('*', () => match.star));
      const target = local(file) && lookup('/' + file);
      if (target) return '/' + target;
    }
    if (baseUrl && local(id)) {
      const file = posix.join(baseUrl, id);
      const target = local(file) && lookup('/' + file);
      if (target) return '/' + target;
    }
    // A catch-all often tries local files before falling back to packages.
    return !match || match.key === '*' ? id : null;
  };
}
