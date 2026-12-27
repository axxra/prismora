import { holds } from '../event-target';
import { SafeHTMLElement, defineElement, contextAttributes, type ContextProps } from '../light-element';
import { ownClass } from '../own-class';
import toolbarCss from '../styles/toolbar';
import { attributeProperties, type AttributeProps } from '../attribute-properties';
import { composing } from '../composing';
import { builtIn, parentScope } from '../locale';
import { afterTask } from '../look';
import { nameHost } from '../named-host';
import { fromLayer } from '../top-layer';

/** Native controls, and Prismora's buttons by name: they may be defined after the bar. */
const CONTROL = 'button, [role="button"], a[href], input, select, textarea, pm-button, pm-copy-button';
/** Never a control of the bar itself, nor what is in it. */
const APART = 'pm-toolbar, [popover], dialog';

/** Whether a selector matches: a form in the bar may have a field called `matches`. */
const is = (el: Element, selector: string) => builtIn(el, 'matches').call(el, selector);
const usable = (el: Element) => !el.matches(':disabled, [disabled], [aria-disabled="true"]') && el.checkVisibility({ visibilityProperty: true });

/** Where the caret is in a text field. A number, a date and a slider do not say: the bar's keys pass them, Up and Down change them. */
const caretIn = (field: EventTarget | undefined) =>
  (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) && field.selectionStart !== null ? `${field.selectionStart} ${field.selectionEnd}` : undefined;

/**
 * Toolbar that groups related controls into one Tab stop, moved through with the arrow keys.
 *
 * Uses role="toolbar"; Home/End jump to the ends. Tab comes to the first control, and later to the one used last.
 *
 * Light DOM, so it works around any buttons, toggles, selects or inputs. Every control that is shown and enabled takes
 * part, one that is hidden later or in a menu, popover or dialog beside its button does not. The keys go on through a
 * text field once its caret is at the end, and through a toggle group or a segmented control without choosing (Space
 * and Enter choose). Separate groups with `<pm-divider orientation="vertical">`. Narrower than its controls (a phone),
 * it stays one row that is swiped, its edges fading where there is more; `wrap` lets it wrap onto more rows instead
 * (the whole of a short toolbar in sight).
 * @tag pm-toolbar
 * @attr {string} label - Accessible name of the toolbar.
 * @attr {'horizontal' | 'vertical'} orientation - Arrow-key direction and layout.
 * @attr {boolean} wrap - Wrap onto more rows where it runs out of room, instead of one row that is swiped.
 * @slot - Controls.
 * @example <pm-toolbar label="Formatting"><pm-button variant="ghost">Bold</pm-button><pm-button variant="ghost">Italic</pm-button></pm-toolbar>
 */
