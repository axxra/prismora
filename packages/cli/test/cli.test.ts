/**
 * prismora CLI: `init` for every framework layout (files created, entry files wired, idempotent re-runs), the
 * interactive flow with piped answers, flag validation, theme build from the generated config, `add --write`, and
 * `doctor`. Set PRISMORA_NODE=/path/to/node to also run the bundled dist/prismora.js under Node.
 */
import { afterAll, describe, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const BIN = join(import.meta.dir, '../src/bin.ts');
const root = mkdtempSync(join(tmpdir(), 'prismora-cli-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

function project(name: string, files: Record<string, string>) {
  const dir = join(root, name);
  for (const [f, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), content);
  }
  mkdirSync(dir, { recursive: true });
  return dir;
}
function cli(cwd: string, args: string[], opts: { input?: string; env?: Record<string, string>; runtime?: string[] } = {}) {
  const r = Bun.spawnSync([...(opts.runtime ?? [process.execPath, BIN]), ...args], {
    cwd, stdin: opts.input === undefined ? 'ignore' : new TextEncoder().encode(opts.input),
    env: { ...process.env, NO_COLOR: '1', ...opts.env },
  });
  return { code: r.exitCode, out: r.stdout.toString(), err: r.stderr.toString() };
}
const read = (dir: string, f: string) => readFileSync(join(dir, f), 'utf8');
const pkg = (deps: Record<string, string>) => JSON.stringify({ name: 'app', private: true, dependencies: deps, devDependencies: { typescript: '5' } });
const HTML = '<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="UTF-8" />\n    <title>App</title>\n  </head>\n  <body><div id="app"></div></body>\n</html>\n';
const init = (dir: string, extra: string[] = []) => {
  const r = cli(dir, ['init', '--yes', '--no-install', '--json', ...extra]);
  expect(r.err).toBe('');
  expect(r.code).toBe(0);
  return JSON.parse(r.out) as { framework: string; packages: string[]; changes: { type: string; file?: string; summary: string }[] };
};
const edited = (r: ReturnType<typeof init>) => r.changes.filter((c) => c.type !== 'manual').map((c) => c.file).sort();

/** Each framework: fixture files, the files init must change, and checks on them. */
const CASES: { kind: string; files: Record<string, string>; expect: string[]; check: (dir: string) => void }[] = [
  {
    kind: 'react',
    files: { 'package.json': pkg({ react: '19', 'react-dom': '19' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.tsx': "import { createRoot } from 'react-dom/client';\n" },
    expect: ['index.html', 'prismora.json', 'prismora.theme.ts', 'src/main.tsx', 'src/prismora.theme.css'],
    check: (d) => {
      expect(read(d, 'src/main.tsx')).toStartWith("import '@prismora/css/foundation.css';\nimport '@prismora/fonts/pairing-inter';\nimport './prismora.theme.css';\n");
      const html = read(d, 'index.html');
      expect(html.indexOf('<script data-prismora>')).toBeGreaterThan(html.indexOf('<meta charset'));
      expect(html).toContain('<html lang="en" mobile>');
    },
  },
  {
    kind: 'next',
    files: {
      'package.json': pkg({ next: '16', react: '19' }), 'tsconfig.json': '{}',
      'src/app/layout.tsx': "import './globals.css';\n\nexport default function RootLayout({ children }: { children: React.ReactNode }) {\n  return (\n    <html lang=\"en\">\n      <body>{children}</body>\n    </html>\n  );\n}\n",
    },
    expect: ['prismora.json', 'prismora.theme.ts', 'src/app/layout.tsx', 'src/app/prismora.theme.css'],
    check: (d) => {
      const s = read(d, 'src/app/layout.tsx');
      expect(s).toContain("import './prismora.theme.css';");
      expect(s).toContain("import { noFlashScript } from '@prismora/theme';");
      expect(s).toContain('<html lang="en" suppressHydrationWarning mobile="">');
      expect(s).toContain('<head><script dangerouslySetInnerHTML={{ __html: noFlashScript }} /></head>');
      expect(JSON.parse(read(d, 'prismora.json')).pages).toBe('src/app');
    },
  },
  {
    kind: 'vue',
    files: {
      'package.json': pkg({ vue: '3' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.ts': "import { createApp } from 'vue';\n",
      'vite.config.ts': "import vue from '@vitejs/plugin-vue';\nexport default { plugins: [vue()] };\n",
    },
    expect: ['index.html', 'prismora.json', 'prismora.theme.ts', 'src/main.ts', 'src/prismora.theme.css', 'vite.config.ts'],
    check: (d) => expect(read(d, 'vite.config.ts')).toContain("isCustomElement: (tag) => tag.startsWith('pm-')"),
  },
  {
    kind: 'nuxt',
    files: { 'package.json': pkg({ nuxt: '4', vue: '3' }), 'tsconfig.json': '{}', 'app/app.vue': '<template><NuxtPage /></template>\n', 'nuxt.config.ts': "export default defineNuxtConfig({\n  devtools: { enabled: true },\n});\n" },
    expect: ['app/assets/css/prismora.theme.css', 'nuxt.config.ts', 'prismora.json', 'prismora.theme.ts'],
    check: (d) => {
      const s = read(d, 'nuxt.config.ts');
      expect(s).toContain("css: ['@prismora/css/foundation.css', '@prismora/fonts/pairing-inter', '~/assets/css/prismora.theme.css'],");
      expect(s).toContain("script: [{ innerHTML: noFlashScript, tagPosition: 'head' }]");
      expect(s).toContain("htmlAttrs: { mobile: '' }");
      expect(s).toStartWith("import { noFlashScript } from '@prismora/theme';");
    },
  },
  {
    kind: 'sveltekit',
    files: { 'package.json': pkg({ '@sveltejs/kit': '2', svelte: '5' }), 'tsconfig.json': '{}', 'src/app.html': '<!doctype html>\n<html lang="en">\n\t<head>\n\t\t<meta charset="utf-8" />\n\t\t%sveltekit.head%\n\t</head>\n\t<body>%sveltekit.body%</body>\n</html>\n' },
    expect: ['prismora.json', 'prismora.theme.ts', 'src/app.html', 'src/prismora.theme.css', 'src/routes/+layout.svelte'],
    check: (d) => {
      expect(read(d, 'src/routes/+layout.svelte')).toContain("  import '../prismora.theme.css';\n");
      expect(read(d, 'src/routes/+layout.svelte')).toContain('{@render children()}');
      expect(read(d, 'src/app.html')).toContain('<script data-prismora>');
    },
  },
  {
    kind: 'solid',
    files: { 'package.json': pkg({ 'solid-js': '1' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/index.tsx': "import { render } from 'solid-js/web';\n" },
    expect: ['index.html', 'prismora.json', 'prismora.theme.ts', 'src/index.tsx', 'src/prismora.theme.css'],
    check: (d) => expect(read(d, 'src/index.tsx')).toContain("import '@prismora/elements/define';"),
  },
  {
    kind: 'astro',
    files: { 'package.json': pkg({ astro: '5' }), 'tsconfig.json': '{}', 'src/layouts/Layout.astro': '---\nconst { title } = Astro.props;\n---\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n    <title>{title}</title>\n  </head>\n  <body><slot /></body>\n</html>\n' },
    expect: ['prismora.json', 'prismora.theme.ts', 'src/layouts/Layout.astro', 'src/prismora.theme.css'],
    check: (d) => {
      const s = read(d, 'src/layouts/Layout.astro');
      expect(s).toStartWith("---\nimport '@prismora/css/foundation.css';");
      expect(s).toContain("import '../prismora.theme.css';");
      expect(s.match(/data-prismora/g)?.length).toBe(1);
      expect(s).toContain('<html lang="en" mobile>');
    },
  },
  {
    kind: 'angular',
    files: { 'package.json': pkg({ '@angular/core': '20' }), 'tsconfig.json': '{}', 'src/index.html': HTML, 'src/styles.css': 'body { margin: 0; }\n', 'src/main.ts': "import { bootstrapApplication } from '@angular/platform-browser';\n" },
    expect: ['prismora.json', 'prismora.theme.ts', 'src/index.html', 'src/main.ts', 'src/prismora.theme.css', 'src/styles.css'],
    check: (d) => {
      expect(read(d, 'src/styles.css')).toStartWith("@import '@prismora/css/foundation.css';\n@import '@prismora/fonts/pairing-inter';\n@import './prismora.theme.css';\n");
      expect(read(d, 'src/main.ts')).toStartWith("import '@prismora/elements/define';");
    },
  },
  {
    kind: 'html',
    files: {},
    expect: ['index.html', 'prismora.json', 'prismora.theme.mjs', 'prismora.theme.css'],
    check: (d) => {
      const s = read(d, 'index.html');
      expect(s).toContain('href="./node_modules/@prismora/css/dist/prismora.css"');
      expect(s).toContain('src="./node_modules/@prismora/elements/dist/prismora.standalone.js"');
      expect(s).toContain('<pm-button>');
    },
  },
];

describe('prismora init', () => {
  for (const c of CASES) {
    test(c.kind, () => {
      const dir = project(`init-${c.kind}`, c.files);
      const r = init(dir);
      expect(r.framework).toBe(c.kind);
      expect(edited(r)).toEqual(c.expect.sort());
      c.check(dir);
      // Re-running only regenerates the theme CSS: nothing is imported or injected twice.
      const again = init(dir);
      expect(edited(again).filter((f) => !f!.endsWith('prismora.theme.css') && f !== 'prismora.json')).toEqual([]);
      for (const f of c.expect) {
        const s = read(dir, f);
        expect(s.split("'@prismora/css/foundation.css'").length, f).toBeLessThanOrEqual(2);
        expect(s.split('data-prismora').length, f).toBeLessThanOrEqual(2);
      }
      // The generated config builds.
      const b = cli(dir, ['theme', 'build', '-o', 'out.css']);
      expect(b.code, b.err).toBe(0);
      expect(read(dir, 'out.css')).toContain('--pm-color-accent-solid');
    });
  }

  test('detects the package manager and lists the framework wrapper', () => {
    const dir = project('pm', { 'package.json': pkg({ vue: '3' }), 'pnpm-lock.yaml': '' });
    const r = init(dir, ['--dry-run']);
    expect(r.packages).toEqual(['@prismora/css', '@prismora/elements', '@prismora/theme', '@prismora/vue', '@prismora/fonts']);
    expect(existsSync(join(dir, 'prismora.json'))).toBe(false);
    expect(JSON.parse(cli(dir, ['init', '--yes', '--dry-run', '--json']).out).packageManager).toBe('pnpm');
  });

  test('interactive answers from piped input', () => {
    const dir = project('interactive', { 'package.json': pkg({ react: '19' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.tsx': '\n' });
    // framework, colour (invalid then valid), surface, corners, density, fonts, mode, phones, css path, wire, install, agents, mcp, confirm
    const answers = ['', 'not-a-colour', '#e11d48', 'glass', '4', 'compact', 'system', 'dark', '2', '', 'y', 'n', 'y', 'cursor', 'y'].join('\n');
    const r = cli(dir, ['init'], { input: `${answers}\n`, env: { PRISMORA_INTERACTIVE: '1' } });
    expect(r.code, r.err).toBe(0);
    expect(r.err).toContain('Enter a colour');
    const theme = read(dir, 'prismora.theme.ts');
    for (const v of ['"#e11d48"', '"glass"', '"soft"', '"compact"']) expect(theme).toContain(v);
    expect(theme).not.toContain('typography');
    expect(read(dir, 'index.html')).toContain('<html lang="en" data-mode="dark">');
    expect(JSON.parse(read(dir, '.cursor/mcp.json')).mcpServers.prismora.args).toEqual(['-y', '@prismora/mcp']);
    expect(read(dir, 'AGENTS.md')).toContain('<!-- prismora -->');
  });

  test('declining the confirmation writes nothing', () => {
    const dir = project('decline', { 'package.json': pkg({ react: '19' }), 'src/main.tsx': '\n' });
    const r = cli(dir, ['init', '--framework', 'react', '--seed', '#0ea5e9', '--surface', 'flat', '--radius', 'rounded', '--density', 'comfortable', '--font', 'system', '--mode', 'system', '--mobile', 'web', '--css', 'src/t.css', '--no-install', '--no-agents', '--mcp', 'none'], { input: 'y\nn\n', env: { PRISMORA_INTERACTIVE: '1' } });
    expect(r.code).toBe(130);
    expect(existsSync(join(dir, 'prismora.json'))).toBe(false);
    expect(read(dir, 'src/main.tsx')).toBe('\n');
  });

  test('rejects invalid flags with a clear message', () => {
    const dir = project('bad', {});
    for (const [args, msg] of [
      [['--surface', 'shiny'], '--surface must be one of'],
      [['--framework', 'ember'], '--framework must be one of'],
      [['--seed', 'nope'], '--seed: Enter a colour'],
    ] as const) {
      const r = cli(dir, ['init', '--yes', ...args]);
      expect(r.code).toBe(1);
      expect(r.err).toContain(msg);
    }
  });

  test('keeps an existing theme config and AGENTS.md content', () => {
    const dir = project('existing', {
      'package.json': pkg({ react: '19' }), 'src/main.tsx': '\n', 'AGENTS.md': '# Team rules\n',
      'prismora.theme.ts': "import { defineTheme, type ThemeConfig } from '@prismora/theme';\nconst seed: string = '#16a34a';\nexport default defineTheme({ seed, surface: 'outline' } satisfies ThemeConfig);\n",
    });
    const r = init(dir, ['--agents']);
    expect(r.changes.some((c) => c.type === 'manual' && c.summary.includes('Kept your prismora.theme.ts'))).toBe(true);
    expect(read(dir, 'AGENTS.md')).toStartWith('# Team rules\n\n<!-- prismora -->');
    expect(read(dir, 'src/prismora.theme.css')).toContain('data-surface');
  });
});

describe('prismora add and doctor', () => {
  test('add --write puts a template into the framework routing folder', () => {
    const dir = project('add-next', { 'package.json': pkg({ next: '16', react: '19' }), 'app/layout.tsx': 'export default function L({ children }) { return <html><body>{children}</body></html>; }\n' });
    init(dir);
    const r = cli(dir, ['add', 'sign-in', '--write']);
    expect(r.code, r.err).toBe(0);
    const page = read(dir, 'app/sign-in/page.tsx');
    expect(page).toContain('export default function SignInPage()');
    expect(page).toContain("from '@prismora/react'");
    expect(cli(dir, ['add', 'sign-in', '--write']).err).toContain('already exists');
  });

  test('add --write for SvelteKit and Vue', () => {
    const kit = project('add-kit', { 'package.json': pkg({ '@sveltejs/kit': '2' }) });
    init(kit);
    expect(cli(kit, ['add', 'pricing', '--write']).code).toBe(0);
    expect(read(kit, 'src/routes/pricing/+page.svelte')).toContain("from '@prismora/svelte'");
    const vue = project('add-vue', { 'package.json': pkg({ vue: '3' }), 'src/main.ts': '\n' });
    init(vue);
    expect(cli(vue, ['add', 'dashboard', '--write']).code).toBe(0);
    expect(read(vue, 'src/pages/Dashboard.vue')).toContain('<template>');
  });

  test('doctor reports missing packages and a passing theme', () => {
    const dir = project('doctor', { 'package.json': pkg({ react: '19' }), 'src/main.tsx': '\n' });
    init(dir);
    const r = cli(dir, ['doctor', '--json']);
    expect(r.code).toBe(1);
    const checks = JSON.parse(r.out).checks as { level: string; message: string }[];
    expect(checks.find((c) => c.message.startsWith('@prismora/css'))?.level).toBe('fail');
    expect(checks.find((c) => c.message.includes('contrast checks pass'))?.level).toBe('ok');
    expect(checks.find((c) => c.message === 'src/prismora.theme.css exists')?.level).toBe('ok');
  });
});

const NODE = process.env.PRISMORA_NODE;
describe.skipIf(!NODE)('bundled CLI on Node', () => {
  test('dist/prismora.js runs init and theme build', () => {
    const dist = join(import.meta.dir, '../dist/prismora.js');
    expect(existsSync(dist)).toBe(true);
    const dir = project('node', { 'package.json': pkg({ react: '19' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.tsx': '\n' });
    const r = cli(dir, ['init', '--yes', '--no-install', '--json'], { runtime: [NODE!, dist] });
    expect(r.code, r.err).toBe(0);
    const b = cli(dir, ['theme', 'build'], { runtime: [NODE!, dist] });
    expect(b.code, b.err).toBe(0);
    expect(read(dir, 'src/prismora.theme.css')).toContain('--pm-color-accent-solid');
  });
});
