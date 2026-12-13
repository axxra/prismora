/** An Apple device, where the main shortcut key is ⌘ and not Ctrl. False on a server. */
export const isMac = (): boolean => typeof navigator !== 'undefined' && /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);
