import { builtIn, parentScope } from './locale';

/** The open modal dialog around an element, through shadow trees and slots. Everything outside it is inert. */
export function modalAround(el: Element | null): Element | undefined {
  for (let node = el; node; node = parentScope(node)) if (builtIn(node, 'matches').call(node, 'dialog:modal')) return node;
  return undefined;
}

/**
 * Tell a screen reader. Where the browser cannot be told directly, `region` (the page's body, or the modal dialog that
 * is open) gets one live region, at the first message: until then nothing of it is in the page.
 */
export function announce(region: Element, text: string, urgent = false): void {
  const doc = document as Document & { ariaNotify?: ((t: string, o?: { priority?: string | undefined }) => void) | undefined };
  if (doc.ariaNotify) {
    doc.ariaNotify(text, urgent ? { priority: 'high' } : undefined);
    return;
  }
  const id = urgent ? 'pm-live-assertive' : 'pm-live';
  const live = region.querySelector<HTMLElement>(`#${id}`) ?? region.appendChild(Object.assign(document.createElement('div'), { id, ariaLive: urgent ? 'assertive' : 'polite' }));
  // Hidden by itself (a page may have no Prismora CSS of its own), and fixed in a corner: a box left where it stands
  // in the page can lie far outside the window and widen it.
  live.style.cssText = 'position:fixed;inset:0 auto auto 0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
  // A line for each: in the same one the second of two messages would take the first away before it is read.
  const line = live.appendChild(document.createElement('div'));
  setTimeout(() => { line.textContent = text; }, 50);
  setTimeout(() => line.remove(), 10_000);
}

/** The same from an element: into the dialog it is in, where there is one. */
export const say = (el: Element, text: string, urgent = false): void => announce(modalAround(el) ?? document.body, text, urgent);
