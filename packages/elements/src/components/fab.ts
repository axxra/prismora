import { safeUrl } from '../safe-url';
import { msg as translate } from '../messages';
import { html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import buttonCss from '../styles/button';
import fabCss from '../styles/fab';
import { namedIcon } from '../named-icon';

export interface PmFabEvents { 'pm-toggle': { open: boolean }; 'pm-open': void; 'pm-close': void }

/**
 * Floating action button: the main action of a screen, fixed in a corner, with an optional menu of actions.
 *
 * On its own it is one button (`href` makes it a link). Put buttons or links in it and it becomes a speed dial:
 * pressing it opens them above it, the arrow keys move between them, and Escape, choosing one or pressing outside
 * closes it. It stays clear of the home indicator and sits above the tab bar of a native phone layout. `inline`
 * keeps it in the flow of the page.
 * @tag pm-fab
 * @slot - Actions of the speed dial: `<pm-button>` elements, buttons or links.
 * @slot icon - Your own icon for the main button.
 * @fires pm-toggle - The speed dial opened or closed by the user. `detail.open` is the new state.
 * @fires pm-open - The speed dial opened.
 * @fires pm-close - The speed dial closed.
 * @csspart button - The main button.
 * @csspart actions - The list of actions.
 * @example <pm-fab label="Create" icon="plus"><pm-button icon-start="file-text">Document</pm-button><pm-button icon-start="folder">Folder</pm-button></pm-fab>
 */
export class PmFab extends PmElement<PmFabEvents> {
  static override componentName = 'fab';
  static override styles = [...PmElement.styles, buttonCss, fabCss];
  static override properties: PropertyDeclarations = {
    label: {}, icon: {}, extended: { type: Boolean, reflect: true }, href: {}, open: { type: Boolean, reflect: true },
    position: { reflect: true }, inline: { type: Boolean, reflect: true }, size: { reflect: true }, variant: { reflect: true },
    _dial: { state: true },
  };
  /** What the button does, e.g. "Create". It is the accessible name, and the visible text with `extended`. */
  declare label?: string | undefined;
  /** Registered icon name (see `registerIcons`). Without one, a plus. */
  declare icon?: string | undefined;
  /** Show the label next to the icon. */
  declare extended: boolean;
  /** Make the button a link (when it has no actions). */
  declare href?: string | undefined;
  /** The speed dial is open. Setting it opens or closes it. */
  declare open: boolean;
  /** Corner of the screen: `end` (default), `start` or `center`. */
  declare position?: 'end' | 'start' | 'center' | undefined;
  /** Stay in the flow of the page instead of floating. */
  declare inline: boolean;
  /** Size of the main button: `sm` or `md` (default). */
  declare size?: 'sm' | 'md' | undefined;
  /** Look of the main button (default `solid`). */
  declare variant?: 'solid' | 'soft' | 'outline' | undefined;
  declare _dial: boolean;

  constructor() {
    super();
    this.extended = false; this.open = false; this.inline = false; this._dial = false;
  }

  #actions() { return [...this.children].filter((c): c is HTMLElement => c instanceof HTMLElement && !c.hasAttribute('slot')); }

  /** Open the speed dial (when it has actions). */
  show() { if (this._dial) this.#set(true); }
  /** Close the speed dial. */
  hide() { this.#set(false); }
  /** Open the speed dial when closed, close it when open. */
  toggle() { if (this.open) this.hide(); else this.show(); }
  /** The same as `hide()`. */
  close() { this.hide(); }
  #set(open: boolean) {
    if (open === this.open) return;
    this.open = open;
    this.emit('pm-toggle', { open });
  }

  override connectedCallback() {
    super.connectedCallback();
    document.addEventListener('pointerdown', this.#outside);
  }
  override disconnectedCallback() {
    super.disconnectedCallback();
    document.removeEventListener('pointerdown', this.#outside);
  }
  #outside = (e: Event) => { if (this.open && !e.composedPath().includes(this)) this.#set(false); };

  protected override firstUpdated() {
    if (this.hasAttribute('data-pm-ssr')) this._dial = this.#actions().length > 0;
  }

  protected override updated(changed: PropertyValues<this>) {
    if (changed.has('open') && changed.get('open') !== undefined) {
      if (this.open) requestAnimationFrame(() => this.#actions().at(-1)?.focus());
      this.emit(this.open ? 'pm-open' : 'pm-close', undefined, { cancelable: false });
    }
  }

  #main() { return this.renderRoot.querySelector<HTMLElement>('.pm-fab-main'); }
  #click = () => { if (this._dial) this.#set(!this.open); };
  #keydown = (e: KeyboardEvent) => {
    if (!this._dial) return;
    if (e.key === 'Escape' && this.open) { e.stopPropagation(); this.#set(false); this.#main()?.focus(); return; }
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    if (!this.open) { this.#set(true); return; }
    // The list is drawn upwards from the button: the last action is the nearest one.
    const items = this.#actions();
    const at = items.findIndex((el) => el === document.activeElement || el.contains(document.activeElement));
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1
      : at < 0 ? items.length - 1 : (at + (e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
    items[to]?.focus();
  };
  /** An action was chosen: close, and leave the click to the action itself. */
  #chosen = (e: Event) => { if (e.target !== this) this.#set(false); };

  override render() {
    const icon = html`<span class="pm-fab-icon" ?data-turn=${!this.icon && this._dial} aria-hidden="true"><slot name="icon">${this.icon ? namedIcon(this.icon)
      : html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>`}</slot></span>`;
    const text = this.extended && this.label ? html`<span>${this.label}</span>` : nothing;
    const name = this.extended ? nothing : (this.label ?? translate(this, 'Actions'));
    const main = this.href && !this._dial
      ? html`<a class="pm-button pm-fab-main" part="button" href=${safeUrl(this.href) ?? nothing} data-variant=${this.variant ?? 'solid'} aria-label=${name}>${icon}${text}</a>`
      : html`<button type="button" class="pm-button pm-fab-main" part="button" data-variant=${this.variant ?? 'solid'} aria-label=${name}
          aria-haspopup=${this._dial ? 'true' : nothing} aria-expanded=${this._dial ? (this.open ? 'true' : 'false') : nothing} aria-controls=${this._dial ? 'actions' : nothing}
          @click=${this.#click}>${icon}${text}</button>`;
    return html`<div class="pm-fab-dial" data-position=${this.position ?? 'end'} data-size=${this.size ?? nothing} ?data-open=${this.open && this._dial} @keydown=${this.#keydown}>
      <div class="pm-fab-actions" id="actions" part="actions" role="group" aria-label=${this.label ?? translate(this, 'Actions')} ?inert=${!this.open} @click=${this.#chosen}>
        <slot @slotchange=${() => { this._dial = this.#actions().length > 0; }}></slot>
      </div>
      ${main}
    </div>`;
  }
}

defineElement('pm-fab', PmFab, [fabCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-fab': PmFab;
  }
}
