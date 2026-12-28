/**
 * What belongs to an element itself, for its wrappers in React, Vue and Svelte: its events among those that pass
 * through it, and its properties among those that every element has. Only types are imported here: a server loads it too.
 */

import type { EventDetail } from './base';
import type { Row } from './table-core';

/**
 * The row that a table takes for the rows of an app: the same fields, so a row type written as an `interface` fits too (it
 * has no index signature, and is no plain record as it stands). Without a row type (`object`) a row is a plain record.
 */
export type RowOf<R extends object> = unknown extends R ? AnyRow : object extends R ? Row : { [K in keyof R]: R[K] };
/**
 * Any row, where a table's type can have no parameter: the tags of Solid and the plain components of Vue. Columns written
 * for a row of the app (`TableColumn<Order>[]`) fit no other type, neither `unknown` nor a plain record: their callbacks take a
 * row and their header gets the column.
 */
// biome-ignore lint/suspicious/noExplicitAny: the reason is above.
export type AnyRow = any;

/** An event as a listener on the element `E` gets it: `currentTarget` is that element, with its own typed properties. */
export type EventOn<E extends EventTarget, K extends string> = CustomEvent<EventDetail<E, K>> & { readonly currentTarget: E };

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
