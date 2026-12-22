/**
 * `prismora init`: detect the project, ask a few questions (or take flags), then show and apply a plan of file changes:
 * theme config + CSS, `prismora.json`, imports in the app's entry file, the no-flash script in <head>, optional
 * AGENTS.md notes and MCP server config. Every edit is idempotent and skipped when Prismora is already wired in.
 */
import { withoutComments } from '../../../tools/css-rules';
import { rel } from './html';
import { fyrqoSetup } from './fyrqo';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import * as nodeModule from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { parseColor } from '@prismora/elements/color';
import { SITE_URL } from '@prismora/elements/version';
import { isKey, isRecord } from '@prismora/elements/utils/validate';
import { DEFAULT_THEME, MODES, MOTION_SCALE, STYLE_CONTROLS, SURFACES, buildThemeCss, noFlashScript, type ModePreference, type ParamId, type Surface, type ThemeConfig } from '@prismora/elements/theme';
import type { Framework } from '@prismora/elements/catalog';
import { FONT_PAIRINGS, RADIUS_ALIASES, DENSITY_PRESETS } from '@prismora/elements/tokens';
import { type Choice, Prompter } from './prompt';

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
  pages?: string;
  font?: string;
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
  /** prismora.json from an earlier init ({} when there is none or it cannot be read). */
  settings: Settings;
  /** prismora.json as written, keys the CLI does not know included: what is written back, with the new settings. */
  settingsJson: Record<string, unknown>;
  /** Theme config already in the project (path relative to cwd). */
  themeFile?: string | undefined;
  /** Set when cwd is a workspace root: folders of the workspace's apps that use a known framework. */
  workspace?: { apps: string[] } | undefined;
  /** Flag the package manager needs to add packages at a workspace root (pnpm -w, yarn 1 -W). */
  rootFlag?: string | undefined;
}

/** A JSON file as data to check, or undefined when it is missing or not JSON. */
const readJson = (file: string): unknown => {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return undefined; }
};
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

/** prismora.json as the CLI reads it: the settings it knows, each of its type (anything else is not a setting). */
export function settingsOf(json: unknown): Settings {
  const out: Settings = {};
  if (!isRecord(json)) return out;
  for (const key of ['$schema', 'framework', 'theme', 'css', 'pages', 'font'] as const) {
    const value = json[key];
    if (typeof value === 'string') out[key] = value;
  }
  if (typeof json['version'] === 'number') out.version = json['version'];
  const mode = MODES.find((m) => m === json['mode']);
  if (mode) out.mode = mode;
  const mobile = (['native', 'web'] as const).find((m) => m === json['mobile']);
  if (mobile) out.mobile = mobile;
  return out;
}
const kindOf = (deps: Record<string, string>): Kind | undefined =>
  DETECT_ORDER.find((k) => [KINDS[k].dep!, ...(KINDS[k].also ?? [])].some((d) => d in deps));

