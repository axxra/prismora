/**
 * The preflight's passes kept in the repository itself, on the branch `preflight-results`, so that every CI run (a
 * pull request, main after the merge, a later push) skips a unit another run already passed with the same inputs.
 * A pass is a unit's hash (its files and its environment, tools/preflight-cache.ts): it stands only for those.
 *
 *   bun tools/preflight-results.ts pull   the branch into `.preflight/results-branch`, which the preflight reads
 *                                         when a unit has no pass of its own for its hash (`adopt`)
 *   bun tools/preflight-results.ts push   this run's passes onto the branch
 *
 * The branch holds `passes/<unit>/<hash>.json` (the unit's record) and, for a group of a split suite,
 * `results/<unit>/<hash>.json` (what it saved for the suite's lists, whose hash the record has). It keeps a unit's
 * newest `KEEP` passes of the last `MAX_AGE_DAYS`, and is one commit without history: each push replaces it, with a
 * lease on the tip it read (a run that pushed in between is read again, not overwritten).
 *
 * Who can push can record a pass: the run's token can (`contents: write`), a pull request from a fork's cannot.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isRecord } from '../packages/elements/src/utils/validate';
import { cached, RESULTS, type RunRecord, sha, STORE, type Store, loadStore } from './preflight-records';

const ROOT = join(import.meta.dir, '..');
/** The branch the passes are kept on. */
export const BRANCH = 'preflight-results';
/** Where `pull` checks the branch out, and `adopt` reads it. */
export const CHECKOUT = '.preflight/results-branch';
/** Days a pass is kept: past them its files have changed too much for it to match again. */
export const MAX_AGE_DAYS = 60;
/** The passes a unit keeps on the branch: the newest. */
export const KEEP = 8;
/**
 * Attempts at a push another run's push got in before: the jobs of one run end together and push one after
 * another, each waiting a random while longer at every attempt.
 */
const ATTEMPTS = 20;

/** A unit's folder: its id with what a path cannot hold replaced. */
export const fileName = (id: string) => id.replace(/[:/]/g, '-');
const files = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir) : []);

/** Where a group's saved results are: `browser-props:pm-button` → `.preflight/results/browser-props/pm-button.json`. */
export function resultsFile(id: string, root = ROOT): string | undefined {
  const at = id.indexOf(':');
  return at > 0 ? join(root, RESULTS, id.slice(0, at), `${id.slice(at + 1)}.json`) : undefined;
}

/** A pass file read back, with its unit; `undefined` for one that is not a pass (cut short, another shape). */
export function readPass(text: string): { unit: string; record: RunRecord } | undefined {
  let v: unknown;
  try { v = JSON.parse(text); } catch { return undefined; }
  if (!isRecord(v)) return undefined;
  const { unit, hash, date, commit, tree, seconds, pass, skip, env, saved } = v;
  if (typeof unit !== 'string' || typeof hash !== 'string' || !/^[0-9a-f]{8,}$/.test(hash) || v.result !== 'pass') return undefined;
  const envOf: { [key: string]: string } = {};
  if (isRecord(env)) for (const [k, x] of Object.entries(env)) if (typeof x === 'string') envOf[k] = x;
  const record: RunRecord = {
    hash, result: 'pass', fail: 0,
    pass: typeof pass === 'number' ? pass : 0, skip: typeof skip === 'number' ? skip : 0, seconds: typeof seconds === 'number' ? seconds : 0,
    date: typeof date === 'string' ? date : '', commit: typeof commit === 'string' ? commit : '', tree: typeof tree === 'string' ? tree : '', env: envOf,
    ...(typeof saved === 'string' ? { saved } : {}),
  };
  return { unit, record };
}

/** Whether a pass's date (`2026-12-16 14:05`, as the preflight writes it) is older than `MAX_AGE_DAYS`, or no date. */
export function expired(date: string, now: Date): boolean {
  const at = Date.parse(date.replace(' ', 'T'));
  return !Number.isFinite(at) || now.getTime() - at > MAX_AGE_DAYS * 86_400_000;
}

