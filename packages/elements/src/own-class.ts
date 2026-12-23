import type { Reactions } from './own-children';

/**
 * An element whose styles hang on a class, as those of plain HTML do (`<div class="pm-menu">`): it has the class from
 * the moment it is in the page, and keeps it when the application writes the whole `class` anew, as Solid does, or a
 * script with `className`. The wrapper components write it into the server's HTML too. Call this before the element
 * is defined.
 */
export function ownClass(ctor: typeof HTMLElement & { observedAttributes?: readonly string[] | undefined }, name: string): void {
  const observed = [...(ctor.observedAttributes ?? []), 'class'];
  Object.defineProperty(ctor, 'observedAttributes', { configurable: true, get: () => observed });
  const proto: HTMLElement & Reactions = ctor.prototype;
  const { connectedCallback, attributeChangedCallback } = proto;
  const keep = (el: HTMLElement) => { if (el.isConnected && !el.classList.contains(name)) el.classList.add(name); };
  proto.connectedCallback = function () {
    connectedCallback?.call(this);
    // Last: with an attribute that is observed the browser at once runs what else waits for the element, such as the
    // text that comes back with the page, and that is for an element that is built.
    keep(this);
  };
  proto.attributeChangedCallback = function (attribute, old, value) {
    if (attribute === 'class') keep(this);
    else attributeChangedCallback?.call(this, attribute, old, value);
  };
}
