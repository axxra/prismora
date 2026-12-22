import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { DEFAULT_THEME, type ThemeConfig } from '@prismora/elements/theme';
import { figmaLibrary } from './library';

const usage = 'bun tools/figma/build.ts [--theme prismora.theme.json] [--out dist/figma] [--root-px 16]';

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function theme(value: unknown): value is ThemeConfig {
  if (!object(value)) return false;
  const seed = value['seed'];
  if (typeof seed !== 'string' && !(object(seed) && [seed['l'], seed['c'], seed['h']].every(Number.isFinite))) return false;
  const named = value['themes'];
  return named === undefined || (object(named) && Object.values(named).every(object));
}

// The index only authorizes changes to files whose actual bytes still match our previous output.
// File names from the index never become paths. This also keeps stale modes out of subsequent imports.
const indexName = '.prismora-figma';
const stamp = (name: string, contents: string) => `${Bun.hash(contents).toString(16)} ${name}`;

/** Build a self-contained collection from data only. No config modules run and no Figma account is needed. */
export function buildFigma(args: string[]): string[] {
  const { values } = parseArgs({
    args,
    options: { theme: { type: 'string' }, out: { type: 'string' }, 'root-px': { type: 'string' } },
  });
  const config: unknown = values.theme === undefined ? DEFAULT_THEME : JSON.parse(readFileSync(values.theme, 'utf8'));
  if (!theme(config)) throw new Error('Expected a Prismora theme JSON object with a seed');
  const root = values['root-px'] === undefined ? undefined : Number(values['root-px']);
  const modes = figmaLibrary(config, root);
  const dir = resolve(values.out ?? 'dist/figma');
  mkdirSync(dir, { recursive: true });
  const entries = readdirSync(dir, { withFileTypes: true });
  const index = join(dir, indexName);
  if (entries.some((e) => e.name === indexName && !e.isFile())) throw new Error('Invalid Figma output index');
  const previous = new Set(existsSync(index) ? readFileSync(index, 'utf8').split('\n') : []);
  const old = new Map<string, string>();
  for (const entry of entries) {
    if (!entry.name.toLowerCase().endsWith('.tokens.json')) continue;
    const file = join(dir, entry.name);
    const contents = entry.isFile() ? readFileSync(file, 'utf8') : undefined;
    if (contents === undefined || !previous.has(stamp(entry.name, contents))) {
      throw new Error(`Unmanaged or edited Figma mode ${file}. Choose a different --out directory.`);
    }
    old.set(entry.name, contents);
  }
  const stage = mkdtempSync(join(dir, '.figma-'));
  try {
    const stamps: string[] = [];
    for (const [name, mode] of modes) {
      const contents = JSON.stringify(mode, null, 2) + '\n';
      stamps.push(stamp(name, contents));
      if (old.get(name) !== contents) writeFileSync(join(stage, name), contents);
    }
    writeFileSync(join(stage, indexName), stamps.join('\n') + '\n');
    for (const name of old.keys()) if (!modes.has(name)) unlinkSync(join(dir, name));
    for (const name of modes.keys()) if (existsSync(join(stage, name))) renameSync(join(stage, name), join(dir, name));
    renameSync(join(stage, indexName), index);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
  return [...modes.keys()].map((name) => join(dir, name));
}

if (import.meta.main) {
  const args = Bun.argv.slice(2);
  if (args.includes('--help')) console.log(usage);
  else {
    try {
      for (const path of buildFigma(args)) console.log(path);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    }
  }
}
