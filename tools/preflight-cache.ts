/**
 * What `bun run preflight` remembers between runs: a hash for every unit it can run (a step of CI's check job, a
 * browser suite in one engine, a group of a split suite), and the result each one last had (`.preflight/status.json`,
 * git-ignored). A unit whose hash is the hash of a recorded pass is not run again: nothing it depends on changed.
 *
 * - A file's hash is git's blob hash: of the index for what is unchanged, of the work tree for what changed or is new.
 * - A unit's hash is over every file it reaches in the registry (tools/registry.ts: what it imports, reads, loads and
 *   covers, and what the build makes those from), and over what outside the repository can change its result
 *   (`EXTERNAL` in tools/registry.config.ts: the lockfile, Bun, Node, the browser and its version, the system and its
 *   fonts, the preflight's own scripts). A change reaches every unit that uses it, and no other.
 * - Only a pass is ever reused. A failure, a step that could not run, a suite that skipped a test or a test file with
 *   `.only` is run again next time.
 */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHROME_PATH } from './browser';
import { findCli, knownOnMain } from './codeql';
import type { Step } from './preflight';
import { closure, pathTo, type Registry, type Trail } from './registry';
import { EXTERNAL, NEVER_CACHED, SPLITS } from './registry.config';

const ROOT = join(import.meta.dir, '..');
export const STORE = '.preflight/status.json';
const TREES = '.preflight/trees';
/** Where the groups of a split suite save their results, for the suite's lists unit. */
export const RESULTS = '.preflight/results';
export const FONTS_CONF = 'tools/ci-fonts.conf';

/** The preflight's own scripts: a change in how units are found, hashed or run runs them all again. */
export const SCRIPTS = ['tools/preflight.ts', 'tools/preflight-cache.ts', 'tools/registry.ts', 'tools/registry.config.ts'];

/** One thing the preflight runs and remembers. */
export interface Unit {
  /** The name it is shown and remembered by: `typecheck`, `webkit-components`, `browser-props:pm-button`. */
  id: string;
  /** The preflight step it belongs to. */
  step: Step;
  /** Its unit in the registry: `typecheck`, `components`, `props:pm-button`. */
  node: string;
  kind: 'producer' | 'step' | 'suite' | 'group' | 'results';
  /** The browser of a suite or group. */
  engine?: string | undefined;
  /** The tag of a group. */
  group?: string | undefined;
}

export interface RunRecord {
  hash: string;
  result: 'pass' | 'fail' | 'incomplete';
  pass: number;
  fail: number;
  skip: number;
  seconds: number;
  date: string;
  commit: string;
  /** The tree the inputs were in (git's tree hash of the work tree, new files included). */
  tree: string;
  /** What outside the repository was part of the hash. */
  env: { [key: string]: string };
  /** The hash of the results a group saved for its suite's lists. */
  saved?: string | undefined;
}

export interface Store { tree?: string; commit?: string; date?: string; units: { [id: string]: RunRecord } }

const run = (cmd: string[], env: { [key: string]: string } = {}) => {
  const r = Bun.spawnSync(cmd, { cwd: ROOT, stdout: 'pipe', stderr: 'pipe', env: { ...process.env, ...env } });
  return { ok: r.exitCode === 0, out: r.stdout.toString().trim() };
};
export const sha = (text: string | Uint8Array) => createHash('sha256').update(text).digest('hex').slice(0, 32);

/** The engine of a browser step: `browser-x` runs in Chrome, `firefox-x` and `webkit-x` in those. */
export function engineOf(step: string): string | undefined {
  const m = /^(browser|firefox|webkit)-/.exec(step);
  return m ? (m[1] === 'browser' ? 'chromium' : m[1]) : undefined;
}

/** The units of the preflight's steps: one per step, one per suite and engine, one per group of a split suite. */
export function expand(steps: Step[], reg: Registry): Unit[] {
  const out: Unit[] = [];
  for (const step of steps) {
    // A size suite (`size-budget`) is a browser-job suite that reads the build's files and needs no browser.
    const size = /^size-(.+)$/.exec(step.name)?.[1];
    if (size) { out.push({ id: step.name, step, node: size, kind: 'suite' }); continue; }
    const engine = engineOf(step.name);
    if (!engine) {
      const u = reg.units[step.name];
      if (!u) throw new Error(`The step ${step.name} is not in the registry: run \`bun run registry\``);
      out.push({ id: step.name, step, node: step.name, kind: u.kind === 'producer' ? 'producer' : 'step' });
      continue;
    }
    const suite = step.name.slice(step.name.indexOf('-') + 1);
    if (!SPLITS[suite]) { out.push({ id: step.name, step, node: suite, kind: 'suite', engine }); continue; }
    for (const [node, u] of Object.entries(reg.units)) {
      if (u.suite !== suite) continue;
      if (u.kind === 'group') out.push({ id: `${step.name}:${node.slice(suite.length + 1)}`, step, node, kind: 'group', engine, group: node.slice(suite.length + 1) });
    }
    if (reg.units[`${suite}:lists`]) out.push({ id: `${step.name}:lists`, step, node: `${suite}:lists`, kind: 'results', engine });
  }
  return out;
}

