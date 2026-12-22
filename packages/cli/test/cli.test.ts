/**
 * prismora CLI: `init` for every framework layout (files created, entry files wired, idempotent re-runs), the
 * interactive flow with piped answers, flag validation, theme build from the generated config, `add --write`, and
 * `doctor`. Set PRISMORA_NODE=/path/to/node to also run the bundled dist/prismora.js under Node.
 */
import { PATTERN_IDS, scaffoldPage } from '@prismora/mcp/tools';
import { afterAll, describe, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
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
    env: { ...process.env, NO_COLOR: '1', PRISMORA_OFFLINE: '1', npm_config_user_agent: '', ...opts.env },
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
      expect(read(d, 'src/main.tsx')).toStartWith("import '@prismora/elements/css/foundation-core.css';\nimport '@prismora/fonts/pairing-inter.css';\nimport './prismora.theme.css';\n");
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
      expect(s).toContain("import { noFlashScript } from '@prismora/elements/theme';");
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
      expect(s).toContain("css: ['@prismora/elements/css/foundation-core.css', '@prismora/fonts/pairing-inter.css', '~/assets/css/prismora.theme.css'],");
      expect(s).toContain("script: [{ innerHTML: noFlashScript, tagPosition: 'head' }]");
      expect(s).toContain("htmlAttrs: { mobile: '' }");
      expect(s).toStartWith("import { noFlashScript } from '@prismora/elements/theme';");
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
    kind: 'fyrqo',
    // What create-fyrqo writes: a root layout and a config whose app.head is a plain string.
    files: {
      'package.json': pkg({ fyrqo: '0.1' }),
      'tsconfig.json': '{}',
      'fyrqo.config.ts': "import { defineConfig } from 'fyrqo/config'\n\nexport default defineConfig({\n  app: {\n    lang: 'en',\n    head: '<link rel=\"icon\" href=\"/favicon.svg\">',\n  },\n})\n",
      'src/routes/+layout.tsx': "export default function Layout(props) {\n  return <>{props.children}</>\n}\n",
    },
    expect: ['fyrqo.config.ts', 'prismora.json', 'prismora.theme.ts', 'src/prismora.theme.css', 'src/routes/+layout.tsx'],
    check: (d) => {
      expect(read(d, 'src/routes/+layout.tsx')).toStartWith("import '@prismora/elements/css/foundation-core.css';");
      expect(read(d, 'src/routes/+layout.tsx')).toContain("import '../prismora.theme.css';");
      const c = read(d, 'fyrqo.config.ts');
      expect(c).toContain("import { noFlashScript } from '@prismora/elements/theme';");
      expect(c).toContain('head: `<script id="pm-no-flash" data-prismora>${noFlashScript}</script><link rel="icon" href="/favicon.svg">`');
    },
  },
  {
    kind: 'astro',
    files: { 'package.json': pkg({ astro: '5' }), 'tsconfig.json': '{}', 'src/layouts/Layout.astro': '---\nconst { title } = Astro.props;\n---\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n    <title>{title}</title>\n  </head>\n  <body><slot /></body>\n</html>\n' },
    expect: ['prismora.json', 'prismora.theme.ts', 'src/layouts/Layout.astro', 'src/prismora.theme.css'],
    check: (d) => {
      const s = read(d, 'src/layouts/Layout.astro');
      expect(s).toStartWith("---\nimport '@prismora/elements/css/foundation-core.css';");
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
      expect(read(d, 'src/styles.css')).toStartWith("@import '@prismora/elements/css/foundation-core.css';\n@import '@prismora/fonts/pairing-inter.css';\n@import './prismora.theme.css';\n");
      // Not a static import: every element at once would pass Angular's 1 MB limit for the first bundle.
      expect(read(d, 'src/main.ts')).toStartWith("import { bootstrapApplication } from '@angular/platform-browser';\n");
      expect(read(d, 'src/main.ts')).toEndWith("void import('@prismora/elements/define');\n");
      expect(read(d, 'src/main.ts')).not.toContain("import '@prismora/elements/define'");
    },
  },
  {
    kind: 'html',
    files: {},
    expect: ['index.html', 'prismora.json', 'prismora.theme.mjs', 'prismora.theme.css'],
    check: (d) => {
      const s = read(d, 'index.html');
      expect(s).toContain('href="./node_modules/@prismora/elements/css/dist/core.css"');
      expect(s).toContain('src="./node_modules/@prismora/elements/dist/prismora.standalone.js"');
      expect(s).toContain('<pm-button>');
    },
  },
];

