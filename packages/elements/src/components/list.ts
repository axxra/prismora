import { closestTarget } from '../id-ref';
import type { On } from '../listener';
import { appUrl } from '../safe-url';
import toneCss from '../styles/tone';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import { isSentence } from '../sentence';
import { slotState } from '../slot';
import listCss from '../styles/list';
import { msg as translate } from '../messages';
import { lineIcon, namedIcon } from '../named-icon';
import { MORE } from '../shapes';

/**
 * List of rows (settings, inboxes, contacts, search results). Rows have leading media, a heading, a description and
 * trailing meta or actions. `divided` adds separators, `bordered` a frame.
 * @tag pm-list
 * @slot - `pm-list-item` elements.
 * @example <pm-list bordered divided><pm-list-item heading="Ada Lovelace" description="ada@example.com"></pm-list-item></pm-list>
 */
export class PmList extends PmElement {
  static override componentName = 'list';
  // The frame knows its own inset. Slotted rows follow live changes without observers or a per-row render.
  static override styles = [...PmElement.styles, listCss, css`
    :host { display: block; }
    .pm-list[data-bordered] { --_edge: max(0px, min(var(--pm-radius-surface), var(--pm-space-6)) - var(--pm-space-1) - var(--pm-border-width, 1px)); }
    .pm-list[data-divided] {
      & ::slotted(pm-list-item) { --_joined: none; border-radius: var(--_edge, min(var(--pm-radius-control), var(--pm-space-6))); }
      & ::slotted(pm-list-item:not(:nth-child(1 of pm-list-item:not([hidden])))) {
        border-start-start-radius: 0; border-start-end-radius: 0;
        background: linear-gradient(var(--pm-sf-groove-lit) 0 0) top / 100% 1px no-repeat;
      }
      & ::slotted(pm-list-item:not(:nth-last-child(1 of pm-list-item:not([hidden])))) {
        border-end-start-radius: 0; border-end-end-radius: 0;
        border-block-end: var(--pm-border-width, 1px) solid var(--pm-sf-groove);
      }
    }
  `];
  static override properties: PropertyDeclarations = { divided: { type: Boolean, reflect: true }, bordered: { type: Boolean, reflect: true }, label: {} };
  /** Lines between rows. Outer corners follow the inside of a bordered list. */
  declare divided: boolean;
  /** Border around the list. */
  declare bordered: boolean;
  /** Accessible name of the list. */
  declare label?: string | undefined;
  constructor() { super(); this.divided = false; this.bordered = false; }
  override render() {
    return html`<div class="pm-list" part="base" role="list" aria-label=${this.label ?? nothing} ?data-divided=${this.divided} ?data-bordered=${this.bordered}><slot></slot></div>`;
  }
}

export interface PmListItemEvents {
  'pm-swipe': { side: 'start' | 'end' | null };
  'pm-select': { value: string | undefined };
}

/**
 * One list row. With `href` the row is a link; with `interactive` it is a button that fires `pm-select`.
 *
 * The description of such a row is one line, as a press shows the rest. Any other row shows all of its text.
 *
 * `tone` colours the row's text and leading icon (`tone="danger"` for "Sign out" or "Delete account"); the
 * description and the trailing meta stay muted.
 *
 * Swipe actions (mail, chat and task apps): put buttons in the `swipe-start` / `swipe-end` slots. On touch screens
 * the row slides sideways to reveal them (one open row per list; a tap elsewhere closes it). They never depend on
 * swiping: the "…" button at the end of the row opens it with a click (one side after the other), moving keyboard or
 * screen reader focus onto an action opens the row to that side, and `open` / `close()` control it from code.
 * @tag pm-list-item
 * @slot swipe-start - Actions revealed by swiping toward the end (e.g. Archive, Mark read).
 * @slot swipe-end - Actions revealed by swiping toward the start (e.g. Delete).
 * @csspart more - The "…" button of a row with swipe actions.
 * @fires pm-swipe - The row opened to a side (or closed: `detail.side` is null).
 * @slot start - Leading avatar, icon or checkbox.
 * @slot - Extra content under the description.
 * @slot end - Trailing meta, badge or actions.
 * @fires pm-select - An interactive row was activated.
 * @csspart swipe - The box around a row with swipe actions, which hides what is beside the row.
 * @csspart actions-start - The actions at the start of the row, seen while it is pulled aside.
 * @csspart actions-end - The actions at the end of the row, seen while it is pulled aside.
 * @example <pm-list-item heading="Notifications" description="Email and push"><pm-switch slot="end" label="Notifications" hide-label></pm-switch></pm-list-item>
 */
