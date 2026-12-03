import { SafeHTMLElement, defineElement } from '../base';
import { toast, type ToastOptions } from '../toast';

/**
 * Where toasts appear and how many stack. Optional: `toast()` works without it.
 *
 * Optional: `toast()` creates a region on demand; add `<pm-toaster>` once to choose where toasts appear and how many
 * stack. Any element with `data-toast` shows a toast when clicked (no JS needed): `data-toast="Saved"` or
 * `data-toast='{"title":"Saved","tone":"success"}'`. In JS use `toast()`, `toast.success()`, `toast.error()`,
 * `toast.promise()` and `toast.dismiss()` from `@prismora/elements/toast`. On phones toasts are centred and full
 * width (top or bottom, following `position`) unless `keep-position` is set.
 * @tag pm-toaster
 * @attr {'top-start' | 'top-center' | 'top-end' | 'bottom-start' | 'bottom-center' | 'bottom-end'} position - Where toasts stack (default bottom-end).
 * @attr {number} max - Most toasts shown at once; older ones leave first (default 4).
 * @attr {boolean} keep-position - Keep `position` on phones instead of centring.
 * @attr {string} label - Accessible name of the region (default "Notifications").
 * @example <pm-toaster position="top-center" max="3"></pm-toaster>
 * <pm-button data-toast='{"title":"Saved","tone":"success"}'>Save</pm-button>
 */
export class PmToaster extends SafeHTMLElement {
  connectedCallback() {
    this.setAttribute('role', 'region');
    if (!this.hasAttribute('aria-label')) this.setAttribute('aria-label', this.getAttribute('label') ?? 'Notifications');
    document.addEventListener('click', this.#onClick);
  }
  disconnectedCallback() { document.removeEventListener('click', this.#onClick); }
  #onClick = (e: MouseEvent) => {
    const t = (e.target as Element | null)?.closest?.('[data-toast]');
    if (!t) return;
    const raw = t.getAttribute('data-toast') ?? '';
    let opts: ToastOptions | string = raw;
    if (raw.trim().startsWith('{')) { try { opts = JSON.parse(raw) as ToastOptions; } catch { /* plain text */ } }
    toast(opts);
  };
  /** Show a toast (same as the `toast()` function). */
  show(opts: ToastOptions | string) { return toast(opts); }
}

defineElement('pm-toaster', PmToaster);
