/**
 * The fonts of the pairings beyond the default one (Display settings, the typography docs). Their @font-face rules
 * are a stylesheet of their own, so a page does not wait for rules that nearly no visit uses. A page that needs
 * them for its first paint has the link in its head (hooks.server.ts); every other page adds it once it started.
 */
import href from '@prismora/fonts/all.css?url';

export const OTHER_FONTS = { id: 'pm-fonts', href };

/** Add the stylesheet unless the page came with it. Settles when it is in, or cannot be had. */
export function loadOtherFonts(): Promise<unknown> {
  // A link in the served head was loaded before any script of the page ran.
  if (document.getElementById(OTHER_FONTS.id)) return Promise.resolve();
  const link = Object.assign(document.createElement('link'), { id: OTHER_FONTS.id, rel: 'stylesheet', href: OTHER_FONTS.href });
  return new Promise((done) => {
    link.addEventListener('load', done, { once: true });
    link.addEventListener('error', done, { once: true });
    document.head.append(link);
  });
}
