

/* ------------------------------------------------------------------ */
/* Top-layer exit animation helper (guide: animate-to-from-top-layer)  */
/* ------------------------------------------------------------------ */
let displayTransition: boolean | undefined;
export function canTransitionDisplay(): boolean {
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
export const supportsTopLayerExit = () => Boolean(globalThis.CSS?.supports?.('overlay', 'auto')) && canTransitionDisplay();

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
