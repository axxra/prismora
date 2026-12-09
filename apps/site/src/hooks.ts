import { FONT_PAIRINGS, type FontPairingId, pairingFonts } from '@prismora/fonts';
import { DEFAULT_THEME, noFlashScript } from '@prismora/theme';
import type { Handle } from 'fyrqo/server';
import { OTHER_FONTS_HREF, PRISMORA_CSS_HREF, SITE_THEMES_PATH } from '#lib/generated/assets.ts';
import { FIELD_KEY } from '#lib/hero/field.ts';
import { OTHER_FONTS } from '#lib/other-fonts.ts';
import { structuredData } from '#lib/seo-page.ts';
import { metaFor } from '#lib/seo.ts';

/** Pairings drawn with what the page's own stylesheet has: the default pairing's fonts, or none (system). */
const inPage = pairingFonts('inter');
const OWN = (Object.keys(FONT_PAIRINGS) as FontPairingId[]).filter((id) => pairingFonts(id).every((font) => inPage.includes(font)));

/** The stylesheet with every other pairing's fonts, as a link the page waits for. */
const otherFonts = `<link id="${OTHER_FONTS.id}" rel="stylesheet" href="${OTHER_FONTS_HREF}">`;
/** A page whose markup shows another pairing (the typography docs) has the link in its head. */
const SHOWS_OTHER = new RegExp(` data-font="(?!(?:${OWN.join('|')})")`);
/**
 * Any other page writes the link only for a visitor who saved another pairing (the no-flash script has set
 * `data-font` by then), so that pairing is drawn at first paint. Written while the head is read, the link holds
 * up the first paint like one in the markup, in every browser. Everyone else gets the fonts after the page started.
 */
const savedFonts = `<script>(()=>{var f=document.documentElement.dataset.font;if(f&&!${JSON.stringify(OWN)}.includes(f))document.write('${otherFonts}')})()</script>`;

/** A visitor who stopped the backdrop animation (PrismField) never sees it start. */
const stillField = `;try{if(localStorage.getItem('${FIELD_KEY}')==='still')document.documentElement.dataset.field='still'}catch(e){}`;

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
  // The showcase themes first: Prismora's stylesheet after them, so a chosen surface (glass, say) overrides the surface
  // tokens a showcase theme carries, as the site's order always was.
  const head = `<script>${noFlashScript}${stillField}</script><link id="pm-site-themes" rel="stylesheet" href="${SITE_THEMES_PATH}"><link rel="stylesheet" href="${PRISMORA_CSS_HREF}">${SHOWS_OTHER.test(html) ? otherFonts : savedFonts}`;
  // Right after the charset and viewport Fyrqo writes first, before the page's own styles.
  html = html.replace(/(<meta name="viewport"[^>]*>)/, `$1${head}`);
  // Structured data for search engines, in the head (`</` inside JSON would end the script early).
  const meta = response.status === 200 ? metaFor(ctx.url.pathname) : undefined;
  if (meta) html = html.replace('</head>', `<script type="application/ld+json">${JSON.stringify(structuredData(meta)).replace(/</g, '\\u003c')}</script></head>`);
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  return new Response(html, { status: response.status, headers });
};
