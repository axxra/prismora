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
 * Every step runs, also after one has failed, and the last line names the failures: `PREFLIGHT OK`,
 * `PREFLIGHT FAILED: <steps>`, or `PREFLIGHT INCOMPLETE: <steps>` when nothing failed and a step could not run here
 * (no CodeQL CLI). Each step's output is in `.preflight/<step>.log`. `PREFLIGHT_WRAP` is put in front of every
 * command (a memory limit, a lock).
 *
 * The browser suites draw with CI's fonts here when DejaVu Sans is installed (tools/ci-fonts.conf, Linux).
 *
 * The suites are read from ci.yml, never listed here, and packages/mcp/test/drift.test.ts fails when ci.yml gets a
 * job or a step that this script does not run.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findCli, HOW_TO_INSTALL } from './codeql';

const ROOT = join(import.meta.dir, '..');
const LOGS = join(ROOT, '.preflight');

/** One check. `ci` is the text of the `run:` line of ci.yml it stands for, where that differs from the command. */
export interface Step {
  name: string;
  cmd?: string[];
  env?: Record<string, string>;
  ci?: string;
  /** Run in this process, before the command (or in its place): a message when the step fails. */
  check?: () => string | undefined;
  /** Why the step cannot run on this machine: it is then neither passed nor failed. */
  skip?: string;
  /** Said after the result: what this run did not cover that CI does. */
  note?: string;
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
export const JOBS: Record<string, string> = { check: '', browser: '--browser', engines: '--engines' };

/**
 * Steps of ci.yml with nothing to run here, each with its reason. The text is the start of the step's `run:` line.
 */
export const NOT_HERE: Record<string, string> = {
  'echo "path=$(command -v google-chrome': 'it finds Chrome on the runner; here CHROME_PATH or /usr/bin/google-chrome is used (tests/serve.ts)',
  'npm install --global "bun@': 'it puts Bun in Playwright\'s image; here Bun is what runs this script',
  'echo "version=$(node -p "require(\'playwright-core/package.json\').version")"': 'it tells the engines job which image to take; here the browsers are the ones `bunx playwright-core install` gave the installed version',
};

/** Whether the browser suites draw with CI's fonts here, and why not. */
export function fontsHere(): { file?: string; why: string } {
  if (process.platform !== 'linux') return { why: 'not Linux: the browsers do not read fontconfig here' };
  const found = Bun.spawnSync(['fc-list', 'DejaVu Sans'], { stdout: 'pipe', stderr: 'pipe' });
  if (found.exitCode !== 0 || !found.stdout.toString().trim()) return { why: 'DejaVu Sans is not installed (fonts-dejavu-core): the browser suites draw with this machine\'s fonts, which may be narrower than CI\'s' };
  return { file: join(ROOT, 'tools/ci-fonts.conf'), why: 'tools/ci-fonts.conf: DejaVu Sans for system-ui, sans-serif and Ubuntu, as on CI\'s runner' };
}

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
  const steps: Step[] = [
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
  ];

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
  if (options.browser) for (const name of chosen(matrix(job(ci, 'browser'), 'suite'))) steps.push(suite(name));
  for (const engine of engines) for (const name of chosen(matrix(job(ci, 'engines'), 'suite'))) steps.push(suite(name, engine));

  if (options.codeql) steps.push({ name: 'codeql', cmd: ['bun', 'tools/codeql.ts'], ...(findCli() ? {} : { skip: HOW_TO_INSTALL }) });
  return steps;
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
  };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const known = ['--browser', '--engines', '--slow', '--codeql'];
  const unknown = args.filter((a) => a.startsWith('--') && !known.includes(a.split('=')[0] ?? ''));
  const chosen = options(args);
  const ci = readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8');
  const all = new Set([...matrix(job(ci, 'browser'), 'suite'), ...matrix(job(ci, 'engines'), 'suite')]);
  const noSuite = chosen.suites.filter((s) => !all.has(s));
  if (unknown.length || noSuite.length || !Number.isInteger(chosen.slow) || chosen.slow < 0 || (chosen.suites.length && !chosen.browser && !chosen.engines) || (chosen.slow && !chosen.browser && !chosen.engines)) {
    if (unknown.length) console.error(`Unknown: ${unknown.join(' ')}. The flags are ${known.join(', ')}.`);
    if (noSuite.length) console.error(`Not a suite of ci.yml: ${noSuite.join(' ')}.`);
    if ((chosen.suites.length || chosen.slow) && !chosen.browser && !chosen.engines) console.error('Suite names and --slow go with --browser or --engines.');
    if (!Number.isInteger(chosen.slow) || chosen.slow < 0) console.error('--slow=<n>: the number of processor threads, 1 or more.');
    process.exit(2);
  }

  const wrap = (process.env.PREFLIGHT_WRAP ?? '').split(' ').filter(Boolean);
  mkdirSync(LOGS, { recursive: true });
  const failed: string[] = [];
  const skipped: string[] = [];
  const fonts = fontsHere();
  let saidFonts = false;
  for (const step of plan(chosen, ci)) {
    const log = join(LOGS, `${step.name}.log`);
    // CI's runner draws text in DejaVu Sans: the browser suites do here too, where it is installed.
    const browser = /^(browser|firefox|webkit)-/.test(step.name);
    if (browser && !saidFonts) { console.log(`fonts: ${fonts.why}`); saidFonts = true; }
    const env = { ...step.env, ...(browser && fonts.file ? { FONTCONFIG_FILE: fonts.file } : {}) };
    if (step.skip) {
      skipped.push(step.name);
      writeFileSync(log, `${step.skip}\n`);
      console.log(`skip  ${step.name}: ${step.skip}`);
      continue;
    }
    const started = performance.now();
    let output = '';
    let ok = true;
    const problem = step.check?.();
    if (problem !== undefined) { ok = false; output += `${problem}\n`; }
    if (ok && step.cmd) {
      const run = Bun.spawnSync([...wrap, ...step.cmd], { cwd: ROOT, stdout: 'pipe', stderr: 'pipe', env: { ...process.env, ...env } });
      output += `$ ${Object.entries(env).map(([k, v]) => `${k}=${v} `).join('')}${step.cmd.join(' ')}\n${run.stdout.toString()}${run.stderr.toString()}`;
      ok = run.exitCode === 0;
    }
    writeFileSync(log, output);
    if (!ok) failed.push(step.name);
    const seconds = Math.round((performance.now() - started) / 1000);
    console.log(`${ok ? 'pass' : 'FAIL'}  ${step.name} (${seconds}s${step.note ? `; ${step.note}` : ''})${ok ? '' : `  → ${log}`}`);
  }
  if (failed.length > 0) {
    console.log(`PREFLIGHT FAILED: ${failed.join(' ')}`);
    process.exit(1);
  }
  if (skipped.length > 0) {
    console.log(`PREFLIGHT INCOMPLETE: ${skipped.join(' ')}`);
    process.exit(2);
  }
  console.log('PREFLIGHT OK');
}