export class PmListItem extends PmElement<PmListItemEvents> {
  static override componentName = 'list-item';
  static override styles = [...PmElement.styles, toneCss, listCss, css`
    :host { display: block; border-radius: min(var(--pm-radius-control), var(--pm-space-6)); }
    .pm-list-item, .pm-list-swipe { border-radius: inherit; }
    slot[data-text] { display: block; }
  `];
  static override properties: PropertyDeclarations = { iconStart: { attribute: 'icon-start', reflect: true }, iconEnd: { attribute: 'icon-end', reflect: true },
    heading: {}, description: {}, href: {}, target: {}, value: {}, interactive: { type: Boolean }, selected: { type: Boolean, reflect: true }, disabled: { type: Boolean, reflect: true },
    open: { reflect: true }, _drag: { state: true },
  };
  /** Which swipe actions are showing: `start`, `end`, or none. */
  declare open?: 'start' | 'end' | null | undefined;
  declare _drag?: number | undefined;
  /** Registered icon name shown before the content (see `registerIcons`); a `start` slot overrides it. */
  declare iconStart?: string | undefined;
  /** Registered icon name shown after the content (see `registerIcons`); an `end` slot overrides it. */
  declare iconEnd?: string | undefined;
  declare heading?: string | undefined;
  declare description?: string | undefined;
  /** Make the whole row a link. Any address but one that runs script (`javascript:`). */
  declare href?: string | undefined;
  /** Open a link in the current tab or in an isolated tab. */
  declare target?: '_blank' | '_self' | undefined;
  declare value?: string | undefined;
  /** Make the whole row a button. */
  declare interactive: boolean;
  declare selected: boolean;
  declare disabled: boolean;
  constructor() { super(); this.interactive = false; this.selected = false; this.disabled = false; }
  override connectedCallback() {
    super.connectedCallback();
    this.setAttribute('role', 'listitem');
    this.addEventListener('focusin', this.#onFocus);
  }
  override disconnectedCallback() {
    this.#start = undefined;
    this._drag = undefined;
    this.#stopWatching();
    super.disconnectedCallback();
  }

  #resize?: ResizeObserver | undefined;
  #stopWatching() {
    this.#resize?.disconnect();
    this.#resize = undefined;
    this.ownerDocument.removeEventListener('pointerdown', this.#outside, true);
  }

  // The strip exists only after the first render. Resize the reveal without replacing the row or firing pm-swipe.
  #position = () => {
    const strip = this.renderRoot.querySelector<HTMLElement>('.pm-list-swipe');
    if (!strip) return;
    const offset = this._drag ?? (this.open === 'start' ? this.#width('start') : this.open === 'end' ? -this.#width('end') : 0);
    const x = `${offset}px`;
    if (strip.style.getPropertyValue('--_x') !== x) strip.style.setProperty('--_x', x);
  };

  /** Hide the swipe actions. */
  close() { this.open = null; }
  get #hasSwipe() { return !!this.querySelector(':scope > [slot="swipe-start"], :scope > [slot="swipe-end"]'); }
  /** +1 in left-to-right text, -1 in right-to-left (swipe offsets are logical). */
  get #dir() { return getComputedStyle(this).direction === 'rtl' ? -1 : 1; }
  #width(side: 'start' | 'end') {
    if (!this.querySelector(`:scope > [slot="swipe-${side}"]`)) return 0;
    return this.renderRoot.querySelector<HTMLElement>(`.pm-list-actions[data-side="${side}"]`)?.offsetWidth ?? 0;
  }
  #onFocus = (e: FocusEvent) => {
    const slot = closestTarget(e, '[slot^="swipe-"]')?.getAttribute('slot');
    if (slot === 'swipe-start' || slot === 'swipe-end') this.open = slot === 'swipe-start' ? 'start' : 'end';
  };
  #outside = (e: Event) => { if (!e.composedPath().includes(this)) this.close(); };
  #start?: { x: number; y: number; base: number; id: number; dir: number; max: number; min: number; swiping: boolean } | undefined;
  #onDown = (e: PointerEvent) => {
    this.#swiped = false;
    if (e.pointerType === 'mouse' || this.disabled || !e.isPrimary) return;
    const max = this.#width('start'), min = -this.#width('end');
    const base = this.open === 'start' ? max : this.open === 'end' ? min : 0;
    this.#start = { x: e.clientX, y: e.clientY, base, id: e.pointerId, dir: this.#dir, max, min, swiping: false };
  };
  #onMove = (e: On<HTMLElement, PointerEvent>) => {
    const s = this.#start;
    if (!s || e.pointerId !== s.id) return;
    const dx = (e.clientX - s.x) * s.dir, dy = e.clientY - s.y;
    if (!s.swiping) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { this.#start = undefined; return; } // scrolling the page
      if (Math.abs(dx) < 8) return;
      s.swiping = true;
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer already released */ }
    }
    const { max, min } = s;
    let x = s.base + dx;
    // Rubber band past the actions.
    if (x > max) x = max + (x - max) / 4; else if (x < min) x = min + (x - min) / 4;
    this._drag = x;
  };
  #onUp = (e: PointerEvent) => {
    const s = this.#start;
    if (!s || e.pointerId !== s.id) return;
    this.#start = undefined;
    if (!s.swiping || this._drag === undefined) return;
    const x = this._drag;
    this._drag = undefined;
    if (e.type === 'pointercancel') return;
    this.open = s.max && x > s.max / 2 ? 'start' : s.min && x < s.min / 2 ? 'end' : null;
    // A swipe is not a tap: keep the row's link or button from activating (cleared by the next press).
    this.#swiped = e.type === 'pointerup';
  };
  #swiped = false;
  #onClick = {
    handleEvent: (e: Event) => {
      if (this.#swiped) { this.#swiped = false; e.preventDefault(); e.stopPropagation(); return; }
      if (closestTarget(e, '.pm-list-more')) {
        e.stopPropagation(); // The row under it does nothing with this click.
        const sides = (['end', 'start'] as const).filter((side) => this.#width(side));
        this.open = sides[this.open ? sides.indexOf(this.open) + 1 : 0] ?? null;
      }
      else if (closestTarget(e, '[slot^="swipe-"]')) queueMicrotask(() => this.close());
      // A tap on an open row closes it instead of activating it.
      else if (this.open) { e.preventDefault(); e.stopPropagation(); this.close(); }
    },
    capture: true,
  };
  protected override updated(changed: PropertyValues<this>) {
    super.updated(changed);
    if (!this.isConnected) return;
    if (this.open || changed.has('open') || changed.has('_drag')) this.#position();
    if (this.open && this.#hasSwipe) {
      if (!this.#resize) {
        this.#resize = new ResizeObserver(this.#position);
        for (const actions of this.renderRoot.querySelectorAll('.pm-list-actions')) this.#resize.observe(actions);
        this.ownerDocument.addEventListener('pointerdown', this.#outside, true);
      }
    } else if (this.#resize) this.#stopWatching();
    if (!changed.has('open')) return;
    if (this.open) {
      // One open row per list.
      for (const other of this.parentElement?.querySelectorAll<PmListItem>(':scope > pm-list-item[open]') ?? []) if (other !== this) other.close();
    }
    if (changed.get('open') !== undefined || this.open) this.emit('pm-swipe', { side: this.open ?? null });
  }
  #activate() { if (!this.disabled) this.emit('pm-select', { value: this.value ?? this.heading }); }
  override render() {
    const start = slotState(this, () => !!this.iconStart || !!this.querySelector(':scope > [slot="start"]'));
    const text = slotState(this, () => !this.blind && isSentence(this));
    const body = html`<span class="pm-list-start" part="start" ?hidden=${!start.value}><slot name="start" @slotchange=${start.changed}>${namedIcon(this.iconStart)}</slot></span>
      <span class="pm-list-body">
        ${this.heading ? html`<span class="pm-list-heading" part="heading">${this.heading}</span>` : nothing}
        ${this.description ? html`<span class="pm-list-desc" part="description">${this.description}</span>` : nothing}
        <slot ?data-text=${text.value} @slotchange=${text.changed}></slot>
      </span>`;
    const end = html`<span class="pm-list-end" part="end"><slot name="end">${namedIcon(this.iconEnd)}</slot></span>`;
    const cls = 'pm-list-main';
    const main = this.href && !this.disabled
      ? html`<a class=${cls} href=${appUrl(this.href) ?? nothing} target=${this.target ?? nothing} rel=${this.target === '_blank' ? 'noopener noreferrer' : nothing} aria-current=${this.selected ? 'page' : nothing}>${body}</a>`
      : this.interactive
        ? html`<button type="button" class=${cls} ?disabled=${this.disabled} aria-pressed=${this.selected ? 'true' : nothing} @click=${this.#activate}>${body}</button>`
        : html`<div class=${cls}>${body}</div>`;
    const swipe = slotState(this, () => this.#hasSwipe);
    // Its actions are in the Tab order themselves.
    const more = swipe.value ? html`<button type="button" class="pm-list-more" part="more" tabindex="-1" aria-label=${translate(this, 'Actions')} aria-expanded=${!!this.open} ?disabled=${this.disabled}>${lineIcon(MORE)}</button>` : nothing;
    const row = html`<div class="pm-list-item" part="base" data-tone=${this.themedValue('tone') ?? nothing} ?data-selected=${this.selected} ?data-disabled=${this.disabled}
      ?data-interactive=${!!this.href || this.interactive}>${swipe.value ? html`<div class="pm-list-line">${main}${end}</div>${more}` : html`${main}${end}`}</div>`;
    if (!swipe.value) return html`${row}<slot name="swipe-start" hidden @slotchange=${swipe.changed}></slot><slot name="swipe-end" hidden @slotchange=${swipe.changed}></slot>`;
    return html`<div class="pm-list-swipe" part="swipe" ?data-dragging=${this._drag !== undefined}
        style="--_x: 0px" @pointerdown=${this.#onDown} @pointermove=${this.#onMove} @pointerup=${this.#onUp} @pointercancel=${this.#onUp} @click=${this.#onClick}>
      <div class="pm-list-actions" part="actions-start" data-side="start"><slot name="swipe-start" @slotchange=${swipe.changed}></slot></div>
      <div class="pm-list-actions" part="actions-end" data-side="end"><slot name="swipe-end" @slotchange=${swipe.changed}></slot></div>
      ${row}
    </div>`;
  }
}

defineElement('pm-list', PmList);
defineElement('pm-list-item', PmListItem);

declare global {
  interface HTMLElementTagNameMap {
    'pm-list': PmList;
    'pm-list-item': PmListItem;
  }
}
