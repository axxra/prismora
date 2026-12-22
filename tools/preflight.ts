/**
 * What CI runs on a pull request, run here before the push. A failure there costs a round trip of half an hour and a
 * second push; the same failure here costs the step.
 *
 *   bun run preflight             the "check" job of ci.yml: install, build, generated files, types, lint, feature
 *                                 docs, unit tests, the packed packages
 *   bun run preflight --browser   and its "browser" job: the reference apps and the site are built, then every Chrome
 *                                 suite runs, one at a time (CHROME_PATH, or /usr/bin/google-chrome)
 *   bun run preflight --engines   and its "engines" job: the Firefox and WebKit suites (Playwright's builds:
 *                                 `bunx playwright-core install firefox webkit`); `--engines=webkit` for one of them
 *   bun run preflight --slow      the browser suites on one processor thread, which is about what CI's runner gives
 *                                 them (`--slow=2` for two)
 *   bun run preflight --codeql    and GitHub's code scanning (tools/codeql.ts; needs the CodeQL CLI and Node.js)
 *
 * Names after the flags choose suites: `bun run preflight --browser --slow mobile components`.
 *
 * Every step runs, also after one has failed, and the last line names the failures: `PREFLIGHT OK (<n> run, <m>
 * cached)`, `PREFLIGHT FAILED: <units>`, or `PREFLIGHT INCOMPLETE: <units>` when nothing failed and a unit could not
 * run here (no CodeQL CLI) or did not run whole (a skipped test, `.only`). Each step's output is in
 * `.preflight/<step>.log`. `PREFLIGHT_WRAP` is put in front of every command (a memory limit, a lock).
 *
 * What passed is not run again while nothing it depends on changes (tools/preflight-cache.ts; the units and what each
 * depends on are in tools/registry.json): `cached <unit> (passed <date>)`. The results are in `.preflight/status.json`.
 *   bun run preflight --affected  runs nothing: each unit that would run, and why (the path from what changed to it)
 *   bun run preflight --no-cache  runs everything, and writes every result again
 *   bun run preflight --status    the results, the tree each was taken at, and whether they hold for the tree now
 * CI's browser and engine jobs run this script for their one suite, and keep their passes on the branch
 * `preflight-results` (tools/preflight-results.ts): a suite any run passed with the same inputs (a pull request's,
 * main's) is not built for or run again, by any later run.
 *   bun run preflight --browser --no-check basics   one suite with only the install and the builds it needs
 *   --allow-incomplete   a run whose only fault is a skipped test ends 0, not 2 (CI, which always let that through)
 * A run that leaves no suite or step to check is an error, so a mistyped engine or suite never passes as empty.
 * Under `CI`, the end of the log of a step that did not pass is printed: the runner's files go with it.
 *
 * The browser suites draw with CI's fonts here when DejaVu Sans is installed (tools/ci-fonts.conf, Linux).
 *
 * The suites are read from ci.yml, never listed here, and packages/mcp/test/drift.test.ts fails when ci.yml gets a
 * job or a step that this script does not run.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findCli, HOW_TO_INSTALL } from './codeql';
import { cached, engineOf, environment, expand, fontsHere, Hasher, hasOnly, loadStore, ofGroup, readJunit, RESULTS, type RunRecord, savedHash, saveStore, treeState, type Unit, verdict, why } from './preflight-cache';
import { adopt } from './preflight-results';
import { generate, units as registryUnits } from './registry';
import { SPLITS } from './registry.config';

const ROOT = join(import.meta.dir, '..');
const LOGS = join(ROOT, '.preflight');

/** One check. `ci` is the text of the `run:` line of ci.yml it stands for, where that differs from the command. */
export interface Step {
  name: string;
  cmd?: string[] | undefined;
  env?: Record<string, string> | undefined;
  ci?: string | undefined;
  /** Run in this process, before the command (or in its place): a message when the step fails. */
  check?: () => string | undefined;
  /** Why the step cannot run on this machine: it is then neither passed nor failed. */
  skip?: string | undefined;
  /** Said after the result: what this run did not cover that CI does. */
  note?: string | undefined;
}

export interface Options {
  browser: boolean;
  /** The engines of the "engines" job to run: all of them for `--engines`, none without it. */
  engines: string[] | null;
  /** How many processor threads the browser suites get; 0 for all of them. */
  slow: number;
  codeql: boolean;
  /** Only these suites, when any are named. */
  suites: string[];
  /** The check job's steps; `--no-check` leaves only the install and the build the suites need (CI's suite jobs). */
  check?: boolean;
}

