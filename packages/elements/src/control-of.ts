/** Controls in a row keep their own clicks, keys and drags: the row does nothing with them. */
const CONTROL = 'button, a[href], input, select, textarea, label, summary, [contenteditable]:not([contenteditable="false"]), [role="button"], [role="menuitem"]';

/** The control an event came from, between its target and `row`: also one in the shadow tree of a `pm-button` or `pm-switch`. */
export function controlOf(e: Event, row: EventTarget | null): Element | undefined {
  for (const node of e.composedPath()) {
    if (node === row) return undefined;
    if (node instanceof Element && node.matches(CONTROL)) return node;
  }
  return undefined;
}
