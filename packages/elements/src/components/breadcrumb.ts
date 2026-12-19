import { defaultMessage, msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import breadcrumbCss from '../styles/breadcrumb';

/**
 * Breadcrumb trail. The last item is the current page. Long trails collapse to first … last `max` items.
 * @tag pm-breadcrumb
 * @slot - `pm-breadcrumb-item` elements.
 * @example <pm-breadcrumb><pm-breadcrumb-item href="/">Home</pm-breadcrumb-item><pm-breadcrumb-item href="/projects">Projects</pm-breadcrumb-item><pm-breadcrumb-item>Prismora</pm-breadcrumb-item></pm-breadcrumb>
 */
export class PmBreadcrumb extends PmElement {
  static override componentName = 'breadcrumb';
  static override styles = [...PmElement.styles, breadcrumbCss, css`:host { display: block; }`];
  static override properties: PropertyDeclarations = { label: {}, max: { type: Number }, separator: {}, _expanded: { state: true } };
  /** Accessible name of the navigation landmark. */
  declare label: string;
  /** Collapse middle items when there are more than this many. */
  declare max?: number | undefined;
  /** Separator character (default "/"). */
  declare separator?: string | undefined;
  declare _expanded: boolean;
  constructor() { super(); this.label = 'Breadcrumb'; this._expanded = false; }

  override render() {
    return html`<nav aria-label=${defaultMessage(this, 'label', this.label, 'Breadcrumb')} part="base" style=${this.separator ? `--pm-breadcrumb-separator: "${this.separator.replace(/"/g, '')}"` : nothing}>
      <ol class="pm-breadcrumb" role="list"><slot @slotchange=${this.#layout} @pm-expand=${this.#expand}></slot></ol>
    </nav>`;
  }

  protected override updated() { this.#layout(); }

  #expand = () => { this._expanded = true; };

  #layout() {
    const items = [...this.children].filter((e): e is PmBreadcrumbItem => e instanceof PmBreadcrumbItem);
    const collapse = !this._expanded && this.max && items.length > this.max ? items.length - this.max : 0;
    items.forEach((it, i) => {
      it.toggleAttribute('data-first', i === 0);
      it.current = it.current || i === items.length - 1;
      const hidden = collapse > 0 && i >= 1 && i <= collapse;
      it.hidden = hidden;
      it.collapsedBefore = collapse > 0 && i === collapse + 1;
    });
  }
}

/** Not part of the API: only the breadcrumb listens. */
type ItemSignals = { 'pm-expand': void };

/**
 * Breadcrumb entry (a link, or plain text for the current page).
 * @tag pm-breadcrumb-item
 * @slot - Label.
 * @example <pm-breadcrumb-item href="/projects">Projects</pm-breadcrumb-item>
 */
export class PmBreadcrumbItem extends PmElement<ItemSignals> {
  static override componentName = 'breadcrumb-item';
  static override styles = [...PmElement.styles, breadcrumbCss, css`
    :host { display: inline-flex; align-items: center; gap: var(--pm-space-1-5); color: var(--pm-color-fg-muted); font-size: var(--pm-font-size-sm); }
    :host(:not([data-first]))::before { content: var(--pm-breadcrumb-separator, "/"); content: var(--pm-breadcrumb-separator, "/") / ""; color: var(--pm-color-border-strong); }
    .pm-breadcrumb-more + .sep::before { content: var(--pm-breadcrumb-separator, "/"); color: var(--pm-color-border-strong); }
  `];
  static override properties: PropertyDeclarations = { href: {}, current: { type: Boolean, reflect: true }, collapsedBefore: { type: Boolean, attribute: false } };
  declare href?: string | undefined;
  /** Marks the current page (set automatically on the last item). */
  declare current: boolean;
  declare collapsedBefore: boolean;
  constructor() { super(); this.current = false; this.collapsedBefore = false; }
  override connectedCallback() { super.connectedCallback(); this.setAttribute('role', 'listitem'); }

  override render() {
    const more = this.collapsedBefore
      ? html`<button type="button" class="pm-breadcrumb-more" aria-label=${translate(this, 'Show all breadcrumb items')}
          @click=${() => this.emit('pm-expand')}>…</button><span class="sep" aria-hidden="true"></span>`
      : nothing;
    const link = this.href && !this.current
      ? html`<a class="pm-breadcrumb-link" part="link" href=${this.href}><slot></slot></a>`
      : html`<span class="pm-breadcrumb-link" part="link" aria-current=${this.current ? 'page' : nothing}><slot></slot></span>`;
    return html`${more}${link}`;
  }
}

defineElement('pm-breadcrumb', PmBreadcrumb);
defineElement('pm-breadcrumb-item', PmBreadcrumbItem);

declare global {
  interface HTMLElementTagNameMap {
    'pm-breadcrumb': PmBreadcrumb;
    'pm-breadcrumb-item': PmBreadcrumbItem;
  }
}