export class PmToolbar extends SafeHTMLElement {
  #observer?: MutationObserver;
  /** Watches the bar and its Tab stop: a style sheet or a narrow window can hide a control without a change in the page. */
  #sizes?: ResizeObserver;
  /** The control used last, and the one that is the Tab stop now. */
  #last?: HTMLElement;
  #stop?: HTMLElement | undefined;
  /** A key of the bar pressed in a text field: where its caret was, and where the key goes when the field has no use for it. */
  #pressed?: { key: string; field: EventTarget | undefined; caret: string; to: HTMLElement | undefined } | undefined;
  static observedAttributes = ['label', 'orientation'];
  connectedCallback() {
    this.setAttribute('role', 'toolbar');
    // Firefox makes a box that scrolls a Tab stop of its own: the bar's is one of its controls.
    if (!this.hasAttribute('tabindex')) this.tabIndex = -1;
    this.attributeChangedCallback();
    this.addEventListener('keydown', this.#onKey);
    this.addEventListener('keydown', this.#onGroupKey, true);
    this.addEventListener('keyup', this.#onKeyUp);
    this.addEventListener('focusin', this.#onFocus);
    this.#observer ??= new MutationObserver(() => afterTask(this.#look));
    // `tabindex` too: a group of toggles in the bar keeps a Tab stop of its own as it is drawn, and the bar has one.
    this.#observer.observe(this, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'aria-disabled', 'hidden', 'class', 'style', 'tabindex'] });
    this.#sizes ??= new ResizeObserver(this.#reset);
    this.#sizes.observe(this);
    afterTask(this.#look);
  }
  disconnectedCallback() {
    this.#observer?.disconnect();
    this.#sizes?.disconnect();
    this.#stop = undefined;
    this.removeEventListener('keydown', this.#onKey);
    this.removeEventListener('keydown', this.#onGroupKey, true);
    this.removeEventListener('keyup', this.#onKeyUp);
    this.removeEventListener('focusin', this.#onFocus);
  }
  attributeChangedCallback() {
    nameHost(this, this.getAttribute('label'));
    this.setAttribute('aria-orientation', this.getAttribute('orientation') === 'vertical' ? 'vertical' : 'horizontal');
  }
  /** The bar's own controls in order: not in something that opens from it, nor inside another control. */
  get #controls(): HTMLElement[] {
    return [...this.querySelectorAll<HTMLElement>('*')].filter((el) => {
      // Any other element takes part when it can be focused, or hands the focus on to the field or button in it.
      if (is(el, APART) || !(is(el, `${CONTROL}, [tabindex]`) || el.shadowRoot?.delegatesFocus)) return false;
      // Up the page as it is drawn: a dialog has its content in a slot.
      for (let n = parentScope(el); n && n !== this; n = parentScope(n)) if (is(n, `${CONTROL}, ${APART}`)) return false;
      return true;
    });
  }
  /** The controls that take part: those that are shown and enabled. */
  get items(): HTMLElement[] { return this.#controls.filter(usable); }
  /** One Tab stop: the control used last while it can be used, else the first. */
  #look = () => {
    const controls = this.#controls;
    const stop = controls.find((c) => c === this.#last && usable(c)) ?? controls.find(usable);
    return () => {
      // The ones that are hidden too: a style sheet can show them again, and they would be a second stop.
      for (const c of controls) {
        const index = c === stop ? '0' : '-1';
        if (c.getAttribute('tabindex') !== index) c.setAttribute('tabindex', index);
      }
      if (stop === this.#stop) return;
      if (this.#stop) this.#sizes?.unobserve(this.#stop);
      if (stop) this.#sizes?.observe(stop);
      this.#stop = stop;
    };
  };
  #reset = () => this.#look()();
  #onFocus = (e: FocusEvent) => {
    const item = this.items.find((i) => holds(i, e.target));
    if (item) { this.#last = item; this.#reset(); }
  };
  /**
   * On a toggle or a segment the bar has its keys first: their group would keep the arrow keys to itself, and choose
   * with them. In a toolbar they go past every choice without choosing (as ARIA's radio group in a toolbar).
   */
  #onGroupKey = (e: KeyboardEvent) => {
    if (e.target instanceof Element && e.target.matches('pm-toggle, pm-segment') && this.#onKey(e)) e.stopPropagation();
  };
  /** Moves the focus for a key of the bar; whether it did. */
  #onKey = (e: KeyboardEvent): boolean => {
    if (!e.repeat) this.#pressed = undefined;
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || composing(e) || fromLayer(e, this)) return false;
    const vertical = this.getAttribute('orientation') === 'vertical';
    const [next, back] = vertical ? ['ArrowDown', 'ArrowUp'] : getComputedStyle(this).direction === 'rtl' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
    const step = e.key === next ? 1 : e.key === back ? -1 : 0;
    if (!step && e.key !== 'Home' && e.key !== 'End') return false;
    // One that was disabled under the focus is still where the keys start from.
    const items = this.#controls.filter((c) => usable(c) || holds(c, e.target));
    const at = items.findIndex((i) => holds(i, e.target));
    if (at < 0) return false;
    const to = items[step ? (at + step + items.length) % items.length : e.key === 'Home' ? 0 : items.length - 1];
    const field = e.composedPath()[0];
    const caret = caretIn(field);
    // Text has the key first (Up and Down only where there are lines).
    if (caret && !(vertical && step && field instanceof HTMLInputElement)) {
      if (!e.repeat) this.#pressed = { key: e.key, field, caret, to };
      return false;
    }
    e.preventDefault();
    to?.focus();
    return true;
  };
  /** The key did not move the caret: it is at that end, and the key goes on in the bar. Only the browser knows where the end is, in text of two directions. */
  #onKeyUp = (e: KeyboardEvent) => {
    const p = this.#pressed;
    this.#pressed = undefined;
    if (p?.key === e.key && p.field === e.composedPath()[0] && p.caret === caretIn(p.field)) p.to?.focus();
  };
}

const TOOLBAR_ATTRS = { label: String, orientation: ['horizontal', 'vertical'], wrap: Boolean } as const;
export interface PmToolbar extends AttributeProps<typeof TOOLBAR_ATTRS>, ContextProps {}
attributeProperties(PmToolbar, TOOLBAR_ATTRS);
contextAttributes(PmToolbar);
ownClass(PmToolbar, 'pm-toolbar');
defineElement('pm-toolbar', PmToolbar, [], [toolbarCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-toolbar': PmToolbar;
  }
}
