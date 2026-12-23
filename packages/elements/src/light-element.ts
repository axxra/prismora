// Keep the native element path independent of the template renderer and shadow styles.
import { attributeProperties } from './attribute-properties';
import type { EventListeners } from './base';
import { watchInputModality } from './input-modality';
import { tunable } from './tuned';

export type { ContextProps } from './base';
export { defineElement } from './register';
export { nextId } from './id';

/**
 * `HTMLElement` that is safe to extend during SSR (Node/Bun have no DOM). Classes are only
 * *declared* on the server; `define()` registers them in the browser.
 */
const NativeElement = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

/**
 * A light-DOM element that fires the events of map `E` (`class PmMenu extends SafeHTMLElement<PmMenuEvents>`): its
 * listeners are typed by the map. Type only: the class is the same for every `E`.
 */
export interface SafeHTMLElement<E extends object = Record<never, never>> {
  addEventListener: EventListeners<this, E>['add'];
  removeEventListener: EventListeners<this, E>['remove'];
}
// biome-ignore lint/correctness/noUnusedVariables: E types the listeners, in the interface of the same name above.
export class SafeHTMLElement<E extends object = Record<never, never>> extends NativeElement {
  constructor() {
    super();
    watchInputModality();
    // A framework may have set properties before the element was defined (elements loaded in a later chunk, or
    // hydration). Those sit on the instance and hide the accessors: hand them to the accessors once the class is
    // ready. (Elements built on Lit get the same from Lit.)
    const early = Object.keys(this);
    if (early.length) queueMicrotask(() => {
      const self = this as unknown as Record<string, unknown>;
      for (const key of early) {
        const value = self[key];
        delete self[key];
        try { self[key] = value; } catch { /* the class only reads this one */ }
      }
    });
  }
}

/** Attributes that establish inherited token context; mirrored to `data-*` on the host. */
export const CONTEXT_ATTRS = ['tone', 'surface', 'radius', 'density', 'motion', 'elevation'] as const;
export type ContextAttr = (typeof CONTEXT_ATTRS)[number];

/** Write a context value to its `data-*` twin on the host, which the theme CSS keys on; no value removes it. */
export function mirrorContext(host: Element, key: ContextAttr, value: unknown): void {
  const attr = `data-${key}`;
  const next = value == null || value === '' ? null : String(value);
  if (host.getAttribute(attr) === next) return;
  if (next === null) host.removeAttribute(attr); else host.setAttribute(attr, next);
}

/**
 * Give an element that is not built on `PmElement` (the light-DOM ones: `pm-popover`, `pm-menu`, `pm-app`…) the same
 * per-instance theme attributes: `tone`, `surface`, `radius`, `density`, `motion` and `elevation`, as attributes and
 * properties, each mirrored to `data-*` on the element, and the same parameters in its `style`. Call it before the
 * element is defined, and declare the types with `export interface PmX extends ContextProps {}`.
 */
export function contextAttributes(ctor: typeof SafeHTMLElement, keys: readonly ContextAttr[] = CONTEXT_ATTRS): void {
  attributeProperties(ctor, Object.fromEntries(keys.map((k) => [k, String])));
  const statics = ctor as unknown as { observedAttributes?: readonly string[] | undefined };
  const observed = [...(statics.observedAttributes ?? []), ...keys];
  Object.defineProperty(ctor, 'observedAttributes', { configurable: true, get: () => observed });
  const proto = ctor.prototype as HTMLElement & { attributeChangedCallback?(name: string, old: string | null, value: string | null): void };
  const own = proto.attributeChangedCallback;
  proto.attributeChangedCallback = function (this: HTMLElement, name: string, old: string | null, value: string | null) {
    if ((keys as readonly string[]).includes(name)) mirrorContext(this, name as ContextAttr, value);
    else own?.call(this, name, old, value);
  };
  tunable(ctor);
}
