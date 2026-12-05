import type { Handle } from '@sveltejs/kit/hooks';
import { FONT_PAIRINGS, pairingFonts, type FontPairingId } from '@prismora/fonts';
import { DEFAULT_THEME, noFlashScript } from '@prismora/theme';
import { OTHER_FONTS } from '#lib/other-fonts.ts';
import { FIELD_KEY } from '#lib/hero/field.ts';

/** Pairings drawn with what the page's own stylesheet has: the default pairing's fonts, or none (system). */
const inPage = pairingFonts('inter');
const OWN = (Object.keys(FONT_PAIRINGS) as FontPairingId[]).filter((id) => pairingFonts(id).every((font) => inPage.includes(font)));

/** The stylesheet with every other pairing's fonts, as a link the page waits for. */
const otherFonts = `<link id="${OTHER_FONTS.id}" rel="stylesheet" href="${OTHER_FONTS.href}">`;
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

/** The latin part of Inter: nearly every page draws its first text with it (the name carries the build's hash). */
const TEXT_FONT = /\/inter-latin-wght-normal\.[\w-]+\.woff2$/;

/**
 * A preview alone (`/…/preview`: a template or a component's demo, as the thumbnails and the component tests open
 * it) is drawn on the surface a new app starts with, not on the site's own default. Its address (`?surface=`), the
 * frame around it or a visitor's saved choice name another.
 */
const PAGE_ROOT = '<html lang="en"';
const PREVIEW_ROOT = `${PAGE_ROOT} data-surface="${DEFAULT_THEME.surface}"`;

/**
 * Inline the no-flash theme script so the saved mode/theme applies before first paint, decide how the page gets
 * the other pairings' fonts, and ask for the text font in the page itself, so the browser does not have to read
 * the stylesheet first to find it.
 */
export const handle: Handle = ({ event, resolve }) => resolve(event, {
  transformPageChunk: ({ html }) => (event.route.id?.endsWith('/preview') ? html.replace(PAGE_ROOT, PREVIEW_ROOT) : html).replace('%pm.noflash%', noFlashScript + stillField).replace('%pm.fonts%', () => SHOWS_OTHER.test(html) ? otherFonts : savedFonts),
  preload: ({ type, path }) => type === 'js' || type === 'css' || type === 'font' && TEXT_FONT.test(path)
});
