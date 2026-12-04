import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import { reducedMotion } from '../reduced-motion';
import buttonCss from '../styles/button';
import chatCss from '../styles/chat';
import { showFilled } from '../slot';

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
  static override styles = [...PmElement.styles, buttonCss, chatCss, css`:host { display: block; min-block-size: 0; } :host([hidden]) { display: none; }`];
  static override properties: PropertyDeclarations = { label: {}, _away: { state: true } };
  /** Accessible name of the conversation. */
  declare label?: string;
  declare _away: boolean;
  #observer?: MutationObserver;

  constructor() { super(); this._away = false; }
  get #box() { return this.renderRoot.querySelector<HTMLElement>('.pm-chat'); }
  #atEnd() { const b = this.#box; return !b || b.scrollHeight - b.scrollTop - b.clientHeight < 48; }

  /** Scroll to the newest message. */
  scrollToLatest(smooth = false) {
    const b = this.#box;
    b?.scrollTo({ top: b.scrollHeight, behavior: smooth && !reducedMotion(this) ? 'smooth' : 'auto' });
    this._away = false;
  }

  override connectedCallback() {
    super.connectedCallback();
    // Follow new and streaming content only while the reader is at the bottom.
    this.#observer = new MutationObserver(() => { if (this._away) return; requestAnimationFrame(() => this.scrollToLatest()); });
    this.#observer.observe(this, { childList: true, subtree: true, characterData: true });
  }
  override disconnectedCallback() { super.disconnectedCallback(); this.#observer?.disconnect(); }
  protected override firstUpdated() { requestAnimationFrame(() => this.scrollToLatest()); }

  override render() {
    return html`<div class="pm-chat" part="base" role="log" aria-label=${this.label ?? 'Conversation'} aria-live="polite" aria-relevant="additions" tabindex="0"
      @scroll=${() => { const away = !this.#atEnd(); if (away !== this._away) this._away = away; }}>
      <slot></slot>
      ${this._away ? html`<button type="button" class="pm-button pm-chat-latest" data-size="sm" data-variant="soft" @click=${() => this.scrollToLatest(true)}>Jump to latest</button>` : nothing}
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
 * @example <pm-chat-message name="Ada" time="09:41">Is the invoice ready?</pm-chat-message>
 */
export class PmChatMessage extends PmElement {
  static override componentName = 'chat-message';
  static override styles = [...PmElement.styles, chatCss, css`:host { display: flex; flex-direction: column; } :host([hidden]) { display: none; }`];
  static override properties: PropertyDeclarations = {
    from: { reflect: true }, name: {}, time: {}, status: {}, variant: { reflect: true }, streaming: { type: Boolean, reflect: true }, typing: { type: Boolean, reflect: true },
  };
  /** me (own message, end side) or them (default). */
  declare from?: 'me' | 'them';
  /** Sender name shown above the bubble. */
  declare name?: string;
  /** Time text, e.g. "09:41". */
  declare time?: string;
  /** Delivery status under the bubble: "Sent", "Read", "Failed"… ("Failed" is shown in the danger colour). */
  declare status?: string;
  /** bubble (default) or plain (no bubble, full width). */
  declare variant?: 'bubble' | 'plain';
  /** Text is still arriving: shows a caret and marks the message busy. */
  declare streaming?: boolean;
  /** Show the typing indicator instead of content. */
  declare typing?: boolean;

  override render() {
    const me = this.from === 'me';
    return html`<div class="pm-message" part="base" data-from=${me ? 'me' : 'them'} data-variant=${this.variant ?? nothing} aria-busy=${this.streaming || this.typing ? 'true' : nothing}>
      <span class="pm-message-avatar"><slot name="avatar"></slot></span>
      ${this.name || this.time ? html`<span class="pm-message-meta">${this.name ? html`<strong>${this.name}</strong>` : nothing}${this.time ? html`<span>${this.time}</span>` : nothing}</span>` : nothing}
      <div class="pm-message-bubble" part="bubble">
        ${me && !this.name ? html`<span class="pm-visually-hidden">You: </span>` : nothing}
        ${this.typing ? html`<span class="pm-message-typing" role="img" aria-label=${`${this.name ?? 'Someone'} is typing`}><span></span><span></span><span></span></span>` : html`<slot></slot>`}
        ${this.streaming && !this.typing ? html`<span class="pm-message-caret" aria-hidden="true"></span>` : nothing}
      </div>
      ${this.status ? html`<span class="pm-message-status" part="status" data-status=${/fail|error/i.test(this.status) ? 'failed' : nothing}>${this.status}</span>` : nothing}
      <div class="pm-message-actions"><slot name="actions"></slot></div>
    </div>`;
  }
}

export interface PmComposerEvents {
  'pm-send': { value: string };
  'pm-stop': void;
  'pm-input': { value: string };
}

/**
 * Message composer: a text box that grows with its content and a send button.
 *
 * Enter sends, Shift+Enter adds a line (on phones Enter adds a line and the button sends). While `busy`, the button
 * becomes Stop and fires `pm-stop`.
 * @tag pm-composer
 * @slot start - Buttons before the text (attach, emoji).
 * @slot top - Content above the text (attachments, a reply preview, suggestion chips).
 * @fires pm-send - A message was submitted. The box clears unless the event is cancelled.
 * @fires pm-stop - Stop was pressed while busy.
 * @fires pm-input - The text changed.
 * @example <pm-composer label="Message Ada" placeholder="Write a message"></pm-composer>
 */
export class PmComposer extends PmElement<PmComposerEvents> {
  static override componentName = 'composer';
  static override shadowRootOptions = { ...PmElement.shadowRootOptions, delegatesFocus: true };
  static override styles = [...PmElement.styles, buttonCss, chatCss, css`:host { display: block; } :host([hidden]) { display: none; }`];
  static override properties: PropertyDeclarations = {
    value: {}, label: {}, placeholder: {}, disabled: { type: Boolean, reflect: true }, busy: { type: Boolean, reflect: true }, maxlength: { type: Number },
    sendLabel: { attribute: 'send-label' },
  };
  declare value: string;
  /** Accessible name of the text box. */
  declare label?: string;
  declare placeholder?: string;
  declare disabled?: boolean;
  /** A reply is being produced: Send becomes Stop. */
  declare busy?: boolean;
  declare maxlength?: number;
  /** Text of the send button's accessible name (default "Send"). */
  declare sendLabel?: string;

  constructor() { super(); this.value = ''; }

  #send() {
    const value = this.value.trim();
    if (!value || this.disabled || this.busy) return;
    if (this.emit('pm-send', { value })) this.value = '';
    this.renderRoot.querySelector('textarea')?.focus();
  }
  #onKey = (e: KeyboardEvent) => {
    // Touch keyboards have no Shift+Enter habit: Enter is a new line there.
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || matchMedia('(pointer: coarse)').matches) return;
    e.preventDefault();
    this.#send();
  };

  override render() {
    const icon = (d: string) => html`<svg viewBox="0 0 24 24" width="1.1em" height="1.1em" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${d}></path></svg>`;
    return html`<div class="pm-composer" part="base" ?data-disabled=${!!this.disabled}>
      <div class="pm-composer-top" hidden><slot name="top" @slotchange=${showFilled}></slot></div>
      <div class="pm-composer-start"><slot name="start"></slot></div>
      <textarea part="input" rows="1" aria-label=${this.label ?? this.placeholder ?? 'Message'} placeholder=${this.placeholder ?? nothing} maxlength=${this.maxlength ?? nothing}
        .value=${this.value} ?disabled=${!!this.disabled} enterkeyhint="send"
        @input=${(e: Event) => { this.value = (e.target as HTMLTextAreaElement).value; this.emit('pm-input', { value: this.value }); }} @keydown=${this.#onKey}></textarea>
      <div class="pm-composer-end">
        ${this.busy
          ? html`<button type="button" class="pm-button" part="stop" data-icon data-size="sm" data-variant="soft" data-tone="neutral" aria-label="Stop" @click=${() => this.emit('pm-stop')}>${icon('M7 7h10v10H7z')}</button>`
          : html`<button type="button" class="pm-button" part="send" data-icon data-size="sm" aria-label=${this.sendLabel ?? 'Send'} ?disabled=${!!this.disabled || !this.value.trim()} @click=${this.#send}>${icon('M12 19V5M5 12l7-7 7 7')}</button>`}
      </div>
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
