import type { On } from '../listener';
import { appUrl } from '../safe-url';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, type Size, type Variant } from '../base';
import { defineShadow as defineElement } from '../register';
import buttonCss from '../styles/button';
import { namedIcon } from '../named-icon';
import { drawFormDisabled } from '../form-disabled';
import { HOST_ARIA, hostAria } from '../host-aria';
import { byId } from '../id-ref';

/**
 * Button for actions, or a link styled as a button when `href` is set.
 *
 * Invokes other elements like a native button: `commandfor` + `command`
 * (`--open`, `--close`, `--toggle`, `show-modal`, `close`, `toggle-popover`, …) or `popovertarget`.
 *
 * `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-haspopup`, `aria-expanded`, `aria-pressed` (it stays
 * pressed) and `aria-current` on it go to the button inside, which is what a screen reader reads. Whether the popover
 * it opens is open it says by itself.
 * @tag pm-button
 * @attr {string} form - `id` of the form that it sends or resets, when it stands outside of it: in the footer of a dialog. An attribute alone: no property sets it.
 * @slot - Label.
 * @slot start - Leading icon.
 * @slot end - Trailing icon.
 * @csspart base - The native button / anchor.
 * @example <pm-button variant="soft" tone="danger">Delete</pm-button>
 */
export class PmButton extends PmElement {
  static override componentName = 'button';
  static override themed = ['variant', 'size'];
  static formAssociated = true;
  static override styles = [...PmElement.styles, buttonCss,
    // The button counts with its whole label in what holds it, so a row or a table does not squeeze it to its letters, and
    // the label breaks where the button is as wide as that. In a row of its own, whatever `display` a page gives the element.
    // In a joined group (pm-button-group): flat on neumorphic, where the group rises as one; its own shadow elsewhere.
    // The seam between joined buttons without a border of their own, as .pm-button-group draws it (button.css).
    css`
      :host { display: inline-flex; flex-shrink: 0; max-inline-size: 100%; vertical-align: middle; }
      :host([data-variant='link']) { vertical-align: baseline; }
      .fit { display: flex; flex: 1 1 auto; min-inline-size: 0; max-inline-size: 100%; }
      .pm-button { flex: 1 1 auto; inline-size: max-content; max-inline-size: 100%; white-space: normal; overflow-wrap: anywhere; }
      :host([data-group='middle']) .pm-button { border-radius: 0; }
      :host([data-group='first']) .pm-button { border-start-end-radius: 0; border-end-end-radius: 0; }
      :host([data-group='last']) .pm-button { border-start-start-radius: 0; border-end-start-radius: 0; }
      :host([data-group]:not([data-group='first'])) { margin-inline-start: -1px; }
      :host([data-group]) .pm-button:not(:active) { box-shadow: var(--pm-sf-joined-shadow, var(--_shadow)); }
      :host([data-group='middle']:not([variant='outline'])) .pm-button, :host([data-group='last']:not([variant='outline'])) .pm-button { position: relative; }
      :host([data-group='middle']:not([variant='outline'])) .pm-button::before, :host([data-group='last']:not([variant='outline'])) .pm-button::before {
        content: ''; position: absolute; inset-inline-start: 0; inset-block: 22%; pointer-events: none;
        border-inline-start: var(--pm-border-width, 1px) solid color-mix(in oklab, currentColor 28%, transparent);
      }
      :host(:focus-within) { position: relative; z-index: 1; }
    `,
  ];
  static override shadowRootOptions = { ...PmElement.shadowRootOptions, delegatesFocus: true };

  static override properties: PropertyDeclarations = { iconStart: { attribute: 'icon-start', reflect: true }, iconEnd: { attribute: 'icon-end', reflect: true },
    variant: { reflect: true },
    size: { reflect: true },
    type: { reflect: true },
    disabled: { type: Boolean, reflect: true },
    loading: { type: Boolean, reflect: true },
    icon: { type: Boolean, reflect: true },
    href: {},
    target: {},
    label: {},
    name: {},
    value: {},
    commandfor: {},
    command: {},
    popovertarget: {},
  };

