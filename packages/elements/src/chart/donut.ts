/** Donut: the first series, one slice per label, the total (or the active slice) in the middle. */
import { nothing, svg } from 'lit';
import type { ChartContext, Drawn } from './types';

export function donut(c: ChartContext): Drawn {
  const { H, active } = c;
  const W = Math.max(c.W, 120);
  const { values } = c.data[0]!;
  const vals = values.map((v) => Math.max(v ?? 0, 0));
  const total = vals.reduce((a, b) => a + b, 0);
  const shown = active >= 0 ? values[active] : total;
  const r = Math.min(W, H) / 2 - 4; const inner = r * 0.64; const cx = W / 2; const cy = H / 2;
  let a = -Math.PI / 2;
  const arc = (v: number) => {
    const b = a + (v / total) * Math.PI * 2;
    const large = b - a > Math.PI ? 1 : 0;
    const p = (rad: number, ang: number) => `${(cx + rad * Math.cos(ang)).toFixed(2)},${(cy + rad * Math.sin(ang)).toFixed(2)}`;
    // A full circle cannot be one arc: stop just short of it.
    const end = Math.min(b, a + Math.PI * 2 - 0.0001);
    const d = `M${p(r, a)}A${r},${r} 0 ${large} 1 ${p(r, end)}L${p(inner, end)}A${inner},${inner} 0 ${large} 0 ${p(inner, a)}Z`;
    a = b;
    return d;
  };
  return {
    svg: svg`<svg width=${W} height=${H} viewBox="0 0 ${W} ${H}" aria-hidden="true" @pointerleave=${(e: PointerEvent) => { if (e.pointerType === 'mouse') c.setActive(-1); }}>
      <g class="pm-chart-marks">${vals.map((v, i) => (v ? svg`<path class="pm-chart-mark pm-chart-slice" d=${arc(v)} fill=${c.slice(i)} ?data-dim=${active >= 0 && active !== i}
        @pointerenter=${() => c.setActive(i)} @pointerdown=${() => c.setActive(i)} @click=${() => c.select(i)}></path>` : nothing))}</g>
      <text class="pm-chart-total" x=${cx} y=${cy - 2} text-anchor="middle" dominant-baseline="middle">${shown === undefined ? '–' : c.fmt(shown, true)}</text>
      <text x=${cx} y=${cy + 20} text-anchor="middle">${active >= 0 ? c.labelAt(active) : 'Total'}</text>
    </svg>`,
  };
}
