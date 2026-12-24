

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
 * the attribute comes off first; no `close` event fires, since nothing closed.
 */
export function restoreModal(dialog: HTMLDialogElement | null | undefined): void {
  if (!dialog?.open || !dialog.isConnected || dialog.matches(':modal')) return;
  dialog.removeAttribute('open');
  dialog.showModal();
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
 * with the mouse up to beyond the edge does not close it.
 */
export function pressOutside(enabled: () => boolean, close: VoidFunction) {
  let began = false;
  const outside = (e: PointerEvent) => {
    const dialog = e.currentTarget;
    if (!(dialog instanceof HTMLDialogElement) || e.target !== dialog) return false;
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  return {
    down: (e: PointerEvent) => { began = enabled() && outside(e); },
    up: (e: PointerEvent) => {
      if (!began || !outside(e)) return;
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
 * not count, nor one that only a script closes (a toast).
 */
export function escapeTaken(e: Event, el: Element): boolean {
  // `:is()` passes over what a browser does not know: `:open` says whether the browser's own list or calendar is.
  const openIn = (root: ParentNode): boolean => [...root.querySelectorAll('*')].some((n) => n.matches(':is(:popover-open, dialog[open], select:open, input:open)') || (n.shadowRoot !== null && openIn(n.shadowRoot)));
  return e.defaultPrevented || fromLayer(e, el) || openIn(el)
    || [...document.querySelectorAll<HTMLElement>(':popover-open')].some((p) => p.popover !== 'manual' && !p.contains(el));
}
