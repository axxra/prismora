/** Bar, line, area and combo (bars with lines on a second axis) charts: categories along x, values up. */
import { nothing, svg, type TemplateResult } from 'lit';
import { seriesDash } from './series-style';
import { alignedTicks, clamp, clip, niceTicks } from './logic';
import { gridLine, textWidth, wellFilter } from './parts';
import type { ChartContext, Drawn, Series } from './types';

type Kind = 'bar' | 'line' | 'area';
type Axis = 'primary' | 'secondary';

/** How each series is drawn: one kind for bar, line and area charts; per series in a combo. */
export function kindsOf(c: Pick<ChartContext, 'type' | 'data'>): Kind[] {
  return c.data.map((s, si) => (c.type === 'combo' ? (s.kind ?? (si === 0 ? 'bar' : 'line')) : c.type === 'line' ? 'line' : c.type === 'area' ? 'area' : 'bar'));
}

/** The axis each series is read against. Two only in a combo with series on both. */
export function axesOf(c: Pick<ChartContext, 'type' | 'data'>, kinds = kindsOf(c)): Axis[] {
  if (c.type !== 'combo') return c.data.map(() => 'primary');
  const bars = kinds.includes('bar');
  const axes = c.data.map((s, si): Axis => s.axis ?? (bars && kinds[si] !== 'bar' ? 'secondary' : 'primary'));
  return axes.includes('primary') ? axes : axes.map(() => 'primary');
}

