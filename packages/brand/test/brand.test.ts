import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { COPIES, brandFile } from '../../../tools/build-brand';
import { OUTLINE, FACETS } from '../src';

const root = join(import.meta.dir, '../../..');

test('every brand copy matches the generated source (run `bun run build:brand`)', () => {
  for (const [dir, files] of Object.entries(COPIES)) {
    for (const f of files) {
      expect({ file: `${dir}/${f}`, same: readFileSync(join(root, dir, f), 'utf8') === brandFile(f) }).toEqual({ file: `${dir}/${f}`, same: true });
    }
  }
});

test('hero illustration uses the brand geometry, not a copy', () => {
  const hero = readFileSync(join(root, 'apps/site/src/lib/hero/HeroScene.svelte'), 'utf8');
  expect(hero).toContain("from '@prismora/brand'");
  expect(hero).not.toContain(OUTLINE);
  expect(hero).not.toContain(FACETS.left);
});

test('every playground and the site link the brand favicon', () => {
  const pages = ['apps/site/src/app.html', 'playgrounds/react/index.html', 'playgrounds/vue/index.html', 'playgrounds/solid/index.html',
    'playgrounds/astro/src/pages/index.astro', 'playgrounds/sveltekit/src/app.html', 'playgrounds/html/index.html', 'playgrounds/html/elements.html'];
  for (const p of pages) expect({ p, ok: /rel="icon"[^>]*favicon\.svg/.test(readFileSync(join(root, p), 'utf8')) }).toEqual({ p, ok: true });
});
