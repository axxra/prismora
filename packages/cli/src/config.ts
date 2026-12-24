/** The project's theme config and prismora.json, as the commands read them. */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type ThemeConfig, parseThemeConfig } from '@prismora/elements/theme';
import { configWarnings } from '@prismora/mcp/tools';
import { CliError, flags } from './command';
import { plain } from './files';
import { CONFIG_FILES, type Settings, savedSettings, settingsOf } from './init';

/** TypeScript → JavaScript for config files: Bun's transpiler, else Node's built-in type stripping (22.13+). */
async function stripTypes(code: string, file: string): Promise<string> {
  const bun = (globalThis as { Bun?: { Transpiler: new (o: { loader: 'ts' }) => { transformSync(c: string): string } } }).Bun;
  if (bun) return new bun.Transpiler({ loader: 'ts' }).transformSync(code);
  const mod = (await import('node:module')) as { stripTypeScriptTypes?: (c: string) => string };
  if (mod.stripTypeScriptTypes) {
    // Node marks stripTypeScriptTypes experimental and prints a warning on first use; it is not actionable for users.
    const emit = process.emitWarning;
    process.emitWarning = ((w: string | Error, ...rest: unknown[]) => {
      if (String((w as Error)?.message ?? w).includes('stripTypeScriptTypes')) return;
      (emit as (...a: unknown[]) => void).call(process, w, ...rest);
    }) as typeof process.emitWarning;
    try { return mod.stripTypeScriptTypes(code); } finally { process.emitWarning = emit; }
  }
  throw new CliError(`Reading ${file} needs Node 22.13+ (or Bun). Use prismora.theme.mjs or .json on older Node.`);
}

const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Import a theme config without needing @prismora/elements/theme resolvable from it: `defineTheme` is an identity function, so
 * its import is replaced, types are stripped, and the result is imported from a temporary .mjs next to the file
 * (other imports still resolve from the project). Configs written before 0.7 import it from the old package name.
 */
async function importConfig(path: string, file: string): Promise<ThemeConfig | undefined> {
  let code = readFileSync(path, 'utf8')
    .replace(/import\s+type\s[^;]+from\s*(['"])@prismora\/(?:elements\/)?theme\1;?/g, '')
    .replace(/import\s*\{\s*defineTheme\s*(,\s*type\s+\w+\s*)*\}\s*from\s*(['"])@prismora\/(?:elements\/)?theme\2;?/, 'const defineTheme = (c) => c;');
  if (/\.[cm]?tsx?$/.test(path)) code = await stripTypes(code, file);
  const temp = join(dirname(path), `.prismora-config-${process.pid}-${Date.now()}.mjs`);
  writeFileSync(temp, code);
  try {
    const mod: { default?: ThemeConfig; theme?: ThemeConfig } = await import(pathToFileURL(temp).href);
    return mod.default ?? mod.theme;
  } finally {
    rmSync(temp, { force: true });
  }
}

/** The theme config of a file, as it is written there. A file or a field that cannot be read is an error with its name. */
export async function loadConfig(file: string): Promise<ThemeConfig> {
  const path = resolve(file);
  if (!existsSync(path)) throw new CliError(`Theme config not found: ${file}. Run prismora init, or pass the path.`);
  let config: ThemeConfig | undefined;
  try { config = path.endsWith('.json') ? JSON.parse(plain(readFileSync(path, 'utf8'))) : await importConfig(path, file); } catch (e) {
    throw e instanceof CliError ? e : new CliError(`Could not load ${file}: ${reason(e)}`);
  }
  if (!config?.seed) throw new CliError(`${file} must default-export defineTheme({ seed, … })`);
  try { parseThemeConfig(config); } catch (e) { throw new CliError(`${file}: ${reason(e)}`); }
  return config;
}

/** What the author of a theme config should know, a line each: a mistyped option, a value that is not on its list. */
export const configNotes = (file: string, config: ThemeConfig): string[] =>
  configWarnings(config).map(({ path, message }) => `${file}: ${path}: ${message}`);

/** prismora.json, written by init: framework, theme config, CSS output and pages folder. */
export const settings = (): Settings => settingsOf(savedSettings(process.cwd()));
/** The theme config a command reads: the one named, the one in prismora.json, or the first that is there. */
export const configPath = (arg?: string) => arg ?? settings().theme ?? CONFIG_FILES.find((f) => existsSync(f)) ?? 'prismora.theme.ts';
/** The theme config that a command line names, as `theme build brand.ts` or `theme build --config brand.ts`. */
export function namedConfig(arg?: string): string | undefined {
  if (arg && flags.config && resolve(arg) !== resolve(flags.config)) throw new CliError(`Two theme configs are named, ${arg} and ${flags.config}. Name one.`);
  return arg ?? flags.config;
}
