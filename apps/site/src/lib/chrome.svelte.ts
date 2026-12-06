import { navigating, page } from '$app/state';

/**
 * How the site chrome is laid out now, shared by the root layout and the sidebars. The root layout keeps it up to
 * date; until it has run (and on the server) it describes a wide screen in web mode.
 */
export const chrome = $state({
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
 * Classes and attributes for a sidebar that becomes a panel on narrow screens: beside the page it is a plain nav;
 * narrower, Prismora's app sidebar opened as a drawer (class="pm-app-side") on the web, or a bottom sheet
 * (data-sheet) in native mode.
 */
export function sidebarPanel(): { side: boolean; sheet: boolean } {
  if (chrome.sidebar) return { side: false, sheet: false };
  return { side: !chrome.native, sheet: chrome.native };
}

/**
 * The page the navs mark as current: the one being opened while the next page loads, so a tab or link lights up
 * the moment it is chosen (and the one left is let go at once) instead of when the new page arrives.
 */
export function shownPath(): string {
  return (navigating.to?.url.pathname ?? page.url.pathname).replace(/(.)\/$/, '$1');
}
