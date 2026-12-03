#!/usr/bin/env bun
/**
 * prismora — CLI for the Prismora design system.
 * Every command is non-interactive and prints machine-friendly output with --json, so agents can drive it too.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { EXPORT_FORMATS, buildThemeCss, exportTheme, type ExportFormat, type ThemeConfig } from '@prismora/theme';
import {
  FRAMEWORKS, PATTERN_IDS, SITE, auditSummary, generateTheme, getComponent, importThemeUrl, listComponents, scaffoldPage,
  searchTokens, validateMarkup, type Framework,
} from '@prismora/mcp/tools';

const HELP = `prismora — one seed, every theme

Usage
  prismora init [--framework <fw>] [--seed <colour>] [--dir src] [--yes]
  prismora theme generate --seed <colour> [--surface s] [--radius r] [--density d] [--harmony h] [--contrast more] [--name n] [-o file]
  prismora theme build <prismora.theme.ts> [-o file]
  prismora theme import <generator-url|code> [-o file] [--config prismora.theme.ts]
  prismora theme export <prismora.theme.ts> --format <${EXPORT_FORMATS.map((f) => f.id).join('|')}> [-o file]
  prismora add <component|pattern> [--framework <fw>] [-o file]
  prismora list [components|patterns]
  prismora tokens <query>
  prismora validate <file...>
  prismora doctor [prismora.theme.ts]

Frameworks: ${FRAMEWORKS.join(', ')}    Patterns: ${PATTERN_IDS.join(', ')}
Global: --json for machine-readable output.   Docs: ${SITE}/docs`;

const { values: flags, positionals } = parseArgs({
  allowPositionals: true,
  options: {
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
    yes: { type: 'boolean', short: 'y' },
    json: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  },
});

class CliError extends Error {}
const out = (text: string) => process.stdout.write(text.endsWith('\n') ? text : `${text}\n`);
const info = (text: string) => { if (!flags.json) process.stderr.write(`${text}\n`); };
const emit = (data: unknown, human: () => string) => out(flags.json ? JSON.stringify(data, null, 2) : human());

function writeOrPrint(content: string, file: string | undefined) {
  if (!file) return out(content);
  mkdirSync(dirname(resolve(file)), { recursive: true });
  writeFileSync(file, content);
  info(`✓ wrote ${file} (${(content.length / 1024).toFixed(1)} KB)`);
}

async function loadConfig(file: string): Promise<ThemeConfig> {
  const path = resolve(file);
  if (!existsSync(path)) throw new CliError(`Theme config not found: ${file}`);
  if (path.endsWith('.json')) return JSON.parse(readFileSync(path, 'utf8'));
  let target = path;
  let temp: string | undefined;
  try {
    Bun.resolveSync('@prismora/theme', dirname(path));
  } catch {
    // Project hasn't installed @prismora/theme yet (e.g. right after `prismora init`): point the import at the CLI's copy.
    const own = Bun.resolveSync('@prismora/theme', import.meta.dir);
    temp = join(dirname(path), `.prismora-config-${process.pid}.ts`);
    writeFileSync(temp, readFileSync(path, 'utf8').replace(/(['"])@prismora\/theme\1/g, JSON.stringify(own)));
    target = temp;
  }
  let mod: { default?: ThemeConfig; theme?: ThemeConfig };
  try {
    mod = await import(pathToFileURL(target).href);
  } finally {
    if (temp) rmSync(temp, { force: true });
  }
  const config = mod.default ?? mod.theme;
  if (!config?.seed) throw new CliError(`${file} must default-export defineTheme({ seed, … })`);
  return config;
}

function themeSource(config: ThemeConfig) {
  return `import { defineTheme } from '@prismora/theme';\n\nexport default defineTheme(${JSON.stringify(config, null, 2)});\n`;
}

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
const DETECT: [string, Framework, string][] = [
  ['@sveltejs/kit', 'svelte', 'SvelteKit'], ['svelte', 'svelte', 'Svelte'], ['next', 'react', 'Next.js'], ['react', 'react', 'React'],
  ['nuxt', 'vue', 'Nuxt'], ['vue', 'vue', 'Vue'], ['solid-js', 'solid', 'Solid'], ['astro', 'html', 'Astro'], ['@angular/core', 'html', 'Angular'],
];

function detect(cwd: string) {
  const pkgPath = join(cwd, 'package.json');
  const pkg = existsSync(pkgPath) ? JSON.parse(readFileSync(pkgPath, 'utf8')) : {};
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const hit = DETECT.find(([dep]) => dep in deps);
  const pm = existsSync(join(cwd, 'bun.lock')) || existsSync(join(cwd, 'bun.lockb')) ? 'bun'
    : existsSync(join(cwd, 'pnpm-lock.yaml')) ? 'pnpm' : existsSync(join(cwd, 'yarn.lock')) ? 'yarn' : 'npm';
  return { framework: hit?.[1] ?? 'html', label: hit?.[2] ?? 'HTML', pm, hasPkg: existsSync(pkgPath), deps, isAngular: '@angular/core' in deps };
}

async function init() {
  const cwd = process.cwd();
  const d = detect(cwd);
  const fw = (flags.framework as Framework | undefined) ?? d.framework;
  const dir = flags.dir ?? (existsSync(join(cwd, 'src')) ? 'src' : '.');
  const wrapper = d.isAngular ? '@prismora/angular' : fw === 'html' ? null : `@prismora/${fw}`;
  const packages = ['@prismora/css', '@prismora/elements', '@prismora/theme', ...(wrapper ? [wrapper] : [])];
  const add = ({ bun: 'bun add', pnpm: 'pnpm add', yarn: 'yarn add', npm: 'npm install' } as const)[d.pm as 'bun' | 'pnpm' | 'yarn' | 'npm'];

  const configFile = 'prismora.theme.ts';
  const cssFile = join(dir, 'prismora.theme.css');
  const config: ThemeConfig = { name: 'app', seed: flags.seed ?? '#7c5cff', surface: 'flat', radius: 'rounded' };
  const created: string[] = [];
  if (!existsSync(configFile)) { writeFileSync(configFile, themeSource(config)); created.push(configFile); }
  const loaded = existsSync(configFile) && !created.includes(configFile) ? await loadConfig(configFile) : config;
  mkdirSync(dir, { recursive: true });
  writeFileSync(cssFile, buildThemeCss(loaded));
  created.push(cssFile);

  if (flags.yes && d.hasPkg) {
    info(`$ ${add} ${packages.join(' ')}`);
    const proc = Bun.spawnSync([...add.split(' '), ...packages], { cwd, stdout: 'inherit', stderr: 'inherit' });
    if (proc.exitCode !== 0) throw new CliError('Package install failed.');
  }

  const entry: Record<Framework, string> = {
    react: `// main.tsx or app/layout.tsx\nimport '@prismora/css/core.css';\nimport './prismora.theme.css';\nimport { Button } from '@prismora/react';`,
    vue: `// main.ts\nimport '@prismora/css/core.css';\nimport './prismora.theme.css';\n// vite.config: vue({ template: { compilerOptions: { isCustomElement: (t) => t.startsWith('pm-') } } })`,
    svelte: `<!-- +layout.svelte -->\n<script>\n  import '@prismora/css/core.css';\n  import '../prismora.theme.css';\n</script>`,
    solid: `// index.tsx\nimport '@prismora/css/core.css';\nimport './prismora.theme.css';\nimport { definePrismora } from '@prismora/solid';\ndefinePrismora();`,
    html: `<link rel="stylesheet" href="/node_modules/@prismora/css/dist/core.css">\n<link rel="stylesheet" href="/${cssFile}">\n<script type="module">import '@prismora/elements/define';</script>`,
  };
  emit({ framework: fw, detected: d.label, packageManager: d.pm, packages, created, installed: !!flags.yes }, () => [
    `Prismora init — detected ${d.label} (${d.pm})`,
    `Created: ${created.join(', ')}`,
    flags.yes ? '' : `\n1. Install:\n   ${add} ${packages.join(' ')}`,
    `\n2. Load the CSS (core + your theme):\n${entry[fw].split('\n').map((l) => `   ${l}`).join('\n')}`,
    `\n3. Prevent theme flash: inline \`noFlashScript\` from '@prismora/theme' in <head>.`,
    `\n4. Edit ${configFile}, then run: prismora theme build ${configFile} -o ${cssFile}`,
    `\nAI agents: claude mcp add prismora -- bunx @prismora/mcp   ·   ${SITE}/llms.txt`,
  ].filter(Boolean).join('\n'));
}

/* ------------------------------------------------------------------ */
async function theme(sub: string | undefined, args: string[]) {
  switch (sub) {
    case 'generate': {
      if (!flags.seed) throw new CliError('theme generate needs --seed <colour>');
      const opts = Object.fromEntries(
        (['name', 'secondary', 'surface', 'radius', 'density', 'motion', 'harmony', 'contrast'] as const)
          .filter((k) => flags[k] !== undefined).map((k) => [k, flags[k]]),
      );
      const r = await generateTheme({ seed: flags.seed, ...opts } as never);
      if (flags.config) writeOrPrint(themeSource(r.config), flags.config);
      if (flags.json) return emit({ ...r, css: flags.out ? undefined : r.css }, () => '');
      writeOrPrint(r.css, flags.out);
      reportAudit(r.config);
      info(`↗ open in generator: ${r.shareUrl}`);
      return;
    }
    case 'build': {
      const file = args[0] ?? 'prismora.theme.ts';
      const config = await loadConfig(file);
      writeOrPrint(buildThemeCss(config), flags.out);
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
      const config = await loadConfig(args[0] ?? 'prismora.theme.ts');
      writeOrPrint(exportTheme(config, format), flags.out);
      return;
    }
    default:
      throw new CliError('Usage: prismora theme <generate|build|import|export>');
  }
}

