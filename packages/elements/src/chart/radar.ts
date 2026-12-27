/** Radar: one spoke per label, one outline per series, rings at round values. Spokes run anticlockwise in RTL. */
import type { On } from '../listener';
import { nothing, svg } from 'lit';
import { clamp, nearestSpoke, polar, roomyTicks } from './logic';
import { runsOf } from './numbers';
import type { ChartContext, Drawn } from './types';

/** The line through `points`. */
const outline = (points: readonly (readonly [number, number])[]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');

export function radar(c: ChartContext): Drawn {
  const { data, n, H, active, k } = c;
  const W = Math.max(c.W, 120);
  const all = data.flatMap((s) => s.values.filter((v) => v !== undefined));
  const cx = W / 2; const cy = H / 2;
  const dir = c.rtl ? -1 : 1;
  const deg = (i: number) => (dir * 360 * i) / n;
  /** Which way the name of spoke `i` runs from its end: to the right (1), to the left (-1) or to both sides (0). */
  const way = (i: number) => { const sin = Math.sin((deg(i) * Math.PI) / 180); return sin > 0.3 ? 1 : sin < -0.3 ? -1 : 0; };
  // Room for the spoke names beside the circle; long names are cut (the table and tooltip have them whole).
  let names = Array.from({ length: n }, (_, i) => c.clip(c.labelAt(i), Math.min(W * 0.24, 98 * k)));
  const gap = 4 + 6 * k;
  const side = Math.max(...names.map(c.width), 14) + gap;
  const R = Math.max(Math.min(W / 2 - side, H / 2 - 22 * k), 24);
  const at = (i: number) => polar(cx, cy, R + gap, deg(i));
  // A name at the top or the bottom ends before the names beside it.
  const half = (i: number, beside: number) => {
    const [x, y] = at(i); const [bx, by] = at(beside);
    return Math.abs(by - y) < 14 * k ? (Math.abs(bx - x) - 4 * k) / (way(beside) ? 1 : 2) : W;
  };
  names = names.map((name, i) => (way(i) || n < 2 ? name : c.clip(name, 2 * Math.min(half(i, i - 1), half(i, i + 1)))));
  const ticks = roomyTicks(c.min ?? Math.min(0, ...all), c.max ?? Math.max(0, ...all), R / (13 * k));
  const lo = Math.min(...ticks); const hi = Math.max(...ticks);
  const values = c.axis(ticks, data[0]);
  const rv = (v: number) => ((clamp(v, lo, hi) - lo) / (hi - lo)) * R;
  const ring = (r: number) => `${outline(Array.from({ length: n }, (_, i) => polar(cx, cy, r, deg(i))))}Z`;
  const move = (e: On<SVGSVGElement, PointerEvent>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - box.left - cx; const dy = e.clientY - box.top - cy;
    c.setActive(Math.hypot(dx, dy) <= R + side ? nearestSpoke(dx, dy, n, dir) : -1);
  };
  const outer = active >= 0 ? polar(cx, cy, R, deg(active)) : undefined;
  return {
    at: outer ? { x: outer[0], y: outer[1] } : undefined,
    svg: svg`<svg width=${W} height=${H} viewBox="0 0 ${W} ${H}" aria-hidden="true"
      @pointermove=${move} @pointerdown=${move} @pointerleave=${(e: PointerEvent) => { if (e.pointerType === 'mouse') c.setActive(-1); }}
      @click=${() => { if (c.active >= 0) c.select(c.active); }}>
      ${ticks.slice(1).map((t) => svg`<path class="pm-chart-grid pm-chart-ring" d=${ring(rv(t))}></path>`)}
      ${names.map((name, i) => {
        const [x, y] = polar(cx, cy, R, deg(i));
        const [tx, ty] = at(i);
        return svg`<line class="pm-chart-grid" x1=${cx} y1=${cy} x2=${x} y2=${y}></line>
          <text x=${tx} y=${ty} dominant-baseline="middle" text-anchor=${['end', 'middle', 'start'][way(i) + 1]} ?data-active=${i === active}>${name}</text>`;
      })}
      ${outer ? svg`<line class="pm-chart-guide" x1=${cx} y1=${cy} x2=${outer[0]} y2=${outer[1]}></line>` : nothing}
      <g class="pm-chart-marks">${data.map((s, si) => {
        const color = c.color(si, s);
        const pts = Array.from({ length: n }, (_, i) => { const v = s.values[i]; return v === undefined ? v : polar(cx, cy, rv(v), deg(i)); });
        // A missing value opens the outline: lines from gap to gap, each filled up to the centre. They are read from the
        // first gap on, so that the line across the first spoke stays in one piece.
        const gap = pts.indexOf(undefined);
        return runsOf(gap > 0 ? [...pts.slice(gap), ...pts.slice(0, gap)] : pts).map((run) => {
          const line = outline(run) + (gap < 0 ? 'Z' : '');
          const p = run.length === 1 ? run[0] : run.find((q) => q === pts[active]);
          return svg`<path class="pm-chart-area" fill=${color} d=${gap < 0 ? line : `${outline([[cx, cy], ...run])}Z`}></path><path class="pm-chart-line" stroke=${color} d=${line}></path>
            ${p ? svg`<circle class="pm-chart-dot" cx=${p[0]} cy=${p[1]} r="4.5" fill=${color}></circle>` : nothing}`;
        });
      })}</g>
      ${ticks.map((t, i) => (i ? svg`<text class="pm-chart-ring-value" x=${cx + 4} y=${cy - rv(t)} dominant-baseline="hanging">${values[i]}</text>` : nothing))}
    </svg>`,
  };
}