/** The work tree as git would commit it: its tree hash and every file's blob hash (new files included). */
export function treeState(root = ROOT): { tree: string; blobs: Map<string, string> } {
  const index = Bun.spawnSync(['git', 'rev-parse', '--git-path', 'index'], { cwd: root }).stdout.toString().trim();
  mkdirSync(join(root, '.preflight'), { recursive: true });
  const temp = join(root, '.preflight', 'index.hash');
  // A copy of the index keeps git's record of what is unchanged, so only changed files are read and hashed.
  const indexPath = index.startsWith('/') ? index : join(root, index);
  if (existsSync(indexPath)) copyFileSync(indexPath, temp);
  else rmSync(temp, { force: true });
  const env = { ...process.env, GIT_INDEX_FILE: temp };
  const git = (args: string[]) => {
    const r = Bun.spawnSync(['git', ...args], { cwd: root, env, stdout: 'pipe', stderr: 'pipe' });
    if (r.exitCode !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr.toString()}`);
    return r.stdout.toString();
  };
  git(['add', '--all', '--', '.']);
  const tree = git(['write-tree']).trim();
  const blobs = new Map<string, string>();
  for (const line of git(['ls-files', '--stage', '-z']).split('\0')) {
    const m = /^\d+ ([0-9a-f]+) \d\t(.+)$/s.exec(line);
    if (m?.[1] && m[2]) blobs.set(m[2], m[1]);
  }
  rmSync(temp, { force: true });
  return { tree, blobs };
}

/** What outside the repository a unit's result depends on, by the keys of `EXTERNAL`. */
export interface Environment { [key: string]: string }

/** Whether the browser suites draw with CI's fonts here, and why not. */
export function fontsHere(): { file?: string; why: string } {
  if (process.platform !== 'linux') return { why: 'not Linux: the browsers do not read fontconfig here' };
  const found = run(['fc-list', 'DejaVu Sans']);
  if (!found.ok || !found.out) return { why: 'DejaVu Sans is not installed (fonts-dejavu-core): the browser suites draw with this machine\'s fonts, which may be narrower than CI\'s' };
  return { file: join(ROOT, FONTS_CONF), why: `${FONTS_CONF}: DejaVu Sans for system-ui, sans-serif and Ubuntu, as on CI's runner` };
}

/** Reads every outside input the units need, once per run. */
export function environment(blobs: Map<string, string>, options: { engines: string[]; slow: number; base?: string | undefined; codeql: boolean }): Environment {
  const env: Environment = {};
  env.lockfile = blobs.get('bun.lock') ?? 'none';
  env.bun = Bun.version;
  env.node = Bun.which('node') ? run(['node', '--version']).out : 'none';
  const release = existsSync('/etc/os-release') ? (/^PRETTY_NAME="?([^"\n]*)/m.exec(readFileSync('/etc/os-release', 'utf8'))?.[1] ?? '') : '';
  env.os = `${process.platform} ${run(['uname', '-srm']).out} ${release}`.trim();
  env.scripts = SCRIPTS.map((s) => `${s} ${blobs.get(s) ?? 'none'}`).join(', ');
  const playwright = join(ROOT, 'node_modules/playwright-core/browsers.json');
  const pinned = existsSync(playwright) ? (JSON.parse(readFileSync(playwright, 'utf8')) as { browsers: { name: string; revision: string; browserVersion?: string | undefined }[] }).browsers : [];
  for (const engine of options.engines) {
    if (engine === 'chromium') {
      const chrome = CHROME_PATH;
      env['browser chromium'] = existsSync(chrome) ? `${chrome}: ${run([chrome, '--version']).out}` : `${chrome}: not installed`;
    } else {
      const b = pinned.find((p) => p.name === engine);
      env[`browser ${engine}`] = b ? `${engine} ${b.browserVersion ?? ''} (Playwright build ${b.revision})` : `${engine}: unknown`;
    }
  }
  if (options.engines.length) {
    const fonts = fontsHere();
    const families = ['sans-serif', 'serif', 'monospace', 'system-ui', 'Ubuntu'].map((f) => `${f}: ${run(['fc-match', '-f', '%{family[0]} %{style[0]}', f], fonts.file ? { FONTCONFIG_FILE: fonts.file } : {}).out}`);
    env.fonts = `${fonts.file ? `${FONTS_CONF} ${blobs.get(FONTS_CONF) ?? 'none'}` : 'system fonts'}; ${families.join(', ')}`;
    env.slow = options.slow ? `${options.slow} thread(s)` : 'all threads';
  }
  if (options.base) env.base = options.base;
  if (options.codeql) {
    const cli = findCli();
    const known = cli ? knownOnMain() : undefined;
    env.codeql = `${cli ? run([cli, 'version', '--format=terse']).out : 'none'}; main's alerts ${known ? sha([...known].map(([k, n]) => `${k}\t${n}`).sort().join('\n')) : 'not asked (no gh, or offline)'}`;
  }
  return env;
}

