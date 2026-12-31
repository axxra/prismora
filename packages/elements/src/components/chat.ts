import type { On } from '../listener';
import { composing } from '../composing';
import { msg as translate } from '../messages';
import toneCss from '../styles/tone';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import { attachBelow, hidePopup, showPopup } from '../floating';
import { insertMention, matchMentions, mentionQuery, mentionedIds, type MentionCandidate } from '../mentions';
import { drawFormDisabled } from '../form-disabled';
import { reducedMotion } from '../reduced-motion';
import { keptState } from '../kept-state';
import { lineIcon } from '../named-icon';
import { RISE } from '../shapes';
import { transitionSheet } from '../transition-sheet';
import buttonCss from '../styles/button';
import chatCss from '../styles/chat';
import listboxCss from '../styles/listbox';
import { showFilled, slotHidden } from '../slot';
import type { TransitionName } from '../transition';

export type { MentionCandidate };

/**
 * Chat message list for support chat, team messaging and AI assistants.
 *
 * New messages are announced to screen readers, and the list stays pinned to the latest message while the reader is
 * at the bottom; after scrolling up, a "Jump to latest" button appears instead of moving the page. Give it a height
 * (or put it in a flex/grid cell) so it scrolls.
 * @tag pm-chat
 * @slot - `<pm-chat-message>` elements (and `.pm-chat-day` date separators).
 * @example <pm-chat label="Conversation with Ada"><pm-chat-message name="Ada" time="09:41">Is the invoice ready?</pm-chat-message><pm-chat-message from="me" time="09:42" status="Read">Sending it now.</pm-chat-message></pm-chat>
 */
export class PmChat extends PmElement {
  static override componentName = 'chat';
  // The slot has a box, as tall as the messages: its size tells when there is more to read.
  static override styles = [...PmElement.styles, buttonCss, chatCss, css`:host { display: block; min-block-size: 0; }
.pm-chat > slot { flex: 1 0 auto; display: flex; flex-direction: column; gap: inherit; }`];
  static override properties: PropertyDeclarations = { label: {}, _away: { state: true } };
  /** Accessible name of the conversation. */
  declare label?: string | undefined;
  declare _away: boolean;
  #sizes?: ResizeObserver | undefined;
  #top = 0;
  /** Where a smooth way to the newest message ends, or 0. What arrives meanwhile is followed once it is there. */
  #goal = 0;

  constructor() { super(); this._away = false; }
  get #box() { return this.renderRoot?.querySelector<HTMLElement>('.pm-chat'); }

  /** Scroll to the newest message. */
  scrollToLatest(smooth = false) {
    const b = this.#box;
    this._away = false;
    if (!b) return;
    const end = b.scrollHeight - b.clientHeight;
    const glide = smooth && !reducedMotion(this) && end - b.scrollTop > 1;
    this.#goal = glide ? end : 0;
    b.scrollTo({ top: b.scrollHeight, behavior: glide ? 'smooth' : 'auto' });
    this.#top = b.scrollTop;
  }

