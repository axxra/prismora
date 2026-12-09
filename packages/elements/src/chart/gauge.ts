/** Gauge: one value on a 240° arc from `min` to `max`, the value in the middle and the ends named beneath. */
import { nothing, svg } from 'lit';
import { GAUGE_SWEEP, arcPath, clamp, gaugeAngle, gaugeMax, polar } from './logic';
import { wellFilter } from './parts';
import type { ChartContext, Drawn } from './types';

/** The range a gauge is drawn over. */
export function gaugeRange(c: Pick<ChartContext, 'data' | 'min' | 'max'>): [number, number] {
  const v = c.data[0]?.values[0] ?? 0;
  const lo = c.min ?? Math.min(0, v);
  return [lo, c.max ?? gaugeMax(v, lo)];
}

export function gauge(c: ChartContext): Drawn {
  const { H } = c;
  const W = Math.max(c.W, 120);
  const s = c.data[0]!;
  const v = s.values[0] ?? 0;
  const [lo, hi] = gaugeRange(c);
  // The arc reaches cos(60°) = half a radius below the centre; the end labels sit under it.
  const r0 = Math.min((W - 16) / 2, (H - 30) / 1.5);
  const sw = clamp(r0 * 0.16, 8, 22);
  const r = Math.max(r0 - sw / 2, 10);
  const cx = W / 2; const cy = sw / 2 + 4 + r;
  const a0 = -GAUGE_SWEEP / 2; const a1 = GAUGE_SWEEP / 2;
  const track = arcPath(cx, cy, r, a0, a1);
  const pct = ((gaugeAngle(v, lo, hi) - a0) / GAUGE_SWEEP) * 100;
  const [lx, ly] = polar(cx, cy, r, a0); const [hx] = polar(cx, cy, r, a1);
  const named = c.labels.length > 0;
  return {
    svg: svg`<svg width=${W} height=${H} viewBox="0 0 ${W} ${H}" aria-hidden="true" @click=${() => c.select(0)}>
      <path class="pm-chart-track" d=${track} stroke-width=${sw}></path>
      ${wellFilter(c.well)}<g class="pm-chart-tracks" filter=${`url(#${c.well})`}><path class="pm-chart-track" d=${track} stroke-width=${sw}></path></g>
      <g class="pm-chart-marks"><path class="pm-chart-mark pm-chart-gauge" d=${track} stroke=${c.color(0, s)} stroke-width=${sw} pathLength="100"
        stroke-dasharray=${`${pct.toFixed(2)} 200`} style=${`--_v:${pct.toFixed(2)}`} ?data-zero=${pct <= 0}></path></g>
      <text class="pm-chart-total" x=${cx} y=${cy - (named ? 6 : 0)} text-anchor="middle" dominant-baseline="middle">${c.fmt(v, true, s)}</text>
      ${named ? svg`<text x=${cx} y=${cy + 18} text-anchor="middle">${c.labelAt(0)}</text>` : nothing}
      <text x=${lx} y=${ly + sw / 2 + 14} text-anchor="middle">${c.fmt(lo, true, s)}</text>
      <text x=${hx} y=${ly + sw / 2 + 14} text-anchor="middle">${c.fmt(hi, true, s)}</text>
    </svg>`,
  };
}
