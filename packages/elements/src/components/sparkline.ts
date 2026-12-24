import { css, html, nothing, svg, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import { numberList, numberOf, runsOf } from '../chart/numbers';
import { msg as translate } from '../messages';
import chartCss from '../styles/chart';

/**
 * Sparkline: a small trend chart without axes, for stat cards and table cells.
 *
 * Takes the colour of its `tone`. With a `label` it is announced with its first and last value; without one it is
 * decorative. A missing value (`null`, or an empty place as in `values="3,,4"`) is a gap in the line. Size with
 * `--pm-sparkline-width` / `--pm-sparkline-height`.
 * @tag pm-sparkline
 * @example <pm-sparkline values="4,6,5,8,7,11,12" label="Revenue, last 7 days" tone="success"></pm-sparkline>
 */
export class PmSparkline extends PmElement {
  static override componentName = 'sparkline';
  static override styles = [...PmElement.styles, chartCss, css`:host { display: inline-block; vertical-align: middle; }`];
  static override properties: PropertyDeclarations = { values: { type: Array, converter: numberList }, type: { reflect: true }, label: {} };
  /** The numbers to plot, in order: `values="3,5,4,8"` or an array property. `null` is a gap. */
  declare values: (number | null | undefined)[];
  /** line (default), area or bar. */
  declare type?: 'line' | 'area' | 'bar' | undefined;
  /** Accessible name, e.g. "Revenue, last 7 days". */
  declare label?: string | undefined;

  constructor() { super(); this.values = []; }

  override render() {
    const v = Array.from(this.values ?? [], numberOf);
    const known = v.filter((n) => n !== undefined);
    const [from, to] = [known[0], known.at(-1)];
    const W = 100; const H = 32; const pad = 2;
    const min = Math.min(...known);
    const max = Math.max(...known);
    const span = max - min || 1;
    const x = (i: number) => (v.length < 2 ? W / 2 : (i / (v.length - 1)) * W);
    const y = (n: number) => pad + (1 - (n - min) / span) * (H - pad * 2);
    const range = from === undefined || to === undefined ? translate(this, 'No data') : translate(this, '{from} to {to}', { from, to });
    const name = this.label && v.length ? `${this.label}: ${range}` : this.label;
    let marks;
    if (this.type === 'bar') {
      const bw = W / Math.max(v.length, 1);
      marks = v.map((n, i) => (n === undefined ? nothing : svg`<rect class="pm-sparkline-bar" x=${i * bw + bw * 0.15} y=${y(n)} width=${bw * 0.7} height=${Math.max(H - y(n), 1)} rx="1"></rect>`));
    } else {
      const runs = runsOf(v.map((n, i) => (n === undefined ? n : { x: x(i).toFixed(2), y: y(n).toFixed(2) })));
      const line = (run: typeof runs[number]) => run.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join('');
      const lines = runs.filter((run) => run.length > 1);
      const area = this.type === 'area' ? lines.map((run) => `${line(run)}L${run.at(-1)?.x},${H}L${run[0]?.x},${H}Z`).join('') : '';
      // A value alone between two gaps is a dot: a line without length, with round ends.
      const dots = runs.filter((run) => run.length === 1).map((run) => `${line(run)}h0`).join('');
      marks = [
        area && svg`<path class="pm-sparkline-area" d=${area}></path>`,
        lines.length ? svg`<path class="pm-sparkline-line" d=${lines.map(line).join('')}></path>` : nothing,
        dots && svg`<path class="pm-sparkline-dot" stroke="currentColor" stroke-width="4" stroke-linecap="round" vector-effect="non-scaling-stroke" d=${dots}></path>`,
      ];
    }
    return html`<svg class="pm-sparkline" part="base" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"
      role=${name ? 'img' : 'presentation'} aria-label=${name ?? ''} aria-hidden=${name ? 'false' : 'true'}>${known.length ? marks : nothing}</svg>`;
  }
}

defineElement('pm-sparkline', PmSparkline);

declare global {
  interface HTMLElementTagNameMap {
    'pm-sparkline': PmSparkline;
  }
}