/**
 * Takes the branch's pass of a unit at this hash into the store when the store has none of its own, and a group's
 * saved results with it (a pass whose results are missing or differ is not taken: the lists would read others).
 * Returns whether it took one.
 */
export function adopt(store: Store, id: string, hash: string, root = ROOT): boolean {
  if (cached(store.units[id], hash, id, false)) return false;
  const file = join(root, CHECKOUT, 'passes', fileName(id), `${hash}.json`);
  if (!existsSync(file)) return false;
  const kept = readPass(readFileSync(file, 'utf8'));
  if (!kept || kept.unit !== id || kept.record.hash !== hash) return false;
  if (kept.record.saved !== undefined) {
    const from = join(root, CHECKOUT, 'results', fileName(id), `${hash}.json`);
    const to = resultsFile(id, root);
    if (!to || !existsSync(from) || sha(readFileSync(from)) !== kept.record.saved) return false;
    mkdirSync(join(to, '..'), { recursive: true });
    copyFileSync(from, to);
  }
  store.units[id] = kept.record;
  return true;
}

/**
 * Writes the store's passes that a checkout of the branch (`dir`) does not have yet, a group's with the results it
 * saved, and prunes the branch. Returns how many passes were written.
 */
export function exportPasses(dir: string, store: Store, now = new Date(), root = ROOT): number {
  let written = 0;
  for (const [id, r] of Object.entries(store.units)) {
    if (!/^[a-zA-Z0-9_-]+(?::[a-zA-Z0-9_-]+)?$/.test(id) || !/^[0-9a-f]{8,64}$/.test(r.hash)) continue;
    if (r.result !== 'pass' || expired(r.date, now)) continue;
    const to = join(dir, 'passes', fileName(id), `${r.hash}.json`);
    if (existsSync(to)) continue;
    if (r.saved !== undefined) {
      // The results on disk are the last run's: a pass whose own are gone is not one another run can use.
      const from = resultsFile(id, root);
      if (!from || !existsSync(from) || sha(readFileSync(from)) !== r.saved) continue;
      mkdirSync(join(dir, 'results', fileName(id)), { recursive: true });
      copyFileSync(from, join(dir, 'results', fileName(id), `${r.hash}.json`));
    }
    mkdirSync(join(dir, 'passes', fileName(id)), { recursive: true });
    writeFileSync(to, `${JSON.stringify({ unit: id, ...r })}\n`);
    written++;
  }
  prune(dir, now);
  return written;
}

/** Drops the passes of a checkout (and their results) past `MAX_AGE_DAYS`, past a unit's newest `KEEP`, or unreadable. */
export function prune(dir: string, now: Date): void {
  const drop = (unitDir: string, name: string) => {
    rmSync(join(dir, 'passes', unitDir, name));
    rmSync(join(dir, 'results', unitDir, name), { force: true });
  };
  for (const unitDir of files(join(dir, 'passes'))) {
    const kept: { name: string; date: string }[] = [];
    for (const name of files(join(dir, 'passes', unitDir))) {
      const pass = readPass(readFileSync(join(dir, 'passes', unitDir, name), 'utf8'));
      if (pass && !expired(pass.record.date, now)) kept.push({ name, date: pass.record.date });
      else drop(unitDir, name);
    }
    // The dates sort as text (`2026-12-16 14:05`): newest first.
    kept.sort((a, b) => b.date.localeCompare(a.date));
    for (const { name } of kept.slice(KEEP)) drop(unitDir, name);
  }
  // Results whose pass is gone (another run's prune, a cut-short push).
  for (const unitDir of files(join(dir, 'results')))
    for (const name of files(join(dir, 'results', unitDir)))
      if (!existsSync(join(dir, 'passes', unitDir, name))) rmSync(join(dir, 'results', unitDir, name));
}

/** The runs in a folder of downloaded artifacts: one folder each (`passes-<job>`), or the folder itself, where the download action puts a single one. */
export const downloaded = (dir: string): string[] =>
  [dir, ...files(dir).filter((name) => /^passes-[a-z0-9-]+$/.test(name)).map((name) => join(dir, name))].filter((run) => existsSync(join(run, STORE)));

