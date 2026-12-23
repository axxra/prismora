/** Projects in a temporary folder and the CLI run in them: what the tests of @prismora/cli share. */
import { afterAll, expect, setDefaultTimeout } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export const BIN = join(import.meta.dir, '../src/bin.ts');

export const pkg = (deps: Record<string, string>) => JSON.stringify({ name: 'app', private: true, dependencies: deps, devDependencies: { typescript: '5' } });
export const HTML = '<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="UTF-8" />\n    <title>App</title>\n  </head>\n  <body><div id="app"></div></body>\n</html>\n';
export const read = (dir: string, file: string) => readFileSync(join(dir, file), 'utf8');
export const write = (dir: string, file: string, content: string) => {
  mkdirSync(dirname(join(dir, file)), { recursive: true });
  writeFileSync(join(dir, file), content);
};
/** Every file below a folder with its text: compare two of them to see that a command wrote nothing. */
export const tree = (dir: string): Record<string, string> => Object.fromEntries(
  readdirSync(dir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name)).sort().map((file) => [file.slice(dir.length + 1), readFileSync(file, 'utf8')]),
);

/** Runs the CLI from its source, or another build of it with `runtime`. */
export function cli(cwd: string, args: string[], opts: { input?: string; env?: Record<string, string>; runtime?: string[] } = {}) {
  const r = Bun.spawnSync([...(opts.runtime ?? [process.execPath, BIN]), ...args], {
    cwd, stdin: opts.input === undefined ? 'ignore' : new TextEncoder().encode(opts.input),
    env: { ...process.env, NO_COLOR: '1', PRISMORA_OFFLINE: '1', npm_config_user_agent: '', ...opts.env },
  });
  return { code: r.exitCode, out: r.stdout.toString(), err: r.stderr.toString() };
}

/** `prismora init` without questions and without an install, and what it says it changed. */
export function init(dir: string, extra: string[] = []) {
  const r = cli(dir, ['init', '--yes', '--no-install', '--json', ...extra]);
  expect(r.err).toBe('');
  expect(r.code).toBe(0);
  return JSON.parse(r.out) as { framework: string; packages: string[]; changes: { type: string; file?: string; summary: string; backup?: string; code?: string; todo?: boolean }[] };
}

/** The files that a run of init wrote. */
export const edited = (r: ReturnType<typeof init>) => r.changes.filter((c) => c.type !== 'manual').map((c) => c.file).sort();

/** What `prismora doctor` says of a project. */
export function doctor(dir: string) {
  const { checks }: { checks: { level: string; message: string }[] } = JSON.parse(cli(dir, ['doctor', '--json']).out);
  return checks;
}

/** A temporary folder for one test file, removed after its last test. */
export function workspace(name: string) {
  // Most tests start the CLI several times: on a busy machine that takes longer than the usual five seconds.
  setDefaultTimeout(60_000);
  const root = mkdtempSync(join(tmpdir(), `prismora-${name}-`));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  /** A project with these files. */
  const project = (folder: string, files: Record<string, string>) => {
    const dir = join(root, folder);
    mkdirSync(dir, { recursive: true });
    for (const [file, content] of Object.entries(files)) write(dir, file, content);
    return dir;
  };
  return { root, project };
}
