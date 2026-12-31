import { invokerOf } from './id-ref';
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

/** Whether the focus is in this element. */
export const holdsFocus = (el: Element): boolean => {
  const root = el.getRootNode();
  return el.contains(root instanceof ShadowRoot ? root.activeElement : document.activeElement);
};

/**
 * Focus an element, also one that takes no focus by itself (a result, a list): with a `tabindex="-1"` that goes when
 * the focus does. `was` is what had the focus: the browser still names it until the next frame, also when it is inside
 * `el` and just went.
 */
export function focusOn(el: HTMLElement, was?: Element | null, options?: FocusOptions): void {
  el.focus(options);
  if (el.hasAttribute('tabindex') || (focused() !== was && el.matches(':focus-within'))) return;
  el.tabIndex = -1;
  const undo = () => el.removeAttribute('tabindex');
  el.addEventListener('blur', undo, { once: true });
  el.focus(options);
  // Hidden or switched off, it takes none: a button would stay out of the Tab order when it is back.
  if (!el.matches(':focus-within')) undo();
}

/** What is drawn in an element, in the order it is drawn: through shadow roots, and in a slot what was given for it. */
const drawnIn = (el: Element): Element[] => {
  const given = el instanceof HTMLSlotElement ? el.assignedElements() : [];
  return given.length ? given : [...(el.shadowRoot ?? el).children];
};
/** What asks for the focus in an element. What is in a layer of its own, which opens later, asks there. */
const asking = (el: Element): HTMLElement[] => drawnIn(el).flatMap((n) => (n.matches('dialog:not([open]), [popover]:not(:popover-open)') ? []
  : [...(n instanceof HTMLElement && n.autofocus ? [n] : []), ...asking(n)]));

/**
 * For what has just opened: the focus goes to the first element in it that has `autofocus` and can take it, as in a
 * native `<dialog>`. The browser looks for one in the same tree alone, and what a page puts into an element is in another
 * than the element's own dialog. True when something asks. An element that is not there yet (its script is still to
 * come, or it has not drawn) gets the focus as soon as it is, unless it has moved on.
 */
export function focusAsked(layer: Element): boolean {
  const all = asking(layer);
  const take = () => all.some((el) => { el.focus(); return el.matches(':focus-within'); });
  if (!all.length || take()) return all.length > 0;
  const was = focused();
  void Promise.all(all.map(async (el) => {
    if (el.matches(':not(:defined)')) await customElements.whenDefined(el.localName);
    if ('updateComplete' in el) await el.updateComplete;
  })).then(() => { if (focused() === was) take(); });
  return true;
}

/** What had the focus when a popover opened. */
const before = new WeakMap<EventTarget, Element | null>();

/**
 * For the `beforetoggle` of a popover: when it closes with the focus in it, the focus goes back to where it was. The
 * browser does this only for the first of the popovers that are open, not for one that was opened in another (a
 * submenu, a menu in a card). In a shadow tree (a menu in a row of the data table) Chrome (seen in 159) does not do it
 * at all, and no browser does when the focus is in a slotted element. A button that Safari gave no focus as it was
 * pressed is the one under the pointer.
 */
export function focusGoesBack({ currentTarget: popover, newState }: Pick<ToggleEvent, 'currentTarget' | 'newState'>): void {
  if (!(popover instanceof HTMLElement)) return;
  let at = focused();
  if (newState === 'open') { before.set(popover, at && at !== document.body ? at : invokerOf(popover, (el) => el.matches(':hover'))); return; }
  while (at && at !== popover) at = parentScope(at);
  const back = before.get(popover);
  before.delete(popover);
  // The button may have gone with its row ("Delete"): the focus stays in the page with another one, if there is one.
  const to = back && !back.isConnected ? invokerOf(popover) : back;
  if (at && to instanceof HTMLElement) to.focus({ preventScroll: true });
}
