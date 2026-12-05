import { css, html, nothing, svg, type PropertyDeclarations, type TemplateResult } from 'lit';
import { PmElement, defineElement, type Tone } from '../base';
import chartCss from '../styles/chart';
import { numberList } from './sparkline';
import { elementLocale } from '../locale';

export interface ChartSeries {
  name: string;
  values: number[];
  /** Colour role; defaults cycle through accent, secondary, info, success, warning, danger. */
  tone?: Tone;
}

const TONES: Tone[] = ['accent', 'secondary', 'info', 'success', 'warning', 'danger', 'neutral'];
const json = <T>(fallback: T) => ({
  fromAttribute: (v: string | null): T => { try { return v ? JSON.parse(v) as T : fallback; } catch { return fallback; } },
});
const labelList = { fromAttribute: (v: string | null): string[] => { const t = (v ?? '').trim(); if (t.startsWith('[')) { try { return JSON.parse(t) as string[]; } catch { return []; } } return t ? t.split(',').map((s) => s.trim()) : []; } };

/** Round axis steps: 1, 2 or 5 times a power of ten. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) { max = min + 1; }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

export interface PmChartEvents { 'pm-select': { index: number; label: string; values: (number | undefined)[] } }

/** Counts charts, so each has its own well filter id. */
let wells = 0;

/**
 * Chart: bar, line, area and donut charts drawn as SVG, with no dependencies. Colours come from the theme's roles,
 * so charts follow every theme, mode and tone.
 *
 * Data: `labels` (categories) and `series` (`[{ name, values, tone? }]`), as properties or JSON attributes. For one
 * series, `values="4,8,6"` is enough. A donut uses the first series: one slice per label.
 *
 * Reading values: hover or tap shows a tooltip; focus the chart and use the arrow keys to step through the data
 * (Home/End jump, Escape clears). The same data is offered to screen readers as a table.
 * @tag pm-chart
 * @fires pm-select - A data point was clicked or chosen with Enter. `detail.values` has one value per series.
 * @example <pm-chart type="bar" label="Orders per day" labels="Mon,Tue,Wed,Thu,Fri" values="32,45,38,51,60"></pm-chart>
 */
export class PmChart extends PmElement<PmChartEvents> {
  static override componentName = 'chart';
  static override styles = [...PmElement.styles, chartCss, css`:host { display: block; min-inline-size: 0; } :host([hidden]) { display: none; }`];
  static override properties: PropertyDeclarations = {
    type: { reflect: true }, label: {}, labels: { converter: labelList }, series: { converter: json<ChartSeries[]>([]) }, values: { converter: numberList },
    height: { type: Number }, stacked: { type: Boolean }, hideLegend: { type: Boolean, attribute: 'hide-legend' }, valuePrefix: { attribute: 'value-prefix' }, valueSuffix: { attribute: 'value-suffix' },
    loading: { type: Boolean }, emptyText: { attribute: 'empty-text' }, _w: { state: true }, _active: { state: true },
  };
  /** bar (default), line, area or donut. */
  declare type?: 'bar' | 'line' | 'area' | 'donut';
  /** Accessible name and table caption, e.g. "Revenue by month". */
  declare label?: string;
  /** Category names along the x axis (or donut slices): `labels="Jan,Feb,Mar"` or an array. */
  declare labels: string[];
  /** One or more data series: `[{ name, values, tone? }]`. */
  declare series: ChartSeries[];
  /** Shorthand for a single series. */
  declare values?: number[];
  /** Plot height in pixels (default 240; 200 for a donut). */
  declare height?: number;
  /** Stack bars or areas instead of placing them side by side. */
  declare stacked?: boolean;
  /** Hide the legend (shown by default for two or more series and for donuts). */
  declare hideLegend?: boolean;
  /** Text before each value, e.g. "$". */
  declare valuePrefix?: string;
  /** Text after each value, e.g. "%". */
  declare valueSuffix?: string;
  /** Show a placeholder while data loads. */
  declare loading?: boolean;
  /** Message when there is no data (default "No data"). */
  declare emptyText?: string;
  declare _w: number;
  declare _active: number;

