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
  'playgrounds/react/public': ['favicon.svg'],
  'playgrounds/vue/public': ['favicon.svg'],
  'playgrounds/solid/public': ['favicon.svg'],
  'playgrounds/astro/public': ['favicon.svg'],
  'playgrounds/sveltekit/static': ['favicon.svg'],
};
const content = (f: string) => (f === 'manifest.webmanifest' ? webManifest() : ASSETS[f]!);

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
