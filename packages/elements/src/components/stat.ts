import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import statCss from '../styles/stat';
import { namedIcon } from '../named-icon';

/**
 * Stat / KPI: a labelled number with an optional change indicator.
 * Trend is inferred from the sign of `delta` unless set; `inverse` flips colours (e.g. costs, latency).
 * @tag pm-stat
 * @slot icon - Icon next to the label.
 * @slot - Extra footer content (sparkline, link).
 * @example <pm-stat label="Revenue" value="$48.2k" delta="+12%" description="vs last month"></pm-stat>
 * @example <pm-stat align="center" size="xl" label="Uptime" value="99.98%" description="last 90 days"></pm-stat>
 */
export class PmStat extends PmElement {
  static override componentName = 'stat';
  static override styles = [...PmElement.styles, statCss, css`:host { display: block; }`];
  static override properties: PropertyDeclarations = { icon: { reflect: true },
    label: {}, value: {}, delta: {}, description: {}, trend: { reflect: true }, inverse: { type: Boolean }, size: { reflect: true }, align: { reflect: true },
  };
  /** Registered icon name (see `registerIcons`); an `icon` slot overrides it. */
  declare icon?: string | undefined;
  declare label?: string | undefined;
  declare value?: string | undefined;
  /** Change, e.g. "+12%" or "-3". */
  declare delta?: string | undefined;
  declare description?: string | undefined;
  /** Direction of the change: up, down or flat (colours the delta). */
  declare trend?: 'up' | 'down' | 'neutral' | undefined;
  /** A decrease is good (e.g. error rate). */
  declare inverse?: boolean | undefined;
  /** Size of the value: sm to xl, one step of the type scale each. */
  declare size?: 'sm' | 'md' | 'lg' | 'xl' | undefined;
  /** `center`: label, value and footer centred (a headline figure). */
  declare align?: 'start' | 'center' | undefined;

  override render() {
    const delta = this.delta?.trim();
    const trend = this.trend ?? (!delta || /^[+−-]?0+(?:[.,]0+)?\s*%?$/.test(delta) ? 'neutral' : /^[-−]/.test(delta) ? 'down' : 'up');
    const words = { up: 'increase of', down: 'decrease of', neutral: 'no change of' } as const;
    // A number keeps its own order on a right-to-left page: "+12.5%" was drawn as "12.5%+", "$48.2k" as "48.2k$".
    return html`<div class="pm-stat" part="base" data-size=${this.size ?? nothing} data-align=${this.align ?? nothing}>
      <span class="pm-stat-label" part="label"><slot name="icon">${namedIcon(this.icon)}</slot>${this.label}</span>
      <span class="pm-stat-value" part="value"><bdi>${this.value}</bdi></span>
      <span class="pm-stat-footer">
        ${this.delta ? html`<span class="pm-stat-delta" part="delta" data-trend=${trend} ?data-inverse=${!!this.inverse}><span class="pm-visually-hidden">${translate(this, words[trend])} </span><bdi>${this.delta}</bdi></span>` : nothing}
        ${this.description ? html`<span>${this.description}</span>` : nothing}
        <slot></slot>
      </span>
    </div>`;
  }
}

defineElement('pm-stat', PmStat);

declare global {
  interface HTMLElementTagNameMap {
    'pm-stat': PmStat;
  }
}
