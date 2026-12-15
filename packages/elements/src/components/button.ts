import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PmElement, type Size, type Variant, defineElement } from '../base';
import buttonCss from '../styles/button';
import { namedIcon } from '../named-icon';
import { drawFormDisabled } from '../form-disabled';

/**
 * Button for actions, or a link styled as a button when `href` is set.
 * @tag pm-button
 * @slot - Label.
 * @slot start - Leading icon.
 * @slot end - Trailing icon.
 * @csspart base - The native button / anchor.
 *
 * Invokes other elements like a native button: `commandfor` + `command`
 * (`--open`, `--close`, `--toggle`, `show-modal`, `close`, `toggle-popover`, …) or `popovertarget`.
 *
 * @example <pm-button variant="soft" tone="danger">Delete</pm-button>
 */
export class PmButton extends PmElement {
  static override componentName = 'button';
  static override themed = ['variant', 'size'];
  static formAssociated = true;
  static override styles = [...PmElement.styles, buttonCss,
    // In a joined group (pm-button-group): flat on neumorphic, where the group rises as one; its own shadow elsewhere.
    // The seam between joined buttons without a border of their own, as .pm-button-group draws it (button.css).
    css`
      :host { display: inline-flex; vertical-align: middle; }
      :host([hidden]) { display: none; }
      .pm-button { inline-size: 100%; }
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
  /** Shows a spinner and blocks interaction while keeping the width. */
  declare loading: boolean;
  /** Square icon-only button. Requires `label`. */
  declare icon: boolean;
  /** Renders an `<a>` instead of a `<button>`. */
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

  constructor() {
    super();
    this.type = 'button';
    this.disabled = false;
    this.loading = false;
    this.icon = false;
  }

  override render() {
    const variant = this.themedValue('variant') ?? 'solid';
    const size = this.themedValue('size');
    const content = html`<slot name="start">${namedIcon(this.iconStart)}</slot><slot></slot><slot name="end">${namedIcon(this.iconEnd)}</slot>`;
    if (this.href && !this.off) {
      return html`<a
        part="base"
        class="pm-button"
        href=${this.href}
        target=${ifDefined(this.target)}
        rel=${ifDefined(this.target === '_blank' ? 'noopener noreferrer' : undefined)}
        data-variant=${variant}
        data-size=${ifDefined(size)}
        ?data-icon=${this.icon}
        aria-label=${ifDefined(this.label)}
        >${content}</a
      >`;
    }
    return html`<button
      part="base"
      class="pm-button"
      type="button"
      data-variant=${variant}
      data-size=${ifDefined(size)}
      ?data-icon=${this.icon}
      ?data-loading=${this.loading}
      ?disabled=${this.off}
      aria-busy=${this.loading ? 'true' : nothing}
      aria-label=${ifDefined(this.label)}
      @pointerdown=${this.#onDown}
      @click=${this.#onClick}
    >
      ${content}
    </button>`;
  }

  #onClick() {
    if (this.off || this.loading) return;
    if (this.commandfor || this.popovertarget) {
      this.#invoke();
      return;
    }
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
        form.requestSubmit();
        proxy.remove();
      } else {
        form.requestSubmit();
      }
    } else if (this.type === 'reset') {
      form.reset();
    }
  }

  /** The element `commandfor` / `popovertarget` names. */
  get #target(): HTMLElement | null {
    const id = this.commandfor ?? this.popovertarget;
    return id ? ((this.getRootNode() as Document | ShadowRoot).getElementById?.(id) ?? document.getElementById(id)) : null;
  }
  // A press outside an open popover closes it before the click arrives (the browser knows its own buttons as the
  // popover's, not this element): that click must leave it closed, not open it again.
  #wasOpen = false;
  #onDown = () => { try { this.#wasOpen = !!this.#target?.matches(':popover-open'); } catch { this.#wasOpen = false; } };

  /** Mirrors native invoker semantics for the element referenced by commandfor / popovertarget. */
  #invoke() {
    const target = this.#target;
    if (!target) return;
    const command = this.commandfor ? (this.command ?? '') : 'toggle-popover';
    const source = this.renderRoot.querySelector<HTMLElement>('.pm-button') ?? this;
    const ev = Object.assign(new Event('command', { cancelable: true }), { command, source: this });
    if (!target.dispatchEvent(ev)) return;
    if (target instanceof HTMLDialogElement) {
      if (command === 'show-modal' && !target.open) target.showModal();
      else if (command === 'close') target.close();
      else if (command === 'request-close') (target as HTMLDialogElement & { requestClose?: (() => void) | undefined }).requestClose?.();
    } else if (target.hasAttribute('popover')) {
      const p = target as HTMLElement & { togglePopover(o?: unknown): boolean; showPopover(o?: unknown): void };
      const closedByPress = this.#wasOpen && !p.matches(':popover-open');
      this.#wasOpen = false;
      if (command === 'toggle-popover' && closedByPress) return;
      const opts = { source };
      try {
        if (command === 'toggle-popover') p.togglePopover(opts);
        else if (command === 'show-popover') p.showPopover(opts);
        else if (command === 'hide-popover') p.hidePopover();
      } catch {
        if (command === 'toggle-popover') p.togglePopover();
        else if (command === 'show-popover') p.showPopover();
      }
    }
  }
}

defineElement('pm-button', PmButton);

declare global {
  interface HTMLElementTagNameMap {
    'pm-button': PmButton;
  }
}
