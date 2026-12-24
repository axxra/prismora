/**
 * The preflight's passes on the branch `preflight-results` (tools/preflight-results.ts): what one run pushes another
 * pulls and skips, a group with the results it saved; the branch stays one commit, bounded in passes and age; a file
 * that is not a pass is never read as one; and every CI job that runs the preflight reads the branch and writes it.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cached, RESULTS, type RunRecord, sha, type Store } from './preflight-cache';
import { adopt, authHeader, BRANCH, CHECKOUT, downloaded, expired, exportPasses, KEEP, MAX_AGE_DAYS, prune, pull, push, readPass, resultsFile } from './preflight-results';

const NOW = new Date('2026-12-16T12:00:00');
const TODAY = '2026-12-16 10:00';
const temp = (name: string) => mkdtempSync(join(tmpdir(), `preflight-results-${name}-`));

const git = (cwd: string, ...args: string[]) => {
  const r = Bun.spawnSync(['git', '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, stdout: 'pipe', stderr: 'pipe' });
  if (r.exitCode !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr.toString()}`);
  return r.stdout.toString().trim();
};

const passed = (hash: string, extra: Partial<RunRecord> = {}): RunRecord => ({
  hash, result: 'pass', pass: 3, fail: 0, skip: 0, seconds: 2, date: TODAY, commit: 'c0ffee', tree: 'beef', env: { bun: '1.4' }, ...extra,
});

/** Writes a pass file into a checkout of the branch. */
function writePass(dir: string, unit: string, record: RunRecord) {
  const unitDir = join(dir, 'passes', unit.replace(/[:/]/g, '-'));
  mkdirSync(unitDir, { recursive: true });
  writeFileSync(join(unitDir, `${record.hash}.json`), JSON.stringify({ unit, ...record }));
}

/** A work tree with one commit whose `origin` is `origin`. */
function workTree(origin: string) {
  const root = temp('root');
  git(root, 'init', '--quiet');
  writeFileSync(join(root, 'a.txt'), 'a');
  git(root, 'add', 'a.txt');
  git(root, 'commit', '--quiet', '-m', 'a');
  git(root, 'remote', 'add', 'origin', origin);
  return root;
}

describe('a pass file', () => {
  test('is read only when it is a pass', () => {
    const good = { unit: 'typecheck', ...passed('abcdef12') };
    expect(readPass(JSON.stringify(good))).toEqual({ unit: 'typecheck', record: passed('abcdef12') });
    expect(readPass('{"unit":')).toBeUndefined();
    expect(readPass('[]')).toBeUndefined();
    expect(readPass(JSON.stringify({ ...good, result: 'fail' }))).toBeUndefined();
    expect(readPass(JSON.stringify({ ...good, unit: 1 }))).toBeUndefined();
    // A hash names files: hex digits only, so never a path.
    expect(readPass(JSON.stringify({ ...good, hash: '../../x' }))).toBeUndefined();
    // A failure count is never carried over: a pass has none.
    expect(readPass(JSON.stringify({ ...good, fail: 2 }))?.record.fail).toBe(0);
  });

  test('expires after MAX_AGE_DAYS, or at once without a date', () => {
    const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toLocaleString('sv').slice(0, 16);
    expect(expired(daysAgo(MAX_AGE_DAYS - 1), NOW)).toBe(false);
    expect(expired(daysAgo(MAX_AGE_DAYS + 1), NOW)).toBe(true);
    expect(expired('', NOW)).toBe(true);
  });

  test('a group’s saved results are where the preflight writes them', () => {
    expect(resultsFile('browser-props:pm-button', '/r')).toBe(join('/r', RESULTS, 'browser-props', 'pm-button.json'));
    expect(resultsFile('typecheck', '/r')).toBeUndefined();
  });
});