  /**
   * Stay at the end while the reader is there, whatever moves it: a new message, text that streams in, a picture that has
   * loaded, a window that got smaller, or a dialog that opens with the conversation in it.
   */
  #follow() {
    const box = this.#box;
    const messages = box?.querySelector('slot');
    if (!box || !messages) return;
    this.#sizes?.disconnect();
    this.#sizes = new ResizeObserver(() => { if (!this._away && !this.#goal) this.scrollToLatest(); });
    this.#sizes.observe(box);
    this.#sizes.observe(messages);
  }
  override connectedCallback() { super.connectedCallback(); if (this.hasUpdated) this.#follow(); }
  override disconnectedCallback() { super.disconnectedCallback(); this.#sizes?.disconnect(); }
  protected override firstUpdated() { this.#follow(); }

  #scrolled = () => {
    const box = this.#box;
    if (!box) return;
    const top = box.scrollTop;
    const left = box.scrollHeight - top - box.clientHeight;
    // Only a reader goes up, and the first step counts: an answer that streams in would take them back before the second.
    // The end moves away from them too when more arrives, and that is followed. On the way down, near is there.
    // On the smooth way down Firefox reports a place it has passed now and then: that is not the reader.
    if (top !== this.#top && !this.#goal) this._away = top < this.#top ? left > 1 : this._away && left >= 48;
    this.#top = top;
    if (!('onscrollend' in box) && top > this.#goal - 2) this.#arrived();
  };
  /** The smooth way has ended: the browser says so, or (Safari before 26.2) it is where it was to go. A jump before that is taken back by the rest of the way. */
  #arrived = () => { if (this.#goal) this.scrollToLatest(); };
  /** A key and a wheel move the text a moment later. What arrives until then does not hold the reader at the end. */
  #key = (e: KeyboardEvent) => { if (e.target === this.#box && /^(ArrowUp|PageUp|Home)$/.test(e.key)) this.#goesUp(); };
  #wheel = { handleEvent: (e: WheelEvent) => { if (-e.deltaY > Math.abs(e.deltaX) && !e.ctrlKey) this.#goesUp(); }, passive: true };
  #goesUp() { if (this.#top > 0) { this._away = true; this.#goal = 0; } }

  override render() {
    return html`<div class="pm-chat" part="base" role="log" aria-label=${this.label ?? translate(this, 'Conversation')} aria-live="polite" aria-relevant="additions" tabindex="0"
      @scroll=${this.#scrolled} @scrollend=${this.#arrived} @keydown=${this.#key} @wheel=${this.#wheel}>
      <slot></slot>
      ${this._away ? html`<button type="button" class="pm-button pm-chat-latest" data-size="sm" data-variant="soft" @click=${() => this.scrollToLatest(true)}>${translate(this, 'Jump to latest')}</button>` : nothing}
    </div>`;
  }
}

/**
 * One chat message: a bubble with optional sender name, time, avatar and delivery status.
 *
 * `from="me"` puts it on the end side in the tone colour. For AI answers use `variant="plain"`; `streaming` shows a
 * caret while text arrives and `typing` shows the three-dot indicator.
 * @tag pm-chat-message
 * @slot - Message content.
 * @slot avatar - A `<pm-avatar>` for the sender.
 * @slot actions - Buttons under the message (copy, retry, feedback).
 * @csspart bubble - The box around the message.
 * @example <pm-chat-message name="Ada" time="09:41">Is the invoice ready?</pm-chat-message>
 */
export class PmChatMessage extends PmElement {
  static override componentName = 'chat-message';
  static override styles = [...PmElement.styles, chatCss, css`:host { display: flex; flex-direction: column; } :host([from="me"]) { --pm-sf-neutral: var(--pm-color-neutral-soft); }`]; // surface: fixed, a soft button on the solid colour is not see-through
  static override properties: PropertyDeclarations = {
    from: { reflect: true }, name: {}, time: {}, status: {}, variant: { reflect: true }, streaming: { type: Boolean, reflect: true }, typing: { type: Boolean, reflect: true },
  };
  /** me (own message, end side) or them (default). */
  declare from?: 'me' | 'them' | undefined;
  /** Sender name shown above the bubble. */
  declare name?: string | undefined;
  /** Time text, e.g. "09:41". */
  declare time?: string | undefined;
  /** Delivery status under the bubble: "Sent", "Read", "Failed"… ("Failed" is shown in the danger colour). */
  declare status?: string | undefined;
  /** bubble (default) or plain (no bubble, full width). */
  declare variant?: 'bubble' | 'plain' | undefined;
  /** Text is still arriving: shows a caret and marks the message busy. */
  declare streaming?: boolean | undefined;
  /** Show the typing indicator instead of content. */
  declare typing?: boolean | undefined;

  override render() {
    const me = this.from === 'me';
    return html`<div class="pm-message" part="base" data-from=${me ? 'me' : 'them'} data-variant=${this.variant ?? nothing} aria-busy=${this.streaming || this.typing ? 'true' : nothing}>
      <span class="pm-message-avatar"><slot name="avatar"></slot></span>
      ${this.name || this.time ? html`<span class="pm-message-meta">${this.name ? html`<strong>${this.name}</strong>` : nothing}${this.time ? html`<span>${this.time}</span>` : nothing}</span>` : nothing}
      <div class="pm-message-bubble" part="bubble">
        ${me && !this.name ? html`<span class="pm-visually-hidden">${translate(this, 'You:')} </span>` : nothing}
        ${this.typing ? html`<span class="pm-message-typing" role="img" aria-label=${translate(this, '{name} is typing', { name: this.name ?? translate(this, 'Someone') })}><span></span><span></span><span></span></span>` : html`<slot></slot>`}
        ${this.streaming && !this.typing ? html`<span class="pm-message-caret" aria-hidden="true"></span>` : nothing}
      </div>
      ${this.status ? html`<span class="pm-message-status" part="status" data-status=${/fail|error/i.test(this.status) ? 'failed' : nothing}>${this.status}</span>` : nothing}
      <div class="pm-message-actions"><slot name="actions"></slot></div>
    </div>`;
  }
}

export interface PmComposerEvents {
  'pm-send': { value: string; mentions: string[] };
  'pm-stop': void;
  'pm-input': { value: string };
  'pm-mention': { id: string; label: string };
}

/**
 * Message composer: a text box that grows with its content and a send button.
 *
 * Enter sends, Shift+Enter adds a line (on phones Enter adds a line and the button sends). While `busy`, the button
 * becomes Stop and fires `pm-stop`.
 *
 * Mentions: give `mentions` a list of people (`{ id, label, description }`) and typing `@` opens a list of them that
 * narrows as the name is typed. Up / Down move in it, Enter or Tab writes the chosen name in ("@Ada Lovelace"),
 * Escape closes it; the pointer works too. `pm-send` reports the ids of the people the message still mentions.
 * @tag pm-composer
 * @slot start - Buttons before the text (attach, emoji).
 * @slot top - Content above the text (attachments, a reply preview, suggestion chips).
 * @csspart mentions - The list of people that opens on `@`.
 * @fires pm-send - A message was submitted (`value`, and the ids of the people it `mentions`). The box clears unless the event is cancelled.
 * @fires pm-stop - Stop was pressed while busy.
 * @fires pm-input - The text changed.
 * @fires pm-mention - Someone was chosen from the mention list and written into the text.
 * @csspart input - The text field.
 * @csspart send - The button that sends.
 * @csspart stop - The button that stops an answer that is being written.
 * @example <pm-composer label="Message Ada" placeholder="Write a message"></pm-composer>
 * @attr {'none' | 'fade' | 'scale' | 'slide-up' | 'slide-down' | 'slide-start' | 'slide-end' | 'expand' | 'custom'} transition - How its mention list opens and closes (default scale, from the text).
 */
export class PmComposer extends PmElement<PmComposerEvents> {
  static override componentName = 'composer';
  /**
   * For the browser to keep the text with its page. The composer is no field: a form sends nothing of it.
   * @ignore So it is no form control in the manifest either: the wrappers would hold its value as they hold a field's.
   */
  static formAssociated = true;
  static override shadowRootOptions = { ...PmElement.shadowRootOptions, delegatesFocus: true };
  static override styles = [...PmElement.styles, toneCss, transitionSheet, buttonCss, chatCss, listboxCss, css`:host { display: block; }`];
  static override properties: PropertyDeclarations = { transition: { reflect: true },
    value: {}, label: {}, placeholder: {}, disabled: { type: Boolean, reflect: true }, busy: { type: Boolean, reflect: true }, maxlength: { type: Number },
    sendLabel: { attribute: 'send-label' }, mentions: { type: Array }, mentionsLabel: { attribute: 'mentions-label' },
    _mention: { state: true }, _active: { state: true },
  };
  /** How its popup opens and closes: the `transition` attribute. */
  declare transition?: TransitionName | undefined;
  declare value: string;
  /** Accessible name of the text box. */
  declare label?: string | undefined;
  declare placeholder?: string | undefined;
  declare disabled?: boolean | undefined;
  /** A reply is being produced: Send becomes Stop. */
  declare busy?: boolean | undefined;
  declare maxlength?: number | undefined;
  /** Text of the send button's accessible name (default "Send"). */
  declare sendLabel?: string | undefined;
  /** People who can be mentioned: typing `@` lists them. */
  declare mentions: MentionCandidate[];
  /** Accessible name of the mention list (default "People"). */
  declare mentionsLabel?: string | undefined;
  /** The mention being typed: where its `@` is and the text after it. */
  declare _mention: { start: number; query: string } | null;
  declare _active: number;
  #listId = 'mention';
  /** People chosen from the list since the box was last cleared. */
  #picked: MentionCandidate[] = [];
  #kept = keptState(this, this.attachInternals());
  /** The text came back with the page: who was chosen from the list is read from it. */
  #back = false;
  /** A disabled fieldset is around it. */
  #formDisabled = false;
  #detach?: (() => void) | undefined;

  constructor() { super(); this.value = ''; this.mentions = []; this._mention = null; this._active = 0; }

  formDisabledCallback(disabled: boolean) { this.#formDisabled = disabled; drawFormDisabled(this); }
  get #off() { return this.#formDisabled || !!this.disabled; }
  get #area() { return this.renderRoot.querySelector('textarea'); }
  get #people(): MentionCandidate[] { return this.mentions.filter((m) => m && m.id != null && typeof m.label === 'string'); }
  get #matches() { return this._mention ? matchMentions(this.#people, this._mention.query) : []; }

  #send() {
    const value = this.value.trim();
    if (!value || this.#off || this.busy) return;
    if (this.emit('pm-send', { value, mentions: mentionedIds(value, this.#back ? this.#people : this.#picked) }, { cancelable: true })) { this.value = ''; this.#picked = []; }
    this._mention = null;
    this.#area?.focus();
  }

  /** Look for a mention being typed at the caret. */
  #findMention() {
    const area = this.#area;
    const found = area && this.#people.length && area.selectionStart === area.selectionEnd ? mentionQuery(area.value, area.selectionStart) : null;
    if (found?.start !== this._mention?.start || found?.query !== this._mention?.query) { this._mention = found; this._active = 0; }
  }

  #choose(person: MentionCandidate | undefined) {
    const area = this.#area;
    const at = this._mention;
    if (!person || !area || !at) return;
    const next = insertMention(area.value, at.start, area.selectionStart, person.label);
    this.value = next.text;
    area.value = next.text;
    area.setSelectionRange(next.caret, next.caret);
    this.#picked.push(person);
    this._mention = null;
    this.emit('pm-mention', { id: person.id, label: person.label });
    this.emit('pm-input', { value: this.value });
  }

  #onKey = (e: KeyboardEvent) => {
    if (this._mention && !composing(e)) {
      const list = this.#matches;
      if (list.length) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          this._active = (this._active + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
          return;
        }
        if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') { e.preventDefault(); this.#choose(list[this._active]); return; }
      }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this._mention = null; return; }
    }
    // Touch keyboards have no Shift+Enter habit: Enter is a new line there.
    if (e.key !== 'Enter' || e.shiftKey || composing(e) || matchMedia('(pointer: coarse)').matches) return;
    e.preventDefault();
    this.#send();
  };

  override disconnectedCallback() { super.disconnectedCallback(); this.#detach?.(); this.#detach = undefined; }
  /** Back or a reload: the browser gives back the message that was being written. */
  formStateRestoreCallback(state: string, reason?: string) {
    const text = this.#kept.read(state, reason);
    if (text === undefined) return;
    this.value = text;
    this.#back = true;
  }

  protected override updated(changed: PropertyValues<this>) {
    if (changed.has('value')) {
      this.#kept.write(null, this.value);
      if (!this.value) { this.#picked = []; this.#back = false; }
    }
    const popup = this.renderRoot.querySelector<HTMLElement>(`#${this.#listId}`);
    const box = this.renderRoot.querySelector<HTMLElement>('.pm-composer');
    if (!popup || !box) return;
    if (this._mention && this.#people.length) {
      showPopup(popup);
      this.#detach ??= attachBelow(popup, box, { matchWidth: false, gap: 6 });
      popup.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest' });
    } else {
      this.#detach?.();
      this.#detach = undefined;
      hidePopup(popup);
    }
  }

  #renderMentions() {
    const list = this.#matches;
    const open = !!this._mention && this.#people.length > 0;
    const name = this.mentionsLabel || translate(this, 'People');
    return html`<div class="pm-listbox-popup pm-picker-panel" id=${this.#listId} popover="manual" part="mentions"
      @pointerdown=${(e: Event) => e.preventDefault()}>
      <ul class="pm-listbox" role="listbox" id=${`${this.#listId}-list`} aria-label=${name}>
        ${open ? list.map((p, i) => html`<li class="pm-option" role="option" id=${`${this.#listId}-${i}`} aria-selected=${String(i === this._active)} ?data-active=${i === this._active}
          @pointermove=${() => { if (this._active !== i) this._active = i; }} @click=${() => this.#choose(p)}>
          <span class="pm-option-label">${p.label}</span>${p.description ? html`<span class="pm-option-hint">${p.description}</span>` : nothing}</li>`) : nothing}
      </ul>
      ${open && !list.length ? html`<div class="pm-listbox-empty">${translate(this, 'No results')}</div>` : nothing}
    </div>`;
  }

  override render() {
    const mentionOpen = !!this._mention && this.#people.length > 0;
    return html`<div class="pm-composer" part="base" ?data-disabled=${this.#off}>
      <div class="pm-composer-top" .hidden=${slotHidden(this, 'top')}><slot name="top" @slotchange=${showFilled}></slot></div>
      <div class="pm-composer-start"><slot name="start"></slot></div>
      <textarea part="input" rows="1" aria-label=${this.label ?? this.placeholder ?? translate(this, 'Message')} placeholder=${this.placeholder ?? nothing} maxlength=${this.maxlength ?? nothing}
        .value=${this.value} ?disabled=${this.#off} enterkeyhint="enter"
        aria-autocomplete=${this.#people.length ? 'list' : nothing} aria-controls=${mentionOpen ? `${this.#listId}-list` : nothing}
        aria-activedescendant=${mentionOpen && this.#matches[this._active] ? `${this.#listId}-${this._active}` : nothing}
        @input=${(e: On<HTMLTextAreaElement>) => { this.value = e.currentTarget.value; this.#findMention(); this.emit('pm-input', { value: this.value }); }}
        @keydown=${this.#onKey} @click=${() => this.#findMention()} @keyup=${(e: KeyboardEvent) => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) this.#findMention(); }}
        @blur=${() => { this._mention = null; }}></textarea>
      <div class="pm-composer-end">
        ${this.busy
          ? html`<button type="button" class="pm-button" part="stop" data-icon data-size="sm" data-variant="soft" data-tone="neutral" aria-label=${translate(this, 'Stop')} @click=${() => this.emit('pm-stop')}>${lineIcon('M7 7h10v10H7z')}</button>`
          : html`<button type="button" class="pm-button" part="send" data-icon data-size="sm" aria-label=${this.sendLabel ?? translate(this, 'Send')} ?disabled=${this.#off || !this.value.trim()} @click=${this.#send}>${lineIcon(RISE)}</button>`}
      </div>
      ${this.#people.length ? this.#renderMentions() : nothing}
    </div>`;
  }
}

defineElement('pm-chat', PmChat);
defineElement('pm-chat-message', PmChatMessage);
defineElement('pm-composer', PmComposer);

declare global {
  interface HTMLElementTagNameMap {
    'pm-chat': PmChat;
    'pm-chat-message': PmChatMessage;
    'pm-composer': PmComposer;
  }
}
