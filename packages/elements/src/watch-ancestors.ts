/** Follow the inheritance path through slots and shadow hosts, including live slot changes. */
export function watchAncestors(el: Element, visit: (node: Element) => void, clear: VoidFunction, update: VoidFunction) {
  let slots: AbortController | undefined;
  const stop = () => {
    clear();
    slots?.abort();
    slots = undefined;
  };
  const connect = () => {
    for (let node: Element | null = el; node;) {
      visit(node);
      // Reassignment can change the CSS inheritance path without disconnecting
      // the element. When the slot is still being drawn, watch the shadow root.
      const child: Element = node;
      const slot: HTMLSlotElement | null = child.assignedSlot;
      const target = slot ?? child.parentElement?.shadowRoot;
      if (target) {
        const changed = () => {
          if (slot === child.assignedSlot) return;
          stop();
          connect();
          update();
        };
        slots ??= new AbortController();
        target.addEventListener('slotchange', changed, { signal: slots.signal });
      }
      const parent: ParentNode | null = node.parentNode;
      node = slot ?? (parent instanceof ShadowRoot ? parent.host : node.parentElement);
    }
  };
  connect();
  return stop;
}