describe('adopting a pass', () => {
  test('a unit without its own pass for the hash takes the branch’s; one with its own keeps it', () => {
    const root = temp('root');
    writePass(join(root, CHECKOUT), 'typecheck', passed('abcdef12'));
    const store: Store = { units: { typecheck: { ...passed('11111111'), result: 'fail', fail: 1 } } };
    expect(adopt(store, 'typecheck', 'abcdef12', root)).toBe(true);
    expect(cached(store.units.typecheck, 'abcdef12', 'typecheck', false)).toBe(true);
    // Its own pass already: nothing taken.
    expect(adopt(store, 'typecheck', 'abcdef12', root)).toBe(false);
    // No pass for this hash.
    expect(adopt(store, 'typecheck', 'abcdef13', root)).toBe(false);
  });

  test('a group comes with the results it saved, and without them not at all', () => {
    const root = temp('root');
    const id = 'browser-props:pm-button';
    const results = '{"props":["size"]}';
    writePass(join(root, CHECKOUT), id, passed('abcdef12', { saved: sha(results) }));
    const store: Store = { units: {} };
    // The results are not on the branch.
    expect(adopt(store, id, 'abcdef12', root)).toBe(false);
    mkdirSync(join(root, CHECKOUT, 'results', 'browser-props-pm-button'), { recursive: true });
    writeFileSync(join(root, CHECKOUT, 'results', 'browser-props-pm-button', 'abcdef12.json'), '{"props":[]}');
    // Other results than the pass saved.
    expect(adopt(store, id, 'abcdef12', root)).toBe(false);
    writeFileSync(join(root, CHECKOUT, 'results', 'browser-props-pm-button', 'abcdef12.json'), results);
    expect(adopt(store, id, 'abcdef12', root)).toBe(true);
    expect(readFileSync(resultsFile(id, root) ?? '', 'utf8')).toBe(results);
  });

  test('a file in the wrong place is not a pass', () => {
    const root = temp('root');
    const dir = join(root, CHECKOUT);
    writePass(dir, 'lint', passed('abcdef12'));
    // The pass of lint, in typecheck's folder.
    mkdirSync(join(dir, 'passes', 'typecheck'));
    writeFileSync(join(dir, 'passes', 'typecheck', 'abcdef12.json'), readFileSync(join(dir, 'passes', 'lint', 'abcdef12.json')));
    expect(adopt({ units: {} }, 'typecheck', 'abcdef12', root)).toBe(false);
  });
});

