/**
 * `prismora init`: detects the project and asks a few questions (or takes flags). What it then changes in the project is
 * in plan.ts. Every edit is idempotent and skipped when Prismora is already wired in.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import * as nodeModule from 'node:module';
import { basename, dirname, join, posix, relative, resolve } from 'node:path';
import { parseColor } from '@prismora/elements/color';
import { isKey, isRecord } from '@prismora/elements/utils/validate';
import { DEFAULT_THEME, MODES, MOTION_SCALE, STYLE_CONTROLS, SURFACES, buildThemeCss, type ModePreference, type ParamId, type Surface, type ThemeConfig } from '@prismora/elements/theme';
import type { Framework } from '@prismora/elements/catalog';
import { DENSITY_PRESETS, FONT_PAIRINGS, type FontPairingId, RADIUS_ALIASES } from '@prismora/elements/tokens';
import type { Change } from './changes';
import { type Output, plain, put } from './files';
import { type Choice, Prompter } from './prompt';
import { hasBundler, nextAppDir, nextPagesDir, nuxtBase } from './wire';

export type Kind = 'fyrqo' | 'next' | 'react-router' | 'tanstack-start' | 'react' | 'preact' | 'nuxt' | 'vue' | 'sveltekit' | 'svelte' | 'solid-start' | 'solid' | 'qwik' | 'astro' | 'angular' | 'lit' | 'html';
const PACKAGE_MANAGERS = ['bun', 'pnpm', 'yarn', 'npm'] as const;
export type PackageManager = (typeof PACKAGE_MANAGERS)[number];

/** The frameworks `init` knows. `wrapper` is the import path of their components (a subpath of @prismora/elements). */
export const KINDS: Record<Kind, { label: string; dep?: string; also?: string[]; fw: Framework; wrapper?: string }> = {
  // Fyrqo (https://www.fyrqo.com) renders TSX on the server; the custom elements register in the islands that use them.
  fyrqo: { label: 'Fyrqo', dep: 'fyrqo', fw: 'html' },
  next: { label: 'Next.js (App or Pages Router)', dep: 'next', fw: 'react', wrapper: '@prismora/elements/react' },
  'react-router': { label: 'React Router 7 / Remix', dep: '@react-router/dev', also: ['@remix-run/dev'], fw: 'react', wrapper: '@prismora/elements/react' },
  'tanstack-start': { label: 'TanStack Start', dep: '@tanstack/react-start', fw: 'react', wrapper: '@prismora/elements/react' },
  react: { label: 'React (Vite)', dep: 'react', fw: 'react', wrapper: '@prismora/elements/react' },
  // Preact's Vite preset aliases react to preact/compat, so the React wrappers work unchanged.
  preact: { label: 'Preact (Vite)', dep: 'preact', fw: 'react', wrapper: '@prismora/elements/react' },
  nuxt: { label: 'Nuxt', dep: 'nuxt', fw: 'vue', wrapper: '@prismora/elements/vue' },
  vue: { label: 'Vue (Vite)', dep: 'vue', fw: 'vue', wrapper: '@prismora/elements/vue' },
  sveltekit: { label: 'SvelteKit', dep: '@sveltejs/kit', fw: 'svelte', wrapper: '@prismora/elements/svelte' },
  svelte: { label: 'Svelte (Vite)', dep: 'svelte', fw: 'svelte', wrapper: '@prismora/elements/svelte' },
  'solid-start': { label: 'SolidStart', dep: '@solidjs/start', fw: 'solid', wrapper: '@prismora/elements/solid' },
  solid: { label: 'Solid', dep: 'solid-js', fw: 'solid', wrapper: '@prismora/elements/solid' },
  qwik: { label: 'Qwik', dep: '@builder.io/qwik', also: ['@qwik.dev/core'], fw: 'html' },
  astro: { label: 'Astro', dep: 'astro', fw: 'html' },
  angular: { label: 'Angular', dep: '@angular/core', fw: 'angular', wrapper: '@prismora/elements/angular' },
  lit: { label: 'Lit (Vite)', dep: 'lit', fw: 'html' },
  html: { label: 'Plain HTML (no bundler)', fw: 'html' },
};
/** Meta-frameworks first: a Next app also depends on react. */
export const DETECT_ORDER: Kind[] = ['fyrqo', 'sveltekit', 'next', 'react-router', 'tanstack-start', 'nuxt', 'astro', 'angular', 'qwik', 'solid-start', 'solid', 'svelte', 'vue', 'preact', 'react', 'lit'];
export const isKind = (v: string): v is Kind => isKey(KINDS, v);