const DOC = (head: string) => `export function Layout({ children }: { children: React.ReactNode }) {\n  return (\n    <html lang="en">\n      ${head}\n      <body>{children}</body>\n    </html>\n  );\n}\n`;
CASES.push(
  {
    kind: 'html',
    // Vite vanilla: one module graph (entry imports), not the standalone build.
    files: { 'package.json': pkg({ vite: '8' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.ts': "import './style.css';\n" },
    expect: ['index.html', 'prismora.json', 'prismora.theme.ts', 'src/main.ts', 'src/prismora.theme.css'],
    check: (d) => {
      expect(read(d, 'src/main.ts')).toContain("import './prismora.theme.css';\nimport '@prismora/elements/define';");
      expect(read(d, 'index.html')).not.toContain('standalone');
    },
  },
  {
    kind: 'react-router',
    files: { 'package.json': pkg({ react: '19', 'react-router': '7', '@react-router/dev': '7' }), 'tsconfig.json': '{}', 'app/root.tsx': DOC('<head>\n        <meta charSet="utf-8" />\n      </head>') },
    expect: ['app/prismora.theme.css', 'app/root.tsx', 'prismora.json', 'prismora.theme.ts'],
    check: (d) => {
      const s = read(d, 'app/root.tsx');
      expect(s).toStartWith("import '@prismora/elements/css/foundation-core.css';");
      expect(s).toContain("import './prismora.theme.css';");
      expect(s).toContain('<html lang="en" suppressHydrationWarning mobile="">');
      expect(s).toContain('<head>\n        <script dangerouslySetInnerHTML={{ __html: noFlashScript }} />');
    },
  },
  {
    kind: 'tanstack-start',
    files: { 'package.json': pkg({ react: '19', '@tanstack/react-start': '1', '@tanstack/react-router': '1' }), 'tsconfig.json': '{}', 'src/routes/__root.tsx': `// The <head> holds HeadContent.\n${DOC('<head>\n        <HeadContent />\n      </head>')}` },
    expect: ['prismora.json', 'prismora.theme.ts', 'src/prismora.theme.css', 'src/routes/__root.tsx'],
    check: (d) => {
      const s = read(d, 'src/routes/__root.tsx');
      expect(s).toContain("import '../prismora.theme.css';");
      // The comment mentioning <head> is left alone; the script goes into the element.
      expect(s).toContain('// The <head> holds HeadContent.');
      expect(s).toContain('<head>\n        <script dangerouslySetInnerHTML={{ __html: noFlashScript }} />\n        <HeadContent />');
    },
  },
  {
    kind: 'solid-start',
    files: {
      'package.json': pkg({ 'solid-js': '1', '@solidjs/start': '2' }), 'tsconfig.json': '{}', 'src/app.tsx': "import './app.css';\n",
      'src/entry-client.tsx': "import { mount, StartClient } from '@solidjs/start/client';\n",
      'src/entry-server.tsx': 'export default () => (\n  <html lang="en">\n    <head>\n      <meta charset="utf-8" />\n    </head>\n  </html>\n);\n',
    },
    expect: ['prismora.json', 'prismora.theme.ts', 'src/app.tsx', 'src/entry-client.tsx', 'src/entry-server.tsx', 'src/prismora.theme.css'],
    check: (d) => {
      expect(read(d, 'src/app.tsx')).toContain("import './prismora.theme.css';");
      expect(read(d, 'src/entry-client.tsx')).toStartWith("import '@prismora/elements/define';");
      const server = read(d, 'src/entry-server.tsx');
      expect(server).toContain('<script innerHTML={noFlashScript} />');
      expect(server).not.toContain('suppressHydrationWarning');
    },
  },
  {
    kind: 'qwik',
    files: {
      'package.json': pkg({ '@builder.io/qwik': '1', '@builder.io/qwik-city': '1' }), 'tsconfig.json': '{}',
      'src/root.tsx': "import { component$ } from '@builder.io/qwik';\n\nexport default component$(() => {\n  // Keep the document's <head> and <body>.\n  return (\n    <QwikCityProvider>\n      <head>\n        <meta charset=\"utf-8\" />\n      </head>\n      <body lang=\"en\"><RouterOutlet /></body>\n    </QwikCityProvider>\n  );\n});\n",
    },
    expect: ['prismora.json', 'prismora.theme.ts', 'src/prismora.theme.css', 'src/root.tsx'],
    check: (d) => {
      const s = read(d, 'src/root.tsx');
      expect(s).toContain("useVisibleTask$(() => { import('@prismora/elements/define'); }");
      expect(s).toContain('// Keep the document\'s <head> and <body>.');
      expect(s).toContain('<head>\n        <script dangerouslySetInnerHTML={noFlashScript} />');
    },
  },
  {
    kind: 'preact',
    files: { 'package.json': pkg({ preact: '10' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.tsx': "import { render } from 'preact';\n" },
    expect: ['index.html', 'prismora.json', 'prismora.theme.ts', 'src/main.tsx', 'src/prismora.theme.css'],
    check: (d) => {
      expect(read(d, 'src/main.tsx')).toStartWith("import '@prismora/elements/css/foundation-core.css';\nimport '@prismora/fonts/pairing-inter.css';\nimport './prismora.theme.css';\nimport { render } from 'preact';\n");
      expect(read(d, 'index.html')).toContain('<script data-prismora>');
      // Preact takes the React wrappers (its Vite preset aliases react to preact/compat).
      expect(cli(d, ['add', 'button']).out).toContain("from '@prismora/elements/react'");
    },
  },
  {
    kind: 'svelte',
    // Svelte with Vite, no SvelteKit: wired through src/main.ts and index.html, not a layout.
    files: { 'package.json': pkg({ svelte: '5' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.ts': "import { mount } from 'svelte';\nimport './app.css';\n" },
    expect: ['index.html', 'prismora.json', 'prismora.theme.ts', 'src/main.ts', 'src/prismora.theme.css'],
    check: (d) => {
      expect(read(d, 'src/main.ts')).toStartWith("import '@prismora/elements/css/foundation-core.css';\nimport '@prismora/fonts/pairing-inter.css';\nimport './prismora.theme.css';\nimport { mount } from 'svelte';\n");
      expect(read(d, 'index.html')).toContain('<script data-prismora>');
      expect(existsSync(join(d, 'src/routes/+layout.svelte'))).toBe(false);
      expect(cli(d, ['add', 'button']).out).toContain("from '@prismora/elements/svelte'");
    },
  },
  {
    kind: 'lit',
    // The Vite starter's entry is the element itself.
    files: { 'package.json': pkg({ lit: '3' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/my-element.ts': "import { LitElement } from 'lit';\n" },
    expect: ['index.html', 'prismora.json', 'prismora.theme.ts', 'src/my-element.ts', 'src/prismora.theme.css'],
    check: (d) => {
      expect(read(d, 'src/my-element.ts')).toContain("import './prismora.theme.css';\nimport '@prismora/elements/define';\nimport { LitElement } from 'lit';\n");
      expect(read(d, 'index.html')).toContain('<html lang="en" mobile>');
      // No wrapper package: Lit uses the elements themselves.
      expect(init(d, ['--dry-run']).packages.filter((n) => /react|vue|svelte|solid|angular/.test(n))).toEqual([]);
    },
  },
);

describe('prismora init', () => {
  test('Next.js Pages Router: styles in _app, no-flash script in _document', () => {
    const dir = project('init-next-pages', {
      'package.json': pkg({ next: '16', react: '19' }), 'tsconfig.json': '{}',
      'pages/_app.tsx': "import '@/styles/globals.css';\nimport type { AppProps } from 'next/app';\n",
      'pages/_document.tsx': "import { Html, Head, Main, NextScript } from 'next/document';\n\nexport default function Document() {\n  return (\n    <Html lang=\"en\">\n      <Head />\n      <body>\n        <Main />\n      </body>\n    </Html>\n  );\n}\n",
    });
    const r = init(dir);
    expect(edited(r)).toEqual(['pages/_app.tsx', 'pages/_document.tsx', 'prismora.json', 'prismora.theme.ts', 'styles/prismora.theme.css']);
    expect(read(dir, 'pages/_app.tsx')).toContain("import '../styles/prismora.theme.css';");
    const doc = read(dir, 'pages/_document.tsx');
    expect(doc).toContain('<Html lang="en" suppressHydrationWarning mobile="">');
    expect(doc).toContain('<Head>\n        <script dangerouslySetInnerHTML={{ __html: noFlashScript }} />\n      </Head>');
    expect(edited(init(dir))).toEqual([]);
    expect(cli(dir, ['add', 'pricing', '--write']).code).toBe(0);
    expect(read(dir, 'pages/pricing.tsx')).toContain("from '@prismora/elements/react'");
  });

  for (const [i, c] of CASES.entries()) {
    test(`${c.kind} (${Object.keys(c.files).filter((f) => f !== 'package.json' && f !== 'tsconfig.json').join(', ')})`, () => {
      const dir = project(`init-${i}-${c.kind}`, c.files);
      const r = init(dir);
      expect(r.framework).toBe(c.kind);
      expect(edited(r)).toEqual(c.expect.sort());
      c.check(dir);
      // Re-running changes nothing: no second import or script, and the theme CSS already matches the config.
      const again = init(dir);
      expect(edited(again)).toEqual([]);
      for (const f of c.expect) {
        const s = read(dir, f);
        expect(s.split("'@prismora/elements/css/foundation-core.css'").length, f).toBeLessThanOrEqual(2);
        expect(s.split('data-prismora').length, f).toBeLessThanOrEqual(2);
      }
      // The generated config builds.
      const b = cli(dir, ['theme', 'build', '-o', 'out.css']);
      expect(b.code, b.err).toBe(0);
      expect(read(dir, 'out.css')).toContain('--pm-color-accent-solid');
    });
  }

  test('detects the package manager and lists the packages (one for every framework: the wrappers are subpaths)', () => {
    const dir = project('pm', { 'package.json': pkg({ vue: '3' }), 'pnpm-lock.yaml': '' });
    const r = init(dir, ['--dry-run']);
    expect(r.packages).toEqual(['@prismora/elements', '@prismora/icons', '@prismora/fonts']);
    expect(existsSync(join(dir, 'prismora.json'))).toBe(false);
    expect(JSON.parse(cli(dir, ['init', '--yes', '--dry-run', '--json']).out).packageManager).toBe('pnpm');
  });

  test('the application package manager wins over a lockfile above it', () => {
    const dir = project('ancestor-lock', { 'package-lock.json': '{}', 'app/package.json': JSON.stringify({ packageManager: 'pnpm@10.0.0', dependencies: { react: '19' } }) });
    expect(JSON.parse(cli(join(dir, 'app'), ['init', '--yes', '--dry-run', '--json']).out).packageManager).toBe('pnpm');
  });
  test('configured Nuxt projects get a merge step instead of duplicate keys', () => {
    for (const [i, source] of ["    css: ['./styles.css'],", "\tvue: {},", "'app': { head: {} },"].entries()) {
      const config = `export default defineNuxtConfig({\n${source}\n});\n`;
      const dir = project(`nuxt-existing-${i}`, { 'package.json': pkg({ nuxt: '4' }), 'nuxt.config.ts': config });
      const result = init(dir);
      expect(read(dir, 'nuxt.config.ts')).toBe(config);
      expect(result.changes.some(c => c.type === 'manual' && c.summary.includes('Merge into nuxt.config.ts'))).toBe(true);
    }
  });
  test('Angular keeps Sass modules first and raw elements in agent guidance', () => {
    const dir = project('angular-sass', {
      'package.json': pkg({ '@angular/core': '20' }), 'src/main.ts': '', 'src/index.html': HTML,
      'src/styles.scss': "@use 'sass:map';\n@forward 'palette';\nbody { display: block; }\n",
    });
    init(dir, ['--agents']);
    const css = read(dir, 'src/styles.scss');
    expect(css.indexOf('@import')).toBeGreaterThan(css.indexOf('@forward'));
    expect(css.indexOf('body')).toBeGreaterThan(css.indexOf('@import'));
    expect(read(dir, 'AGENTS.md')).not.toContain('/angular wrappers');
    expect(cli(dir, ['init', '--yes', '--no-install']).out).not.toContain("import { Button }");
  });
  test('Tailwind reset precedes Prismora and utility classes follow, and managed notes refresh', () => {
    const dir = project('layers', {
      'package.json': pkg({ react: '19', tailwindcss: '4' }), 'src/main.tsx': "'use client';\nimport './global.css';\n", 'src/global.css': "@import 'tailwindcss';\n",
      'AGENTS.md': '# Existing\n',
    });
    init(dir, ['--agents']);
    const entry = read(dir, 'src/main.tsx');
    expect(entry).toStartWith("'use client';\nimport './prismora.layers.css';");
    expect(read(dir, 'src/prismora.layers.css')).toBe('@layer theme, base, pm, components, utilities;\n');
    const original = read(dir, 'AGENTS.md');
    writeFileSync(join(dir, 'AGENTS.md'), original.replace('<!-- /prismora -->', '# Team\n').replace('prismora.theme.css', 'old-theme.css'));
    init(dir, ['--agents']);
    const after = read(dir, 'AGENTS.md');
    expect(after).toStartWith('# Existing');
    expect(after).toContain('# Team');
    expect(after).not.toContain('old-theme.css');
    expect(after.match(/<!-- \/prismora -->/g)).toHaveLength(1);
  });
  test('a JSON theme generation or import with an output path writes the requested file', () => {
    const dir = project('json-theme-file', {});
    const generated = cli(dir, ['theme', 'generate', '--seed', '#123', '-o', 'initial.css', '--json']);
    expect(generated.code, generated.err).toBe(0);
    const data = JSON.parse(generated.out);
    expect(data.file).toBe('initial.css');
    expect(data.css).toBeUndefined();
    const imported = cli(dir, ['theme', 'import', data.shareUrl, '-o', 'import.css', '--json']);
    expect(imported.code, imported.err).toBe(0);
    expect(JSON.parse(imported.out).file).toBe('import.css');
    expect(read(dir, 'initial.css')).toBe(read(dir, 'import.css'));
  });

  test('interactive answers from piped input', () => {
    const dir = project('interactive', { 'package.json': pkg({ react: '19' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.tsx': '\n' });
    // framework, colour (invalid then valid), surface, corners, density, fonts, mode, phones, css path, wire, install, agents, mcp, confirm
    const answers = ['', 'not-a-colour', '#e11d48', 'glass', '12', '0.85', 'system', 'dark', '2', '', 'y', 'n', 'y', 'cursor', 'y'].join('\n');
    const r = cli(dir, ['init'], { input: `${answers}\n`, env: { PRISMORA_INTERACTIVE: '1' } });
    expect(r.code, r.err).toBe(0);
    expect(r.err).toContain('Enter a colour');
    const theme = read(dir, 'prismora.theme.ts');
    for (const v of ['"#e11d48"', '"glass"', '"radius": 12', '"density": 0.85']) expect(theme).toContain(v);
    expect(theme).not.toContain('typography');
    expect(read(dir, 'index.html')).toContain('<html lang="en" data-mode="dark">');
    expect(JSON.parse(read(dir, '.cursor/mcp.json')).mcpServers.prismora.args).toEqual(['-y', '@prismora/mcp']);
    expect(read(dir, 'AGENTS.md')).toContain('<!-- prismora -->');
    expect(read(dir, 'AGENTS.md')).toContain('doctor --imports --json');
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
      [['--framework', 'constructor', '--no-install'], '--framework must be one of'],
      [['--seed', 'nope'], '--seed: Enter a colour'],
    ] as const) {
      const r = cli(dir, ['init', '--yes', ...args]);
      expect(r.code).toBe(1);
      expect(r.err).toContain(msg);
    }
  });

  test('theme generate takes only values a theme can have', () => {
    const dir = project('bad-theme', {});
    for (const [args, msg] of [
      [['--surface', 'shiny'], '--surface must be one of flat, outline, gradient, glass, neumorphic'],
      [['--radius', 'huge'], '--radius must be a number of pixels'],
      [['--density', 'tiny'], '--density must be a number'],
      [['--motion', 'wild'], '--motion must be a duration scale'],
      [['--motion', '__proto__'], '--motion must be a duration scale'],
      [['--density', 'constructor'], '--density must be a number'],
      [['--harmony', 'jazz'], '--harmony must be one of'],
      [['--contrast', 'most'], '--contrast must be one of normal, more'],
      [['--secondary', 'nope'], '--secondary: Enter a colour'],
    ] as const) {
      const r = cli(dir, ['theme', 'generate', '--seed', '#3366ff', ...args]);
      expect(r.code, args.join(' ')).toBe(1);
      expect(r.err).toContain(msg);
    }
    const ok = cli(dir, ['theme', 'generate', '--seed', '#3366ff', '--surface', 'glass', '--motion', 'reduced', '--harmony', 'triadic', '--contrast', 'more']);
    expect(ok.code).toBe(0);
    expect(ok.out).toContain('--pm-color-accent');
  });

  test('a standalone HTML page works below the project root, including in a TypeScript project', () => {
    const dir = project('nested-static', { 'tsconfig.json': '{}', 'package.json': pkg({}) });
    init(dir, ['--framework', 'html']);
    const file = 'pages/overview.html';
    expect(cli(dir, ['add', 'dashboard', '-o', file]).code).toBe(0);
    const page = read(dir, file);
    expect(page).toContain('href="../node_modules/@prismora/elements/css/dist/core.css"');
    expect(page).toContain('href="../prismora.theme.css"');
    expect(page).toContain('src="../node_modules/@prismora/elements/dist/prismora.standalone.js"');
    expect(page).not.toContain("import '@prismora/");
    expect(page).toContain('globalThis.Prismora.registerIcons([');
    expect(page).toContain("from '../prismora/dashboard/behavior.js'");
    const support = read(dir, 'prismora/dashboard/behavior.js');
    expect(support).toContain("from '../app-shell/behavior.js'");
    expect(support).toContain("from '../../node_modules/@prismora/elements/dist/utils/dom.js'");
    expect(support).toContain('const { toast } = globalThis.Prismora');
    expect(read(dir, 'prismora/app-shell/behavior.js')).toContain("from './data.js'");
  });

  test('a bundled HTML page imports the class sheet and generated theme once and keeps named icons', () => {
    const dir = project('bundled-page', { 'package.json': pkg({ vite: '7' }), 'index.html': HTML, 'src/main.ts': '' });
    init(dir);
    expect(cli(dir, ['add', 'dashboard', '--write']).code).toBe(0);
    const page = read(dir, 'dashboard.html');
    expect(page).toContain("import '@prismora/elements/css/core.css';");
    expect(page).toContain("import './src/prismora.theme.css';");
    expect(page).not.toContain("import '@prismora/elements/css';");
    expect(page).toContain("from '@prismora/icons';");
    expect(page).not.toContain('globalThis.Prismora.registerIcons');
  });

  test('keeps an existing foundation or full HTML sheet when wiring is repeated', () => {
    const entry = "import '@prismora/elements/css/foundation.css';\nimport './prismora.theme.css';\n";
    const dir = project('legacy-foundation', { 'package.json': pkg({ react: '19' }), 'src/main.tsx': entry });
    init(dir);
    expect(read(dir, 'src/main.tsx')).toBe(entry);
    const head = '<link rel="stylesheet" href="./node_modules/@prismora/elements/css/dist/prismora.css">';
    const html = project('legacy-html', { 'index.html': HTML.replace('</head>', head + '</head>') });
    init(html);
    expect(read(html, 'index.html')).toContain(head);
    expect(read(html, 'index.html')).not.toContain('/dist/core.css');
  });

  test('manual instructions name the theme-free sheet when init generated the theme', () => {
    const dir = project('manual-foundation', { 'package.json': pkg({ react: '19' }), 'src/main.tsx': '' });
    const { changes } = init(dir, ['--no-wire']);
    expect(changes.some(c => c.type === 'manual' && c.summary.includes('@prismora/elements/css/foundation-core.css'))).toBe(true);
    expect(read(dir, 'src/main.tsx')).toBe('');
  });

  test('a config that could not load needs the original foundation for partial styles', () => {
    const files = { 'package.json': pkg({ react: '19' }), 'src/main.tsx': '', 'prismora.theme.ts': 'throw new Error("Missing input")' };
    const css = ':root { --pm-radius: 8px; }';
    const dir = project('partial-theme', { ...files, 'src/prismora.theme.css': css });
    init(dir);
    expect(read(dir, 'src/main.tsx')).toContain('/css/foundation.css');
    expect(read(dir, 'src/prismora.theme.css')).toBe(css);
    const empty = project('missing-theme', files);
    const { changes } = init(empty);
    expect(changes.some(c => c.type === 'manual' && c.summary.includes('Fix the theme config'))).toBe(true);
    expect(read(empty, 'src/main.tsx')).toBe('');
  });

  test('keeps an existing theme config and AGENTS.md content', () => {
    const dir = project('existing', {
      'package.json': pkg({ react: '19' }), 'src/main.tsx': '\n', 'AGENTS.md': '# Team rules\n',
      'prismora.theme.ts': "import { defineTheme, type ThemeConfig } from '@prismora/elements/theme';\nconst seed: string = '#16a34a';\nexport default defineTheme({ seed, surface: 'outline' } satisfies ThemeConfig);\n",
    });
    const r = init(dir, ['--agents']);
    expect(r.changes.some((c) => c.type === 'manual' && c.summary.includes('Kept your prismora.theme.ts'))).toBe(true);
    expect(read(dir, 'AGENTS.md')).toStartWith('# Team rules\n\n<!-- prismora -->');
    expect(read(dir, 'src/prismora.theme.css')).toContain('data-surface');
  });

  test('re-running keeps the user\'s theme, CSS path and framework', () => {
    const dir = project('rerun', { 'package.json': pkg({ react: '19' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.tsx': '\n' });
    init(dir, ['--seed', '#16a34a', '--surface', 'glass', '--css', 'src/styles/theme.css', '--mobile', 'web']);
    const css = read(dir, 'src/styles/theme.css');
    // The user edits the config, then runs init again with no flags at all.
    writeFileSync(join(dir, 'prismora.theme.ts'), read(dir, 'prismora.theme.ts').replace('"glass"', '"outline"'));
    const again = init(dir);
    expect(edited(again)).toEqual(['src/styles/theme.css']);
    expect(existsSync(join(dir, 'src/prismora.theme.css'))).toBe(false);
    const rebuilt = read(dir, 'src/styles/theme.css');
    expect(rebuilt).not.toBe(css);
    // Built from the user's config (their seed), not from the init defaults.
    const b = cli(dir, ['theme', 'build', '-o', 'check.css']);
    expect(b.code, b.err).toBe(0);
    expect(read(dir, 'check.css')).toBe(rebuilt);
    const settings = JSON.parse(read(dir, 'prismora.json'));
    expect(settings).toMatchObject({ version: 1, framework: 'react', css: 'src/styles/theme.css', mobile: 'web', theme: 'prismora.theme.ts' });
    expect(read(dir, 'index.html')).not.toContain(' mobile');
    expect(edited(init(dir))).toEqual([]);
  });

  test('without a terminal and without --yes nothing is written', () => {
    const dir = project('no-tty', { 'package.json': pkg({ react: '19' }), 'src/main.tsx': '\n' });
    const r = cli(dir, ['init', '--no-install']);
    expect(r.code).toBe(1);
    expect(r.err).toContain('Would change');
    expect(r.err).toContain('Pass --yes');
    expect(existsSync(join(dir, 'prismora.json'))).toBe(false);
    const j = cli(dir, ['init', '--no-install', '--json']);
    expect(j.code).toBe(1);
    expect(JSON.parse(j.out).dryRun).toBe(true);
    expect(existsSync(join(dir, 'prismora.json'))).toBe(false);
  });

  test('Windows line endings are kept and files are patched once', () => {
    const crlf = (t: string) => t.replaceAll('\n', '\r\n');
    const astro = project('crlf-astro', {
      'package.json': pkg({ astro: '5' }),
      'src/layouts/Layout.astro': crlf('---\nconst { title } = Astro.props;\n---\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n  </head>\n  <body><slot /></body>\n</html>\n'),
    });
    init(astro);
    const layout = read(astro, 'src/layouts/Layout.astro');
    expect(layout.match(/^---\r?$/gm)?.length).toBe(2);
    expect(layout).toContain("---\r\nimport '@prismora/elements/css/foundation-core.css';\r\n");
    expect(layout.replaceAll('\r\n', '')).not.toContain('\n');
    expect(edited(init(astro))).toEqual([]);
    const qwik = project('crlf-qwik', {
      'package.json': pkg({ '@builder.io/qwik': '1' }), 'tsconfig.json': '{}',
      'src/root.tsx': crlf("import { component$ } from '@builder.io/qwik';\n\nexport default component$(() => {\n  return (\n    <>\n      <head>\n        <meta charset=\"utf-8\" />\n      </head>\n      <body></body>\n    </>\n  );\n});\n"),
    });
    init(qwik);
    expect(read(qwik, 'src/root.tsx')).toContain("useVisibleTask$(() => { import('@prismora/elements/define'); }");
  });

  test('package manager: parent lockfile, packageManager field, then the tool that ran the CLI', () => {
    const pm = (dir: string, env: Record<string, string> = {}) => JSON.parse(cli(dir, ['init', '--yes', '--dry-run', '--json'], { env }).out).packageManager;
    const mono = project('mono', { 'pnpm-lock.yaml': '', 'pnpm-workspace.yaml': "packages:\n  - 'apps/*'\n", 'package.json': '{"name":"mono","private":true}', 'apps/web/package.json': pkg({ vue: '3' }) });
    expect(pm(join(mono, 'apps/web'))).toBe('pnpm');
    expect(pm(project('pm-field', { 'package.json': JSON.stringify({ name: 'a', packageManager: 'yarn@4.5.0', dependencies: { react: '19' } }) }))).toBe('yarn');
    const bare = project('pm-agent', { 'package.json': pkg({ react: '19' }) });
    expect(pm(bare, { npm_config_user_agent: 'pnpm/9.12.0 npm/? node/v22.11.0 linux x64' })).toBe('pnpm');
    expect(pm(bare, { npm_config_user_agent: 'bun/1.4.2 npm/? node/v24.0.0 linux x64' })).toBe('bun');
    expect(pm(bare)).toBe('npm');
    // A workspace root is not an app: init names the apps instead of scaffolding a page there.
    const root = cli(mono, ['init', '--yes', '--no-install']);
    expect(root.code).toBe(1);
    expect(root.err).toContain('workspace root');
    expect(root.err).toContain('cd apps/web && pnpm dlx @prismora/cli init');
    expect(existsSync(join(mono, 'index.html'))).toBe(false);
  });

  test('a broken package.json is reported by name', () => {
    const r = cli(project('bad-pkg', { 'package.json': '{ "name": ' }), ['init', '--yes']);
    expect(r.code).toBe(1);
    expect(r.err).toContain('✗ package.json is not valid JSON');
  });
});

describe('prismora command line', () => {
  const dir = project('flags', {});
  test('--version, per-command help and unknown flags', () => {
    expect(cli(dir, ['--version']).out.trim()).toMatch(/^\d+\.\d+\.\d+/);
    expect(cli(dir, ['init', '--help']).out).toContain('--no-install');
    expect(cli(dir, ['help', 'doctor']).out).toContain('prismora doctor');
    expect(cli(dir, ['--help']).out).toContain('prismora update');
    expect(cli(dir, ['help', 'constructor']).out).toContain('prismora update');
    expect(cli(dir, ['__proto__', '--help']).out).toContain('prismora update');
    const r = cli(dir, ['init', '--sede', '#fff']);
    expect(r.code).toBe(1);
    expect(r.err).toContain("Unknown option '--sede'");
    expect(r.err).toContain('prismora --help');
    expect(r.err.trim().split('\n').length).toBe(1);
    expect(cli(dir, ['nope']).err).toContain('Unknown command');
  });

  test('--cwd runs in another folder', () => {
    const app = project('cwd-app', { 'package.json': pkg({ vue: '3' }), 'src/main.ts': '\n' });
    const r = cli(dir, ['init', '--yes', '--no-install', '--json', '--cwd', app]);
    expect(r.code, r.err).toBe(0);
    expect(existsSync(join(app, 'prismora.json'))).toBe(true);
    expect(cli(dir, ['doctor', '--cwd', join(app, 'missing')]).err).toContain('--cwd: no such folder');
  });

  test('the prismora.json schema lists every framework init can write', async () => {
    const { KINDS, SETTINGS_VERSION } = await import('../src/init');
    const schema = JSON.parse(readFileSync(join(import.meta.dir, '../../../apps/site/static/schema/prismora.json'), 'utf8'));
    expect(schema.properties.framework.enum).toEqual(Object.keys(KINDS));
    expect(schema.properties.version.const ?? schema.properties.version.enum?.at(-1)).toBe(SETTINGS_VERSION);
    for (const k of ['font', 'mode', 'mobile']) expect(schema.properties[k], k).toBeDefined();
  });
});

describe('prismora add and doctor', () => {
  test('add --write puts a template into the framework routing folder', () => {
    const dir = project('add-next', { 'package.json': pkg({ next: '16', react: '19' }), 'app/layout.tsx': 'export default function L({ children }) { return <html><body>{children}</body></html>; }\n' });
    init(dir);
    const r = cli(dir, ['add', 'sign-in', '--write']);
    expect(r.code, r.err).toBe(0);
    const page = read(dir, 'app/sign-in/page.tsx');
    // Icons register in the browser, so App Router pages that use them are client pages.
    if (page.includes('registerIcons(')) expect(page).toStartWith("'use client';");
    expect(page).toContain('export default function SignInPage()');
    expect(page).toContain("from '@prismora/elements/react'");
    expect(cli(dir, ['add', 'sign-in', '--write']).err).toContain('already exists');
  });

  test('add --write for React Router registers the route; TanStack Start gets a file route', () => {
    const rr = project('add-rr', { 'package.json': pkg({ react: '19', '@react-router/dev': '7' }), 'app/root.tsx': DOC('<head></head>'), 'app/routes.ts': 'import { type RouteConfig, index } from "@react-router/dev/routes";\n\nexport default [index("routes/home.tsx")] satisfies RouteConfig;\n' });
    init(rr);
    expect(cli(rr, ['add', 'pricing', '--write']).code).toBe(0);
    expect(read(rr, 'app/routes/pricing.tsx')).toContain('export default function PricingPage()');
    const routes = read(rr, 'app/routes.ts');
    expect(routes).toContain('import { type RouteConfig, index, route } from "@react-router/dev/routes";');
    expect(routes).toContain("index(\"routes/home.tsx\"),\n  route('pricing', 'routes/pricing.tsx'),\n] satisfies RouteConfig");
    const ts = project('add-tss', { 'package.json': pkg({ react: '19', '@tanstack/react-start': '1' }), 'src/routes/__root.tsx': DOC('<head></head>') });
    init(ts);
    expect(cli(ts, ['add', 'pricing', '--write']).code).toBe(0);
    expect(read(ts, 'src/routes/pricing.tsx')).toContain("export const Route = createFileRoute('/pricing')({ component: PricingPage });");
  });

  test('add --write for SvelteKit and Vue', () => {
    const kit = project('add-kit', { 'package.json': pkg({ '@sveltejs/kit': '2' }) });
    init(kit);
    expect(cli(kit, ['add', 'pricing', '--write']).code).toBe(0);
    expect(read(kit, 'src/routes/pricing/+page.svelte')).toContain("from '@prismora/elements/svelte'");
    const vue = project('add-vue', { 'package.json': pkg({ vue: '3' }), 'src/main.ts': '\n' });
    init(vue);
    expect(cli(vue, ['add', 'dashboard', '--write']).code).toBe(0);
    expect(read(vue, 'src/pages/Dashboard.vue')).toContain('<template>');
  });

  test('a template with working controls arrives with its data and behaviour files', () => {
    const dir = project('add-orders', { 'package.json': pkg({ react: '19' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.tsx': '\n' });
    init(dir);
    // Without --write the page is printed and the two files are named.
    const shown = cli(dir, ['add', 'orders']);
    expect(shown.out).toContain("import { data } from './prismora/orders/data';");
    expect(shown.err).toContain('--write');
    const r = cli(dir, ['add', 'orders', '--write']);
    expect(r.code, r.err).toBe(0);
    const page = read(dir, 'src/pages/Orders.tsx');
    expect(page).toContain("import { data } from '../prismora/orders/data';");
    expect(page).toContain("import { setup } from '../prismora/orders/behavior';");
    expect(page).toContain('useEffect(() => setup(root.current!, data), []);');
    expect(page).toContain('rows={orders}');
    const behavior = read(dir, 'src/prismora/orders/behavior.ts');
    expect(behavior).toContain("import { toast } from '@prismora/elements/toast';");
    expect(behavior).toContain("import type { PmDataTable } from '@prismora/elements';");
    // Package imports only, and the app shell's behaviour from its folder beside this one (written with it).
    expect(behavior).not.toMatch(/from '\.\.\/(?!app-shell\/)/);
    expect(behavior).toContain("import { setup as setupShell } from '../app-shell/behavior';");
    expect(read(dir, 'src/prismora/app-shell/behavior.ts')).toContain("import { copyText, hotkeyLabel } from '@prismora/elements/utils/dom';");
    expect(read(dir, 'src/prismora/orders/data.ts')).toContain('export const data = {');
    // The user's edits to a support file are not replaced, and nothing is written when one would be.
    writeFileSync(join(dir, 'src/prismora/orders/data.ts'), 'export const data = { orders: [] };\n');
    const again = cli(dir, ['add', 'orders', '-o', 'src/pages/Orders2.tsx']);
    expect(again.code).toBe(1);
    expect(again.err).toContain('data.ts already exists with other content');
    expect(existsSync(join(dir, 'src/pages/Orders2.tsx'))).toBe(false);
    expect(cli(dir, ['add', 'orders', '-o', 'src/pages/Orders2.tsx', '--force']).code).toBe(0);
    // --json lists every file with its path.
    const j = JSON.parse(cli(dir, ['add', 'orders', '--json']).out);
    expect(j.files.map((f: { path: string }) => f.path)).toEqual(['src/prismora/orders/data.ts', 'src/prismora/orders/behavior.ts', 'src/prismora/app-shell/data.ts', 'src/prismora/app-shell/behavior.ts']);
  });

  test('add app-shell renders children and preserves shared files in Next.js', () => {
    const next = project('shell-next', { 'package.json': pkg({ next: '16', react: '19' }), 'app/layout.tsx': 'export default function L({ children }) { return <html><body>{children}</body></html>; }\n' });
    init(next);
    const r = cli(next, ['add', 'app-shell', '--write']);
    expect(r.code, r.err).toBe(0);
    const shell = read(next, 'components/AppShell.tsx');
    expect(shell).toStartWith("'use client';");
    expect(shell).toContain('export default function AppShell({ children }: { children: ReactNode })');
    expect(shell).toContain('<main className="pm-app-content">');
    expect(shell).toContain('{children}');
    expect(shell).toContain('<Nav label="Main" autoCurrent>');
    expect(shell).not.toContain(' current');
    // The workspace switcher and the command palette: the shell starts their behaviour from prismora/app-shell.
    expect(shell.match(/'use client'/g)).toHaveLength(1);
    expect(shell).toContain("import { setup } from '../app/prismora/app-shell/behavior';");
    expect(shell).toContain('useEffect(() => setup(root.current!), []);');
    expect(read(next, 'app/prismora/app-shell/behavior.ts')).toContain('export function setup(');
    expect(read(next, 'app/prismora/app-shell/data.ts')).toContain('export const workspaces');
    expect(cli(next, ['add', 'app-shell', '--write']).err).toContain('already exists');
    // An application template uses the same files, and keeps the copy that is there (with its changes).
    writeFileSync(join(next, 'app/prismora/app-shell/data.ts'), '// mine\n');
    expect(cli(next, ['add', 'dashboard', '--write']).code).toBe(0);
    expect(read(next, 'app/prismora/app-shell/data.ts')).toBe('// mine\n');
    expect(read(next, 'app/prismora/dashboard/behavior.ts')).toContain("import { setup as setupShell } from '../app-shell/behavior';");
  });

  test('add app-shell renders children in SvelteKit, Vue and Angular', () => {
    const kit = project('shell-kit', { 'package.json': pkg({ '@sveltejs/kit': '2' }) });
    init(kit);
    expect(cli(kit, ['add', 'app-shell', '--write']).code).toBe(0);
    const svelte = read(kit, 'src/lib/AppShell.svelte');
    expect(svelte).toContain('let { children }: { children?: Snippet } = $props();');
    expect(svelte).toContain('{@render children?.()}');

    const vue = project('shell-vue', { 'package.json': pkg({ vue: '3' }), 'src/main.ts': '\n' });
    init(vue);
    expect(cli(vue, ['add', 'app-shell', '--write']).code).toBe(0);
    expect(read(vue, 'src/components/AppShell.vue')).toContain('<slot />');
    expect(cli(vue, ['add', 'app-shell', '--framework', 'angular']).out).toContain('<ng-content />');
  });

  test('add app-shell generates plain JavaScript for Solid JSX', () => {
    const js = project('shell-js', { 'package.json': JSON.stringify({ name: 'app', dependencies: { 'solid-js': '1' } }), 'index.html': HTML, 'src/index.jsx': '\n' });
    init(js);
    expect(cli(js, ['add', 'app-shell', '--write']).code).toBe(0);
    const solid = read(js, 'src/components/AppShell.jsx');
    expect(solid).toContain('export default function AppShell(props)');
    expect(solid).toContain('{props.children}');
    expect(solid).not.toContain('import type');
    expect(solid).toContain('const start = (root) =>');
    expect(read(js, 'src/prismora/app-shell/behavior.js')).toContain('export function setup(root, data = sample)');
  });

  test('support files follow SvelteKit and Next.js route folders', () => {
    const kit = project('orders-kit', { 'package.json': pkg({ '@sveltejs/kit': '2' }) });
    init(kit);
    expect(cli(kit, ['add', 'orders', '--write']).code).toBe(0);
    expect(read(kit, 'src/routes/orders/+page.svelte')).toContain("import { setup } from '../../prismora/orders/behavior';");
    expect(existsSync(join(kit, 'src/prismora/orders/behavior.ts'))).toBe(true);

    const next = project('orders-next', { 'package.json': pkg({ next: '16', react: '19' }), 'app/layout.tsx': 'export default function L({ children }) { return <html><body>{children}</body></html>; }\n' });
    init(next);
    expect(cli(next, ['add', 'orders', '--write']).code).toBe(0);
    const page = read(next, 'app/orders/page.tsx');
    expect(page).toStartWith("'use client';");
    expect(page.match(/'use client'/g)).toHaveLength(1);
    expect(page).toContain("import { data } from '../prismora/orders/data';");
    expect(existsSync(join(next, 'app/prismora/orders/data.ts'))).toBe(true);
  });

  test('support files match plain JavaScript and Preact hooks', () => {
    const js = project('orders-js', { 'package.json': JSON.stringify({ name: 'app', dependencies: { react: '19' } }), 'index.html': HTML, 'src/main.jsx': '\n' });
    init(js);
    expect(cli(js, ['add', 'orders', '--write']).code).toBe(0);
    const jsx = read(js, 'src/pages/Orders.jsx');
    expect(jsx).toContain('useRef(null)');
    expect(jsx).not.toContain('root.current!');
    const plain = read(js, 'src/prismora/orders/behavior.js');
    expect(plain).not.toContain('import type');
    expect(plain).not.toContain(': HTMLElement');
    expect(plain).toContain('export function setup(root, data)');

    const preact = project('orders-preact', { 'package.json': pkg({ preact: '10' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.tsx': '\n' });
    init(preact);
    expect(cli(preact, ['add', 'orders', '--write']).code).toBe(0);
    expect(read(preact, 'src/pages/Orders.tsx')).toContain("import { useEffect, useRef } from 'preact/hooks';");
  });

  test('support files load through Qwik tasks and Astro scripts', () => {
    const qwik = project('orders-qwik', { 'package.json': pkg({ '@builder.io/qwik': '1' }), 'tsconfig.json': '{}', 'src/root.tsx': "import { component$ } from '@builder.io/qwik';\n\nexport default component$(() => {\n  return (\n    <>\n      <head></head>\n      <body></body>\n    </>\n  );\n});\n" });
    init(qwik);
    expect(cli(qwik, ['add', 'orders', '--write']).code).toBe(0);
    const route = read(qwik, 'src/routes/orders/index.tsx');
    expect(route).toContain("import { component$, useSignal, useVisibleTask$ } from '@builder.io/qwik';");
    expect(route).toContain("const { setup } = await import('../../prismora/orders/behavior');");
    expect(route).toContain('cleanup(setup(root.value!, data));');
    expect(route).toContain('columns: columnsIcon');
    expect(route).toContain('<div ref={root} style="display: contents" dangerouslySetInnerHTML={html} />');

    const astro = project('orders-astro', { 'package.json': pkg({ astro: '5' }), 'tsconfig.json': '{}', 'src/layouts/Layout.astro': '---\nconst { title } = Astro.props;\n---\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n    <title>{title}</title>\n  </head>\n  <body>\n    <slot />\n  </body>\n</html>\n' });
    init(astro);
    expect(cli(astro, ['add', 'orders', '--write']).code).toBe(0);
    const a = read(astro, 'src/pages/orders.astro');
    expect(a).toStartWith("---\nimport Layout from '../layouts/Layout.astro';");
    expect(a).toContain('<Fragment set:html={html} />');
    expect(a).toContain("<script>\n  import '@prismora/elements/");
    expect(a).toContain("  import { setup } from '../prismora/orders/behavior';");
    expect(a).toContain('  setup(document.body, data);\n</script>');
    expect(a).not.toContain('<script type="module">');
  });

  test('doctor reports missing packages and a passing theme', () => {
    const dir = project('doctor', { 'package.json': pkg({ react: '19' }), 'src/main.tsx': '\n' });
    init(dir);
    const r = cli(dir, ['doctor', '--json']);
    expect(r.code).toBe(1);
    const checks = JSON.parse(r.out).checks as { level: string; message: string }[];
    expect(checks.find((c) => c.message.startsWith('@prismora/elements missing'))?.level).toBe('fail');
    expect(checks.find((c) => c.message.includes('contrast checks pass'))?.level).toBe('ok');
    expect(checks.find((c) => c.message === 'src/prismora.theme.css is up to date')?.level).toBe('ok');
    expect(checks.find((c) => c.message.includes('wired in'))?.level).toBe('ok');
  });

  test('doctor finds unwired files, stale CSS, mixed versions and duplicate copies', () => {
    const dir = project('doctor-2', { 'package.json': pkg({ react: '19', '@prismora/elements': '^0.2.0', '@prismora/icons': '^0.2.0' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.tsx': '\n' });
    init(dir);
    const mod = (path: string, version: string) => { mkdirSync(join(dir, 'node_modules', path), { recursive: true }); writeFileSync(join(dir, 'node_modules', path, 'package.json'), JSON.stringify({ name: path.split('node_modules/').at(-1), version })); };
    for (const n of ['elements', 'icons']) mod(`@prismora/${n}`, '0.2.0');
    const checks = () => JSON.parse(cli(dir, ['doctor', '--json']).out).checks as { level: string; message: string }[];
    expect(checks().every((c) => c.level === 'ok')).toBe(true);
    expect(checks().some((c) => c.message === '2 packages on 0.2.0')).toBe(true);
    // The entry file loses its imports, the config changes without a rebuild, and one package lags behind.
    writeFileSync(join(dir, 'src/main.tsx'), '\n');
    writeFileSync(join(dir, 'prismora.theme.ts'), read(dir, 'prismora.theme.ts').replace('"flat"', '"glass"'));
    mod('@prismora/icons', '0.1.3');
    let c = checks();
    expect(c.find((x) => x.message.startsWith('src/main.tsx is not set up'))?.level).toBe('warn');
    expect(c.find((x) => x.message.includes('out of date'))?.level).toBe('warn');
    expect(c.find((x) => x.message.startsWith('mixed versions'))?.message).toContain('icons 0.1.3');
    // A second copy of the elements inside another package.
    mod('@prismora/icons', '0.2.0');
    mod('@prismora/icons/node_modules/@prismora/elements', '0.1.3');
    const r = cli(dir, ['doctor', '--json']);
    c = JSON.parse(r.out).checks;
    expect(r.code).toBe(1);
    expect(c.find((x) => x.message.includes('installed more than once'))?.level).toBe('fail');
    // A config that cannot be loaded is a failed check, not a crash.
    writeFileSync(join(dir, 'prismora.theme.ts'), 'export default {');
    const bad = cli(dir, ['doctor', '--json']);
    expect(bad.code).toBe(1);
    expect((JSON.parse(bad.out).checks as { level: string; message: string }[]).some((x) => x.level === 'fail' && x.message.includes('prismora.theme.ts'))).toBe(true);
  });

  test('an app set up before 0.7: init keeps its wiring, its theme config loads, doctor names the moved packages', () => {
    // The packages that moved into @prismora/elements (packages/cli/src/moved.ts) as an app of 0.6 has them.
    const [css, theme, react] = ['@prismora/css', '@prismora/theme', '@prismora/react'] as const;
    const main = `import '${css}/foundation.css';\nimport './prismora.theme.css';\n`;
    const dir = project('moved', {
      'package.json': pkg({ react: '19', '@prismora/elements': '^0.7.0', [css]: '^0.6.0', [theme]: '^0.6.0', [react]: '^0.6.0' }),
      'tsconfig.json': '{}', 'index.html': HTML, 'src/main.tsx': main,
      'prismora.theme.ts': `import { defineTheme } from '${theme}';\n\nexport default defineTheme({ name: 'app', seed: '#16a34a' });\n`,
    });
    init(dir);
    expect(read(dir, 'src/main.tsx')).toBe(main);
    const b = cli(dir, ['theme', 'build', '-o', 'out.css']);
    expect(b.code, b.err).toBe(0);
    expect(read(dir, 'out.css')).toContain('--pm-color-accent-solid');
    const mod = (name: string, version: string) => { mkdirSync(join(dir, 'node_modules', name), { recursive: true }); writeFileSync(join(dir, 'node_modules', name, 'package.json'), JSON.stringify({ name, version })); };
    mod('@prismora/elements', '0.8.0');
    for (const n of [css, theme, react]) mod(n, '0.7.0');
    // Its theme CSS, built by 0.6: only the header names the old package, so it is still up to date.
    expect(cli(dir, ['theme', 'build', '-o', 'src/prismora.theme.css']).code).toBe(0);
    writeFileSync(join(dir, 'src/prismora.theme.css'), read(dir, 'src/prismora.theme.css').replace('generated by @prismora/elements/theme', `generated by ${theme}`));
    const checks = JSON.parse(cli(dir, ['doctor', '--json']).out).checks as { level: string; message: string }[];
    const moved = checks.find((c) => c.message.includes('moved into @prismora/elements'));
    expect(moved?.level).toBe('warn');
    expect(moved?.message).toContain(`${css}, ${theme}, ${react} moved into @prismora/elements: import from @prismora/elements/css, @prismora/elements/theme, @prismora/elements/react instead`);
    // Their last release stays at 0.7.0 while the elements move on: not a mix of versions.
    expect(checks.some((c) => c.message.startsWith('mixed versions'))).toBe(false);
    expect(checks.find((c) => c.message.startsWith('src/prismora.theme.css'))?.message).toBe('src/prismora.theme.css is up to date');
  });

  test('JavaScript projects get .jsx pages without TypeScript syntax', () => {
    const dir = project('add-js', { 'package.json': JSON.stringify({ name: 'app', dependencies: { react: '19' } }), 'index.html': HTML, 'src/main.jsx': '\n' });
    const r = init(dir);
    expect(edited(r)).toContain('prismora.theme.mjs');
    expect(cli(dir, ['add', 'dashboard', '--write']).code).toBe(0);
    const page = read(dir, 'src/pages/Dashboard.jsx');
    expect(page).not.toContain('CSSProperties');
    expect(page).not.toContain('import type');
    expect(page).toContain("from '@prismora/elements/react'");
  });

  test('Qwik gets a route file; -o does not replace a file without --force', () => {
    const dir = project('add-qwik', { 'package.json': pkg({ '@builder.io/qwik': '1' }), 'tsconfig.json': '{}', 'src/root.tsx': "import { component$ } from '@builder.io/qwik';\n\nexport default component$(() => {\n  return (\n    <>\n      <head></head>\n      <body></body>\n    </>\n  );\n});\n" });
    init(dir);
    const r = cli(dir, ['add', 'dashboard', '--write']);
    expect(r.code, r.err).toBe(0);
    expect(r.out).toBe('');
    const route = read(dir, 'src/routes/dashboard/index.tsx');
    // The dashboard has a behaviour module: the route keeps a reference to its root and starts it when visible.
    expect(route).toContain("import { component$, useSignal, useVisibleTask$ } from '@builder.io/qwik';");
    expect(read(dir, 'src/prismora/dashboard/behavior.ts')).toContain('export function setup(');
    expect(route).toContain('dangerouslySetInnerHTML={html}');
    expect(route).toContain('registerIcons([');
    expect(route).not.toContain('<script');
    writeFileSync(join(dir, 'keep.html'), 'mine');
    const o = cli(dir, ['add', 'button', '-o', 'keep.html']);
    expect(o.code).toBe(1);
    expect(o.err).toContain('already exists');
    expect(read(dir, 'keep.html')).toBe('mine');
    expect(cli(dir, ['add', 'button', '-o', 'keep.html', '--force']).code).toBe(0);
    expect(read(dir, 'keep.html')).toContain('pm-button');
    expect(cli(dir, ['add', 'nothing-like-this']).err).toContain('prismora list');
  });

  test('update --dry-run lists one command per dependency group', () => {
    const dir = project('update', { 'package.json': JSON.stringify({ name: 'app', dependencies: { react: '19', '@prismora/elements': '^0.1.3', '@prismora/icons': '^0.1.3' }, devDependencies: { '@prismora/cli': '^0.1.3' } }), 'pnpm-lock.yaml': '' });
    const r = JSON.parse(cli(dir, ['update', '--dry-run', '--json']).out);
    expect(r.commands).toEqual(['pnpm add @prismora/elements@latest @prismora/icons@latest', 'pnpm add -D @prismora/cli@latest']);
    expect(JSON.parse(cli(dir, ['update', '--dry-run', '--json', '--to', '0.2.0']).out).commands[0]).toContain('@prismora/elements@0.2.0');
    expect(cli(project('update-none', { 'package.json': pkg({ react: '19' }) }), ['update']).err).toContain('No @prismora packages');
  });
});

const NODE = process.env.PRISMORA_NODE;
describe.skipIf(!NODE)('bundled CLI on Node', () => {
  test('the published executable reads path aliases without project parser dependencies', () => {
    if (!NODE) return;
    const dir = project('node-alias', {
      'package.json': pkg({ '@prismora/elements': 'workspace:*' }),
      'tsconfig.json': '{"compilerOptions":{"paths":{"@ui/*":["./src/*"],},},}',
      'src/main.tsx': "import '@ui/register'; export const view = <pm-card/>",
      'src/register.ts': "import '@prismora/elements/card';",
    });
    const result = cli(dir, ['doctor', '--imports', '--offline', '--json'], { runtime: [NODE, join(import.meta.dir, '../dist/prismora.js')] });
    const audit = JSON.parse(result.out).imports;
    expect(audit.routes).toEqual(['src/main.tsx']);
    expect(audit.findings).toEqual([]);
  });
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

describe('prismora.json and package.json are read as data', () => {
  test('settingsOf keeps the settings it knows, each of its type', async () => {
    const { settingsOf } = await import('../src/init');
    expect(settingsOf({ theme: 'a.ts', css: 4, mode: 'dark', mobile: 'tablet', version: 1, extra: true })).toEqual({ theme: 'a.ts', mode: 'dark', version: 1 });
    expect([settingsOf(null), settingsOf([1]), settingsOf('x')]).toEqual([{}, {}, {}]);
  });
  test('init writes prismora.json back with the keys it does not know', () => {
    const d = join(root, 'settings-kept');
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, 'package.json'), pkg({ vite: '7', react: '19' }));
    writeFileSync(join(d, 'prismora.json'), JSON.stringify({ version: 1, team: 'web' }));
    init(d);
    expect(JSON.parse(read(d, 'prismora.json')).team).toBe('web');
  });
});

test('Fyrqo init uses the exported layout and preserves dynamic head expressions', () => {
  const source = "const title = 'My app';\nexport default defineConfig({srcDir:'web', routesDir:'pages', app: { head: title }})";
  const dir = project('fyrqo-custom', { 'package.json': pkg({ fyrqo: '0.13' }), 'fyrqo.config.ts': source });
  init(dir);
  expect(read(dir, 'fyrqo.config.ts')).toBe(source);
  expect(existsSync(join(dir, 'src/routes/+layout.tsx'))).toBe(false);
  expect(read(dir, 'web/pages/+layout.tsx')).toContain('foundation-core.css');
  expect(edited(init(dir))).toEqual([]);
});

test('Fyrqo init permits Lit with the unmodified strict preset and preserves explicit policies', () => {
  const config = (options: string) => `import { securityHeaders } from 'fyrqo/plugins';
export default defineConfig({ plugins: [securityHeaders({ preset: 'strict'${options} })] })`;
  for (const options of ['', ", csp: { 'trusted-types': ['custom'] }", ', ...overrides']) {
    const dir = project('fyrqo-security', { 'package.json': pkg({ fyrqo: '0.14' }), 'fyrqo.config.ts': config(options) });
    init(dir);
    const result = read(dir, 'fyrqo.config.ts');
    expect(result).toContain("preset: 'strict'" + options);
    expect(result.includes("'trusted-types': ['fyrqo', 'lit-html']")).toBe(!options);
    expect(edited(init(dir))).toEqual([]);
  }
});

test('Fyrqo init preserves comments, double-quoted markup and an unrelated head', () => {
  const source = `const other = { head: 'keep' };\nexport default defineConfig({ app: { /* keep */ head: "<title>${'$'}{literal}</title>" } })`;
  const dir = project('fyrqo-head', { 'package.json': pkg({ fyrqo: '0.13' }), 'fyrqo.config.ts': source });
  init(dir);
  const config = read(dir, 'fyrqo.config.ts');
  expect(config).toContain("const other = { head: 'keep' }");
  expect(config).toContain('/* keep */ head: `<script');
  expect(config).toContain('<title>\\${literal}</title>');
  expect(edited(init(dir))).toEqual([]);
});

test('add writes an interactive Fyrqo route under the configured source folder', () => {
  const dir = project('fyrqo-add', { 'package.json': pkg({ fyrqo: '0.13' }), 'fyrqo.config.ts': "export default defineConfig({srcDir:'web', routesDir:'pages'})" });
  init(dir);
  expect(cli(dir, ['add', 'dashboard', '--write']).code).toBe(0);
  const page = read(dir, 'web/pages/dashboard/+page.tsx');
  expect(page).toContain('<BindTemplate client:load />');
  expect(page).toContain('stop = setup(root, data)');
  expect(cli(dir, ['add', 'dashboard', '--write']).code).not.toBe(0);
});

test('Fyrqo previews match written pages and init prepares standard scripts once', () => {
  const dir = project('fyrqo-preview', {
    'package.json': JSON.stringify({ dependencies: { fyrqo: '0.14' }, scripts: { dev: 'fyrqo dev', build: 'fyrqo build', sync: 'custom' } }),
    'fyrqo.config.ts': "export default { app: { head: '<meta name=\"theme-color\" content=\"#FF6A00\">' } }",
  });
  init(dir, ['--agents', '--seed', '#123456']);
  init(dir, ['--agents']);
  const scripts = JSON.parse(read(dir, 'package.json')).scripts;
  expect(scripts).toEqual({ dev: 'prismora theme build && fyrqo dev', build: 'prismora theme build && fyrqo build', sync: 'custom' });
  expect(read(dir, 'fyrqo.config.ts')).toContain('#123456');
  expect(read(dir, 'AGENTS.md')).toContain('--framework fyrqo');
  const preview = JSON.parse(cli(dir, ['add', 'dashboard', '--json']).out);
  expect(preview.framework).toBe('fyrqo');
  expect(preview.code).toContain('<BindTemplate client:load />');
  expect(cli(dir, ['add', 'dashboard', '--write']).code).toBe(0);
  expect(read(dir, 'src/routes/dashboard/+page.tsx').trim()).toBe(preview.code.trim());
  const report = JSON.parse(cli(dir, ['doctor', '--imports', '--offline', '--json']).out);
  expect(report.imports.findings).toEqual([]);
});

test('Fyrqo app shell is a TSX layout with a slot for the child route', () => {
  const dir = project('fyrqo-shell', { 'package.json': pkg({ fyrqo: '0.14' }) });
  init(dir);
  const shell = JSON.parse(cli(dir, ['add', 'app-shell', '--json']).out);
  expect(shell.framework).toBe('fyrqo');
  expect(shell.code).toContain('{props.children}');
  expect(new Bun.Transpiler({ loader: 'tsx' }).transformSync(shell.code)).toContain('AppShell');
});

describe('optional registration audit', () => {
  test('generated routes never recommend removing a registration for their rendered tags', () => {
    const files: Record<string, string> = { 'package.json': pkg({ fyrqo: 'latest', '@prismora/elements': 'latest' }) };
    for (const id of PATTERN_IDS) {
      const page = scaffoldPage(id, 'fyrqo', { from: '../../prismora/' + id });
      files['src/routes/' + id + '/+page.tsx'] = page.code;
      for (const file of page.files) files['src/' + file.path] = file.code;
    }
    const result = cli(project('all-routes', files), ['doctor', '--imports', '--offline', '--json']);
    const { findings } = JSON.parse(result.out).imports;
    for (const finding of findings) {
      if (finding.kind !== 'shared' || finding.usedBy.length) continue;
      const route = finding.file.split('/')[2];
      const page = files['src/routes/' + route + '/+page.tsx'];
      for (const tag of finding.tags) expect(page, finding.file).not.toContain('<' + tag);
    }
  });

  test('reads literal rendered HTML only, leaving dynamic content uncertain', () => {
    const dir = project('literal-markup', {
      'package.json': pkg({ '@prismora/elements': 'workspace:*' }),
      'src/routes/+page.tsx': `import '@prismora/elements/card'; import '@prismora/elements/alert';
        const prose = '<pm-alert />';
        export default () => <div innerHTML={'<!-- <pm-alert/> --><script>const log = "<pm-alert>"</script><style>/* <pm-alert> */</style><pm-<!--ignored-->alert><pm-card><pm-button>Go</pm-button></pm-card>'} />`,
      'src/routes/lazy/+page.tsx': "import '@prismora/elements/alert'; export default () => <div innerHTML={userMarkup} />",
    });
    const { findings } = JSON.parse(cli(dir, ['doctor', '--imports', '--json']).out).imports;
    expect(findings).toContainEqual(expect.objectContaining({ kind: 'missing', module: '@prismora/elements/button' }));
    expect(findings).toContainEqual(expect.objectContaining({ kind: 'shared', module: '@prismora/elements/alert' }));
    expect(findings).toContainEqual(expect.objectContaining({ kind: 'uncertain', file: 'src/routes/lazy/+page.tsx' }));
    expect(findings).not.toContainEqual(expect.objectContaining({ module: '@prismora/elements/card' }));
  });
  test('adding a full theme replaces only the global token import, including in custom source roots', () => {
    const keep = '/*\r\n@import "@prismora/elements/css/theme.css";\r\n*/\r\n@import "print.css" print;\r\nmain { color: var(--pm-color-fg); }\r\n';
    const original = '@import "@prismora/elements/css/theme.css";\r\n' + keep;
    const dir = project('upgrade-tokens', {
      'package.json': pkg({ fyrqo: '0.20', '@prismora/elements': 'workspace:*' }),
      'fyrqo.config.ts': "export default { srcDir: 'ui' }",
      'ui/app.css': original,
      'ui/routes/+layout.tsx': 'export default function Root(){}',
    });
    const checks = JSON.parse(cli(dir, ['doctor', '--offline', '--json']).out).checks;
    expect(checks).toContainEqual(expect.objectContaining({ level: 'info', message: expect.stringContaining('default theme tokens') }));
    init(dir, ['--framework', 'fyrqo', '--dry-run']);
    expect(read(dir, 'ui/app.css')).toBe(original);
    init(dir, ['--framework', 'fyrqo']);
    expect(read(dir, 'ui/app.css')).toBe(keep);
    expect(read(dir, 'ui/routes/+layout.tsx')).toContain('foundation-core.css');
    init(dir, ['--framework', 'fyrqo']);
    expect(read(dir, 'ui/app.css')).toBe(keep);
  });
  test('a token-only project needs no generator wiring or local CLI', () => {
    const dir = project('default-tokens', {
      'package.json': pkg({ fyrqo: '0.20', '@prismora/elements': 'workspace:*' }),
      'bun.lock': '',
      'src/routes/+layout.tsx': 'export default function Root(){}',
      'src/app.css': '/* Base colours */\n@import "@prismora/elements/css/theme.css";',
    });
    const inspect = () => JSON.parse(cli(dir, ['doctor', '--imports', '--offline', '--json']).out).checks;
    expect(inspect()).toContainEqual(expect.objectContaining({ level: 'info', message: expect.stringContaining('bunx @prismora/cli init') }));
    expect(inspect()).not.toContainEqual(expect.objectContaining({ level: 'warn' }));
    writeFileSync(join(dir, 'src/app.css'), '/* @import "@prismora/elements/css/theme.css"; */');
    expect(inspect()).toContainEqual(expect.objectContaining({ level: 'warn', message: expect.stringContaining('bunx @prismora/cli init') }));
  });
  const fixture = () => project('imports', {
    'package.json': pkg({ '@prismora/elements': 'workspace:*' }),
    'src/routes/+layout.tsx': "import '../shell'; export default () => <pm-button />",
    'src/shell.ts': "import '@prismora/elements/button'; import '@prismora/elements/list'; import '@prismora/elements/table';",
    'src/routes/+page.tsx': "import type { PmCard } from '@prismora/elements/card'; export default () => <pm-card />",
    'src/routes/orders/+page.tsx': "import '../../feature.js'; export default () => <pm-list-item />",
    'src/feature.ts': "import './shell'; void import('./dialog');",
    'src/dialog.tsx': "import '@prismora/elements/dialog'; export default () => <pm-dialog />",
    'src/routes/admin/+page.tsx': "export default () => <pm-table />",
    'node_modules/pkg/a.js': "import '@prismora/elements/define'",
  });
  test('doctor traces layouts, multi-tag and delayed modules, records page paths and leaves imports alone', () => {
    const dir = fixture();
    const before = read(dir, 'src/shell.ts');
    expect(JSON.parse(cli(dir, ['doctor', '--json']).out).imports).toBeUndefined();
    const result = JSON.parse(cli(dir, ['doctor', '--imports', '--json']).out).imports;
    expect(result.files).toBe(7);
    expect(result.findings).toHaveLength(3);
    expect(result.findings).toContainEqual(expect.objectContaining({
      kind: 'shared', module: '@prismora/elements/list', file: 'src/shell.ts', usedBy: ['src/routes/orders/+page.tsx'],
      suggestion: "import '@prismora/elements/list'",
    }));
    expect(result.findings).toContainEqual(expect.objectContaining({
      kind: 'missing', tags: ['pm-card'], file: 'src/routes/+page.tsx', routes: ['src/routes/+page.tsx'],
    }));
    const allowed = cli(dir, ['doctor', '--imports', '--allow-imports', '@prismora/elements/list,@prismora/elements/table', '--json']);
    expect(JSON.parse(allowed.out).imports.findings).toHaveLength(1);
    expect(read(dir, 'src/shell.ts')).toBe(before);
  });
  test('side-effect registrations with no static tag or only a deferred tag are reviewable', () => {
    const dir = project('loading', {
      'package.json': pkg({ '@prismora/elements': 'workspace:*' }),
      'src/main.ts': `import '@prismora/elements/dialog'; import '@prismora/elements/table';
        import { PmButton } from '@prismora/elements/button'; export const button = PmButton;
        export const show = () => import('./details');`,
      'src/details.tsx': 'export const details = <pm-dialog />',
      'src/pages/a.tsx': 'export const a = 1',
      'src/pages/b.tsx': 'export const b = 2',
    });
    const { routes, findings } = JSON.parse(cli(dir, ['doctor', '--imports', '--json']).out).imports;
    expect(findings).toHaveLength(2);
    expect(findings).toContainEqual(expect.objectContaining({
      kind: 'shared', module: '@prismora/elements/dialog', usedBy: routes, deferredBy: routes,
      suggestion: "import '@prismora/elements/dialog'",
    }));
    expect(findings).toContainEqual({
      kind: 'shared', module: '@prismora/elements/table', routes, file: 'src/main.ts', tags: ['pm-table'], usedBy: [],
    });
    const human = cli(dir, ['doctor', '--imports']).out;
    expect(human).toContain('no matching tag');
    expect(human).toContain('only through dynamic imports');
    const allowed = cli(dir, ['doctor', '--imports', '--allow-imports', '@prismora/elements/table', '--json']);
    expect(JSON.parse(allowed.out).imports.findings).toHaveLength(1);
  });
  test('a type-only re-export cannot register a tag and a mixed re-export can', () => {
    const dir = project('re-export', {
      'package.json': pkg({ '@prismora/elements': 'workspace:*' }),
      'src/main.tsx': `export { type PmCard } from '@prismora/elements/card';
        export { type ButtonType, PmButton } from '@prismora/elements/button';
        export const markup = <><pm-card/><pm-button/></>`,
    });
    const result = JSON.parse(cli(dir, ['doctor', '--imports', '--json']).out).imports;
    expect(result.findings).toEqual([expect.objectContaining({ kind: 'missing', tags: ['pm-card'] })]);
  });
  test('package import paths lead to registrations without executing any source', () => {
    const dir = project('package-imports', {
      'package.json': JSON.stringify({
        dependencies: { '@prismora/elements': 'workspace:*' },
        imports: { '#lib/*': './src/lib/*', '#lib/button': '@prismora/elements/button', '#ui/*': '@prismora/elements/*' },
      }),
      'src/pages/a.tsx': `import '#lib/qr.js'; import '#lib/button'; import '#ui/card';
        export const markup = <><pm-card/><pm-button/><pm-qr-code/></>`,
      'src/lib/qr.ts': "import '@prismora/elements/qr-code'; throw new Error('never execute')",
      'src/pages/b.tsx': 'export const markup = <pm-qr-code/>',
    });
    const result = JSON.parse(cli(dir, ['doctor', '--imports', '--json']).out).imports;
    expect(result.findings).toEqual([expect.objectContaining({
      kind: 'missing', routes: ['src/pages/b.tsx'], module: '@prismora/elements/qr-code',
    })]);
  });
  test('doctor follows TS paths and package aliases just like their relative imports', () => {
    const dir = project('ts-aliases', {
      'package.json': JSON.stringify({
        dependencies: { '@prismora/elements': 'workspace:*' },
        imports: { '#parts/*.js': './src/lib/*.ts', '#ui/*': '@prismora/elements/*' },
      }),
      'tsconfig.json': `{
        // A more specific pattern wins even when declared last.
        "compilerOptions": {
          "paths": {
            "@/*": ["./src/*"],
            "@/parts/*": ["./unused/*", "./src/lib/*"],
            "@/parts/start": ["./src/start.ts"],
            "feature/*/view": ["./src/widgets/*/index.tsx"],
          },
        },
      }`,
      'src/start.ts': "import '#ui/button';",
      'src/lib/action.ts': "import '@prismora/elements/list';",
      'src/lib/more.ts': "import '@prismora/elements/card';",
      'src/main.ts': "import '@/parts/start';",
      'src/widgets/info/index.tsx': "import '#parts/more.js'; export const info = <pm-card/>",
      'src/pages/a.tsx': "import '@/parts/action.js'; export const view = <><pm-list-item/><pm-button/></>",
      'src/pages/b.tsx': "void import('feature/info/view'); export const view = <pm-button/>",
    });
    const audit = () => JSON.parse(cli(dir, ['doctor', '--imports', '--json']).out).imports;
    const aliases = audit();
    expect(aliases.findings).toEqual([]);
    writeFileSync(join(dir, 'src/main.ts'), "import './start';");
    writeFileSync(join(dir, 'src/start.ts'), "import '@prismora/elements/button';");
    writeFileSync(join(dir, 'src/widgets/info/index.tsx'), "import '../../lib/more'; export const info = <pm-card/>");
    writeFileSync(join(dir, 'src/pages/a.tsx'), "import '../lib/action.js'; export const view = <><pm-list-item/><pm-button/></>");
    writeFileSync(join(dir, 'src/pages/b.tsx'), "void import('../widgets/info'); export const view = <pm-button/>");
    expect(aliases).toEqual(audit());
  });
  test('doctor retains deferred edges through inherited aliases and does not count type imports', () => {
    const dir = project('config-aliases', {
      'package.json': pkg({ '@prismora/elements': 'workspace:*' }),
      'tsconfig.json': '{"extends":"./config/common"}',
      'config/common.json': '{"compilerOptions":{"baseUrl":"../src","paths":{"widgets/*":["widgets/*"]}}}',
      'src/main.ts': "import '@prismora/elements/card';",
      'src/widgets/item/index.tsx': 'export const item = <pm-card/>',
      'src/widgets/list.ts': "import '@prismora/elements/list';",
      'src/pages/a.tsx': "import type { List } from 'widgets/list'; void import('widgets/item'); export const a = <pm-list/>",
    });
    const { findings } = JSON.parse(cli(dir, ['doctor', '--imports', '--json']).out).imports;
    expect(findings).toHaveLength(2);
    expect(findings).toContainEqual(expect.objectContaining({ kind: 'missing', tags: ['pm-list'] }));
    expect(findings).toContainEqual(expect.objectContaining({ kind: 'shared', deferredBy: ['src/pages/a.tsx'] }));
  });
  test('doctor follows reachable modules outside conventional source folders without auditing their siblings', () => {
    const dir = project('local-imports', {
      'package.json': JSON.stringify({ dependencies: { '@prismora/elements': 'workspace:*' }, imports: { '#controls': './custom/controls/index.js' } }),
      'tsconfig.json': '{"compilerOptions":{"paths":{"ui/*":["./missing/*","./extras/*"]}}}',
      'src/main.ts': "import '../custom/first.ts';",
      'src/pages/a.tsx': "import 'ui/pill'; export const a = <><pm-button/><pm-card/><pm-list-item/></>",
      'src/pages/b.tsx': "void import('../../custom/optional'); export const b = <pm-button/>",
      'custom/first.ts': "import '#controls'; throw new Error('never execute')",
      'custom/controls/index.ts': "import '../first'; import '@prismora/elements/button';",
      'custom/optional/index.tsx': "import '@prismora/elements/dialog'; export const view = <pm-dialog/>",
      'extras/pill.ts': "import '@prismora/elements/card'; import './list.js';",
      'extras/list.ts': "import '@prismora/elements/list';",
      'custom/controls/unused.ts': "import '@prismora/elements/define';",
      'extras/page.tsx': 'export const unrelated = <pm-meter/>',
    });
    const result = JSON.parse(cli(dir, ['doctor', '--imports', '--json']).out).imports;
    expect(result.routes.sort()).toEqual(['src/pages/a.tsx', 'src/pages/b.tsx']);
    expect(result.files).toBe(8);
    expect(result.findings).toEqual([]);
  });

  test('doctor keeps local imports inside the project and skips links and excluded directories', () => {
    const dir = project('blocked-folders', {
      'package.json': pkg({ '@prismora/elements': 'workspace:*' }),
      'src/pages/a.tsx': "import '../../custom/link/start'; import '../../custom/.private/start'; import '../../custom/vendor/start'; import '../../../outside/start'; export const a = <pm-card/>",
      'custom/.private/start.ts': "import '@prismora/elements/card';",
      'custom/vendor/start.ts': "import '@prismora/elements/card';",
    });
    const outside = project('outside', { 'start.ts': "import '@prismora/elements/card';" });
    symlinkSync(outside, join(dir, 'custom/link'), 'junction');
    const result = JSON.parse(cli(dir, ['doctor', '--imports', '--json']).out).imports;
    expect(result.files).toBe(1);
    expect(result.findings).toContainEqual(expect.objectContaining({ kind: 'uncertain', tags: ['pm-card'] }));
  });

  test('an unresolved link is explained once, separately from the actual tag creators', () => {
    const dir = project('cause', {
      'package.json': pkg({ '@prismora/elements': 'workspace:*' }),
      'src/main.ts': "import '../linked/boot'; import '@prismora/elements/button';",
      'src/pages/a.tsx': 'export const page = <><pm-button/><pm-card/></>',
      'src/pages/b.tsx': 'export const page = <pm-meter/>',
    });
    const outside = project('opaque', { 'boot.ts': "import '@prismora/elements/define';" });
    symlinkSync(outside, join(dir, 'linked'), 'junction');
    const { imports, checks } = JSON.parse(cli(dir, ['doctor', '--imports', '--json']).out);
    expect(imports.files).toBe(3);
    expect(imports.findings).toHaveLength(4);
    expect(imports.findings).toContainEqual(expect.objectContaining({ file: 'src/main.ts', reasons: ['skipped symbolic link linked'] }));
    for (const finding of imports.findings) {
      expect(finding.kind).toBe('uncertain');
      if (finding.module) expect(finding.blockedBy).toEqual(['src/main.ts']);
    }
    const messages: string[] = checks.map((c: { message: string }) => c.message);
    const summary = messages.filter((s: string) => s.includes('skipped symbolic link'));
    expect(summary).toHaveLength(1);
    expect(summary[0]).not.toContain('pm-');
    expect(messages.filter(s => s.includes('shared import'))).toHaveLength(1);
    expect(messages.some(s => s.includes('src/pages/a.tsx:1 <pm-card>') && s.includes('check src/main.ts'))).toBe(true);
    expect(messages.some(s => s.includes('src/pages/b.tsx:1 <pm-meter>') && s.includes('confidence uncertain'))).toBe(true);
  });

  test('a cold route owns its callback tags even when another route registered them earlier', () => {
    const dir = project('callback-owner', {
      'package.json': JSON.stringify({ imports: { '#widgets/*': '#src/widgets/*', '#src/*': './src/*' } }),
      'tsconfig.json': '{"compilerOptions":{"baseUrl":"./src"}}',
      'src/routes/+layout.tsx': "import 'links';",
      'src/links.ts': 'export const link = (kind: string) => document.createElement(kind);',
      'src/routes/orders/+page.tsx': "export { default } from '#widgets/Rows.js';",
      'src/routes/history/+page.tsx': "import 'registrations'; export { default } from '#widgets/Rows.js';",
      'src/registrations.ts': "import './controls';",
      'src/controls.ts': "\nimport '@prismora/elements/meter';",
      'src/widgets/Rows.tsx': `export default () => <pm-table columns={[{
  render: (value: number) => (
    <pm-meter value={value}/>
  )
}]} />`,
    });
    const { imports } = JSON.parse(cli(dir, ['doctor', '--imports', '--offline', '--json']).out);
    const meter = { tag: 'pm-meter', line: 3, file: 'src/widgets/Rows.tsx', confidence: 'high' };
    expect(imports.byRoute).toContainEqual({ route: 'src/routes/orders/+page.tsx', uses: expect.arrayContaining([
      expect.objectContaining({ ...meter, status: 'missing', owners: [] }),
    ]) });
    expect(imports.byRoute).toContainEqual({ route: 'src/routes/history/+page.tsx', uses: expect.arrayContaining([
      expect.objectContaining({ ...meter, status: 'registered', owners: [
        { kind: 'eager', file: 'src/controls.ts', line: 2, module: '@prismora/elements/meter' },
      ] }),
    ]) });
    const output = cli(dir, ['doctor', '--imports', '--offline']).out;
    const lines = output.split('\n').filter(line => line.includes('<pm-meter>'));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('src/widgets/Rows.tsx:3');
    expect(lines[0]).toContain('owner none');
    expect(lines[0]).toContain("import '@prismora/elements/meter'");
    expect(output).toContain('Page src/routes/orders/+page.tsx');
  });

  test('delayed views share their own static registration chain, never registrations from unrelated lazy views', () => {
    const dir = project('delayed-controls', {
      'src/main.ts': "void import('./feature'); void import('./other');",
      'src/feature.ts': "import './controls'; import './rows';",
      'src/controls.ts': "export * from './register';",
      'src/register.ts': "import '@prismora/elements/meter';",
      'src/rows.ts': "export const cell = () => document.createElement('pm-meter');",
      'src/other.tsx': "export const popup = () => <pm-meter/>;",
    });
    const { imports } = JSON.parse(cli(dir, ['doctor', '--imports', '--offline', '--json']).out);
    expect(imports.findings).toEqual([expect.objectContaining({
      kind: 'uncertain', file: 'src/other.tsx', owners: [expect.objectContaining({ kind: 'deferred', file: 'src/register.ts' })],
    })]);
    expect(imports.findings[0].suggestion).toBeUndefined();
    expect(imports.byRoute[0].uses).toContainEqual(expect.objectContaining({ file: 'src/rows.ts', status: 'registered' }));
  });

  test('literal registry owners count only on matching routes and never execute config code', () => {
    const dir = project('registry-controls', {
      'package.json': JSON.stringify({ imports: { '#ui/*': '@prismora/elements/*' } }),
      'fyrqo.config.ts': `throw new Error('do not execute')
        export default defineConfig({ elements: {
          'pm-meter': { load: () => import('#ui/meter'), when: 'visible' },
          'pm-card': './src/cards',
          'pm-progress': customLoader,
        } })`,
      'src/routes/+page.tsx': "import '../controls';\nexport default () => <><pm-meter/><pm-card/><pm-progress/></>;",
      'src/routes/info/+page.tsx': 'export default () => <h1>Info</h1>;',
      'src/controls.ts': "import '@prismora/elements/meter';",
      'src/cards.ts': "import '@prismora/elements/card';",
    });
    const { imports } = JSON.parse(cli(dir, ['doctor', '--imports', '--offline', '--json']).out);
    expect(imports.findings).toEqual([
      expect.objectContaining({ kind: 'duplicate', tags: ['pm-meter'], line: 2, owners: [
        expect.objectContaining({ kind: 'eager', file: 'src/controls.ts', line: 1 }),
        expect.objectContaining({ kind: 'registry', file: 'fyrqo.config.ts', line: 3 }),
      ] }),
      expect.objectContaining({ kind: 'uncertain', tags: ['pm-progress'] }),
    ]);
    expect(imports.byRoute).toContainEqual({ route: 'src/routes/info/+page.tsx', uses: [] });
    const human = cli(dir, ['doctor', '--imports', '--offline']).out;
    expect(human).toContain('both an eager import and the registry own this tag');
    expect(human).toContain('registry fyrqo.config.ts:3');
  });

  test('line numbers survive component script blocks, HTML comments, tagged templates and repeated tags', () => {
    const dir = project('template-lines', {
      'src/pages/a.astro': "---\nimport '@prismora/elements/card'\n---\n<!-- <pm-card/> -->\n<pm-card/>",
      'src/pages/b.vue': "<script setup>\nimport '@prismora/elements/card';\n</script>\n<template>\n<pm-card/>\n</template>",
      'src/pages/c.ts': 'const render = () => `<unused>`; const tags = html`\n<pm-card></pm-card>\n<pm-card></pm-card>`;',
    });
    const { imports } = JSON.parse(cli(dir, ['doctor', '--imports', '--offline', '--json']).out);
    expect(imports.byRoute).toContainEqual({ route: 'src/pages/a.astro', uses: [
      expect.objectContaining({ line: 5, owners: [expect.objectContaining({ line: 2 })] }),
    ] });
    expect(imports.byRoute).toContainEqual({ route: 'src/pages/b.vue', uses: [
      expect.objectContaining({ line: 5, owners: [expect.objectContaining({ line: 2 })] }),
    ] });
    expect(imports.findings).toEqual([expect.objectContaining({ line: 2 }), expect.objectContaining({ line: 3 })]);
  });

  test('doctor reports proven missing registrations separately from unresolved routes', () => {
    const dir = project('mixed-certainty', {
      'package.json': pkg({ '@prismora/elements': 'workspace:*' }),
      'src/main.tsx': 'export const start = <pm-button/>',
      'src/pages/a.tsx': 'export const page = 1',
      'src/pages/b.tsx': "import './missing';",
    });
    const result = JSON.parse(cli(dir, ['doctor', '--imports', '--json']).out).imports;
    expect(result.findings).toContainEqual(expect.objectContaining({ kind: 'missing', routes: ['src/pages/a.tsx'], tags: ['pm-button'] }));
    expect(result.findings).toContainEqual(expect.objectContaining({ kind: 'uncertain', routes: ['src/pages/b.tsx'], tags: ['pm-button'], blockedBy: ['src/pages/b.tsx'] }));
  });

  test('doctor keeps missing, blocked and cyclic paths uncertain without executing a config', () => {
    const dir = project('uncertain-paths', {
      'package.json': pkg({ '@prismora/elements': 'workspace:*' }),
      'jsconfig.json': '{"extends":"./jsconfig.json","compilerOptions":{"paths":{"ui/*":["./src/*"],"external":["../outside"]}}}',
      'src/pages/a.tsx': "import 'ui/missing'; export const a = <pm-card/>",
      'src/pages/b.tsx': "import 'external'; export const b = <pm-list/>",
    });
    const { findings } = JSON.parse(cli(dir, ['doctor', '--imports', '--json']).out).imports;
    expect(findings).toHaveLength(4);
    for (const finding of findings) expect(finding.kind).toBe('uncertain');
  });
  test('an eager graph path wins over a deferred path, and an unsupported alias stays uncertain', () => {
    const dir = project('eager-and-lazy', {
      'package.json': JSON.stringify({
        dependencies: { '@prismora/elements': 'workspace:*' },
        imports: { '#lib/*': './src/lib/*', '#lib/qr': { browser: './src/lib/qr.ts' } },
      }),
      'src/main.tsx': "import '@prismora/elements/button'; void import('./lib/action');",
      'src/lib/action.tsx': 'export const action = <pm-button/>',
      'src/pages/a.tsx': "import '#lib/action';",
      'src/pages/b.tsx': "import '#lib/action'; import '#lib/qr'; export const markup = <pm-qr-code/>",
    });
    const result = JSON.parse(cli(dir, ['doctor', '--imports', '--json']).out).imports;
    expect(result.findings).toHaveLength(2);
    expect(result.findings).toContainEqual(expect.objectContaining({ kind: 'uncertain', tags: ['pm-qr-code'] }));
    expect(result.findings).toContainEqual(expect.objectContaining({ kind: 'uncertain', file: 'src/pages/b.tsx' }));
  });
  test('template scripts register multi-tag modules, comments and script strings stay out of markup', () => {
    const dir = project('component-template', {
      'package.json': pkg({ '@prismora/elements': 'workspace:*' }),
      'src/pages/article.vue': `<!-- <pm-button/> --><script setup>
        import '@prismora/elements/list'
        const example = '<pm-dialog/>'
      </script\t\n ignored><template><pm-list-item/><pm-card/></template>`,
    });
    const result = JSON.parse(cli(dir, ['doctor', '--imports', '--json']).out).imports;
    expect(result.findings).toEqual([expect.objectContaining({ kind: 'missing', tags: ['pm-card'] })]);
  });
  test('an optional import cannot establish registration of an initial tag', () => {
    const dir = project('delayed', {
      'package.json': pkg({ '@prismora/elements': 'workspace:*' }),
      'index.html': '<pm-dialog></pm-dialog>',
      'src/main.ts': "export const open = () => import('@prismora/elements/dialog')",
    });
    const result = JSON.parse(cli(dir, ['doctor', '--imports', '--json']).out).imports;
    expect(result.routes).toEqual(['index.html']);
    expect(result.findings).toEqual([expect.objectContaining({ kind: 'uncertain', tags: ['pm-dialog'] })]);
  });
  test('a standalone app component is scanned even without a conventional entry', () => {
    const dir = project('app-only', {
      'package.json': pkg({ '@prismora/elements': 'workspace:*' }),
      'src/App.tsx': 'export default () => <pm-card />',
    });
    expect(JSON.parse(cli(dir, ['doctor', '--imports', '--json']).out).imports.findings).toEqual([
      expect.objectContaining({ kind: 'missing', tags: ['pm-card'] }),
    ]);
  });
  test('global entries and computed tag names stay advisory', () => {
    const dir = project('global-registration', {
      'package.json': pkg({ '@prismora/elements': 'workspace:*' }),
      'src/main.ts': "import '@prismora/elements/define'; document.createElement(`pm-${kind}`)",
      'src/pages/index.html': '<pm-list-item></pm-list-item>',
    });
    const result = cli(dir, ['doctor', '--imports', '--json']);
    const findings = JSON.parse(result.out).imports.findings;
    expect(findings).toHaveLength(2);
    expect(findings).toContainEqual(expect.objectContaining({ kind: 'all', suggestion: "import '@prismora/elements/list'" }));
    expect(findings).toContainEqual(expect.objectContaining({ kind: 'uncertain', file: 'src/main.ts' }));
  });
});
