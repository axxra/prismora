import { noFlashScript, scriptJson } from '@prismora/elements/theme';
import { APPLE_KEYS_SCRIPT, CODE_VARIANTS_KEY } from '@prismora/elements/utils';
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
export const SAVED_FONTS = `(()=>{var f=document.documentElement.dataset.font,h=${scriptJson(PAIRING_FONTS_HREF)}[f];if(h&&!document.getElementById('pm-fonts-'+f))document.write('<link id="pm-fonts-'+f+'" rel="stylesheet" href="'+h+'" data-fyrqo-keep>')})()`;

/** A visitor who stopped the backdrop animation (PrismField) never sees it start. */
const stillField = `;try{if(localStorage.getItem('${FIELD_KEY}')==='still')document.documentElement.dataset.field='still'}catch(e){}`;

/**
 * What else the header is laid out by, known to the browser alone: a saved reading direction (Display settings keeps
 * it under `pm-site-dir`) and an Apple keyboard, whose shortcut key is ⌘ (`data-apple`, see SiteSearch). On `<html>`
 * before the first paint, so the header is not drawn one way and then the other once the page has started.
 */
const direction = `;try{if(localStorage.getItem('pm-site-dir')==='rtl')document.documentElement.dir='rtl'}catch(e){}`;
// Prismora's: `data-apple` on <html>, which shows the ⌘ or the Ctrl of a shortcut written both ways (.pm-key-apple).
const appleKeys = `;${APPLE_KEYS_SCRIPT}`;

/** The no-flash script: the saved mode and theme (and the site's own: a stopped backdrop, the direction) apply before first paint. */
export const NO_FLASH = `${noFlashScript}${stillField}${direction}${appleKeys}`;

/**
 * The changelog, before it has started: a release (or an area of one) chosen in the server's markup is the one the
 * docs menu and the picker name, at once and not when the page's code has arrived. The page's stylesheet shows that
 * release alone (ChangelogPage.css); this marks it, by the same rule as the page (`ownerOf` in
 * #lib/changelog-view.ts: the #hash is a release's id, or starts with it and a dash). It stops once the page has
 * started (`data-live` on the picker) and where there is no picker (another page, later in the visit).
 */
export const EARLY_RELEASE = `(()=>{if(window.pmEarlyRelease)return;window.pmEarlyRelease=1;var m=()=>{var p=document.getElementById('release-pick');if(!p||p.closest('[data-live]'))return;var h=location.hash.slice(1),o;try{h=decodeURIComponent(h)}catch(e){}for(var x of p.options)if(!o&&(h===x.value||h.startsWith(x.value+'-')))o=x.value;o=o||p.options[0].value;p.value=o;for(var a of document.querySelectorAll('#doc-menu [aria-label="Releases"]>*>a'))a.getAttribute('href')==='#'+o?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current')};addEventListener('popstate',m);addEventListener('hashchange',m);addEventListener('DOMContentLoaded',m)})()`;

// The home page only. Adopt the old standalone package picker preference once.
export const EARLY_INSTALL = `(()=>{try{var k='${CODE_VARIANTS_KEY}',c=JSON.parse(localStorage.getItem(k)||'{}'),m=c.install||localStorage.getItem('pm-site-pm');if(typeof m!=='string'||!/^(npm|pnpm|yarn|bun)$/.test(m))return;if(!c.install){c.install=m;localStorage.setItem(k,JSON.stringify(c))}if(m!=='npm')document.documentElement.dataset.manager=m}catch(e){}})()`;

/** The bodies of the scripts above, for their hashes. */
export const INLINE_SCRIPTS = [NO_FLASH, SAVED_FONTS, EARLY_RELEASE, EARLY_INSTALL];
