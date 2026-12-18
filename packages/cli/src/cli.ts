/**
 * prismora — CLI for the Prismora design system. Runs on Node 20+ and Bun (bin: bin/prismora.js, which loads the bundled dist/prismora.js).
 * `init` asks questions on a terminal; every command also takes flags and prints JSON with --json, so scripts and
 * coding agents can drive it without prompts.
 */
import { auditImports } from './import-audit';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import {
  type Change, type InitOptions, type Settings, CLI_PACKAGE, CONFIG_FILES, KINDS, apply, ask, defaultOptions, detectProject, devInstallCommand, install, installCommand, isKind,
  packagesFor, plan, runCommand, settingsOf, themeSource, tunableFlag, validSeed, wiringGaps,
} from './init';
import { VERSION } from './version';
import { PromptCancelled, Prompter } from './prompt';
import { MOVED, MOVED_PACKAGES } from './moved';
import { DEFAULT_THEME, EXPORT_FORMATS, MODES, MOTION_LEVELS, MOTION_SCALE, STYLE_CONTROLS, SURFACES, buildThemeCss, exportTheme, type ExportFormat, type ThemeConfig } from '@prismora/elements/theme';
import { HARMONIES } from '@prismora/elements/color';
import { SITE_URL, compareVersions } from '@prismora/elements/version';
import { pascalCase } from '@prismora/elements/utils/names';
import { DENSITY_PRESETS, FONT_PAIRINGS, RADIUS_PRESETS } from '@prismora/elements/tokens';
import {
  FRAMEWORKS, PATTERN_IDS, SITE, auditSummary, generateTheme, getComponent, importThemeUrl, listComponents, scaffoldPage, scaffoldShell,
  searchTokens, validateMarkup, type Framework,
} from '@prismora/mcp/tools';

/** What each choice flag of init accepts: the help text and the flag check both read it. */
const ENUMS = {
  surface: SURFACES,
  font: Object.keys(FONT_PAIRINGS),
  mode: MODES,
  mobile: ['native', 'web'],
  mcp: ['none', 'claude', 'cursor', 'vscode'],
} as const;

/** What each choice flag of `theme generate` accepts. A value outside the list stops the command: it used to go into the CSS as written. */
const THEME_ENUMS = {
  surface: SURFACES,
  harmony: HARMONIES,
  contrast: ['normal', 'more'],
} as const satisfies { [K in 'surface' | 'harmony' | 'contrast']: readonly NonNullable<ThemeConfig[K]>[] | readonly string[] };

/** Corners, density and motion are numbers (the older names still read, deprecated): what the help says of each. */
const NUMBERS = {
  radius: `a number of pixels, ${STYLE_CONTROLS.find((c) => c.id === 'radius.base')?.min}–${STYLE_CONTROLS.find((c) => c.id === 'radius.base')?.max} (deprecated names: ${Object.keys(RADIUS_PRESETS).join(', ')})`,
  density: `a number, 1 as designed (deprecated names: ${Object.keys(DENSITY_PRESETS).join(', ')})`,
  motion: `a duration scale, 0 to 3 (deprecated names: ${MOTION_LEVELS.join(', ')})`,
} as const;

/** A number flag (corners, density, motion), or one of the older names as the number it stands for. */
function numberFlag(k: keyof typeof NUMBERS, v: string): number {
  const n = k === 'motion' ? (v in MOTION_SCALE ? MOTION_SCALE[v as keyof typeof MOTION_SCALE] : v.trim() !== '' && Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 3 ? Number(v) : undefined) : tunableFlag(k, v);
  if (n === undefined) throw new CliError(`--${k} must be ${NUMBERS[k]}`);
  return n;
}

const HELP = `prismora ${VERSION} — one seed, every theme

Usage
  prismora init                 interactive setup (framework, colour, surface, fonts, files to change)
  prismora init --yes [options] same, no questions; see prismora init --help
  prismora theme generate --seed <colour> [options] [-o file] [--config file]
  prismora theme build [prismora.theme.ts] [-o file]
  prismora theme import <generator-url|code> [-o file] [--config prismora.theme.ts]
  prismora theme export [prismora.theme.ts] --format <${EXPORT_FORMATS.map((f) => f.id).join('|')}> [-o file]
  prismora add <component|pattern|app-shell> [--framework <fw>] [-o file | --write] [--force]
  prismora list [components|patterns]
  prismora tokens <query>
  prismora validate <file...>
  prismora doctor [prismora.theme.ts] [--imports]
  prismora update [--to <version>] [--dry-run]

Global: --json machine-readable output · --cwd <dir> run in another folder · --version · <command> --help
Docs: ${SITE}/docs`;

const COMMAND_HELP: Record<string, string> = {
  init: `prismora init — set Prismora up in this project

  Detects the framework and package manager, shows every file it would change, then writes the theme config and CSS,
  wires the styles and no-flash script into your app, and installs the packages. Running it again is safe: files
  that are already wired are skipped, and an existing theme config is kept (the CSS is rebuilt from it).

Options
  -y, --yes                 no questions; apply with these flags and defaults (needed when there is no terminal)
  -f, --framework <name>    ${Object.keys(KINDS).join(' | ')}
      --seed <colour>       brand colour, any CSS colour (default ${DEFAULT_THEME.seed})
      --surface <s>         ${ENUMS.surface.join(' | ')}
      --radius <r>          ${NUMBERS.radius}
      --density <d>         ${NUMBERS.density}
      --font <f>            ${ENUMS.font.join(' | ')}
      --mode <m>            ${ENUMS.mode.join(' | ')}
      --mobile <m>          ${ENUMS.mobile.join(' | ')} (phone layout)
      --css <file>          where the theme CSS goes;  --dir <folder> puts prismora.theme.css there
      --no-install          do not run the package manager
      --no-wire             do not edit app files (prints what to add)
      --agents, --no-agents add (or skip) Prismora notes in AGENTS.md
      --mcp <tool>          ${ENUMS.mcp.join(' | ')}
      --dry-run             show the changes, write nothing
      --json                print the result as JSON`,
  theme: `prismora theme — generate, build, import and export themes

  prismora theme generate --seed <colour> [--name n] [--secondary colour] [--surface s] [--radius r] [--density d]
                          [--motion m] [--harmony h] [--contrast more] [-o theme.css] [--config prismora.theme.ts]
      ${(Object.keys(THEME_ENUMS) as (keyof typeof THEME_ENUMS)[]).map((k) => `--${k}: ${THEME_ENUMS[k].join(' | ')}`).join('\n      ')}
      ${(Object.keys(NUMBERS) as (keyof typeof NUMBERS)[]).map((k) => `--${k}: ${NUMBERS[k]}`).join('\n      ')}
  prismora theme build [config] [-o file]      config → CSS (default output: the css path in prismora.json)
  prismora theme import <generator-url|code> [-o file] [--config prismora.theme.ts]
  prismora theme export [config] --format <${EXPORT_FORMATS.map((f) => f.id).join('|')}> [-o file]`,
  add: `prismora add <component|pattern|app-shell> — print or write example code

  -f, --framework <fw>   fyrqo | ${FRAMEWORKS.join(' | ')} (default: this project's framework)
  -o, --out <file>       write to this file (refuses to replace an existing file without --force)
      --write            write a pattern into the project's pages folder, with its data and behaviour files
                         (prismora/<pattern>/data and behavior) when it has them; app-shell goes to components/
      --force            replace an existing file
  Patterns: ${PATTERN_IDS.join(', ')}`,
  list: 'prismora list [components|patterns] — every component (tag, category, summary) or every page pattern',
  tokens: 'prismora tokens <query> — search design tokens by name, category or value, e.g. prismora tokens "accent hover"',
  validate: 'prismora validate <file...> — check markup against the component API (unknown tags, attributes and values); exit code 1 on errors',
  doctor: `prismora doctor [config] [--imports] — check this project

  Packages installed and on one version, no duplicate copies, styles and elements wired into the app, the no-flash
  script in place, theme contrast (WCAG 2.2 AA), and the theme CSS up to date with its config. Exit code 1 on failures.
      --imports   trace registrations by page through local, package and TS paths (read-only)
      --allow-imports <modules>   intentional registrations, comma-separated package paths
      --offline   skip the check for a newer release`,
  update: `prismora update — move every @prismora package in this project to one version, then rebuild the theme CSS

      --to <version>   version or tag to install (default: latest)
      --dry-run        show the command, change nothing`,
};

