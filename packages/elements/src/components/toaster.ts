import { closestTarget } from '../event-target';
import { watchLanguage } from '../watch-ancestors';
import { msg as translate } from '../messages';
import { SafeHTMLElement, defineElement, contextAttributes, type ContextProps } from '../light-element';
import { toast, type ToastOptions } from '../toast';
import { attributeProperties, type AttributeProps } from '../attribute-properties';
import { TRANSITIONS } from '../transition';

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
 * @attr {'none' | 'fade' | 'scale' | 'slide-up' | 'slide-down' | 'slide-start' | 'slide-end' | 'expand' | 'custom'} transition - How its toasts come and go (default a slide from the edge they stack at); a toast's own `transition` option wins. Each toast fires `pm-open-start`, `pm-open-end`, `pm-close-start` and `pm-close-end`, which bubble to the toaster.
 * @example <pm-toaster position="top-center" max="3"></pm-toaster>
 * <pm-button data-toast='{"title":"Saved","tone":"success"}'>Save</pm-button>
 */
export class PmToaster extends SafeHTMLElement {
  static observedAttributes = ['label'];
  /** The name this element gave itself: one written in the markup (`aria-label`) is left alone. */
  #named: string | null = null;
  #unwatch?: VoidFunction;
  connectedCallback() {
    this.#unwatch = watchLanguage(this, () => this.#name());
    this.setAttribute('role', 'region');
    this.#name();
    document.addEventListener('click', this.#onClick);
  }
  attributeChangedCallback() { if (this.isConnected) this.#name(); }
  #name() {
    if (this.hasAttribute('aria-label') && this.getAttribute('aria-label') !== this.#named) return;
    this.#named = this.getAttribute('label') ?? translate(this, 'Notifications');
    this.setAttribute('aria-label', this.#named);
  }
  disconnectedCallback() { this.#unwatch?.(); document.removeEventListener('click', this.#onClick); }
  #onClick = (e: MouseEvent) => {
    const t = closestTarget(e, '[data-toast]');
    if (!t) return;
    const raw = t.getAttribute('data-toast') ?? '';
    let opts: ToastOptions | string = raw;
    if (raw.trim().startsWith('{')) { try { const read: unknown = JSON.parse(raw); if (typeof read === 'object' && read) opts = read; } catch { /* plain text */ } }
    toast(opts);
  };
  /** Show a toast (same as the `toast()` function). */
  show(opts: ToastOptions | string) { return toast(opts); }
}

const TOASTER_ATTRS = { position: ['top-start', 'top-center', 'top-end', 'bottom-start', 'bottom-center', 'bottom-end'], max: Number, 'keep-position': Boolean, label: String, transition: TRANSITIONS } as const;
export interface PmToaster extends AttributeProps<typeof TOASTER_ATTRS>, ContextProps {}
attributeProperties(PmToaster, TOASTER_ATTRS);
contextAttributes(PmToaster);
defineElement('pm-toaster', PmToaster);

declare global {
  interface HTMLElementTagNameMap {
    'pm-toaster': PmToaster;
  }
}
