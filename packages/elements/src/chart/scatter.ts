/**
 * Scatter and bubble charts: each point at (x, y), its circle's area following `size` when the points have one.
 * Labels name the axes (x, y, size). Without points, each value is drawn as a dot at its category.
 */
import { nothing, svg } from 'lit';
import { bubbleRadius, clamp, niceTicks, scatterOrder, scatterPoints } from './logic';
import { gridLine, textWidth } from './parts';
import type { ChartContext, Drawn } from './types';

export function scatter(c: ChartContext): Drawn {
  const { data, H, active } = c;
  const W = Math.max(c.W, 120);
  const { points, categorical } = scatterPoints(data, c.labelAt);
  const order = scatterOrder(points);
  const all = points.flat();
  const sized = all.some((p) => p.size !== undefined);
  const maxSize = Math.max(...all.map((p) => p.size ?? 0), 0);
  const [xName, yName] = categorical ? [] : c.labels;
  const top = yName ? 24 : 12; const bottom = xName ? 40 : 24; const right = 12;
  // The plot's size before the y labels are known is close enough to size bubbles and the room they need.
  const maxR = sized ? clamp(Math.min(W - 60, H - top - bottom) / 10, 8, 28) : 5;
  // Widen a range by the room the biggest bubble needs, so none is cut by the plot's edge.
  const room = (vs: number[], px: number, zero: boolean): [number, number] => {
    const lo = zero ? Math.min(0, ...vs) : Math.min(...vs); const hi = zero ? Math.max(0, ...vs) : Math.max(...vs);
    const pad = ((hi - lo) * (maxR + 2)) / Math.max(px, 1);
    return [zero && lo === 0 ? lo : lo - pad, hi + pad];
  };
  const [ylo, yhi] = room(all.map((p) => p.y), H - top - bottom, categorical);
  const ticks = niceTicks(c.min ?? ylo, c.max ?? yhi);
  const left = Math.max(...ticks.map((t) => textWidth(c.fmt(t, true, data[0])))) + 10;
  const pw = Math.max(W - left - right, 10); const ph = H - top - bottom;
  const xticks = categorical ? [] : niceTicks(...room(all.map((p) => p.x), pw, false), Math.max(2, Math.min(6, Math.floor(W / 90))));
  const lo = ticks[0]!; const hi = ticks.at(-1)!;
  const y = (v: number) => top + (1 - (clamp(v, lo, hi) - lo) / (hi - lo)) * ph;
  const n = c.n;
  const band = pw / Math.max(n, 1);
  const xlo = xticks[0] ?? 0; const xhi = xticks.at(-1) ?? 1;
  const x = (v: number) => (categorical ? left + band * (v + 0.5) : left + ((clamp(v, xlo, xhi) - xlo) / (xhi - xlo || 1)) * pw);
  const r = (size?: number) => (sized ? bubbleRadius(size ?? 0, maxSize, maxR) : 5);
  const [asi, api] = order[active] ?? [-1, -1];
  const ap = points[asi]?.[api];

  const longest = Math.max(...Array.from({ length: n }, (_, i) => textWidth(c.labelAt(i))), 7) + 12;
  const every = Math.max(1, Math.ceil(longest / band));
  const move = (e: PointerEvent) => {
    const box = (e.currentTarget as Element).getBoundingClientRect();
    const px = e.clientX - box.left; const py = e.clientY - box.top;
    let best = -1; let dist = Infinity;
    order.forEach(([si, pi], k) => {
      const p = points[si]![pi]!;
      const d = Math.hypot(x(p.x) - px, y(p.y) - py) - r(p.size);
      if (d < dist) { dist = d; best = k; }
    });
    c.setActive(dist <= 16 ? best : -1);
  };
  return {
    at: ap ? { x: x(ap.x), y: y(ap.y) } : undefined,
    svg: svg`<svg width=${W} height=${H} viewBox="0 0 ${W} ${H}" aria-hidden="true"
      @pointermove=${move} @pointerdown=${move} @pointerleave=${(e: PointerEvent) => { if (e.pointerType === 'mouse') c.setActive(-1); }}
      @click=${() => { if (c.active >= 0) c.select(c.active); }}>
      ${ticks.map((t) => svg`${gridLine(left, W - right, y(t), t === 0 && categorical)}
        <text x=${left - 8} y=${y(t)} text-anchor="end" dominant-baseline="middle">${c.fmt(t, true, data[0])}</text>`)}
      ${categorical
        ? Array.from({ length: n }, (_, i) => (i % every === 0 ? svg`<text x=${x(i)} y=${top + ph + 18} text-anchor="middle">${c.labelAt(i)}</text>` : nothing))
        : xticks.map((t) => svg`<line class="pm-chart-grid" x1=${Math.round(x(t)) + 0.5} x2=${Math.round(x(t)) + 0.5} y1=${top} y2=${top + ph}></line>
          <text x=${x(t)} y=${top + ph + 18} text-anchor="middle">${c.num(t)}</text>`)}
      ${yName ? svg`<text class="pm-chart-caption" x="0" y="8" dominant-baseline="middle">${yName}</text>` : nothing}
      ${xName ? svg`<text class="pm-chart-caption" x=${W - right} y=${H - 4} text-anchor="end">${xName}</text>` : nothing}
      ${ap ? svg`<line class="pm-chart-guide" x1=${x(ap.x)} x2=${x(ap.x)} y1=${y(ap.y)} y2=${top + ph}></line>
        <line class="pm-chart-guide" x1=${left} x2=${x(ap.x)} y1=${y(ap.y)} y2=${y(ap.y)}></line>` : nothing}
      <g class="pm-chart-marks">${points.map((ps, si) => ps.map((p, pi) => svg`<circle class="pm-chart-mark pm-chart-point" cx=${x(p.x)} cy=${y(p.y)} r=${r(p.size)}
        fill=${c.color(si, data[si])} ?data-bubble=${sized} ?data-active=${si === asi && pi === api} ?data-dim=${!!ap && (si !== asi || pi !== api)}></circle>`))}</g>
    </svg>`,
  };
}
