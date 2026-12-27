// Generates every brand asset from packages/brand/src (the single source of truth) and copies them
// to every consumer (site, playgrounds). Never edit the generated SVGs by hand.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { appIconSvg, faviconSvg, markSvg, monoSvg, webManifest, wordmarkSvg } from '../packages/brand/src';

const root = join(import.meta.dir, '..');
export const ASSETS: Record<string, string> = {
  'mark.svg': markSvg(),
  'mark-mono.svg': monoSvg(),
  'favicon.svg': faviconSvg(),
  'app-icon.svg': appIconSvg(),
  'wordmark.svg': wordmarkSvg(),
};
/** Where copies go: directory → files. */
export const COPIES: Record<string, string[]> = {
  'packages/brand': Object.keys(ASSETS),
  'apps/site/static': ['mark.svg', 'favicon.svg', 'app-icon.svg', 'wordmark.svg', 'manifest.webmanifest'],
  'examples/react-vite/public': ['favicon.svg'],
  'examples/fyrqo/public': ['favicon.svg'],
  'examples/nextjs/public': ['favicon.svg'],
  'examples/vue-vite/public': ['favicon.svg'],
  'examples/nuxt/public': ['favicon.svg'],
  'examples/sveltekit/static': ['favicon.svg'],
  'examples/solid-vite/public': ['favicon.svg'],
  'examples/angular/public': ['favicon.svg'],
  'examples/astro/public': ['favicon.svg'],
  'examples/html': ['favicon.svg'],
};
const content = (f: string): string => {
  const text = f === 'manifest.webmanifest' ? webManifest() : ASSETS[f];
  if (text === undefined) throw new Error(`COPIES names ${f}, which is no asset of the brand`);
  return text;
};

if (import.meta.main) {
  let n = 0;
  for (const [dir, files] of Object.entries(COPIES)) {
    for (const f of files) {
      const p = join(root, dir, f);
      mkdirSync(dirname(p), { recursive: true });
      writeFileSync(p, content(f));
      n++;
    }
  }
  console.log(`brand: ${Object.keys(ASSETS).length} assets → ${n} files`);
}
export { content as brandFile };
