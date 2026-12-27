import { composing, held } from './composing';
import type { On } from './listener';
import { html, nothing, type ReactiveController, type ReactiveControllerHost, type TemplateResult } from 'lit';
import { msg } from './messages';
import { fold, type OptionText } from './option-text';
import { enableSheetDrag } from './sheet';
import { attachBelow, hidePopup, placeBelow, showPopup } from './floating';
import { nextId } from './id';
import { PanelPresence } from './transition';
import { lineIcon } from './named-icon';
import { CHECK } from './shapes';

/** One choice of a {@link ListPicker}. */
export interface PickerOption extends OptionText {
  value: string;
  label: string;
  /** Shown before the label (a flag, an icon character); not read out. */
  lead?: string | undefined;
  /** Shown after the label, muted (a calling code, a count). */
  hint?: string | undefined;
  disabled?: boolean | undefined;
}

export interface ListPickerConfig {
  options(): PickerOption[];
  /** The value of the option on show; undefined when none is. */
  value(): string | undefined;
  choose(value: string): void;
  /** Accessible name of the list. */
  label(): string;
  /** A search field at the top of the list (long lists: countries, time zones). */
  searchable?(): boolean;
  /** The list closed: `chosen` when an option was picked (an inline editor cancels otherwise). */
  closed?(chosen: boolean): void;
}

type Host = ReactiveControllerHost & HTMLElement & { renderRoot: HTMLElement | DocumentFragment };


/**
 * The themed list a select-like control opens: Prismora's listbox popup (a bottom sheet on phones) instead of the
 * platform's own menu, which no theme reaches. The control renders its trigger button and `picker.render()`, and
 * hands the trigger's keys to `picker.onKey`.
 *
 * - The trigger is a `role="combobox"` button (`picker.triggerAttrs()` gives what it needs); focus stays on it, or
 *   moves to the search field when there is one and a fine pointer (a phone keeps its keyboard down until asked).
 * - Keys: ArrowDown / ArrowUp / Enter / Space / Alt+ArrowDown open; in the list ArrowUp / ArrowDown, Home / End,
 *   PageUp / PageDown move, letters jump to the next match (as a native select does), Enter or Space chooses,
 *   Escape closes and keeps the value, Tab closes.
 * - A click outside closes it (focus leaving the control).
 */
export class ListPicker implements ReactiveController {
  open = false;
  query = '';
  /** Index of the active row among {@link rows}. */
  active = -1;
  readonly id: string;
  #host: Host;
  #cfg: ListPickerConfig;
  #anchor?: HTMLElement | undefined;
  #detach?: (() => void) | undefined;
  #chosen = false;
  #typed = '';
  #typedAt = 0;
  /** The popup's transition and its events, on the control. */
  #panel: PanelPresence;

  // A table can have several pickers in one shadow root. Single-picker controls pass
  // a fixed local ID so their SSR popup and the hydrated controller always agree.
  constructor(host: Host, cfg: ListPickerConfig, id = nextId('pick')) {
    this.id = id;
    this.#host = host;
    this.#cfg = cfg;
    this.#panel = new PanelPresence(host, () => 'scale');
    host.addController(this);
  }

