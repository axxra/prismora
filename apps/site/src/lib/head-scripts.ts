import { FONT_PAIRINGS, type FontPairingId, pairingFonts } from '@prismora/fonts';
import { noFlashScript } from '@prismora/theme';
import { OTHER_FONTS_HREF } from '#lib/generated/assets.ts';
import { FIELD_KEY } from '#lib/hero/field.ts';
import { OTHER_FONTS } from '#lib/other-fonts.ts';

/**
 * The inline scripts src/hooks.ts writes into every page. They are the same on every page, so fyrqo.config.ts lists
 * their hashes in the Content Security Policy (Fyrqo hashes its own inline scripts and those in `app.head`).
 */

/** Pairings drawn with what the page's own stylesheet has: the default pairing's fonts, or none (system). */
const inPage = pairingFonts('inter');
export const OWN = (Object.keys(FONT_PAIRINGS) as FontPairingId[]).filter((id) => pairingFonts(id).every((font) => inPage.includes(font)));

/** The stylesheet with every other pairing's fonts, as a link the page waits for. */
export const otherFonts = `<link id="${OTHER_FONTS.id}" rel="stylesheet" href="${OTHER_FONTS_HREF}">`;
/** A page whose markup shows another pairing (the typography docs) has the link in its head. */
export const SHOWS_OTHER = new RegExp(` data-font="(?!(?:${OWN.join('|')})")`);
/**
 * Any other page writes the link only for a visitor who saved another pairing (the no-flash script has set
 * `data-font` by then), so that pairing is drawn at first paint. Written while the head is read, the link holds
 * up the first paint like one in the markup, in every browser. Everyone else gets the fonts after the page started.
 */
export const SAVED_FONTS = `(()=>{var f=document.documentElement.dataset.font;if(f&&!${JSON.stringify(OWN)}.includes(f))document.write('${otherFonts}')})()`;

/** A visitor who stopped the backdrop animation (PrismField) never sees it start. */
const stillField = `;try{if(localStorage.getItem('${FIELD_KEY}')==='still')document.documentElement.dataset.field='still'}catch(e){}`;

/** The no-flash script: the saved mode and theme (and a stopped backdrop) apply before first paint. */
export const NO_FLASH = `${noFlashScript}${stillField}`;

/** Both scripts' bodies, for their hashes. */
export const INLINE_SCRIPTS = [NO_FLASH, SAVED_FONTS];
