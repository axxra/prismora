/**
 * One fact, one place. Where a list or a number has to be written twice (a workflow file, prose, a file that cannot
 * import the source), a test here compares the copy with the source and says which file to edit. Lists that code can
 * import are derived instead and need no test.
 *
 * It lives in this package because the MCP server already depends on most registries; the CLI, the fonts, the
 * tools and the site are read by path.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { HARMONIES, ROLES } from '@prismora/elements/color';
import { CATALOG, FRAMEWORKS } from '@prismora/elements/catalog';
import { MANIFEST } from '@prismora/elements/manifest';
import { SIZES, VARIANTS } from '@prismora/elements/base';
import { compareVersions, versionLine } from '@prismora/elements/version';
import { PATTERNS } from '@prismora/elements/patterns';
import { TONES } from '@prismora/elements/ai';
import { ICON_GROUPS, ICON_WORDS } from '@prismora/icons/meta';
import { PRESETS } from '@prismora/elements/motion';
import { DEFAULT_THEME, EXPORT_FORMATS, MOTION_LEVELS, SURFACES, buildThemeCss, exportTheme } from '@prismora/elements/theme';
import { DENSITY_PRESETS, FONT_PAIRINGS, RADIUS_PRESETS } from '@prismora/elements/tokens';
import { DETECT_ORDER, KINDS } from '../../cli/src/init';
import { FONTS } from '../../fonts/src/index';
import { APPS } from '../../../tools/test-apps/apps';
import { SERIES_COLORS, chartColor } from '../../elements/src/chart/series-style';
import { withoutComments } from '../../../tools/css-rules';
import { JOBS, NOT_HERE, SIZE_SUITES, jobs, matrix, plan, runs } from '../../../tools/preflight';

import { isRecord } from '../../elements/src/utils/validate';
const ROOT = join(import.meta.dir, '../../..');
/** A module of the site, loaded by path when the test runs: the site has its own type-check, which this package's must not take over. */
const site = async <T>(file: string) => (await import(join(ROOT, 'apps/site/src/lib', file))) as T;
const { DOC_NAV } = await site<{ DOC_NAV: { items: { href: string }[] }[] }>('docs.ts');
const { DOCS } = await site<{ DOCS: Record<string, { description: string }> }>('seo.ts');
const { COMPONENT_WRAPPERS, RULES, llmsFull, llmsIndex } = await site<{ COMPONENT_WRAPPERS: readonly string[]; RULES: string; llmsFull(): string; llmsIndex(): string }>('llms.ts');
const generator = await site<{ HARMONIES: string[]; DEFAULT_CONFIG: Record<string, unknown> }>('generator/model.ts');
const { COMPONENT_DEFAULTS } = await site<{ COMPONENT_DEFAULTS: { component: string; prop: string; values: readonly string[] }[] }>('generator/defaults.ts');
/** Every icon has its search words (the icons test checks that), so this is the number of icons without loading them all. */
const ICON_COUNT = Object.keys(ICON_WORDS).length;
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');
const folders = (dir: string) => readdirSync(join(ROOT, dir), { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.') && d.name !== 'node_modules').map((d) => d.name).sort();
const sorted = (list: Iterable<string>) => [...list].sort();
const TAGS = new Set(MANIFEST.components.map((c) => c.tag));
/** The text of one declaration: from `const NAME` to the end of its statement. */
const declaration = (source: string, name: string) => {
  const start = source.search(new RegExp(`\\bconst ${name}\\b`));
  if (start < 0) throw new Error(`const ${name} not found`);
  return source.slice(start, source.indexOf(';', start));
};
const strings = (text: string) => [...text.matchAll(/'([^'\n]+)'/g)].map((m) => m[1]!);
const number = (text: string) => Number(text.replace(/,/g, ''));

describe('continuous integration', () => {
  const ci = read('.github/workflows/ci.yml');
  /** The text of one job of ci.yml. */
  const job = (name: string) => ci.split(/^ {2}(?=[a-z-]+:\n)/m).find((j) => j.startsWith(`${name}:`)) ?? '';
  const suites = (name: string) => (/^\s*suite: \[([^\]]+)\]/m.exec(job(name))?.[1] ?? '').split(',').map((s) => s.trim());
  // Suites outside the browser matrix, each with its reason.
  const NOT_IN_CI: Record<string, string> = {
    visual: 'visual.yml renders the base and candidate on one runner',
    'framework-versions': 'it has its own workflow, versions.yml, with one job per framework (tested below)',
  };

  test('visual comparisons use a fresh base on the same runner', () => {
    const visual = read('.github/workflows/visual.yml');
    expect(visual).toContain('github.event.pull_request.base.sha');
    expect(visual).toContain('bun run test:update-screenshots');
    expect(visual).toMatch(/VISUAL_BASE=.+ bun test tests\/visual\.test\.ts/);
  });

  test('every browser suite in tests/ runs in CI', () => {
    const onDisk = readdirSync(join(ROOT, 'tests')).filter((f) => /^[a-z0-9].*\.test\.ts$/.test(f)).map((f) => f.slice(0, -'.test.ts'.length));
    expect(sorted(suites('browser')), 'Edit the suite matrix of the "browser" job in .github/workflows/ci.yml: it must list every tests/<suite>.test.ts (or add the suite to NOT_IN_CI in this test, with a reason).')
      .toEqual(sorted(onDisk.filter((s) => !(s in NOT_IN_CI))));
  });

  test('versions.yml has a job for every framework in frameworks.json', () => {
    const matrix = /^\s*framework: \[([^\]]+)\]/m.exec(read('.github/workflows/versions.yml'))?.[1] ?? '';
    const names = (JSON.parse(read('frameworks.json')) as { frameworks: { name: string }[] }).frameworks.map((f) => f.name);
    expect(sorted(matrix.split(',').map((s) => s.trim())), 'Edit the framework matrix in .github/workflows/versions.yml: it must list every framework in frameworks.json.').toEqual(sorted(names));
  });

  test('the Firefox and WebKit suites exist and also run in Chrome', () => {
    const chrome = suites('browser');
    expect(suites('engines').length).toBeGreaterThan(0);
    expect(suites('engines').filter((s) => !chrome.includes(s)), 'Edit the suite matrix of the "engines" job in .github/workflows/ci.yml: a suite there must also be in the "browser" job.').toEqual([]);
  });

  const elsewhere = (line: string) => Object.keys(NOT_HERE).some((start) => line.startsWith(start));

  test('`bun run check` runs what the CI check job runs', () => {
    const scripts = (JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts;
    // The check script with each `bun run <name>` followed by what that script runs, to any depth. A script that
    // changes folder first (`cd apps/site && bun run check`) runs another package's scripts: it is kept whole.
    const expand = (command: string): string[] => (command.startsWith('cd ') ? [command] : command.split('&&').map((c) => c.trim()).flatMap((c) => {
      const name = /^bun run ([\w:-]+)$/.exec(c)?.[1];
      return name && scripts[name] ? [c, scripts[name]!, ...expand(scripts[name]!)] : [c];
    }));
    const local = expand(scripts.check!);
    // The preflight handles installation and generated files. Pull requests also fetch their base.
    const steps = runs(job('check')).filter((line) => !/^(bun install|git diff|git fetch)/.test(line) && !elsewhere(line));
    expect(steps.filter((s) => !local.includes(s)), 'Edit the "check" script in package.json: it must run every step of the "check" job in .github/workflows/ci.yml.').toEqual([]);
  });

  test('each suite of the browser and engine jobs, named on its own with --no-check as CI runs it, has a step', () => {
    // A size suite moved to the plain steps once selected nothing this way, and the job failed (PR #73).
    const none = { browser: false, engines: null, slow: 0, codeql: false, check: false };
    const empty = (steps: { name: string }[]) => steps.every((s) => s.name === 'install' || s.name === 'build' || s.name === 'build-apps');
    const missing = [
      ...suites('browser').filter((s) => empty(plan({ ...none, browser: true, suites: [s] }, ci))).map((s) => `browser ${s}`),
      ...suites('engines').filter((s) => empty(plan({ ...none, engines: [], suites: [s] }, ci))).map((s) => `engines ${s}`),
    ];
    expect(missing, 'Edit plan() in tools/preflight.ts: CI runs these suites one at a time and they select nothing.').toEqual([]);
  });

  test('`bun run preflight` runs every job, every step and every suite of ci.yml', () => {
    expect(sorted(jobs(ci)), 'Edit JOBS in tools/preflight.ts: one entry for every job of .github/workflows/ci.yml, with the flag that runs it here (and its steps in plan()).').toEqual(sorted(Object.keys(JOBS)));
    const none = { browser: false, engines: null, slow: 0, codeql: false, suites: [] };
    const plans = { record: [], check: plan(none, ci), browser: plan({ ...none, browser: true }, ci), engines: plan({ ...none, engines: [] }, ci) };
    for (const [name, steps] of Object.entries(plans)) {
      // A step stands for a line of ci.yml by its command, or by the text it names where the two cannot be the same.
      const here = (line: string) => steps.some((s) => (s.ci ? line.includes(s.ci) : line === (s.cmd ?? []).join(' ')));
      expect(runs(job(name)).filter((line) => !here(line) && !elsewhere(line)), `Edit plan() in tools/preflight.ts: it must run these steps of the "${name}" job of .github/workflows/ci.yml (or name them in NOT_HERE there, with the reason).`).toEqual([]);
    }
    const every = Object.keys(JOBS).flatMap((name) => runs(job(name)));
    expect(Object.keys(NOT_HERE).filter((start) => !every.some((line) => line.startsWith(start))), 'Edit NOT_HERE in tools/preflight.ts: no step of .github/workflows/ci.yml starts like this any more.').toEqual([]);
    // The suites are read from ci.yml when the script runs, so they cannot differ: this fails when that stops being so.
    const names = (steps: { name: string }[], prefix: string) => steps.map((s) => s.name).filter((n) => n.startsWith(prefix)).map((n) => n.slice(prefix.length));
    // The size suites run in every preflight (size-<suite>); --browser runs the rest of the job's suites.
    expect(names(plans.check, 'size-')).toEqual(SIZE_SUITES);
    expect([...names(plans.browser, 'browser-'), ...names(plans.browser, 'size-')].sort()).toEqual([...suites('browser')].sort());
    const engines = matrix(job('engines'), 'browser');
    expect(engines.length).toBeGreaterThan(0);
    for (const engine of engines) expect(names(plans.engines, `${engine}-`)).toEqual(suites('engines'));
  });

  test("the Firefox and WebKit jobs run in Playwright's image of the installed playwright-core, whatever version that is", () => {
    // Browsers are built for one version of the package. A tag written in a workflow stays behind when Dependabot
    // moves the package (every Firefox and WebKit job of that pull request then fails), so no tag is written: the
    // check job reads the installed version and the engines job takes its image by it.
    const hint = 'Edit .github/workflows/ci.yml: the "check" job has the output `playwright` (the installed playwright-core, read by its step with id "playwright"), and the "engines" job needs "check" and takes its image by that output.';
    expect(job('check'), hint).toContain('playwright: ${{ steps.playwright.outputs.version }}');
    const readsInstalledVersion = /\n +id: playwright\n +run: echo "version=\$\(node -p "require\('playwright-core\/package\.json'\)\.version"\)" >> "\$GITHUB_OUTPUT"\n/;
    expect(readsInstalledVersion.test(job('check')), hint).toBe(true);
    const ssr = '.github/workflows/ssr.yml';
    expect(readsInstalledVersion.test(readFileSync(join(ROOT, ssr), 'utf8')), hint).toBe(true);
    // Its step gets the version as a variable: an expression inside a script is text of that script.
    expect(readFileSync(join(ROOT, ssr), 'utf8'), hint).toContain('PLAYWRIGHT_VERSION: ${{ steps.playwright.outputs.version }}\n');
    expect(/^ {4}needs: check$/m.test(job('engines')), hint).toBe(true);
    const mentions = Bun.spawnSync(['git', 'grep', '-n', 'mcr\\.microsoft\\.com/playwright', '--', '.', ':!CHANGELOG.md', ':!packages/mcp/test/drift.test.ts'], { cwd: ROOT }).stdout.toString().trim().split('\n').filter(Boolean);
    expect(mentions.some((line) => line.startsWith('.github/workflows/ci.yml:')), hint).toBe(true);
    expect(mentions.some((line) => line.startsWith(ssr + ':')), hint).toBe(true);
    // SSR runs all three engines in one job, so it reads the version in that job.
    expect(mentions.filter((line) => !line.includes(line.startsWith(ssr + ':')
      ? 'mcr.microsoft.com/playwright:v$PLAYWRIGHT_VERSION-noble'
      : 'mcr.microsoft.com/playwright:v${{ needs.check.outputs.playwright }}-noble')),
      "Playwright's image tag must use the installed playwright-core version. Leave the tag out of prose.").toEqual([]);
  });

  test('one Bun version: "packageManager" in package.json, read by both workflows', () => {
    expect((JSON.parse(read('package.json')) as { packageManager?: string }).packageManager, 'Set "packageManager": "bun@<version>" in package.json.').toMatch(/^bun@\d+\.\d+\.\d+$/);
    for (const file of readdirSync(join(ROOT, '.github/workflows'))) {
      const text = read(`.github/workflows/${file}`);
      const setups = text.split('oven-sh/setup-bun').length - 1;
      expect(text.split('bun-version-file: package.json').length - 1, `Edit .github/workflows/${file}: every oven-sh/setup-bun step takes \`bun-version-file: package.json\`, not a version of its own.`).toBe(setups);
      expect(/bun-version:|BUN_VERSION/.test(text), `Edit .github/workflows/${file}: remove the Bun version written there (package.json has it).`).toBe(false);
    }
  });

  test('one Node version: .node-version, read by every workflow', () => {
    // Publishing with provenance (release.yml) needs npm 11.5 or later, which comes with Node 24.
    expect(Number(/^(\d+)/.exec(read('.node-version').trim())?.[1]), 'Write the Node major version (24 or later) in .node-version.').toBeGreaterThanOrEqual(24);
    for (const file of readdirSync(join(ROOT, '.github/workflows'))) {
      const text = read(`.github/workflows/${file}`);
      const setups = text.split('actions/setup-node').length - 1;
      expect(text.split('node-version-file: .node-version').length - 1, `Edit .github/workflows/${file}: every actions/setup-node step takes \`node-version-file: .node-version\`, not a version of its own.`).toBe(setups);
      expect(/node-version:|NODE_VERSION/.test(text), `Edit .github/workflows/${file}: remove the Node version written there (.node-version has it).`).toBe(false);
    }
  });

  test('a release runs the same unit tests as a pull request: `bun run test`, not a part of it', () => {
    const release = read('.github/workflows/release.yml');
    const runs = [...release.matchAll(/^\s+(?:- )?run: (.+)$/gm)].map((m) => m[1]!);
    expect(runs, 'Edit .github/workflows/release.yml: it runs `bun run test` (the script of package.json, which ci.yml runs too).').toContain('bun run test');
    expect(runs.filter((r) => /^bun test\b/.test(r)), 'Edit .github/workflows/release.yml: run `bun run test`, not `bun test <some folders>`, so a release checks what CI checks.').toEqual([]);
    // typecheck:site also writes the site's generated modules, which the site's tests import.
    for (const step of ['bun run build', 'bun run typecheck', 'bun run typecheck:site', 'bun run pack']) expect(runs, `Edit .github/workflows/release.yml: it runs \`${step}\` before publishing.`).toContain(step);
  });
});

describe('components', () => {
  test("AGENTS.md's component API contract lists the values of SIZES, VARIANTS, the tones and SURFACES", () => {
    const contract = read('AGENTS.md').split('## Component API contract')[1]?.split('\n## ')[0]?.replace(/\s+/g, ' ') ?? '';
    const listed = (name: string) => /\(([a-z|]+)\)/.exec(contract.split(`\`${name}\``)[1] ?? '')?.[1]?.split('|');
    const lists: [string, readonly string[]][] = [['variant', VARIANTS], ['size', SIZES], ['tone', MANIFEST.contextAttributes['tone'] ?? []], ['surface', SURFACES]];
    for (const [name, values] of lists) expect(listed(name), `Edit "Component API contract" in AGENTS.md: \`${name}\` (${values.join('|')}).`).toEqual([...values]);
  });
  test('the shared attributes of the manifest are the values of the tokens, the surfaces and the motion levels', () => {
    const expected: Record<string, readonly string[]> = { tone: ROLES, surface: SURFACES, radius: Object.keys(RADIUS_PRESETS), density: Object.keys(DENSITY_PRESETS), motion: MOTION_LEVELS };
    for (const [name, values] of Object.entries(expected)) {
      expect(MANIFEST.contextAttributes[name], `contextAttributes.${name} in packages/elements/components.json: edit CONTEXT in tools/manifest.ts (or derive it), then run \`bun run manifest\`.`).toEqual([...values]);
    }
  });

  test('the tone list of AI answers is the list of colour roles', () => {
    expect([...TONES], 'Edit TONES in packages/elements/src/ai/catalog.ts: it must equal ROLES of @prismora/elements/color.').toEqual([...ROLES]);
  });

  test('registry.ts registers the tags of the manifest', () => {
    const registry = read('packages/elements/src/registry.ts');
    const tags = [...registry.slice(registry.indexOf('export const TAGS = {')).matchAll(/^\s*'(pm-[a-z0-9-]+)':/gm)].map((m) => m[1]!);
    expect(sorted(tags), 'Edit TAGS in packages/elements/src/registry.ts (a new element goes there), or run `bun run build` when the manifest is the stale one.').toEqual(sorted(TAGS));
  });

  test('index.ts exports the class of every element', () => {
    const index = read('packages/elements/src/index.ts');
    const exported = new Set([...index.matchAll(/export\s*\{([^}]+)\}/g)].flatMap((m) => m[1]!.split(',').map((n) => n.trim().replace(/^type\s+/, '').split(/\s+as\s+/).pop()!)));
    expect(MANIFEST.components.filter((c) => !exported.has(c.className)).map((c) => c.className), 'Edit packages/elements/src/index.ts: export these element classes.').toEqual([]);
  });

  test('every stylesheet kept with its element is in the cascade order', () => {
    const tool = read('tools/build-css.ts');
    const order = strings(declaration(tool, 'ORDER'));
    const elementOnly = strings(declaration(tool, 'ELEMENT_ONLY'));
    expect(order.length).toBeGreaterThan(50);
    expect(elementOnly.length).toBeGreaterThan(0);
    expect(elementOnly.filter((n) => !order.includes(n)), 'Edit tools/build-css.ts: a name in ELEMENT_ONLY must also be in ORDER.').toEqual([]);
  });

  test('hand-written sets of tags name elements that exist', () => {
    const sets: [file: string, names: string[]][] = [
      ['apps/site/src/lib/api.ts', ['TONED']],
      ['apps/site/src/lib/gallery.ts', ['WIDE', 'WIDE_COLUMN', 'FIRST_ONLY']],
      ['tests/site-components.test.ts', ['OPENED_BY_TRIGGER']],
    ];
    for (const [file, names] of sets) {
      const source = read(file);
      for (const name of names) {
        const tags = strings(declaration(source, name)).filter((s) => s.startsWith('pm-'));
        expect(tags.length, `${name} in ${file} has no tags: was it renamed? Update this test.`).toBeGreaterThan(0);
        expect(tags.filter((t) => !TAGS.has(t)), `Edit ${name} in ${file}: these are not elements (renamed or removed?).`).toEqual([]);
      }
    }
  });

  test('templates: one folder each', () => {
    // app-shell holds the shell's data and behaviour, which the application templates share: it is not a template.
    expect(folders('packages/elements/src/patterns'), 'A folder in packages/elements/src/patterns without an entry in PATTERNS (patterns/index.ts), or the other way round.').toEqual(sorted(['app-shell', ...PATTERNS.map((p) => p.id)]));
  });
});

