/**
 * A region that is drawn only while it holds something. The box around an empty slot still takes its gap, its margin
 * and its divider (`:empty` never matches it: the slot is inside), so the box starts `hidden` and this handler, on
 * the slot's `slotchange`, shows it while something is assigned:
 *
 *   html`<div class="pm-result-extra" hidden><slot name="extra" @slotchange=${showFilled}></slot></div>`
 *
 * Text counts; the white space between elements does not. Not for a slot with fallback content.
 */
export function showFilled(e: Event): void {
  const slot = e.target as HTMLSlotElement;
  const box = slot.parentElement;
  if (box) box.hidden = !slot.assignedNodes({ flatten: true }).some((n) => n.nodeType === 1 || !!n.textContent?.trim());
}

/** Initial slot assignment fires after render. Only invalidate a template when its input has changed. */
export function slotState<T>(host: { requestUpdate(): void }, read: () => T) {
  const value = read();
  return { value, changed: () => { if (value !== read()) host.requestUpdate(); } };
}
