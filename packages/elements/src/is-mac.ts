/** An Apple device, where the main shortcut key is ⌘ and not Ctrl. False on a server. */
export const isMac = (): boolean => typeof navigator !== 'undefined' && /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);

/**
 * The same rule as an inline script for the page's head: it puts `data-apple` on `<html>` before the first paint, and
 * the shortcut written both ways (`<kbd><span class="pm-key-apple">⌘</span><span class="pm-key-other">Ctrl</span> K</kbd>`)
 * shows the one this keyboard has from the start: nothing changes, or moves, once the page's script has run.
 */
export const APPLE_KEYS_SCRIPT = `if(/mac|iphone|ipad|ipod/i.test(navigator.platform||navigator.userAgent))document.documentElement.dataset.apple=''`;