/** prismora.json, written by init: what later commands (add, theme build, doctor, update) need to know. */
export interface Settings {
  $schema?: string;
  /** Format of this file (1 since 0.2.0), so later versions can migrate it. */
  version?: number;
  framework?: string;
  theme?: string;
  css?: string;
  /** Each named theme has a stylesheet of its own beside `css` (`prismora theme build --split`). */
  split?: boolean;
  /** `false`: the theme CSS has no rules for `data-surface` and the like (`prismora theme build --no-switches`). */
  switches?: boolean;
  pages?: string;
  font?: FontPairingId;
  mode?: InitOptions['mode'];
  mobile?: InitOptions['mobile'];
}
export const SETTINGS_VERSION = 1;
export const CONFIG_FILES = ['prismora.theme.ts', 'prismora.theme.mts', 'prismora.theme.mjs', 'prismora.theme.js', 'prismora.theme.json'];

export interface Project {
  cwd: string;
  kind: Kind;
  pm: PackageManager;
  hasPkg: boolean;
  /** Package import paths for the read-only registration audit. */
  packageImports?: Record<string, unknown>;
  ts: boolean;
  deps: Record<string, string>;
  /** prismora.json from an earlier init ({} when there is none). */
  settings: Settings;
  /** prismora.json as written, keys the CLI does not know included: what is written back, with the new settings. */
  settingsJson: Record<string, unknown>;
  /** Theme config already in the project (path relative to cwd). */
  themeFile?: string | undefined;
  /** Set when cwd is a workspace root: folders of the workspace's apps that use a known framework. */
  workspace?: { apps: string[] } | undefined;
  /** Flag the package manager needs to add packages at a workspace root (pnpm -w, yarn 1 -W). */
  rootFlag?: string | undefined;
  /** Yarn 1 cannot run a package that is not installed. */
  yarn1: boolean;
  /** The folder, from cwd, whose node_modules holds the packages: `.`, or the root of an npm, Yarn or Bun workspace. */
  modules: string;
}

/** A JSON file as data to check, or undefined when it is missing or not JSON. */
const readJson = (file: string): unknown => {
  try { return JSON.parse(plain(readFileSync(file, 'utf8'))); } catch { return undefined; }
};
/** A JSON file of the project. One that cannot be read stops the command: nothing may be written over it. */
export function readProjectJson(file: string): unknown {
  try { return JSON.parse(plain(readFileSync(file, 'utf8'))); } catch (e) {
    throw new Error(`${basename(file)} is not valid JSON (${e instanceof Error ? e.message : e}). Fix it, then run the command again.`);
  }
}
/** prismora.json as written ({} when there is none). */
export function savedSettings(cwd: string): Record<string, unknown> {
  const file = join(cwd, 'prismora.json');
  const saved = existsSync(file) ? readProjectJson(file) : {};
  if (!isRecord(saved)) throw new Error('prismora.json is not a JSON object. Fix it, then run the command again.');
  return saved;
}
/** A package.json's dependencies and devDependencies by name (entries that are not a version range are left out). */
const depsOf = (pkg: unknown): Record<string, string> => {
  const out: Record<string, string> = {};
  if (!isRecord(pkg)) return out;
  for (const field of [pkg['dependencies'], pkg['devDependencies']]) {
    if (isRecord(field)) for (const [name, range] of Object.entries(field)) if (typeof range === 'string') out[name] = range;
  }
  return out;
};
const packageManager = (name: string | undefined) => PACKAGE_MANAGERS.find((p) => p === name);
/** A path as it is kept in a file of the project: with `/`, also when it was written on Windows. */
export const slashes = (path: string) => path.replaceAll('\\', '/');

