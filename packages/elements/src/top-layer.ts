import { onAddress, PATIENCE } from './address';
import { modalAround } from './announce';
import { composing } from './composing';
import { focused } from './focused';
import { watchInputModality } from './input-modality';
import { builtIn, parentScope } from './locale';
import { shared } from './shared';

/**
 * The modal dialogs of elements in the order they opened (with those of the page that were there before one of them), who
 * wants to know of the next one, and the page that each is of (`whileModal`).
 */
const modals = /* @__PURE__ */ shared('modals', () => ({ open: new Set<Element>(), heard: new Set<VoidFunction>(), homes: new Map<Element, string>() }));

/** What had the focus when a dialog opened. */
const cameFrom = new WeakMap<Element, Element>();

/** Open a dialog as the modal one on top. The browser gives it the focus: `focusAsked()` where a page has filled it. */
export function openModal(dialog: HTMLDialogElement): void {
  // As it closes, what has the focus now gets it back. An item of a menu would be gone by then: the browser closes the
  // menu for the dialog. So the menu closes before it, and its button has the focus.
  const around = new Set<Element>();
  for (let n: Element | null = dialog; n; n = parentScope(n)) around.add(n);
  for (let at = focused(); at && !around.has(at); at = parentScope(at)) {
    if (at instanceof HTMLElement && builtIn(at, 'matches').call(at, '[popover]:not([popover=manual]):popover-open')) at.hidePopover();
  }
  // One that is on its way out has the page inert until it is gone, and nothing in it can take the focus after that: it
  // goes to where that one would have given it.
  let back = focused();
  for (let at = back; at;) {
    if (around.has(at) || !at.matches('dialog[data-closing]')) { at = parentScope(at); continue; }
    // Each is asked once: two can have opened from one another.
    around.add(at);
    back = at = cameFrom.get(at) ?? null;
  }
  if (back) cameFrom.set(dialog, back);
  if (back !== focused()) dialog.addEventListener('close', () => {
    const now = focused();
    if (back instanceof HTMLElement && (!now || now === document.body || !now.checkVisibility())) back.focus({ preventScroll: true });
  }, { once: true });
  for (const one of modals.open) if (one === dialog || !one.matches(':modal')) modals.open.delete(one);
  for (const one of document.querySelectorAll('dialog:modal')) modals.open.add(one);
  watchInputModality(focused());
  dialog.showModal();
  modals.open.add(dialog);
  for (const fn of modals.heard) fn();
}

/** The modal dialog on top: the only one that can be used. The focus is in it, or on nothing (its button went, or a press on plain text took it). */
export function topModal(): Element | undefined {
  // One of the page itself that is not among them yet opened after them.
  return modalAround(focused()) ?? [...new Set([...modals.open, ...document.querySelectorAll('dialog')])].filter((one) => one.matches(':modal')).at(-1);
}

/**
 * For something of the page that has to stay in use (a message, the card of a tour): everything beside the modal dialog
 * on top is inert, also what is drawn over it. `place` is called with that dialog, or with nothing, now and each time it
 * is another one. Returns what ends it.
 */
export function followModal(place: (modal: Element | undefined) => void): VoidFunction {
  let last: Element | null | undefined = null;
  let gone: MutationObserver | undefined;
  const look = () => {
    const modal = topModal();
    if (modal === last) return;
    last = modal;
    gone?.disconnect();
    gone = new MutationObserver(look);
    // Taking a dialog or its host out of the page skips the native close event. Watch only the modal's own
    // attributes and direct child changes on its ancestor path, never the full document subtree.
    for (let n: Element | null = modal ?? null; n; n = parentScope(n)) {
      gone.observe(n, { childList: n !== modal, attributes: n === modal });
      const above = builtIn(n, 'parentNode');
      if (above && !(above instanceof Element)) gone.observe(above, { childList: true });
    }
    place(modal);
  };
  look();
  modals.heard.add(look);
  // A dialog of the page itself, where the browser tells of it.
  document.addEventListener('toggle', look, true);
  return () => { gone?.disconnect(); modals.heard.delete(look); document.removeEventListener('toggle', look, true); };
}

