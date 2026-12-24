/** A project of every framework that `prismora init` knows, as its starter writes it. */
import { expect } from 'bun:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { HTML, cli, init, pkg, read } from './workspace';

/** Each framework: fixture files, the files init must change, and checks on them. */
export const CASES: { kind: string; files: Record<string, string>; expect: string[]; check: (dir: string) => void }[] = [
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
      // Fyrqo writes <html> itself: the script sets its attributes, before it reads what the visitor chose.
      expect(c).toContain(`head: \`<script id="pm-no-flash" data-prismora>document.documentElement.setAttribute('mobile','');\${noFlashScript}</script><link rel="icon" href="/favicon.svg">\``);
      expect(c).toContain('budgets: { css: 28 },');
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

/** A React document with this <head>. */
export const DOC = (head: string) => `export function Layout({ children }: { children: React.ReactNode }) {\n  return (\n    <html lang="en">\n      ${head}\n      <body>{children}</body>\n    </html>\n  );\n}\n`;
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
      'src/entry.ssr.tsx': "import { renderToStream } from '@builder.io/qwik/server';\nimport Root from './root';\n\nexport default function (opts) {\n  return renderToStream(<Root />, {\n    ...opts,\n    containerAttributes: {\n      lang: 'en-us',\n      ...opts.containerAttributes,\n    },\n  });\n}\n",
    },
    expect: ['prismora.json', 'prismora.theme.ts', 'src/entry.ssr.tsx', 'src/prismora.theme.css', 'src/root.tsx'],
    check: (d) => {
      expect(read(d, 'src/entry.ssr.tsx')).toContain("containerAttributes: { mobile: '',\n      lang: 'en-us',");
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