describe('command line', () => {
  const kinds = Object.keys(KINDS);

  test('every kind with a dependency can be detected, once', () => {
    expect(sorted(DETECT_ORDER), 'Edit DETECT_ORDER in packages/cli/src/init.ts: it holds every kind of KINDS that has a `dep` (meta-frameworks first).').toEqual(sorted(kinds.filter((k) => KINDS[k as keyof typeof KINDS].dep)));
  });

  test('every kind has a fresh-app test and an init test', () => {
    expect(sorted(new Set(APPS.map((a) => a.framework))), 'Edit APPS in tools/test-apps/apps.ts: one app (or more) for every kind of KINDS in packages/cli/src/init.ts.').toEqual(sorted(kinds));
    const cases = new Set([...read('packages/cli/test/frameworks.ts').matchAll(/^\s*kind: '([a-z-]+)'/gm)].map((m) => m[1]!));
    expect(kinds.filter((k) => !cases.has(k)), 'Edit CASES in packages/cli/test/frameworks.ts: add an init case for these kinds.').toEqual([]);
  });

  test('the theme a new project starts from sets what init asks for', () => {
    // init.ts reads the colour and the surface from DEFAULT_THEME; corners and density start from the parameters' own
    // defaults (STYLE_CONTROLS), which a theme does not declare.
    expect(typeof DEFAULT_THEME.seed, 'DEFAULT_THEME.seed in packages/elements/src/theme/config.ts must be a colour string: the CLI prints it in its help and writes it to new projects.').toBe('string');
    for (const key of ['surface'] as const) expect(DEFAULT_THEME[key], `DEFAULT_THEME.${key} in packages/elements/src/theme/config.ts must be set: \`prismora init\` starts from it.`).toBeDefined();
  });

  test('the home page and llms.txt name every kind `prismora init` sets up', () => {
    expect(RULES, `Edit the "Setup" line of RULES in apps/site/src/lib/llms.ts: --framework <${kinds.join('|')}>.`).toContain(`--framework <${kinds.join('|')}>`);
    // The home page shows short names (Next.js, React Router): each kind's label holds one of them, and none is left over.
    const names = strings(declaration(read('apps/site/src/routes/+page.tsx'), 'frameworks'));
    const shown = kinds.map((k) => names.filter((n) => KINDS[k as keyof typeof KINDS].label.includes(n)).sort((a, b) => b.length - a.length)[0]);
    expect(sorted(shown.map((n) => n ?? '(no name)')), 'Edit `frameworks` in apps/site/src/routes/+page.tsx: one name for every kind of KINDS in packages/cli/src/init.ts.').toEqual(sorted(names));
  });
});

