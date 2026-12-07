/**
 * Search and social metadata in the built site: every indexable page has a unique title and description, a canonical
 * URL, a 1200×630 preview image that exists, valid JSON-LD, and a sitemap entry; template and component previews are noindex.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_BUILD, sitePages } from './serve';

const ORIGIN = 'https://prismora.design';
const fileOf = (route: string) => {
  const base = join(SITE_BUILD, route === '/' ? 'index' : route.slice(1));
  return existsSync(`${base}.html`) ? `${base}.html` : join(base, 'index.html');
};
const decode = (s: string) => s.replace(/&(quot|#39|lt|gt|amp);/g, (_, e) => ({ quot: '"', '#39': "'", lt: '<', gt: '>', amp: '&' })[e as string]!);
const attr = (html: string, re: RegExp) => { const v = html.match(re)?.[1]; return v == null ? v : decode(v); };
const meta = (html: string, key: string) =>
  attr(html, new RegExp(`<meta[^>]+(?:name|property)="${key.replace(/[.:]/g, '\\$&')}"[^>]+content="([^"]*)"`));

const pages = sitePages().filter((p) => !p.startsWith('/og/'));
const read = Object.fromEntries(pages.map((p) => [p, readFileSync(fileOf(p), 'utf8')]));
const previews = pages.filter((p) => /^\/(examples|components)\/[a-z-]+\/preview$/.test(p));
const indexable = pages.filter((p) => !previews.includes(p));
const sitemap = readFileSync(join(SITE_BUILD, 'sitemap.xml'), 'utf8');

function pngSize(file: string) {
  const b = readFileSync(file);
  expect(b.subarray(1, 4).toString()).toBe('PNG');
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

describe('seo', () => {
  test('the build has pages and template previews', () => {
    expect(indexable.length).toBeGreaterThan(50);
    expect(previews.length).toBeGreaterThan(10);
  });

  test('titles and descriptions are present, unique and of a sensible length', () => {
    const titles = new Map<string, string>();
    const descs = new Map<string, string>();
    for (const p of indexable) {
      const html = read[p]!;
      const title = attr(html, /<title>([^<]*)<\/title>/);
      const desc = meta(html, 'description');
      expect(title, p).toBeTruthy();
      expect(desc, p).toBeTruthy();
      expect(title!.length, `${p} title`).toBeLessThanOrEqual(70);
      expect(desc!.length, `${p} description`).toBeGreaterThanOrEqual(50);
      expect(desc!.length, `${p} description`).toBeLessThanOrEqual(170);
      expect(titles.get(title!), `${p} duplicates the title of`).toBeUndefined();
      expect(descs.get(desc!), `${p} duplicates the description of`).toBeUndefined();
      titles.set(title!, p);
      descs.set(desc!, p);
    }
  });

  test('canonical, Open Graph and Twitter tags point at this page and an image that exists', () => {
    for (const p of indexable) {
      const html = read[p]!;
      const url = p === '/' ? `${ORIGIN}/` : `${ORIGIN}${p}`;
      expect(attr(html, /<link rel="canonical" href="([^"]+)"/), p).toBe(url);
      expect(meta(html, 'og:url'), p).toBe(url);
      expect(meta(html, 'og:title'), p).toBeTruthy();
      expect(meta(html, 'og:type'), p).toBeTruthy();
      expect(meta(html, 'twitter:card'), p).toBe('summary_large_image');
      const image = meta(html, 'og:image');
      expect(image, p).toStartWith(`${ORIGIN}/og/`);
      expect(meta(html, 'twitter:image'), p).toBe(image);
      expect(meta(html, 'og:image:width'), p).toBe('1200');
      expect(meta(html, 'og:image:height'), p).toBe('630');
      expect(meta(html, 'og:image:alt'), p).toBeTruthy();
      const file = join(SITE_BUILD, image!.slice(ORIGIN.length));
      expect(existsSync(file), `${p}: ${image}`).toBe(true);
      expect(pngSize(file)).toEqual({ width: 1200, height: 630 });
      expect(html, p).not.toMatch(/<meta name="robots" content="[^"]*noindex/);
    }
  });

  test('structured data parses and names the page', () => {
    for (const p of indexable) {
      const blocks = [...read[p]!.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => [JSON.parse(m[1]!)].flat());
      expect(blocks.length, p).toBeGreaterThan(0);
      for (const b of blocks) expect(b['@context'], p).toBe('https://schema.org');
      if (p !== '/') {
        const crumbs = blocks.find((b) => b['@type'] === 'BreadcrumbList');
        expect(crumbs, p).toBeTruthy();
        expect(crumbs.itemListElement.at(-1).item, p).toBe(`${ORIGIN}${p}`);
      }
    }
  });

  test('every indexable page is in the sitemap, and nothing else', () => {
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);
    const expected = indexable.map((p) => (p === '/' ? `${ORIGIN}/` : `${ORIGIN}${p}`));
    expect([...locs].sort()).toEqual([...expected].sort());
    expect(new Set(locs).size).toBe(locs.length);
  });

  test('template and component previews are noindex with their page as canonical', () => {
    for (const p of previews) {
      const html = read[p]!;
      expect(meta(html, 'robots'), p).toContain('noindex');
      expect(attr(html, /<link rel="canonical" href="([^"]+)"/), p).toBe(`${ORIGIN}${p.replace(/\/preview$/, '')}`);
    }
  });

  test('robots.txt allows crawling and names the sitemap; icons and manifest exist', () => {
    const robots = readFileSync(join(SITE_BUILD, 'robots.txt'), 'utf8');
    expect(robots).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
    expect(robots).not.toMatch(/Disallow: \/\s*$/m);
    expect(pngSize(join(SITE_BUILD, 'apple-touch-icon.png'))).toEqual({ width: 180, height: 180 });
    for (const s of [192, 512]) expect(pngSize(join(SITE_BUILD, `app-icon-${s}.png`))).toEqual({ width: s, height: s });
    const manifest = JSON.parse(readFileSync(join(SITE_BUILD, 'manifest.webmanifest'), 'utf8'));
    for (const i of manifest.icons) expect(existsSync(join(SITE_BUILD, i.src)), i.src).toBe(true);
  });
});

describe('template thumbnails', () => {
  test('every template has current light and dark thumbnails (bun run build:thumbs)', async () => {
    const { PATTERNS } = await import('../packages/elements/src/patterns');
    const { THUMB_DIR, THUMB_MODES, thumbHash } = await import('../tools/build-thumbs');
    const manifest = JSON.parse(readFileSync(join(THUMB_DIR, 'manifest.json'), 'utf8')) as Record<string, string>;
    const stale: string[] = [];
    for (const p of PATTERNS) {
      for (const mode of THUMB_MODES) {
        const file = join(THUMB_DIR, `${p.id}-${mode}.webp`);
        if (!existsSync(file)) { stale.push(`${p.id}-${mode}: missing`); continue; }
        const bytes = readFileSync(file);
        // RIFF....WEBP, and small enough to keep the gallery light.
        if (bytes.subarray(8, 12).toString() !== 'WEBP') stale.push(`${p.id}-${mode}: not WebP`);
        if (bytes.length > 60 * 1024) stale.push(`${p.id}-${mode}: ${(bytes.length / 1024).toFixed(0)} KB`);
      }
      if (manifest[p.id] !== thumbHash(p.html)) stale.push(`${p.id}: template changed since its thumbnail was made`);
    }
    expect(stale).toEqual([]);
    expect(Object.keys(manifest).sort()).toEqual(PATTERNS.map((p) => p.id).sort());
  });
  test('the gallery draws every template live, framed only once its card is in view', () => {
    const html = readFileSync(join(SITE_BUILD, 'examples.html'), 'utf8');
    // LiveTemplate makes each frame when its card comes near the window: none in the served page.
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('/thumbs/');
    expect(html.match(/href="\/examples\/[a-z0-9-]+"/g)?.length).toBeGreaterThan(15);
  });
});

describe('component thumbnails', () => {
  test('every component has current light and dark thumbnails (bun run build:thumbs components)', async () => {
    const { COMPONENT_THUMB_DIR, COMPONENT_THUMBS, FOUNDATION_THUMBS, THUMB_MODES, thumbHash } = await import('../tools/build-thumbs');
    const manifest = JSON.parse(readFileSync(join(COMPONENT_THUMB_DIR, 'manifest.json'), 'utf8')) as Record<string, string>;
    const stale: string[] = [];
    for (const c of [...COMPONENT_THUMBS, ...FOUNDATION_THUMBS]) {
      for (const mode of THUMB_MODES) {
        const file = join(COMPONENT_THUMB_DIR, `${c.name}-${mode}.webp`);
        if (!existsSync(file)) { stale.push(`${c.name}-${mode}: missing`); continue; }
        const bytes = readFileSync(file);
        if (bytes.subarray(8, 12).toString() !== 'WEBP') stale.push(`${c.name}-${mode}: not WebP`);
        // A hundred of them on one page: each stays small.
        if (bytes.length > 30 * 1024) stale.push(`${c.name}-${mode}: ${(bytes.length / 1024).toFixed(0)} KB`);
      }
      if (manifest[c.name] !== thumbHash(c.demo)) stale.push(`${c.name}: demo changed since its thumbnail was made`);
    }
    expect(stale).toEqual([]);
    expect(Object.keys(manifest).sort()).toEqual([...COMPONENT_THUMBS, ...FOUNDATION_THUMBS].map((c) => c.name).sort());
  });
  test('the components page draws every component live, and only when its card is in view', async () => {
    const { COMPONENT_THUMBS, FOUNDATION_THUMBS } = await import('../tools/build-thumbs');
    const html = readFileSync(join(SITE_BUILD, 'components.html'), 'utf8');
    // The galleries draw the components themselves (LiveDemo): no screenshots, and no demo in the served page,
    // where every card would start at once.
    expect(html).not.toContain('/thumbs/');
    expect(html).not.toContain('class="stage"');
    for (const c of [...COMPONENT_THUMBS, ...FOUNDATION_THUMBS]) expect(html, c.name).toContain(`href="/components/${c.name}"`);
  });
});