/** Folders up from `cwd` (nearest first), at most 8 levels: lockfiles and workspace files live at the repository root. */
function ancestors(cwd: string) {
  const dirs = [resolve(cwd)];
  while (dirs.length < 8) {
    const up = dirname(dirs.at(-1)!);
    if (up === dirs.at(-1)) break;
    dirs.push(up);
  }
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
  return [...readFileSync(yaml, 'utf8').matchAll(/^\s*-\s*['"]?([^'"#\n]+?)['"]?\s*$/gm)].map((m) => m[1]!);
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

export function detectProject(cwd: string): Project {
  const pkgPath = join(cwd, 'package.json');
  const hasPkg = existsSync(pkgPath);
  let pkg: unknown = {};
  if (hasPkg) {
    try { pkg = JSON.parse(readFileSync(pkgPath, 'utf8')); } catch (e) {
      throw new Error(`package.json is not valid JSON (${e instanceof Error ? e.message : e}). Fix it, then run the command again.`);
    }
  }
  const deps = depsOf(pkg);
  const has = (f: string) => existsSync(join(cwd, f));
  const pm = detectPm(cwd);
  const globs = hasPkg ? workspaceGlobs(cwd, pkg) : undefined;
  const saved = readJson(join(cwd, 'prismora.json'));
  const settings = settingsOf(saved);
  const yarn1 = pm === 'yarn' && has('yarn.lock') && /yarn lockfile v1/.test(readFileSync(join(cwd, 'yarn.lock'), 'utf8').slice(0, 200));
  return {
    cwd, kind: kindOf(deps) ?? 'html', pm, hasPkg, ts: has('tsconfig.json') || 'typescript' in deps, deps,
    settings,
    ...(isRecord(pkg) && isRecord(pkg['imports']) ? { packageImports: pkg['imports'] } : {}),
    settingsJson: isRecord(saved) ? saved : {},
    themeFile: settings.theme && has(settings.theme) ? settings.theme : CONFIG_FILES.find(has),
    ...(globs ? { workspace: { apps: workspaceApps(cwd, globs) }, rootFlag: pm === 'pnpm' ? '-w' : yarn1 ? '-W' : undefined } : {}),
  };
}

/** A TypeScript theme config can be read back by this runtime (Bun, or Node 22.13+ with type stripping). */
export const canReadTs = () => !!(globalThis as { Bun?: unknown }).Bun || typeof (nodeModule as { stripTypeScriptTypes?: unknown }).stripTypeScriptTypes === 'function';

export const installCommand = (pm: PackageManager) => ({ bun: 'bun add', pnpm: 'pnpm add', yarn: 'yarn add', npm: 'npm install' })[pm];
export const devInstallCommand = (pm: PackageManager) => ({ bun: 'bun add -d', pnpm: 'pnpm add -D', yarn: 'yarn add -D', npm: 'npm install -D' })[pm];
/** How to run a locally installed bin, e.g. `npx prismora theme build`. */
export const runCommand = (pm: PackageManager) => ({ bun: 'bunx', pnpm: 'pnpm exec', yarn: 'yarn', npm: 'npx' })[pm];
/** Installed as a dev dependency so `prismora theme build` and `prismora add` work in the project (and in its scripts). */
export const CLI_PACKAGE = '@prismora/cli';

export interface InitOptions {
  kind: Kind;
  seed: string;
  surface: Surface;
  /** The base corner radius in pixels (`radius` of the theme config). */
  radius: number;
  /** Padding inside components and control heights, 1 as designed. */
  density: number;
  font: string;
  mode: ModePreference;
  mobile: 'native' | 'web';
  css: string;
  wire: boolean;
  install: boolean;
  agents: boolean;
  mcp: 'none' | 'claude' | 'cursor' | 'vscode';
}

export type Change =
  | { type: 'create' | 'edit'; file: string; content: string; summary: string }
  | { type: 'manual'; summary: string; code?: string | undefined };

/* ------------------------------------------------------------------ defaults */

const first = (cwd: string, files: string[]) => files.find((f) => existsSync(join(cwd, f)));

function nuxtBase(cwd: string) {
  return existsSync(join(cwd, 'app/app.vue')) || existsSync(join(cwd, 'app/pages')) ? 'app' : '.';
}
function nextAppDir(cwd: string) {
  return first(cwd, ['src/app', 'app']);
}
/** Pages Router folder, when the project has no app/ folder. */
export function nextPagesDir(cwd: string) {
  return nextAppDir(cwd) ? undefined : first(cwd, ['src/pages', 'pages']);
}

/** A plain-HTML project built by a bundler (Vite vanilla, Parcel): wired through its entry module, not the standalone build. */
const hasBundler = (p: Project) => ['vite', 'parcel'].some((d) => d in p.deps);

export function defaultCssPath(p: Project, kind: Kind) {
  const src = existsSync(join(p.cwd, 'src')) ? 'src' : '.';
  switch (kind) {
    case 'next': return join(nextAppDir(p.cwd) ?? (nextPagesDir(p.cwd) ? (src === 'src' ? 'src/styles' : 'styles') : src), 'prismora.theme.css');
    case 'react-router': return 'app/prismora.theme.css';
    case 'nuxt': return join(nuxtBase(p.cwd), 'assets/css/prismora.theme.css');
    case 'html': return hasBundler(p) ? join(src, 'prismora.theme.css') : 'prismora.theme.css';
    default: return join(src, 'prismora.theme.css');
  }
}

/** The theme a new project starts from is the system's own default (it sets all four). */
const THEME = DEFAULT_THEME as ThemeConfig & { seed: string; surface: Surface };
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
    seed: THEME.seed, surface: THEME.surface, radius: FLAG_CONTROLS.radius.default, density: FLAG_CONTROLS.density.default,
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

/** Ask every question not already answered by a flag. */
export async function ask(p: Project, given: Partial<InitOptions>, prompt: Prompter): Promise<InitOptions> {
  const kind = given.kind ?? await prompt.select('Which framework does this project use?',
    (Object.keys(KINDS) as Kind[]).map((k) => ({ value: k, label: KINDS[k].label, hint: k === p.kind && p.hasPkg ? 'detected' : undefined })), p.kind);
  const d = defaultOptions(p, { ...given, kind });
  // The project already has a theme config: colour, surface, corners and density come from it, so they are not asked.
  const keep = !!p.themeFile;
  const seed = given.seed ?? (keep ? d.seed : await prompt.text('Brand colour (hex, rgb(), hsl() or oklch())', { default: d.seed, validate: validSeed }));
  const surface = given.surface ?? (keep ? d.surface : await prompt.select('Surface style', SURFACE_CHOICES, d.surface));
  const radius = given.radius ?? (keep ? d.radius : Number(await prompt.text(`Corner radius in pixels (${FLAG_CONTROLS.radius.min} square to ${FLAG_CONTROLS.radius.max} very round)`, { default: String(d.radius), validate: (v) => validParam('radius', v) })));
  const density = given.density ?? (keep ? d.density : Number(await prompt.text(`Density (${FLAG_CONTROLS.density.default} as designed, ${FLAG_CONTROLS.density.min} tight to ${FLAG_CONTROLS.density.max} airy)`, { default: String(d.density), validate: (v) => validParam('density', v) })));
  const font = given.font ?? await prompt.select('Fonts', Object.entries(FONT_PAIRINGS).map(([id, f]) => ({ value: id, label: f.label, hint: f.description })), d.font);
  const mode = given.mode ?? await prompt.select('Default colour mode', [
    { value: 'system', label: 'Follow the system', hint: 'light or dark from the OS' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' },
  ] satisfies Choice<InitOptions['mode']>[], d.mode);
  const mobile = given.mobile ?? await prompt.select('On phones', [
    { value: 'native', label: 'Native feel', hint: 'bottom sheets, swipe actions, tab bar' },
    { value: 'web', label: 'Responsive web', hint: 'same components, web layout' },
  ] as Choice<InitOptions['mobile']>[], d.mobile);
  const css = given.css ?? await prompt.text('Where should the theme CSS go?', { default: d.css });
  const wire = given.wire ?? await prompt.confirm('Add the imports and no-flash script to your app files?', d.wire);
  const install = given.install ?? (p.hasPkg ? await prompt.confirm(`Install the packages with ${p.pm}?`, d.install) : false);
  const agents = given.agents ?? await prompt.confirm('Add Prismora notes to AGENTS.md for AI coding agents?', d.agents);
  const mcp = given.mcp ?? await prompt.select('Set up the Prismora MCP server for', [
    { value: 'none', label: 'Skip' }, { value: 'claude', label: 'Claude Code', hint: '.mcp.json' },
    { value: 'cursor', label: 'Cursor', hint: '.cursor/mcp.json' }, { value: 'vscode', label: 'VS Code', hint: '.vscode/mcp.json' },
  ] as Choice<InitOptions['mcp']>[], d.mcp);
  return { kind, seed, surface, radius, density, font, mode, mobile, css, wire, install, agents, mcp };
}

/* ------------------------------------------------------------------ plan */

export function packagesFor(o: InitOptions) {
  // icons: named icons (icon-start="…", <pm-icon name>) are registered from @prismora/icons; unused ones are tree-shaken.
  // One package (since 0.7) has the elements, the CSS, the theme and every framework's wrapper (k.wrapper is its subpath).
  return ['@prismora/elements', '@prismora/icons', ...(o.font !== 'system' ? ['@prismora/fonts'] : [])];
}

export function themeConfig(o: InitOptions): ThemeConfig {
  return {
    name: 'app', seed: o.seed, surface: o.surface, radius: o.radius, density: o.density,
    ...(o.font !== 'system' ? { typography: { font: o.font } } : {}),
  };
}

export const themeSource = (config: ThemeConfig, ts = true) =>
  `import { defineTheme } from '@prismora/elements/theme';\n\n${ts ? '' : '/** @type {import(\'@prismora/elements/theme\').ThemeConfig} */\n'}export default defineTheme(${JSON.stringify(config, null, 2)});\n`;

const MARK = '@prismora/elements/css';
// Only a plain, unconditional default token import can be replaced by a
// generated palette. Preserve comments, media conditions and all app rules.
function withoutDefaultTokens(css: string) {
  const visible = withoutComments(css, true);
  return css.replace(/^[ \t]*@import\s+(?:url\(\s*(['"])@prismora\/elements\/css\/theme\.css\1\s*\)|(['"])@prismora\/elements\/css\/theme\.css\2)\s*;[ \t]*(?:\r?\n|$)/gm,
    (line, _url, _quote, offset: number) => visible.slice(offset, offset + line.length) === line ? '' : line);
}

function fyrqoPaths(p: Project) {
  const config = join(p.cwd, 'fyrqo.config.ts');
  return fyrqoSetup(lstatSync(config, { throwIfNoEntry: false })?.isFile() ? readFileSync(config, 'utf8') : 'export default {}', '');
}

/** Recognise the standalone palette without loading the project's configuration. */
export function usesDefaultTokens(p: Project, kind: Kind): boolean {
  const files = kind === 'fyrqo' ? [fyrqoPaths(p).appCss] : ['src/app.css', 'src/styles.css', 'src/index.css', 'app.css'];
  return files.some((file) => {
    if (!file) return false;
    const path = join(p.cwd, file);
    if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) return false;
    const css = readFileSync(path, 'utf8');
    return withoutDefaultTokens(css) !== css;
  });
}

/** A file that loads Prismora's CSS already: by its import path, or by the package name it had before 0.7 (@prismora/css). */
const wired = (text: string) => /@prismora\/(?:elements\/)?css\b/.test(text);
/** A file that imports elements already (not only the CSS or the theme, which are subpaths of the same package). */
const loadsElements = (text: string) => /@prismora\/elements(?!\/(?:css|theme|tokens|color|motion)\b)/.test(text);
const NOFLASH_HTML = `<script data-prismora>${noFlashScript}</script>`;

/** Attributes for <html>: forced mode and the native phone layout. */
const htmlAttrs = (o: InitOptions) => [o.mode !== 'system' ? `data-mode="${o.mode}"` : '', o.mobile === 'native' ? 'mobile' : ''].filter(Boolean);

/** Prepend import lines to a JS/TS module (after a leading directive such as 'use client'). */
function addImports(src: string, lines: string[]) {
  const todo = lines.filter((l) => !src.includes(l));
  if (!todo.length) return src;
  const m = src.match(/^(\s*(['"])use (client|server|strict)\2;?\s*\n)/);
  return m ? `${m[1]}${todo.join('\n')}\n${src.slice(m[1]!.length)}` : `${todo.join('\n')}\n${src}`;
}

/** Add lines to the instance <script> of a .svelte file (creating it if needed). */
function addSvelteImports(src: string, lines: string[]) {
  const todo = lines.filter((l) => !src.includes(l));
  if (!todo.length) return src;
  const re = /<script(?![^>]*\b(context=["']module["']|module\b))[^>]*>\n?/;
  const m = src.match(re);
  if (!m) return `<script>\n${todo.map((l) => `  ${l}`).join('\n')}\n</script>\n\n${src}`;
  const at = m.index! + m[0].length;
  return `${src.slice(0, at)}${todo.map((l) => `  ${l}`).join('\n')}\n${src.slice(at)}`;
}

/** Insert the no-flash script and <html> attributes into an HTML document (index.html, app.html). */
function patchHtml(src: string, o: InitOptions, extraHead: string[] = []) {
  let out = src;
  const head = [...(out.includes('data-prismora') ? [] : [NOFLASH_HTML]), ...extraHead.filter((l) => !out.includes(l))];
  if (head.length) {
    // After <meta charset> when there is one (it must stay within the first 1024 bytes), else right after <head>.
    const anchor = /<meta\s+charset=[^>]*>/i.test(out) ? /<meta\s+charset=[^>]*>/i : /<head[^>]*>/i;
    if (!anchor.test(out)) return undefined;
    out = out.replace(anchor, (h) => `${h}\n    ${head.join('\n    ')}`);
  }
  for (const a of htmlAttrs(o)) {
    const name = a.split('=')[0]!;
    out = out.replace(/<html\b([^>]*)>/i, (all, attrs: string) => (new RegExp(`\\s${name}(=|\\s|$)`).test(attrs) ? all : `<html${attrs} ${a}>`));
  }
  return out === src ? undefined : out;
}

/**
 * The changes init would make. `existing` is the project's own theme config, loaded by the caller when `p.themeFile`
 * is set: the CSS is then built from it (never from the init defaults). When it could not be loaded, pass nothing and
 * the theme CSS is left as it is.
 */
export function plan(p: Project, o: InitOptions, existing?: ThemeConfig): Change[] {
  const changes: Change[] = [];
  // Files are patched as LF text and written back with the line endings they had (CRLF on Windows checkouts).
  const crlf = new Set<string>();
  const read = (f: string) => {
    const text = readFileSync(join(p.cwd, f), 'utf8');
    if (!text.includes('\r\n')) return text;
    crlf.add(f);
    return text.replaceAll('\r\n', '\n');
  };
  const edit = (file: string, next: string | undefined, summary: string) => {
    if (next !== undefined && next !== read(file)) changes.push({ type: 'edit', file, content: crlf.has(file) ? next.replaceAll('\n', '\r\n') : next, summary });
  };
  const create = (file: string, content: string, summary: string) => {
    if (!existsSync(join(p.cwd, file))) changes.push({ type: 'create', file, content, summary });
  };
  const manual = (summary: string, code?: string) => changes.push({ type: 'manual', summary, code });

  // A .ts config is only written when this runtime can read it back (theme build, doctor); older Node gets .mjs.
  const configFile = p.ts && canReadTs() ? 'prismora.theme.ts' : 'prismora.theme.mjs';
  const cssExists = existsSync(join(p.cwd, o.css));
  if (p.themeFile) {
    if (existing) {
      const css = buildThemeCss(existing);
      if (!cssExists) changes.push({ type: 'create', file: o.css, content: css, summary: `theme CSS built from ${p.themeFile}` });
      else edit(o.css, css, `theme CSS rebuilt from ${p.themeFile}`);
      manual(`Kept your ${p.themeFile}: the theme CSS comes from it.`);
    } else {
      manual(`Kept your ${p.themeFile}, but it could not be read here, so ${o.css} was left alone. Run prismora theme build to check it.`);
    }
  } else {
    const config = themeConfig(o);
    changes.push({ type: 'create', file: configFile, content: themeSource(config, configFile.endsWith('.ts')), summary: 'theme config (edit it, then run prismora theme build)' });
    changes.push({ type: cssExists ? 'edit' : 'create', file: o.css, content: buildThemeCss(config), summary: 'generated theme CSS' });
  }
  const existingConfig = p.themeFile;

  const settings: Settings = {
    $schema: `${SITE_URL}/schema/prismora.json`, version: SETTINGS_VERSION, framework: o.kind, theme: existingConfig ?? configFile, css: o.css,
    pages: p.settings.framework === o.kind && p.settings.pages ? p.settings.pages : defaultPagesDir(p, o.kind), font: o.font, mode: o.mode, mobile: o.mobile,
  };
  if (existsSync(join(p.cwd, 'prismora.json'))) edit('prismora.json', `${JSON.stringify({ ...p.settingsJson, ...settings }, null, 2)}\n`, 'project settings for prismora add');
  else create('prismora.json', `${JSON.stringify(settings, null, 2)}\n`, 'project settings for prismora add');

  // If the config was unreadable, an existing stylesheet may contain only overrides.
  const generated = !p.themeFile || !!existing;
  const sheets = generated
    ? { foundation: 'foundation-core.css', full: 'core.css' }
    : { foundation: 'foundation.css', full: 'prismora.css' };
  if (!generated && !cssExists) manual('Fix the theme config, then run init again to add the styles.');
  else if (o.wire) wire(p, o, { read, edit, create, manual }, sheets);
  else manual(`Load ${MARK}/${sheets.foundation} and your theme CSS, and inline noFlashScript from @prismora/elements/theme in <head>.`);

  if (o.agents) {
    const file = existsSync(join(p.cwd, 'AGENTS.md')) || !existsSync(join(p.cwd, 'CLAUDE.md')) ? 'AGENTS.md' : 'CLAUDE.md';
    const cur = existsSync(join(p.cwd, file)) ? read(file) : '';
    const marked = /<!-- prismora -->[\s\S]*?<!-- \/prismora -->\n?/;
    const legacy = /<!-- prismora -->\n## UI: Prismora design system\n\n- Use Prismora components .*\n- Never hard-code .*\n(?:- Trace registrations .*\n)?- API reference: .*\n- Start screens from a template: .*\n?/;
    if (marked.test(cur) || legacy.test(cur)) {
      edit(file, cur.replace(marked.test(cur) ? marked : legacy, () => agentsNotes(o, existingConfig ?? configFile)), 'refresh the managed Prismora notes');
    } else if (!cur.includes('<!-- prismora -->')) {
      const next = `${cur}${cur && !cur.endsWith('\n') ? '\n' : ''}${cur ? '\n' : ''}${agentsNotes(o, existingConfig ?? configFile)}`;
      changes.push({ type: cur ? 'edit' : 'create', file, content: next, summary: 'notes for AI coding agents' });
    }
  }
  if (o.mcp !== 'none') mcpChange(p, o.mcp, changes);
  return changes;
}

function defaultPagesDir(p: Project, kind: Kind) {
  switch (kind) {
    case 'next': return nextAppDir(p.cwd) ?? nextPagesDir(p.cwd) ?? 'app';
    case 'react-router': return 'app/routes';
    case 'tanstack-start': case 'solid-start': case 'qwik': return 'src/routes';
    case 'lit': return '.';
    case 'nuxt': return join(nuxtBase(p.cwd), 'pages');
    case 'fyrqo': {
      const { layout } = fyrqoPaths(p);
      return layout ? dirname(layout) : 'src/routes';
    }
    case 'sveltekit': return 'src/routes';
    case 'astro': return 'src/pages';
    case 'angular': return 'src/app';
    case 'html': return '.';
    default: return existsSync(join(p.cwd, 'src')) ? 'src/pages' : 'pages';
  }
}

interface Ops {
  read: (f: string) => string;
  edit: (file: string, next: string | undefined, summary: string) => void;
  create: (file: string, content: string, summary: string) => void;
  manual: (summary: string, code?: string) => void;
}

/**
 * A JSX document (Next root layout, React Router root, TanStack root): the no-flash script first in <head>, and
 * suppressHydrationWarning plus the init attributes on <html> (the script sets attributes before hydration).
 * `head`/`html` name the components (<Head>/<Html> in Next's _document); `script` is the script element to insert.
 */
function patchJsxDocument(src: string, o: InitOptions, opts: { head?: string; html?: string; script?: string } = {}) {
  const head = opts.head ?? 'head';
  const html = opts.html ?? 'html';
  const tag = opts.script ?? '<script dangerouslySetInnerHTML={{ __html: noFlashScript }} />';
  let out = src;
  if (!out.includes('__html: noFlashScript') && !out.includes('{noFlashScript}')) {
    // Tags that start a line (so a `<head>` mentioned in a comment is not matched).
    const selfClosing = new RegExp(`^([ \\t]*)<${head}\\s*/>`, 'm');
    const open = new RegExp(`^([ \\t]*)<${head}(\\s[^>]*)?>`, 'm');
    if (selfClosing.test(out)) out = out.replace(selfClosing, (_, ws: string) => `${ws}<${head}>\n${ws}  ${tag}\n${ws}</${head}>`);
    else if (open.test(out)) out = out.replace(open, (h, ws: string) => `${h}\n${ws}  ${tag}`);
    else out = out.replace(/(\n?)(\s*)<body/, (_, nl: string, ws: string) => `${nl}${ws}<${head}>${tag}</${head}>${nl}${ws}<body`);
  }
  out = out.replace(new RegExp(`<${html}\\b([^>]*)>`), (all, attrs: string) => {
    const add = [/suppressHydrationWarning/.test(attrs) ? '' : 'suppressHydrationWarning',
      ...htmlAttrs(o).filter((a) => !attrs.includes(a.split('=')[0]!)).map((a) => (a === 'mobile' ? 'mobile=""' : a))].filter(Boolean);
    return add.length ? `<${html}${attrs} ${add.join(' ')}>` : all;
  });
  return out;
}

function wire(p: Project, o: InitOptions, { read, edit, create, manual }: Ops, sheets: { foundation: string; full: string }) {
  const ext = p.ts ? 'ts' : 'js';
  // Reserve the relative order before either sheet declares its first layer.
  const tailwind = 'tailwindcss' in p.deps;
  const layers = 'prismora.layers.css';
  if (tailwind) create(join(dirname(o.css), layers), '@layer theme, base, pm, components, utilities;\n', 'Tailwind reset, Prismora and utility layer order');
  const stylesheets = (theme: string) => [
    ...(tailwind ? [theme.replace(/[^/]+$/, layers)] : []),
    `${MARK}/${sheets.foundation}`,
    ...(o.font !== 'system' ? [`@prismora/fonts/pairing-${o.font}.css`] : []),
    theme,
  ];
  const cssImports = (fromFile: string) => stylesheets(rel(fromFile, o.css)).map((file) => `import '${file}';`);
  const viteHtml = () => {
    const f = first(p.cwd, ['index.html']);
    if (f) edit(f, patchHtml(read(f), o), 'no-flash theme script in <head>');
    else manual('Inline noFlashScript from @prismora/elements/theme at the top of <head> to avoid a flash of the wrong theme.');
  };
  const entry = (candidates: string[], extra: string[] = []) => {
    const f = first(p.cwd, candidates);
    if (!f) return manual(`Import the styles in your entry file (${candidates[0]}):`, [...cssImports(candidates[0]!), ...extra].join('\n'));
    if (wired(read(f))) return;
    edit(f, addImports(read(f), [...cssImports(f), ...extra]), 'Prismora styles');
  };
  const viteEntries = (names: string[]) => names.flatMap((n) => [`src/${n}.tsx`, `src/${n}.ts`, `src/${n}.jsx`, `src/${n}.js`]);

  switch (o.kind) {
    case 'react':
      entry(viteEntries(['main', 'index']));
      viteHtml();
      break;
    case 'solid':
      entry(viteEntries(['index', 'main']), [`import '@prismora/elements/define';`]);
      viteHtml();
      manual('Solid uses the elements directly (<pm-button>). For smaller bundles, replace @prismora/elements/define with one import per element, e.g. @prismora/elements/button.');
      break;
    case 'svelte':
      entry(viteEntries(['main']));
      viteHtml();
      break;
    case 'vue': {
      entry(viteEntries(['main']));
      viteHtml();
      const cfg = first(p.cwd, ['vite.config.ts', 'vite.config.mts', 'vite.config.js', 'vite.config.mjs']);
      const iso = `vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('pm-') } } })`;
      if (cfg && read(cfg).includes('vue()')) edit(cfg, read(cfg).replace('vue()', iso), 'treat <pm-*> as custom elements');
      else if (!cfg || !read(cfg).includes('isCustomElement')) manual('Tell Vue that <pm-*> tags are custom elements in your Vite config:', iso);
      break;
    }
    case 'next': {
      const dir = nextAppDir(p.cwd);
      const layout = dir && first(p.cwd, ['tsx', 'jsx', 'js'].map((e) => `${dir}/layout.${e}`));
      const pages = nextPagesDir(p.cwd);
      if (layout) {
        const src = read(layout);
        if (!wired(src)) edit(layout, patchJsxDocument(addImports(src, [...cssImports(layout), `import { noFlashScript } from '@prismora/elements/theme';`]), o), 'Prismora styles and no-flash script in the root layout');
      } else if (pages) {
        // Pages Router: global CSS may only be imported in _app; the no-flash script goes in _document's <Head>.
        const app = first(p.cwd, ['tsx', 'jsx', 'js'].map((e) => `${pages}/_app.${e}`));
        if (app) { if (!wired(read(app))) edit(app, addImports(read(app), cssImports(app)), 'Prismora styles (Pages Router)'); }
        else create(`${pages}/_app.${p.ts ? 'tsx' : 'jsx'}`, `${cssImports(`${pages}/_app.tsx`).join('\n')}\n${p.ts ? "import type { AppProps } from 'next/app';\n" : ''}\nexport default function App({ Component, pageProps }${p.ts ? ': AppProps' : ''}) {\n  return <Component {...pageProps} />;\n}\n`, 'Pages Router app with Prismora styles');
        const doc = first(p.cwd, ['tsx', 'jsx', 'js'].map((e) => `${pages}/_document.${e}`));
        const imp = `import { noFlashScript } from '@prismora/elements/theme';`;
        if (doc) { if (!read(doc).includes('noFlashScript')) edit(doc, patchJsxDocument(addImports(read(doc), [imp]), o, { head: 'Head', html: 'Html' }), 'no-flash theme script in _document'); }
        else create(`${pages}/_document.${p.ts ? 'tsx' : 'jsx'}`, patchJsxDocument(`import { Html, Head, Main, NextScript } from 'next/document';\n${imp}\n\nexport default function Document() {\n  return (\n    <Html lang="en">\n      <Head />\n      <body>\n        <Main />\n        <NextScript />\n      </body>\n    </Html>\n  );\n}\n`, o, { head: 'Head', html: 'Html' }), 'document with the no-flash theme script');
      } else {
        manual('Import the styles in your root layout (app/layout.tsx) and inline noFlashScript in <head>:', [...cssImports('app/layout.tsx'), `import { noFlashScript } from '@prismora/elements/theme';`, '<script dangerouslySetInnerHTML={{ __html: noFlashScript }} />'].join('\n'));
      }
      break;
    }
    case 'react-router': {
      // React Router 7 framework mode (and Remix): app/root.tsx renders the document in Layout.
      const root = first(p.cwd, ['app/root.tsx', 'app/root.jsx']);
      if (root) { if (!wired(read(root))) edit(root, patchJsxDocument(addImports(read(root), [...cssImports(root), `import { noFlashScript } from '@prismora/elements/theme';`]), o), 'Prismora styles and no-flash script in the root layout'); }
      else manual('Import the styles in app/root.tsx and inline noFlashScript first in <head>:', [...cssImports('app/root.tsx'), `import { noFlashScript } from '@prismora/elements/theme';`, '<script dangerouslySetInnerHTML={{ __html: noFlashScript }} />'].join('\n'));
      break;
    }
    case 'tanstack-start': {
      const root = first(p.cwd, ['src/routes/__root.tsx', 'app/routes/__root.tsx']);
      if (root) { if (!wired(read(root))) edit(root, patchJsxDocument(addImports(read(root), [...cssImports(root), `import { noFlashScript } from '@prismora/elements/theme';`]), o), 'Prismora styles and no-flash script in the root route'); }
      else manual('Import the styles in src/routes/__root.tsx and inline noFlashScript first in <head>:', [...cssImports('src/routes/__root.tsx'), `import { noFlashScript } from '@prismora/elements/theme';`].join('\n'));
      break;
    }
    case 'solid-start': {
      entry(['src/app.tsx', 'src/app.jsx']);
      // Elements register in the browser only: import them from the client entry, not from shared code.
      const client = first(p.cwd, ['src/entry-client.tsx', 'src/entry-client.jsx']);
      if (client && !loadsElements(read(client))) edit(client, addImports(read(client), [`import '@prismora/elements/define';`]), 'register the elements in the browser');
      const server = first(p.cwd, ['src/entry-server.tsx', 'src/entry-server.jsx']);
      if (server && !read(server).includes('noFlashScript')) {
        edit(server, patchJsxDocument(addImports(read(server), [`import { noFlashScript } from '@prismora/elements/theme';`]), o, { script: '<script innerHTML={noFlashScript} />' }).replace(/ suppressHydrationWarning/, ''), 'no-flash theme script in <head>');
      }
      manual('SolidStart: @prismora/elements/define registers every element; for smaller bundles import single elements (e.g. @prismora/elements/button) in entry-client.');
      break;
    }
    case 'qwik': {
      const root = first(p.cwd, ['src/root.tsx']);
      const core = '@qwik.dev/core' in p.deps ? '@qwik.dev/core' : '@builder.io/qwik';
      if (root && !wired(read(root))) {
        let src = addImports(read(root), [...cssImports(root), `import { noFlashScript } from '@prismora/elements/theme';`, `import { useVisibleTask$ } from '${core}';`]);
        src = patchJsxDocument(src, o, { script: '<script dangerouslySetInnerHTML={noFlashScript} />' }).replace(/ suppressHydrationWarning/, '');
        // Elements register in the browser once the document is ready.
        src = src.replace(/(export default component\$\(\(\) => \{\n)/, `$1  // Custom elements must register in the browser; this loads them once the document is ready.\n  // eslint-disable-next-line qwik/no-use-visible-task\n  useVisibleTask$(() => { import('@prismora/elements/define'); }, { strategy: 'document-ready' });\n`);
        edit(root, src, 'Prismora styles, no-flash script and elements');
      } else if (!root) manual('Import the styles in src/root.tsx, inline noFlashScript in <head>, and import @prismora/elements/define in a useVisibleTask$.');
      // Qwik renders <html> itself: its attributes come from containerAttributes in src/entry.ssr.tsx.
      if (htmlAttrs(o).length) manual('Qwik: add these to containerAttributes in src/entry.ssr.tsx:', htmlAttrs(o).map((a) => (a === 'mobile' ? `mobile: ''` : `'data-mode': '${o.mode}'`)).join(', '));
      break;
    }
    case 'preact':
      entry(viteEntries(['main', 'index']));
      viteHtml();
      break;
    case 'lit':
      entry(viteEntries(['main', 'index', 'my-element']), [`import '@prismora/elements/define';`]);
      viteHtml();
      manual('Lit: Prismora elements bring their own styles and read the theme tokens, so they work inside your components. Utility classes (pm-stack, pm-cluster) apply in the light DOM only.');
      break;
    case 'nuxt': {
      const cfg = first(p.cwd, ['nuxt.config.ts', 'nuxt.config.js', 'nuxt.config.mjs']);
      const base = nuxtBase(p.cwd);
      const alias = `~/${relative(base, o.css).replaceAll('\\', '/')}`;
      const block = [
        `  css: [${stylesheets(alias).map((file) => `'${file}'`).join(', ')}],`,
        `  vue: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('pm-') } },`,
        `  app: { head: { ${htmlAttrs(o).length ? `htmlAttrs: { ${htmlAttrs(o).map((a) => (a === 'mobile' ? `mobile: ''` : `'data-mode': '${o.mode}'`)).join(', ')} }, ` : ''}script: [{ innerHTML: noFlashScript, tagPosition: 'head' }] } },`,
      ];
      const src = cfg ? read(cfg) : '';
      if (cfg && !wired(src) && /defineNuxtConfig\(\{/.test(src) && !/['"]?\b(css|vue|app)['"]?\s*[:},]|\.\.\./.test(src)) {
        edit(cfg, addImports(src, [`import { noFlashScript } from '@prismora/elements/theme';`]).replace(/defineNuxtConfig\(\{\n?/, (m) => `${m.endsWith('\n') ? m : `${m}\n`}${block.join('\n')}\n`), 'styles, custom elements and no-flash script');
      } else if (!wired(src)) {
        manual(`Merge into ${cfg ?? 'nuxt.config.ts'} (import { noFlashScript } from '@prismora/elements/theme'):`, block.join('\n'));
      }
      break;
    }
    case 'sveltekit': {
      const layout = 'src/routes/+layout.svelte';
      const lines = cssImports(layout);
      if (existsSync(join(p.cwd, layout))) { if (!wired(read(layout))) edit(layout, addSvelteImports(read(layout), lines), 'Prismora styles'); }
      else create(layout, `<script${p.ts ? ' lang="ts"' : ''}>\n${lines.map((l) => `  ${l}`).join('\n')}\n\n  let { children } = $props();\n</script>\n\n{@render children()}\n`, 'root layout with Prismora styles');
      const app = first(p.cwd, ['src/app.html']);
      if (app) edit(app, patchHtml(read(app), o), 'no-flash theme script in <head>');
      break;
    }
    case 'fyrqo': {
      // Styles in the root layout, the no-flash script in fyrqo.config.ts (app.head), the elements in the islands.
      if (p.hasPkg) {
        const raw = read('package.json');
        const pkg = JSON.parse(raw) as { scripts?: Record<string, string> };
        const scripts = pkg.scripts;
        let changed = false;
        for (const cmd of ['dev', 'build']) {
          if (!scripts || scripts[cmd] !== 'fyrqo ' + cmd) continue;
          scripts[cmd] = 'prismora theme build && ' + scripts[cmd];
          changed = true;
        }
        if (changed) edit('package.json', JSON.stringify(pkg, null, raw.match(/\n([ \t]+)"/)?.[1] ?? 2) + '\n', 'build the theme before Fyrqo starts');
      }
      const script = '<script id="pm-no-flash" data-prismora>${noFlashScript}</script>';
      const config = first(p.cwd, ['fyrqo.config.ts']);
      const src = config ? read(config) : '';
      const { layout, appCss, next } = fyrqoSetup(config ? src : 'export default {}', script);
      if (layout) {
        const lines = cssImports(layout);
        const exists = existsSync(join(p.cwd, layout));
        // Fyrqo automatically includes app.css before the layout styles. Only
        // remove its token import when this plan actually wires a full theme.
        if (appCss && appCss !== o.css && sheets.foundation === 'foundation-core.css' && (!exists || !wired(read(layout))) &&
            lstatSync(join(p.cwd, appCss), { throwIfNoEntry: false })?.isFile()) {
          edit(appCss, withoutDefaultTokens(read(appCss)), 'replace the default tokens with the generated palette');
        }
        if (exists) {
          if (!wired(read(layout))) edit(layout, addImports(read(layout), lines), 'Prismora styles');
        } else create(layout, `${lines.join('\n')}\nimport type { ParentProps } from 'fyrqo';\n\nexport default function Layout(props: ParentProps) {\n  return <>{props.children}</>;\n}\n`, 'root layout with Prismora styles');
      } else manual('Import the foundation and generated theme CSS in your root layout.', o.css);
      if (config && !src.includes('noFlashScript')) {
        const seeded = next && /^#[a-f0-9]{6}$/i.test(o.seed)
          ? next.replace('<meta name="theme-color" content="#FF6A00">', `<meta name="theme-color" content="${o.seed}">`) : next;
        if (next && seeded) edit(config, addImports(seeded, [`import { noFlashScript } from '@prismora/elements/theme';`]),
          next.includes("'trusted-types': ['fyrqo', 'lit-html']") ? 'no-flash theme script and Lit Trusted Types policy' : 'no-flash theme script in app.head');
        else manual('Add to fyrqo.config.ts, so the saved light/dark choice applies before first paint:', `import { noFlashScript } from '@prismora/elements/theme';\n// in defineConfig({ app: { … } }):\nhead: \`${script}\`,`);
      } else if (!config) {
        manual('Create fyrqo.config.ts with the no-flash script in app.head:', `import { noFlashScript } from '@prismora/elements/theme';\nimport { defineConfig } from 'fyrqo/config';\n\nexport default defineConfig({ app: { head: \`${script}\` } });`);
      }
      manual("Register elements in the island that uses them: a component file that starts with 'use island' and imports e.g. '@prismora/elements/button'. Pages without islands stay at 0 KB of JavaScript.");
      break;
    }
    case 'astro': {
      // Astro's minimal template has no layout: its one page holds <html> and <head>, so wire that page instead.
      const page = first(p.cwd, ['src/pages/index.astro']);
      const layout = first(p.cwd, ['src/layouts/Layout.astro', 'src/layouts/BaseLayout.astro', 'src/layouts/Base.astro'])
        ?? (page && /<head[\s>]/i.test(read(page)) ? page : undefined);
      const lines = [...cssImports(layout ?? 'src/layouts/Layout.astro'), `import { noFlashScript } from '@prismora/elements/theme';`];
      const headLines = ['<script is:inline data-prismora set:html={noFlashScript}></script>', `<script>import '@prismora/elements/define';</script>`];
      if (layout && !wired(read(layout))) {
        let src = read(layout);
        src = /^---\n/.test(src) ? src.replace(/^---\n/, `---\n${lines.join('\n')}\n`) : `---\n${lines.join('\n')}\n---\n${src}`;
        const next = patchHtml(src.replace(/<head[^>]*>/i, (h) => `${h}\n    ${headLines.join('\n    ')}`), o);
        edit(layout, next ?? src, 'Prismora styles, elements and no-flash script');
        if (layout === page) manual('Added to src/pages/index.astro (there is no layout yet). When you add pages, move these lines into a shared layout.');
      } else if (!layout) {
        manual('Add to your base layout (frontmatter, then <head>):', [...lines, '---', ...headLines].join('\n'));
      }
      manual('Astro registers every element via @prismora/elements/define; for smaller pages import single elements, e.g. @prismora/elements/button.');
      break;
    }
    case 'angular': {
      const styles = first(p.cwd, ['src/styles.css', 'src/styles.scss', 'src/styles.sass', 'src/styles.less']);
      const lines = stylesheets(rel(styles ?? 'src/styles.css', o.css)).map((file) => `@import '${file}';`);
      if (styles) {
        const src = read(styles);
        if (!wired(src)) {
          const sass = styles.endsWith('.sass');
          const modules = sass ? /^@(use|forward)\b[^\n]*(?:\n|$)/gm : /^@(use|forward)\b[^;]*;/gm;
          const at = [...src.matchAll(modules)].at(-1);
          const end = at ? at.index + at[0].length : 0;
          const imports = lines.map((line) => sass ? line.slice(0, -1) : line).join('\n');
          edit(styles, `${src.slice(0, end)}${at ? '\n' : ''}${imports}\n${src.slice(end)}`, 'Prismora styles');
        }
      } else manual('Add to your global stylesheet:', lines.join('\n'));
      const main = first(p.cwd, [`src/main.${ext}`, 'src/main.ts']);
      // Every element at once is larger than the 1 MB a new Angular project allows for its first bundle, so they
      // load in a chunk of their own, after the app starts.
      if (main && !loadsElements(read(main))) {
        const src = read(main);
        const eol = src.includes('\r\n') ? '\r\n' : '\n';
        const lines = ['// Every Prismora element, in a chunk of its own. For the smallest app, replace this with one import per element', "// you use at the top of this file, e.g. import '@prismora/elements/button';", "void import('@prismora/elements/define');"];
        edit(main, `${src.trimEnd()}${eol}${eol}${lines.join(eol)}${eol}`, 'register the elements (in their own chunk)');
      }
      const index = first(p.cwd, ['src/index.html']);
      if (index) edit(index, patchHtml(read(index), o), 'no-flash theme script in <head>');
      manual('In standalone components add `schemas: [CUSTOM_ELEMENTS_SCHEMA]` (from @angular/core) and, for forms, `imports: [...PRISMORA_FORMS]` from @prismora/elements/angular.');
      break;
    }
    case 'html': {
      if (hasBundler(p) && first(p.cwd, viteEntries(['main', 'index']))) {
        // One module graph: the elements, icons and theme share registries (the standalone build would duplicate them).
        entry(viteEntries(['main', 'index']), [`import '@prismora/elements/define';`]);
        viteHtml();
        manual('@prismora/elements/define registers every element; for smaller bundles import single elements (e.g. @prismora/elements/button).');
        break;
      }
      const f = first(p.cwd, ['index.html', 'public/index.html']);
      const at = f ?? 'index.html';
      const nm = (path: string) => rel(at, `node_modules/${path}`);
      // Standalone HTML also supports every CSS class without JavaScript. Keep an existing link.
      const html = f ? read(f) : '';
      const base = nm(`${MARK}/dist/${sheets.full}`);
      const head = [
        ...(wired(html) ? [] : [`<link rel="stylesheet" href="${base}">`]),
        `<link rel="stylesheet" href="${rel(at, o.css)}">`,
        `<script type="module" src="${nm('@prismora/elements/dist/prismora.standalone.js')}"></script>`,
      ];
      if (f) edit(f, patchHtml(html, o, head), 'styles, elements and no-flash script');
      else create('index.html', `<!doctype html>\n<html lang="en"${htmlAttrs(o).map((a) => ` ${a}`).join('')}>\n  <head>\n    <meta charset="utf-8">\n    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n    <title>App</title>\n    ${NOFLASH_HTML}\n    ${head.join('\n    ')}\n  </head>\n  <body>\n    <main class="pm-container pm-stack" style="padding-block: 2rem">\n      <h1>Hello Prismora</h1>\n      <pm-button>It works</pm-button>\n    </main>\n  </body>\n</html>\n`, 'starter page');
      if (o.font !== 'system') manual('Web fonts need a bundler (@prismora/fonts imports Fontsource packages); without one, the system font stack is used.');
      break;
    }
  }
}

/**
 * App files that are not wired for Prismora yet (styles import, element registration, no-flash script, custom-element
 * setting): the edits init would still make, apart from the theme files. Used by `prismora doctor`.
 */
export function wiringGaps(p: Project, kind: Kind): { file: string; summary: string }[] {
  const s = p.settings;
  const o = defaultOptions(p, { kind, mode: s.mode ?? 'system', mobile: s.mobile ?? 'web', font: s.font ?? 'system', agents: false, mcp: 'none', wire: true });
  const own = new Set([o.css, 'prismora.json', ...CONFIG_FILES]);
  // The starter page init creates in an empty folder is an offer, not something missing.
  return plan(p, o).flatMap((c) => (c.type !== 'manual' && !own.has(c.file) && !(c.type === 'create' && c.file === 'index.html') ? [{ file: c.file, summary: c.summary }] : []));
}

export function agentsNotes(o: InitOptions, configFile: string) {
  const fw = KINDS[o.kind];
  const audit = `- Trace registrations with \`${o.kind === 'fyrqo' ? 'bunx prismora' : 'npx @prismora/cli'} doctor --imports --json\`. Check uncertain or lazy imports in a browser before changing them.`;
  if (o.kind === 'fyrqo') return `<!-- prismora -->
## Prismora with Fyrqo

- Use server-rendered TSX in +page.tsx. Import the foundation, font and generated theme once in the root layout.
- For controls, start a component module with \`'use island'\` and import each element it uses, for example \`import '@prismora/elements/button'\`. Mount that component with \`client:load\` for immediate interaction.
- Change \`${configFile}\` and run \`bunx prismora theme build\`. Use --pm-* tokens. Never edit \`${o.css}\`.
- Check the app budget before adding a full template. The dashboard can exceed the default JavaScript budget. Keep only the controls you need.
- Preview a route with \`bunx prismora add dashboard --framework fyrqo --json\`. Use --write instead of --json to write the route and its data and behaviour files together.
${audit}
- Check \`bunx fyrqo sync\`, \`bunx tsc --noEmit\` and \`bun run build\`. See ${SITE_URL}/docs/frameworks#fyrqo.
<!-- /prismora -->
`;
  return `<!-- prismora -->
## UI: Prismora design system

- Use Prismora components (\`<pm-*>\` elements${fw.wrapper && fw.fw !== 'solid' && fw.fw !== 'angular' ? ` or the ${fw.wrapper} wrappers` : ''}) and layout classes (\`pm-stack\`, \`pm-cluster\`, \`pm-grid\`, \`pm-container\`) before writing custom UI.
- Never hard-code colours, spacing or radii: use \`--pm-*\` tokens. To change the theme, edit \`${configFile}\` and run \`npx @prismora/cli theme build\` (writes \`${o.css}\`); never edit the generated CSS.
${audit}
- API reference: ${SITE_URL}/llms.txt (or the MCP server: \`npx -y @prismora/mcp\`). Validate markup with \`npx @prismora/cli validate <file>\`.
- Start screens from a template: \`npx @prismora/cli list patterns\`, then \`npx @prismora/cli add <pattern> --framework ${fw.fw}\`.
<!-- /prismora -->
`;
}

function mcpChange(p: Project, tool: Exclude<InitOptions['mcp'], 'none'>, changes: Change[]) {
  const file = { claude: '.mcp.json', cursor: '.cursor/mcp.json', vscode: '.vscode/mcp.json' }[tool];
  const key = tool === 'vscode' ? 'servers' : 'mcpServers';
  const server = { ...(tool === 'vscode' ? { type: 'stdio' } : {}), command: 'npx', args: ['-y', '@prismora/mcp'] };
  const path = join(p.cwd, file);
  let cur: Record<string, Record<string, unknown>> = {};
  if (existsSync(path)) {
    try { cur = JSON.parse(readFileSync(path, 'utf8')); } catch {
      changes.push({ type: 'manual', summary: `${file} is not plain JSON; add the server yourself:`, code: JSON.stringify({ [key]: { prismora: server } }, null, 2) });
      return;
    }
  }
  if (cur[key]?.prismora) return;
  changes.push({ type: existsSync(path) ? 'edit' : 'create', file, content: `${JSON.stringify({ ...cur, [key]: { ...cur[key], prismora: server } }, null, 2)}\n`, summary: 'Prismora MCP server for AI agents' });
}

/* ------------------------------------------------------------------ apply */

export function apply(p: Project, changes: Change[]) {
  for (const c of changes) {
    if (c.type === 'manual') continue;
    const path = resolve(p.cwd, c.file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, c.content);
  }
}

/** Run the package manager. Its output goes to stderr, so stdout stays clean for `--json`. */
export function install(p: Project, packages: string[], dev = false) {
  const [cmd, ...args] = (dev ? devInstallCommand(p.pm) : installCommand(p.pm)).split(' ');
  const r = spawnSync(cmd!, [...args, ...(p.rootFlag ? [p.rootFlag] : []), ...packages], { cwd: p.cwd, stdio: ['inherit', 2, 2], shell: process.platform === 'win32' });
  return r.status === 0;
}
