import type { Reactions } from './own-children';

/**
 * The parameters that other tokens are built from (`--pm-radius` → `--pm-radius-control`…), as a `style` sets them.
 * Those tokens are worked out again on `data-tune` (theme/build.ts, `TUNED_SCOPES`); every other setting is read where
 * it is used. test/theme/tuned.test.ts compares this list with the tokens.
 */
const BUILT_UPON = /--pm-(?:radius(?:-(?:surface|control|chip)-ratio)?|density|spacing|control-height|type-(?:base|ratio)|heading-(?:weight|leading|tracking)|body-(?:leading|tracking)|icon-base|motion-(?:scale|spring)|border-width|ring-(?:width|offset))\s*:/;

/** What an element writes in `data-tune` for itself. What an author wrote there is something else, and stays. */
const OWN = 'style';

/**
 * What `data-tune` becomes on an element with this `style`, as an attribute to write (no value: to remove), or nothing
 * when it is right already.
 */
export function tuneOf(el: Element): [name: string, value: string | undefined] | undefined {
  const tuned = BUILT_UPON.test(el.getAttribute('style') ?? '');
  const now = el.getAttribute('data-tune');
  if (tuned ? now !== null : now !== OWN) return undefined;
  return ['data-tune', tuned ? OWN : undefined];
}

/** A parameter in the `style` of an element reaches every token built from it, on the element and below it. */
export function tuneFromStyle(el: Element): void {
  const [name, value] = tuneOf(el) ?? [];
  if (name) { if (value) el.setAttribute(name, value); else el.removeAttribute(name); }
}

/** Keeps the switch right on an element that is not built on `PmElement`. Call it before the element is defined. */
export function tunable(ctor: typeof HTMLElement & { observedAttributes?: readonly string[] | undefined }): void {
  const observed = [...(ctor.observedAttributes ?? []), 'style'];
  Object.defineProperty(ctor, 'observedAttributes', { configurable: true, get: () => observed });
  const proto: HTMLElement & Reactions = ctor.prototype;
  const own = proto.attributeChangedCallback;
  proto.attributeChangedCallback = function (name, old, value) {
    if (name === 'style') tuneFromStyle(this);
    else own?.call(this, name, old, value);
  };
}
