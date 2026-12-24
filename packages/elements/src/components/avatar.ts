import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PmElement, type Size, defineElement } from '../base';
import { msg as translate } from '../messages';
import avatarCss from '../styles/avatar';

/**
 * Avatar with image + initials fallback.
 * @tag pm-avatar
 * @example <pm-avatar name="Ada Lovelace" src="/ada.jpg"></pm-avatar>
 */
export class PmAvatar extends PmElement {
  static override componentName = 'avatar';
  // The host is as big as the avatar whatever its parent stretches: the status dot is pinned to the host.
  static override styles = [...PmElement.styles, avatarCss, css`
    :host { display: inline-flex; vertical-align: middle; position: relative; inline-size: fit-content; block-size: fit-content; }
    .pm-avatar-status { position: absolute; inset-block-end: 0; inset-inline-end: 0; inline-size: 28%; block-size: 28%; min-inline-size: 8px; min-block-size: 8px;
      border-radius: 50%; border: var(--pm-border-width-strong) solid var(--pm-sf-opaque); background: var(--pm-color-neutral-solid, gray); print-color-adjust: exact; }
    .pm-avatar-status[data-status='online'] { background: var(--pm-color-success-solid); }
    .pm-avatar-status[data-status='away'] { background: var(--pm-color-warning-solid); }
    .pm-avatar-status[data-status='busy'] { background: var(--pm-color-danger-solid); }
    .pm-avatar-status[data-status='offline'] { background: var(--pm-sf-opaque); box-shadow: inset 0 0 0 var(--pm-border-width-strong) var(--pm-sf-control-border); }
    @media (forced-colors: active) { .pm-avatar-status { forced-color-adjust: none; } }`];
  static override properties: PropertyDeclarations = { src: {}, name: {}, size: { reflect: true }, shape: { reflect: true }, status: { reflect: true }, _failed: { state: true } };
  /** Presence dot: online, away, busy or offline (included in the accessible name). */
  declare status?: 'online' | 'away' | 'busy' | 'offline' | undefined;
  /** Image URL; falls back to initials from `name` if it fails to load. */
  declare src?: string | undefined;
  /** Full name: used for alt text and initials. */
  declare name?: string | undefined;
  declare size?: Size | undefined;
  declare shape?: 'circle' | 'square' | undefined;
  declare _failed: boolean;

  constructor() {
    super();
    this._failed = false;
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (changed.has('src')) this._failed = false;
  }

  get initials() {
    return (this.name ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('');
  }

  override render() {
    const img = this.src && !this._failed;
    const status = this.status && translate(this, this.status);
    return html`<span part="base" class="pm-avatar" data-size=${ifDefined(this.size)} data-shape=${ifDefined(this.shape)}
      role="img" aria-label=${ifDefined(this.name && status ? `${this.name} (${status})` : this.name || status)}>
      ${img
        ? html`<img src=${this.src!} alt="" loading="lazy" decoding="async" @error=${() => { this._failed = true; }} />`
        : html`<span aria-hidden="true">${this.initials || '?'}</span>`}
    </span>${this.status ? html`<span class="pm-avatar-status" part="status" data-status=${this.status} aria-hidden="true"></span>` : nothing}`;
  }
}

defineElement('pm-avatar', PmAvatar);

declare global {
  interface HTMLElementTagNameMap {
    'pm-avatar': PmAvatar;
  }
}
