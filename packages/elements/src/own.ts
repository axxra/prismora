/**
 * What belongs to an element itself, for its wrappers in React, Vue and Svelte: its events among those that pass
 * through it, and its properties among those that every element has. Nothing is imported here: a server loads it too.
 */

/** Element, event and part: what a part fires and the element documents. A choice in a submenu, a branch of a tree to fill. */
const BY_PART = /^pm-(menu pm-select pm-menu|tree pm-load pm-tree-item)$/;

/** Every `pm-*` event bubbles: a field in a tab passes its `pm-change` to the tabs. A wrapper's handler is for the element's own. */
export const ownEvent = (e: Event, el: EventTarget | null = e.currentTarget): boolean =>
  e.target === el || (e.target instanceof Element && el instanceof Element && BY_PART.test(`${el.localName} ${e.type} ${e.target.localName}`));

/**
 * Whether an element has a value of its own for this property, to start with and to go back to. What every element has
 * (`title`, `tabIndex`) follows its attribute: a value written there would stay as one (`tabindex="-1"`).
 */
export const ownProperty = (name: string): boolean => ![HTMLElement, Element].some((all) => Object.hasOwn(all.prototype, name));

/** A list of texts or numbers, by what is in it: an app often writes one anew with each render (`values={topics ?? []}`). */
const listed = (value: unknown): string | undefined => {
  const list: unknown[] | undefined = value instanceof Set ? [...value] : Array.isArray(value) ? value : undefined;
  return list?.every((v) => typeof v === 'string' || typeof v === 'number') ? JSON.stringify(list) : undefined;
};
/** Whether two values of a prop say the same. */
export const same = (a: unknown, b: unknown): boolean => Object.is(a, b) || (listed(a) ?? 0) === listed(b);