  #ro?: ResizeObserver;
  #frame = 0;
  constructor() { super(); this.labels = []; this.series = []; this._w = 0; this._active = -1; }

  override connectedCallback() {
    super.connectedCallback();
    this.#ro = new ResizeObserver(([e]) => {
      const w = Math.round(e!.contentRect.width);
      if (w === this._w) return;
      // Drawn in the next frame. Drawing changes the chart's own height, and doing that while sizes are being
      // reported makes the browser raise a "ResizeObserver loop" error, which error monitors record.
      cancelAnimationFrame(this.#frame);
      this.#frame = requestAnimationFrame(() => { this._w = w; });
    });
    this.#ro.observe(this);
  }
  override disconnectedCallback() { super.disconnectedCallback(); this.#ro?.disconnect(); cancelAnimationFrame(this.#frame); }

  get #data(): ChartSeries[] {
    const s = this.series?.length ? this.series : this.values?.length ? [{ name: this.label ?? 'Value', values: this.values }] : [];
    return s.filter((x) => Array.isArray(x.values));
  }
  get #count() { return Math.max(this.labels?.length ?? 0, ...this.#data.map((s) => s.values.length), 0); }
  #color(i: number, s?: ChartSeries) {
    const data = this.#data;
    if (s?.tone) return `var(--pm-color-${s.tone}-solid)`;
    return data.length === 1 && this.type !== 'donut' ? 'var(--pm-tone-solid)' : `var(--pm-color-${TONES[i % TONES.length]}-solid)`;
  }
  #fmt(n: number, compact = false) {
    const f = new Intl.NumberFormat(elementLocale(this), compact ? { notation: 'compact', maximumFractionDigits: 1 } : { maximumFractionDigits: 2 });
    return `${this.valuePrefix ?? ''}${f.format(n)}${this.valueSuffix ?? ''}`;
  }
  #labelAt(i: number) { return this.labels?.[i] ?? String(i + 1); }

  #setActive(i: number) { if (i !== this._active) this._active = i; }
  #onKey = (e: KeyboardEvent) => {
    const n = this.#count;
    if (!n) return;
    const rtl = getComputedStyle(this).direction === 'rtl' && this.type === 'donut';
    const step = (d: number) => { e.preventDefault(); this.#setActive(this._active < 0 ? (d > 0 ? 0 : n - 1) : (this._active + d + n) % n); };
    if (e.key === 'ArrowRight') step(rtl ? -1 : 1);
    else if (e.key === 'ArrowLeft') step(rtl ? 1 : -1);
    else if (e.key === 'Home') { e.preventDefault(); this.#setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); this.#setActive(n - 1); }
    else if (e.key === 'Escape' && this._active >= 0) { e.preventDefault(); this.#setActive(-1); }
    else if ((e.key === 'Enter' || e.key === ' ') && this._active >= 0) { e.preventDefault(); this.#select(this._active); }
  };
  /** The id of this chart's well filter (ids are per shadow root, but one root can hold several charts' SVGs). */
  #well = `pm-chart-well-${++wells}`;
  #select(i: number) { this.emit('pm-select', { index: i, label: this.#labelAt(i), values: this.#data.map((s) => s.values[i]) }); }

  /* ---------- Cartesian (bar, line, area) ---------- */
  #cartesian(H: number): TemplateResult {
    const data = this.#data; const n = this.#count; const W = Math.max(this._w, 120);
    const type = this.type ?? 'bar';
    const stacked = !!this.stacked && data.length > 1;
    const totals = Array.from({ length: n }, (_, i) => data.reduce((a, s) => a + Math.max(s.values[i] ?? 0, 0), 0));
    const all = data.flatMap((s) => s.values);
    const ticks = niceTicks(Math.min(0, ...all), Math.max(0, ...(stacked ? totals : all)));
    const lo = ticks[0]!; const hi = ticks.at(-1)!;
    const left = Math.max(...ticks.map((t) => this.#fmt(t, true).length)) * 7 + 10;
    const top = 8; const bottom = 24; const right = 8;
    const pw = Math.max(W - left - right, 10); const ph = H - top - bottom;
    const y = (v: number) => top + (1 - (v - lo) / (hi - lo)) * ph;
    const band = pw / n;
    const cx = (i: number) => left + band * (i + 0.5);
    const active = this._active;
    // X labels: thin them out so they never overlap.
    const longest = Math.max(...Array.from({ length: n }, (_, i) => this.#labelAt(i).length), 1) * 7 + 12;
    const every = Math.max(1, Math.ceil(longest / band));

    const marks: TemplateResult[] = [];
    const tracks: TemplateResult[] = [];
    if (type === 'bar') {
      const groups = stacked ? 1 : data.length;
      const bw = Math.min((band * 0.72) / groups, 48);
      data.forEach((s, si) => {
        for (let i = 0; i < n; i++) {
          const v = s.values[i] ?? 0;
          const base = stacked ? data.slice(0, si).reduce((a, p) => a + Math.max(p.values[i] ?? 0, 0), 0) : 0;
          const y0 = y(base); const y1 = y(base + v);
          const x = stacked ? cx(i) - bw / 2 : cx(i) - (bw * groups) / 2 + bw * si;
          // The slot each bar rises in: pressed into the surface on neumorphic, unseen elsewhere.
          if (si === 0 || !stacked) tracks.push(svg`<rect x=${x + 1} y=${top} width=${Math.max(bw - 2, 1)} height=${ph} rx="3"></rect>`);
          marks.push(svg`<rect class="pm-chart-mark" x=${x + 1} y=${Math.min(y0, y1)} width=${Math.max(bw - 2, 1)} height=${Math.max(Math.abs(y1 - y0), v ? 1 : 0)} rx="3"
            fill=${this.#color(si, s)} ?data-dim=${active >= 0 && active !== i}></rect>`);
        }
      });
    } else {
      const acc = new Array<number>(n).fill(0);
      data.forEach((s, si) => {
        const pts = Array.from({ length: n }, (_, i) => {
          const v = s.values[i]; if (v === undefined || v === null) return undefined;
          const base = stacked && type === 'area' ? acc[i]! : 0;
          if (stacked && type === 'area') acc[i] = base + Math.max(v, 0);
          return { x: cx(i), y: y(base + v), y0: y(base) };
        });
        const live = pts.filter((p): p is { x: number; y: number; y0: number } => !!p);
        if (!live.length) return;
        const line = live.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('');
        const color = this.#color(si, s);
        if (type === 'area') marks.push(svg`<path class="pm-chart-area" fill=${color} d=${`${line}${[...live].reverse().map((p) => `L${p.x.toFixed(1)},${p.y0.toFixed(1)}`).join('')}Z`}></path>`);
        marks.push(svg`<path class="pm-chart-line" stroke=${color} d=${line}></path>`);
        if (live.length === 1 || (active >= 0 && pts[active])) {
          const p = pts[active >= 0 ? active : 0] ?? live[0]!;
          marks.push(svg`<circle class="pm-chart-dot" cx=${p.x} cy=${p.y} r="4.5" fill=${color}></circle>`);
        }
      });
    }
    const move = (e: PointerEvent) => {
      const box = (e.currentTarget as Element).getBoundingClientRect();
      const i = Math.floor((e.clientX - box.left - left) / band);
      this.#setActive(i >= 0 && i < n ? i : -1);
    };
    return html`<svg width=${W} height=${H} viewBox="0 0 ${W} ${H}" aria-hidden="true"
      @pointermove=${move} @pointerdown=${move} @pointerleave=${(e: PointerEvent) => { if (e.pointerType === 'mouse') this.#setActive(-1); }}
      @click=${() => { if (this._active >= 0) this.#select(this._active); }}>
      ${ticks.map((t) => svg`<line class="pm-chart-grid ${t === 0 ? 'pm-chart-zero' : ''}" x1=${left} x2=${W - right} y1=${Math.round(y(t)) + 0.5} y2=${Math.round(y(t)) + 0.5}></line>
        <line class="pm-chart-groove" x1=${left} x2=${W - right} y1=${Math.round(y(t)) + 1.5} y2=${Math.round(y(t)) + 1.5}></line>
        <text x=${left - 8} y=${y(t)} text-anchor="end" dominant-baseline="middle">${this.#fmt(t, true)}</text>`)}
      ${Array.from({ length: n }, (_, i) => (i % every === 0 ? svg`<text x=${cx(i)} y=${H - 6} text-anchor="middle">${this.#labelAt(i)}</text>` : nothing))}
      ${active >= 0 && type !== 'bar' ? svg`<line class="pm-chart-guide" x1=${cx(active)} x2=${cx(active)} y1=${top} y2=${top + ph}></line>` : nothing}
      ${tracks.length ? svg`<defs><filter id=${this.#well} x="-20%" y="-5%" width="140%" height="110%" color-interpolation-filters="sRGB">
        <feFlood class="pm-chart-shade" result="sc"></feFlood><feComposite in="sc" in2="SourceAlpha" operator="out" result="so"></feComposite>
        <feOffset in="so" dx="1.5" dy="1.5" result="sd"></feOffset><feGaussianBlur in="sd" stdDeviation="1.5" result="sb"></feGaussianBlur>
        <feComposite in="sb" in2="SourceAlpha" operator="in" result="shade"></feComposite>
        <feFlood class="pm-chart-lit" result="lc"></feFlood><feComposite in="lc" in2="SourceAlpha" operator="out" result="lo"></feComposite>
        <feOffset in="lo" dx="-1.5" dy="-1.5" result="ld"></feOffset><feGaussianBlur in="ld" stdDeviation="1.5" result="lb"></feGaussianBlur>
        <feComposite in="lb" in2="SourceAlpha" operator="in" result="lit"></feComposite>
        <feMerge><feMergeNode in="SourceGraphic"></feMergeNode><feMergeNode in="shade"></feMergeNode><feMergeNode in="lit"></feMergeNode></feMerge>
      </filter></defs><g class="pm-chart-tracks" filter=${`url(#${this.#well})`}>${tracks}</g>` : nothing}
      <g class="pm-chart-marks">${marks}</g>
    </svg>${this.#tip(active, active >= 0 ? cx(active) : 0, W)}`;
  }

  /* ---------- Donut ---------- */
  #donut(H: number): TemplateResult {
    const s = this.#data[0]!; const W = Math.max(this._w, 120);
    const vals = s.values.map((v) => Math.max(v, 0)); const total = vals.reduce((a, b) => a + b, 0) || 1;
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
    const active = this._active;
    return html`<svg width=${W} height=${H} viewBox="0 0 ${W} ${H}" aria-hidden="true" @pointerleave=${(e: PointerEvent) => { if (e.pointerType === 'mouse') this.#setActive(-1); }}>
      <g class="pm-chart-marks">${vals.map((v, i) => (v ? svg`<path class="pm-chart-mark pm-chart-slice" d=${arc(v)} fill=${`var(--pm-color-${TONES[i % TONES.length]}-solid)`} ?data-dim=${active >= 0 && active !== i}
        @pointerenter=${() => this.#setActive(i)} @pointerdown=${() => this.#setActive(i)} @click=${() => this.#select(i)}></path>` : nothing))}</g>
      <text class="pm-chart-total" x=${cx} y=${cy - 2} text-anchor="middle" dominant-baseline="middle">${this.#fmt(active >= 0 ? vals[active] ?? 0 : total, true)}</text>
      <text x=${cx} y=${cy + 20} text-anchor="middle">${active >= 0 ? this.#labelAt(active) : 'Total'}</text>
    </svg>`;
  }

  #tip(i: number, x: number, W: number) {
    if (i < 0) return nothing;
    const data = this.#data;
    const flip = x > W / 2;
    return html`<div class="pm-chart-tip" part="tooltip" style="translate: ${flip ? `max(0px, calc(${x - 12}px - 100%))` : `${x + 12}px`} 4px">
      <span class="pm-chart-tip-title">${this.#labelAt(i)}</span>
      ${data.map((s, si) => html`<span class="pm-chart-tip-row"><span class="pm-chart-swatch" style="inline-size:.6rem;block-size:.6rem;border-radius:2px;background:${this.#color(si, s)}"></span>${data.length > 1 ? s.name : ''}<strong>${s.values[i] === undefined ? '–' : this.#fmt(s.values[i]!)}</strong></span>`)}
    </div>`;
  }

  override render() {
    const data = this.#data; const n = this.#count; const donut = this.type === 'donut';
    const H = this.height ?? (donut ? 200 : 240);
    if (this.loading) return html`<div class="pm-chart" part="base" aria-busy="true"><div class="pm-chart-loading" style="block-size:${H}px" role="status" aria-label="Loading chart"></div></div>`;
    if (!data.length || !n) return html`<div class="pm-chart" part="base"><div class="pm-chart-empty" style="block-size:${H}px">${this.emptyText ?? 'No data'}</div></div>`;
    const legend = !this.hideLegend && (donut || data.length > 1);
    const active = this._active;
    const spoken = active >= 0 ? `${this.#labelAt(active)}: ${data.map((s) => `${data.length > 1 ? `${s.name} ` : ''}${s.values[active] === undefined ? 'no value' : this.#fmt(s.values[active]!)}`).join(', ')}` : '';
    return html`<figure class="pm-chart" part="base" style="margin:0">
      <div class="pm-chart-plot" part="plot" tabindex="0" role="group" aria-roledescription="chart"
        aria-label=${`${this.label ?? 'Chart'}. Use the arrow keys to read values.`}
        @keydown=${this.#onKey} @blur=${() => this.#setActive(-1)}>
        ${this._w ? (donut ? this.#donut(H) : this.#cartesian(H)) : html`<div style="block-size:${H}px"></div>`}
      </div>
      ${legend ? html`<ul class="pm-chart-legend" part="legend">${(donut ? Array.from({ length: n }, (_, i) => ({ name: this.#labelAt(i), color: `var(--pm-color-${TONES[i % TONES.length]}-solid)`, value: this.#fmt(data[0]!.values[i] ?? 0) }))
        : data.map((s, i) => ({ name: s.name, color: this.#color(i, s), value: '' }))).map((l) => html`<li><span class="pm-chart-swatch" style="--_c:${l.color}"></span>${l.name}${l.value ? html` <strong>${l.value}</strong>` : nothing}</li>`)}</ul>` : nothing}
      <span class="pm-visually-hidden" aria-live="polite">${spoken}</span>
      <table class="pm-visually-hidden">
        <caption>${this.label ?? 'Chart data'}</caption>
        <thead><tr><th scope="col">${donut ? 'Segment' : 'Category'}</th>${data.slice(0, donut ? 1 : undefined).map((s) => html`<th scope="col">${s.name}</th>`)}</tr></thead>
        <tbody>${Array.from({ length: n }, (_, i) => html`<tr><th scope="row">${this.#labelAt(i)}</th>${data.slice(0, donut ? 1 : undefined).map((s) => html`<td>${s.values[i] === undefined ? '' : this.#fmt(s.values[i]!)}</td>`)}</tr>`)}</tbody>
      </table>
    </figure>`;
  }
}

defineElement('pm-chart', PmChart);

declare global {
  interface HTMLElementTagNameMap {
    'pm-chart': PmChart;
  }
}
