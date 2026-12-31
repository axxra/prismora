import { commandOf } from '../id-ref';
import toneCss from '../styles/tone';
import { defaultMessage } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PmElement, defineElement } from '../base';
import { openModal, pressOutside, restoreModal, whileModal } from '../top-layer';
import { focusAsked } from '../focused';
import { Presence, type TransitionEvents, type TransitionName } from '../transition';
import { transitionSheet } from '../transition-sheet';
import overlayCss from '../styles/overlay';
import buttonCss from '../styles/button';
import dialogCss from '../styles/dialog';
import sheetCss from '../styles/sheet';
import { inheritedBoolean } from '../attribute-properties';
import { COMPACT_QUERY, enableSheetDrag, isMobile, onMobileChange } from '../sheet';
import { lineIcon } from '../named-icon';
import { CLOSE } from '../shapes';
import { showFilled, slotHidden } from '../slot';

/** What asks to close: the Escape key, a press outside, the close button, a swipe down, or the address of another page while this one stays. */
export type CloseReason = 'escape' | 'backdrop' | 'button' | 'swipe' | 'navigation';

export interface PmDialogEvents extends TransitionEvents {
  'pm-open': void;
  'pm-close': { returnValue: string };
  'pm-request-close': { reason: CloseReason };
}

/**
 * Modal dialog built on native `<dialog>` (focus containment, inert page, Esc, focus return).
 *
 * Open with `el.show()`, the `open` attribute, or an invoker: `<button commandfor="id" command="--open">`. Before
 * the user closes it (Escape, a press outside, the close button, a swipe) it fires `pm-request-close`; cancel that
 * to keep it open, for unsaved changes. `hide()` and `open = false` close it without asking. Android's Back gesture
 * asks too, but the browser lets no page refuse a second one in a row.
 *
 * In a page that stays while its router changes the address to another page's, it closes then, and asks first in the
 * same way. A change after the `?` leaves it open, and so does an address that the app writes for the dialog as it opens:
 * going back from that one closes it. `keep-open` is for a dialog that stays from page to page.
 *
 * As it opens, the focus goes to the first element in it that has `autofocus` and can take it, as in a native `<dialog>`:
 * `<pm-input label="Name" autofocus>`, a native field, a button in the footer, or one of them inside an element of your
 * own. Without one it goes to the close button. A drawer does the same, and a popover, a menu and a detail pane that
 * covers the page do too.
 * Responsive by default (fits narrow screens). With native mobile on (`mobile` here or on an ancestor such as `<html
 * mobile>`, or `setMobile(true)`), phones get a bottom sheet you can swipe down; `mobile-variant="center"` keeps it
 * centred and `mobile-variant="fullscreen"` fills the screen. Same markup on every device.
 * An open dialog that is moved in the page (removed and attached again) stays open and is modal again.
 * @attr {boolean} mobile - Native mobile patterns on phones (inherits from ancestors; `mobile="false"` opts out).
 * @tag pm-dialog
 *
 * Three regions: the header (`heading`, `description` and the close button), the body and the `footer`. When the
 * content is taller than the dialog the body scrolls; the header and the footer stay where they are.
 * @slot - Body.
 * @slot footer - Actions.
 * @fires pm-open - Opened.
 * @fires pm-close - Closed.
 * @fires pm-request-close - The user asked to close it, or went on to another page (cancelable: `preventDefault()` keeps it open). `detail.reason` says how.
 * @fires pm-open-start - It is opening (`detail.waitUntil(promise)` holds the end; see `transition`).
 * @fires pm-open-end - It has opened and its enter transition has finished.
 * @fires pm-close-start - It is closing: still on screen while its exit runs (`detail.waitUntil(promise)` holds it there).
 * @fires pm-close-end - It has closed, after its exit transition.
 * @cssprop --pm-enter-distance - How far it travels as it enters (slides); `--pm-exit-distance` as it leaves.
 * @cssprop --pm-enter-scale - The scale it enters from (`scale`); `--pm-exit-scale` the one it leaves to.
 * @csspart dialog - The native `<dialog>` box (size, padding, background).
 * @csspart title - The heading.
 * @csspart close - The close button.
 * @csspart body - The body: the part that scrolls.
 * @csspart footer - The footer.
 * @example <pm-dialog id="confirm" heading="Delete project?" description="This cannot be undone.">…</pm-dialog>
 */
