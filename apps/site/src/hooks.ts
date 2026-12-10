import { DEFAULT_THEME } from '@prismora/theme';
import type { Handle } from 'fyrqo/server';
import { PRISMORA_CSS_HREF, SITE_THEMES_PATH } from '#lib/generated/assets.ts';
import { FYRQO_REGISTER_SW, NO_FLASH, REGISTER_SW, SAVED_FONTS, shownPairingLinks } from '#lib/head-scripts.ts';
import { structuredData } from '#lib/seo-page.ts';
import { metaFor } from '#lib/seo.ts';

/**
 * A preview alone (`/…/preview`: a template or a component's demo, as the thumbnails and the component tests open
 * it) is drawn on the surface a new app starts with, not on the site's own default.
 */
const PREVIEW_SURFACE = ` data-surface="${DEFAULT_THEME.surface}"`;

/**
 * Every page: Prismora's stylesheet and the showcase themes (linked, both named by their content), the no-flash
 * script so the saved mode and theme apply before first paint, the fonts of the other pairings as above, the
 * service worker registration that handles its own failure, and the page's structured data.
 */
export const handle: Handle = async ({ ctx, resolve }) => {
  const response = await resolve(ctx);
  if (!response.headers.get('content-type')?.startsWith('text/html')) return response;
  let html = await response.text();
  const preview = /\/preview\/?$/.test(ctx.url.pathname);
  if (preview) html = html.replace(/<html([^>]*)>/, (_m, attrs: string) => `<html${attrs}${PREVIEW_SURFACE}>`);
  // The showcase themes first: Prismora's stylesheet after them, so a chosen surface (glass, say) overrides the surface
  // tokens a showcase theme carries, as the site's order always was.
  const head = `<script>${NO_FLASH}</script><link id="pm-site-themes" rel="stylesheet" href="${SITE_THEMES_PATH}"><link rel="stylesheet" href="${PRISMORA_CSS_HREF}">${shownPairingLinks(html)}<script>${SAVED_FONTS}</script>`;
  // Right after the charset and viewport Fyrqo writes first, before the page's own styles.
  html = html.replace(/(<meta name="viewport"[^>]*>)/, `$1${head}`);
  // The service worker registration, with its rejection handled (see REGISTER_SW).
  html = html.replace(`<script>${FYRQO_REGISTER_SW}</script>`, `<script>${REGISTER_SW}</script>`);
  // Structured data for search engines, in the head (`</` inside JSON would end the script early).
  const meta = response.status === 200 ? metaFor(ctx.url.pathname) : undefined;
  if (meta) html = html.replace('</head>', `<script type="application/ld+json">${JSON.stringify(structuredData(meta)).replace(/</g, '\\u003c')}</script></head>`);
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  return new Response(html, { status: response.status, headers });
};
