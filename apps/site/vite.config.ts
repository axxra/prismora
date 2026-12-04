import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, type Plugin } from 'vite';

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
    resolveId: (source) => (source === id ? `\0${id}` : undefined),
    load(resolved) {
      if (resolved !== `\0${id}`) return undefined;
      this.addWatchFile(manifest);
      const { components } = JSON.parse(readFileSync(manifest, 'utf8')) as { components: { tag: string; module: string }[] };
      return `export default {${components.map((c) => `${JSON.stringify(c.tag)}: () => import(${JSON.stringify(c.module)})`).join(',')}};`;
    },
  };
}

export default defineConfig({
  plugins: [elementLoaders(), sveltekit()],
  build: { target: 'esnext' },
  server: { fs: { allow: ['../..'] } },
});
