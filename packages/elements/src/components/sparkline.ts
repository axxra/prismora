import { css, html, svg, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import chartCss from '../styles/chart';

/** "3, 5 8" or a JSON array → numbers. */
export const numberList = {
  fromAttribute: (v: string | null): number[] => (v ?? '').replace(/[[\]]/g, '').split(/[\s,]+/).filter(Boolean).map(Number).filter((n) => Number.isFinite(n)),
  toAttribute: (v: number[]) => v.join(','),
};

/**
 * Sparkline: a small trend chart without axes, for stat cards and table cells.
 *
 * Takes the colour of its `tone`. With a `label` it is announced with its first and last value; without one it is
 * decorative. Size with `--pm-sparkline-width` / `--pm-sparkline-height`.
 * @tag pm-sparkline
 * @example <pm-sparkline values="4,6,5,8,7,11,12" label="Revenue, last 7 days" tone="success"></pm-sparkline>
 */
export class PmSparkline extends PmElement {
  static override componentName = 'sparkline';
  static override styles = [...PmElement.styles, chartCss, css`:host { display: inline-block; vertical-align: middle; } :host([hidden]) { display: none; }`];
  static override properties: PropertyDeclarations = { values: { converter: numberList }, type: { reflect: true }, label: {} };
  /** The numbers to plot, in order: `values="3,5,4,8"` or an array property. */
  declare values: number[];
  /** line (default), area or bar. */
  declare type?: 'line' | 'area' | 'bar' | undefined;
  /** Accessible name, e.g. "Revenue, last 7 days". */
  declare label?: string | undefined;

  constructor() { super(); this.values = []; }

  override render() {
    const v = this.values ?? [];
    const W = 100; const H = 32; const pad = 2;
    const min = Math.min(...v);
    const max = Math.max(...v);
    const span = max - min || 1;
    const x = (i: number) => (v.length < 2 ? W / 2 : (i / (v.length - 1)) * W);
    const y = (n: number) => pad + (1 - (n - min) / span) * (H - pad * 2);
    const name = this.label && v.length ? `${this.label}: ${v[0]} to ${v.at(-1)}` : this.label;
    let marks;
    if (this.type === 'bar') {
      const bw = W / Math.max(v.length, 1);
      marks = v.map((n, i) => svg`<rect class="pm-sparkline-bar" x=${i * bw + bw * 0.15} y=${y(n)} width=${bw * 0.7} height=${Math.max(H - y(n), 1)} rx="1"></rect>`);
    } else {
      const line = v.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)},${y(n).toFixed(2)}`).join('');
      marks = svg`${this.type === 'area' && v.length > 1 ? svg`<path class="pm-sparkline-area" d=${`${line}L${W},${H}L0,${H}Z`}></path>` : ''}<path class="pm-sparkline-line" d=${line}></path>`;
    }
    return html`<svg class="pm-sparkline" part="base" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"
      role=${name ? 'img' : 'presentation'} aria-label=${name ?? ''} aria-hidden=${name ? 'false' : 'true'}>${v.length ? marks : ''}</svg>`;
  }
}

defineElement('pm-sparkline', PmSparkline);

declare global {
  interface HTMLElementTagNameMap {
    'pm-sparkline': PmSparkline;
  }
}
