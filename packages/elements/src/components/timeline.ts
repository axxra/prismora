import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import { slotState } from '../slot';
import timelineCss from '../styles/timeline';
import { namedIcon } from '../named-icon';

/**
 * Vertical timeline (activity feeds, order history, changelogs).
 * @tag pm-timeline
 * @slot - `pm-timeline-item` elements.
 * @example <pm-timeline><pm-timeline-item heading="Order placed" time="09:12" tone="success"></pm-timeline-item><pm-timeline-item heading="Shipped" time="14:30">Tracking number sent by email.</pm-timeline-item></pm-timeline>
 */
export class PmTimeline extends PmElement {
  static override componentName = 'timeline';
  static override styles = [...PmElement.styles, timelineCss, css`:host { display: block; } [part='base'] { display: grid; margin: 0; padding: 0; }`];
  static override properties: PropertyDeclarations = { label: {} };
  declare label?: string | undefined;
  override connectedCallback() { super.connectedCallback(); this.setAttribute('role', 'list'); }
  // The list's name belongs on the element with role="list" (an inner named element would sit between list and items).
  override updated(changed: Map<PropertyKey, unknown>) {
    super.updated?.(changed);
    if (changed.has('label')) { if (this.label) this.setAttribute('aria-label', this.label); else if (changed.get('label')) this.removeAttribute('aria-label'); }
  }
  override render() {
    return html`<div part="base"><slot></slot></div>`;
  }
}

/**
 * One entry in a `<pm-timeline>`: a heading, time and details.
 * @tag pm-timeline-item
 * @slot - Details.
 * @slot icon - Icon inside the dot.
 * @example <pm-timeline-item heading="Deployed" time="2 min ago" tone="success">Production is live.</pm-timeline-item>
 */
export class PmTimelineItem extends PmElement {
  static override componentName = 'timeline-item';
  static override styles = [...PmElement.styles, timelineCss, css`:host { display: block; } .pm-timeline-item { padding-block-end: var(--pm-space-5); } .pm-timeline-item::before { display: block; } :host(:last-of-type) .pm-timeline-item { padding-block-end: 0; } :host(:last-of-type) .pm-timeline-item::before { display: none; }`];
  static override properties: PropertyDeclarations = { icon: { reflect: true }, heading: {}, time: {}, datetime: {} };
  /** Registered icon name (see `registerIcons`); an `icon` slot overrides it. */
  declare icon?: string | undefined;
  declare heading?: string | undefined;
  /** Display time, e.g. "2 min ago". */
  declare time?: string | undefined;
  /** Machine-readable time for `<time datetime>`. */
  declare datetime?: string | undefined;
  override connectedCallback() { super.connectedCallback(); this.setAttribute('role', 'listitem'); }
  override render() {
    const icon = slotState(this, () => !!this.icon || !!this.querySelector?.(':scope > [slot="icon"]'));
    return html`<div class="pm-timeline-item" part="base">
      <span class="pm-timeline-dot" part="dot" ?data-empty=${!icon.value}><slot name="icon" @slotchange=${icon.changed}>${namedIcon(this.icon)}</slot></span>
      <div class="pm-timeline-body">
        <div class="pm-timeline-head">
          <span part="heading">${this.heading}</span>
          ${this.time ? html`<time datetime=${this.datetime ?? nothing}>${this.time}</time>` : nothing}
        </div>
        <div class="pm-timeline-content" part="content"><slot></slot></div>
      </div>
    </div>`;
  }

  protected override firstUpdated() {
    if (this.hasAttribute('data-pm-ssr') && this.querySelector(':scope > [slot="icon"]')) {
      this.renderRoot.querySelector('[data-empty]')?.removeAttribute('data-empty');
    }
  }
}

defineElement('pm-timeline', PmTimeline);
defineElement('pm-timeline-item', PmTimelineItem);

declare global {
  interface HTMLElementTagNameMap {
    'pm-timeline': PmTimeline;
    'pm-timeline-item': PmTimelineItem;
  }
}