/* ------------------------------------------------------------------ */
function addCmd(name: string | undefined) {
  if (!name) throw new CliError('Usage: prismora add <component|pattern>');
  const fw = (flags.framework as Framework | undefined) ?? (detect(process.cwd()).framework);
  if (!FRAMEWORKS.includes(fw)) throw new CliError(`--framework must be one of ${FRAMEWORKS.join(', ')}`);
  if (PATTERN_IDS.includes(name)) {
    const p = scaffoldPage(name, fw);
    if (flags.json) return emit(p, () => '');
    info(`${p.title} (${fw}) — ${p.description}\n${p.setup}\n`);
    return writeOrPrint(p.code, flags.out);
  }
  const c = getComponent(name, fw);
  if (flags.json) return emit(c, () => '');
  info(`${c.tag} — ${c.description.split('\n')[0]}\nDocs: ${c.docs}\n`);
  writeOrPrint(c.example ?? `<${c.tag}></${c.tag}>`, flags.out);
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

async function doctor(file?: string) {
  const cwd = process.cwd();
  const d = detect(cwd);
  const add = ({ bun: 'bun add', pnpm: 'pnpm add', yarn: 'yarn add', npm: 'npm install' } as const)[d.pm as 'bun' | 'pnpm' | 'yarn' | 'npm'];
  const checks: { level: 'ok' | 'warn' | 'fail'; message: string }[] = [];
  for (const p of ['@prismora/css', '@prismora/elements']) {
    checks.push(p in d.deps ? { level: 'ok', message: `${p} installed` } : { level: 'fail', message: `${p} missing — ${add} ${p}` });
  }
  if (d.framework !== 'html' && !d.isAngular) {
    const w = `@prismora/${d.framework}`;
    checks.push(w in d.deps ? { level: 'ok', message: `${w} installed` } : { level: 'warn', message: `${w} recommended for ${d.label} (typed components) — ${add} ${w}` });
  }
  const configFile = file ?? (existsSync('prismora.theme.ts') ? 'prismora.theme.ts' : undefined);
  let audit: ReturnType<typeof auditSummary> | undefined;
  if (configFile) {
    audit = auditSummary(await loadConfig(configFile));
    checks.push(audit.failures.length
      ? { level: 'fail', message: `${configFile}: ${audit.failures.length} contrast failures` }
      : { level: 'ok', message: `${configFile}: all ${audit.checks} contrast checks pass` });
  } else {
    checks.push({ level: 'warn', message: 'no prismora.theme.ts (default theme in use) — run `prismora init` to customise' });
  }
  const icon = { ok: '✓', warn: '!', fail: '✗' };
  emit({ framework: d.label, checks, audit }, () => checks.map((c) => `${icon[c.level]} ${c.message}`).join('\n'));
  if (audit?.failures.length) for (const f of audit.failures.slice(0, 10)) info(`  ${f.theme}/${f.mode}: ${f.fg} on ${f.bg} = ${f.ratio}:1 (needs ${f.required}:1)`);
  if (checks.some((c) => c.level === 'fail')) process.exitCode = 1;
}

/* ------------------------------------------------------------------ */
export async function main() {
  const [cmd, sub, ...rest] = positionals;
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
    default: throw new CliError(`Unknown command "${cmd}". Run prismora --help.`);
  }
}

if (import.meta.main) {
  try {
    await main();
  } catch (e) {
    process.stderr.write(`✗ ${e instanceof Error ? e.message : String(e)}\n`);
    process.exitCode = 1;
  }
}
