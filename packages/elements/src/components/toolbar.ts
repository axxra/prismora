import { SafeHTMLElement, defineElement, contextAttributes, type ContextProps } from '../light-element';
import toolbarCss from '../styles/toolbar';
import { attributeProperties, type AttributeProps } from '../attribute-properties';

const FOCUSABLE = 'button, [role="button"], a[href], input, select, textarea, pm-button, pm-toggle, pm-copy-button, [tabindex]';

/**
 * Toolbar that groups related controls into one Tab stop, moved through with the arrow keys.
 *
 * Uses role="toolbar"; Home/End jump to the ends.
 *
 * Light DOM, so it works around any buttons, toggles or inputs. Separate groups with `<pm-divider
 * orientation="vertical">`. Narrower than its controls (a phone), it stays one row that is swiped, its edges fading
 * where there is more; `wrap` lets it wrap onto more rows instead (the whole of a short toolbar in sight).
 * @tag pm-toolbar
 * @attr {string} label - Accessible name of the toolbar.
 * @attr {'horizontal' | 'vertical'} orientation - Arrow-key direction and layout.
 * @attr {boolean} wrap - Wrap onto more rows where it runs out of room, instead of one row that is swiped.
 * @slot - Controls.
 * @example <pm-toolbar label="Formatting"><pm-button variant="ghost">Bold</pm-button><pm-button variant="ghost">Italic</pm-button></pm-toolbar>
 */
export class PmToolbar extends SafeHTMLElement {
  #observer?: MutationObserver;
  static observedAttributes = ['label', 'orientation'];
  connectedCallback() {
    this.classList.add('pm-toolbar');
    this.setAttribute('role', 'toolbar');
    this.attributeChangedCallback();
    this.addEventListener('keydown', this.#onKey);
    this.addEventListener('focusin', this.#onFocus);
    this.#observer ??= new MutationObserver(() => this.#reset());
    this.#observer.observe(this, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'aria-disabled'] });
    queueMicrotask(() => this.#reset());
  }
  disconnectedCallback() { this.#observer?.disconnect(); this.removeEventListener('keydown', this.#onKey); this.removeEventListener('focusin', this.#onFocus); }
  attributeChangedCallback() {
    const l = this.getAttribute('label');
    if (l) this.setAttribute('aria-label', l);
    this.setAttribute('aria-orientation', this.getAttribute('orientation') === 'vertical' ? 'vertical' : 'horizontal');
  }
  /** Enabled controls in order (nested inputs inside composite children are skipped). */
  get items(): HTMLElement[] {
    return [...this.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) =>
      !el.matches(':disabled, [disabled], [aria-disabled="true"]') && el.closest('pm-toolbar') === this
      && !el.parentElement?.closest(FOCUSABLE.replace(', [tabindex]', '')) && el.getAttribute('role') !== 'toolbar');
  }
  #reset() {
    const items = this.items;
    const cur = items.find((i) => i.tabIndex === 0) ?? items[0];
    for (const i of items) i.tabIndex = i === cur ? 0 : -1;
  }
  #onFocus = (e: FocusEvent) => {
    const items = this.items;
    const t = items.find((i) => i === e.target || i.contains(e.target as Node));
    if (t) for (const i of items) i.tabIndex = i === t ? 0 : -1;
  };
  #onKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented) return;
    const t = e.target as HTMLElement;
    if (t.matches('input:not([type=checkbox]):not([type=radio]), textarea, select') && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const items = this.items;
    const i = items.findIndex((x) => x === t || x.contains(t));
    if (i < 0) return;
    const vert = this.getAttribute('orientation') === 'vertical';
    const rtl = getComputedStyle(this).direction === 'rtl';
    const next = vert ? { ArrowDown: 1, ArrowUp: -1 }[e.key] : { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }[e.key];
    let j: number | undefined;
    if (next) j = (i + next + items.length) % items.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = items.length - 1;
    if (j === undefined) return;
    e.preventDefault();
    for (const x of items) x.tabIndex = -1;
    items[j]!.tabIndex = 0;
    items[j]!.focus();
  };
}

const TOOLBAR_ATTRS = { label: String, orientation: ['horizontal', 'vertical'], wrap: Boolean } as const;
export interface PmToolbar extends AttributeProps<typeof TOOLBAR_ATTRS>, ContextProps {}
attributeProperties(PmToolbar, TOOLBAR_ATTRS);
contextAttributes(PmToolbar);
defineElement('pm-toolbar', PmToolbar, [toolbarCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-toolbar': PmToolbar;
  }
}