/** The page an address is of: its path, and that of a router that keeps it after the `#`. */
const pageOf = () => location.pathname + (/^#!?\/[^?]*/.exec(location.hash)?.[0] ?? '');
/**
 * A step through the history this soon after a dialog opened (ms) is no reader's: they went back, the app asks "Leave
 * without saving?", and the router puts the address of the page that is still there back.
 */
const PUT_BACK = 500;
/**
 * How long the address has to be another page's before a dialog is asked (ms). By then a router that asks its app first
 * has taken the step back, and one that draws the next page has taken the dialog out, which is no close of it.
 */
const SETTLED = 100;
/** A press on one of these goes nowhere. */
const FIELDS = 'input:not([type=submit], [type=image]), textarea, select, label, [contenteditable]';

/**
 * Follow the open modal dialog of an element: `ask` is called for Escape, and when the address is of another page while
 * this one stays. The browser asks for Escape too (`cancel`), but takes "no" for an answer only so many times. So the
 * key is taken here, after everything in the dialog and on the page had it. Returns what ends it.
 *
 * A dialog can have an address of its own, which the app writes before it opens the dialog, with it, or once the router
 * has loaded something: what is written before anybody pressed something is that address. Whoever goes back from it, or
 * on to another page, leaves the dialog. One that opened over this one with an address of its own is not another page.
 */
export function whileModal(dialog: HTMLDialogElement, host: Element, ask: (reason: 'escape' | 'navigation') => void): VoidFunction {
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || composing(e) || topModal() !== dialog || escapeTaken(e, host, dialog)) return;
    e.preventDefault();
    // Held down, it asks once.
    if (!e.repeat) ask('escape');
  };
  const opened = Date.now();
  let page = pageOf();
  let pressed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const { homes } = modals;
  homes.set(dialog, page);
  const look = () => {
    const before = page;
    page = pageOf();
    let mine = false;
    for (const [one, home] of homes) if ((mine ||= one === dialog) && home === page) return;
    if (page !== before) ask('navigation');
  };
  const off = onAddress((step) => {
    const since = Date.now() - opened;
    if (step ? since < PUT_BACK : !pressed && since < PATIENCE) homes.set(dialog, page = pageOf());
    clearTimeout(timer);
    // Counted from when the app has heard of the step: it can stop everything to ask (`window.confirm()`).
    timer = setTimeout(() => { timer = setTimeout(look, SETTLED); });
  });
  const end = new AbortController();
  const { signal } = end;
  const onPress = (e: Event) => {
    const [at] = e.composedPath();
    pressed ||= e instanceof KeyboardEvent ? e.key === 'Enter' && !e.repeat : !(at instanceof Element && at.matches(FIELDS));
  };
  for (const type of ['click', 'keydown']) addEventListener(type, onPress, { signal, capture: true });
  addEventListener('keydown', onKey, { signal });
  return () => { off(); end.abort(); clearTimeout(timer); homes.delete(dialog); };
}

/* ------------------------------------------------------------------ */
/* Top-layer exit animation helper (guide: animate-to-from-top-layer)  */
/* ------------------------------------------------------------------ */
let displayTransition: boolean | undefined;
function canTransitionDisplay(): boolean {
  if (displayTransition !== undefined) return displayTransition;
  if (!globalThis.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) return false;
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  displayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return displayTransition;
}
const supportsTopLayerExit =() => Boolean(globalThis.CSS?.supports?.('overlay', 'auto')) && canTransitionDisplay();

/**
 * Make an open dialog modal again. A modal dialog that is taken out of the page leaves the top layer and stops being
 * modal, but keeps its `open` attribute: attached again it is drawn in the page's flow, with no backdrop, and what
 * is behind it can be focused and clicked, while it still says it is open. `showModal()` refuses an open dialog, so
 * the attribute comes off first; no `close` event fires, since nothing closed. True when it was opened again.
 */
export function restoreModal(dialog: HTMLDialogElement | null | undefined): boolean {
  if (!dialog?.open || !dialog.isConnected || dialog.matches(':modal')) return false;
  dialog.removeAttribute('open');
  openModal(dialog);
  return true;
}

/** Close a dialog/popover with its exit transition, in every browser. */
export async function closeTopLayer(el: HTMLElement, close: () => void): Promise<void> {
  if (!supportsTopLayerExit()) {
    el.setAttribute('data-closing', '');
    const anims = el.getAnimations({ subtree: true });
    if (anims.length) {
      await Promise.race([Promise.allSettled(anims.map((a) => a.finished)), new Promise((r) => setTimeout(r, 2000))]);
    }
    if (!el.hasAttribute('data-closing')) return;
    el.removeAttribute('data-closing');
  }
  close();
}

/**
 * The listeners of a modal dialog that a press outside closes. The press begins and ends outside: text that is marked
 * with the mouse up to beyond the edge does not close it. Nor does the second press of a double click, which began on
 * the button that opened it.
 */
export function pressOutside(enabled: () => boolean, close: VoidFunction) {
  let began = false;
  const outside = (e: MouseEvent) => {
    const dialog = e.currentTarget;
    if (!(dialog instanceof HTMLDialogElement) || e.target !== dialog) return false;
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  return {
    down: (e: PointerEvent) => { began = enabled() && outside(e); },
    click: (e: MouseEvent) => {
      if (!began || e.detail > 1 || !outside(e)) return;
      began = false;
      close();
    },
  };
}

/** Whether an event inside `el` comes from something that is open in it (a menu, a popover, a dialog, the options of a list): its keys are that thing's. */
export function fromLayer(e: Event, el: Element): boolean {
  const path = e.composedPath();
  return path.slice(0, path.indexOf(el)).some((n) => n instanceof Element && n.matches('[popover], dialog, option'));
}

/**
 * Whether an Escape pressed inside `el` is not `el`'s to take, because it closes something else first: what is open in
 * it (in its elements' shadow roots too), or was opened from it elsewhere on the page. A popover that `el` is in does
 * not count, nor one that only a script closes (a toast). `box` is the dialog in the shadow root of `el`, if it is one.
 */
export function escapeTaken(e: Event, el: Element, box = el): boolean {
  // `:is()` passes over what a browser does not know: `:open` says whether the browser's own list or calendar is.
  const openIn = (root: ParentNode): boolean => [...root.querySelectorAll('*')].some((n) => n.matches(':is(:popover-open, dialog[open], select:open, input:open)') || (n.shadowRoot !== null && openIn(n.shadowRoot)));
  return e.defaultPrevented || fromLayer(e, box) || openIn(el)
    || [...document.querySelectorAll<HTMLElement>(':popover-open')].some((p) => p.popover !== 'manual' && !p.contains(el));
}
