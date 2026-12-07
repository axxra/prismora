import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { addHeadingIds } from './src/lib/headings.js';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, type Plugin } from 'vite';

/**
 * prismora.design is built from the branch `site`, which the release workflow moves to each release: it documents
 * what is on npm. A build of it with changes not yet released (a changelog "Unreleased" section with entries) stops
 * here, so unreleased work never reaches the live site. main and other branches build as previews.
 */
if (process.env.CF_PAGES_BRANCH === 'site') {
  const changelog = readFileSync(new URL('../../CHANGELOG.md', import.meta.url), 'utf8');
  const unreleased = /^## Unreleased[^\n]*\n([\s\S]*?)(?=^## )/m.exec(changelog)?.[1] ?? '';
  if (/^\s*[-*]\s/m.test(unreleased)) throw new Error('The live site (branch `site`) would show changes that are not released: CHANGELOG.md has entries under "Unreleased". Release them first (docs/RELEASING.md).');
}

/**
 * `virtual:element-loaders`: for each Prismora tag, the import of the module that registers it, written from the
 * elements manifest (components.json). `src/lib/elements.ts` loads the elements a page shows with it, so the table
 * always has every element and is never kept by hand.
 */
function elementLoaders(): Plugin {
  const id = 'virtual:element-loaders';
  const manifest = createRequire(import.meta.url).resolve('@prismora/elements/components.json');
  return {
    name: 'element-loaders',
    resolveId: (source) => source === id ? `\0${id}` : undefined,
    load(resolved) {
      if (resolved !== `\0${id}`) return undefined;
      this.addWatchFile(manifest);
      const { components } = JSON.parse(readFileSync(manifest, 'utf8')) as { components: { tag: string; module: string }[] };
      return `export default {${components.map((c) => `${JSON.stringify(c.tag)}: () => import(${JSON.stringify(c.module)})`).join(',')}};`;
    },
  };
}

/** Docs pages get an id on every h2/h3 at build time, so sections can be linked, listed and searched. */
const docAnchors = {
  name: 'doc-anchors',
  markup: ({ content, filename }: { content: string; filename?: string }) =>
    (/[\\/]routes[\\/]docs[\\/].*\+page\.svelte$/.test(filename ?? '') ? { code: addHeadingIds(content) } : undefined),
};

export default defineConfig({
  plugins: [
    elementLoaders(),
    sveltekit({
      preprocess: [docAnchors, vitePreprocess()],
      compilerOptions: { customElement: false },
      adapter: adapter({ fallback: '404.html' }),
      prerender: {
        handleHttpError: 'warn',
        entries: [
          '*',
          '/llms.txt',
          '/llms-full.txt',
          '/search.json',
          '/versions.json'
        ],

        // Component demos use in-page fragment links (#home, #ada) as sample hrefs; real docs anchors stay checked.
        handleMissingId: ({ path, message }) => {
          if (path.startsWith('/components/')) return;

          throw new Error(message);
        }
      },
      paths: { origin: 'https://www.prismora.design' }
    })
  ],
  // The browsers Prismora supports (README): light-dark() is kept as it is. Older targets made the CSS minifier rewrite
  // it into variables that only this stylesheet's color-scheme rules switch, so a theme fixed to one scheme (set in
  // the theme's own CSS) still drew the other's colours. Safari before 18 reads only -webkit-backdrop-filter: the
  // target keeps it.
  build: { target: 'esnext', cssTarget: ['chrome123', 'firefox128', 'safari17.5'] },
  server: { fs: { allow: ['../..'] } },
});
