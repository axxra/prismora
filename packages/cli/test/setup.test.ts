/**
 * A project that is set up already, or that init cannot set up alone: `init` again with other answers, app files in other
 * places, apps that an earlier version set up, and what `doctor` says of each.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { settingsOf } from '../src/init';
import { CASES } from './frameworks';
import { HTML, cli, doctor, edited, init, pkg, read, tree, workspace, write } from './workspace';

const { root, project } = workspace('setup');
type Run = ReturnType<typeof init>;
/** What init leaves to a person. */
const steps = (r: Run) => r.changes.flatMap((c) => (c.type === 'manual' && c.todo ? [c] : []));
const notes = (r: Run) => r.changes.filter((c) => c.type === 'manual').map((c) => c.summary).join('\n');
/** The checks of doctor that are about the setup of the app's files. */
const setup = (dir: string) => doctor(dir).map((c) => c.message).filter((m) => /wired in|not set up|no such file/.test(m));
const WIRED = ['styles, elements and the no-flash script are wired in'];
const install = (dir: string, version = '0.16.1') => write(dir, 'node_modules/@prismora/elements/package.json', JSON.stringify({ name: '@prismora/elements', version }));

describe('init again with other answers', () => {
  for (const [i, c] of CASES.entries()) {
    test(`${c.kind} ${i}: the app's files are those of a first run with these answers`, () => {
      const css = c.expect.find((file) => file.endsWith('prismora.theme.css')) ?? '';
      const config = c.expect.find((file) => /prismora\.theme\.m?ts|prismora\.theme\.mjs/.test(file)) ?? '';
      const moved = css.replace('prismora.theme.css', 'theme/shop.css');
      const answers = ['--mode', 'light', '--mobile', 'web', '--css', moved];
      const dir = project(`again-${i}`, c.files);
      init(dir, ['--mode', 'dark']);
      // The fonts are the theme's: they change in its config.
      const fonts = read(dir, config).includes('"inter"');
      write(dir, config, read(dir, config).replace('"inter"', '"editorial"'));
      const again = init(dir, answers);
      expect(steps(again)).toEqual([]);
      expect(notes(again)).toContain(`Nothing that init knows loads ${css} any more.`);
      /** What a first run with these answers writes, beside the theme CSS of the run before. */
      const first = (name: string, args: string[], left: string) => {
        const fresh = project(`${name}-${i}`, c.files);
        init(fresh, [...args, ...(fonts ? ['--font', 'editorial'] : [])]);
        return { ...tree(fresh), [left]: read(dir, left) };
      };
      expect(tree(dir)).toEqual(first('fresh', answers, css));
      expect(edited(init(dir))).toEqual([]);
      expect(setup(dir)).toEqual(WIRED);
      init(dir, ['--mode', 'system', '--css', css]);
      expect(tree(dir)).toEqual(first('back', ['--mobile', 'web'], moved));
    });
  }

  test('an answer that init cannot bring into the app stays as it was, with a step for a person', () => {
    const dir = project('own-lines', { 'package.json': pkg({ react: '19' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.tsx': '\n' });
    init(dir);
    write(dir, 'src/main.tsx', read(dir, 'src/main.tsx').replace("'./prismora.theme.css'", "'@/prismora.theme.css'"));
    const before = tree(dir);
    const r = init(dir, ['--css', 'src/theme/shop.css']);
    expect(edited(r)).toEqual([]);
    expect(tree(dir)).toEqual(before);
    expect(steps(r).map((s) => s.summary)).toEqual([expect.stringContaining('"css" in prismora.json stays "src/prismora.theme.css". To change it, import src/theme/shop.css instead of src/prismora.theme.css')]);
  });

  test('an answer that takes something away holds when a person did it already', () => {
    const dir = project('taken-away', { 'package.json': pkg({ react: '19' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.tsx': '\n' });
    init(dir, ['--mode', 'dark']);
    write(dir, 'index.html', read(dir, 'index.html').replace(' data-mode="dark"', '').replace(' mobile', ''));
    const r = init(dir, ['--mode', 'system', '--mobile', 'web']);
    expect(steps(r)).toEqual([]);
    expect(JSON.parse(read(dir, 'prismora.json'))).toMatchObject({ mode: 'system', mobile: 'web' });
  });

  test('the theme options do not count in a project with a theme config, and init says so', () => {
    const dir = project('own-theme', { 'package.json': pkg({ react: '19' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.tsx': '\n' });
    init(dir);
    const before = tree(dir);
    const r = init(dir, ['--seed', '#16a34a', '--font', 'editorial', '--contrast', 'more']);
    expect(tree(dir)).toEqual(before);
    expect(r.packages).toContain('@prismora/fonts');
    expect(notes(r)).toContain('--seed, --contrast, --font are not used: change the theme in prismora.theme.ts.');
    // On a terminal the fonts are not asked for either: framework, mode, phones, CSS path, wiring, notes, MCP server.
    const asked = cli(dir, ['init', '--no-install'], { env: { PRISMORA_INTERACTIVE: '1' }, input: '\n\n\n\n\n\n\ny\n' });
    expect(asked.code, asked.err).toBe(0);
    expect(asked.out + asked.err).not.toContain('Fonts');
    expect(asked.out + asked.err).toContain('Default colour mode');
  });
});

describe('an app whose files are elsewhere', () => {
  for (const kind of new Set(CASES.map((c) => c.kind))) {
    test(`${kind}: doctor names every step that init left to a person`, () => {
      const deps = CASES.find((c) => c.kind === kind)?.files['package.json'] ?? pkg({});
      // An app that has its package, and none of the files that init looks for.
      const dir = project(`elsewhere-${kind}`, { 'package.json': deps, 'tsconfig.json': '{}', 'src/boot/start.ts': 'export {};\n' });
      const r = init(dir);
      if (kind === 'html') return expect(setup(dir)).toEqual(WIRED);
      const left = steps(r);
      expect(left.length).toBeGreaterThan(0);
      expect(setup(dir)).toHaveLength(left.length);
      expect(setup(dir)).not.toContain(WIRED[0]);
      // The lines that init printed, in a file it does not know: doctor finds them, and init adds nothing twice.
      write(dir, 'src/boot/start.ts', `${left.map((s) => s.code ?? s.summary).join('\n')}\n// isCustomElement in vite.config.js\nimport { noFlashScript } from '@prismora/elements/theme';\nimport '@prismora/elements/define';\n`);
      expect(setup(dir).filter((m) => !m.includes('containerAttributes'))).toEqual(kind === 'qwik' ? [] : WIRED);
      expect(edited(init(dir))).toEqual([]);
    });
  }

  test('Next.js: a root layout per language or section gets its own styles and script', () => {
    const layout = 'export default function Layout({ children }) {\n  return (\n    <html lang="en">\n      <body>{children}</body>\n    </html>\n  );\n}\n';
    const next = { 'package.json': pkg({ next: '16', react: '19' }), 'tsconfig.json': '{}' };
    const one = project('next-locale', { ...next, 'src/app/[locale]/layout.tsx': layout });
    init(one);
    expect(read(one, 'src/app/[locale]/layout.tsx')).toStartWith("import '@prismora/elements/css/foundation-core.css';\nimport '@prismora/fonts/pairing-inter.css';\nimport '../prismora.theme.css';\nimport { noFlashScript }");
    expect(read(one, 'src/app/[locale]/layout.tsx')).toContain('<head><script dangerouslySetInnerHTML={{ __html: noFlashScript }} /></head>');
    expect(setup(one)).toEqual(WIRED);
    const two = project('next-groups', { ...next, 'app/(shop)/layout.tsx': layout, 'app/(admin)/layout.tsx': layout, 'app/layout.tsx': 'export default ({ children }) => children;\n' });
    expect(edited(init(two))).toEqual(['app/(admin)/layout.tsx', 'app/(shop)/layout.tsx', 'app/prismora.theme.css', 'prismora.json', 'prismora.theme.ts']);
    expect(setup(two)).toEqual(WIRED);
    // No layout at all: the lines to paste count from where the layout goes.
    const none = steps(init(project('next-none', { ...next, 'src/app/page.tsx': 'export default () => null;\n' })));
    expect(none[0]?.summary).toContain('src/app/layout.tsx');
    expect(none[0]?.code).toContain("import './prismora.theme.css';");
  });

  test('base styles that a person loads get the theme and its fonts right below them', () => {
    const react = { 'package.json': pkg({ react: '19' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.tsx': "import './index.css';\n" };
    const page = (link: string) => HTML.replace('</head>', `  ${link}\n  </head>`);
    const link = '<link rel="stylesheet" href="https://cdn.example.com/npm/@prismora/elements@0.17.0/css/dist/prismora.css">';
    const cases: [name: string, files: Record<string, string>, file: string, lines: string][] = [
      ['module', { ...react, 'src/main.tsx': "import '@prismora/elements/css/foundation.css';\nimport './index.css';\n" }, 'src/main.tsx',
        "import '@prismora/elements/css/foundation.css';\nimport '@prismora/fonts/pairing-inter.css';\nimport './prismora.theme.css';\nimport './index.css';\n"],
      ['sheet', { ...react, 'src/index.css': '@import "@prismora/elements/css";\nbody {}\n' }, 'src/index.css',
        '@import "@prismora/elements/css";\n@import "@prismora/fonts/pairing-inter.css";\n@import "./prismora.theme.css";\nbody {}\n'],
      ['comments', { ...react, 'src/index.css': '/*\n@import "@prismora/elements/css/core.css";\n*/\n@import "@prismora/elements/css"; /* All of it. */\nbody {}\n' }, 'src/index.css',
        '/*\n@import "@prismora/elements/css/core.css";\n*/\n@import "@prismora/elements/css"; /* All of it. */\n@import "@prismora/fonts/pairing-inter.css";\n@import "./prismora.theme.css";\nbody {}\n'],
      ['page', { 'index.html': page(link) }, 'index.html', `    <title>App</title>\n    ${link}\n    <link rel="stylesheet" href="./prismora.theme.css">\n  </head>`],
    ];
    for (const [name, files, file, lines] of cases) {
      const dir = project(`by-hand-${name}`, files);
      init(dir);
      expect(read(dir, file)).toContain(lines);
      expect(setup(dir)).toEqual(WIRED);
      expect(edited(init(dir))).toEqual([]);
      // The theme is there, and nothing loads it: doctor says so.
      write(dir, file, files[file] ?? '');
      expect(setup(dir)).toContainEqual(expect.stringContaining(`${file} is not set up (`));
      expect(setup(dir).join()).toContain('your theme below the base styles');
    }
    // Two layouts that write a document: each has the base styles.
    const shop = "import '@prismora/elements/css/foundation.css';\nexport default ({ children }) => <html><body>{children}</body></html>;\n";
    const two = project('by-hand-two', { 'package.json': pkg({ next: '16', react: '19' }), 'tsconfig.json': '{}', 'app/(a)/layout.tsx': shop, 'app/(b)/layout.tsx': shop });
    init(two);
    for (const file of ['app/(a)/layout.tsx', 'app/(b)/layout.tsx']) expect(read(two, file)).toContain("foundation.css';\nimport '@prismora/fonts/pairing-inter.css';\nimport '../prismora.theme.css';\n");
    // Where they are part of a list or of a layer, the line is a step for a person.
    const css = '@import "@prismora/elements/css" layer(base);\nbody {}\n';
    for (const [name, files, file, code] of [
      ['nuxt', { 'package.json': pkg({ nuxt: '4', vue: '3' }), 'nuxt.config.ts': "export default defineNuxtConfig({ css: ['@prismora/elements/css/foundation.css'] });\n", 'app/app.vue': '<template />\n' }, 'nuxt.config.ts', '~/assets/css/prismora.theme.css'],
      ['layer', { ...react, 'src/index.css': css }, 'src/index.css', './prismora.theme.css'],
    ] as const) {
      const dir = project(`by-hand-${name}`, files);
      expect(steps(init(dir)).find((s) => s.summary.includes('right below'))).toMatchObject({ summary: `Load your theme right below Prismora's base styles in ${file}:`, code: `@prismora/fonts/pairing-inter.css\n${code}` });
      if (name === 'layer') expect(read(dir, file)).toBe(css);
    }
  });

  test('the sheet of one component is not the styles of an app', () => {
    const dir = project('one-sheet', { 'package.json': pkg({ react: '19' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.tsx': "import '@prismora/elements/css/components/card.css';\n" });
    expect(setup(dir)).toContainEqual(expect.stringContaining('src/main.tsx is not set up (Prismora styles)'));
    init(dir);
    expect(read(dir, 'src/main.tsx')).toBe("import '@prismora/elements/css/foundation-core.css';\nimport '@prismora/fonts/pairing-inter.css';\nimport './prismora.theme.css';\nimport '@prismora/elements/css/components/card.css';\n");
  });

  test('a document without a <head> in the layout gets the styles, and the script is a step for a person', () => {
    const dir = project('next-document', { 'package.json': pkg({ next: '16', react: '19' }), 'tsconfig.json': '{}', 'app/layout.tsx': "import { Document } from '../ui/document';\nexport default ({ children }) => <Document>{children}</Document>;\n" });
    const r = init(dir);
    expect(read(dir, 'app/layout.tsx')).toContain('foundation-core.css');
    expect(read(dir, 'app/layout.tsx')).not.toContain('noFlashScript');
    expect(steps(r).map((s) => s.summary)).toEqual(['Inline noFlashScript first in the <head> of your document (app/layout.tsx writes none):']);
  });
});

describe('doctor', () => {
  test('fails when the package is in package.json and not in node_modules', () => {
    const files = { 'package.json': pkg({ react: '19', '@prismora/elements': '^0.16.0' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.tsx': '\n', 'pnpm-lock.yaml': '' };
    const dir = project('not-installed', files);
    init(dir);
    const r = cli(dir, ['doctor', '--json']);
    expect(r.code).toBe(1);
    expect(doctor(dir)[0]).toEqual({ level: 'fail', message: '@prismora/elements is in package.json but not installed — pnpm install' });
    install(dir);
    expect(doctor(dir)[0]).toEqual({ level: 'ok', message: '@prismora/elements installed' });
    // Yarn's Plug'n'Play keeps no node_modules folder.
    const pnp = project('plug-n-play', { ...files, '.pnp.cjs': '' });
    init(pnp);
    expect(doctor(pnp)[0]?.level).toBe('ok');
  });

  test('a plain HTML app in a workspace links the packages where they are', () => {
    const mono = project('mono', { 'package.json': JSON.stringify({ private: true, workspaces: ['apps/*'] }), 'package-lock.json': '{}', 'apps/site/package.json': JSON.stringify({ dependencies: { '@prismora/elements': '^0.16.0' } }), 'apps/site/index.html': HTML });
    const site = join(mono, 'apps/site');
    const r = init(site);
    expect(read(site, 'index.html')).toContain('href="../../node_modules/@prismora/elements/css/dist/core.css"');
    expect(notes(r)).toContain('../../node_modules, so serve the workspace folder');
    install(mono);
    expect(setup(site)).toEqual(['../../node_modules/@prismora/elements/css/dist/core.css', '../../node_modules/@prismora/elements/dist/prismora.standalone.js'].map((link) => expect.stringContaining(`${link}: no such file.`)));
    write(mono, 'node_modules/@prismora/elements/css/dist/core.css', '');
    write(mono, 'node_modules/@prismora/elements/dist/prismora.standalone.js', '');
    expect(setup(site)).toEqual(WIRED);
    // pnpm links the packages into each app.
    const pnpm = project('mono-pnpm', { 'package.json': '{}', 'pnpm-workspace.yaml': "packages:\n  - 'apps/*'\n", 'pnpm-lock.yaml': '', 'apps/site/package.json': '{}', 'apps/site/index.html': HTML });
    init(join(pnpm, 'apps/site'));
    expect(read(pnpm, 'apps/site/index.html')).toContain('href="./node_modules/@prismora/elements/css/dist/core.css"');
  });
});

test('at the root of a workspace init names the apps, however its list is written', () => {
  for (const [i, list] of ["packages: ['apps/*', \"packages/*\"]\n", "packages:\n  - 'apps/*' # the apps\n  - packages/*\ncatalog:\n  react: ^19\n"].entries()) {
    const dir = project(`pnpm-root-${i}`, { 'package.json': '{ "private": true }', 'pnpm-workspace.yaml': list, 'apps/web/package.json': pkg({ react: '19' }) });
    const r = cli(dir, ['init', '--yes', '--no-install']);
    expect(r.code).toBe(1);
    expect(r.err).toContain('\n  cd apps/web && ');
  }
});

describe('Tailwind', () => {
  const next = { 'package.json': pkg({ next: '16', react: '19', tailwindcss: '4', '@prismora/elements': '^0.16.0' }), 'tsconfig.json': '{}', 'node_modules/@prismora/elements/package.json': '{"version":"0.16.1"}' };
  const layout = (imports: string) => `${imports}\nexport default function RootLayout({ children }) {\n  return (\n    <html lang="en" suppressHydrationWarning mobile="">\n      <head><script dangerouslySetInnerHTML={{ __html: noFlashScript }} /></head>\n      <body>{children}</body>\n    </html>\n  );\n}\n`;
  const sheets = "import '@prismora/elements/css/foundation-core.css';\nimport './prismora.theme.css';\nimport { noFlashScript } from '@prismora/elements/theme';\n";

  test('an app that was set up before the layer order had a sheet gets it, above its first sheet', () => {
    const dir = project('tailwind-old', { ...next, 'app/globals.css': "@import 'tailwindcss';\n", 'app/layout.tsx': layout(`${sheets}import './globals.css';`) });
    const missing = 'app/layout.tsx is not set up (Tailwind reset, Prismora and utility layer order)';
    expect(setup(dir).some((m) => m.startsWith(missing))).toBe(true);
    init(dir);
    expect(read(dir, 'app/layout.tsx')).toStartWith("import './prismora.layers.css';\nimport '@prismora/elements/css/foundation-core.css';");
    expect(read(dir, 'app/prismora.layers.css')).toContain('@layer theme, base, pm, components, utilities;');
    expect(setup(dir)).toEqual(WIRED);
    expect(edited(init(dir))).toEqual([]);
    // The file alone is not enough: the app has to load it first.
    write(dir, 'app/layout.tsx', layout(`${sheets}import './prismora.layers.css';`));
    expect(setup(dir)).toEqual([expect.stringContaining(missing)]);
  });

  test('the documented setup is complete: the order stands first in a sheet of the app', () => {
    const css = "@layer theme, base, pm, components, utilities;\n@import 'tailwindcss';\n@import '@prismora/elements/css';\n";
    const dir = project('tailwind-docs', { ...next, 'app/globals.css': css, 'app/layout.tsx': layout("import './globals.css';\nimport { noFlashScript } from '@prismora/elements/theme';") });
    expect(setup(dir)).toEqual(WIRED);
    // An order in a comment is none.
    write(dir, 'app/globals.css', "/* @layer theme, base, pm, components, utilities; */\n@import 'tailwindcss';\n@import '@prismora/elements/css';\n");
    init(dir);
    expect(read(dir, 'app/layout.tsx')).toStartWith("import './prismora.layers.css';\nimport './globals.css';");
    expect(setup(dir)).toEqual(WIRED);
  });

  for (const c of CASES) {
    if (c.kind === 'html' && !('package.json' in c.files)) continue;
    test(`${c.kind} (${Object.keys(c.files).at(-1)}): the order comes first in a new app`, () => {
      const deps: { dependencies: Record<string, string> } = JSON.parse(c.files['package.json'] ?? '{}');
      const dir = project(`tailwind-${c.kind}-${Object.keys(c.files).length}`, { ...c.files, 'package.json': JSON.stringify({ ...deps, dependencies: { ...deps.dependencies, tailwindcss: '4' } }) });
      init(dir);
      const first = Object.values(tree(dir)).filter((text) => text.includes('@prismora/elements/css/foundation'));
      expect(first.length).toBeGreaterThan(0);
      for (const text of first) {
        expect(text.split('prismora.layers.css')).toHaveLength(2);
        expect(text.indexOf('prismora.layers.css')).toBeLessThan(text.indexOf('@prismora/elements/css/foundation'));
      }
      expect(edited(init(dir))).toEqual([]);
    });
  }

  test('Fyrqo loads app.css before the layout, so the order stands there', () => {
    const dir = project('tailwind-fyrqo', { 'package.json': pkg({ fyrqo: '0.22', tailwindcss: '4' }), 'fyrqo.config.ts': 'export default {}', 'src/app.css': "@import 'tailwindcss';\n", 'src/routes/+layout.tsx': 'export default (props) => <>{props.children}</>;\n' });
    init(dir);
    expect(read(dir, 'src/app.css')).toStartWith("@layer theme, base, pm, components, utilities;\n@import 'tailwindcss';");
    expect(edited(init(dir))).toEqual([]);
  });
});

describe('the commands that the CLI prints or starts', () => {
  /** The bare name is a package that is not ours: only where the CLI is installed is it a command. */
  const bare = /(?:npx|bunx|pnpm exec|pnpm dlx|yarn(?: dlx)?) prismora\b/;

  test('name the package where the project does not have the CLI, and the command where it does', () => {
    for (const [pm, lock, run] of [['npm', 'package-lock.json', 'npx'], ['pnpm', 'pnpm-lock.yaml', 'pnpm dlx'], ['bun', 'bun.lock', 'bunx'], ['yarn', 'yarn.lock', 'yarn dlx']] as const) {
      for (const kind of ['react', 'fyrqo']) {
        const files = { 'package.json': pkg({ [kind]: '1' }), [lock]: '', 'src/main.tsx': '\n' };
        const dir = project(`commands-${pm}-${kind}`, files);
        const r = cli(dir, ['init', '--yes', '--no-install', '--agents']);
        const all = `${r.out}\n${r.err}\n${read(dir, 'AGENTS.md')}\n${cli(dir, ['doctor']).out}`;
        expect(all).toContain(`${run} @prismora/cli `);
        expect(all.split('\n').filter((line) => bare.test(line))).toEqual([]);
        const own = project(`commands-${pm}-${kind}-own`, { ...files, 'package.json': pkg({ [kind]: '1', '@prismora/cli': '1' }) });
        expect(cli(own, ['init', '--yes', '--no-install', '--agents']).out).toMatch(bare);
        expect(read(own, 'AGENTS.md')).toMatch(bare);
        expect(read(own, 'AGENTS.md')).not.toContain('@prismora/cli');
      }
    }
  });

  test('Yarn 1 has no way to run a package that is not installed, so npx does it', () => {
    const dir = project('yarn-1', { 'package.json': pkg({ react: '19' }), 'yarn.lock': '# yarn lockfile v1\n', 'src/main.tsx': '\n' });
    expect(cli(dir, ['init', '--yes', '--no-install']).out).toContain('npx @prismora/cli add dashboard --write');
  });

  test('update builds the theme with the CLI of the version it installed', () => {
    const dir = project('update', { 'package.json': pkg({ react: '19', '@prismora/elements': '^0.16.0' }), 'package-lock.json': '{}', 'index.html': HTML, 'src/main.tsx': '\n' });
    init(dir);
    // What the package manager would run, written down.
    for (const name of ['npm', 'npx']) write(root, `bin/${name}`, `#!/bin/sh\necho "${name} $*" >> "${dir}/ran.txt"\n`);
    expect(Bun.spawnSync(['chmod', '+x', join(root, 'bin/npm'), join(root, 'bin/npx')]).exitCode).toBe(0);
    const r = cli(dir, ['update', '--to', '0.17.0'], { env: { PATH: `${join(root, 'bin')}:${process.env['PATH'] ?? ''}` } });
    expect(r.code, r.err).toBe(0);
    expect(read(dir, 'ran.txt').trim().split('\n')).toEqual(['npm install @prismora/elements@0.17.0', 'npx @prismora/cli@0.17.0 theme build']);
  });
});

test('paths written on Windows are the same paths elsewhere', () => {
  expect(settingsOf({ css: 'src\\a.css', theme: 'config\\prismora.theme.ts', pages: 'src\\routes' })).toEqual({ css: 'src/a.css', theme: 'config/prismora.theme.ts', pages: 'src/routes' });
  const dir = project('windows', { 'package.json': pkg({ react: '19' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.tsx': '\n' });
  init(dir, ['--css', 'src\\theme\\shop.css']);
  expect(JSON.parse(read(dir, 'prismora.json')).css).toBe('src/theme/shop.css');
  expect(read(dir, 'src/main.tsx')).toContain("import './theme/shop.css';");
  // As an earlier version recorded it.
  write(dir, 'prismora.json', read(dir, 'prismora.json').replace('src/theme/shop.css', 'src\\\\theme\\\\shop.css'));
  write(dir, 'src/theme/shop.css', '');
  expect(cli(dir, ['theme', 'build']).code).toBe(0);
  expect(read(dir, 'src/theme/shop.css')).toContain('--pm-color-accent-solid');
  expect(existsSync(join(dir, 'src\\theme\\shop.css'))).toBe(false);
});
