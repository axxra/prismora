/**
 * Every supported framework version, as an app meets Prismora: for each variant in frameworks.json, the framework's
 * example app is copied out of the repo, pointed at the packed packages (.publish/tarballs, from `bun run pack`), given
 * that framework version, installed from npm, type-checked where it has a tsconfig, built, and driven in the browser
 * like the reference apps (tests/framework-app.ts).
 *
 *   FRAMEWORK=React bun test tests/framework-versions.test.ts    one framework (CI runs one job per framework)
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Browser, chromium } from 'playwright-core';
import { checkApp } from './framework-app';
import SUPPORT from '../frameworks.json';

const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const ROOT = join(import.meta.dir, '..');
const TARBALLS = join(ROOT, '.publish/tarballs');
const WORK = join(tmpdir(), 'prismora-framework-versions');
const SKIP = new Set(['node_modules', 'dist', 'build', 'out', '.output', '.nuxt', '.next', '.svelte-kit', '.angular', '.astro']);
setDefaultTimeout(30_000);

interface Variant { label: string; deps: Record<string, string>; files?: Record<string, string>; edits?: { file: string; from: string; to: string }[] }
interface Framework { name: string; package: string; wrapper?: string; peer?: string; uses?: string; example: string; out: string; initial: string; typecheck?: boolean; variants: Variant[] }
const FRAMEWORKS = SUPPORT.frameworks as Framework[];

/** `@prismora/<name>` → `file:` URL of its tarball. */
function tarballs(): Record<string, string> {
  if (!existsSync(TARBALLS)) throw new Error('No .publish/tarballs: run `bun run pack` first.');
  const out: Record<string, string> = {};
  for (const f of readdirSync(TARBALLS)) {
    const m = f.match(/^prismora-(.+)-\d+\.\d+\.\d+.*\.tgz$/);
    if (m) out[`@prismora/${m[1]}`] = `file:${join(TARBALLS, f)}`;
  }
  return out;
}

function run(cmd: string[], cwd: string) {
  const r = Bun.spawnSync(cmd, { cwd, stdout: 'pipe', stderr: 'pipe', env: { ...process.env, CI: '1', NG_CLI_ANALYTICS: 'false', NUXT_TELEMETRY_DISABLED: '1', ASTRO_TELEMETRY_DISABLED: '1', NEXT_TELEMETRY_DISABLED: '1' } });
  if (r.exitCode !== 0) throw new Error(`${cmd.join(' ')} failed in ${cwd}:\n${r.stdout.toString().slice(-3000)}${r.stderr.toString().slice(-3000)}`);
}

/** The example as an app outside the repo: published packages, this framework version, this variant's setup. */
function prepare(fw: Framework, v: Variant, packs: Record<string, string>): string {
  const dir = join(WORK, `${fw.example}-${v.label.replace(/[^a-z0-9.]+/gi, '-')}`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  cpSync(join(ROOT, 'examples', fw.example), dir, { recursive: true, filter: (src) => !SKIP.has(src.split(/[\\/]/).pop()!) });
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  for (const field of ['dependencies', 'devDependencies'] as const) {
    for (const name of Object.keys(pkg[field] ?? {})) if (name in packs) pkg[field][name] = packs[name];
  }
  for (const [name, range] of Object.entries(v.deps)) {
    if (pkg.devDependencies && name in pkg.devDependencies) pkg.devDependencies[name] = range;
    else (pkg.dependencies ??= {})[name] = range;
  }
  // The packages depend on each other by version: every one of them comes from its tarball, never from npm.
  pkg.overrides = { ...packs };
  writeFileSync(join(dir, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
  for (const [file, content] of Object.entries(v.files ?? {})) writeFileSync(join(dir, file), content);
  for (const e of v.edits ?? []) {
    const path = join(dir, e.file);
    const text = readFileSync(path, 'utf8');
    if (!text.includes(e.from)) throw new Error(`${fw.name} ${v.label}: "${e.from}" is not in ${e.file}`);
    writeFileSync(path, text.replace(e.from, e.to));
  }
  return dir;
}

const installed = (dir: string, name: string) => (JSON.parse(readFileSync(join(dir, 'node_modules', name, 'package.json'), 'utf8')) as { version: string }).version;

let browser: Browser;
let packs: Record<string, string>;
beforeAll(async () => {
  packs = tarballs();
  browser = await chromium.launch({ executablePath: CHROME, headless: true });
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); });

const only = process.env.FRAMEWORK?.toLowerCase();
for (const fw of FRAMEWORKS.filter((f) => !only || f.name.toLowerCase() === only)) {
  describe(fw.name, () => {
    for (const v of fw.variants) {
      test(v.label, async () => {
        const dir = prepare(fw, v, packs);
        run(['bun', 'install'], dir);
        const version = installed(dir, fw.package);
        console.log(`  ${fw.name} ${v.label}: ${fw.package}@${version}`);
        if (fw.typecheck) run(['bunx', 'tsc', '--noEmit', '-p', '.'], dir);
        run(['bun', 'run', 'build'], dir);
        expect(existsSync(join(dir, fw.out)), `${fw.name} ${v.label}: no ${fw.out} after the build`).toBe(true);
        await checkApp(browser, join(dir, fw.out), fw.initial);
        rmSync(dir, { recursive: true, force: true });
      }, 600_000);
    }
  });
}