export class PmDialog extends PmElement<PmDialogEvents> {
  static override componentName = 'dialog';
  static override styles = [...PmElement.styles, toneCss, transitionSheet, overlayCss, buttonCss, dialogCss, sheetCss, css`:host { display: contents; }`];
  static override properties: PropertyDeclarations = {
    open: { type: Boolean, reflect: true },
    heading: {},
    description: {},
    size: { reflect: true },
    dismiss: { reflect: true },
    keepOpen: { type: Boolean, attribute: 'keep-open', reflect: true },
    mobile: { reflect: true, converter: inheritedBoolean },
    mobileVariant: { attribute: 'mobile-variant', reflect: true },
    closeLabel: { attribute: 'close-label' },
    transition: { reflect: true },
    _compact: { state: true },
  };
  /**
   * How it opens and closes: `none`, `fade`, `scale`, `slide-up`, `slide-down`, `slide-start`, `slide-end`, `expand`
   * or `custom` (the app animates in `pm-open-start` and `pm-close-start`). Unset, it scales (a drawer slides from
   * its side, a phone sheet from the bottom).
   */
  declare transition?: TransitionName | undefined;
  /** How it moves when `transition` is not set. */
  protected get roleTransition(): TransitionName { return this.sheet ? 'slide-up' : 'scale'; }
  #presence = new Presence(this, { surface: () => this.dialog, name: () => this.transition ?? this.roleTransition });
  /** Open. Setting it opens or closes it (without `pm-request-close`). */
  declare open: boolean;
  /** Title in the header; it names the dialog. */
  declare heading?: string | undefined;
  /** Text under the title; it describes the dialog. */
  declare description?: string | undefined;
  /** Width: `sm`, `md` (default), `lg` or `full`. */
  declare size?: 'sm' | 'md' | 'lg' | 'full' | undefined;
  /** `any` = click outside or Esc · `closerequest` = Esc only · `none` = only explicit close. */
  declare dismiss: 'any' | 'closerequest' | 'none';
  /** Stay open when the address becomes that of another page. */
  declare keepOpen: boolean;
  /** Native mobile patterns on phones; not set means as the ancestors say, `false` opts out. */
  declare mobile?: boolean | undefined;
  /** Phone layout when native mobile is on: bottom `sheet` (default), `center`, or `fullscreen`. */
  declare mobileVariant?: 'sheet' | 'center' | 'fullscreen' | undefined;
  /** Accessible name of the close button (default "Close"). */
  declare closeLabel: string;
  declare _compact: boolean;
  #mq?: MediaQueryList | undefined;
  #undrag?: (() => void) | undefined;
  #onMq = () => { this._compact = !!this.#mq?.matches && isMobile(this); };
  /** True when this dialog renders as a bottom sheet right now. */
  protected get sheet() { return this._compact && (this.mobileVariant ?? 'sheet') === 'sheet'; }
  /** The edge it is anchored to, written to `data-side` (a drawer); none for a dialog. */
  protected get edge(): string | undefined { return undefined; }
  /** The class of the native `<dialog>`, which picks its stylesheet rules. */
  protected get cls() { return 'pm-dialog'; }
  #titleId = 'dlg-title';
  #descId = 'dlg-desc';

