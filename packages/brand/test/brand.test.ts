import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { COPIES, brandFile } from '../../../tools/build-brand';
import { FACETS, OUTLINE, innerOf } from '../src';

const root = join(import.meta.dir, '../../..');

test('every brand copy matches the generated source (run `bun run build:brand`)', () => {
  for (const [dir, files] of Object.entries(COPIES)) {
    for (const f of files) {
      expect({ file: `${dir}/${f}`, same: readFileSync(join(root, dir, f), 'utf8') === brandFile(f) }).toEqual({ file: `${dir}/${f}`, same: true });
    }
  }
});

test('hero illustration uses the brand geometry, not a copy', () => {
  const hero = readFileSync(join(root, 'apps/site/src/lib/hero/HeroScene.tsx'), 'utf8');
  expect(hero).toContain("from '@prismora/brand'");
  expect(hero).not.toContain(OUTLINE);
  expect(hero).not.toContain(FACETS.left);
});

test('the site draws the mark in the page, and loads no file for it', () => {
  const src = join(root, 'apps/site/src');
  const loads = [...new Bun.Glob('**/*.{ts,tsx,css}').scanSync(src)].filter((file) => /(?:src|href)=["']\/mark\.svg|url\(["']?\/mark\.svg/.test(readFileSync(join(src, file), 'utf8')));
  expect(loads).toEqual([]);
  expect(readFileSync(join(src, 'lib/components/BrandIcon.tsx'), 'utf8')).toContain("from '@prismora/brand'");
});

test('every example app, playground and the site link the brand favicon', () => {
  const pages = ['apps/site/fyrqo.config.ts', 'examples/react-vite/index.html', 'examples/vue-vite/index.html', 'examples/solid-vite/index.html',
    'examples/astro/src/layouts/Layout.astro', 'examples/sveltekit/src/app.html', 'examples/angular/src/index.html', 'examples/html/index.html', 'examples/fyrqo/fyrqo.config.ts',
    'playgrounds/html/index.html', 'playgrounds/html/elements.html'];
  for (const p of pages) expect({ p, ok: /rel="icon"[^>]*favicon\.svg/.test(readFileSync(join(root, p), 'utf8')) }).toEqual({ p, ok: true });
  // Next.js and Nuxt declare it in config.
  expect(readFileSync(join(root, 'examples/nextjs/app/layout.tsx'), 'utf8')).toContain("icons: '/favicon.svg'");
  expect(readFileSync(join(root, 'examples/nuxt/nuxt.config.ts'), 'utf8')).toContain("href: '/favicon.svg'");
});

test('innerOf takes the markup inside <svg>, without its <title>, in linear time', () => {
  expect(innerOf('<?xml?>\n<svg viewBox="0 0 1 1"><title>Mark</title><path d="M0"/></svg>\n')).toBe('<path d="M0"/>');
  expect(innerOf('<svg><g/></svg>')).toBe('<g/>');
  const start = performance.now();
  innerOf('<svg'.repeat(20000));
  innerOf(`<svg>${'<title'.repeat(20000)}`);
  expect(performance.now() - start).toBeLessThan(200);
});