describe('reference apps', () => {
  const apps = folders('examples');

  test('the build script, the browser test and the brand files cover every folder of examples/', () => {
    const lists: [file: string, found: string[]][] = [
      ['package.json ("build:apps")', (/for p in ([^;]+);/.exec((JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts['build:apps']!)?.[1] ?? '').split(/\s+/)],
      ['tests/frameworks.test.ts (cases)', [...read('tests/frameworks.test.ts').matchAll(/^\s*\{ name: '([a-z-]+)', initial:/gm)].map((m) => m[1]!)],
      ['tools/build-brand.ts', [...read('tools/build-brand.ts').matchAll(/'examples\/([a-z-]+)/g)].map((m) => m[1]!)],
      ['packages/brand/test/brand.test.ts', [...read('packages/brand/test/brand.test.ts').matchAll(/'examples\/([a-z-]+)\//g)].map((m) => m[1]!)],
    ];
    for (const [file, found] of lists) expect(sorted(new Set(found)), `Edit ${file}: it must list every folder of examples/ (${apps.join(', ')}).`).toEqual(apps);
  });

  test('the theme file of each is what `prismora theme build` writes now', async () => {
    for (const app of apps) {
      const config: unknown = JSON.parse(read(`examples/${app}/prismora.json`));
      if (!isRecord(config) || typeof config['theme'] !== 'string' || typeof config['css'] !== 'string') throw new Error(`examples/${app}/prismora.json names a theme and a file for its CSS`);
      const { default: theme } = await import(join(ROOT, 'examples', app, config['theme']));
      expect(read(`examples/${app}/${config['css']}`) === buildThemeCss(theme), `Run \`bun run theme\` in examples/${app}.`).toBe(true);
    }
  });

  test('the guide counts them', () => {
    const said = /builds the (\d+) reference apps/.exec(read('AGENTS.md'))?.[1];
    expect(Number(said), 'Edit AGENTS.md ("builds the N reference apps"): N is the number of folders in examples/.').toBe(apps.length);
  });
});

describe('tokens in prose', () => {
  const files = (dir: string, type: RegExp): string[] => readdirSync(join(ROOT, dir), { recursive: true, encoding: 'utf8' }).filter((f) => type.test(f)).map((f) => `${dir}/${f}`);

  test('every token that the docs name exists', () => {
    // What a theme writes, and what a stylesheet or an element declares or reads. A comment is no proof.
    const elements = files('packages/elements/src', /\.ts$/).filter((f) => !/\/src\/(?:patterns|styles)\//.test(f)).flatMap((f) => read(f).split('\n').filter((line) => !/^\s*(?:\/?\*|\/\/)/.test(line)));
    const code = [buildThemeCss({ ...DEFAULT_THEME, components: { button: { variant: 'soft' } } }), ...files('packages/elements/css/src', /\.css$/).map((f) => withoutComments(read(f))), ...SERIES_COLORS.map((_, i) => chartColor(i)), ...elements].join('\n');
    const known = new Set(code.match(/--pm-[a-z0-9]+(?:-[a-z0-9]+)*/g));
    // The upgrade guide names what is gone.
    const docs = [...files('apps/site/src', /\.tsx?$/).filter((f) => !f.includes('/upgrading/')), ...files('docs', /\.md$/), 'README.md', ...folders('packages').map((name) => `packages/${name}/README.md`).filter((f) => existsSync(join(ROOT, f)))];
    // A name, whether it stands for a family (`--pm-space-*`, `--pm-font-size-<step>`), and short ones after it (`--pm-radius-surface · -control`).
    const NAMES = /(--pm-[a-z0-9]+(?:-[a-z0-9]+)*)(-?(?:\*|<(?!\/)|&lt;|\$?\{))?((?:\s*[·…]\s*-[a-z0-9]+(?:-[a-z0-9]+)*)*)/g;
    const wrong = docs.flatMap((file) => [...read(file).matchAll(NAMES)].flatMap(([, name = '', family, short = '']) => {
      const stems = [name, ...[...name.matchAll(/-(?=[a-z0-9])/g)].map(({ index }) => name.slice(0, index))];
      const missing = (short.match(/-[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? []).filter((end) => !stems.some((stem) => known.has(stem + end)));
      const found = family ? [...known].some((token) => token.startsWith(family.startsWith('-') ? `${name}-` : name)) : known.has(name);
      return [...(found ? [] : [name]), ...missing.map((end) => `${name} … ${end}`)].map((token) => `${file}: ${token}`);
    }));
    expect([...new Set(wrong)], 'Name a token that a theme, a stylesheet or an element has.').toEqual([]);
  });

  test('the least size on a touch screen', () => {
    const said = /on touch screens every size is at least (\d+) px/.exec(read('apps/site/src/routes/docs/tokens/+page.tsx'));
    const least = [...read('packages/elements/css/src/base.css').matchAll(/--pm-touch-min(?:-sm)?: ([\d.]+)rem/g)].map(([, rem]) => Number(rem) * 16);
    expect(least, 'Edit "on touch screens every size is at least N px" in apps/site/src/routes/docs/tokens/+page.tsx: --pm-touch-min and --pm-touch-min-sm of base.css.').toEqual([Number(said?.[1]), Number(said?.[1])]);
  });
});

describe('numbers in prose', () => {
  const readme = read('README.md');
  // "Over 1,100 icons": the count rounded down to a hundred.
  const overIcons = Math.floor(ICON_COUNT / 100) * 100;
  const fonts = Object.keys(FONTS).length;
  const pairings = Object.keys(FONT_PAIRINGS).length;

  test('README.md: elements, templates, icons, fonts', () => {
    expect(number(/\*\*([\d,]+) elements\.\*\*/.exec(readme)?.[1] ?? ''), `Edit README.md ("**N elements.**"): there are ${MANIFEST.components.length} (packages/elements/components.json).`).toBe(MANIFEST.components.length);
    expect(number(/\*\*([\d,]+) page templates/.exec(readme)?.[1] ?? ''), `Edit README.md ("**N page templates"): there are ${PATTERNS.length} (PATTERNS).`).toBe(PATTERNS.length);
    const icons = /Over ([\d,]+) icons\*\* in (\d+) categories/.exec(readme);
    expect([number(icons?.[1] ?? ''), Number(icons?.[2])], `Edit README.md ("Over N icons in M categories"): there are ${ICON_COUNT} icons in ${ICON_GROUPS.length} categories.`).toEqual([overIcons, ICON_GROUPS.length]);
    const type = /(\d+) self-hosted OFL variable fonts and (\d+) pairings/.exec(readme);
    expect([Number(type?.[1]), Number(type?.[2])], `Edit README.md ("N self-hosted OFL variable fonts and M pairings"): there are ${fonts} fonts (FONTS) and ${pairings} pairings (FONT_PAIRINGS).`).toEqual([fonts, pairings]);
  });

  test('the typography docs and the elements README count what ships', () => {
    // The typography page is an island: the count is written there, not imported, so the font list stays on the server.
    const typography = /ships (\d+) variable fonts/.exec(read('apps/site/src/routes/docs/typography/+page.tsx'));
    expect(Number(typography?.[1]), `Edit apps/site/src/routes/docs/typography/+page.tsx ("ships N variable fonts"): there are ${fonts} (FONTS).`).toBe(fonts);
    // "N+" is the count rounded down to a hundred, so it stays true as elements are added and says so once it is not.
    const over = /: (\d+)\+ accessible web components/.exec(read('packages/elements/README.md'));
    const elements = MANIFEST.components.length;
    expect(Number(over?.[1]), `Edit packages/elements/README.md ("N+ accessible web components"): there are ${elements}, so ${Math.floor(elements / 100) * 100}+.`).toBe(Math.floor(elements / 100) * 100);
  });

  test('icon counts: the icons README, the docs description and the upgrade guide', () => {
    // seo.ts keeps the sentence as text: importing the icon list there would put it in every page of the site.
    const places: [file: string, found: RegExpExecArray | null][] = [
      ['packages/icons/README.md', /over ([\d,]+) tree-shakable stroke icons on a 24 px grid in (\d+) categories/.exec(read('packages/icons/README.md').replace(/\s+/g, ' '))],
      ["apps/site/src/lib/seo.ts (DOCS['/docs/icons'])", /Over ([\d,]+) tree-shakable stroke icons in (\d+) categories/.exec(DOCS['/docs/icons']!.description)],
      ['apps/site/src/routes/docs/upgrading/+page.tsx', /over ([\d,]+) icons now, in (\d+) categories/.exec(read('apps/site/src/routes/docs/upgrading/+page.tsx').replace(/\s+/g, ' '))],
    ];
    for (const [file, found] of places) {
      expect([number(found?.[1] ?? ''), Number(found?.[2])], `Edit ${file}: over ${overIcons.toLocaleString('en')} icons (there are ${ICON_COUNT}) in ${ICON_GROUPS.length} categories.`).toEqual([overIcons, ICON_GROUPS.length]);
    }
  });

  test('"five surfaces" is still true', () => {
    expect(SURFACES.length, 'The number of surfaces changed. Edit the prose that says "five": README.md, AGENTS.md, apps/site/src/lib/seo.ts, apps/site/src/routes/+page.tsx, packages/brand/src/index.ts, packages/elements/src/catalog.ts. Then update this test.').toBe(5);
  });

  test('sizes: the prose agrees with itself and with the budgets the browser tests enforce', () => {
    // JSX writes a space between elements as {' '}.
    const home = read('apps/site/src/routes/+page.tsx').replaceAll("{' '}", ' ');
    const budgets = read('tests/budget.test.ts');
    const treeshake = read('tests/treeshake.test.ts');
    const kb = (found: RegExpExecArray | null) => Number(found?.[1]);
    const claims: [what: string, budget: number, said: [file: string, kb: number][]][] = [
      ['foundation.css', kb(/\['packages\/elements\/css\/dist\/foundation\.css', ([\d.]+)\]/.exec(budgets)), [
        ['README.md', kb(/base \(≈ ?([\d.]+) KB gzip\)/.exec(readme))],
        ['apps/site/src/routes/+page.tsx', kb(/<code>foundation\.css<\/code><\/td><td>≈ ?([\d.]+) KB/.exec(home))],
        ['apps/site/src/routes/docs/+page.tsx', kb(/base styles \(≈ ?([\d.]+) KB gzip\)/.exec(read('apps/site/src/routes/docs/+page.tsx')))],
      ]],
      ['one button', kb(/entry: 'elements-button',[^}]*maxGzipKB: ([\d.]+)/.exec(treeshake)), [
        ['README.md', kb(/one button ≈ ?([\d.]+) KB gzip/.exec(readme))],
        ['apps/site/src/routes/+page.tsx', kb(/<code>@prismora\/elements\/button<\/code><\/td><td>≈ ?([\d.]+) KB/.exec(home))],
      ]],
      ['the theme runtime without a bundler', kb(/\['packages\/elements\/dist\/theme\/browser\.js', ([\d.]+)\]/.exec(budgets)), [
        ['AGENTS.md', kb(/`\.\/theme\/browser` is a ≈([\d.]+) KB build/.exec(read('AGENTS.md')))],
        ['packages/elements/README.md', kb(/no-flash script, ≈([\d.]+) KB gzip\)/.exec(read('packages/elements/README.md')))],
        ['apps/site/src/routes/docs/cdn/+page.tsx', kb(/The ≈([\d.]+) KB\s+browser runtime/.exec(read('apps/site/src/routes/docs/cdn/+page.tsx')))],
        ['examples/html/README.md', kb(/uses the ≈([\d.]+) KB `@prismora\/elements\/dist\/theme/.exec(read('examples/html/README.md')))],
        ['examples/html/index.html', kb(/with the ≈([\d.]+) KB browser runtime/.exec(read('examples/html/index.html')))],
      ]],
      ['the React button', kb(/entry: 'react-button',[^}]*maxGzipKB: ([\d.]+)/.exec(treeshake)), [
        ['apps/site/src/routes/+page.tsx', kb(/<code>Button<\/code> from <code>@prismora\/elements\/react<\/code><\/td><td>≈ ?([\d.]+) KB/.exec(home))],
      ]],
    ];
    for (const [what, budget, said] of claims) {
      expect(budget, `The budget of ${what} was not found in tests/budget.test.ts or tests/treeshake.test.ts: update this test.`).toBeGreaterThan(0);
      for (const [file, size] of said) {
        expect(size, `Edit ${file}: the size of ${what} ("≈N KB") was not found where this test looks for it.`).toBeGreaterThan(0);
        // The budget rounded to whole kilobytes (or exactly): "3 KB" for a 3.8 KB budget is off by most of a kilobyte.
        expect(Math.abs(size - budget), `Edit ${file}: it says ${what} is ≈${size} KB, and its budget is ${budget} KB. Write the measured size, rounded, in ${said.map(([f]) => f).join(', ')}.`).toBeLessThanOrEqual(0.5);
      }
      expect(new Set(said.map(([, size]) => size)).size, `The size of ${what} differs between ${said.map(([f, size]) => `${f} (≈${size} KB)`).join(', ')}.`).toBe(1);
    }
  });
});

describe('roadmap', () => {
  test('ROADMAP.md plans only releases that have not shipped (what shipped is in CHANGELOG.md)', () => {
    const released = /^## (\d+\.\d+\.\d+)/m.exec(read('CHANGELOG.md'))?.[1] ?? '';
    expect(released, 'No released version found in CHANGELOG.md: update this test.').not.toBe('');
    const planned = [...read('ROADMAP.md').matchAll(/^## (\d+\.\d+)\b/gm)].map((m) => m[1] ?? '');
    expect(planned.filter((line) => compareVersions(line, versionLine(released)) <= 0), `Edit ROADMAP.md: ${released} has shipped. Remove the sections of released lines (what shipped is in CHANGELOG.md) and move what did not ship to a coming release.`).toEqual([]);
  });
});

describe('docs site', () => {
  test('the docs sidebar, the page metadata and the route folders list the same pages', () => {
    const nav = DOC_NAV.flatMap((g) => g.items.map((i) => i.href));
    const routes = ['/docs', ...folders('apps/site/src/routes/docs').filter((d) => existsSync(join(ROOT, 'apps/site/src/routes/docs', d, '+page.tsx'))).map((d) => `/docs/${d}`)];
    expect(sorted(nav), 'Edit DOC_NAV in apps/site/src/lib/docs.ts: one entry for every page of DOCS in apps/site/src/lib/seo.ts.').toEqual(sorted(Object.keys(DOCS)));
    expect(sorted(Object.keys(DOCS)), 'Edit DOCS in apps/site/src/lib/seo.ts: one entry for every folder with a +page.tsx in apps/site/src/routes/docs.').toEqual(sorted(routes));
  });

  test('the MCP tools named in the docs are the tools of the server', () => {
    const tools = [...read('packages/mcp/src/server.ts').matchAll(/^\s*tool\('([a-z_]+)'/gm)].map((m) => m[1]!);
    expect(tools.length).toBeGreaterThan(5);
    const index = /MCP server: .*\(tools: ([^)]+)\)/.exec(llmsIndex())?.[1]?.split(', ') ?? [];
    expect(sorted(index), 'Edit the "MCP server" line of llmsIndex() in apps/site/src/lib/llms.ts: it lists the tools registered in packages/mcp/src/server.ts.').toEqual(sorted(tools));
    const page = read('apps/site/src/routes/docs/ai/+page.tsx');
    const table = [...page.slice(page.search(/<h2[^>]*>MCP server<\/h2>/), page.search(/<h2[^>]*>CLI<\/h2>/)).matchAll(/<tr><td><code>([a-z_]+)<\/code>/g)].map((m) => m[1]!);
    expect(sorted(table), 'Edit the tool table in apps/site/src/routes/docs/ai/+page.tsx: one row for every tool registered in packages/mcp/src/server.ts.').toEqual(sorted(tools));
  });

  test('agent references include property-only members under their own tags and both CSS guides', () => {
    const blocks = llmsFull().split('### <');
    for (const { tag, properties } of MANIFEST.components) {
      const block = blocks.find((part) => part.startsWith(tag + '>'));
      for (const prop of properties) {
        expect(block, tag).toContain('  - ' + prop.name);
        expect(prop.tsType, tag).toBeTruthy();
        expect(prop.tsType, tag).not.toContain('undefined | undefined');
        if (prop.tsType) expect(block, tag).toContain(prop.tsType);
      }
    }
    for (const page of ['utilities', 'typography']) expect(llmsIndex()).toContain('/components/' + page + ')');
  });

  test('llms.txt: the wrapper packages that register their element are the ones with a component per element', () => {
    const hasButton = (f: string) => ['components/Button.ts', 'components/Button.tsx', 'components/Button.vue', 'Button.svelte'].some((file) => existsSync(join(ROOT, 'packages/elements/src', f, file)));
    expect([...COMPONENT_WRAPPERS], 'Edit COMPONENT_WRAPPERS in apps/site/src/lib/llms.ts: the frameworks whose wrapper (@prismora/elements/<framework>) has a component for each element (a Button file).').toEqual(FRAMEWORKS.filter(hasButton));
    // Every framework has a line under "Framework conventions".
    const conventions = llmsFull().split('## Framework conventions')[1]!.split('## Components')[0]!;
    for (const f of FRAMEWORKS.filter((x) => x !== 'html')) expect(new RegExp(`^- ${f}\\b`, 'im').test(conventions), `Edit llmsFull() in apps/site/src/lib/llms.ts: add a line for ${f} under "Framework conventions".`).toBe(true);
  });

  test('the motion page leaves out exactly the presets the stylesheet does not have', () => {
    // data-animate: `fade` is the rule without a value, the others have one each.
    const css = read('packages/elements/css/src/layout.css');
    const inCss = new Set(['fade', ...[...css.matchAll(/\[data-animate="([a-z-]+)"\]/g)].map((m) => m[1]!)]);
    const scriptOnly = strings(declaration(read('apps/site/src/routes/docs/motion/+page.tsx'), 'SCRIPT_ONLY'));
    expect(sorted(inCss).filter((p) => !(PRESETS as readonly string[]).includes(p)), 'A data-animate preset of packages/elements/css/src/layout.css is missing from PRESETS in packages/elements/src/motion/index.ts.').toEqual([]);
    expect(sorted(scriptOnly), 'Edit SCRIPT_ONLY in apps/site/src/routes/docs/motion/+page.tsx: the presets of PRESETS (packages/elements/src/motion) without a [data-animate="…"] rule in packages/elements/css/src/layout.css.').toEqual(sorted(PRESETS.filter((p) => !inCss.has(p))));
  });

  test('the generator shows every harmony, and starts from the default theme', () => {
    expect(sorted(generator.HARMONIES)).toEqual(sorted(HARMONIES));
    // Component defaults: each one is an attribute of that element, with values to choose from.
    expect(COMPONENT_DEFAULTS.length).toBeGreaterThan(0);
    expect(COMPONENT_DEFAULTS.filter((d) => !d.values.length).map((d) => `${d.component}.${d.prop}`), 'Edit COMPONENT_DEFAULTS in apps/site/src/lib/generator/defaults.ts: these are not enum attributes in the manifest.').toEqual([]);
    expect(generator.DEFAULT_CONFIG).toMatchObject({ ...DEFAULT_THEME, name: generator.DEFAULT_CONFIG.name });
  });
});

describe('theme exports', () => {
  test('every format gives something', () => {
    for (const { id } of EXPORT_FORMATS) expect(exportTheme(DEFAULT_THEME, id).trim().length, `exportTheme(…, '${id}') in packages/elements/src/theme/exports.ts returns nothing: add its case.`).toBeGreaterThan(20);
  });

  test('the Tailwind preset reads only tokens that the theme or the stylesheets declare', () => {
    const cssDir = join(ROOT, 'packages/elements/css/src');
    const sources = [buildThemeCss(DEFAULT_THEME), ...readdirSync(cssDir).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(cssDir, f), 'utf8'))].join('\n');
    const declared = new Set([...sources.matchAll(/(--pm-[a-z0-9-]+)\s*:/g)].map((m) => m[1]!));
    const used = [...new Set([...exportTheme(DEFAULT_THEME, 'tailwind').matchAll(/var\(\s*(--pm-[a-z0-9-]+)/g)].map((m) => m[1]!))];
    expect(used.length).toBeGreaterThan(50);
    expect(used.filter((t) => !declared.has(t)), 'Edit toTailwind() in packages/elements/src/theme/exports.ts: it reads tokens that buildThemeCss() does not declare.').toEqual([]);
  });

  test('every catalog entry is an element of the manifest', () => {
    expect(CATALOG.map((e) => e.tag).filter((t) => !TAGS.has(t)), 'Edit CATALOG in packages/elements/src/catalog.ts: these tags are not in the manifest.').toEqual([]);
  });
});

describe('the site address', () => {
  test('links name the address the site is served at (https://www.prismora.design), not the one that redirects', () => {
    // The changelog's released sections keep the links they were written with; the site opens both.
    const out = Bun.spawnSync(['git', 'grep', '-n', 'https://prismora\\.design', '--', '.', ':!CHANGELOG.md', ':!bun.lock'], { cwd: ROOT }).stdout.toString().trim();
    expect(out ? out.split('\n') : [], 'Write https://www.prismora.design: the bare domain only redirects to it.').toEqual([]);
  });
});

describe('one helper for each job', () => {
  /** Files (outside the tests) whose text matches `pattern`, a git grep regular expression. */
  const filesWith = (pattern: string) => {
    const found = Bun.spawnSync(['git', 'grep', '--untracked', '-l', '-E', pattern, '--', 'packages', 'apps', 'tools', ':!*.test.ts', ':!**/test/**', ':!packages/elements/src/patterns/sources.ts', ':!packages/elements/custom-elements.json'], { cwd: ROOT });
    // 1 is "nothing found"; anything else is a pattern git cannot read.
    if (found.exitCode !== 0 && found.exitCode !== 1) throw new Error(`git grep -E ${pattern}: ${found.stderr.toString()}`);
    return found.stdout.toString().trim().split('\n').filter(Boolean).sort();
  };

  test('a file is saved by utils/download', () => {
    // file-upload makes object URLs for the previews of files it was given, not to save one. The data table saves its
    // CSV in its own few lines: the shared helper costs more bytes than its bundle budget (tests/treeshake.test.ts) has.
    expect(filesWith('createObjectURL'), 'Save a file with downloadFile / downloadCsv / downloadJson of packages/elements/src/utils/download.ts instead of making the link yourself.')
      .toEqual(['packages/elements/src/components/data-table.ts', 'packages/elements/src/components/file-upload.ts', 'packages/elements/src/utils/download.ts']);
  });

  test('relative time is written by utils/format', () => {
    expect(filesWith('RelativeTimeFormat\\('), 'Call formatRelative of packages/elements/src/utils/format.ts instead of a RelativeTimeFormat of your own.').toEqual(['packages/elements/src/utils/format.ts']);
  });

  test('JSON for an inline script is escaped by scriptJson of the theme module', () => {
    expect(filesWith('u2028'), 'Import scriptJson from packages/elements/src/theme/runtime.ts (`@prismora/elements/theme`) instead of escaping JSON for a script yourself.').toEqual(['packages/elements/src/theme/runtime.ts']);
  });

  test('whether to move is decided by reduced-motion.ts', () => {
    // Elements that follow the setting as it changes keep a MediaQueryList of their own; nothing reads it once.
    expect(filesWith("prefers-reduced-motion: reduce\\)'\\)\\.matches"), 'Call reducedMotion (packages/elements/src/reduced-motion.ts) or prefersReducedMotion (utils/dom): data-motion on the page or a component decides first, across shadow roots.')
      .toEqual(['packages/elements/src/reduced-motion.ts']);
  });

  test('an Apple keyboard is told by is-mac.ts', () => {
    // A page's inline script takes APPLE_KEYS_SCRIPT from it, so the rule is written once.
    expect(filesWith('navigator\\.platform'), 'Call isMac or use APPLE_KEYS_SCRIPT (packages/elements/src/is-mac.ts) instead of reading navigator.platform.')
      .toEqual(['packages/elements/src/is-mac.ts']);
  });

  test('the saved theme has one key, THEME_STORAGE_KEY, and one way to change it', () => {
    expect(filesWith("'pm-theme'"), 'Import THEME_STORAGE_KEY (and savedTheme / saveTheme to read and change what is saved) from packages/elements/src/theme-options.ts.').toEqual(['packages/elements/src/theme-options.ts']);
  });

  test("the colour modes are MODES of theme-options.ts", () => {
    expect(filesWith("'light' \\| 'dark' \\| 'system'|'system' \\| 'light' \\| 'dark'|\\['light', 'dark', 'system'\\]|\\['system', 'light', 'dark'\\]"), 'Import MODES or ModePreference (packages/elements/src/theme-options.ts, re-exported by @prismora/elements/theme) instead of writing the modes out.').toEqual(['packages/elements/src/theme-options.ts']);
  });

  test('stylesheets are read by tools/css-rules.ts', () => {
    expect(filesWith('function splitList|function styleRules'), 'Import splitList / styleRules from tools/css-rules.ts instead of walking a stylesheet again.').toEqual(['tools/css-rules.ts']);
    expect(filesWith('replace\\(/\\\\/\\\\\\*\\[\\\\s\\\\S\\]'), 'Import withoutComments from tools/css-rules.ts: it leaves a "/*" inside a string alone.').toEqual([]);
  });

  test('versions are compared by compareVersions of packages/elements/src/version.ts', () => {
    expect(filesWith("const (newer|lineOf) = \\(|function (newer|lineOf|compareLines)\\("), 'Import compareVersions / versionLine from packages/elements/src/version.ts (`@prismora/elements/version`): it orders pre-releases as semver does.').toEqual([]);
  });

  test('text is indented by indent.ts', () => {
    expect(filesWith("split\\('\\\\n'\\)\\.map\\(\\(l\\) => \\(l \\? by \\+ l"), 'Import indent from packages/elements/src/indent.ts.').toEqual(['packages/elements/src/indent.ts']);
  });

  test('a card number is checked by isCardNumber of utils/validate', () => {
    expect(filesWith('n > 9 \\? n - 9'), 'Import isCardNumber from packages/elements/src/utils/validate.ts instead of a Luhn check of your own.').toEqual(['packages/elements/src/utils/validate.ts']);
  });

  test('"an object with keys" is isRecord of utils/validate, and an answer\'s components are uiOf of the AI module', () => {
    expect(filesWith("=== 'object' && [a-z]+ !== null && !Array\\.isArray"), 'Import isRecord from @prismora/elements/utils/validate instead of a guard of your own.').toEqual(['packages/elements/src/utils/validate.ts']);
    expect(filesWith("'ui' in value|Object\\.hasOwn\\(value, 'ui'\\)"), 'Read an answer with uiOf from @prismora/elements/ai.').toEqual(['packages/elements/src/ai/check.ts']);
  });

  test('names are spelled by utils/names (camelCase, kebabCase, pascalCase, componentName, eventProp)', () => {
    const own = ["replace\\(/-\\(\\\\w\\)/g", "replace\\(/-\\(\\[a-z\\]\\)/g", "\\(\\[a-z0-9\\]\\)\\(\\[A-Z\\]\\)", "replace\\(/\\(\\^\\|-\\)", "split\\('-'\\)\\.map\\(\\(p\\) => p\\[0\\]"];
    // The icons package spells its export names itself (elements do not depend on it; its test compares the two).
    expect(own.flatMap(filesWith).filter((f) => f !== 'packages/icons/src/names.ts'), 'Import the spelling from @prismora/elements/utils/names instead of a replace of your own.').toEqual(['packages/elements/src/utils/names.ts', 'packages/elements/src/utils/names.ts']);
  });

  test('the browser is launched and Chrome found by tools/browser.ts', () => {
    expect(filesWith("CHROME_PATH \\?\\?"), 'Import CHROME_PATH (or launch) from tools/browser.ts.').toEqual(['tools/browser.ts']);
    // Tests too: a browser of their own has the desktop of whoever runs them, and its colour picker takes the mouse.
    const own = Bun.spawnSync(['git', 'grep', '--untracked', '-l', '-E', "\\b(launch|launchPersistentContext|launchServer|connectOverCDP)\\(.*(executablePath|headless|channel|userDataDir)|\\b(chromium|firefox|webkit)\\)?\\.(launch|connect)|import \\{[^}]*\\b(chromium|firefox|webkit)\\b[^}]*\\} from .playwright|google-chrome.*--headless", '--', '*.ts', '*.tsx', '*.js', '*.mjs', ':!packages/mcp/test/drift.test.ts'], { cwd: ROOT });
    expect(own.stdout.toString().trim().split('\n'), 'Start the browser with launch() of tools/browser.ts.').toEqual(['tools/browser.ts']);
    expect(filesWith("from '(\\.\\./)+tests/"), 'Tools and the site import the browser and the server from tools/browser.ts, not from the tests.').toEqual([]);
  });

  test('elements keep what they remember with persisted of utils/storage', () => {
    // The theme (its browser bundle is at its budget, and its own no-flash script reads the same key before the page
    // paints), the code-block choices (read entry by entry, and by their own pre-paint script) and the data table (at its
    // bundle budget, tests/treeshake.test.ts) read storage themselves.
    expect(filesWith('localStorage\\.(get|set|remove)Item').filter((f) => f.startsWith('packages/elements/src/') && !f.includes('/patterns/')), 'Keep the value with persisted from packages/elements/src/utils/storage.ts.').toEqual(['packages/elements/src/components/data-table.ts', 'packages/elements/src/theme-options.ts', 'packages/elements/src/theme/runtime.ts', 'packages/elements/src/utils/code-variants.ts']);
  });

  test('the site and the repository are named by SITE_URL and REPO_URL (packages/elements/src/version.ts)', () => {
    // Code only: a test states the address it expects, and prose (Markdown, comments) may name it.
    const code = (pattern: string) => filesWith(pattern).filter((f) => /\.tsx?$/.test(f) && !/(^|\/)tests?\/|\.test\.ts$|patterns\/sources\.ts$/.test(f));
    expect(code("['\"`(]https://(www\\.)?prismora\\.design|github\\.com/axxra/prismora"), 'Import SITE_URL / REPO_URL from @prismora/elements/version.').toEqual(['packages/elements/src/version.ts']);
  });

  test("a demo's attributes are read by demoAttrs of the site (apps/site/src/lib/api.ts), in the site and its tests", () => {
    expect(filesWith('function demoAttrs'), 'Import demoAttrs from apps/site/src/lib/api.ts.').toEqual(['apps/site/src/lib/api.ts']);
  });

  test('templates and the AI renderer find their parts with utils/dom and the element classes, without casts', () => {
    // `part`/`refs` throw on a missing part and the element classes type what is found; a cast or a `!` would hide
    // both again. `as const` is not a cast.
    const dir = join(ROOT, 'packages/elements/src/patterns');
    const files = [...readdirSync(dir).filter((d) => existsSync(join(dir, d, 'behavior.ts'))).map((d) => `packages/elements/src/patterns/${d}/behavior.ts`), 'packages/elements/src/ai/render.ts'];
    const escapes = files.flatMap((file) => {
      const src = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true);
      const found: string[] = [];
      const at = (n: ts.Node) => `${file}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
      const visit = (n: ts.Node): void => {
        if ((ts.isAsExpression(n) || ts.isTypeAssertionExpression(n)) && n.type.getText() !== 'const') found.push(`${at(n)} as ${n.type.getText()}`);
        if (ts.isNonNullExpression(n)) found.push(`${at(n)} ${n.getText()}`);
        if (n.kind === ts.SyntaxKind.AnyKeyword) found.push(`${at(n)} any`);
        ts.forEachChild(n, visit);
      };
      visit(src);
      return found;
    });
    expect(escapes, 'Use part/refs/closestTarget from utils/dom, the Pm… element classes, and isKey/isOneOf/optionOf for what a control reports.').toEqual([]);
  });

  test('templates write money, dates and numbers with utils/format', () => {
    const inTemplates = (pattern: string) => filesWith(pattern).filter((f) => f.startsWith('packages/elements/src/patterns/'));
    // A data table's column formats its own cells (`formatOptions`); the settings page previews a reader's own choice.
    expect(inTemplates("style: 'currency'|Intl\\.DateTimeFormat\\('en-[A-Z]+', \\{ dateStyle|toLocaleString\\("), 'Write money with formatCurrency, a date with formatDate and a number with formatNumber (packages/elements/src/utils/format.ts), once per template in its data.ts.').toEqual([]);
  });
});