export function cartesian(c: ChartContext): Drawn {
  const { data, n, H, active } = c;
  const W = Math.max(c.W, 120);
  const kinds = kindsOf(c);
  const axes = axesOf(c, kinds);
  const two = axes.includes('secondary');
  // Bars stack with bars and areas with areas, each on its own axis; lines never stack.
  const group = (si: number) => `${kinds[si]}|${axes[si]}`;
  const stacks = c.stacked && data.length > 1;
  const stacked = (si: number) => stacks && kinds[si] !== 'line' && data.some((_, sj) => sj !== si && group(sj) === group(si));
  const base = (si: number, i: number) => {
    if (!stacked(si)) return 0;
    const negative = (data[si]?.values[i] ?? 0) < 0;
    let sum = 0;
    for (let sj = 0; sj < si; sj++) {
      const value = data[sj]?.values[i] ?? 0;
      if (group(sj) === group(si) && Number.isFinite(value) && (value < 0) === negative) sum += value;
    }
    return sum;
  };

  const extent = (axis: Axis) => {
    let lo = 0; let hi = 0;
    data.forEach((s, si) => {
      if (axes[si] !== axis) return;
      s.values.forEach((v, i) => {
        if (!Number.isFinite(v)) return;
        const total = base(si, i) + v;
        lo = Math.min(lo, total);
        hi = Math.max(hi, total);
      });
    });
    return [lo, hi] as const;
  };
  const [plo, phi] = extent('primary');
  const ticks = niceTicks(c.min ?? plo, c.max ?? phi);
  const [slo, shi] = two ? extent('secondary') : [0, 1];
  const ticks2 = two ? alignedTicks(slo, shi, ticks.length - 1) : [];
  const first = (axis: Axis) => data[axes.indexOf(axis)];
  const tickText = (t: number, axis: Axis) => c.fmt(t, true, two ? first(axis) : undefined);

  const left = Math.max(...ticks.map((t) => textWidth(tickText(t, 'primary')))) + 10;
  const right = two ? Math.max(...ticks2.map((t) => textWidth(tickText(t, 'secondary')))) + 10 : 8;
  const top = two ? 24 : 8; const bottom = 24;
  const pw = Math.max(W - left - right, 10); const ph = H - top - bottom;
  const scale = (t: number[]) => { const lo = t[0]!; const hi = t.at(-1)!; return (v: number) => top + (1 - (clamp(v, lo, hi) - lo) / (hi - lo)) * ph; };
  const y1 = scale(ticks);
  const y2 = two ? scale(ticks2) : y1;
  const yOf = (si: number) => (axes[si] === 'secondary' ? y2 : y1);
  const band = pw / n;
  const cx = (i: number) => left + band * (i + 0.5);
  // X labels: thin them out so they never overlap.
  const longest = Math.max(...Array.from({ length: n }, (_, i) => textWidth(c.labelAt(i))), 7) + 12;
  const every = Math.max(1, Math.ceil(longest / band));

  const areas: TemplateResult[] = [];
  const bars: TemplateResult[] = [];
  const lines: TemplateResult[] = [];
  const tracks: TemplateResult[] = [];
  // Bars side by side: one slot per bar series, or per stack when stacked.
  const barSeries = data.map((_, si) => si).filter((si) => kinds[si] === 'bar');
  const slots = [...new Set(barSeries.map((si) => (stacked(si) ? group(si) : String(si))))];
  const slotOf = (si: number) => slots.indexOf(stacked(si) ? group(si) : String(si));
  const bw = Math.min((band * 0.72) / Math.max(slots.length, 1), 48);
  const tracked = new Set<number>();
  for (const si of barSeries) {
    const s = data[si]!; const y = yOf(si);
    for (let i = 0; i < n; i++) {
      const v = s.values[i] ?? 0;
      if (!Number.isFinite(v)) continue;
      const b = base(si, i);
      const ya = y(b); const yb = y(b + v);
      const x = cx(i) - (bw * slots.length) / 2 + bw * slotOf(si);
      // The slot each bar rises in: pressed into the surface on neumorphic, unseen elsewhere.
      const key = i * 1000 + slotOf(si);
      if (!tracked.has(key)) { tracked.add(key); tracks.push(svg`<rect x=${x + 1} y=${top} width=${Math.max(bw - 2, 1)} height=${ph} rx="3"></rect>`); }
      bars.push(svg`<rect class="pm-chart-mark" x=${x + 1} y=${Math.min(ya, yb)} width=${Math.max(bw - 2, 1)} height=${Math.max(Math.abs(yb - ya), v ? 1 : 0)} rx="3"
        fill=${c.color(si, s)} ?data-dim=${active >= 0 && active !== i}></rect>`);
    }
  }
  data.forEach((s, si) => {
    const kind = kinds[si];
    if (kind === 'bar') return;
    const y = yOf(si);
    const pts = Array.from({ length: n }, (_, i) => {
      const v = s.values[i]; if (v === undefined || !Number.isFinite(v)) return undefined;
      const b = base(si, i);
      return { x: cx(i), y: y(b + v), y0: y(b) };
    });
    const color = c.color(si, s);
    // Missing readings are gaps. Break both the stroke and the filled polygon there.
    for (let from = 0; from < pts.length;) {
      if (!pts[from]) { from++; continue; }
      let end = from + 1;
      while (pts[end]) end++;
      const live = pts.slice(from, end).filter((p) => p !== undefined);
      const line = live.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('');
      if (kind === 'area') areas.push(svg`<path class="pm-chart-area" fill=${color} d=${`${line}${[...live].reverse().map((p) => `L${p.x.toFixed(1)},${p.y0.toFixed(1)}`).join('')}Z`}></path>`);
      lines.push(svg`<path class="pm-chart-line" stroke=${color} stroke-dasharray=${seriesDash(si)} d=${line}></path>`);
      const p = live.length === 1 ? live[0] : active >= from && active < end ? pts[active] : undefined;
      if (p) lines.push(svg`<circle class="pm-chart-dot" cx=${p.x} cy=${p.y} r="4.5" fill=${color}></circle>`);
      from = end;
    }
  });
  const move = (e: PointerEvent) => {
    const box = (e.currentTarget as Element).getBoundingClientRect();
    const i = Math.floor((e.clientX - box.left - left) / band);
    c.setActive(i >= 0 && i < n ? i : -1);
  };
  // With two axes, each is captioned with the series read against it.
  const caption = (axis: Axis) => clip(data.filter((_, si) => axes[si] === axis).map((s: Series) => s.name).join(', '), Math.max(Math.floor((W / 2 - 12) / 6.5), 4));
  return {
    at: active >= 0 ? { x: cx(active), y: -4 } : undefined,
    svg: svg`<svg width=${W} height=${H} viewBox="0 0 ${W} ${H}" aria-hidden="true"
      @pointermove=${move} @pointerdown=${move} @pointerleave=${(e: PointerEvent) => { if (e.pointerType === 'mouse') c.setActive(-1); }}
      @click=${() => { if (c.active >= 0) c.select(c.active); }}>
      ${ticks.map((t, k) => svg`${gridLine(left, W - right, y1(t), t === 0)}
        <text x=${left - 8} y=${y1(t)} text-anchor="end" dominant-baseline="middle">${tickText(t, 'primary')}</text>
        ${two ? svg`<text x=${W - right + 8} y=${y1(t)} text-anchor="start" dominant-baseline="middle">${tickText(ticks2[k]!, 'secondary')}</text>` : nothing}`)}
      ${two ? svg`<text class="pm-chart-caption" x="0" y="8" dominant-baseline="middle">${caption('primary')}</text>
        <text class="pm-chart-caption" x=${W} y="8" text-anchor="end" dominant-baseline="middle">${caption('secondary')}</text>` : nothing}
      ${Array.from({ length: n }, (_, i) => (i % every === 0 ? svg`<text x=${cx(i)} y=${H - 6} text-anchor="middle">${c.labelAt(i)}</text>` : nothing))}
      ${active >= 0 && kinds.some((k) => k !== 'bar') ? svg`<line class="pm-chart-guide" x1=${cx(active)} x2=${cx(active)} y1=${top} y2=${top + ph}></line>` : nothing}
      ${tracks.length ? svg`${wellFilter(c.well)}<g class="pm-chart-tracks" filter=${`url(#${c.well})`}>${tracks}</g>` : nothing}
      <g class="pm-chart-marks">${areas}${bars}${lines}</g>
    </svg>`,
  };
}
