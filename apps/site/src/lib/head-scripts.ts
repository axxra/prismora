import { noFlashScript } from '@prismora/theme';
import { PAIRING_FONTS_HREF } from '#lib/generated/assets.ts';
import { FIELD_KEY } from '#lib/hero/field.ts';
import { pairingFontsLink } from '#lib/other-fonts.ts';

/**
 * The inline scripts src/hooks.ts writes into every page. They are the same on every page, so fyrqo.config.ts lists
 * their hashes in the Content Security Policy (Fyrqo hashes its own inline scripts and those in `app.head`).
 */

/** The pairings a page's markup shows (`data-font="…"`, the typography docs), as links its first paint waits for. */
export function shownPairingLinks(html: string): string {
  const ids = new Set([...html.matchAll(/ data-font="([a-z0-9-]+)"/g)].map((m) => m[1] ?? ''));
  return [...ids].map((id) => pairingFontsLink(id)).join('');
}
/**
 * The saved pairing's fonts (the no-flash script has set `data-font` by then), so it is drawn at first paint.
 * Written while the head is read, the link holds up the first paint like one in the markup, in every browser.
 * Only that pairing: the default pairing's fonts are in the page's stylesheet, and the others load when shown.
 */
export const SAVED_FONTS = `(()=>{var f=document.documentElement.dataset.font,h=${JSON.stringify(PAIRING_FONTS_HREF)}[f];if(h&&!document.getElementById('pm-fonts-'+f))document.write('<link id="pm-fonts-'+f+'" rel="stylesheet" href="'+h+'" data-fyrqo-keep>')})()`;

/** A visitor who stopped the backdrop animation (PrismField) never sees it start. */
const stillField = `;try{if(localStorage.getItem('${FIELD_KEY}')==='still')document.documentElement.dataset.field='still'}catch(e){}`;

/** The no-flash script: the saved mode and theme (and a stopped backdrop) apply before first paint. */
export const NO_FLASH = `${noFlashScript}${stillField}`;

/** The service worker registration Fyrqo writes for `pwa` (0.3): its promise is left unhandled. */
export const FYRQO_REGISTER_SW = `if("serviceWorker"in navigator)addEventListener("load",()=>navigator.serviceWorker.register("/sw.js",{scope:"/"}))`;
/**
 * The same registration with its rejection handled, which hooks.ts writes in place of Fyrqo's. Firefox rejects
 * `register()` with an InvalidStateError when the page is left before the registration settles (a quick click on to
 * the next page), and, the page being gone, logs it as an uncaught error. A worker that is not registered only means
 * the site does not work offline yet; the next page registers it. Fyrqo 0.7.1 catches it in its own script: when the
 * site moves to it, delete this swap (hooks.ts), FYRQO_REGISTER_SW and REGISTER_SW.
 */
export const REGISTER_SW = `if("serviceWorker"in navigator)addEventListener("load",()=>navigator.serviceWorker.register("/sw.js",{scope:"/"}).catch((e)=>console.warn("Service worker not registered:",e)))`;

/** The bodies of the scripts above, for their hashes. */
export const INLINE_SCRIPTS = [NO_FLASH, SAVED_FONTS, REGISTER_SW];
