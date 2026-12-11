/** Pieces several chart types draw: the neumorphic well filter, the tooltip, value-axis ticks. */
import { html, nothing, svg, type TemplateResult } from 'lit';
import type { Reading } from './types';

/** The slot a mark sits in, pressed into the surface: an inner shade and a lit edge (shown on neumorphic only). */
export const wellFilter = (id: string) => svg`<defs><filter id=${id} x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
  <feFlood class="pm-chart-shade" result="sc"></feFlood><feComposite in="sc" in2="SourceAlpha" operator="out" result="so"></feComposite>
  <feOffset in="so" dx="1.5" dy="1.5" result="sd"></feOffset><feGaussianBlur in="sd" stdDeviation="1.5" result="sb"></feGaussianBlur>
  <feComposite in="sb" in2="SourceAlpha" operator="in" result="shade"></feComposite>
  <feFlood class="pm-chart-lit" result="lc"></feFlood><feComposite in="lc" in2="SourceAlpha" operator="out" result="lo"></feComposite>
  <feOffset in="lo" dx="-1.5" dy="-1.5" result="ld"></feOffset><feGaussianBlur in="ld" stdDeviation="1.5" result="lb"></feGaussianBlur>
  <feComposite in="lb" in2="SourceAlpha" operator="in" result="lit"></feComposite>
  <feMerge><feMergeNode in="SourceGraphic"></feMergeNode><feMergeNode in="shade"></feMergeNode><feMergeNode in="lit"></feMergeNode></feMerge>
</filter></defs>`;

/** Grid lines (engraved on neumorphic) across a plot at each tick. */
export const gridLine = (x1: number, x2: number, y: number, zero = false) => {
  const at = Math.round(y);
  return svg`<line class="pm-chart-grid ${zero ? 'pm-chart-zero' : ''}" x1=${x1} x2=${x2} y1=${at + 0.5} y2=${at + 0.5}></line>
    <line class="pm-chart-groove" x1=${x1} x2=${x2} y1=${at + 1.5} y2=${at + 1.5}></line>`;
};

/** Width in pixels of axis text (the 0.75rem tabular figures charts use), close enough to lay out by. */
export const textWidth = (text: string) => text.length * 7;

/**
 * The tooltip of the active item, beside (x, y) in the plot: to the right of it, or to its left past the middle;
 * below it, or above it in the lower half.
 */
export function tip(x: number, y: number, W: number, H: number, title: string, rows: Reading[]): TemplateResult | typeof nothing {
  const left = x > W / 2;
  const up = y > H / 2;
  const tx = left ? `max(0px, calc(${x - 12}px - 100%))` : `${x + 12}px`;
  const ty = up ? `max(0px, calc(${y - 8}px - 100%))` : `${y + 8}px`;
  return html`<div class="pm-chart-tip" part="tooltip" style="translate: ${tx} ${ty}">
    <span class="pm-chart-tip-title">${title}</span>
    ${rows.map((r) => html`<span class="pm-chart-tip-row">${r.color ? html`<span class="pm-chart-swatch" style="--_c:${r.color}" ?data-line=${r.line}></span>` : nothing}${r.name}<strong>${r.value}</strong></span>`)}
  </div>`;
}
