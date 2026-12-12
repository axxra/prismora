import { noFlashScript } from '@prismora/elements/theme';
import { PAIRING_FONTS_HREF } from '#lib/generated/assets.ts';
import { FIELD_KEY } from '#lib/hero/field.ts';
import { pairingFontsLink } from '#lib/other-fonts.ts';

/**
 * The inline scripts src/hooks.ts writes into every page. They are the same on every page, so fyrqo.config.ts lists
 * their hashes in the Content Security Policy (Fyrqo hashes its own inline scripts and those in `app.head`).
 */

/** JSON for a literal inside an inline <script>: `<`, `>` and the line separators escaped, so no value can end the script. */
const scriptJson = (value: unknown) => JSON.stringify(value).replace(/[<>\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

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
const appleKeys = `;if(/Mac|iPhone|iPad/.test(navigator.platform))document.documentElement.dataset.apple=''`;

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

/** The bodies of the scripts above, for their hashes. */
export const INLINE_SCRIPTS = [NO_FLASH, SAVED_FONTS, EARLY_RELEASE];