  /** Registered icon name shown before the content (see `registerIcons`); a `start` slot overrides it. */
  declare iconStart?: string | undefined;
  /** Registered icon name shown after the content (see `registerIcons`); an `end` slot overrides it. */
  declare iconEnd?: string | undefined;
  /** id of the element to control (same tree). */
  declare commandfor?: string | undefined;
  /** Command sent to `commandfor`: built-ins (`show-modal`, `close`, `toggle-popover`…) or custom `--name`. */
  declare command?: string | undefined;
  /** id of a popover to toggle (like the native attribute). */
  declare popovertarget?: string | undefined;

  /** Visual style. Theme default: `--pm-default-button-variant`. */
  declare variant?: Variant | undefined;
  declare size?: Size | undefined;
  declare type: 'button' | 'submit' | 'reset';
  declare disabled: boolean;
  /**
   * Shows a spinner in place of the content and keeps the width. Pressing it does nothing meanwhile: no `click`
   * reaches your handlers, no form is sent, no link is followed. It keeps the focus and says that it is busy.
   */
  declare loading: boolean;
  /** Square icon-only button. Requires `label`. */
  declare icon: boolean;
  /** Renders an `<a>` instead of a `<button>`. Any address but one that runs script (`javascript:`). */
  declare href?: string | undefined;
  /** Where an `href` link opens (as on `<a>`); `_blank` adds rel="noopener". */
  declare target?: string | undefined;
  /** Accessible name (required for icon-only buttons). */
  declare label?: string | undefined;
  declare name?: string | undefined;
  declare value?: string | undefined;

