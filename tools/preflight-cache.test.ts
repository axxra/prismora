/**
 * The preflight's memory (tools/preflight-cache.ts): a change reaches exactly the units that use it, the outside
 * inputs are in every hash they can change, and only a whole pass is ever reused.
 */
import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { job, matrix, options, outcome, plan, usageErrors } from './preflight';
import { cached, engineOf, envKeys, expand, Hasher, hasOnly, loadStore, ofGroup, readJunit, type RunRecord, treeState, verdict } from './preflight-cache';
import { generate } from './registry';

const ROOT = join(import.meta.dir, '..');
const ci = readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8');
const reg = generate();
const units = expand(plan({ browser: true, engines: [], slow: 0, codeql: true, suites: [] }, ci), reg);
const { blobs } = treeState();
const ENV = {
  lockfile: 'lock-1', bun: '1.4.5', node: 'v24', os: 'linux', scripts: 'scripts-1', fonts: 'conf-1', slow: 'all threads', base: 'base-1', codeql: 'codeql-1',
  'browser chromium': 'Chrome 1', 'browser firefox': 'Firefox 1', 'browser webkit': 'WebKit 1',
};
const hashes = (b: Map<string, string>, env: { [key: string]: string } = ENV) => {
  const h = new Hasher(reg, b, env);
  return new Map(units.map((u) => [u.id, h.hash(u, units)]));
};
const base = hashes(blobs);
/** The units whose hash changes when these files change. */
const changedBy = (files: string[]) => {
  const b = new Map(blobs);
  for (const f of files) b.set(f, `changed ${b.get(f)}`);
  const after = hashes(b);
  return new Set(units.filter((u) => after.get(u.id) !== base.get(u.id)).map((u) => u.id));
};
/** The units that reach a file in the registry (a results unit also through its groups). */
const reaching = (file: string) => {
  const h = new Hasher(reg, blobs, ENV);
  const direct = units.filter((u) => h.closure(u.node).files.has(file));
  const lists = units.filter((u) => u.kind === 'results' && direct.some((d) => d.kind === 'group' && d.step === u.step));
  return new Set([...direct, ...lists].map((u) => u.id));
};

describe('hashes', () => {
  test('every unit of the preflight is there: steps, a suite per engine, a group per element', () => {
    const engines = matrix(job(ci, 'engines'), 'browser');
    expect(engines.length).toBeGreaterThan(0);
    expect(units.some((u) => u.id === 'webkit-components')).toBe(true);
    expect(units.some((u) => u.id === 'browser-props:pm-tabs' && u.kind === 'group')).toBe(true);
    expect(units.some((u) => u.id === 'browser-props:lists' && u.kind === 'results')).toBe(true);
    expect(engineOf('firefox-site')).toBe('firefox');
    expect(engineOf('browser-site')).toBe('chromium');
  });

  for (const file of ['packages/elements/src/components/kbd.ts', 'packages/elements/src/components/form-control.ts', 'tests/components.test.ts', 'docs/RELEASING.md', 'apps/site/src/routes/generator/+page.tsx']) {
    test(`a change in ${file} changes the hash of every unit that reaches it, and of no other`, () => {
      const changed = changedBy([file]);
      expect([...changed].sort()).toEqual([...reaching(file)].sort());
      expect(changed.size).toBeGreaterThan(0);
      expect(changed.size).toBeLessThan(units.length);
    });
  }

  test('an element\'s change runs its own group again, and the suites that load every element, not the other groups', () => {
    const changed = changedBy(['packages/elements/src/components/rating.ts']);
    expect(changed.has('browser-props:pm-rating')).toBe(true);
    expect(changed.has('browser-props:lists')).toBe(true);
    expect(changed.has('webkit-components')).toBe(true);
    expect(changed.has('browser-props:pm-tabs')).toBe(false);
    expect(changed.has('install')).toBe(true);
  });

  test('a docs change runs the steps that read every file, not a browser suite', () => {
    const changed = changedBy(['docs/RELEASING.md']);
    expect(changed.has('unit')).toBe(true);
    expect([...changed].filter((id) => units.find((u) => u.id === id)?.engine)).toEqual([]);
  });

  test('the lockfile, Bun and the system are in every unit\'s hash; a browser\'s version only in its own units', () => {
    for (const u of units) expect(envKeys(u)).toEqual(expect.arrayContaining(['lockfile', 'bun', 'node', 'os', 'scripts']));
    const lock = hashes(blobs, { ...ENV, lockfile: 'lock-2' });
    expect(units.filter((u) => lock.get(u.id) === base.get(u.id)).map((u) => u.id)).toEqual([]);
    const webkit = hashes(blobs, { ...ENV, 'browser webkit': 'WebKit 2' });
    const moved = units.filter((u) => webkit.get(u.id) !== base.get(u.id));
    expect(moved.length).toBeGreaterThan(0);
    expect(moved.every((u) => u.engine === 'webkit')).toBe(true);
    const fonts = hashes(blobs, { ...ENV, fonts: 'conf-2' });
    expect(units.filter((u) => (fonts.get(u.id) !== base.get(u.id)) !== !!u.engine).map((u) => u.id)).toEqual([]);
  });

  test('the fonts file and the preflight\'s own scripts are inputs too', () => {
    const one = units.find((u) => u.id === 'browser-basics');
    if (!one) throw new Error('no browser-basics');
    expect(envKeys(one)).toEqual(expect.arrayContaining(['browser chromium', 'fonts', 'slow']));
    expect(envKeys(units.find((u) => u.id === 'codeql') ?? one)).toContain('codeql');
    expect(envKeys(units.find((u) => u.id === 'feature-docs') ?? one)).toContain('base');
  });
});