/** The keys of the environment a unit depends on. */
export function envKeys(unit: Unit): string[] {
  const keys = Object.entries(EXTERNAL).filter(([, e]) => e.units === 'all').map(([k]) => k);
  if (unit.engine) keys.push(`browser ${unit.engine}`, 'fonts', 'slow');
  if (unit.id === 'feature-docs') keys.push('base');
  if (unit.id === 'codeql') keys.push('codeql');
  return keys;
}

/** Hashes units, remembering each registry unit's closure (an engine's suite has the same one as Chrome's). */
export class Hasher {
  private closures = new Map<string, { files: Set<string>; trail: Trail }>();
  private hashes = new Map<string, string>();
  constructor(readonly reg: Registry, readonly blobs: Map<string, string>, readonly env: Environment) {}

  closure(node: string) {
    let c = this.closures.get(node);
    if (!c) { c = closure(this.reg, node, [...this.blobs.keys()].filter((f) => this.reg.files[f])); this.closures.set(node, c); }
    return c;
  }

  envOf(unit: Unit): { [key: string]: string } {
    return Object.fromEntries(envKeys(unit).map((k) => [k, this.env[k] ?? 'none']));
  }

  hash(unit: Unit, all: Unit[]): string {
    const known = this.hashes.get(unit.id);
    if (known) return known;
    const lines = [`unit ${unit.id}`, `step ${JSON.stringify(unit.step.cmd ?? [])} ${JSON.stringify(unit.step.env ?? {})}`];
    for (const [k, v] of Object.entries(this.envOf(unit))) lines.push(`env ${k} ${v}`);
    for (const f of [...this.closure(unit.node).files].sort()) lines.push(`file ${f} ${this.blobs.get(f) ?? 'missing'}`);
    // The lists of a split suite read what every group saved: they change with any group.
    if (unit.kind === 'results') for (const g of all.filter((u) => u.kind === 'group' && u.step === unit.step)) lines.push(`group ${g.id} ${this.hash(g, all)}`);
    const h = sha(lines.join('\n'));
    this.hashes.set(unit.id, h);
    return h;
  }
}

export function loadStore(root = ROOT): Store {
  const file = join(root, STORE);
  if (!existsSync(file)) return { units: {} };
  // A store cut short (a cancelled run's cache) or in an older shape is no store: everything runs again.
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
    const units: unknown = parsed && typeof parsed === 'object' ? Reflect.get(parsed, 'units') : undefined;
    return units && typeof units === 'object' && !Array.isArray(units) ? (parsed as Store) : { units: {} };
  } catch { return { units: {} }; }
}

/** Writes the store, and the files of the trees its records were taken at (for `--affected`), dropping the others. */
export function saveStore(store: Store, blobs: Map<string, string>, tree: string, root = ROOT): void {
  mkdirSync(join(root, TREES), { recursive: true });
  const snapshot = join(root, TREES, `${tree}.json`);
  if (!existsSync(snapshot)) writeFileSync(snapshot, JSON.stringify(Object.fromEntries(blobs)));
  const used = new Set(Object.values(store.units).map((r) => `${r.tree}.json`));
  for (const f of readdirSync(join(root, TREES))) if (!used.has(f)) rmSync(join(root, TREES, f), { force: true });
  writeFileSync(join(root, STORE), `${JSON.stringify(store, null, 1)}\n`);
}

/** The files of a tree a record was taken at, when they were kept. */
function snapshotOf(tree: string, root = ROOT): Map<string, string> | undefined {
  const file = join(root, TREES, `${tree}.json`);
  if (!existsSync(file)) return undefined;
  return new Map(Object.entries(JSON.parse(readFileSync(file, 'utf8')) as { [path: string]: string }));
}

/** Whether a unit can be skipped: a recorded pass with this hash. */
export function cached(record: RunRecord | undefined, hash: string, id: string, noCache: boolean): boolean {
  return !noCache && !NEVER_CACHED[id] && record?.result === 'pass' && record.hash === hash;
}

