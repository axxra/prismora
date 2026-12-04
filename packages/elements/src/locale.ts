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

/** The language of an element: its own `locale`, the nearest `lang`, the page's, the browser's. */
export const elementLocale = (el: Element, own?: string | null): string | undefined =>
  localeOf(own, el.closest('[lang]')?.getAttribute('lang'), document.documentElement.lang, navigator.language);
