/**
 * Search and social metadata in the built site: every indexable page has a unique title and description, a canonical
 * URL, a 1200×630 preview image that exists, valid JSON-LD, and a sitemap entry; template and component previews are noindex.
 * Also the Content Security Policy the site is served with: it lets every inline script of every page run.
 */
import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_BUILD, sitePages } from '../tools/browser';

const ORIGIN = 'https://www.prismora.design';
const fileOf = (route: string) => {
  const base = join(SITE_BUILD, route === '/' ? 'index' : route.slice(1));
  return existsSync(`${base}.html`) ? `${base}.html` : join(base, 'index.html');
};
const decode = (s: string) => s.replace(/&(quot|#39|lt|gt|amp);/g, (_, e) => ({ quot: '"', '#39': "'", lt: '<', gt: '>', amp: '&' })[e as string]!);
const attr = (html: string, re: RegExp) => { const v = html.match(re)?.[1]; return v == null ? v : decode(v); };
const meta = (html: string, key: string) =>
  attr(html, new RegExp(`<meta[^>]+(?:name|property)="${key.replace(/[.*+?^${}()|[\]\\:]/g, '\\$&')}"[^>]+content="([^"]*)"`));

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

describe('template gallery', () => {
  test('the gallery draws every template live, framed only once its card is in view', () => {
    const html = readFileSync(join(SITE_BUILD, 'examples.html'), 'utf8');
    // LiveTemplate makes each frame when its card comes near the window: none in the served page.
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('/thumbs/');
    expect(html.match(/href="\/examples\/[a-z0-9-]+"/g)?.length).toBeGreaterThan(15);
  });
});

describe('component gallery', () => {
  test('the components page draws every component live, and only when its card is in view', async () => {
    const { CATALOG } = await import('../packages/elements/src/catalog');
    const { FOUNDATION_DEMOS } = await import('../apps/site/src/lib/gallery');
    const names = [...CATALOG.filter((e) => !e.childOf).map((e) => e.tag.replace(/^pm-/, '')), ...FOUNDATION_DEMOS.map((f) => f.name)];
    const html = readFileSync(join(SITE_BUILD, 'components.html'), 'utf8');
    // The galleries draw the components themselves (LiveDemo): no screenshots, and no demo in the served page,
    // where every card would start at once.
    expect(html).not.toContain('/thumbs/');
    expect(html).not.toContain('class="stage"');
    for (const name of names) expect(html, name).toContain(`href="/components/${name}"`);
  });
});

describe('security headers', () => {
  test('only same-origin stylesheets and the shared layout style are allowed', () => {
    const headers = readFileSync(join(SITE_BUILD, '_headers'), 'utf8');
    const policy = headers.match(/Content-Security-Policy:[^\n]*?; style-src ([^;\n]+)/)?.[1] ?? '';
    expect(policy).toMatch(/^'self' 'sha256-[A-Za-z0-9+/=]+'$/);
    expect(headers).toContain("style-src-attr 'unsafe-inline'");
    const styles = new Set<string>();
    for (const html of [...Object.values(read), readFileSync(join(SITE_BUILD, '404.html'), 'utf8')]) {
      for (const [, body] of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
        if (body) styles.add(createHash('sha256').update(body).digest('base64'));
      }
    }
    expect(styles.size).toBe(1);
    for (const hash of styles) expect(policy).toContain(hash);
  });

  test('the Content Security Policy allows every inline script the pages hold', () => {
    const hash = (body: string) => `sha256-${createHash('sha256').update(body).digest('base64')}`;
    const csp = readFileSync(join(SITE_BUILD, '_headers'), 'utf8').match(/Content-Security-Policy:[^\n]*script-src([^;\n]*)/)?.[1] ?? '';
    const allowed = new Set([...csp.matchAll(/'(sha256-[^']+)'/g)].flatMap((m) => (m[1] ? [m[1]] : [])));
    expect(allowed.size).toBeGreaterThan(0);
    // A script whose hash is missing does not run where the site is hosted (the test server sends no CSP). Scripts
    // with a src, and data (JSON-LD), are not inline scripts to CSP.
    const blocked = new Map<string, string>();
    for (const [page, html] of Object.entries({ ...read, '/404': readFileSync(join(SITE_BUILD, '404.html'), 'utf8') })) {
      for (const [, attrs = '', body = ''] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script[^>]*>/gi)) {
        if (/\bsrc=/.test(attrs) || /type="application\/ld\+json"/.test(attrs)) continue;
        const h = hash(body);
        if (!allowed.has(h) && !blocked.has(h)) blocked.set(h, `${page}: ${body.slice(0, 80)}`);
      }
    }
    expect([...blocked.values()]).toEqual([]);
  });
});