/** The text of one job of ci.yml. */
export const job = (ci: string, name: string): string => ci.split(/^ {2}(?=[a-z-]+:\n)/m).find((j) => j.startsWith(`${name}:`)) ?? '';
/** The names of the jobs of ci.yml. */
export const jobs = (ci: string): string[] => [...(ci.split(/^jobs:\n/m)[1] ?? '').matchAll(/^ {2}([a-z-]+):\n/gm)].map((m) => m[1] ?? '');
/** One list of a job's matrix: `suite: [basics, components]`. */
export const matrix = (text: string, key: string): string[] =>
  (new RegExp(`^\\s*${key}: \\[([^\\]]+)\\]`, 'm').exec(text)?.[1] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
/** The first line of every `run:` step of a job. */
export const runs = (text: string): string[] => [...text.matchAll(/^\s+(?:- )?run: (.+)$/gm)].map((m) => m[1] ?? '');

/**
 * The jobs of ci.yml and what runs each here. A job added to ci.yml is added here, with the flag that runs it
 * (packages/mcp/test/drift.test.ts fails until it is).
 */
/** CI's browser-job suites that need no browser (they measure the build's files): the plain preflight runs them. */
export const SIZE_SUITES = ['budget', 'treeshake'];
/** A size suite's plain step: what it measures does not depend on the browser engine. */
const sizeStep = (name: string): Step => ({ name: `size-${name}`, cmd: ['bun', 'test', `tests/${name}.test.ts`], ci: 'bun test tests/${{ matrix.suite }}.test.ts' });

export const JOBS: Record<string, string> = { check: '', browser: '--browser', engines: '--engines', record: '' };

/**
 * Steps of ci.yml with nothing to run here, each with its reason. The text is the start of the step's `run:` line.
 */
export const NOT_HERE: Record<string, string> = {
  'bun run preflight --browser --no-check': 'it is this script, run by CI for one suite with the passes of every run (the branch preflight-results): a suite whose inputs did not change is not run again',
  'bun run preflight --engines=': 'it is this script, run by CI for one engine and suite with the passes of every run (the branch preflight-results)',
  'bun run build && cd apps/site && bun run build': 'on a cached browser run CI rebuilds the site for Lighthouse. Local browser runs use build:apps.',
  'bun tools/preflight-results.ts pull': 'it reads the passes CI keeps on the branch preflight-results; a local run has its own in .preflight',
  'mkdir -p passes/': 'only CI hands the browser records to a separate job',
  'bun --no-install tools/preflight-results.ts push': 'it writes CI\'s passes onto the branch preflight-results; a local pass is never sent there',
  'echo "path=$(command -v google-chrome': 'it finds Chrome on the runner; here CHROME_PATH or /usr/bin/google-chrome is used (tools/browser.ts)',
  'cp "$(command -v bun)"': 'CI stages its pinned Bun to reuse in the Playwright containers',
  'cd "$RUNNER_TEMP/browser-runtime"': 'CI verifies and installs that runtime. Locally Bun is already running this script',
  'echo "version=$(node -p "require(\'playwright-core/package.json\').version")"': 'it tells the engines job which image to take; here the browsers are the ones `bunx playwright-core install` gave the installed version',
  'git config --global --add safe.directory': 'Playwright\'s image runs as root over a checkout the runner\'s user owns; here the checkout is yours',
};

const git = (...args: string[]) => Bun.spawnSync(['git', ...args], { cwd: ROOT }).stdout.toString();

/** What the build may not change: the tracked files as they differ from the commit, and the new files with their content. */
function snapshot(): string {
  const hash = createHash('sha1').update(git('diff', '--', '.', ':!bun.lock'));
  for (const file of git('ls-files', '-z', '--others', '--exclude-standard').split('\0').filter(Boolean).sort()) {
    hash.update(file);
    if (existsSync(join(ROOT, file))) hash.update(readFileSync(join(ROOT, file)));
  }
  return hash.digest('hex');
}

/** The commit the branch left `main` at: what CI compares a pull request with. */
function base(): string | undefined {
  const found = Bun.spawnSync(['git', 'merge-base', 'HEAD', 'origin/main'], { cwd: ROOT });
  const sha = found.stdout.toString().trim();
  return found.exitCode === 0 && sha ? sha : undefined;
}

/**
 * The processor threads a slow run is kept to, the first core's first. One is the default, by measurement: the
 * components suite of 2026-12-11 took 49 s on CI's runner (two cores), and on the machine this was written on 36 s on
 * all sixteen threads, 39 s on two and 52 s on one. On one, a test that read the page too early failed in every run.
 * `taskset` and not a limit in the browser: it holds for Chrome, Firefox and WebKit alike, and for the test runner and
 * its server too.
 */
function threads(count: number): string {
  let siblings: string[] = [];
  try {
    // "0,8", or "0-1" where the threads of a core are numbered one after the other.
    siblings = readFileSync('/sys/devices/system/cpu/cpu0/topology/thread_siblings_list', 'utf8').trim().split(',').flatMap((part) => {
      const [first = 0, last = first] = part.split('-').map(Number);
      return Array.from({ length: last - first + 1 }, (_x, i) => String(first + i));
    });
  } catch { /* not Linux, or no such file: the first ones */ }
  const order = [...new Set([...siblings, ...Array.from({ length: count }, (_x, i) => String(i))])];
  return order.slice(0, count).join(',');
}

/** The steps of a run, in CI's order. `ci` is the text of ci.yml: the suites and the engines are read from it. */
export function plan(options: Options, ci: string): Step[] {
  let before = '';
  const node = Bun.which('node');
  const from = base();
  const all: Step[] = [
    { name: 'install', cmd: ['bun', 'install', '--frozen-lockfile'] },
    // CI compares the build's output with the commit. Here the work may not be committed yet: the build must leave
    // the files as it found them.
    { name: 'build', cmd: ['bun', 'run', 'build'], check: () => { before = snapshot(); return undefined; } },
    {
      name: 'generated', ci: 'git diff --exit-code',
      check: () => (snapshot() === before ? undefined : `The build changed files: commit what \`bun run build\` writes.\n${git('status', '--short')}`),
    },
    { name: 'typecheck', cmd: ['bun', 'run', 'typecheck'] },
    { name: 'typecheck-site', cmd: ['bun', 'run', 'typecheck:site'] },
    { name: 'lint', cmd: ['bun', 'run', 'lint'] },
    // A feature and its docs change together (CI runs this on pull requests, against the base of the pull request).
    from
      ? { name: 'feature-docs', cmd: ['bun', 'tools/feature-docs.ts', from], ci: 'bun tools/feature-docs.ts' }
      : { name: 'feature-docs', ci: 'bun tools/feature-docs.ts', skip: 'origin/main is not known here (git fetch origin), so there is nothing to compare the changelog with' },
    {
      name: 'unit', cmd: ['bun', 'test', 'packages', 'apps/site/test', 'tools'],
      // CI also runs the CLI's bundle under Node (packages/cli/test/cli.test.ts).
      ...(node ? { env: { PRISMORA_NODE: 'node' } } : { note: 'without Node.js: CI also runs the CLI bundle under it' }),
    },
    { name: 'pack', cmd: ['bun', 'run', 'pack'] },
    // Size budgets read the build's files and need no browser: CI runs them in its browser job, and a change that only
    // grew a bundle passed here and failed there. They run in the plain preflight, before every push.
    ...SIZE_SUITES.map(sizeStep),
  ];
  const steps = options.check === false ? all.filter((s) => s.name === 'install' || s.name === 'build') : all;

  const chosen = (list: string[]) => (options.suites.length ? list.filter((s) => options.suites.includes(s)) : list);
  const slow = options.slow > 0 ? ['taskset', '--cpu-list', threads(options.slow)] : [];
  const noTaskset = slow.length > 0 && !Bun.which('taskset') ? '--slow keeps the suite to a few processor threads with `taskset` (Linux, util-linux), which is not on this machine' : undefined;
  const suite = (name: string, engine?: string): Step => ({
    name: engine ? `${engine}-${name}` : `browser-${name}`,
    cmd: [...slow, 'bun', 'test', `tests/${name}.test.ts`],
    ci: 'bun test tests/${{ matrix.suite }}.test.ts',
    ...(engine ? { env: { BROWSER: engine } } : {}),
    ...(noTaskset ? { skip: noTaskset } : {}),
  });
  const engines = options.engines ? matrix(job(ci, 'engines'), 'browser').filter((b) => !options.engines?.length || options.engines.includes(b)) : [];
  if (options.browser || engines.length) steps.push({ name: 'build-apps', cmd: ['bun', 'run', 'build:apps'] });
  if (options.browser) {
    for (const name of chosen(matrix(job(ci, 'browser'), 'suite'))) {
      // A size suite is a plain step (size-<name>). Named on its own (CI's matrix job runs one suite with --no-check),
      // it is that step, unless the plain steps already have it.
      if (!SIZE_SUITES.includes(name)) steps.push(suite(name));
      else if (options.suites.includes(name) && !steps.some((s) => s.name === `size-${name}`)) {
        steps.push(sizeStep(name));
      }
    }
  }
  for (const engine of engines) for (const name of chosen(matrix(job(ci, 'engines'), 'suite'))) steps.push(suite(name, engine));

  if (options.codeql) steps.push({ name: 'codeql', cmd: ['bun', 'tools/codeql.ts'], ...(findCli() ? {} : { skip: HOW_TO_INSTALL }) });
  return steps;
}

/**
 * How a run ends: 1 when a unit failed, 2 when one did not run whole (a skipped test, `.only`) unless that is
 * allowed (CI: a test skipped for want of a tool on the runner), else 0.
 */
export function outcome(failed: number, incomplete: number, allowIncomplete: boolean): 0 | 1 | 2 {
  if (failed > 0) return 1;
  return incomplete > 0 && !allowIncomplete ? 2 : 0;
}

/** The flags of the preflight. */
const KNOWN = ['--browser', '--engines', '--slow', '--codeql', '--affected', '--status', '--no-cache', '--no-check', '--allow-incomplete'];

/**
 * What is wrong with a command line, each said once; none when it runs. An engine ci.yml does not have, or
 * `--no-check` without a suite job, would leave nothing to check: an error, never an empty pass.
 */
export function usageErrors(args: string[], ci: string): string[] {
  const chosen = options(args);
  const out: string[] = [];
  const unknown = args.filter((a) => a.startsWith('--') && !KNOWN.includes(a.split('=')[0] ?? ''));
  if (unknown.length) out.push(`Unknown: ${unknown.join(' ')}. The flags are ${KNOWN.join(', ')}.`);
  const all = new Set([...matrix(job(ci, 'browser'), 'suite'), ...matrix(job(ci, 'engines'), 'suite')]);
  const noSuite = chosen.suites.filter((s) => !all.has(s));
  if (noSuite.length) out.push(`Not a suite of ci.yml: ${noSuite.join(' ')}.`);
  const engines = matrix(job(ci, 'engines'), 'browser');
  const noEngine = (chosen.engines ?? []).filter((e) => !engines.includes(e));
  if (noEngine.length) out.push(`Not an engine of ci.yml: ${noEngine.join(' ')} (${engines.join(', ')}).`);
  const suiteJob = chosen.browser || !!chosen.engines;
  if (chosen.check === false && !suiteJob) out.push('--no-check goes with --browser or --engines: alone, it leaves nothing to check.');
  if ((chosen.suites.length || chosen.slow) && !suiteJob) out.push('Suite names and --slow go with --browser or --engines.');
  if (!Number.isInteger(chosen.slow) || chosen.slow < 0) out.push('--slow=<n>: the number of processor threads, 1 or more.');
  return out;
}

/** The flags and suite names of a command line. */
export function options(args: string[]): Options {
  const flag = (name: string) => args.find((a) => a === name || a.startsWith(`${name}=`));
  const value = (name: string) => flag(name)?.split('=')[1];
  const engines = flag('--engines');
  const slow = flag('--slow');
  return {
    browser: !!flag('--browser'),
    engines: engines ? (value('--engines')?.split(',').filter(Boolean) ?? []) : null,
    slow: slow ? Number(value('--slow') ?? 1) : 0,
    codeql: !!flag('--codeql'),
    suites: args.filter((a) => !a.startsWith('--')),
    check: !flag('--no-check'),
  };
}

/** The command of a step, with a JUnit report when it runs `bun test` (the counts, and each test's result and time). */
function command(step: Step, report: string): string[] {
  const cmd = step.cmd ?? [];
  const at = cmd.indexOf('bun');
  return at >= 0 && cmd[at + 1] === 'test' ? [...cmd, '--reporter=junit', `--reporter-outfile=${report}`] : cmd;
}

/** `--status`: the store, the tree each result was taken at, and which units pass at the tree as it is now. */
function status(ci: string): void {
  const store = loadStore();
  const all = plan({ browser: true, engines: [], slow: 0, codeql: true, suites: [] }, ci);
  const reg = generate();
  const units = expand(all, reg);
  const state = treeState();
  const hasher = new Hasher(reg, state.blobs, environment(state.blobs, { engines: [...new Set(units.flatMap((u) => (u.engine ? [u.engine] : [])))], slow: 0, base: base(), codeql: true }));
  console.log(store.tree ? `Last run at tree ${store.tree} (commit ${store.commit}, ${store.date}). The tree now: ${state.tree}.` : 'No run recorded here yet.');
  let current = 0;
  const not: string[] = [];
  for (const u of units) {
    const r = store.units[u.id];
    const fresh = r ? r.hash === hasher.hash(u, units) : false;
    if (r?.result === 'pass' && fresh) current++;
    else if (u.kind !== 'producer') not.push(u.id);
    if (r) console.log(`${r.result.padEnd(10)} ${u.id} ${r.date} ${r.seconds}s at tree ${r.tree}${fresh ? '' : ' (its inputs changed since)'}`);
  }
  const producers = units.filter((u) => u.kind === 'producer').length;
  console.log(not.length
    ? `${current} of ${units.length - producers} units pass at tree ${state.tree}; not: ${not.slice(0, 20).join(' ')}${not.length > 20 ? ` and ${not.length - 20} more` : ''}`
    : `Every unit of \`bun run preflight --browser --engines --codeql\` passed at tree ${state.tree}.`);
}

function reportAffected(units: Unit[], tree: string, reasonsFor: (unit: Unit) => string[] | undefined): never {
  let n = 0;
  for (const u of units) {
    const reasons = reasonsFor(u);
    if (!reasons) continue;
    n++;
    const first = u.kind === 'producer' ? 'it makes what the units below test' : reasons[0];
    console.log(`${u.id}${u.engine ? ` (${u.engine})` : ''}: ${first}`);
    for (const r of reasons.slice(1)) console.log(`    ${r}`);
  }
  console.log(`AFFECTED: ${n} to run, ${units.length - n} cached (at tree ${tree})`);
  process.exit(0);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const chosen = options(args);
  const ci = readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8');
  const problems = usageErrors(args, ci);
  if (problems.length) {
    for (const p of problems) console.error(p);
    process.exit(2);
  }
  if (args.includes('--status')) { status(ci); process.exit(0); }
  const noCache = args.includes('--no-cache');

  const wrap = (process.env.PREFLIGHT_WRAP ?? '').split(' ').filter(Boolean);
  mkdirSync(LOGS, { recursive: true });
  const steps = plan(chosen, ci);
  // Listing an uncached run needs only the live suite definitions. Real runs still hash the full graph.
  const reg = noCache && args.includes('--affected') ? undefined : generate();
  const units = expand(steps, reg ?? { units: registryUnits() });
  if (!units.some((u) => u.kind !== 'producer')) {
    console.error(`Nothing to check: ${args.join(' ')} leaves no step or suite (an engine ci.yml does not have?).`);
    process.exit(1);
  }
  let state = treeState();
  if (!reg) reportAffected(units, state.tree, () => ['--no-cache']);
  const store = loadStore();
  const env = environment(state.blobs, { engines: [...new Set(units.flatMap((u) => (u.engine ? [u.engine] : [])))], slow: chosen.slow, base: base(), codeql: chosen.codeql });
  let hasher = new Hasher(reg, state.blobs, env);
  const hashOf = (u: Unit) => hasher.hash(u, units);
  // A pass another run recorded for this hash (CI: the branch `preflight-results`, tools/preflight-results.ts) is one.
  const skips = (u: Unit) => {
    if (!noCache) adopt(store, u.id, hashOf(u));
    return cached(store.units[u.id], hashOf(u), u.id, noCache);
  };
  /** What a producer is for: install and build for any unit, the apps and the site for the browser suites. */
  const needed = (p: Unit) => units.some((u) => u.kind !== 'producer' && (p.id !== 'build-apps' || u.engine) && !skips(u));

  if (args.includes('--affected')) {
    reportAffected(units, state.tree, (u) => {
      if (u.kind === 'producer') return needed(u) ? [] : undefined;
      return skips(u) ? undefined : why(u, store.units[u.id], hasher);
    });
  }

  const commit = git('rev-parse', 'HEAD').trim();
  const fonts = fontsHere();
  const failed = new Set<string>();
  const incomplete = new Set<string>();
  let ran = 0;
  let kept = 0;
  let saidFonts = false;
  // Local time, written as 2026-12-12 14:05.
  const now = () => new Date().toLocaleString('sv').slice(0, 16);
  const remember = (u: Unit, r: Pick<RunRecord, 'result' | 'pass' | 'fail' | 'skip'>, seconds: number, saved?: string) => {
    store.units[u.id] = { hash: hashOf(u), ...r, seconds, date: now(), commit, tree: state.tree, env: hasher.envOf(u), ...(saved ? { saved } : {}) };
    Object.assign(store, { tree: state.tree, commit, date: now() });
    saveStore(store, state.blobs, state.tree);
  };
  const said = (u: Unit) => `passed ${store.units[u.id]?.date ?? '?'}`;

  /** Runs one command of a step; its output goes to the step's log, its JUnit report beside it. */
  const execute = (step: Step, extra: { [key: string]: string }, log: string) => {
    const report = log.replace(/\.log$/, '.xml');
    rmSync(report, { force: true });
    const started = performance.now();
    let output = '';
    let ok = true;
    const problem = step.check?.();
    if (problem !== undefined) { ok = false; output += `${problem}\n`; }
    let code = ok ? 0 : 1;
    if (ok && step.cmd) {
      const cmd = command(step, report);
      const vars = { ...step.env, ...extra };
      const r = Bun.spawnSync([...wrap, ...cmd], { cwd: ROOT, stdout: 'pipe', stderr: 'pipe', env: { ...process.env, ...vars } });
      output += `$ ${Object.entries(vars).map(([k, v]) => `${k}=${v} `).join('')}${cmd.join(' ')}\n${r.stdout.toString()}${r.stderr.toString()}`;
      code = r.exitCode ?? 1;
    }
    writeFileSync(log, output);
    return { code, seconds: Math.round((performance.now() - started) / 1000), report: existsSync(report) ? readJunit(readFileSync(report, 'utf8')) : undefined };
  };
  const show = (name: string, result: RunRecord['result'], seconds: number, note: string | undefined, log: string) => {
    console.log(`${result === 'pass' ? 'pass ' : result === 'fail' ? 'FAIL ' : 'INCOMPLETE'} ${name} (${seconds}s${note ? `; ${note}` : ''})${result === 'pass' ? '' : `  → ${log}`}`);
    // On CI the log goes with the runner: its end goes into the job's output.
    if (process.env.CI && result !== 'pass' && existsSync(log)) console.log(readFileSync(log, 'utf8').split('\n').slice(-200).join('\n'));
  };

  for (const step of steps) {
    const mine = units.filter((u) => u.step === step);
    const log = join(LOGS, `${step.name}.log`);
    const engine = engineOf(step.name);
    const extra: { [key: string]: string } = {};
    if (engine && fonts.file) extra.FONTCONFIG_FILE = fonts.file;
    if (engine && !saidFonts) { console.log(`fonts: ${fonts.why}`); saidFonts = true; }
    const first = mine[0];
    if (!first) continue;

    if (step.skip) {
      if (first.kind !== 'producer' && mine.every(skips)) { kept += mine.length; console.log(`cached ${step.name} (${said(first)})`); continue; }
      for (const u of mine) { if (u.kind !== 'producer') remember(u, { result: 'incomplete', pass: 0, fail: 0, skip: 0 }, 0); incomplete.add(step.name); }
      writeFileSync(log, `${step.skip}\n`);
      console.log(`skip  ${step.name}: ${step.skip}`);
      continue;
    }

    if (first.kind === 'producer') {
      if (!noCache && !needed(first)) { kept++; console.log(`cached ${step.name} (nothing that runs needs it)`); continue; }
      const r = execute(step, extra, log);
      ran++;
      if (r.code !== 0) failed.add(step.name);
      show(step.name, r.code === 0 ? 'pass' : 'fail', r.seconds, step.note, log);
      // The build writes generated files that git tracks: hash what the steps after it will see.
      if (step.name === 'build') { state = treeState(); hasher = new Hasher(reg, state.blobs, env); }
      continue;
    }

    const groups = mine.filter((u) => u.kind === 'group');
    if (!groups.length) {
      const u = first;
      if (skips(u)) { kept++; console.log(`cached ${u.id} (${said(u)})`); continue; }
      const r = execute(step, extra, log);
      ran++;
      const v = verdict(r.code, r.report, hasOnly(hasher.closure(u.node).files));
      remember(u, v, r.seconds);
      if (v.result === 'fail') failed.add(u.id);
      if (v.result === 'incomplete') incomplete.add(u.id);
      show(u.id, v.result, r.seconds, step.note ?? (v.result === 'incomplete' ? `${v.skip} skipped, or a test file with .only` : undefined), log);
      continue;
    }

    // A split suite: the groups that changed run together, each with its own result; then the lists over all of them.
    const suite = groups[0]?.node.split(':')[0] ?? '';
    const split = SPLITS[suite];
    const lists = mine.find((u) => u.kind === 'results');
    const listsRun = !!lists && !skips(lists);
    const todo = groups.filter((g) => !skips(g) || (listsRun && !!split?.save && savedHash(step.name, suite, g.group ?? '') !== store.units[g.id]?.saved));
    const keptGroups = groups.filter((g) => !todo.includes(g));
    kept += keptGroups.length;
    if (keptGroups.length) {
      const dates = keptGroups.map((g) => store.units[g.id]?.date ?? '').sort();
      console.log(`cached ${step.name}: ${keptGroups.length} of ${groups.length} groups (passed ${dates[0]}${dates.length > 1 && dates.at(-1) !== dates[0] ? ` to ${dates.at(-1)}` : ''})`);
    }
    if (todo.length && split) {
      const dir = join(ROOT, RESULTS, step.name);
      mkdirSync(dir, { recursive: true });
      for (const g of todo) rmSync(join(dir, `${g.group}.json`), { force: true });
      const r = execute(step, { ...extra, [split.only]: todo.map((g) => g.group).join(','), ...(split.save ? { [split.save]: dir } : {}) }, log);
      const tags = groups.map((g) => g.group ?? '');
      const shared = r.report?.cases.filter((c) => !tags.some((t) => ofGroup(c.name, t))) ?? [];
      const only = hasOnly(hasher.closure(todo[0]?.node ?? '').files);
      for (const g of todo) {
        ran++;
        const own = r.report?.cases.filter((c) => ofGroup(c.name, g.group ?? '')) ?? [];
        const cases = [...own, ...shared];
        const report = r.report ? { tests: own.length ? cases.length : 0, failures: cases.filter((c) => !c.ok).length, skipped: cases.filter((c) => c.skipped).length, cases } : undefined;
        const v = verdict(r.code, report, only);
        const seconds = Math.round(own.reduce((t, c) => t + c.seconds, 0));
        remember(g, v, seconds, v.result === 'pass' ? savedHash(step.name, suite, g.group ?? '') : undefined);
        if (v.result === 'fail') failed.add(g.id);
        if (v.result === 'incomplete') incomplete.add(g.id);
        show(g.id, v.result, seconds, undefined, log);
      }
      console.log(`      ${step.name}: ${todo.length} group(s) in one run (${r.seconds}s)`);
    }
    if (lists && split?.from) {
      if (!listsRun) { kept++; console.log(`cached ${lists.id} (${said(lists)})`); continue; }
      const listLog = join(LOGS, `${step.name}-lists.log`);
      const r = execute(step, { ...extra, [split.from]: join(ROOT, RESULTS, step.name) }, listLog);
      ran++;
      const v = verdict(r.code, r.report, hasOnly(hasher.closure(lists.node).files));
      remember(lists, v, r.seconds);
      if (v.result === 'fail') failed.add(lists.id);
      if (v.result === 'incomplete') incomplete.add(lists.id);
      show(lists.id, v.result, r.seconds, undefined, listLog);
    }
  }
  const counts = `(${ran} run, ${kept} cached)`;
  if (failed.size > 0) console.log(`PREFLIGHT FAILED: ${[...failed].join(' ')} ${counts}`);
  else if (incomplete.size > 0) console.log(`PREFLIGHT INCOMPLETE: ${[...incomplete].join(' ')} ${counts}`);
  else console.log(`PREFLIGHT OK ${counts}`);
  process.exit(outcome(failed.size, incomplete.size, args.includes('--allow-incomplete')));
}