describe('results', () => {
  const record = (result: RunRecord['result'], hash: string): RunRecord => ({ hash, result, pass: 1, fail: 0, skip: 0, seconds: 1, date: '', commit: '', tree: '', env: {} });

  test('only a pass with the same hash is reused; --no-cache reuses nothing', () => {
    expect(cached(record('pass', 'a'), 'a', 'unit', false)).toBe(true);
    expect(cached(record('pass', 'a'), 'b', 'unit', false)).toBe(false);
    expect(cached(record('fail', 'a'), 'a', 'unit', false)).toBe(false);
    expect(cached(record('incomplete', 'a'), 'a', 'unit', false)).toBe(false);
    expect(cached(undefined, 'a', 'unit', false)).toBe(false);
    expect(cached(record('pass', 'a'), 'a', 'unit', true)).toBe(false);
  });

  test('a failure, a skipped test, a run with .only or none at all is not a pass', () => {
    const report = (tests: number, failures: number, skipped: number) => ({ tests, failures, skipped, cases: [] });
    expect(verdict(0, report(3, 0, 0), []).result).toBe('pass');
    expect(verdict(1, report(3, 0, 0), []).result).toBe('fail');
    expect(verdict(0, report(3, 1, 0), []).result).toBe('fail');
    expect(verdict(0, report(3, 0, 1), []).result).toBe('incomplete');
    expect(verdict(0, report(0, 0, 0), []).result).toBe('incomplete');
    expect(verdict(0, report(3, 0, 0), ['tests/x.test.ts']).result).toBe('incomplete');
    expect(verdict(0, undefined, []).result).toBe('pass');
    expect(verdict(2, undefined, []).result).toBe('fail');
  });

  test('a test file with .only is found', () => {
    expect(hasOnly(['tools/preflight-cache.test.ts', 'tools/registry.test.ts', 'tools/missing.test.ts'])).toEqual([]);
  });

  test('the JUnit report of `bun test` gives each test case, and a group its own cases', () => {
    const xml = `<testsuites name="bun test" tests="3" failures="1" skipped="1"><testsuite name="x">
      <testcase name="pm-tabs" classname="every attribute of every element" time="2.5" />
      <testcase name="pm-tab: &quot;x&quot;" classname="a" time="1"><failure message="no">no</failure></testcase>
      <testcase name="later" classname="" time="0"><skipped /></testcase></testsuite></testsuites>`;
    const r = readJunit(xml);
    expect([r.tests, r.failures, r.skipped]).toEqual([3, 1, 1]);
    expect(r.cases.map((c) => [c.name, c.ok, c.skipped, c.seconds])).toEqual([['pm-tabs', true, false, 2.5], ['pm-tab: "x"', false, false, 1], ['later', true, true, 0]]);
    expect(ofGroup('pm-tabs', 'pm-tabs')).toBe(true);
    expect(ofGroup('pm-tabs: the preview fits', 'pm-tabs')).toBe(true);
    expect(ofGroup('pm-tabs', 'pm-tab')).toBe(false);
  });

  for (const flags of [[], ['--browser', '--engines']]) {
    test(`--no-cache lists every unit in the full registry for ${flags.join(' ') || 'the default plan'}`, () => {
      const args = [...flags, '--affected', '--no-cache'];
      const r = Bun.spawnSync([process.execPath, join(ROOT, 'tools/preflight.ts'), ...args], { cwd: ROOT, stdout: 'pipe', stderr: 'pipe' });
      expect(r.exitCode, r.stderr.toString()).toBe(0);
      const expected = expand(plan(options(args), ci), reg);
      const lines = r.stdout.toString().trim().split('\n');
      expect(lines.pop()).toContain(`AFFECTED: ${expected.length} to run, 0 cached`);
      expect(lines).toEqual(expected.map((u) => `${u.id}${u.engine ? ` (${u.engine})` : ''}: ${u.kind === 'producer' ? 'it makes what the units below test' : '--no-cache'}`));
    });
  }

  test("--no-check, CI's suite jobs: the install, the builds the suite needs, and the suite, none of the check job", () => {
    const chosen = options(['--browser', '--no-check', 'basics']);
    expect(plan(chosen, ci).map((s) => s.name)).toEqual(['install', 'build', 'build-apps', 'browser-basics']);
    const engine = options(['--engines=firefox', '--no-check', 'basics']);
    expect(plan(engine, ci).map((s) => s.name)).toEqual(['install', 'build', 'build-apps', 'firefox-basics']);
    // Without the flag, the check job's steps as before.
    expect(plan(options(['--browser', 'basics']), ci).map((s) => s.name)).toContain('typecheck');
  });

  test('a failure fails, a skipped test fails unless allowed, and allowing it never hides a failure', () => {
    expect(outcome(0, 0, false)).toBe(0);
    expect(outcome(0, 1, false)).toBe(2);
    expect(outcome(0, 1, true)).toBe(0);
    expect(outcome(1, 0, true)).toBe(1);
    expect(outcome(1, 1, true)).toBe(1);
  });

  test('a command line that would check nothing, or a mistyped one, is refused; every one ci.yml runs is fine', () => {
    for (const args of [['--no-check'], ['--engines=chrome', '--no-check', 'basics'], ['--browser', 'no-such-suite'], ['--browser', '--no-chek']])
      expect(usageErrors(args, ci).length, args.join(' ')).toBeGreaterThan(0);
    const lines = [...ci.matchAll(/run: bun run preflight([^\n]*)/g)].map((m) => m[1] ?? '');
    expect(lines.length).toBe(2);
    const browser = matrix(job(ci, 'browser'), 'suite')[0] ?? '';
    const engine = matrix(job(ci, 'engines'), 'browser')[0] ?? '';
    for (const line of lines) {
      const args = line.replace('${{ matrix.suite }}', browser).replace('${{ matrix.browser }}', engine).trim().split(/\s+/);
      expect(usageErrors(args, ci), line).toEqual([]);
    }
  });

  test('a store the cache gives back cut short or in an older shape counts as no store: everything runs', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pm-store-'));
    try {
      mkdirSync(join(dir, '.preflight'));
      for (const text of ['{"units": {"lint": {"hash":', '[]', '{"units": 3}', '{}', '']) {
        writeFileSync(join(dir, '.preflight/status.json'), text);
        expect(loadStore(dir), text).toEqual({ units: {} });
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