describe('the branch', () => {
  test('gets the store’s passes, a group’s with its results, and not a group whose results are gone', () => {
    const root = temp('root');
    const branch = temp('branch');
    const results = '{"props":["size"]}';
    const store: Store = {
      units: {
        typecheck: passed('abcdef12'),
        lint: { ...passed('22222222'), result: 'fail', fail: 1 },
        'browser-props:pm-button': passed('33333333', { saved: sha(results) }),
        'browser-props:pm-card': passed('44444444', { saved: sha('gone') }),
      },
    };
    mkdirSync(join(root, RESULTS, 'browser-props'), { recursive: true });
    writeFileSync(join(root, RESULTS, 'browser-props', 'pm-button.json'), results);
    expect(exportPasses(branch, store, NOW, root)).toBe(2);
    expect(exportPasses(branch, store, NOW, root)).toBe(0);
    expect(readdirSync(join(branch, 'passes')).sort()).toEqual(['browser-props-pm-button', 'typecheck']);
    expect(readFileSync(join(branch, 'results', 'browser-props-pm-button', '33333333.json'), 'utf8')).toBe(results);
  });

  test('keeps a unit’s newest KEEP passes of the last MAX_AGE_DAYS, and their results only', () => {
    const dir = temp('branch');
    const hashes = Array.from({ length: KEEP + 2 }, (_, i) => `${String(i).padStart(2, '0')}abcdef`);
    hashes.forEach((h, i) => writePass(dir, 'a:b', passed(h, { date: `2026-12-${String(i + 1).padStart(2, '0')} 10:00` })));
    writePass(dir, 'lint', passed('aaaaaaaa', { date: '2026-01-01 10:00' }));
    writeFileSync(join(dir, 'passes', 'lint', 'bbbbbbbb.json'), 'not json');
    mkdirSync(join(dir, 'results', 'a-b'), { recursive: true });
    for (const h of [...hashes, 'ffffffff']) writeFileSync(join(dir, 'results', 'a-b', `${h}.json`), '');
    prune(dir, NOW);
    const newest = hashes.slice(2).map((h) => `${h}.json`).sort();
    expect(readdirSync(join(dir, 'passes', 'a-b')).sort()).toEqual(newest);
    expect(readdirSync(join(dir, 'passes', 'lint'))).toEqual([]);
    expect(readdirSync(join(dir, 'results', 'a-b')).sort()).toEqual(newest);
  });

  test('what one run pushes, another pulls and adopts; the branch stays one commit', () => {
    const origin = temp('origin');
    git(origin, 'init', '--quiet', '--bare');
    const a = workTree(origin);
    const b = workTree(origin);
    expect(pull(a, origin)).toBe(0);
    mkdirSync(join(a, '.preflight'), { recursive: true });
    writeFileSync(join(a, '.preflight/status.json'), JSON.stringify({ units: { typecheck: passed('abcdef12') } }));
    expect(push(a, origin, NOW)).toBe(1);
    const tip = git(origin, 'rev-parse', BRANCH);
    // Nothing new: no commit.
    expect(push(a, origin, NOW)).toBe(0);
    expect(git(origin, 'rev-parse', BRANCH)).toBe(tip);

    expect(pull(b, origin)).toBe(1);
    const store: Store = { units: {} };
    expect(adopt(store, 'typecheck', 'abcdef12', b)).toBe(true);
    mkdirSync(join(b, '.preflight'), { recursive: true });
    writeFileSync(join(b, '.preflight/status.json'), JSON.stringify({ units: { ...store.units, lint: passed('12345678') } }));
    expect(push(b, origin, NOW)).toBe(1);
    expect(git(origin, 'rev-list', '--count', BRANCH)).toBe('1');
    expect(git(origin, 'ls-tree', '-r', '--name-only', BRANCH).split('\n').sort()).toEqual(['passes/lint/12345678.json', 'passes/typecheck/abcdef12.json']);
  });

  test('without a remote there is nothing to pull or push', () => {
    const root = temp('lonely');
    git(root, 'init', '--quiet');
    expect(pull(root)).toBe(0);
    expect(push(root)).toBe(0);
    expect(existsSync(join(root, CHECKOUT))).toBe(false);
  });

  test('CI’s token is sent as actions/checkout sends it', () => {
    expect(authHeader(temp('root'), { GITHUB_TOKEN: 'tok' })).toBe(`AUTHORIZATION: basic ${btoa('x-access-token:tok')}`);
  });
});

test('the passes of one job alone are found where the download puts them, as those of several are', () => {
  const run = (dir: string) => { mkdirSync(join(dir, '.preflight'), { recursive: true }); writeFileSync(join(dir, '.preflight/status.json'), '{"units":{}}'); return dir; };
  const one = run(temp('one'));
  expect(downloaded(one)).toEqual([one]);
  const several = temp('several');
  const runs = ['passes-chrome-basics', 'passes-webkit-site'].map((name) => run(join(several, name)));
  run(join(several, 'coverage'));
  mkdirSync(join(several, 'passes-cut-short'));
  expect(downloaded(several).sort()).toEqual(runs);
  expect(downloaded(temp('none'))).toEqual([]);
});

test('every CI job that runs the preflight can read results but only the isolated writer can publish them', () => {
  const ci = readFileSync(join(import.meta.dir, '../.github/workflows/ci.yml'), 'utf8');
  const jobs = ci.split(/\n {2}(?=[a-z-]+:\n)/).filter((j) => j.includes('bun run preflight'));
  expect(jobs.length).toBeGreaterThan(0);
  for (const job of jobs) {
    const at = (s: string) => job.indexOf(s);
    expect(job).not.toContain('contents: write');
    expect(job).toContain('persist-credentials: false');
    expect(at('preflight-results.ts pull')).toBeGreaterThan(-1);
    expect(at('preflight-results.ts pull')).toBeLessThan(at('bun run preflight'));
    expect(at('actions/upload-artifact')).toBeGreaterThan(at('bun run preflight'));
    expect(job).not.toContain('actions/cache');
  }
  const writer = ci.split('\n  record:\n')[1] ?? '';
  expect(writer).toContain('contents: write');
  expect(writer).toContain('github.event.pull_request.base.sha');
  expect(writer).toContain("hashFiles('incoming/**/.preflight/status.json')");
  expect(writer).toContain('preflight-results.ts push incoming');
  expect(writer).not.toContain('bun install');
});
