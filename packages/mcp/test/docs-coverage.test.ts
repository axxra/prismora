/**
 * The docs cover what the packages offer. Each test reads the real source (the `exports` of every published
 * package.json, `prismora --help`, the helper modules, the changelog) and fails when a reader of the docs would not
 * find something, or would find something that is gone. So a new entry point, command or option fails here until
 * it is documented, without editing this file.
 *
 * "The docs" are what a reader sees: the site's pages (apps/site/src/routes, without each file's own imports),
 * llms.txt (apps/site/src/lib/llms.ts) and the READMEs (the repo's and each package's, shown on npm).
 */
import { noFlashScript } from '@prismora/elements/theme';
import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { scriptHash } from '../../../tools/script-hash';

const ROOT = join(import.meta.dir, '../../..');
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');
const sorted = (list: Iterable<string>) => [...list].sort();
/** A regular expression source that matches the text as written. */
const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Every file under a folder, as paths from the repo root. */
const files = (dir: string): string[] => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(join(dir, d.name)) : [join(dir, d.name)]));
/** A page's source without the imports at its top: they are the page's code, not what it tells the reader. */
const withoutImports = (source: string) => source.replace(/^(?:import\b[^\n]*\n|\s*\n)+/, '');

const PACKAGES = readdirSync(join(ROOT, 'packages')).filter((dir) => existsSync(join(ROOT, 'packages', dir, 'package.json'))).sort();
const DOCS = [
  ...files('apps/site/src/routes').filter((f) => /\.tsx?$/.test(f)).map((f) => withoutImports(read(f))),
  withoutImports(read('apps/site/src/lib/llms.ts')),
  read('README.md'),
  ...PACKAGES.filter((dir) => existsSync(join(ROOT, 'packages', dir, 'README.md'))).map((dir) => read(`packages/${dir}/README.md`)),
].join('\n');

