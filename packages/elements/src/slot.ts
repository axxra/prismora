import { nothing } from 'lit';
import type { On } from './listener';

/** A slot in declarative shadow DOM may have been assigned before its listener was installed.
 * Set the initial `.hidden` property during hydration, then follow later slotchange events.
 * Streaming SSR cannot see children yet. Keep the slot available to the HTML parser. */
export function slotHidden(host: HTMLElement, name = '', fallback = false) {
  if (!host.childNodes) return nothing;
  if (fallback) return false;
  if (name) return !host.querySelector(`:scope > [slot="${name}"]`);
  return ![...host.childNodes].some((node) => node.nodeType === 1 ? !('slot' in node && node.slot) : node.nodeType === 3 && !!node.textContent?.trim());
}

/**
 * The box around an empty slot still takes its gap and margins. Ignore whitespace between elements. The slot is the one
 * that listens: the event of a slot that an app's own element puts into this one passes through as well.
 */
export function showFilled({ currentTarget: slot }: On<HTMLSlotElement>): void {
  const box = slot.parentElement;
  if (box) box.hidden = !slot.assignedNodes({ flatten: true }).some((n) => n.nodeType === 1 || (n.nodeType === 3 && !!n.textContent?.trim()));
}

/** Initial slot assignment fires after render. Only invalidate a template when its input has changed. */
export function slotState<T>(host: { requestUpdate(): void }, read: () => T) {
  const value = read();
  return { value, changed: () => { if (value !== read()) host.requestUpdate(); } };
}

/** The same for an element that works with its children in their order: other ones, or the same in another order. */
export function childrenState(host: HTMLElement & { requestUpdate(): void }) {
  const value = [...(host.children ?? [])];
  return { value, changed: () => { if (value.length !== host.children.length || value.some((child, i) => child !== host.children[i])) host.requestUpdate(); } };
}
