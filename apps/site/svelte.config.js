import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
export default {
  preprocess: vitePreprocess(),
  compilerOptions: { customElement: false },
  kit: {
    adapter: adapter({ fallback: '404.html' }),
    prerender: {
      origin: 'https://prismora.design',
      handleHttpError: 'warn',
      entries: ['*', '/llms.txt', '/llms-full.txt'],
      // Component demos use in-page fragment links (#home, #ada) as sample hrefs; real docs anchors stay checked.
      handleMissingId: ({ path, message }) => {
        if (path.startsWith('/components/')) return;
        throw new Error(message);
      },
    },
  },
};
