/**
 * Funnel: one stage per label, top to bottom, each bar as wide as its share of the widest; the band between two
 * stages shows what was lost. Stage names on the start side, value and share of the first stage on the end side.
 */
import type { On } from '../listener';
import { nothing, svg } from 'lit';
import { funnelRows } from './logic';
import type { ChartContext, Drawn } from './types';

/** "45%" of the first stage; nothing where one of the two is missing. */
export const share = (v: number | undefined) => (v === undefined ? '' : `${Math.round(v * 1000) / 10}%`);

export function funnel(c: ChartContext): Drawn {
  const { n, H, active } = c;
  const W = Math.max(c.W, 120);
  const s = c.data[0];
  const rows = funnelRows(Array.from({ length: n }, (_, i) => s?.values[i]));
  const widest = Math.max(...rows.map((r) => r.value ?? 0), 1);
  const names = Array.from({ length: n }, (_, i) => c.clip(c.labelAt(i), Math.min(W * 0.3, 126 * c.k)));
  const side = Math.max(...names.map(c.width)) + 12;
  let values = rows.map((r) => c.fmt(r.value, true, s) + (r.ofFirst === undefined ? '' : ` · ${share(r.ofFirst)}`));
  const room = () => W - side - Math.max(...values.map(c.width)) - 12;
  // Without room for the bars the shares are left out: the tooltip and the table have them.
  if (room() < W * 0.2) values = rows.map((r) => c.fmt(r.value, true, s));
  const end = W - side - room();
  const gap = 6;
  const rh = Math.max((H - gap * (n - 1)) / n, 12);
  const pw = Math.max(W - side - end, 20);
  const mid = (c.rtl ? end : side) + pw / 2;
  /** Half the width of a stage's bar; `undefined` for a missing stage, which has no bar and no band beside it. */
  const half = (i: number) => { const v = rows[i]?.value; return v === undefined ? v : Math.max((v / widest) * pw, 2) / 2; };
  const top = (i: number) => i * (rh + gap);
  const color = c.color(0, s);
  const move = (e: On<SVGSVGElement, PointerEvent>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.floor((e.clientY - box.top + gap / 2) / (rh + gap));
    c.setActive(i >= 0 && i < n ? i : -1);
  };
  return {
    at: active >= 0 ? { x: mid + (half(active) ?? 0), y: top(active) + rh / 2 } : undefined,
    svg: svg`<svg width=${W} height=${H} viewBox="0 0 ${W} ${H}" aria-hidden="true"
      @pointermove=${move} @pointerdown=${move} @pointerleave=${(e: PointerEvent) => { if (e.pointerType === 'mouse') c.setActive(-1); }}
      @click=${() => { if (c.active >= 0) c.select(c.active); }}>
      ${rows.map((_, i) => svg`<text x=${c.rtl ? W : 0} y=${top(i) + rh / 2} dominant-baseline="middle" text-anchor=${c.rtl ? 'end' : 'start'} ?data-active=${i === active}>${names[i]}</text>
        <text x=${c.rtl ? 0 : W} y=${top(i) + rh / 2} dominant-baseline="middle" text-anchor=${c.rtl ? 'start' : 'end'}>${values[i]}</text>`)}
      <g class="pm-chart-marks">
        ${rows.slice(1).map((_, k) => {
          const a = half(k); const b = half(k + 1); const y0 = top(k) + rh; const y1 = top(k + 1);
          return a === undefined || b === undefined ? nothing : svg`<path class="pm-chart-area" fill=${color} d=${`M${mid - a},${y0}L${mid + a},${y0}L${mid + b},${y1}L${mid - b},${y1}Z`}></path>`;
        })}
        ${rows.map((_, i) => { const h = half(i); return h === undefined ? nothing : svg`<rect class="pm-chart-mark" x=${mid - h} y=${top(i)} width=${h * 2} height=${rh} rx="3" fill=${color} ?data-dim=${active >= 0 && active !== i}></rect>`; })}
      </g>
    </svg>`,
  };
}
