/** `prismora doctor`: whether the packages, the wiring, the theme and the theme CSS of a project fit together. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isRecord } from '@prismora/elements/utils/validate';
import type { ThemeConfig } from '@prismora/elements/theme';
import { SITE_URL, compareVersions } from '@prismora/elements/version';
import { auditSummary } from '@prismora/mcp/tools';
import { classChecks } from './class-audit';
import { emit, flags, info } from './command';
import { configNotes, configPath, loadConfig, settings } from './config';
import { isThemeCss } from './files';
import { auditImports, importChecks } from './import-audit';
import { CLI_PACKAGE, KINDS, ancestors, cliCommand, detectProject, installCommand, isKind } from './init';
import { MOVED, MOVED_PACKAGES } from './moved';
import { wiringGaps } from './plan';
import { styleNameChecks, switchChecks } from './style-names';
import { leftThemeFiles, themeOutputs } from './theme-files';
import { VERSION } from './version';
import { usesDefaultTokens } from './wire';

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
  for (const dir of ancestors(cwd)) {
    const store = join(dir, 'node_modules/.pnpm');
    if (existsSync(store)) for (const d of readdirSync(store)) { const m = /^@prismora\+([a-z-]+)@(\d[\w.-]*)/.exec(d); if (m) add(`@prismora/${m[1]}`, m[2]); }
    if (scan(join(dir, 'node_modules/@prismora'))) break;
  }
  return found;
}

/** The files of our packages that a plain HTML page links and that are not where it looks for them. */
function deadLinks(): string[] {
  const page = ['index.html', 'public/index.html'].find((file) => existsSync(file));
  if (!page) return [];
  return [...readFileSync(page, 'utf8').matchAll(/\b(?:href|src)=["']([^"':]*node_modules\/@prismora\/[^"'?#]+)/g)].map(([, link = '']) => link)
    .filter((link) => !existsSync(link.startsWith('/') ? `.${link}` : join(dirname(page), link)));
}

/** The latest released version, or undefined when offline (never an error: this check is a courtesy). */
async function latestVersion(): Promise<string | undefined> {
  if (flags.offline || process.env.PRISMORA_OFFLINE || process.env.CI) return undefined;
  try {
    const r = await fetch(`https://registry.npmjs.org/${CLI_PACKAGE}/latest`, { signal: AbortSignal.timeout(1500) });
    const latest: unknown = r.ok ? await r.json() : undefined;
    return isRecord(latest) && typeof latest['version'] === 'string' ? latest['version'] : undefined;
  } catch { return undefined; }
}

/** A theme file without its first-line header, which names the package that wrote it (it changed in 0.7). */
const themeBody = (css: string) => css.replaceAll('\r\n', '\n').replace(/^\/\* Prismora theme: [^\n]*\*\/\n/, '');

export async function doctor(file?: string) {
  const p = detectProject(process.cwd());
  const s = settings();
  const kind = s.framework && isKind(s.framework) ? s.framework : p.kind;
  const d = { deps: p.deps, label: KINDS[kind].label };
  const add = installCommand(p.pm);
  const run = cliCommand(p, CLI_PACKAGE in p.deps);
  const checks: { level: 'ok' | 'info' | 'warn' | 'fail'; message: string }[] = [];
  // One package has the elements, the CSS, the theme and the framework wrappers (since 0.7).
  const main = '@prismora/elements';
  const installed = installedPrismora(p.cwd);
  // Yarn's Plug'n'Play has no node_modules to look into.
  const visible = installed.has(main) || ancestors(p.cwd).some((dir) => existsSync(join(dir, '.pnp.cjs')));
  if (!(main in d.deps)) checks.push({ level: 'fail', message: `${main} missing — ${add} ${main}` });
  else if (!visible) checks.push({ level: 'fail', message: `${main} is in package.json but not installed — ${p.pm} install` });
  else checks.push({ level: 'ok', message: `${main} installed` });
  // The packages that moved into it: their last release re-exports the new path, so the app works, but they get no updates.
  const moved = MOVED_PACKAGES.filter((n) => n in d.deps);
  if (moved.length) {
    checks.push({ level: 'warn', message: `${moved.join(', ')} moved into ${main}: import from ${moved.map((n) => MOVED[n]?.['.']).join(', ')} instead, then remove ${moved.length === 1 ? 'it' : 'them'} (${SITE_URL}/docs/upgrading)` });
  }

  // Versions: the packages are released together and share registries (icons, toasts), so one version, one copy.
  // A moved package stays at its last release (MOVED_IN), whatever version the others are on.
  const runtime = [...installed].filter(([n]) => n !== CLI_PACKAGE && n !== '@prismora/mcp' && !MOVED_PACKAGES.includes(n));
  const dupes = runtime.filter(([, v]) => v.size > 1);
  for (const [n, v] of dupes) {
    checks.push({ level: n === '@prismora/elements' ? 'fail' : 'warn', message: `${n} is installed more than once (${[...v].join(', ')}): icons and toasts stop working across copies — ${run} update` });
  }
  const versions = new Set(runtime.flatMap(([, v]) => [...v]));
  if (runtime.length && !dupes.length) {
    checks.push(versions.size === 1
      ? { level: 'ok', message: `${runtime.length} packages on ${[...versions][0]}` }
      : { level: 'warn', message: `mixed versions (${runtime.map(([n, v]) => `${n.slice(10)} ${[...v][0]}`).join(', ')}) — ${run} update` });
  }

  // A default palette imported by the global stylesheet needs no generated theme.
  const configFile = file ?? (existsSync(configPath()) ? configPath() : undefined);
  const tokensOnly = !configFile && !s.css && main in d.deps && usesDefaultTokens(p, kind);
  if (tokensOnly) {
    checks.push({ level: 'info', message: `Using default theme tokens. Optional custom palette: ${run} init --framework ${kind} --dry-run` });
  } else if (p.hasPkg || existsSync('index.html')) {
    const gaps = wiringGaps(p, kind);
    for (const { file: at, summary } of gaps) {
      checks.push({ level: 'warn', message: at ? `${at} is not set up (${summary}) — ${run} init` : `not set up: ${summary.replace(/:$/, '')} — ${run} init --dry-run shows the lines` });
    }
    const dead = kind === 'html' && visible ? deadLinks() : [];
    for (const link of dead) checks.push({ level: 'fail', message: `${link}: no such file. The packages are in ${p.modules === '.' ? 'node_modules' : `${p.modules}/node_modules`} — ${run} init --dry-run shows the lines` });
    if (!gaps.length && !dead.length) checks.push({ level: 'ok', message: 'styles, elements and the no-flash script are wired in' });
  }

  checks.push(...classChecks(kind), ...styleNameChecks(p.cwd));

  let audit: ReturnType<typeof auditSummary> | undefined;
  let config: ThemeConfig | undefined;
  if (configFile) {
    try { config = await loadConfig(configFile); } catch (e) {
      checks.push({ level: 'fail', message: e instanceof Error ? e.message : String(e) });
    }
    if (config) {
      checks.push(...configNotes(configFile, config).map((message) => ({ level: 'warn' as const, message })));
      audit = auditSummary(config);
      checks.push(audit.failures.length
        ? { level: 'fail', message: `${configFile}: ${audit.failures.length} contrast failures` }
        : { level: 'ok', message: `${configFile}: all ${audit.checks} contrast checks pass` });
    }
  } else if (!tokensOnly) {
    checks.push({ level: 'warn', message: `no prismora.theme.ts (default theme in use) — run ${run} init to customise` });
  }
  if (s.css && s.switches === false) checks.push(...switchChecks(run, config));
  if (s.css) {
    const outputs = config && themeOutputs(s.css, config, s);
    for (const { file: css, content } of outputs ?? [{ file: s.css, content: undefined }]) {
      if (!existsSync(css)) checks.push({ level: 'fail', message: `${css} missing — ${run} theme build` });
      else if (!isThemeCss(css)) checks.push({ level: 'warn', message: `${css} holds more than the generated theme, so theme build does not replace it — set "css" in prismora.json to a file of its own` });
      else if (content !== undefined && themeBody(readFileSync(css, 'utf8')) !== themeBody(content)) {
        checks.push({ level: 'warn', message: `${css} is out of date with ${configFile} — ${run} theme build` });
      } else checks.push({ level: 'ok', message: `${css} ${config ? 'is up to date' : 'exists'}` });
    }
    for (const css of outputs ? leftThemeFiles(s.css, outputs) : []) checks.push({ level: 'warn', message: `${css} is of a theme that ${configFile} does not write there any more — delete it when no page loads it` });
  }
  const current = [...versions][0] ?? VERSION;
  const latest = await latestVersion();
  if (latest && compareVersions(latest, current) > 0) checks.push({ level: 'info', message: `Prismora ${latest} is available (this project has ${current}) — ${run} update` });

  const icon = { ok: '✓', info: 'i', warn: '!', fail: '✗' };
  const imports = flags.imports ? auditImports(p.cwd, flags['allow-imports']?.split(',').map((s) => s.trim()), p.packageImports) : undefined;
  if (imports) {
    checks.push({ level: 'info', message: `Component imports across ${imports.files} files and ${imports.routes.length} page entries. Review suggestions before changing registrations.` });
    checks.push(...importChecks(imports.findings));
  }
  emit({ framework: d.label, version: current, checks, audit, imports }, () => checks.map((c) => `${icon[c.level]} ${c.message}`).join('\n'));
  if (audit?.failures.length) for (const f of audit.failures.slice(0, 10)) info(`  ${f.theme}/${f.mode}: ${f.fg} on ${f.bg} = ${f.ratio}:1 (needs ${f.required}:1)`);
  if (checks.some((c) => c.level === 'fail')) process.exitCode = 1;
}