/** Runs git in `cwd`; its output, or `undefined` when it failed. */
function git(cwd: string, ...args: string[]): string | undefined {
  const r = Bun.spawnSync(['git', ...args], { cwd, stdout: 'pipe', stderr: 'pipe' });
  return r.exitCode === 0 ? r.stdout.toString().trim() : undefined;
}

/** The header git sends GitHub the run's token in, as `actions/checkout` sets it. */
const HEADER = 'http.https://github.com/.extraheader';

/** The header with `GITHUB_TOKEN` (CI), else the one `root`'s checkout has (none locally: git's own credentials). */
export function authHeader(root: string, env: { [key: string]: string | undefined }): string | undefined {
  const token = env.GITHUB_TOKEN;
  if (token) return `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`;
  return git(root, 'config', '--get', HEADER);
}

/** Makes `dir` a checkout of the branch's tip on `remote`, or an empty one without a branch. Returns the tip, `''` without. */
function checkout(root: string, dir: string, remote: string): string {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  git(dir, 'init', '--quiet');
  git(dir, 'remote', 'add', 'origin', remote);
  const header = authHeader(root, process.env);
  if (header) git(dir, 'config', HEADER, header);
  if (git(dir, 'fetch', '--quiet', '--depth=1', 'origin', BRANCH) === undefined) return '';
  git(dir, 'checkout', '--quiet', '-B', BRANCH, 'FETCH_HEAD');
  return git(dir, 'rev-parse', 'HEAD') ?? '';
}

/** `pull`: the branch into `CHECKOUT`. Returns how many passes it has; 0 without a remote or a branch. */
export function pull(root = ROOT, remote = git(root, 'remote', 'get-url', 'origin')): number {
  if (!remote) return 0;
  const dir = join(root, CHECKOUT);
  checkout(root, dir, remote);
  return files(join(dir, 'passes')).reduce((n, u) => n + files(join(dir, 'passes', u)).length, 0);
}

/** `push`: this run's passes onto the branch, again from its new tip when another run pushed first. */
export function push(root = ROOT, remote = git(root, 'remote', 'get-url', 'origin'), now = new Date(), stores: string[] = [root]): number {
  if (!remote) return 0;
  const dir = join(root, CHECKOUT);
  const sources = stores.map((path) => ({ path, store: loadStore(path) }));
  const bot = ['-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com'];
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    if (attempt > 1) Bun.sleepSync(Math.random() * 1000 * attempt);
    const tip = checkout(root, dir, remote);
    let written = 0;
    for (const { path, store } of sources) written += exportPasses(dir, store, now, path);
    git(dir, 'add', '--all');
    const tree = git(dir, 'write-tree');
    if (!tree) throw new Error('preflight-results: git write-tree failed');
    if (tip && tree === git(dir, 'rev-parse', `${tip}^{tree}`)) return 0;
    // One commit, no parent: the branch never keeps the passes of the past.
    const commit = git(dir, ...bot, 'commit-tree', tree, '-m', `preflight: ${written} new pass(es)`);
    if (!commit) throw new Error('preflight-results: git commit-tree failed');
    if (git(dir, 'push', '--quiet', `--force-with-lease=refs/heads/${BRANCH}:${tip}`, 'origin', `${commit}:refs/heads/${BRANCH}`) !== undefined) return written;
  }
  throw new Error(`preflight-results: the push failed ${ATTEMPTS} times`);
}

if (import.meta.main) {
  const mode = process.argv[2];
  if (mode === 'pull') console.log(`preflight-results: ${pull()} pass(es) on ${BRANCH}`);
  else if (mode === 'push') {
    try {
      const artifacts = process.argv[3];
      const dirs = artifacts ? downloaded(artifacts) : [ROOT];
      console.log(`preflight-results: ${push(ROOT, undefined, new Date(), dirs)} new pass(es) onto ${BRANCH}`); }
    // A pass not kept only runs again: never a reason for CI to fail.
    catch (e) { console.log(`::warning::${e instanceof Error ? e.message : String(e)}`); }
  } else {
    console.error('Usage: bun tools/preflight-results.ts pull|push');
    process.exit(2);
  }
}
