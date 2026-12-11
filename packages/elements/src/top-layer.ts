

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
