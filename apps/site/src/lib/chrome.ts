import { navigating, page } from '#lib/app-state.ts';
import { deep } from '#lib/reactive.ts';

/**
 * How the site chrome is laid out now, shared by the root layout and the sidebars. The root layout keeps it up to
 * date; until it has run (and on the server) it describes a wide screen in web mode.
 */
export const chrome = deep({
  /** Wide enough for the main nav as a row in the app bar (60rem and up). */
  wide: true,
  /** Wide enough for the docs and component sidebars beside the page (52rem and up). */
  sidebar: true,
  /** Wide enough for the on-this-page list in its own column (80rem and up); narrower, the docs menu holds it. */
  toc: true,
  /** The visitor chose the native-style phone layout (tab bar, bottom sheets). */
  native: false,
});

/**
 * The page the navs mark as current: the one being opened while the next page loads, so a tab or link lights up
 * the moment it is chosen (and the one left is let go at once) instead of when the new page arrives.
 */
export function shownPath(): string {
  return (navigating.to?.url.pathname ?? page.url.pathname).replace(/(.)\/$/, '$1');
}

/**
 * Whether the page was drawn in the native-style phone layout: `mobile` on `<html>`, where the no-flash script puts
 * a saved choice before the first paint (`mobile="false"`: the visitor chose the web layout). In the browser only.
 */
export function drawnNative(): boolean {
  const mobile = document.documentElement.getAttribute('mobile');
  return mobile !== null && !['false', 'off', 'web'].includes(mobile);
}
