/** Follow the inheritance path through slots and shadow hosts, including live slot changes. */
export function watchAncestors(el: Element, visit: (node: Element) => void, clear: VoidFunction, update: VoidFunction) {
  let slots: AbortController | undefined;
  const stop = () => {
    clear();
    slots?.abort();
    slots = undefined;
  };
  const connect = () => {
    for (let next: Element | null = el; next;) {
      const node: Element = next;
      visit(node);
      // A slot can change without a disconnect. Watch the shadow root until assignment.
      const slot = node.assignedSlot;
      (slot ?? node.parentElement?.shadowRoot)?.addEventListener('slotchange', () => {
        if (slot === node.assignedSlot) return;
        stop();
        connect();
        update();
      }, { signal: (slots ??= new AbortController()).signal });
      const parent = node.parentNode;
      next = slot ?? (parent instanceof ShadowRoot ? parent.host : node.parentElement);
    }
  };
  connect();
  return stop;
}