  #internals = this.attachInternals();
  /** Disabled by the form: a disabled `<fieldset>` around the button. Not the author's `disabled`, and never written to it. */
  #formDisabled = false;
  formDisabledCallback(disabled: boolean) { this.#formDisabled = disabled; drawFormDisabled(this); }
  /** Not usable now: `disabled`, or a disabled fieldset around it. */
  protected get off(): boolean { return this.disabled || this.#formDisabled; }

  static override get observedAttributes() { return [...super.observedAttributes, ...HOST_ARIA]; }
  override attributeChangedCallback(name: string, old: string | null, value: string | null) {
    super.attributeChangedCallback(name, old, value);
    if (HOST_ARIA.includes(name)) this.requestUpdate();
  }

  // A button sends its value only while it is pressed. After Back, Firefox can give it another field's (kept-state.ts).
  override connectedCallback() { super.connectedCallback(); this.#internals.setFormValue(null); }
  override disconnectedCallback() { this.#follow(); super.disconnectedCallback(); }

  protected override updated(changed: PropertyValues<this>) {
    super.updated(changed);
    const opens = this.popovertarget || this.command?.endsWith('-popover');
    if (opens) this.#follow(this.#target);
    hostAria(this, this.renderRoot.querySelector('.pm-button'), this.label, opens ? this.#shown : undefined);
  }

  /** The popover that it opens: each time that one opens or closes, the button says so. */
  #popover: HTMLElement | null | undefined;
  #redraw = () => this.requestUpdate();
  #follow(popover?: HTMLElement | null) {
    this.#popover?.removeEventListener('toggle', this.#redraw);
    this.#popover = popover;
    popover?.addEventListener('toggle', this.#redraw);
  }

  constructor() {
    super();
    this.type = 'button';
    this.disabled = false;
    this.loading = false;
    this.icon = false;
    // Loading, it is there but cannot be pressed (aria-disabled, so it keeps the focus). Every press is a click that
    // comes through here first, a label's and click() included: it ends before it reaches the app, a form or a link.
    this.addEventListener('click', (e) => { if (this.loading) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  }

  override render() {
    const variant = this.themedValue('variant') ?? 'solid';
    const size = this.themedValue('size') ?? nothing;
    const label = this.label ?? nothing;
    const busy = this.loading ? 'true' : nothing;
    const content = html`<slot name="start">${namedIcon(this.iconStart)}</slot><slot></slot><slot name="end">${namedIcon(this.iconEnd)}</slot>`;
    if (this.href && !this.off) {
      return html`<span class="fit"><a
        part="base"
        class="pm-button"
        href=${appUrl(this.href) ?? nothing}
        target=${this.target ?? nothing}
        rel=${this.target === '_blank' ? 'noopener noreferrer' : nothing}
        data-variant=${variant}
        data-size=${size}
        ?data-icon=${this.icon}
        ?data-loading=${this.loading}
        aria-busy=${busy}
        aria-disabled=${busy}
        aria-label=${label}
        >${content}</a></span>`;
    }
    return html`<span class="fit"><button
      part="base"
      class="pm-button"
      type="button"
      data-variant=${variant}
      data-size=${size}
      ?data-icon=${this.icon}
      ?data-loading=${this.loading}
      ?disabled=${this.off}
      aria-busy=${busy}
      aria-disabled=${busy}
      aria-label=${label}
      @pointerdown=${this.#onDown}
      @click=${this.#onClick}
    >
      ${content}
    </button></span>`;
  }

  #onClick(e: On<HTMLElement, MouseEvent>) {
    if (this.off) return;
    if (this.commandfor || this.popovertarget) return this.#invoke(e.currentTarget);
    const form = this.#internals.form;
    if (!form) return;
    if (this.type === 'submit') {
      // Submit with this element as the submitter so name/value are included.
      if (this.name) {
        const proxy = document.createElement('input');
        proxy.type = 'hidden';
        proxy.name = this.name;
        proxy.value = this.value ?? '';
        form.append(proxy);
        try { form.requestSubmit(); } finally { proxy.remove(); }
      } else form.requestSubmit();
    } else if (this.type === 'reset') {
      form.reset();
    }
  }

  /** The element `commandfor` / `popovertarget` names. */
  get #target(): HTMLElement | null { return byId(this, this.commandfor ?? this.popovertarget); }
  /** That element is a popover and open. */
  get #shown(): boolean { try { return !!this.#target?.matches(':popover-open'); } catch { return false; } }
  // A press outside an open popover closes it before the click arrives (the browser knows its own buttons as the
  // popover's, not this element): that click must leave it closed, not open it again.
  #wasOpen = false;
  #onDown() { this.#wasOpen = this.#shown; }

  /** Mirrors native invoker semantics for the element referenced by commandfor / popovertarget. */
  #invoke(source: HTMLElement) {
    const target = this.#target;
    if (!target) return;
    // It may have come into the page after the button.
    this.requestUpdate();
    const command = this.commandfor ? (this.command ?? '') : 'toggle-popover';
    if (!target.dispatchEvent(Object.assign(new Event('command', { cancelable: true }), { command, source: this }))) return;
    if (target instanceof HTMLDialogElement) {
      if (command === 'show-modal' && !target.open) target.showModal();
      else if (command === 'close') target.close();
      else if (command === 'request-close') target.requestClose?.();
    } else if (target.hasAttribute('popover')) {
      const closedByPress = command === 'toggle-popover' && this.#wasOpen && !target.matches(':popover-open');
      this.#wasOpen = false;
      if (closedByPress) return;
      const act = (from?: { source: HTMLElement }) => {
        if (command === 'toggle-popover') target.togglePopover(from);
        else if (command === 'show-popover') target.showPopover(from);
      };
      // A browser that does not know `source` may refuse it.
      try { if (command === 'hide-popover') target.hidePopover(); else act({ source }); } catch { act(); }
    }
  }
}

defineElement('pm-button', PmButton);

declare global {
  interface HTMLElementTagNameMap {
    'pm-button': PmButton;
  }
}
