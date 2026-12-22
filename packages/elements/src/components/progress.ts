import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PmElement, defineElement } from '../base';
import progressCss from '../styles/progress';

/**
 * Progress bar or ring (`variant="circular"`); determinate when `value` is set, indeterminate otherwise.
 * @tag pm-progress
 * @example <pm-progress label="Uploading" value="40"></pm-progress>
 */
export class PmProgress extends PmElement {
  static override componentName = 'progress';
  static override styles = [...PmElement.styles, progressCss,
    // A block, so the bar does not sit on a text line with empty space above it.
    css`
      :host { display: block; }
      .pm-progress { display: block; }
      .head { display: flex; justify-content: space-between; gap: var(--pm-space-2); margin-block-end: var(--pm-space-1-5, 0.375rem);
        font-size: var(--pm-font-size-sm); font-weight: 500; color: var(--pm-color-fg); }
      .value { color: var(--pm-color-fg-muted); font-variant-numeric: tabular-nums; }
      :host([variant="circular"]) { display: inline-block; }
      .ring { --_s: 2.75rem; position: relative; display: inline-grid; place-items: center; inline-size: var(--_s); block-size: var(--_s); color: var(--pm-tone-solid); }
      .ring[data-size="sm"] { --_s: 1.75rem; } .ring[data-size="lg"] { --_s: 4.5rem; }
      .ring svg { position: absolute; inset: 0; inline-size: 100%; block-size: 100%; rotate: -90deg; }
      .ring .track { stroke: var(--pm-sf-active); }
      .ring .bar { stroke: currentColor; stroke-linecap: round; }
      @media (prefers-reduced-motion: no-preference) { .ring .bar { transition: stroke-dashoffset var(--pm-duration-slow) var(--pm-ease-standard); } }
      .ring[data-indeterminate] svg { animation: pm-ring-spin var(--pm-loop-spin) linear infinite; }
      @media (prefers-reduced-motion: reduce) { .ring[data-indeterminate] svg { animation-duration: calc(var(--pm-loop-spin) * var(--pm-loop-reduced)); } }
      @keyframes pm-ring-spin { to { rotate: 270deg; } }
      .ring .pct { font-size: calc(var(--_s) * 0.26); font-weight: 600; font-variant-numeric: tabular-nums; color: var(--pm-color-fg); }
      @media (forced-colors: active) { .ring .bar { stroke: Highlight; } .ring .track { stroke: GrayText; } }
    `,
  ];
  static override properties: PropertyDeclarations = {
    value: { type: Number }, max: { type: Number }, label: {}, size: { reflect: true },
    variant: { reflect: true },
    hideLabel: { type: Boolean, attribute: 'hide-label' }, showValue: { type: Boolean, attribute: 'show-value' },
  };
  declare value?: number | undefined;
  declare max: number;
  /** Visible label and accessible name. */
  declare label?: string | undefined;
  declare size?: 'sm' | 'md' | 'lg' | undefined;
  /** `linear` (default) or `circular`. */
  declare variant?: 'linear' | 'circular' | undefined;
  /** Keep the label as accessible name only. */
  declare hideLabel: boolean;
  /** Show the percentage next to the label. */
  declare showValue: boolean;
  constructor() {
    super();
    this.max = 100;
    this.hideLabel = false;
    this.showValue = false;
  }
  override render() {
    const pct = this.value != null ? Math.round((this.value / (this.max || 100)) * 100) : null;
    const head = this.label && !this.hideLabel;
    if (this.variant === 'circular') {
      const r = 20;
      const c = 2 * Math.PI * r;
      const off = pct == null ? c * 0.72 : c * (1 - Math.min(100, Math.max(0, pct)) / 100);
      return html`<span class="ring" part="base" role="progressbar" data-size=${ifDefined(this.size)} ?data-indeterminate=${pct == null}
          aria-label=${ifDefined(this.label)} aria-valuemin="0" aria-valuemax=${pct == null ? nothing : this.max}
          aria-valuenow=${pct == null ? nothing : (this.value ?? 0)}>
        <svg viewBox="0 0 48 48" aria-hidden="true"><circle class="track" cx="24" cy="24" r=${r} fill="none" stroke-width="4"></circle>
          <circle class="bar" cx="24" cy="24" r=${r} fill="none" stroke-width="4" stroke-dasharray=${c} stroke-dashoffset=${off}></circle></svg>
        ${this.showValue && pct != null ? html`<span class="pct" aria-hidden="true">${pct}%</span>` : nothing}
      </span>`;
    }
    // The label and progress share one private shadow root. Keep their ID stable across server requests.
    return html`${head || (this.showValue && pct != null)
        ? html`<div class="head"><label for="progress">${head ? this.label : ''}</label>${this.showValue && pct != null ? html`<span class="value" aria-hidden="true">${pct}%</span>` : nothing}</div>`
        : nothing}
      <progress part="base" id="progress" class="pm-progress" data-size=${ifDefined(this.size)} max=${this.max}
      value=${ifDefined(this.value ?? undefined)} aria-label=${ifDefined(head ? undefined : this.label)}></progress>`;
  }
}

defineElement('pm-progress', PmProgress);

declare global {
  interface HTMLElementTagNameMap {
    'pm-progress': PmProgress;
  }
}
