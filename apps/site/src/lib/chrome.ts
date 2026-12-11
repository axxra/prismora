import { navigating, page } from '#lib/app-state.ts';
import { deep, started } from '#lib/reactive.ts';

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
 * `chrome` for an island's markup: a wide screen in web mode until the island is on the page (what the server drew,
 * and what the island draws first to take that markup over), the window's from then on. An island that reads
 * `chrome.toc` in its markup directly is drawn a second time on every screen narrower than the server assumed,
 * whenever the header has measured the window before the island's code arrives.
 */
export function fitted(): Readonly<typeof chrome> {
  const on = started();
  return {
    get wide() { return !on() || chrome.wide; },
    get sidebar() { return !on() || chrome.sidebar; },
    get toc() { return !on() || chrome.toc; },
    get native() { return on() && chrome.native; },
  };
}

/** A path as the navs compare it: without the slash a folder's address ends with. */
export const pathOf = (url: URL): string => url.pathname.replace(/(.)\/$/, '$1');

/**
 * The page the navs mark as current: the one being opened while the next page loads, so a tab or link lights up
 * the moment it is chosen (and the one left is let go at once) instead of when the new page arrives.
 */
export function shownPath(): string {
  return pathOf(navigating.to?.url ?? page.url);
}

/**
 * Whether the page was drawn in the native-style phone layout: `mobile` on `<html>`, where the no-flash script puts
 * a saved choice before the first paint (`mobile="false"`: the visitor chose the web layout). In the browser only.
 */
export function drawnNative(): boolean {
  const mobile = document.documentElement.getAttribute('mobile');
  return mobile !== null && !['false', 'off', 'web'].includes(mobile);
}
