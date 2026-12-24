/** Pieces several chart types draw: the neumorphic well filter, grid lines, labels and the tooltip. */
import { html, nothing, svg, type TemplateResult } from 'lit';
import { placeLabels } from './logic';
import type { ChartContext, Reading } from './types';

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

let pen: CanvasRenderingContext2D | null | undefined;

/** Measures labels in their `font`, as CSS writes it. Each text is measured once: a chart is drawn again with every step of the pointer. */
export function ruler(font: string): (text: string) => number {
  const known = new Map<string, number>();
  return (text) => {
    // The figures of a chart are all as wide as a 0.
    const key = text.replace(/\d/g, '0');
    let width = known.get(key);
    if (width === undefined) {
      pen ??= document.createElement('canvas').getContext('2d');
      if (pen) pen.font = font;
      width = pen?.measureText(key).width ?? key.length * 7;
      known.set(key, width);
    }
    return width;
  };
}

/** How many faces of the web fonts in `font` are there. Text has other widths with each of them. */
export function facesOf(font: string): number {
  let count = 0;
  document.fonts?.forEach(({ status, family }) => { if (status === 'loaded' && font.includes(family.replace(/["']/g, ''))) count++; });
  return count;
}

/** The labels under a plot `W` wide, label `i` at `x(i)`. */
export const labelsUnder = (c: ChartContext, texts: string[], x: (i: number) => number, y: number, W: number, active = -1) =>
  placeLabels(texts.map((text) => c.clip(text, W)), x, W, 12 * c.k, c.width, active)
    .map(({ i, at, text }) => svg`<text x=${at} y=${y} text-anchor="middle" ?data-active=${i === active}>${text}</text>`);

/** The big number in a ring whose hole is `room` pixels wide at (cx, y): smaller where it would not fit. */
export const bigNumber = (c: ChartContext, cx: number, y: number, text: string, room: number) =>
  svg`<text class="pm-chart-total" x=${cx} y=${y} text-anchor="middle" dominant-baseline="middle" style="font-size: min(var(--pm-font-size-xl), ${((room * 10 * c.k) / Math.max(c.width(text), 1)).toFixed(1)}px)">${text}</text>`;

/** What stands under the big number, `down` pixels below the middle of a hole with this radius. */
export function underNumber(c: ChartContext, cx: number, cy: number, radius: number, down: number, text: string) {
  const room = 2 * Math.sqrt(Math.max(radius ** 2 - down ** 2, 0));
  return room < 24 * c.k ? nothing : svg`<text x=${cx} y=${cy + down} text-anchor="middle">${c.clip(text, room)}</text>`;
}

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