/** prismora.json as the CLI reads it: the settings it knows, each of its type (anything else is not a setting). */
export function settingsOf(json: unknown): Settings {
  const out: Settings = {};
  if (!isRecord(json)) return out;
  for (const key of ['$schema', 'framework', 'theme', 'css', 'pages'] as const) {
    const value = json[key];
    if (typeof value === 'string') out[key] = slashes(value);
  }
  if (isKey(FONT_PAIRINGS, json['font'])) out.font = json['font'];
  if (typeof json['version'] === 'number') out.version = json['version'];
  for (const key of ['split', 'switches'] as const) if (typeof json[key] === 'boolean') out[key] = json[key];
  const mode = MODES.find((m) => m === json['mode']);
  if (mode) out.mode = mode;
  const mobile = (['native', 'web'] as const).find((m) => m === json['mobile']);
  if (mobile) out.mobile = mobile;
  return out;
}
const kindOf = (deps: Record<string, string>): Kind | undefined =>
  DETECT_ORDER.find((k) => [KINDS[k].dep, ...(KINDS[k].also ?? [])].some((d) => d !== undefined && d in deps));

/** Folders up from `cwd` (nearest first), at most 8 levels: lockfiles, workspace files and node_modules may be at the repository root. */
export function ancestors(cwd: string): string[] {
  const dirs: string[] = [];
  for (let dir = resolve(cwd); dirs.length < 8 && dir !== dirs.at(-1); dir = dirname(dir)) dirs.push(dir);
  return dirs;
}

const LOCKFILES: [file: string, pm: PackageManager][] = [['bun.lock', 'bun'], ['bun.lockb', 'bun'], ['pnpm-lock.yaml', 'pnpm'], ['yarn.lock', 'yarn'], ['package-lock.json', 'npm']];

/**
 * The nearest project wins. Prefer its `packageManager` field to a lockfile in the same folder.
 * Fall back to the tool that started the CLI (`pnpm dlx`, `yarn dlx`, `bunx`), else npm.
 */
