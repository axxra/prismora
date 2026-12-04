import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { addHeadingIds } from './src/lib/headings.js';

/** Docs pages get an id on every h2/h3 at build time, so sections can be linked, listed and searched. */
const docAnchors = {
  name: 'doc-anchors',
  markup: ({ content, filename }) => (/[\\/]routes[\\/]docs[\\/].*\+page\.svelte$/.test(filename ?? '') ? { code: addHeadingIds(content) } : undefined),
};

/** @type {import('@sveltejs/kit').Config} */
export default {
  preprocess: [docAnchors, vitePreprocess()],
  compilerOptions: { customElement: false },
  kit: {
    adapter: adapter({ fallback: '404.html' }),
    prerender: {
      origin: 'https://prismora.design',
      handleHttpError: 'warn',
      entries: ['*', '/llms.txt', '/llms-full.txt', '/search.json', '/versions.json'],
      // Component demos use in-page fragment links (#home, #ada) as sample hrefs; real docs anchors stay checked.
      handleMissingId: ({ path, message }) => {
        if (path.startsWith('/components/')) return;
        throw new Error(message);
      },
    },
  },
};
