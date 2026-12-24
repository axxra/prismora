import { parentScope } from './locale';

/**
 * What has the focus, in shadow trees too, to give it back later. `document.activeElement` names only the outermost
 * element, and one that is not a control itself (a data table, a kanban) cannot take the focus back.
 */
export function focused(): Element | null {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el;
}

/** What had the focus when a popover opened. */
const before = new WeakMap<EventTarget, Element | null>();

/**
 * For the `beforetoggle` of a popover that can be in a shadow tree (a menu in a row of the data table): when it closes
 * with the focus in it, the focus goes back to where it was. The browser does this in the page's own tree. In a shadow
 * tree Chrome (seen in 159) does not, and no browser does when the focus is in a slotted element.
 */
export function focusGoesBack({ currentTarget: popover, newState }: ToggleEvent): void {
  if (!(popover instanceof HTMLElement) || !(popover.getRootNode() instanceof ShadowRoot)) return;
  let at = focused();
  if (newState === 'open') { before.set(popover, at); return; }
  while (at && at !== popover) at = parentScope(at);
  const back = before.get(popover);
  before.delete(popover);
  if (at && back instanceof HTMLElement) back.focus({ preventScroll: true });
}