  constructor() {
    super();
    this.open = false;
    this._compact = false;
    this.dismiss = 'closerequest';
    this.keepOpen = false;
    this.closeLabel = 'Close';
    // On its way out it takes no more presses of a person: the second click of a double click on "Save" would save twice.
    const late = (e: MouseEvent | KeyboardEvent) => {
      if (!this.#presence.closing || !e.isTrusted || ('key' in e && e.key !== 'Enter')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    this.addEventListener('click', late, { capture: true });
    this.addEventListener('keydown', late, { capture: true });
    // Invoker commands: <button commandfor="my-dialog" command="--open|--close|--toggle">
    this.addEventListener('command', (e) => {
      const cmd = commandOf(e);
      if (cmd === '--open' || cmd === 'show-modal') this.show();
      else if (cmd === '--close' || cmd === 'close') void this.hide();
      else if (cmd === 'request-close') void this.#request('button');
      else if (cmd === '--toggle') this.toggle();
    });
  }

  get dialog() {
    return this.renderRoot?.querySelector('dialog') ?? null;
  }

  /**
   * Open it. On a dialog that is open already it makes sure it is modal (see `connectedCallback`). On one that is
   * closing it stays open: a close still running its exit transition is called off, and one that has closed but not
   * yet said so (its `close` event comes in a later task) opens again.
   */
  show() {
    this.#onMq();
    const d = this.dialog;
    // Said before the events below: one that closes it again there has the last word.
    const told = this.open;
    this.open = true;
    const wasClosing = this.#presence.closing;
    this.#presence.cancel();
    if (wasClosing) void this.#presence.opened();
    if (told && d?.isConnected && !d.open) {
      openModal(d);
      focusAsked(d);
      this.#watch(d);
      this.emit('pm-open');
      if (this.open && !this.#presence.closing) void this.#presence.opened();
    }
    if (d && restoreModal(d)) focusAsked(d);
  }
  #unwatch?: VoidFunction | undefined;
  /** What asks to close it while it is open: Escape, and another page's address. */
  #watch(d: HTMLDialogElement) {
    this.#unwatch?.();
    this.#unwatch = whileModal(d, this, (reason) => { if (reason === 'escape' ? this.dismiss !== 'none' : !this.keepOpen) void this.#request(reason); });
  }
  /**
   * Close it without asking (no `pm-request-close`): it stays on screen, modal, while its exit transition runs (and
   * any promise handed to `pm-close-start`'s `waitUntil`), then closes. `returnValue` goes to `pm-close`.
   */
  async hide(returnValue = '') {
    const d = this.dialog;
    if (!d?.open) { this.open = false; return; }
    // Closing already (Escape came first): done when that is, so what the caller does next finds it closed.
    if (this.#presence.closing) { await this.#presence.left; return; }
    await this.#presence.close(() => d.close(returnValue));
  }
  /** Open it when closed, close it when open. */
  toggle() { if (this.open) void this.hide(); else this.show(); }
  /** The same as `hide()`. */
  close(returnValue = '') { return this.hide(returnValue); }

  /** The user asked to close: ask the page with `pm-request-close`, and close unless it said no. */
  #ask(reason: CloseReason): boolean {
    return !!this.dialog?.open && !this.#presence.closing && this.emit('pm-request-close', { reason }, { cancelable: true });
  }
  async #request(reason: CloseReason) { if (this.#ask(reason)) await this.hide(); }

  override connectedCallback() {
    super.connectedCallback();
    if (typeof matchMedia === 'function') {
      this.#mq ??= matchMedia(COMPACT_QUERY);
      this.#mq.addEventListener('change', this.#onMq);
      this.#onMq();
    }
    this.#offMobile = onMobileChange(this.#onMq);
    // Moved in the page while open (an app that moves a view): it is still open, so it is modal again, without a
    // second `pm-open`. The browser dropped it from the top layer when it left the page.
    const d = this.dialog;
    if (this.open && d?.open) { if (restoreModal(d)) focusAsked(d); this.#watch(d); }
    // Lit can finish an update while detached. Reconcile the requested state and reinstall sheet gestures.
    this.requestUpdate('open');
  }
  #offMobile?: (() => void) | undefined;
  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#mq?.removeEventListener('change', this.#onMq);
    this.#offMobile?.();
    this.#undrag?.();
    this.#undrag = undefined;
    this.#unwatch?.();
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (changed.has('mobile')) this.#onMq();
  }

  protected override updated(changed: PropertyValues<this>) {
    super.updated(changed);
    const d = this.dialog;
    if (!d?.isConnected) return;
    if (!this.#undrag) this.#undrag = enableSheetDrag(d, () => void this.hide(), { enabled: () => this.dismiss !== 'none', canDismiss: () => this.#ask('swipe') });
    // Told to open while it goes away: the native dialog is open until the end of that, and is to stay so.
    const stays = this.#presence.closing && changed.get('open') === false;
    if (!changed.has('open') || (this.open === d.open && !stays)) return;
    if (this.open) this.show();
    else void this.hide();
  }

  #onClose = () => {
    const d = this.dialog;
    // Opened again before this close was heard (see `show`): it is not closed.
    if (d?.open) return;
    this.#unwatch?.();
    this.open = false;
    this.emit('pm-close', { returnValue: d?.returnValue ?? '' });
    if (d) d.returnValue = '';
  };

  #onCancel = (e: Event) => {
    e.preventDefault();
    if (this.dismiss === 'none') return;
    void this.#request('escape');
  };

  // A press outside is handled here, not by the browser's light dismiss (`closedby="any"`), so it can be refused.
  #outside = pressOutside(() => this.dismiss === 'any', () => void this.#request('backdrop'));

  override render() {
    return html`<dialog
      part="dialog"
      class=${this.cls}
      data-transition=${ifDefined(this.transition)}
      data-size=${ifDefined(this.size)}
      data-side=${ifDefined(this.edge)}
      ?data-sheet=${this.sheet}
      ?data-fullscreen=${this._compact && this.mobileVariant === 'fullscreen'}
      aria-labelledby=${ifDefined(this.heading ? this.#titleId : undefined)}
      aria-describedby=${ifDefined(this.description ? this.#descId : undefined)}
      closedby=${this.dismiss === 'none' ? 'none' : 'closerequest'}
      @close=${this.#onClose}
      @cancel=${this.#onCancel}
      @pointerdown=${this.#outside.down}
      @click=${this.#outside.click}
    >
      ${this.heading || this.description
        ? html`<header role="presentation" style="padding-inline-end:${this.dismiss === 'none' ? '0' : '2.25rem'}">
            ${this.heading ? html`<h1 class="pm-dialog-title" id=${this.#titleId} part="title">${this.heading}</h1>` : nothing}
            ${this.description ? html`<p class="pm-dialog-description" id=${this.#descId}>${this.description}</p>` : nothing}
          </header>`
        : nothing}
      ${this.dismiss === 'none'
        ? nothing
        : html`<button type="button" part="close" class="pm-button pm-dialog-close" data-variant="ghost" data-tone="neutral" data-size="sm" data-icon
            aria-label=${defaultMessage(this, 'close-label', this.closeLabel, 'Close')}
            @click=${() => void this.#request('button')}>${lineIcon(CLOSE)}</button>`}
      <div class="pm-dialog-body" part="body"><slot></slot></div>
      <footer role="presentation" part="footer" .hidden=${slotHidden(this, 'footer')}>
        <slot name="footer" @slotchange=${showFilled}></slot>
      </footer>
    </dialog>`;
  }
}

defineElement('pm-dialog', PmDialog);

declare global {
  interface HTMLElementTagNameMap {
    'pm-dialog': PmDialog;
  }
}
