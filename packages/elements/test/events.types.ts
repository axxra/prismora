/**
 * Type tests for the listeners of an element (checked by `bun run typecheck`, never run). An element's event map
 * types `addEventListener` and `removeEventListener`: an app reads `e.detail` without a cast. Each `@ts-expect-error`
 * is a mistake the map now catches; before, every one of these listeners got a plain `Event`.
 */
import type { PmMenu, PmRating, PmSegmented, PmTabs } from '../src/index';

declare const segmented: PmSegmented;
declare const rating: PmRating;
declare const tabs: PmTabs;
declare const menu: PmMenu;

/** The detail of the element's own event, by its name. */
export function typed(): void {
  segmented.addEventListener('pm-change', (e) => e.detail.value.toUpperCase());
  rating.addEventListener('pm-change', (e) => e.detail.value.toFixed(1));
  tabs.addEventListener('pm-change', (e) => e.detail.index.toFixed());
  // A light-DOM element (no Lit) with an event map.
  menu.addEventListener('pm-select', (e) => e.detail.item.focus());
  // `this` is the element.
  segmented.addEventListener('pm-change', function (e) { return this.value === e.detail.value; });
  // The same listener goes in and out.
  const onChange = (e: CustomEvent<{ value: number }>) => e.detail.value;
  rating.addEventListener('pm-change', onChange, { once: true });
  rating.removeEventListener('pm-change', onChange);
}

/** The DOM's own overloads still work: its events, any other name, a listener object, a listener that takes Event. */
export function dom(): void {
  segmented.addEventListener('click', (e) => e.clientX);
  segmented.addEventListener('keydown', (e) => e.key, { capture: true });
  menu.addEventListener('focusout', (e) => e.relatedTarget);
  segmented.addEventListener('pm-something-else', (e) => e.type);
  segmented.addEventListener('pm-change', { handleEvent: (e) => e.type });
  segmented.addEventListener('pm-change', (e: Event) => e.type);
  const el: HTMLElement = segmented;
  el.addEventListener('click', (e) => e.button);
}

/** What the map now catches. */
export function caught(): void {
  // @ts-expect-error Property 'values' does not exist on type '{ value: string; }'
  segmented.addEventListener('pm-change', (e) => e.detail.values);
  // @ts-expect-error The value of a rating is a number
  rating.addEventListener('pm-change', (e) => e.detail.value.toUpperCase());
  // @ts-expect-error Property 'value' does not exist on type '{ item: HTMLElement; checked?: boolean; }'
  menu.addEventListener('pm-select', (e) => e.detail.value);
}
