import { DEFAULT_THEME } from '@prismora/elements/theme';
import type { Handle } from 'fyrqo/server';
import { PREVIEW_CSS_HREF, PRISMORA_CSS_HREF, SHELL_CSS_HREF, SITE_THEMES_PATH } from '#lib/generated/assets.ts';
import { EARLY_INSTALL, EARLY_RELEASE, NO_FLASH, SAVED_FONTS, shownPairingLinks } from '#lib/head-scripts.ts';
import { structuredData } from '#lib/seo-page.ts';
import { metaFor } from '#lib/seo.ts';

/**
 * A preview alone (`/…/preview`: a template or a component's demo, as the thumbnails and the component tests open
 * it) is drawn on the surface a new app starts with, not on the site's own default.
 */
const PREVIEW_SURFACE = ` data-surface="${DEFAULT_THEME.surface}"`;

/**
 * Every page: Prismora's stylesheet and the showcase themes (linked, both named by their content), the no-flash
 * script so the saved mode and theme apply before first paint, the fonts of the other pairings as above, and the
 * page's structured data.
 */
export const handle: Handle = async ({ ctx, resolve }) => {
  const response = await resolve(ctx);
  if (!response.headers.get('content-type')?.startsWith('text/html')) return response;
  let html = await response.text();
  const preview = /\/preview\/?$/.test(ctx.url.pathname);
  if (preview) html = html.replace(/<html([^>]*)>/, (_m, attrs: string) => `<html${attrs}${PREVIEW_SURFACE}>`);
  // The theme sheet establishes the layer order before the component styles.
  // A page-specific preference must be known before its controls are painted.
  const path = ctx.url.pathname.replace(/\/$/, '');
  const script = path === '/docs/changelog' ? EARLY_RELEASE : path === '' ? EARLY_INSTALL : '';
  const early = script ? `<script>${script}</script>` : '';
  // The client router stages the destination stylesheets before swapping pages.
  const styles = ['', '/docs', '/generator'].includes(path) ? SHELL_CSS_HREF : PRISMORA_CSS_HREF;
  const generator = path === '/generator' ? `<link rel="stylesheet" href="${PREVIEW_CSS_HREF}">` : '';
  // Finish synchronous setup before the first stylesheet. A script between
  // blocking sheets stalls the HTML parser until the preceding CSS arrives.
  const head = `<script>${NO_FLASH}</script><script>${SAVED_FONTS}</script>${early}<link id="pm-site-themes" rel="stylesheet" href="${SITE_THEMES_PATH}"><link rel="stylesheet" href="${styles}">${generator}${shownPairingLinks(html)}`;
  // Right after the charset and viewport Fyrqo writes first, before the page's own styles.
  html = html.replace(/(<meta name="viewport"[^>]*>)/, `$1${head}`);
  // Structured data for search engines, in the head (`</` inside JSON would end the script early).
  const meta = response.status === 200 ? metaFor(ctx.url.pathname) : undefined;
  if (meta) html = html.replace('</head>', `<script type="application/ld+json">${JSON.stringify(structuredData(meta)).replace(/</g, '\\u003c')}</script></head>`);
  // A host may rewrite what looks like an email address in a page it serves. Cloudflare's email obfuscation does, on
  // by default: "@prismora/elements@0.8.0" in the CDN and versioning docs, the sample people of the templates and
  // the placeholder of the input's demo each became a link that a script of Cloudflare's decodes, and that script is
  // put before Fyrqo's own. Nothing here is an address to hide, so the whole body is opted out, where the pages are
  // built and not page by page: Cloudflare leaves alone what is between these two comments.
  // https://developers.cloudflare.com/waf/tools/scrape-shield/email-address-obfuscation/
  html = html.replace(/<body([^>]*)>/, (_m, attrs: string) => `<body${attrs}><!--email_off-->`);
  const end = html.lastIndexOf('</body>');
  if (end >= 0) html = `${html.slice(0, end)}<!--/email_off-->${html.slice(end)}`;
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  return new Response(html, { status: response.status, headers });
};
