/**
 * Language tags that reach `Intl`. A `locale` attribute or a `lang` somewhere up the page is text someone typed:
 * `Intl` throws on one it cannot read, and a component must not stop drawing because of it.
 */

/** The first of these tags the browser accepts, in its canonical form; `undefined` (the browser's own) when none is. */
export function localeOf(...tags: (string | null | undefined)[]): string | undefined {
  for (const tag of tags) {
    if (!tag) continue;
    try { return Intl.getCanonicalLocales(tag)[0]; } catch { /* not a language tag: the next one */ }
  }
  return undefined;
}

/**
 * What the browser defines on an element, for code that walks through elements of the page. A form has its fields as
 * properties under their names, and these come before its own: in a form with a field called `parentNode`,
 * `form.parentNode` is that field, and a walk up the page would turn round there for ever.
 */
export const builtIn = <K extends keyof Element>(el: Element, key: K) => Reflect.get(typeof Element === 'undefined' ? el : Element.prototype, key, el);

/** Inheritance follows assigned slots and shadow hosts. */
export function parentScope(el: Element): Element | null {
  const parent = builtIn(el, 'parentNode');
  return builtIn(el, 'assignedSlot') ?? (typeof ShadowRoot !== 'undefined' && parent instanceof ShadowRoot ? parent.host : builtIn(el, 'parentElement'));
}

/** The first valid locale on the element, its ancestors, the owner document or the browser. */
export function elementLocale(el: Element, own?: string | null): string | undefined {
  let tag = localeOf(own);
  for (let current: Element | null = el; !tag && current; current = parentScope(current)) tag = localeOf(builtIn(current, 'getAttribute').call(current, 'lang'));
  return tag ?? localeOf(el.ownerDocument?.documentElement.lang, globalThis.navigator?.language);
}