function detectPm(cwd: string): PackageManager {
  const dirs = ancestors(cwd);
  for (const dir of dirs) {
    const pkg = readJson(join(dir, 'package.json'));
    const field = isRecord(pkg) && typeof pkg['packageManager'] === 'string' ? pkg['packageManager'] : '';
    const named = packageManager(/^(\w+)@/.exec(field)?.[1]);
    if (named) return named;
    for (const [file, pm] of LOCKFILES) if (existsSync(join(dir, file))) return pm;
  }
  return packageManager(/^(\w+)\//.exec(process.env.npm_config_user_agent ?? '')?.[1]) ?? 'npm';
}

/** Workspace globs of a root package.json / pnpm-workspace.yaml (`apps/*`, `packages/*`), or undefined. */
function workspaceGlobs(cwd: string, pkg: unknown): string[] | undefined {
  const field = isRecord(pkg) ? pkg['workspaces'] : undefined;
  const ws: unknown = isRecord(field) ? field['packages'] : field;
  if (Array.isArray(ws)) return ws.filter((g): g is string => typeof g === 'string');
  const yaml = join(cwd, 'pnpm-workspace.yaml');
  if (!existsSync(yaml)) return undefined;
  // A list of lines, or `packages: ['apps/*']`.
  const text = plain(readFileSync(yaml, 'utf8')).replace(/\s#.*/g, '');
  const flow = /^packages:\s*\[([^\]]*)\]/m.exec(text)?.[1]?.split(',') ?? [];
  return [...flow, ...[...text.matchAll(/^\s*-(.+)$/gm)].map(([, item = '']) => item)].map((item) => item.trim().replace(/^(['"])(.*)\1$/, '$2')).filter(Boolean);
}

function workspaceApps(cwd: string, globs: string[]) {
  const apps: string[] = [];
  for (const g of globs) {
    if (g.startsWith('!')) continue;
    const star = g.indexOf('*');
    const base = star < 0 ? g : g.slice(0, star).replace(/\/$/, '');
    let dirs: string[] = [];
    if (star < 0) dirs = [base];
    else { try { dirs = readdirSync(join(cwd, base), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => join(base, d.name)); } catch { /* no such folder */ } }
    for (const d of dirs) {
      if (kindOf(depsOf(readJson(join(cwd, d, 'package.json'))))) apps.push(d.replaceAll('\\', '/'));
    }
  }
  return apps;
}

/** Where the packages of a project are installed (`modules` of Project). */
function modulesOf(cwd: string, pm: PackageManager): string {
  const dirs = ancestors(cwd);
  const root = dirs.slice(1).findIndex((dir) => workspaceGlobs(dir, readJson(join(dir, 'package.json')))
    ?.some((glob) => new RegExp(`^${glob.replace(/^\.\/|\/$/g, '').replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*+/g, (stars) => (stars.length > 1 ? '.+' : '[^/]+'))}$`).test(slashes(relative(dir, cwd))))) + 1;
  if (!root) return '.';
  // The workspace as it is installed, else as the package manager will install it: pnpm links into each app.
  const dir = dirs.slice(0, root + 1).find((d) => existsSync(join(d, 'node_modules/@prismora/elements'))) ?? (pm === 'pnpm' ? cwd : dirs[root]);
  return slashes(relative(cwd, dir ?? cwd)) || '.';
}

export function detectProject(cwd: string): Project {
  const pkgPath = join(cwd, 'package.json');
  const hasPkg = existsSync(pkgPath);
  const pkg = hasPkg ? readProjectJson(pkgPath) : {};
  const deps = depsOf(pkg);
  const has = (f: string) => existsSync(join(cwd, f));
  const pm = detectPm(cwd);
  const globs = hasPkg ? workspaceGlobs(cwd, pkg) : undefined;
  const saved = savedSettings(cwd);
  const settings = settingsOf(saved);
  const yarn1 = pm === 'yarn' && has('yarn.lock') && /yarn lockfile v1/.test(readFileSync(join(cwd, 'yarn.lock'), 'utf8').slice(0, 200));
  return {
    cwd, kind: kindOf(deps) ?? 'html', pm, hasPkg, ts: has('tsconfig.json') || 'typescript' in deps, deps,
    settings,
    ...(isRecord(pkg) && isRecord(pkg['imports']) ? { packageImports: pkg['imports'] } : {}),
    settingsJson: saved,
    themeFile: settings.theme && has(settings.theme) ? settings.theme : CONFIG_FILES.find(has),
    yarn1,
    modules: hasPkg ? modulesOf(cwd, pm) : '.',
    ...(globs ? { workspace: { apps: workspaceApps(cwd, globs) }, rootFlag: pm === 'pnpm' ? '-w' : yarn1 ? '-W' : undefined } : {}),
  };
}

/** A TypeScript theme config can be read back by this runtime (Bun, or Node 22.13+ with type stripping). */
export const canReadTs = () => typeof Bun !== 'undefined' || typeof nodeModule.stripTypeScriptTypes === 'function';

export const installCommand = (pm: PackageManager) => ({ bun: 'bun add', pnpm: 'pnpm add', yarn: 'yarn add', npm: 'npm install' })[pm];
export const devInstallCommand = (pm: PackageManager) => ({ bun: 'bun add -d', pnpm: 'pnpm add -D', yarn: 'yarn add -D', npm: 'npm install -D' })[pm];
/** Installed as a dev dependency so `prismora theme build` and `prismora add` work in the project (and in its scripts). */
export const CLI_PACKAGE = '@prismora/cli';
/**
 * How to start this CLI in a project. Where it is `installed`, its command is there. Elsewhere the package manager gets
 * the package by its full name: the bare name `prismora` is not a package of ours.
 */
export function cliCommand({ pm, yarn1 }: Pick<Project, 'pm' | 'yarn1'>, installed: boolean, version = ''): string {
  if (installed) return `${{ bun: 'bunx', pnpm: 'pnpm exec', yarn: 'yarn', npm: 'npx' }[pm]} prismora`;
  const run = yarn1 ? 'npx' : { bun: 'bunx', pnpm: 'pnpm dlx', yarn: 'yarn dlx', npm: 'npx' }[pm];
  return `${run} ${CLI_PACKAGE}${version && `@${version}`}`;
}

export interface InitOptions {
  kind: Kind;
  seed: string;
  surface: Surface;
  /** The base corner radius in pixels (`radius` of the theme config). */
  radius: number;
  /** Padding inside components and control heights, 1 as designed. */
  density: number;
  font: FontPairingId;
  mode: ModePreference;
  mobile: 'native' | 'web';
  css: string;
  wire: boolean;
  install: boolean;
  agents: boolean;
  mcp: 'none' | 'claude' | 'cursor' | 'vscode';
  /** Theme options without a question of their own (`--contrast more`). */
  theme?: Partial<ThemeConfig>;
}

/* ------------------------------------------------------------------ defaults */

export function defaultCssPath(p: Project, kind: Kind) {
  const src = existsSync(join(p.cwd, 'src')) ? 'src' : '.';
  switch (kind) {
    case 'next': return posix.join(nextAppDir(p.cwd) ?? (nextPagesDir(p.cwd) ? (src === 'src' ? 'src/styles' : 'styles') : src), 'prismora.theme.css');
    case 'react-router': return 'app/prismora.theme.css';
    case 'nuxt': return posix.join(nuxtBase(p.cwd), 'assets/css/prismora.theme.css');
    case 'html': return hasBundler(p) ? posix.join(src, 'prismora.theme.css') : 'prismora.theme.css';
    default: return posix.join(src, 'prismora.theme.css');
  }
}

/** A tunable parameter's own default and range (the style controls), by its id: `radius.base`. */
const param = (id: ParamId) => {
  const c = STYLE_CONTROLS.find((x) => x.id === id);
  if (!c) throw new Error(`No style control ${id}`);
  return c;
};
/** The CLI's numeric flags and help use the same ranges as the theme controls. */
export const FLAG_CONTROLS = { radius: param('radius.base'), density: param('space.density'), motion: param('motion.speed') };

/** Defaults for init. A project that was set up before keeps what prismora.json recorded (framework, CSS path, …). */
export function defaultOptions(p: Project, given: Partial<InitOptions> = {}): InitOptions {
  const s = p.settings;
  const kind = given.kind ?? (s.framework && isKind(s.framework) ? s.framework : p.kind);
  return {
    kind,
    seed: DEFAULT_THEME.seed, surface: DEFAULT_THEME.surface, radius: FLAG_CONTROLS.radius.default, density: FLAG_CONTROLS.density.default,
    font: s.font ?? (kind === 'html' ? 'system' : 'inter'),
    mode: s.mode ?? 'system',
    mobile: s.mobile ?? 'native',
    css: s.css ?? defaultCssPath(p, kind),
    wire: true,
    install: p.hasPkg,
    agents: existsSync(join(p.cwd, 'AGENTS.md')) || existsSync(join(p.cwd, 'CLAUDE.md')),
    mcp: 'none',
    ...given,
  };
}

/* ------------------------------------------------------------------ questions */

/** The font pairings, by id. */
export const FONTS = Object.keys(FONT_PAIRINGS).filter((id) => isKey(FONT_PAIRINGS, id));

/** One line per surface: a new surface without one is a type error. */
const SURFACE_HINTS: Record<Surface, { label: string; hint: string }> = {
  flat: { label: 'Flat', hint: 'solid fills, hairline borders' },
  outline: { label: 'Outline', hint: 'transparent fills, strong borders' },
  gradient: { label: 'Gradient', hint: 'soft colour gradients' },
  glass: { label: 'Glass', hint: 'translucent, blurred backdrop' },
  neumorphic: { label: 'Neumorphic', hint: 'soft extruded shadows' },
};
const SURFACE_CHOICES: Choice<Surface>[] = SURFACES.map((value) => ({ value, ...SURFACE_HINTS[value] }));

/** A number inside a parameter's range, or why not. */
const validParam = (kind: keyof typeof FLAG_CONTROLS, v: string) => {
  const c = FLAG_CONTROLS[kind];
  const n = Number(v);
  return v.trim() !== '' && Number.isFinite(n) && n >= c.min && n <= c.max ? undefined : `Enter a number from ${c.min} to ${c.max}.`;
};

/** A numeric flag, including the old preset names. */
export function tunableFlag(kind: keyof typeof FLAG_CONTROLS, v: string): number | undefined {
  if (validParam(kind, v) === undefined) return Number(v);
  if (kind === 'radius' && isKey(RADIUS_ALIASES, v)) return RADIUS_ALIASES[v].base;
  if (kind === 'density' && isKey(DENSITY_PRESETS, v)) return DENSITY_PRESETS[v];
  if (kind === 'motion' && isKey(MOTION_SCALE, v)) return MOTION_SCALE[v];
  return undefined;
}

export const validSeed = (v: string) => {
  try { parseColor(v); return undefined; } catch { return 'Enter a colour such as #7c5cff, rgb(124 92 255) or oklch(0.62 0.21 285).'; }
};

/** Ask every question not already answered by a flag. `blocked` says why the theme CSS cannot go to a path. */
export async function ask(p: Project, given: Partial<InitOptions>, prompt: Prompter, blocked: (css: string) => string | undefined): Promise<InitOptions> {
  const kind = given.kind ?? await prompt.select('Which framework does this project use?',
    Object.keys(KINDS).filter(isKind).map((k) => ({ value: k, label: KINDS[k].label, hint: k === p.kind && p.hasPkg ? 'detected' : undefined })), p.kind);
  const d = defaultOptions(p, { ...given, kind });
  // The project already has a theme config: colour, surface, corners, density and fonts come from it, so they are not asked.
  const keep = !!p.themeFile;
  const seed = given.seed ?? (keep ? d.seed : await prompt.text('Brand colour (hex, rgb(), hsl() or oklch())', { default: d.seed, validate: validSeed }));
  const surface = given.surface ?? (keep ? d.surface : await prompt.select('Surface style', SURFACE_CHOICES, d.surface));
  const radius = given.radius ?? (keep ? d.radius : Number(await prompt.text(`Corner radius in pixels (${FLAG_CONTROLS.radius.min} square to ${FLAG_CONTROLS.radius.max} very round)`, { default: String(d.radius), validate: (v) => validParam('radius', v) })));
  const density = given.density ?? (keep ? d.density : Number(await prompt.text(`Density (${FLAG_CONTROLS.density.default} as designed, ${FLAG_CONTROLS.density.min} tight to ${FLAG_CONTROLS.density.max} airy)`, { default: String(d.density), validate: (v) => validParam('density', v) })));
  const font = given.font ?? (keep ? d.font : await prompt.select('Fonts', FONTS.map((id) => ({ value: id, label: FONT_PAIRINGS[id].label, hint: FONT_PAIRINGS[id].description })), d.font));
  const mode = given.mode ?? await prompt.select('Default colour mode', [
    { value: 'system', label: 'Follow the system', hint: 'light or dark from the OS' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' },
  ] satisfies Choice<InitOptions['mode']>[], d.mode);
  const mobile = given.mobile ?? await prompt.select('On phones', [
    { value: 'native', label: 'Native feel', hint: 'bottom sheets, swipe actions, tab bar' },
    { value: 'web', label: 'Responsive web', hint: 'same components, web layout' },
  ] satisfies Choice<InitOptions['mobile']>[], d.mobile);
  const css = given.css ?? slashes(await prompt.text('Where should the theme CSS go?', { default: d.css, validate: (file) => { const why = blocked(slashes(file)); return why && `${why} Enter another path.`; } }));
  const wire = given.wire ?? await prompt.confirm('Add the imports and no-flash script to your app files?', d.wire);
  const install = given.install ?? (p.hasPkg ? await prompt.confirm(`Install the packages with ${p.pm}?`, d.install) : false);
  const agents = given.agents ?? await prompt.confirm('Add Prismora notes to AGENTS.md for AI coding agents?', d.agents);
  const mcp = given.mcp ?? await prompt.select('Set up the Prismora MCP server for', [
    { value: 'none', label: 'Skip' }, { value: 'claude', label: 'Claude Code', hint: '.mcp.json' },
    { value: 'cursor', label: 'Cursor', hint: '.cursor/mcp.json' }, { value: 'vscode', label: 'VS Code', hint: '.vscode/mcp.json' },
  ] satisfies Choice<InitOptions['mcp']>[], d.mcp);
  return { ...d, kind, seed, surface, radius, density, font, mode, mobile, css, wire, install, agents, mcp };
}

/* ------------------------------------------------------------------ packages and theme */

export function packagesFor(o: InitOptions) {
  // icons: named icons (icon-start="…", <pm-icon name>) are registered from @prismora/icons; unused ones are tree-shaken.
  // One package (since 0.7) has the elements, the CSS, the theme and every framework's wrapper (k.wrapper is its subpath).
  return ['@prismora/elements', '@prismora/icons', ...(o.font !== 'system' ? ['@prismora/fonts'] : [])];
}

export function themeConfig(o: InitOptions): ThemeConfig {
  return {
    name: 'app', seed: o.seed, surface: o.surface, radius: o.radius, density: o.density,
    ...(o.font !== 'system' ? { typography: { font: o.font } } : {}),
    ...o.theme,
  };
}

/** A theme config as the text of `file`: TypeScript, JavaScript or JSON, by its name. */
export function themeSource(config: ThemeConfig, file: string): string {
  const json = JSON.stringify(config, null, 2);
  if (file.endsWith('.json')) return `${json}\n`;
  const type = /\.[cm]?ts$/.test(file) ? '' : "/** @type {import('@prismora/elements/theme').ThemeConfig} */\n";
  return `import { defineTheme } from '@prismora/elements/theme';\n\n${type}export default defineTheme(${json});\n`;
}

/**
 * The theme CSS that init writes to `file`. Built from the project's own theme config (`existing`), it replaces the CSS
 * that was generated before. Built from the answers, it replaces nothing: a theme that is there came from somewhere else.
 */
export const themeCss = (file: string, existing: ThemeConfig | undefined, config = existing): Output =>
  ({ file, content: config ? buildThemeCss(config) : '', generated: !!existing, option: '--css <file>' });

/* ------------------------------------------------------------------ apply */

export function apply(p: Project, changes: Change[]) {
  for (const c of changes) if (c.type !== 'manual') put(resolve(p.cwd, c.file), c.content, c.backup && resolve(p.cwd, c.backup));
}

/** Run the package manager. Its output goes to stderr, so stdout stays clean for `--json`. */
export function install(p: Project, packages: string[], dev = false) {
  const [cmd = '', ...args] = (dev ? devInstallCommand(p.pm) : installCommand(p.pm)).split(' ');
  const r = spawnSync(cmd, [...args, ...(p.rootFlag ? [p.rootFlag] : []), ...packages], { cwd: p.cwd, stdio: ['inherit', 2, 2], shell: process.platform === 'win32' });
  return r.status === 0;
}