const OPTIONS = {
  out: { type: 'string', short: 'o' },
  seed: { type: 'string' },
  name: { type: 'string' },
  secondary: { type: 'string' },
  surface: { type: 'string' },
  radius: { type: 'string' },
  density: { type: 'string' },
  motion: { type: 'string' },
  harmony: { type: 'string' },
  contrast: { type: 'string' },
  framework: { type: 'string', short: 'f' },
  format: { type: 'string' },
  config: { type: 'string' },
  dir: { type: 'string' },
  css: { type: 'string' },
  font: { type: 'string' },
  mode: { type: 'string' },
  mobile: { type: 'string' },
  mcp: { type: 'string' },
  to: { type: 'string' },
  cwd: { type: 'string' },
  agents: { type: 'boolean' },
  'no-agents': { type: 'boolean' },
  'no-install': { type: 'boolean' },
  'no-wire': { type: 'boolean' },
  'dry-run': { type: 'boolean' },
  write: { type: 'boolean' },
  force: { type: 'boolean' },
  offline: { type: 'boolean' },
  imports: { type: 'boolean' },
  'allow-imports': { type: 'string' },
  yes: { type: 'boolean', short: 'y' },
  json: { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
} as const;
type Flags = ReturnType<typeof parseArgs<{ options: typeof OPTIONS; allowPositionals: true }>>['values'];
/** Set by main() from the command line (inside the error handler, so a mistyped flag is one clear line, not a stack trace). */
let flags: Flags = {};
let positionals: string[] = [];

function parseCommandLine(args: string[]) {
  try {
    const r = parseArgs({ args, allowPositionals: true, options: OPTIONS });
    flags = r.values;
    positionals = r.positionals;
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    if (!code.startsWith('ERR_PARSE_ARGS')) throw e;
    throw new CliError(`${(e as Error).message.split('. To specify')[0]!.replace(/\.$/, '')}. Run prismora --help for the options.`);
  }
}

class CliError extends Error {}
const out = (text: string) => process.stdout.write(text.endsWith('\n') ? text : `${text}\n`);
const info = (text: string) => { if (!flags.json) process.stderr.write(`${text}\n`); };
const emit = (data: unknown, human: () => string) => out(flags.json ? JSON.stringify(data, null, 2) : human());

function writeOrPrint(content: string, file: string | undefined, opts: { keep?: boolean } = {}) {
  if (!file) return out(content);
  // `keep`: hand-edited files (pages, examples) are never replaced silently; generated output (theme CSS) is.
  if (opts.keep && !flags.force && existsSync(file)) throw new CliError(`${file} already exists. Pass --force to replace it, or -o <file> to write somewhere else.`);
  mkdirSync(dirname(resolve(file)), { recursive: true });
  writeFileSync(file, content);
  info(`✓ wrote ${file} (${(content.length / 1024).toFixed(1)} KB)`);
}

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

/**
 * Load a theme config without needing @prismora/elements/theme resolvable from it: `defineTheme` is an identity function, so
 * its import is replaced, types are stripped, and the result is imported from a temporary .mjs next to the file
 * (other imports still resolve from the project). Configs written before 0.7 import it from the old package name.
 */
async function loadConfig(file: string): Promise<ThemeConfig> {
  const path = resolve(file);
  if (!existsSync(path)) throw new CliError(`Theme config not found: ${file}. Run prismora init, or pass the path.`);
  if (path.endsWith('.json')) return JSON.parse(readFileSync(path, 'utf8'));
  let code = readFileSync(path, 'utf8')
    .replace(/import\s+type\s[^;]+from\s*(['"])@prismora\/(?:elements\/)?theme\1;?/g, '')
    .replace(/import\s*\{\s*defineTheme\s*(,\s*type\s+\w+\s*)*\}\s*from\s*(['"])@prismora\/(?:elements\/)?theme\2;?/, 'const defineTheme = (c) => c;');
  if (/\.[cm]?tsx?$/.test(path)) {
    try { code = await stripTypes(code, file); } catch (e) {
      if (e instanceof CliError) throw e;
      throw new CliError(`Could not load ${file}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  const temp = join(dirname(path), `.prismora-config-${process.pid}-${Date.now()}.mjs`);
  writeFileSync(temp, code);
  let mod: { default?: ThemeConfig; theme?: ThemeConfig };
  try {
    mod = await import(pathToFileURL(temp).href);
  } catch (e) {
    throw new CliError(`Could not load ${file}: ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    rmSync(temp, { force: true });
  }
  const config = mod.default ?? mod.theme;
  if (!config?.seed) throw new CliError(`${file} must default-export defineTheme({ seed, … })`);
  return config;
}

/** prismora.json, written by init: framework, theme config, CSS output and pages folder. */
function settings(): Settings {
  const f = resolve('prismora.json');
  if (!existsSync(f)) return {};
  let json: unknown;
  try { json = JSON.parse(readFileSync(f, 'utf8')); } catch { throw new CliError('prismora.json is not valid JSON.'); }
  return settingsOf(json);
}
const configPath = (arg?: string) => arg ?? settings().theme ?? CONFIG_FILES.find((f) => existsSync(f)) ?? 'prismora.theme.ts';

function reportAudit(config: ThemeConfig) {
  const a = auditSummary(config);
  if (!a.failures.length) info(`✓ contrast: all ${a.checks} checks pass (WCAG 2.2 AA)`);
  else {
    info(`✗ contrast: ${a.failures.length} of ${a.checks} checks fail`);
    for (const f of a.failures.slice(0, 12)) info(`  ${f.theme}/${f.mode}: ${f.fg} on ${f.bg} = ${f.ratio}:1 (needs ${f.required}:1)`);
  }
  return a;
}

/* ------------------------------------------------------------------ */
/** Answers given as flags (validated); the rest are asked or defaulted. */
function initFlags(): Partial<InitOptions> {
  const given: Partial<InitOptions> = {};
  if (flags.framework !== undefined) {
    const f = flags.framework === 'svelte-kit' ? 'sveltekit' : flags.framework;
    if (!isKind(f)) throw new CliError(`--framework must be one of ${Object.keys(KINDS).join(', ')}`);
    given.kind = f;
  }
  if (flags.seed !== undefined) {
    const err = validSeed(flags.seed);
    if (err) throw new CliError(`--seed: ${err}`);
    given.seed = flags.seed;
  }
  for (const k of Object.keys(ENUMS) as (keyof typeof ENUMS)[]) {
    const v = flags[k];
    if (v === undefined) continue;
    if (!(ENUMS[k] as readonly string[]).includes(v)) throw new CliError(`--${k} must be one of ${ENUMS[k].join(', ')}`);
    (given as Record<string, string>)[k] = v;
  }
  if (flags.radius !== undefined) given.radius = numberFlag('radius', flags.radius);
  if (flags.density !== undefined) given.density = numberFlag('density', flags.density);
  if (flags.css) given.css = flags.css;
  else if (flags.dir) given.css = join(flags.dir, 'prismora.theme.css');
  if (flags['no-install']) given.install = false;
  if (flags['no-wire']) given.wire = false;
  if (flags.agents) given.agents = true;
  if (flags['no-agents']) given.agents = false;
  return given;
}

function describeChanges(changes: Change[]) {
  const icon = { create: '+', edit: '~', manual: '•' } as const;
  return changes.map((c) => {
    if (c.type !== 'manual') return `  ${icon[c.type]} ${c.file.padEnd(34)} ${c.summary}`;
    return `  ${icon.manual} ${c.summary}${c.code ? `\n${c.code.split('\n').map((l) => `      ${l}`).join('\n')}` : ''}`;
  }).join('\n');
}

const DLX = { npm: 'npx', pnpm: 'pnpm dlx', yarn: 'yarn dlx', bun: 'bunx' } as const;

async function init() {
  const p = detectProject(process.cwd());
  const given = initFlags();
  if (p.workspace && !given.kind && p.kind === 'html' && !p.settings.framework) {
    const apps = p.workspace.apps;
    throw new CliError(`This folder is a workspace root, not an app. Run init inside the app that will use Prismora${apps.length
      ? `:\n${apps.map((a) => `  cd ${a} && ${DLX[p.pm]} ${CLI_PACKAGE} init`).join('\n')}`
      : ` (cd <app folder> && ${DLX[p.pm]} ${CLI_PACKAGE} init)`}\nTo set it up here anyway, pass --framework.`);
  }
  // The project's own theme config wins over the init defaults: the CSS is rebuilt from it, never reset.
  let existing: ThemeConfig | undefined;
  if (p.themeFile) {
    try { existing = await loadConfig(p.themeFile); } catch (e) { info(`! ${e instanceof Error ? e.message : String(e)}`); }
  }
  // Questions only on a terminal (PRISMORA_INTERACTIVE=1 reads answers from piped stdin); --yes and --json never ask.
  const interactive = !flags.yes && !flags.json && (!!process.stdin.isTTY || !!process.env.PRISMORA_INTERACTIVE);
  // Files are written after a confirmation on the terminal, or with --yes. Anything else is a preview.
  const unconfirmed = !interactive && !flags.yes && !flags['dry-run'];
  const preview = !!flags['dry-run'] || unconfirmed;
  const prompt = new Prompter();
  try {
    let o: InitOptions;
    if (interactive) {
      prompt.intro(`Prismora init${p.hasPkg ? ` · detected ${KINDS[p.kind].label} (${p.pm})` : ''}`);
      o = await ask(p, given, prompt);
    } else {
      o = defaultOptions(p, given);
    }
    const changes = plan(p, o, existing);
    const packages = packagesFor(o);
    const files = changes.filter((c) => c.type !== 'manual');
    info(`\n${preview ? 'Would change' : 'Changes'}:\n${describeChanges(changes)}\n`);
    if (!preview && interactive && files.length && !(await prompt.confirm(`Write ${files.length} file${files.length === 1 ? '' : 's'}?`, true))) {
      throw new PromptCancelled();
    }
    let installed = false;
    if (!preview) {
      apply(p, changes);
      if (o.install && p.hasPkg) {
        info(`$ ${installCommand(p.pm)} ${packages.join(' ')}`);
        installed = install(p, packages);
        if (!installed) throw new CliError(`Files are written, but the install failed. Run: ${installCommand(p.pm)} ${packages.join(' ')}`);
        if (!(CLI_PACKAGE in p.deps)) {
          info(`$ ${devInstallCommand(p.pm)} ${CLI_PACKAGE}`);
          if (!install(p, [CLI_PACKAGE], true)) throw new CliError(`Packages are installed, but adding the CLI failed. Run: ${devInstallCommand(p.pm)} ${CLI_PACKAGE}`);
        }
      }
    }
    const k = KINDS[o.kind];
    const run = runCommand(p.pm);
    const config = changes.find((c) => c.type === 'create' && /prismora\.theme\.m?[jt]s$/.test(c.file));
    emit({
      framework: o.kind, options: o, packageManager: p.pm, packages, installed, dryRun: preview,
      changes: changes.map((c) => (c.type === 'manual' ? c : { type: c.type, file: c.file, summary: c.summary })),
    }, () => [
      preview ? 'Dry run: nothing was written.' : `✓ Prismora is set up for ${k.label}.`,
      installed ? '' : `\nInstall: ${installCommand(p.pm)} ${packages.join(' ')}\n         ${devInstallCommand(p.pm)} ${CLI_PACKAGE}`,
      '\nNext:',
      `  • Use components: ${k.wrapper && k.fw !== 'html' && k.fw !== 'solid' ? `import { Button } from '${k.wrapper}'` : '<pm-button variant="soft">Save</pm-button>'}`,
      `  • Start from a template: ${run} prismora add dashboard --write   (list: ${run} prismora list patterns)`,
      `  • Change the theme: edit ${config && config.type !== 'manual' ? config.file : configPath()}, then ${run} prismora theme build`,
      `  • Check the setup any time: ${run} prismora doctor   ·   ${SITE}/docs/frameworks`,
    ].filter(Boolean).join('\n'));
    if (unconfirmed) throw new CliError('Nothing was written: there is no terminal to confirm on. Pass --yes to apply these changes, or --dry-run to preview them.');
  } finally {
    prompt.close();
  }
}

/* ------------------------------------------------------------------ */
async function theme(sub: string | undefined, args: string[]) {
  switch (sub) {
    case 'generate': {
      if (!flags.seed) throw new CliError('theme generate needs --seed <colour>');
      for (const k of Object.keys(THEME_ENUMS) as (keyof typeof THEME_ENUMS)[]) {
        const v = flags[k];
        if (v !== undefined && !(THEME_ENUMS[k] as readonly string[]).includes(v)) throw new CliError(`--${k} must be one of ${THEME_ENUMS[k].join(', ')}`);
      }
      for (const k of ['seed', 'secondary'] as const) {
        const err = flags[k] === undefined ? undefined : validSeed(flags[k]);
        if (err) throw new CliError(`--${k}: ${err}`);
      }
      const opts: Record<string, string | number | undefined> = Object.fromEntries(
        (['name', 'secondary', 'surface', 'harmony', 'contrast'] as const)
          .filter((k) => flags[k] !== undefined).map((k) => [k, flags[k]]),
      );
      for (const k of Object.keys(NUMBERS) as (keyof typeof NUMBERS)[]) { const v = flags[k]; if (v !== undefined) opts[k] = numberFlag(k, v); }
      const r = await generateTheme({ seed: flags.seed, ...opts } as never);
      if (flags.config) writeOrPrint(themeSource(r.config), flags.config);
      if (flags.json) return emit({ ...r, css: flags.out ? undefined : r.css }, () => '');
      writeOrPrint(r.css, flags.out);
      reportAudit(r.config);
      info(`↗ open in generator: ${r.shareUrl}`);
      return;
    }
    case 'build': {
      const file = configPath(args[0]);
      const config = await loadConfig(file);
      writeOrPrint(buildThemeCss(config), flags.out ?? settings().css);
      reportAudit(config);
      return;
    }
    case 'import': {
      if (!args[0]) throw new CliError('theme import needs a generator URL or code');
      const r = await importThemeUrl(args[0]);
      if (flags.config) writeOrPrint(themeSource(r.config), flags.config);
      if (flags.json) return emit(r, () => '');
      writeOrPrint(r.css, flags.out);
      reportAudit(r.config);
      return;
    }
    case 'export': {
      const format = flags.format as ExportFormat | undefined;
      if (!format || !EXPORT_FORMATS.some((f) => f.id === format)) throw new CliError(`--format must be one of ${EXPORT_FORMATS.map((f) => f.id).join(', ')}`);
      const config = await loadConfig(configPath(args[0]));
      writeOrPrint(exportTheme(config, format), flags.out);
      return;
    }
    default:
      throw new CliError('Usage: prismora theme <generate|build|import|export>');
  }
}

/* ------------------------------------------------------------------ */
const rel = (fromFile: string, toFile: string) => {
  const r = relative(dirname(resolve(fromFile)), resolve(toFile)).replaceAll('\\', '/');
  return r.startsWith('.') ? r : `./${r}`;
};
/** TSX → JSX for projects without TypeScript: the generated pages only use type imports and style casts. */
const toJsx = (code: string) => code.replace(/^import type [^\n]*\n/gm, '').replaceAll(' as CSSProperties', '')
  .replace('useRef<HTMLDivElement>(null)', 'useRef(null)').replace('root.current!', 'root.current').replace('let root!: HTMLDivElement;', 'let root;')
  .replace('let stop: (() => void) | undefined;', 'let stop;').replace('(root: HTMLDivElement) =>', '(root) =>');

/**
 * A Qwik route from the HTML page: the markup is rendered as is (the elements are custom elements, registered by
 * src/root.tsx), and the icons it names are registered in the browser.
 */
function qwikRoute(code: string, core: string, typed = true) {
  const { script, markup } = splitHtmlPage(code);
  const groups = [...script.matchAll(/import \{ ([^}]+) \} from '(@prismora\/icons(?:\/brands)?)';/g)];
  const icons = groups.map(([, list = '', path]) =>
    `const { ${list.replaceAll(' as ', ': ')} } = await import('${path}');`).join('\n    ');
  const iconLocals = groups.flatMap(([, list = '']) => list.split(', ').map((i) => i.replace(/^.* as /, ''))).join(', ');
  const data = script.match(/import \{ data \} from '([^']+)';/)?.[1];
  const behavior = script.match(/import \{ setup \} from '([^']+)';/)?.[1];
  const html = markup.replaceAll('\\', '\\\\').replaceAll('`', '\\`').replaceAll('${', '\\${');
  const task = icons || behavior;
  return `import { component$${behavior ? ', useSignal' : ''}${task ? ', useVisibleTask$' : ''} } from '${core}';

// The page is plain HTML: Prismora components are custom elements, so Qwik renders the markup as it is.
const html = \`\n${html}\n\`;

export default component$(() => {${behavior ? `
  const root = useSignal${typed ? '<HTMLDivElement>' : ''}();` : ''}${task ? `
  // Icons and the page's behaviour start in the browser, once the document is ready.
  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(async (${behavior ? '{ cleanup }' : ''}) => {${icons ? `
    const { registerIcons } = await import('@prismora/elements/icon');
    ${icons}
    registerIcons([${iconLocals}]);` : ''}${behavior ? `${data ? `
    const { data } = await import('${data}');` : ''}
    const { setup } = await import('${behavior}');
    cleanup(setup(root.value${typed ? '!' : ''}${data ? ', data' : ''}));` : ''}
  }, { strategy: 'document-ready' });` : ''}
  return <div${behavior ? ' ref={root}' : ''} style="display: contents" dangerouslySetInnerHTML={html} />;
});
`;
}

/** The HTML page is a module script followed by markup. */
function splitHtmlPage(code: string) {
  const script = code.match(/^<script type="module">\n([\s\S]*?)<\/script>\n*/);
  return { script: script?.[1] ?? '', markup: code.slice(script?.[0].length ?? 0).trim() };
}

/**
 * An Astro page from the HTML page. Astro bundles a <script> only in .astro files, and reads "{" in their markup as
 * an expression, so the markup goes in as a string and the script as a processed <script>.
 */
function astroPage(code: string, title: string, layout: string | undefined, themeCss: string | undefined) {
  const { script, markup } = splitHtmlPage(code);
  const html = markup.replaceAll('\\', '\\\\').replaceAll('`', '\\`').replaceAll('${', '\\${');
  const body = '<Fragment set:html={html} />';
  const lines = script.split('\n').map((l) => l.replace(/^ {2}/, '')).filter((l) => l !== "import '@prismora/elements/css';");
  const page = layout
    ? `<Layout title=${JSON.stringify(title)}>\n  ${body}\n</Layout>`
    : `<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />\n    <title>${title}</title>\n    <script is:inline data-prismora set:html={noFlashScript}></script>\n  </head>\n  <body>\n    ${body}\n  </body>\n</html>`;
  const front = layout
    ? [`import Layout from '${layout}';`]
    : [`import '@prismora/elements/css';`, ...(themeCss ? [`import '${themeCss}';`] : []), `import { noFlashScript } from '@prismora/elements/theme';`];
  const scriptBody = lines.map((l) => (l ? `  ${l}` : l)).join('\n').replace(/\n+$/, '');
  return `---\n${front.join('\n')}\n\n// The page is plain HTML: Prismora components are custom elements, so Astro renders the markup as it is.\nconst html = \`\n${html}\n\`;\n---\n${page}\n\n<script>\n${scriptBody}\n</script>\n`;
}

/**
 * Writes the data and behaviour files a page imports. Every file is checked before any is written (a half-written
 * template is worse than none). A file several templates share (the app shell's) is kept when it is there already.
 */
function writeSupport(support: { file: string; code: string; shared?: boolean | undefined }[]) {
  const write = support.filter((f) => !(f.shared && existsSync(f.file) && !flags.force));
  const changed = write.filter((f) => existsSync(f.file) && readFileSync(f.file, 'utf8').replaceAll('\r\n', '\n') !== f.code);
  if (changed.length && !flags.force) throw new CliError(`${changed.map((f) => f.file).join(' and ')} already exist${changed.length === 1 ? 's' : ''} with other content; pass --force to replace ${changed.length === 1 ? 'it' : 'them'}.`);
  for (const f of write) {
    if (existsSync(f.file) && !changed.includes(f)) continue;
    mkdirSync(dirname(resolve(f.file)), { recursive: true });
    writeFileSync(f.file, f.code);
    info(`✓ wrote ${f.file} (${(f.code.length / 1024).toFixed(1)} KB)`);
  }
}

/**
 * Where a template's data and behaviour files go: `<source folder>/prismora/<id>/`, not beside the page (routers
 * treat every file in a pages folder as a route). The app shell's go to `prismora/app-shell/` in the same place.
 */
function templateBase(pages = 'src/pages'): string {
  const top = pages.split(/[\\/]/)[0]!;
  return top === 'src' || top === 'app' ? top : existsSync('src') ? 'src' : '.';
}

function addCmd(name: string | undefined) {
  if (!name) throw new CliError('Usage: prismora add <component|pattern|app-shell>');
  const s = settings();
  const project = detectProject(process.cwd());
  const kind = s.framework && isKind(s.framework) ? s.framework : project.kind;
  const fyrqo = flags.framework === 'fyrqo' || (!flags.framework && kind === 'fyrqo');
  const fw = fyrqo ? 'html' : (flags.framework === 'sveltekit' ? 'svelte' : (flags.framework as Framework | undefined)) ?? KINDS[kind].fw;
  if (!FRAMEWORKS.includes(fw)) throw new CliError(`--framework must be one of ${FRAMEWORKS.join(', ')}`);
  // Projects without TypeScript get .jsx pages.
  const x = project.ts ? 'tsx' : 'jsx';
  if (name === 'app-shell') {
    const base = existsSync('src') ? 'src' : kind === 'react-router' || (kind === 'nuxt' && existsSync('app')) ? 'app' : '.';
    let file = flags.out;
    if (!file && flags.write) {
      const ext = { html: 'html', react: x, solid: x, vue: 'vue', svelte: 'svelte', angular: 'component.ts' }[fw];
      file = fyrqo ? join(dirname(s.pages ?? 'src/routes'), 'components', 'AppShell.tsx') : fw === 'angular' ? join(base, 'app', 'app-shell', 'app-shell.component.ts')
        : fw === 'svelte' ? join(base, kind === 'sveltekit' ? 'lib' : 'components', 'AppShell.svelte')
          : fw === 'html' ? 'app-shell.html' : join(base, 'components', `AppShell.${ext}`);
    }
    // The workspace switcher and the command palette run from prismora/app-shell/, the folder application templates use.
    const supportBase = templateBase(s.pages);
    const supportDir = join(supportBase, 'prismora', 'app-shell');
    const p = scaffoldShell(fyrqo ? 'fyrqo' : fw, { js: !project.ts, from: file ? rel(file, supportDir) : fyrqo ? '../prismora/app-shell' : './prismora/app-shell' });
    if (!project.ts && (fw === 'react' || fw === 'solid')) p.code = toJsx(p.code).replace(/\((\{ children \}|props): \{[^)]*\}\)/, '($1)');
    // Icons register in the browser: in the Next App Router the shell is a client component (its children need not be).
    if (kind === 'next' && fw === 'react' && !p.code.startsWith("'use client'")) p.code = `'use client';\n\n${p.code}`;
    const support = p.files.map((f) => ({ file: join(supportBase, f.path), code: f.code, shared: f.shared }));
    if (flags.json) return emit({ ...p, files: support.map((f) => ({ path: f.file.replaceAll('\\', '/'), code: f.code })) }, () => '');
    info(`${p.title} (${p.framework}) — ${p.description}\n${p.usage}\n`);
    if (file) {
      if (existsSync(file) && !flags.force) throw new CliError(`${file} already exists. Pass --force to replace it, or -o <file> to write somewhere else.`);
      writeSupport(support);
    } else info(`The shell imports ${support.map((f) => f.file).join(', ')}. Run with --write to create the shell and both files.\n`);
    return writeOrPrint(p.code, file, { keep: true });
  }
  if (PATTERN_IDS.includes(name)) {
    let file = flags.out;
    const dir = s.pages ?? (fyrqo ? 'src/routes' : 'src/pages');
    if (!file && flags.write) {
      const pascal = pascalCase(name);
      // Only when the code matches the project's framework does the file go into its routing folder.
      const byKind: Record<string, string> = {
        // App Router: <dir>/<name>/page.tsx; Pages Router (pages/ folder): <dir>/<name>.tsx.
        next: /(^|[\\/])pages$/.test(dir) ? join(dir, `${name}.${x}`) : join(dir, name, `page.${x}`),
        'react-router': join(dir, `${name}.${x}`), 'tanstack-start': join(dir, `${name}.${x}`), 'solid-start': join(dir, `${name}.${x}`),
        preact: join(dir, `${pascal}.${x}`), lit: join(dir, `${name}.html`), sveltekit: join(dir, name, '+page.svelte'), nuxt: join(dir, `${name}.vue`),
        react: join(dir, `${pascal}.${x}`), solid: join(dir, `${pascal}.${x}`), vue: join(dir, `${pascal}.vue`), svelte: join(dir, `${pascal}.svelte`),
        astro: join(dir, `${name}.astro`), angular: join(dir, name, `${name}.component.ts`), html: join(dir, `${name}.html`),
        fyrqo: join(dir, name, '+page.tsx'), qwik: join(dir, name, `index.${x}`),
      };
      const ext = { html: 'html', react: x, solid: x, vue: 'vue', svelte: 'svelte', angular: 'component.ts' }[fw];
      file = KINDS[kind].fw === fw ? byKind[kind] : join(dir, `${pascal}.${ext}`);
    }
    if (file && existsSync(file) && !flags.force) throw new CliError(`${file} already exists; pass --force to replace it, or -o <file> to choose another path.`);
    const base = templateBase(dir);
    const supportDir = join(base, 'prismora', name);
    const target = file ?? (fyrqo ? join(dir, name, '+page.tsx') : undefined);
    const p = scaffoldPage(name, fyrqo ? 'fyrqo' : fw, { js: !project.ts && !fyrqo, from: target ? rel(target, supportDir) : `./prismora/${name}` });
    if (!project.ts && (fw === 'react' || fw === 'solid')) p.code = toJsx(p.code);
    // Preact has its own hooks; the React wrappers work through the preset's compat alias.
    if (kind === 'preact' && fw === 'react') p.code = p.code.replace("import { useEffect, useRef } from 'react';", "import { useEffect, useRef } from 'preact/hooks';").replace("'use client';\n", '');
    const support = p.files.map((f) => ({ file: join(base, f.path), code: f.code, shared: f.shared }));
    if (flags.json) return emit({ ...p, files: support.map((f) => ({ path: f.file.replaceAll('\\', '/'), code: f.code })) }, () => '');
    // The setup hint is for projects that have not run init yet (init writes prismora.json).
    info(`${p.title} (${p.framework}) — ${p.description}\n${s.framework ? '' : `${p.setup}\n`}`);
    if (kind === 'fyrqo' && file?.endsWith('+page.tsx')) info('Check the compressed sizes with fyrqo build. A full dashboard can exceed the default per-app JavaScript budget. See https://www.fyrqo.com/docs/budgets');
    if (file) writeSupport(support);
    else if (support.length) {
      info(`This page imports ${support.map((f) => f.file).join(', ')}. Run with --write to create the page and ${support.length === 1 ? 'that file' : 'those files'}, or --json to get them all.\n`);
    }
    const keep = { keep: true };
    if (file && KINDS[kind].fw === fw && kind === 'qwik' && /index\.[jt]sx$/.test(file)) {
      return writeOrPrint(qwikRoute(p.code, '@qwik.dev/core' in project.deps ? '@qwik.dev/core' : '@builder.io/qwik', project.ts), file, keep);
    }
    if (file && KINDS[kind].fw === fw && kind === 'astro' && file.endsWith('.astro')) {
      const layout = ['src/layouts/Layout.astro', 'src/layouts/BaseLayout.astro', 'src/layouts/Base.astro'].find((f) => existsSync(f));
      return writeOrPrint(astroPage(p.code, p.title, layout && rel(file, layout), s.css ? rel(file, s.css) : undefined), file, keep);
    }
    // A written .html page must be a whole document: reuse the project's index.html <head> (theme, no-flash script, styles).
    if (file && fw === 'html' && file.endsWith('.html')) {
      const index = ['index.html', 'public/index.html'].map((f) => resolve(f)).find((f) => existsSync(f));
      const head = index ? readFileSync(index, 'utf8').match(/<head[^>]*>[\s\S]*?<\/head>/i)?.[0] : undefined;
      const title = `<title>${p.title}</title>`;
      const docHead = head
        // The page's own module script registers what it uses; drop index.html's app entry so it does not run twice.
        ? head.replace(/<title>[\s\S]*?<\/title>/i, title).replace(/\s*<script type="module" src="\/?src\/[^"]*"><\/script>/gi, '')
        : `<head>\n    <meta charset="utf-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1" />\n    ${title}\n  </head>`;
      // With a bundler the theme CSS is imported by the entry module (dropped above): import it in this page's script too.
      const themeCss = s.css && !docHead.includes(basename(s.css)) ? rel(file, s.css) : undefined;
      const code = themeCss ? p.code.replace("  import '@prismora/elements/css';\n", `  import '@prismora/elements/css';\n  import '${themeCss}';\n`) : p.code;
      return writeOrPrint(`<!doctype html>\n<html lang="en">\n  ${docHead}\n  <body>\n${code}\n  </body>\n</html>\n`, file, keep);
    }
    if (file && KINDS[kind].fw === fw && kind === 'next' && /page\.[jt]sx$/.test(file) && p.code.includes('registerIcons(') && !p.code.startsWith("'use client'")) {
      // App Router pages are Server Components: icons must be registered in the browser, so the page is a client page.
      return writeOrPrint(`'use client';\n\n${p.code}`, file, keep);
    }
    if (file && KINDS[kind].fw === fw && kind === 'tanstack-start') {
      // TanStack file routes export Route; the router plugin regenerates routeTree.gen.ts on the next dev/build.
      return writeOrPrint(`${p.code}\n\nimport { createFileRoute } from '@tanstack/react-router';\nexport const Route = createFileRoute('/${name}')({ component: ${p.code.match(/export default function (\w+)/)?.[1] ?? pascalCase(name)} });\n`, file, keep);
    }
    if (file && KINDS[kind].fw === fw && kind === 'react-router') {
      writeOrPrint(p.code, file, keep);
      // React Router 7 lists routes in app/routes.ts: register the new page there.
      const routes = ['app/routes.ts', 'app/routes.js'].find((f) => existsSync(f));
      const raw = routes ? readFileSync(routes, 'utf8') : '';
      const src = raw.replaceAll('\r\n', '\n');
      const page = `routes/${name}.${x}`;
      const entry = `route('${name}', '${page}')`;
      if (routes && !src.includes(page) && /\]\s*satisfies\s+RouteConfig/.test(src)) {
        let next = src.replace(/\n?\]\s*satisfies\s+RouteConfig/, (m) => `,\n  ${entry},${m.startsWith('\n') ? m : `\n${m}`}`).replace(/,\s*,/, ',');
        next = next.replace(/import\s*\{([^}]*)\}\s*from\s*['"]@react-router\/dev\/routes['"]/, (all, names: string) => (/\broute\b/.test(names) ? all : all.replace(names, `${names.trimEnd()}, route `)));
        writeFileSync(routes, raw.includes('\r\n') ? next.replaceAll('\n', '\r\n') : next);
        info(`Registered /${name} in ${routes}.`);
      } else if (!src.includes(page)) info(`Add ${entry} to app/routes.ts.`);
      return;
    }
    return writeOrPrint(p.code, file, keep);
  }
  let c: ReturnType<typeof getComponent>;
  try { c = getComponent(name, fyrqo ? 'fyrqo' : fw); } catch {
    throw new CliError(`"${name}" is not a component, a pattern or app-shell. Run prismora list (components) or prismora list patterns.`);
  }
  if (flags.json) return emit(c, () => '');
  info(`${c.tag} — ${c.description.split('\n')[0]}\nDocs: ${c.docs}\n`);
  writeOrPrint(c.example ?? `<${c.tag}></${c.tag}>`, flags.out, { keep: true });
}

function listCmd(what = 'components') {
  if (what === 'patterns') return emit(PATTERN_IDS, () => PATTERN_IDS.join('\n'));
  const list = listComponents();
  emit(list, () => list.map((c) => `${c.tag.padEnd(20)} ${c.category.padEnd(11)} ${c.summary}`).join('\n'));
}

function validateCmd(files: string[]) {
  if (!files.length) throw new CliError('Usage: prismora validate <file...>');
  let errors = 0;
  const results = files.map((f) => {
    const r = validateMarkup(readFileSync(f, 'utf8'));
    errors += r.errors;
    return { file: f, ...r };
  });
  emit(results, () => results.map((r) =>
    r.issues.length
      ? r.issues.map((i) => `${r.file}:${i.line}  ${i.level === 'error' ? '✗' : '!'} ${i.message}`).join('\n')
      : `${r.file}  ✓ no issues`).join('\n'));
  if (errors) process.exitCode = 1;
}

/** Folders from `cwd` up to the filesystem root (nearest first, at most 8): node_modules may be hoisted in a workspace. */
function upDirs(cwd: string) {
  const dirs = [resolve(cwd)];
  while (dirs.length < 8 && dirname(dirs.at(-1)!) !== dirs.at(-1)) dirs.push(dirname(dirs.at(-1)!));
  return dirs;
}

/** Every installed @prismora package with the versions found (more than one version = duplicate copies). */
function installedPrismora(cwd: string) {
  const found = new Map<string, Set<string>>();
  const add = (name: string, version?: string) => { if (version) found.set(name, (found.get(name) ?? new Set()).add(version)); };
  const scan = (scope: string) => {
    if (!existsSync(scope)) return false;
    for (const n of readdirSync(scope)) {
      try { add(`@prismora/${n}`, JSON.parse(readFileSync(join(scope, n, 'package.json'), 'utf8')).version); } catch { /* not a package */ }
      scan(join(scope, n, 'node_modules/@prismora'));
    }
    return true;
  };
  for (const dir of upDirs(cwd)) {
    const store = join(dir, 'node_modules/.pnpm');
    if (existsSync(store)) for (const d of readdirSync(store)) { const m = /^@prismora\+([a-z-]+)@(\d[\w.-]*)/.exec(d); if (m) add(`@prismora/${m[1]}`, m[2]); }
    if (scan(join(dir, 'node_modules/@prismora'))) break;
  }
  return found;
}

/** The latest released version, or undefined when offline (never an error: this check is a courtesy). */
async function latestVersion(): Promise<string | undefined> {
  if (flags.offline || process.env.PRISMORA_OFFLINE || process.env.CI) return undefined;
  try {
    const r = await fetch(`https://registry.npmjs.org/${CLI_PACKAGE}/latest`, { signal: AbortSignal.timeout(1500) });
    return r.ok ? ((await r.json()) as { version?: string }).version : undefined;
  } catch { return undefined; }
}

/** A theme file without its first-line header, which names the package that wrote it (it changed in 0.7). */
const themeBody = (css: string) => css.replaceAll('\r\n', '\n').replace(/^\/\* Prismora theme: [^\n]*\*\/\n/, '');

async function doctor(file?: string) {
  const p = detectProject(process.cwd());
  const s = settings();
  const kind = s.framework && isKind(s.framework) ? s.framework : p.kind;
  const d = { deps: p.deps, label: KINDS[kind].label };
  const add = installCommand(p.pm);
  const run = runCommand(p.pm);
  const checks: { level: 'ok' | 'info' | 'warn' | 'fail'; message: string }[] = [];
  // One package has the elements, the CSS, the theme and the framework wrappers (since 0.7).
  const main = '@prismora/elements';
  checks.push(main in d.deps ? { level: 'ok', message: `${main} installed` } : { level: 'fail', message: `${main} missing — ${add} ${main}` });
  // The packages that moved into it: their last release re-exports the new path, so the app works, but they get no updates.
  const moved = MOVED_PACKAGES.filter((n) => n in d.deps);
  if (moved.length) {
    checks.push({ level: 'warn', message: `${moved.join(', ')} moved into ${main}: import from ${moved.map((n) => MOVED[n]?.['.']).join(', ')} instead, then remove ${moved.length === 1 ? 'it' : 'them'} (${SITE_URL}/docs/upgrading)` });
  }

  // Versions: the packages are released together and share registries (icons, toasts), so one version, one copy.
  const installed = installedPrismora(p.cwd);
  // A moved package stays at its last release (MOVED_IN), whatever version the others are on.
  const runtime = [...installed].filter(([n]) => n !== CLI_PACKAGE && n !== '@prismora/mcp' && !MOVED_PACKAGES.includes(n));
  const dupes = runtime.filter(([, v]) => v.size > 1);
  for (const [n, v] of dupes) {
    checks.push({ level: n === '@prismora/elements' ? 'fail' : 'warn', message: `${n} is installed more than once (${[...v].join(', ')}): icons and toasts stop working across copies — ${run} prismora update` });
  }
  const versions = new Set(runtime.flatMap(([, v]) => [...v]));
  if (runtime.length && !dupes.length) {
    checks.push(versions.size === 1
      ? { level: 'ok', message: `${runtime.length} packages on ${[...versions][0]}` }
      : { level: 'warn', message: `mixed versions (${runtime.map(([n, v]) => `${n.slice(10)} ${[...v][0]}`).join(', ')}) — ${run} prismora update` });
  }

  // Wiring: whatever init would still change in the app files.
  if (p.hasPkg || existsSync('index.html')) {
    const gaps = wiringGaps(p, kind);
    if (gaps.length) for (const g of gaps) checks.push({ level: 'warn', message: `${g.file} is not set up (${g.summary}) — ${run} prismora init` });
    else checks.push({ level: 'ok', message: 'styles, elements and the no-flash script are wired in' });
  }

  const configFile = file ?? (existsSync(configPath()) ? configPath() : undefined);
  let audit: ReturnType<typeof auditSummary> | undefined;
  let config: ThemeConfig | undefined;
  if (configFile) {
    try { config = await loadConfig(configFile); } catch (e) {
      checks.push({ level: 'fail', message: e instanceof Error ? e.message : String(e) });
    }
    if (config) {
      audit = auditSummary(config);
      checks.push(audit.failures.length
        ? { level: 'fail', message: `${configFile}: ${audit.failures.length} contrast failures` }
        : { level: 'ok', message: `${configFile}: all ${audit.checks} contrast checks pass` });
    }
  } else {
    checks.push({ level: 'warn', message: 'no prismora.theme.ts (default theme in use) — run `prismora init` to customise' });
  }
  if (s.css) {
    if (!existsSync(s.css)) checks.push({ level: 'fail', message: `${s.css} missing — ${run} prismora theme build` });
    else if (config && themeBody(readFileSync(s.css, 'utf8')) !== themeBody(buildThemeCss(config))) {
      checks.push({ level: 'warn', message: `${s.css} is out of date with ${configFile} — ${run} prismora theme build` });
    } else checks.push({ level: 'ok', message: `${s.css} ${config ? 'is up to date' : 'exists'}` });
  }
  const current = [...versions][0] ?? VERSION;
  const latest = await latestVersion();
  if (latest && compareVersions(latest, current) > 0) checks.push({ level: 'info', message: `Prismora ${latest} is available (this project has ${current}) — ${run} prismora update` });

  const icon = { ok: '✓', info: 'i', warn: '!', fail: '✗' };
  const imports = flags.imports ? auditImports(p.cwd, flags['allow-imports']?.split(',').map((s) => s.trim()), p.packageImports) : undefined;
  if (imports) {
    checks.push({ level: 'info', message: `Component imports across ${imports.files} files and ${imports.routes.length} page entries. Review suggestions before changing registrations.` });
    for (const finding of imports.findings) {
      const { file, module, routes, usedBy, deferredBy, tags, suggestion } = finding;
      const why = finding.kind === 'all' ? 'registers all elements'
        : finding.kind === 'shared' && !usedBy?.length ? 'no matching tag found for this side-effect import'
        : finding.kind === 'shared' ? `registration used by ${usedBy?.join(', ')}${deferredBy ? ` (only through dynamic imports on ${deferredBy.join(', ')})` : ''}`
        : finding.kind === 'missing' ? `no registration found for ${tags?.join(', ')}`
        : 'check dynamic or unresolved code manually';
      checks.push({ level: finding.kind === 'uncertain' ? 'info' : 'warn', message: `${file} ${module ?? ''} — ${why} (entries ${routes.join(', ') || 'unknown'})${suggestion ? ` — consider locally: ${suggestion}` : ''}` });
    }
  }
  emit({ framework: d.label, version: current, checks, audit, imports }, () => checks.map((c) => `${icon[c.level]} ${c.message}`).join('\n'));
  if (audit?.failures.length) for (const f of audit.failures.slice(0, 10)) info(`  ${f.theme}/${f.mode}: ${f.fg} on ${f.bg} = ${f.ratio}:1 (needs ${f.required}:1)`);
  if (checks.some((c) => c.level === 'fail')) process.exitCode = 1;
}

/** Move every @prismora package of this project to one version, then rebuild the theme CSS with the new code. */
async function update() {
  const p = detectProject(process.cwd());
  const pkg = existsSync('package.json') ? JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> } : {};
  const mine = (deps?: Record<string, string>) => Object.keys(deps ?? {}).filter((n) => n.startsWith('@prismora/'));
  const to = flags.to ?? 'latest';
  const prod = mine(pkg.dependencies).map((n) => `${n}@${to}`);
  const dev = mine(pkg.devDependencies).map((n) => `${n}@${to}`);
  if (!prod.length && !dev.length) throw new CliError('No @prismora packages in package.json. Run prismora init first.');
  const commands = [prod.length ? `${installCommand(p.pm)} ${prod.join(' ')}` : '', dev.length ? `${devInstallCommand(p.pm)} ${dev.join(' ')}` : ''].filter(Boolean);
  if (flags['dry-run']) return emit({ dryRun: true, to, commands }, () => `Would run:\n${commands.map((c) => `  $ ${c}`).join('\n')}`);
  for (const [list, isDev] of [[prod, false], [dev, true]] as const) {
    if (!list.length) continue;
    info(`$ ${isDev ? devInstallCommand(p.pm) : installCommand(p.pm)} ${list.join(' ')}`);
    if (!install(p, list, isDev)) throw new CliError(`The install failed. Run it yourself: ${commands.join(' && ')}`);
  }
  // The CSS generator ships in @prismora/cli: the freshly installed CLI rebuilds the theme, so its output matches the new packages.
  const s = settings();
  let css: string | undefined;
  if (s.css && p.themeFile) {
    const [cmd, ...args] = `${runCommand(p.pm)} prismora theme build`.split(' ');
    const { spawnSync } = await import('node:child_process');
    if (spawnSync(cmd!, args, { stdio: ['inherit', 2, 2], shell: process.platform === 'win32' }).status === 0) css = s.css;
    else info(`! The packages are updated, but the theme CSS was not rebuilt. Run: ${runCommand(p.pm)} prismora theme build`);
  }
  emit({ updated: [...prod, ...dev], to, commands, css }, () => `✓ Updated ${prod.length + dev.length} packages to ${to}.${css ? ` Rebuilt ${css}.` : ''}\n  Check the changes: ${SITE}/docs/changelog`);
}

/* ------------------------------------------------------------------ */
export async function main(argv: string[] = process.argv.slice(2)) {
  parseCommandLine(argv);
  if (flags.version) return out(VERSION);
  if (flags.cwd) {
    try { process.chdir(flags.cwd); } catch { throw new CliError(`--cwd: no such folder: ${flags.cwd}`); }
  }
  const [cmd, sub, ...rest] = positionals;
  if (cmd === 'help' && sub && COMMAND_HELP[sub]) return out(COMMAND_HELP[sub]);
  if (flags.help && cmd && COMMAND_HELP[cmd]) return out(COMMAND_HELP[cmd]);
  if (flags.help || !cmd || cmd === 'help') return out(HELP);
  switch (cmd) {
    case 'init': return init();
    case 'theme': return theme(sub, rest);
    case 'add': return addCmd(sub);
    case 'list': return listCmd(sub);
    case 'tokens': {
      const q = [sub, ...rest].filter(Boolean).join(' ');
      if (!q) throw new CliError('Usage: prismora tokens <query>');
      const r = searchTokens(q);
      return emit(r, () => r.map((t) => `${t.name.padEnd(34)} ${t.category.padEnd(16)} ${t.value}`).join('\n'));
    }
    case 'validate': return validateCmd([sub, ...rest].filter((x): x is string => !!x));
    case 'doctor': return doctor(sub);
    case 'update': case 'upgrade': return update();
    default: throw new CliError(`Unknown command "${cmd}". Run prismora --help.`);
  }
}

/** Entry point for the bin: errors become one line on stderr and exit code 1 (130 when cancelled). */
export async function run() {
  try {
    await main();
  } catch (e) {
    if (e instanceof PromptCancelled) { process.stderr.write('Cancelled. Nothing else was changed.\n'); process.exitCode = 130; return; }
    process.stderr.write(`✗ ${e instanceof Error ? e.message : String(e)}\n`);
    process.exitCode = 1;
  }
}

if ((import.meta as { main?: boolean }).main) await run();
