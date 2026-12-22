import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import emptyStateCss from '../styles/empty-state';
import { namedIcon } from '../named-icon';
import { showFilled, slotHidden } from '../slot';

/**
 * Empty state: what to do when there is nothing to show yet.
 * @tag pm-empty-state
 * @slot icon - Illustration or icon.
 * @slot - Actions (buttons).
 * @example <pm-empty-state heading="No projects yet" description="Create your first project to get started."><pm-button>New project</pm-button></pm-empty-state>
 */
export class PmEmptyState extends PmElement {
  static override componentName = 'empty-state';
  static override styles = [...PmElement.styles, emptyStateCss, css`:host { display: block; }`];
  static override properties: PropertyDeclarations = { icon: { reflect: true }, heading: {}, headingLevel: { type: Number, attribute: 'heading-level' }, description: {}, bordered: { type: Boolean, reflect: true } };
  /** Registered icon name (see `registerIcons`); an `icon` slot overrides it. */
  declare icon?: string | undefined;
  declare heading?: string | undefined;
  /** Heading level for the document outline (default 2). */
  declare headingLevel?: number | undefined;
  declare description?: string | undefined;
  /** Dashed outline (drop zones, empty panels). */
  declare bordered: boolean;
  constructor() { super(); this.bordered = false; }
  override render() {
    return html`<div class="pm-empty-state" part="base" ?data-bordered=${this.bordered}>
      <span class="pm-empty-state-icon" part="icon" .hidden=${slotHidden(this, 'icon', !!this.icon)}><slot name="icon" @slotchange=${showFilled}>${namedIcon(this.icon)}</slot></span>
      ${this.heading ? html`<div class="pm-empty-state-title" part="heading" role="heading" aria-level=${Math.min(6, Math.max(1, this.headingLevel ?? 2))}>${this.heading}</div>` : nothing}
      ${this.description ? html`<p class="pm-empty-state-description" part="description">${this.description}</p>` : nothing}
      <div class="pm-empty-state-actions" part="actions" .hidden=${slotHidden(this)}><slot @slotchange=${showFilled}></slot></div>
    </div>`;
  }
}

defineElement('pm-empty-state', PmEmptyState);

declare global {
  interface HTMLElementTagNameMap {
    'pm-empty-state': PmEmptyState;
  }
}
