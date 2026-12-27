/**
 * The fonts of the pairings beyond the default one (Display settings, the typography docs, demos). Each pairing's
 * @font-face rules are a stylesheet of their own (scripts/assets.ts), loaded only once something on the page uses that
 * pairing; the browser then fetches only the font files the text needs.
 */
import { PAIRING_FONTS_HREF } from '#lib/generated/assets.ts';

const linkId = (id: string) => `pm-fonts-${id}`;

/**
 * A pairing's stylesheet as a `<link>` for a served head; empty for the default and system pairings. Kept across
 * client navigations (`data-fyrqo-keep`): the visitor's pairing must not fall back to the default on the next page.
 */
export function pairingFontsLink(id: string): string {
  const href = PAIRING_FONTS_HREF[id];
  return href ? `<link id="${linkId(id)}" rel="stylesheet" href="${href}" data-fyrqo-keep>` : '';
}

const loading = new Map<string, Promise<unknown>>();
/** Add a pairing's stylesheet unless the page has it. Settles when it is in, or cannot be had. */
export function loadPairingFonts(id: string): Promise<unknown> {
  const href = PAIRING_FONTS_HREF[id];
  // A link in the served head (or one written by the head script) was loaded before any script of the page ran.
  if (!href || document.getElementById(linkId(id))) return Promise.resolve();
  let done = loading.get(id);
  if (!done) {
    const link = Object.assign(document.createElement('link'), { id: linkId(id), rel: 'stylesheet', href });
    // Fyrqo's router drops head elements the next page does not have; fonts in use stay for the visit.
    link.setAttribute('data-fyrqo-keep', '');
    done = new Promise((settle) => {
      link.addEventListener('load', settle, { once: true });
      link.addEventListener('error', settle, { once: true });
    });
    loading.set(id, done);
    document.head.append(link);
  }
  return done;
}

let observer: MutationObserver | undefined;

/** Load each pairing the page uses: every `data-font` there now (settles when they are in) and every one set later. */
export function watchPairingFonts(): Promise<unknown> {
  const used = (root: ParentNode) =>
    [...root.querySelectorAll<HTMLElement>('[data-font]')].map((el) => el.dataset.font ?? '');
  observer ??= new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'attributes') { if (r.target instanceof HTMLElement) void loadPairingFonts(r.target.dataset.font ?? ''); }
      else for (const node of r.addedNodes) if (node instanceof HTMLElement) for (const id of [node.dataset.font ?? '', ...used(node)]) void loadPairingFonts(id);
    }
  });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-font'], childList: true, subtree: true });
  const now = [document.documentElement.dataset.font ?? '', ...used(document)];
  return Promise.all([...new Set(now)].map(loadPairingFonts));
}
