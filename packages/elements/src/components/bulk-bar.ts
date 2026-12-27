import { msg as translate } from '../messages';
import toneCss from '../styles/tone';
import { css, html, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import { elementLocale } from '../locale';
import { escapeTaken } from '../top-layer';
import buttonCss from '../styles/button';
import bulkBarCss from '../styles/bulk-bar';
import { lineIcon } from '../named-icon';
import { CLOSE } from '../shapes';
import { focused } from '../focused';

export interface PmBulkBarEvents {
  'pm-clear': void;
}

/**
 * Bulk bar: what can be done with the rows picked in a list or table, shown while at least one is picked.
 *
 * It is the `.pm-bulk-bar` block as an element. Set `count` to the number of picked rows: the bar shows above 0 and
 * goes away at 0, and screen readers hear the new count ("3 selected") without moving focus. Put the actions
 * (buttons) in it. The clear button, or Escape inside the bar, fires `pm-clear` and sets `count` to 0: clear your
 * selection there (cancel the event to keep the bar). A menu or a dialog that is open in the bar has its Escape first.
 * `sticky` keeps it at the bottom of the list while the rows scroll under it, above a tab bar and the on-screen keyboard.
 * @tag pm-bulk-bar
 * @slot - The actions: buttons for what to do with the picked rows.
 * @csspart base - The bar.
 * @csspart count - The "3 selected" text.
 * @csspart clear - The clear button.
 * @fires pm-clear - The selection is to be cleared (the clear button, or Escape in the bar). Cancel it to keep it.
 * @example <pm-bulk-bar count="3"><pm-button size="sm" variant="soft">Archive</pm-button><pm-button size="sm" variant="soft" tone="danger">Delete</pm-button></pm-bulk-bar>
 */
export class PmBulkBar extends PmElement<PmBulkBarEvents> {
  static override componentName = 'bulk-bar';
  static override styles = [...PmElement.styles, toneCss, buttonCss, bulkBarCss, css`
    :host { display: block; }
    :host([sticky]) { position: sticky; inset-block-end: calc(var(--pm-space-4) + max(var(--pm-bottom-inset, 0px), var(--pm-keyboard-inset, 0px))); z-index: 2; }
  `];
  static override properties: PropertyDeclarations = {
    count: { type: Number, reflect: true }, label: {}, clearLabel: { attribute: 'clear-label' }, sticky: { type: Boolean, reflect: true },
    _said: { state: true },
  };
  /** How many rows are picked: the bar shows above 0. */
  declare count: number;
  /** The count as text; `{count}` is filled in (default "{count} selected"). */
  declare label?: string | undefined;
  /** Accessible name of the clear button (default "Clear selection"). */
  declare clearLabel?: string | undefined;
  /** Stay at the bottom of the scrolling list while rows scroll under it. */
  declare sticky: boolean;
  declare _said: string;
  #id = 'bulk';

  constructor() { super(); this.count = 0; this.sticky = false; this._said = ''; }

  /** Fire `pm-clear` and, unless it is cancelled, hide the bar (`count` 0). */
  clear() {
    if (!this.emit('pm-clear', undefined, { cancelable: true })) return;
    // Focus was in the bar, which goes away: hand it back to the page rather than lose it.
    const inside = this.matches(':focus-within');
    this.count = 0;
    const at = focused();
    if (inside && at instanceof HTMLElement) at.blur();
  }

  /** Escape closes what is open in the bar first: a menu of actions, a dialog that asks. */
  #onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || escapeTaken(e, this)) return;
    e.preventDefault();
    this.clear();
  };

  get #text() {
    const n = Number.isFinite(this.count) ? Math.max(0, Math.floor(this.count)) : 0;
    let shown = String(n);
    try { shown = new Intl.NumberFormat(elementLocale(this)).format(n); } catch { /* a locale Intl cannot read: digits */ }
    return (this.label || translate(this, '{count} selected')).replace(/\{count\}/g, shown);
  }

  protected override updated() {
    // The live region is always there and changes after the bar is drawn, so the new count is announced once.
    const said = this.count > 0 ? this.#text : '';
    if (said !== this._said) requestAnimationFrame(() => { this._said = said; });
  }

  override render() {
    const open = this.count > 0;
    return html`<div class="pm-bulk-bar" part="base" role="group" aria-labelledby=${`${this.#id}-n`} ?hidden=${!open} ?data-sticky=${this.sticky}
      @keydown=${this.#onKey}>
      <span class="pm-bulk-count" part="count" id=${`${this.#id}-n`}>${this.#text}</span>
      <div class="pm-bulk-actions"><slot></slot></div>
      <button type="button" class="pm-button" part="clear" data-icon data-variant="ghost" data-tone="neutral" data-size="sm"
        aria-label=${this.clearLabel || translate(this, 'Clear selection')} title=${this.clearLabel || translate(this, 'Clear selection')} @click=${() => this.clear()}>
        ${lineIcon(CLOSE)}
      </button>
    </div>
    <span class="pm-visually-hidden" role="status">${this._said}</span>`;
  }
}

defineElement('pm-bulk-bar', PmBulkBar);

declare global {
  interface HTMLElementTagNameMap {
    'pm-bulk-bar': PmBulkBar;
  }
}