/** Why a unit runs: no record, the last result, or the paths through the registry to what changed. */
export function why(unit: Unit, record: RunRecord | undefined, hasher: Hasher, noCache: boolean, root = ROOT): string[] {
  if (noCache) return ['--no-cache'];
  if (NEVER_CACHED[unit.id]) return [`never cached: ${NEVER_CACHED[unit.id]}`];
  if (!record) return ['never run here'];
  if (record.result !== 'pass') return [`it ${record.result === 'fail' ? 'failed' : 'did not finish'} on ${record.date}`];
  const reasons: string[] = [];
  const env = hasher.envOf(unit);
  for (const [k, v] of Object.entries(env)) if (record.env[k] !== v) reasons.push(`${k}: ${record.env[k] ?? '(not recorded)'} → ${v}`);
  const before = snapshotOf(record.tree, root);
  if (!before) return [...reasons, `the files it ran with (tree ${record.tree}) are no longer kept`];
  const c = hasher.closure(unit.node);
  const changed = [...c.files].filter((f) => before.get(f) !== hasher.blobs.get(f)).sort();
  for (const f of changed.slice(0, 3)) reasons.push(`${before.has(f) ? '' : 'new: '}${pathTo(hasher.reg, c.trail, f, unit.node)}`);
  if (changed.length > 3) reasons.push(`and ${changed.length - 3} more file(s)`);
  if (!reasons.length) reasons.push('what it depends on changed (a file it used is gone, or the registry links it differently)');
  return reasons;
}

/** The counts of a `bun test` run, from its JUnit report: tests, failures, skipped, and every test case. */
export interface TestReport { tests: number; failures: number; skipped: number; cases: { suite: string; name: string; seconds: number; ok: boolean; skipped: boolean }[] }

export function readJunit(xml: string): TestReport {
  const attr = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1] ?? '';
  const top = /<testsuites\b[^>]*>/.exec(xml)?.[0] ?? '';
  const cases: TestReport['cases'] = [];
  for (const m of xml.matchAll(/<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g)) {
    const head = m[1] ?? '';
    const body = m[3] ?? '';
    cases.push({ suite: xmlText(attr(head, 'classname')), name: xmlText(attr(head, 'name')), seconds: Number(attr(head, 'time')) || 0, ok: !/<(failure|error)\b/.test(body), skipped: /<skipped\b/.test(body) });
  }
  return { tests: Number(attr(top, 'tests')) || cases.length, failures: Number(attr(top, 'failures')) || cases.filter((c) => !c.ok).length, skipped: Number(attr(top, 'skipped')) || cases.filter((c) => c.skipped).length, cases };
}
const xmlText = (s: string) => s.replaceAll('&quot;', '"').replaceAll('&apos;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&#10;', '\n').replaceAll('&amp;', '&');

/** The test cases of one group of a split suite: its tag is the test's name, or starts it (`pm-tabs: …`). */
export const ofGroup = (name: string, tag: string) => name === tag || name.startsWith(`${tag}:`) || name.startsWith(`${tag} `);

/** A test file with `.only`: its run says nothing about the tests it left out. */
export function hasOnly(files: Iterable<string>, root = ROOT): string[] {
  return [...files].filter((f) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f) && existsSync(join(root, f)) && /\b(?:test|it|describe)\.only\s*\(/.test(readFileSync(join(root, f), 'utf8')));
}

/** The result of a run of a test command, for one unit (or one group of a batch). */
export function verdict(exitCode: number, report: TestReport | undefined, only: string[]): Pick<RunRecord, 'result' | 'pass' | 'fail' | 'skip'> {
  if (!report) return { result: exitCode === 0 ? 'pass' : 'fail', pass: 0, fail: exitCode === 0 ? 0 : 1, skip: 0 };
  const counts = { pass: report.tests - report.failures - report.skipped, fail: report.failures, skip: report.skipped };
  if (exitCode !== 0 || report.failures > 0) return { result: 'fail', ...counts, fail: Math.max(1, counts.fail) };
  // A skipped test, a run with `.only`, or none at all: it passed, but not as a whole.
  if (report.skipped > 0 || only.length > 0 || report.tests === 0) return { result: 'incomplete', ...counts };
  return { result: 'pass', ...counts };
}

/** The saved results of a group, and their hash (none when the file is not there). */
export function savedHash(step: string, suite: string, tag: string, root = ROOT): string | undefined {
  const file = join(root, RESULTS, step, `${tag}.json`);
  return SPLITS[suite]?.save && existsSync(file) ? sha(readFileSync(file)) : undefined;
}
