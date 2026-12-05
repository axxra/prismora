import { absolute, indexablePages, ogImage } from '#lib/seo.ts';

export const prerender = true;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Every indexable page with its preview image (image sitemap extension). */
export const GET = () => {
  const urls = indexablePages().map((m) => {
    const priority = m.kind === 'home' ? '1.0' : m.kind === 'docs' || m.kind === 'components' || m.kind === 'examples' || m.kind === 'generator' ? '0.8' : '0.6';
    return `  <url>
    <loc>${esc(absolute(m.path))}</loc>
    <changefreq>weekly</changefreq>
    <priority>${priority}</priority>
    <image:image><image:loc>${esc(ogImage(m.path))}</image:loc><image:title>${esc(m.title)}</image:title></image:image>
  </url>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.join('\n')}
</urlset>
`;
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
};