  hostConnected() { this.#host.addEventListener('focusout', this.#onFocusOut); }
  hostDisconnected() {
    this.#host.removeEventListener('focusout', this.#onFocusOut);
    this.#detach?.();
    this.#detach = undefined;
    this.#panel.disconnect();
    this.open = false;
  }

  #onFocusOut = () => { queueMicrotask(() => { if (!this.#host.matches(':focus-within')) this.close(); }); };

  get #searchable() { return this.#cfg.searchable?.() ?? false; }

  /** The rows on show: every option, or those matching the search. */
  rows(): PickerOption[] {
    const all = this.#cfg.options();
    const words = fold(this.query).split(/\s+/).filter(Boolean);
    if (!words.length) return all;
    return all.filter((o) => { const text = fold(`${o.label} ${o.hint ?? ''} ${o.keywords ?? ''} ${o.lang ?? ''} ${o.value}`); return words.every((w) => text.includes(w)); });
  }

  /** What the trigger button carries: its role and its link to the list. */
  triggerAttrs(cfg?: ListPickerConfig) {
    if (cfg) this.#cfg = cfg;
    return {
      expanded: String(this.open),
      controls: `${this.id}-list`,
      active: this.open && !this.#searchable && this.rows()[this.active] ? `${this.id}-${this.active}` : undefined,
    };
  }

  show(anchor: HTMLElement) {
    if (this.open) return;
    this.#anchor = anchor;
    this.open = true;
    this.query = '';
    const rows = this.rows();
    const value = this.#cfg.value();
    const at = rows.findIndex((o) => o.value === value);
    this.active = at >= 0 ? at : rows.findIndex((o) => !o.disabled);
    this.#host.requestUpdate();
    if (this.#searchable && matchMedia('(pointer: fine)').matches) {
      void this.#host.updateComplete.then(() => this.#search()?.focus());
    }
  }

  close(focus = false) {
    if (!this.open) return;
    this.open = false;
    this.query = '';
    this.#host.requestUpdate();
    if (focus) this.#anchor?.focus();
    const chosen = this.#chosen;
    this.#chosen = false;
    this.#cfg.closed?.(chosen);
  }

  toggle(anchor: HTMLElement) { if (this.open) this.close(); else this.show(anchor); }

  #search() { return this.#host.renderRoot.querySelector<HTMLInputElement>(`#${this.id}-search`); }

  #pick(o: PickerOption | undefined) {
    if (!o || o.disabled) return;
    if (o.value !== this.#cfg.value()) this.#cfg.choose(o.value);
    this.#chosen = true;
    this.close(true);
  }

  #move(rows: PickerOption[], to: number) {
    if (!rows.length) return;
    const dir = to >= this.active ? 1 : -1;
    let i = Math.min(Math.max(to, 0), rows.length - 1);
    while (rows[i]?.disabled) i += dir;
    if (rows[i]) { this.active = i; this.#host.requestUpdate(); }
  }

  /** Letters typed in quick succession jump to the next option that starts with them. */
  #typeahead(rows: PickerOption[], key: string): boolean {
    const now = Date.now();
    this.#typed = now - this.#typedAt > 700 ? key : this.#typed + key;
    this.#typedAt = now;
    const q = fold(this.#typed);
    const same = this.#typed.length > 1 && [...this.#typed].every((c) => c === this.#typed[0]);
    const start = this.#typed.length === 1 || same ? this.active + 1 : Math.max(this.active, 0);
    for (let n = 0; n < rows.length; n++) {
      const i = (start + n) % rows.length;
      const o = rows[i];
      if (o && !o.disabled && fold(o.label).startsWith(same ? q.charAt(0) : q)) { this.active = i; this.#host.requestUpdate(); return true; }
    }
    return false;
  }

  /** Keys of the trigger, `anchor`, or without one those of the search field. */
  onKey = (e: KeyboardEvent, anchor?: HTMLElement) => {
    if (composing(e) || held(e)) return;
    const inSearch = !anchor;
    const typing = !inSearch && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
    if (!this.open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); if (anchor) this.show(anchor); return; }
      // Letters on a closed picker choose the next match at once, as a native select does.
      if (anchor && typing) {
        const before = this.active;
        const rows = this.rows();
        this.active = rows.findIndex((o) => o.value === this.#cfg.value());
        if (this.#typeahead(rows, e.key)) { e.preventDefault(); const o = rows[this.active]; if (o && o.value !== this.#cfg.value()) this.#cfg.choose(o.value); }
        else this.active = before;
      }
      return;
    }
    const rows = this.rows();
    const page = 8;
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); if (e.altKey) return; this.#move(rows, this.active + 1); break;
      case 'ArrowUp': e.preventDefault(); if (e.altKey) { this.#pick(rows[this.active]); return; } this.#move(rows, this.active - 1); break;
      case 'PageDown': e.preventDefault(); this.#move(rows, this.active + page); break;
      case 'PageUp': e.preventDefault(); this.#move(rows, this.active - page); break;
      case 'Home': if (inSearch) return; e.preventDefault(); this.active = -1; this.#move(rows, 0); break;
      case 'End': if (inSearch) return; e.preventDefault(); this.active = rows.length; this.#move(rows, rows.length - 1); break;
      case 'Enter': e.preventDefault(); this.#pick(rows[this.active]); break;
      case ' ': if (inSearch) return; e.preventDefault(); this.#pick(rows[this.active]); break;
      case 'Escape': e.preventDefault(); e.stopPropagation(); this.close(true); break;
      case 'Tab': this.close(); break;
      default:
        if (typing && this.#typeahead(rows, e.key)) e.preventDefault();
    }
  };

  hostUpdated() {
    const popup = this.#host.renderRoot.querySelector<HTMLElement>(`#${this.id}`);
    // Its control is not drawn any more (the cell or the column is gone): there is nothing to choose for.
    if (!popup) { this.close(); return; }
    this.#panel.sync(popup);
    if (this.open && this.#anchor) {
      showPopup(popup);
      // Attached, it follows a scroll and a resize. What the host has just drawn may have moved the control too.
      if (this.#detach && !popup.hasAttribute('data-sheet')) placeBelow(popup, this.#anchor, {});
      this.#detach ??= attachBelow(popup, this.#anchor, { sheet: true, drag: (el) => enableSheetDrag(el, () => this.close(true)) });
      popup.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest' });
    } else {
      this.#detach?.();
      this.#detach = undefined;
      hidePopup(popup);
    }
  }

  /** The popup: search field (when searchable) and the list. */
  render(): TemplateResult {
    const rows = this.open ? this.rows() : [];
    const value = this.#cfg.value();
    const searchable = this.#searchable;
    const none = this.open && !rows.length ? msg(this.#host, this.query ? 'No results' : 'Nothing here') : '';
    return html`<div class="pm-listbox-popup pm-picker-panel" id=${this.id} popover="manual" part="popup"
      @pointerdown=${(e: Event) => { if (!(e.target instanceof HTMLInputElement)) e.preventDefault(); }}>
      <div class="pm-listbox-title" aria-hidden="true">${this.#cfg.label()}</div>
      ${searchable ? html`<div class="pm-listbox-search"><input class="pm-input" data-size="sm" type="search" id="${this.id}-search"
        placeholder=${msg(this.#host, 'Search…')} aria-label=${msg(this.#host, 'Search {label}', { label: this.#cfg.label() })} role="combobox" aria-expanded="true" aria-autocomplete="list"
        aria-controls="${this.id}-list" aria-activedescendant=${rows[this.active] ? `${this.id}-${this.active}` : nothing}
        autocomplete="off" spellcheck="false" .value=${this.query}
        @input=${(e: On<HTMLInputElement>) => { this.query = e.currentTarget.value; this.active = this.rows().findIndex((o) => !o.disabled); this.#host.requestUpdate(); }}
        @keydown=${(e: KeyboardEvent) => this.onKey(e)} /></div>` : nothing}
      <ul class="pm-listbox" role="listbox" id="${this.id}-list" aria-label=${this.#cfg.label()}>
        ${rows.map((o, i) => html`<li class="pm-option" role="option" lang=${o.lang || nothing} dir=${o.dir || nothing} id="${this.id}-${i}" aria-selected=${String(o.value === value)}
          aria-disabled=${o.disabled ? 'true' : nothing} ?data-active=${i === this.active}
          @pointermove=${() => { if (this.active !== i && !o.disabled) { this.active = i; this.#host.requestUpdate(); } }}
          @click=${() => this.#pick(o)}>
          <span class="pm-option-check">${lineIcon(CHECK)}</span>
          ${o.lead ? html`<span class="pm-option-lead" aria-hidden="true">${o.lead}</span>` : nothing}
          <span class="pm-option-label">${o.label}</span>
          ${o.hint ? html`<span class="pm-option-hint">${o.hint}</span>` : nothing}</li>`)}
      </ul>
      <div class=${none ? 'pm-listbox-empty' : nothing} role="status">${none}</div>
    </div>`;
  }
}
