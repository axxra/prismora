/**
 * End-to-end test of the published packages, the way a new user meets them: scaffold a fresh app with each
 * framework's own `create` tool, run `prismora init`, `prismora add` and `prismora doctor`, write a small app that
 * uses the components, build it for production, serve it, and drive it in Chrome.
 *
 *   bun tools/test-apps.ts [framework…] [--fresh] [--stage scaffold|app|build|browser]
 *
 * Apps are created in testing/<framework>/ (git-ignored). Needs Node and npm on PATH (users' tooling) and Chrome.
 * PRISMORA_CLI overrides how the CLI is run (default `npx -y @prismora/cli@latest`), e.g. to test an unreleased
 * build: PRISMORA_CLI="node $PWD/packages/cli/dist/prismora.js".
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { APPS, type App } from './test-apps/apps';
import { browserTest } from './test-apps/browser';

const ROOT = join(import.meta.dir, '..');
export const TESTING = join(ROOT, 'testing');
const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith('--') && !STAGE_VALUES().includes(a));
const fresh = args.includes('--fresh');
const stageArg = args.includes('--stage') ? args[args.indexOf('--stage') + 1] : undefined;
function STAGE_VALUES() { return ['scaffold', 'app', 'build', 'browser']; }
const CLI = process.env.PRISMORA_CLI ?? 'npx -y @prismora/cli@latest';

export function sh(cmd: string, cwd: string, opts: { timeout?: number; env?: Record<string, string> } = {}) {
  const r = Bun.spawnSync(['bash', '-lc', cmd], {
    cwd, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe', timeout: opts.timeout ?? 600_000,
    env: { ...process.env, CI: '1', NEXT_TELEMETRY_DISABLED: '1', NUXT_TELEMETRY_DISABLED: '1', ASTRO_TELEMETRY_DISABLED: '1', NG_CLI_ANALYTICS: 'false', ...opts.env },
  });
  const out = `${r.stdout.toString()}${r.stderr.toString()}`;
  if (r.exitCode !== 0) throw new Error(`\`${cmd}\` failed in ${cwd} (exit ${r.exitCode}):\n${out.split('\n').slice(-40).join('\n')}`);
  return out;
}

const log = (app: App, msg: string) => console.log(`[${app.id}] ${msg}`);

async function scaffold(app: App) {
  const dir = join(TESTING, app.id);
  if (fresh) rmSync(dir, { recursive: true, force: true });
  if (existsSync(join(dir, 'prismora.json'))) { log(app, 'already scaffolded (use --fresh to start over)'); return; }
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(TESTING, { recursive: true });
  log(app, `scaffold: ${app.create}`);
  sh(app.create, TESTING, { timeout: 900_000 });
  if (!existsSync(join(dir, 'node_modules'))) sh('npm install --no-audit --no-fund --loglevel=error', dir, { timeout: 900_000 });
  log(app, `init: prismora init --yes --framework ${app.framework}`);
  const init = sh(`${CLI} init --yes --framework ${app.framework} --seed '#0f766e' --surface glass --radius soft`, dir, { timeout: 900_000 });
  writeFileSync(join(dir, 'init.log'), init);
  // A template page, written by the CLI the way a user would.
  if (app.addFramework) {
    log(app, 'add: prismora add dashboard --write');
    writeFileSync(join(dir, 'add.log'), sh(`${CLI} add dashboard --write`, dir));
  }
  linkTarballs(app, dir);
  const doctor = sh(`${CLI} doctor`, dir);
  writeFileSync(join(dir, 'doctor.log'), doctor);
  if (/✗|fail|missing|warning/i.test(doctor)) throw new Error(`[${app.id}] prismora doctor reported problems:\n${doctor}`);
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  if (!pkg.devDependencies?.['@prismora/cli'] && !pkg.dependencies?.['@prismora/cli']) console.warn(`[${app.id}] note: @prismora/cli is not in package.json`);
}

/**
 * PRISMORA_TARBALLS=<dir of .tgz from `bun run pack`>: replace the @prismora packages init installed from npm with
 * local builds (overrides cover packages they depend on), to test changes before releasing them.
 */
function linkTarballs(app: App, dir: string) {
  const tarDir = process.env.PRISMORA_TARBALLS;
  if (!tarDir) return;
  const tarballs = new Map<string, string>();
  for (const f of readdirSync(tarDir).filter((f) => f.endsWith('.tgz'))) {
    const m = f.match(/^prismora-(.+)-\d+\.\d+\.\d+.*\.tgz$/);
    if (m) tarballs.set(`@prismora/${m[1]}`, join(tarDir, f));
  }
  const pkgFile = join(dir, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgFile, 'utf8'));
  // Direct dependencies must use the same spec as their override (npm EOVERRIDE otherwise).
  const spec = (n: string) => `file:${tarballs.get(n)}`;
  pkg.overrides = { ...pkg.overrides, ...Object.fromEntries([...tarballs.keys()].map((n) => [n, spec(n)])) };
  const linked: string[] = [];
  for (const field of ['dependencies', 'devDependencies']) {
    for (const n of Object.keys(pkg[field] ?? {})) if (tarballs.has(n)) { pkg[field][n] = spec(n); linked.push(n); }
  }
  writeFileSync(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`);
  log(app, `local tarballs: ${linked.join(', ')}`);
  // The lockfile pins the registry copies of the same version: drop those entries so npm installs the tarballs.
  const lockFile = join(dir, 'package-lock.json');
  if (existsSync(lockFile)) {
    const lock = JSON.parse(readFileSync(lockFile, 'utf8'));
    for (const k of Object.keys(lock.packages ?? {})) if (k.includes('node_modules/@prismora/')) delete lock.packages[k];
    writeFileSync(lockFile, `${JSON.stringify(lock, null, 2)}\n`);
  }
  rmSync(join(dir, 'node_modules/@prismora'), { recursive: true, force: true });
  sh('npm install --no-audit --no-fund --loglevel=error', dir, { timeout: 900_000 });
  const elements = join(dir, 'node_modules/@prismora/elements/package.json');
  if (existsSync(elements) && !readFileSync(join(dir, 'package-lock.json'), 'utf8').includes('file:')) throw new Error('local tarballs were not installed');
}

async function main() {
  const apps = APPS.filter((a) => !only.length || only.includes(a.id));
  const stages = stageArg ? STAGE_VALUES().slice(0, STAGE_VALUES().indexOf(stageArg) + 1) : STAGE_VALUES();
  const results: { id: string; ok: boolean; error?: string | undefined }[] = [];
  for (const app of apps) {
    const dir = join(TESTING, app.id);
    try {
      if (stages.includes('scaffold')) await scaffold(app);
      if (stages.includes('app')) { log(app, 'write app'); app.write(dir); }
      if (stages.includes('build')) { log(app, `build: ${app.build}`); writeFileSync(join(dir, 'build.log'), sh(app.build, dir, { timeout: 900_000 })); }
      if (stages.includes('browser')) { log(app, 'browser'); await browserTest(app, dir); }
      results.push({ id: app.id, ok: true });
      log(app, 'OK');
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      results.push({ id: app.id, ok: false, error });
      log(app, `FAILED\n${error}`);
    }
  }
  console.log('\nSummary');
  for (const r of results) console.log(`  ${r.ok ? '✓' : '✗'} ${r.id}${r.ok ? '' : `: ${r.error!.split('\n')[0]}`}`);
  process.exit(results.every((r) => r.ok) ? 0 : 1);
}

if (import.meta.main) await main();