describe('import paths', () => {
  // Published paths that apps do not import by name, each with who does. Everything else in `exports` is documented.
  const NOT_FOR_APPS: Record<string, string> = {
    '@prismora/elements/base': 'the base class and shared types that the generated wrappers import; apps get the same names from @prismora/elements',
  };

  test('every entry in the exports of a published package is in the docs', () => {
    const missing: string[] = [];
    for (const dir of PACKAGES) {
      const pkg = JSON.parse(read(`packages/${dir}/package.json`)) as { name: string; private?: boolean; exports?: Record<string, unknown> };
      if (pkg.private) continue;
      for (const key of Object.keys(pkg.exports ?? {})) {
        const path = key === '.' ? pkg.name : `${pkg.name}/${key.slice(2)}`;
        if (path in NOT_FOR_APPS) continue;
        // A pattern (`./components/*`) is documented by a path it matches or by itself with a placeholder
        // (`components/<name>.css`); a path by itself, not by a longer one.
        const found = path.includes('*') ? new RegExp(literal(path).replace('\\*', '(?:[\\w.-]|<[\\w-]+>)[\\w./-]*')) : new RegExp(`${literal(path)}(?![\\w/-]|\\.[a-z])`);
        if (!found.test(DOCS)) missing.push(`${path} (packages/${dir}/package.json)`);
      }
    }
    expect(missing, 'Document these import paths: a line in the package\'s README, or on the site page about the feature. A path that apps do not import goes in NOT_FOR_APPS here, with who imports it.').toEqual([]);
  });

  test('the paths kept out of the docs are still exported', () => {
    const exported = new Set(PACKAGES.flatMap((dir) => {
      const pkg = JSON.parse(read(`packages/${dir}/package.json`)) as { name: string; exports?: Record<string, unknown> };
      return Object.keys(pkg.exports ?? {}).map((key) => (key === '.' ? pkg.name : `${pkg.name}/${key.slice(2)}`));
    }));
    expect(Object.keys(NOT_FOR_APPS).filter((path) => !exported.has(path)), 'Remove these from NOT_FOR_APPS in this test: no package exports them now.').toEqual([]);
  });

  test('the helpers page lists every module of @prismora/elements/utils and every function it exports', () => {
    const page = read('apps/site/src/routes/components/utilities/+page.tsx');
    const listed = new Map([...page.matchAll(/\{ file: '([a-z-]+)'[^]*?names: \[([^\]]*)\]/g)].map((m) => [m[1]!, sorted([...m[2]!.matchAll(/'([^']+)'/g)].map((n) => n[1]!))]));
    const dir = 'packages/elements/src/utils';
    const modules = readdirSync(join(ROOT, dir)).filter((f) => f.endsWith('.ts') && f !== 'index.ts').map((f) => f.slice(0, -3));
    // Written there, or handed on by name from a shared module. An overloaded function is written once per signature: one name.
    const actual = new Map(modules.map((m) => [m, sorted([...new Set([...read(`${dir}/${m}.ts`).matchAll(/^export (?:(?:async )?(?:function|const) (\w+)|\{ ([\w, ]+) \} from)/gm)].flatMap(([, own, others = '']) => own ?? others.split(', ')))])]));
    expect(Object.fromEntries([...listed].sort()), `Edit HELPERS in apps/site/src/routes/components/utilities/+page.tsx: one entry per module of ${dir}, with the functions it exports.`).toEqual(Object.fromEntries([...actual].sort()));
  });
});

describe('command line', () => {
  const cli = (...args: string[]) => {
    const r = Bun.spawnSync([process.execPath, join(ROOT, 'packages/cli/src/bin.ts'), ...args], { env: { ...process.env, NO_COLOR: '1', PRISMORA_OFFLINE: '1' } });
    expect(r.exitCode, `prismora ${args.join(' ')}: ${r.stderr.toString()}`).toBe(0);
    return r.stdout.toString();
  };
  const help = cli('--help');
  /** The commands and `theme` subcommands of the usage lines: `prismora theme build …` → `theme build`. */
  const usage = [...help.matchAll(/^ {2}prismora ([a-z]+)(?: ([a-z]+)\b)?/gm)];
  const commands = sorted(new Set(usage.map((m) => m[1]!)));
  const subcommands = sorted(new Set(usage.filter((m) => m[1] === 'theme' && m[2]).map((m) => `theme ${m[2]}`)));
  const texts = [help, ...commands.map((c) => cli(c, '--help'))];
  const options = sorted(new Set(texts.flatMap((t) => [...t.matchAll(/(?<![\w-])--[a-z][a-z-]*/g)].map((m) => m[0]))));
  /** The CLI section of the docs: the reference page. */
  const page = read('apps/site/src/routes/docs/cli/+page.tsx');
  const start = page.indexOf('<h1>CLI reference');
  const section = page.slice(start);

  test('the help lists commands and options (or this test reads it wrongly)', () => {
    expect(commands).toContain('init');
    expect(subcommands).toContain('theme build');
    expect(options).toContain('--json');
    expect(start, 'apps/site/src/routes/docs/cli/+page.tsx has no <h1>CLI reference: update this test to where the CLI is documented.').toBeGreaterThan(0);
  });

  test('every command of `prismora --help` is on the CLI page', () => {
    const named = (command: string) => new RegExp(`(?:prismora|@prismora/cli) ${literal(command)}\\b`).test(section);
    expect([...commands, ...subcommands].filter((c) => !named(c)), 'Document these commands in the CLI section of apps/site/src/routes/docs/cli/+page.tsx.').toEqual([]);
  });

  test('every option of the help is on the CLI page, and the page names no other', () => {
    // Custom properties (`--pm-gap`) are not options.
    const onPage = sorted(new Set([...section.matchAll(/(?<![\w-])--(?!pm-)[a-z][a-z-]*/g)].map((m) => m[0])));
    expect(options.filter((o) => !onPage.includes(o)), 'Document these options in the CLI section of apps/site/src/routes/docs/cli/+page.tsx (they are in `prismora <command> --help`).').toEqual([]);
    expect(onPage.filter((o) => !options.includes(o)), 'The CLI section of apps/site/src/routes/docs/cli/+page.tsx names options the CLI does not have (renamed or removed?).').toEqual([]);
  });
});

describe('upgrade guide', () => {
  const guide = read('apps/site/src/routes/docs/upgrading/+page.tsx');

  test('the newest release line has its section, also when it asks for nothing: a reader who finds none cannot tell', () => {
    const [, major, minor] = /^## (\d+)\.(\d+)\.\d+/m.exec(read('CHANGELOG.md')) ?? [];
    expect(guide).toContain(`<h2 id="v${major}-${minor}">`);
  });

  test('a new text of the no-flash script is in the guide: the hash of the old one may stand in a Content-Security-Policy', () => {
    // tools/version.ts writes what a release goes out with.
    const { version, noFlash }: { version: string; noFlash: string } = JSON.parse(read('tools/released.json'));
    const minor = Number(version.split('.')[1]);
    if (scriptHash(noFlashScript) !== noFlash) expect(guide, `Say in the section of the next version (0.${minor + 1}) that the script has a new hash.`).toContain(`id="v0-${minor + 1}-no-flash"`);
  });

  test('every release with a migration note has its section in the upgrade guide', () => {
    // A minor line's section: "0.3 to 0.4" is <h2 id="v0-4">. The changelog page tells readers the guide collects them.
    const releases = read('CHANGELOG.md').split(/^## /m).slice(1).map((s) => ({ version: s.split(/\s/)[0]!, body: s }));
    const needed = releases.filter((r) => /^\d+\.\d+\.\d+$/.test(r.version) && /\bMigration\b/.test(r.body)).map((r) => `v${r.version.split('.').slice(0, 2).join('-')}`);
    expect(needed.length).toBeGreaterThan(0);
    expect(sorted(new Set(needed)).filter((id) => !guide.includes(`<h2 id="${id}">`)), 'Add a section to apps/site/src/routes/docs/upgrading/+page.tsx for each of these lines (<h2 id="v0-4">0.3 to 0.4</h2>), with what the changelog\'s Migration notes ask of an app.').toEqual([]);
  });
});
