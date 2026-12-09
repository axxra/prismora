/**
 * Heat map: a grid with one row per series and one column per label, each cell shaded by its value in five steps of
 * the chart's tone. For a calendar, make the rows weekdays and the columns weeks.
 */
import { nothing, svg } from 'lit';
import { clamp, clip, heatLevel } from './logic';
import { textWidth } from './parts';
import type { ChartContext, Drawn } from './types';

/** Colour steps of a heat map. */
export const HEAT_STEPS = 5;
/** The fill of heat step `level` (1 to HEAT_STEPS): the tone, more opaque for higher values, over any surface. */
export const heatFill = (level: number) => `color-mix(in oklab, var(--pm-tone-solid) ${Math.round((level / HEAT_STEPS) * 100)}%, transparent)`;

/** The lowest and highest value a heat map shades between. */
export function heatRange(c: Pick<ChartContext, 'data' | 'min' | 'max'>): [number, number] {
  const all = c.data.flatMap((s) => s.values.filter((v) => Number.isFinite(v)));
  return [c.min ?? Math.min(...all, Infinity), c.max ?? Math.max(...all, -Infinity)];
}

export function heatmap(c: ChartContext): Drawn {
  const { data, n, H, active } = c;
  const W = Math.max(c.W, 120);
  const [lo, hi] = heatRange(c);
  const chars = clamp(Math.floor((W * 0.25) / 7), 3, 16);
  const names = data.map((s) => clip(s.name, chars));
  const side = Math.max(...names.map(textWidth)) + 10;
  const top = 2; const bottom = 22; const right = 2;
  const cw = Math.max((W - side - right) / n, 2);
  const ch = Math.max((H - top - bottom) / data.length, 2);
  const gap = clamp(Math.min(cw, ch) * 0.12, 1, 4);
  const x = (col: number) => side + col * cw;
  const y = (row: number) => top + row * ch;
  const longest = Math.max(...Array.from({ length: n }, (_, i) => textWidth(c.labelAt(i))), 7) + 10;
  const every = Math.max(1, Math.ceil(longest / cw));
  const arow = active >= 0 ? Math.floor(active / n) : -1; const acol = active >= 0 ? active % n : -1;
  const move = (e: PointerEvent) => {
    const box = (e.currentTarget as Element).getBoundingClientRect();
    const col = Math.floor((e.clientX - box.left - side) / cw); const row = Math.floor((e.clientY - box.top - top) / ch);
    c.setActive(col >= 0 && col < n && row >= 0 && row < data.length ? row * n + col : -1);
  };
  return {
    at: active >= 0 ? { x: x(acol) + cw / 2, y: y(arow) + ch / 2 } : undefined,
    svg: svg`<svg width=${W} height=${H} viewBox="0 0 ${W} ${H}" aria-hidden="true"
      @pointermove=${move} @pointerdown=${move} @pointerleave=${(e: PointerEvent) => { if (e.pointerType === 'mouse') c.setActive(-1); }}
      @click=${() => { if (c.active >= 0) c.select(c.active); }}>
      ${names.map((name, r) => svg`<text x=${side - 8} y=${y(r) + ch / 2} text-anchor="end" dominant-baseline="middle" ?data-active=${r === arow}>${name}</text>`)}
      ${Array.from({ length: n }, (_, i) => (i % every === 0 || i === acol ? svg`<text x=${x(i) + cw / 2} y=${H - 6} text-anchor="middle" ?data-active=${i === acol}>${c.labelAt(i)}</text>` : nothing))}
      <g class="pm-chart-marks">${data.map((s, r) => Array.from({ length: n }, (_, i) => {
        const v = s.values[i];
        const empty = v === undefined || v === null || !Number.isFinite(v);
        return svg`<rect class="pm-chart-mark pm-chart-cell" x=${x(i) + gap / 2} y=${y(r) + gap / 2} width=${cw - gap} height=${ch - gap} rx=${Math.min(3, (cw - gap) / 3)}
          fill=${empty ? 'none' : heatFill(heatLevel(v, lo, hi, HEAT_STEPS))} ?data-empty=${empty} ?data-active=${r * n + i === active}></rect>`;
      }))}</g>
    </svg>`,
  };
}
