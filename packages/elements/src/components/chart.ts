import { jsonList } from '../attribute-properties';
import { chartColor, seriesDash } from '../chart/series-style';
import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues, type TemplateResult } from 'lit';
import { PmElement, defineElement, type Tone } from '../base';
import chartCss from '../styles/chart';
// A page that loads only the chart has `<pm-sparkline>` too.
import './sparkline';
import { elementLocale } from '../locale';
import { afterTask, beforePaint } from '../look';
import { axesOf, cartesian, kindsOf } from '../chart/cartesian';
import { donut } from '../chart/donut';
import { funnel, share } from '../chart/funnel';
import { gauge, gaugeRange } from '../chart/gauge';
import { HEAT_STEPS, heatFill, heatRange, heatmap } from '../chart/heatmap';
import { affixes, axisDigits, clip, decimals, funnelRows, itemCount, scatterOrder, scatterPoints, seriesDecimals } from '../chart/logic';
import { numberList, numberOf } from '../chart/numbers';
import { facesOf, ruler, tip } from '../chart/parts';
import { radar } from '../chart/radar';
import { scatter } from '../chart/scatter';
import type { ChartContext, ChartSeries, ChartType, Drawn, Reading, Series } from '../chart/types';
import { cssValue } from '../css-value';

export { niceTicks } from '../chart/logic';
export type { ChartPoint, ChartSeries, ChartType } from '../chart/types';

const TONES: Tone[] = ['accent', 'secondary', 'info', 'success', 'warning', 'danger', 'neutral'];
const seriesList = { fromAttribute: (v: string | null): ChartSeries[] => jsonList(v, []) };
const labelList = { fromAttribute: (v: string | null): string[] => { const t = (v ?? '').trim(); return t.startsWith('[') ? jsonList(t, []) : t ? t.split(',').map((s) => s.trim()) : []; } };
const optionalNumber = { fromAttribute: (v: string | null) => (v === null || v.trim() === '' || !Number.isFinite(Number(v)) ? undefined : Number(v)) };

const DRAW: Record<ChartType, (c: ChartContext) => Drawn> = {
  bar: cartesian, line: cartesian, area: cartesian, combo: cartesian, donut, scatter, radar, funnel, heatmap, gauge,
};
const TYPES: ChartType[] = ['bar', 'line', 'area', 'combo', 'donut', 'scatter', 'radar', 'funnel', 'heatmap', 'gauge'];
const KINDS: NonNullable<ChartSeries['kind']>[] = ['bar', 'line', 'area'];
const AXES: NonNullable<ChartSeries['axis']>[] = ['primary', 'secondary'];

const told = new Set<string>();
/** `value` where it is one of `words`. Any other is as good as none, and the console names it once. */
function oneOf<T extends string>(setting: string, value: T | null | undefined, words: readonly T[]): T | undefined {
  if (!value) return undefined;
  if (words.includes(value)) return value;
  const what = `<pm-chart> has no ${setting} "${value}"`;
  if (!told.has(what)) console.warn(`Prismora: ${what}, so it draws the default. There is ${words.join(', ')}.`);
  told.add(what);
  return undefined;
}

export interface PmChartEvents {
  'pm-select': { index: number; label: string; values: (number | undefined)[]; series?: number | undefined };
}

/** Counts charts, so each has its own well filter id. */
let wells = 0;

/**
 * Chart: bar, line, area, combo, donut, scatter, radar, funnel, heat map and gauge charts drawn as SVG, no dependencies.
 *
 * Colours come from the theme's roles, so charts follow every theme, mode and tone.
 *
 * Data: `labels` (categories) and `series` (`[{ name, values, tone? }]`), as properties or JSON attributes. For one
 * series, `values="4,8,6"` is enough. A missing value (`null`, or an empty place as in `values="4,,6"`) is a gap at its
 * label: nothing is drawn there, and it is read as "No data". Per type:
 * - `bar`, `line`, `area`: one mark per label and series; `stacked` stacks bars or areas (a stacked area chart).
 * - `combo`: bars with lines. The first series is bars and the others lines on a second value axis, unless a series
 *   sets `kind` (`bar`, `line`, `area`) or `axis` (`primary`, `secondary`); each axis is captioned with its series.
 *   A series' `prefix` and `suffix` format its own values ("$" for revenue, "%" for a rate) in place of the chart's
 *   `value-prefix` and `value-suffix`, which format the series that set neither.
 * - `donut` and `funnel`: the first series, one slice or stage per label.
 * - `scatter`: each series' `points` (`[{ x, y, size?, label? }]`); `labels` then names the axes (x, y, size).
 *   With `size` the points are bubbles whose area follows it. Without points, each value is a dot at its label.
 * - `radar`: one spoke per label, one outline per series.
 * - `heatmap`: one row per series (its `name`) and one column per label, shaded in five steps of the tone. For a
 *   calendar, make the rows weekdays and the columns weeks.
 * - `gauge`: the first value between `min` (default 0) and `max` (default 100, or a round number above the value).
 *
 * Reading values: hover or tap shows a tooltip; focus the chart and use the arrow keys to step through the data
 * (up and down move between the rows of a heat map and the stages of a funnel; Home/End jump, Escape clears). The
 * same data is offered to screen readers as a table.
 * @tag pm-chart
 * @fires pm-select - A data point was clicked or chosen with Enter. `detail.values` has one value per series; in a heat map, scatter or bubble chart it holds the point's values (`[x, y, size]` for a point) and `detail.series` the row or series.
 * @csspart plot - The box around the drawing (focusable, it takes the arrow keys).
 * @csspart legend - The names and colours of the series.
 * @example <pm-chart type="bar" label="Orders per day" labels="Mon,Tue,Wed,Thu,Fri" values="32,45,38,51,60"></pm-chart>
 */
export class PmChart extends PmElement<PmChartEvents> {
  static override componentName = 'chart';
  static override styles = [...PmElement.styles, chartCss, css`:host { display: block; min-inline-size: 0; }`];
  static override properties: PropertyDeclarations = {
    type: { reflect: true }, label: {}, labels: { type: Array, converter: labelList }, series: { type: Array, converter: seriesList }, values: { type: Array, converter: numberList },
    height: { type: Number }, stacked: { type: Boolean }, hideLegend: { type: Boolean, attribute: 'hide-legend' }, valuePrefix: { attribute: 'value-prefix' }, valueSuffix: { attribute: 'value-suffix' },
    min: { type: Number, converter: optionalNumber }, max: { type: Number, converter: optionalNumber },
    loading: { type: Boolean }, emptyText: { attribute: 'empty-text' }, _w: { state: true }, _active: { state: true },
  };
  /** bar (default), line, area, combo, donut, scatter, radar, funnel, heatmap or gauge. */
  declare type?: ChartType | undefined;
  /** Accessible name and table caption, e.g. "Revenue by month". */
  declare label?: string | undefined;
  /** Category names along the x axis (donut slices, radar spokes, funnel stages, heat-map columns); for a scatter chart with points, the names of its axes (x, y, size): `labels="Jan,Feb,Mar"` or an array. */
  declare labels: string[];
  /** One or more data series: `[{ name, values, tone?, kind?, axis?, points?, prefix?, suffix? }]`. */
  declare series: ChartSeries[];
  /** Shorthand for a single series: `values="4,8,6"` or an array. `null` is a gap. */
  declare values?: (number | null | undefined)[] | undefined;
  /** Plot height in pixels (default 240; 200 for a donut or gauge; by row count for a funnel or heat map). */
  declare height?: number | undefined;
  /** Stack bars or areas instead of placing them side by side. */
  declare stacked?: boolean | undefined;
  /** Hide the legend (shown by default for two or more series, for donuts and for a heat map's scale). */
  declare hideLegend?: boolean | undefined;
  /** Text before each value, e.g. "$" (a series with its own `prefix` or `suffix` uses only its own). */
  declare valuePrefix?: string | undefined;
  /** Text after each value, e.g. "%" (a series with its own `prefix` or `suffix` uses only its own). */
  declare valueSuffix?: string | undefined;
  /** Lowest value of the value axis (the y axis, a radar's centre, a heat map's lightest step, a gauge's start); worked out from the data when not set. */
  declare min?: number | undefined;
  /** Highest value of the value axis (a gauge's end, a heat map's darkest step); worked out from the data when not set. */
  declare max?: number | undefined;
  /** Show a placeholder while data loads. */
  declare loading?: boolean | undefined;
  /** Message when there is no data (default "Nothing here"). */
  declare emptyText?: string | undefined;
  declare _w: number;
  declare _active: number;

  #ro?: ResizeObserver | undefined;
  #frame = 0;
  #rtl = false;
  /** The font of the labels, how much larger than 12 pixels it is, and what measures text in it. */
  #font = '';
  #k = 1;
  #width = ruler('');
  #faces = 0;
  /** It is drawn again for what was read just now. */
  #read = false;
  /** Read how the drawing is to look: its direction and the font of its labels. False when nothing changed. */
  #readLook(): boolean {
    this.#rtl = getComputedStyle(this).direction === 'rtl';
    // A chart in the HTML of a server has a size before it takes over its drawing.
    const label = this.renderRoot?.querySelector('text:not([class], [data-active])');
    if (!label) return false;
    const { fontStyle, fontWeight, fontSize, fontFamily } = getComputedStyle(label);
    const font = `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`;
    if (font === this.#font) return false;
    this.#font = font;
    this.#k = parseFloat(fontSize) / 12 || 1;
    this.#width = ruler(font);
    this.#faces = facesOf(font);
    return true;
  }
  /** A web font that comes after the drawing has other widths than the one that stood in for it. Not every browser tells when it is there, only when it is on its way. */
  #fonts = (): undefined => {
    void document.fonts?.ready.then(() => {
      if (!this.isConnected || facesOf(this.#font) === this.#faces) return;
      this.#font = '';
      if (this.#readLook()) this.requestUpdate();
    });
  };
  constructor() { super(); this.labels = []; this.series = []; this._w = 0; this._active = -1; }

  override connectedCallback() {
    super.connectedCallback();
    this.#ro = new ResizeObserver(([e]) => {
      if (!e) return;
      const w = Math.round(e.contentRect.width);
      // A width that went and came back within a frame: the one in between is not to be drawn.
      cancelAnimationFrame(this.#frame);
      if (!this.#readLook() && w === this._w) return;
      // Drawn in the next frame. Drawing changes the chart's own height, and doing that while sizes are being
      // reported makes the browser raise a "ResizeObserver loop" error, which error monitors record.
      this.#frame = requestAnimationFrame(() => { this._w = w; this.requestUpdate(); });
    });
    this.#ro.observe(this);
    document.fonts?.addEventListener('loading', this.#fonts);
    // Whoever asks for `document.fonts.ready` has the browser work out the styles of the page: all charts ask together.
    afterTask(this.#fonts);
  }
  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#ro?.disconnect();
    document.fonts?.removeEventListener('loading', this.#fonts);
    cancelAnimationFrame(this.#frame);
  }

  /** What it draws: `type`, or bars. */
  #type: ChartType = 'bar';
  /** The series as they are drawn: a number or `undefined` (a gap) at every place. */
  #data: Series[] = [];
  protected override updated(changed: PropertyValues<this>) {
    super.updated(changed);
    // After "loading" and "nothing here" the first label has just been drawn: now its font is known.
    if (this._w && !this.#font) beforePaint(this, () => (this.#readLook() ? () => { this.#read = true; this.requestUpdate(); } : undefined));
  }
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    this.#type = oneOf('type', this.type, TYPES) ?? 'bar';
    // With its width comes how it looks, read when that costs nothing.
    if (this._w && !changed.has('_w') && !this.#read) this.#readLook();
    this.#read = false;
    const series: ChartSeries[] = this.series?.length ? this.series : this.values?.length ? [{ name: this.label ?? translate(this, 'Value'), values: this.values }] : [];
    this.#data = series.filter((s) => Array.isArray(s?.values) || Array.isArray(s?.points)).map((s) => {
      const values = Array.isArray(s.values) ? Array.from(s.values, numberOf) : [];
      return {
        ...s, name: String(s.name ?? ''), values, decimals: seriesDecimals(values),
        tone: oneOf('tone', s.tone, TONES), kind: oneOf('kind', s.kind, KINDS), axis: oneOf('axis', s.axis, AXES),
      };
    });
  }
  get #labels() { return this.labels ?? []; }
  /** Categories: labels, or the longest series. */
  get #count() { return Math.max(this.#type === 'scatter' && this.#data.some((s) => s.points?.length) ? 0 : this.#labels.length, ...this.#data.map((s) => s.values.length), 0); }
  /** What the arrow keys step through. */
  get #items() { return itemCount(this.#type, this.#data, this.#count, (i) => this.#labelAt(i)); }
  #color(i: number, s?: Series) {
    if (s?.tone) return cssValue(`var(--pm-color-${s.tone}-mark, var(--pm-color-${s.tone}-text))`);
    return this.#data.length === 1 && this.#type !== 'donut' ? 'var(--pm-tone-mark, var(--pm-tone-text))' : chartColor(i);
  }
  #slice = chartColor;
  #fmt(n: number | undefined, compact = false, s?: Series) {
    if (n === undefined) return translate(this, 'No data');
    return this.#affixed(this.#num(n, compact ? { notation: 'compact', maximumFractionDigits: decimals(n, 1) } : { maximumFractionDigits: decimals(n, s?.decimals ?? 2) }), s);
  }
  #num(n: number, options: Intl.NumberFormatOptions = { maximumFractionDigits: decimals(n, 2) }) { return new Intl.NumberFormat(elementLocale(this), options).format(n); }
  #affixed(text: string, s?: Series) { return affixes(s, this.valuePrefix, this.valueSuffix).join(text); }
  /** The values of one axis, with as many digits as it takes to tell them apart. */
  #axis(values: number[], options: Intl.NumberFormatOptions = {}) {
    const maximumSignificantDigits = axisDigits(values);
    return values.map((v) => this.#num(v, { ...options, maximumSignificantDigits }));
  }
  #ticks = (values: number[], s?: Series) => this.#axis(values, { notation: 'compact' }).map((text) => this.#affixed(text, s));
  #labelAt(i: number) { return String(this.#labels[i] ?? i + 1); }

  #setActive(i: number) { if (i !== this._active) this._active = i; }
  #onKey = (e: KeyboardEvent) => {
    const n = this.#items;
    if (!n) return;
    const type = this.#type;
    const rtl = getComputedStyle(this).direction === 'rtl' && (type === 'donut' || type === 'radar');
    const step = (d: number) => { e.preventDefault(); this.#setActive(this._active < 0 ? (d > 0 ? 0 : n - 1) : (this._active + d + n) % n); };
    // Up and down: between the rows of a heat map, the stages of a funnel.
    const rows = type === 'heatmap' ? this.#count : type === 'funnel' ? 1 : 0;
    if (e.key === 'ArrowRight') step(rtl ? -1 : 1);
    else if (e.key === 'ArrowLeft') step(rtl ? 1 : -1);
    else if (e.key === 'ArrowDown' && rows) step(rows);
    else if (e.key === 'ArrowUp' && rows) step(-rows);
    else if (e.key === 'Home') { e.preventDefault(); this.#setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); this.#setActive(n - 1); }
    else if (e.key === 'Escape' && this._active >= 0) { e.preventDefault(); this.#setActive(-1); }
    else if ((e.key === 'Enter' || e.key === ' ') && this._active >= 0) { e.preventDefault(); this.#select(this._active); }
  };
  /** The id of this chart's well filter (ids are per shadow root, but one root can hold several charts' SVGs). */
  #well = `pm-chart-well-${++wells}`;

  /** Where item `i` of a heat map or scatter chart is: its series and its index there. */
  #locate(i: number): [series: number, index: number] {
    const type = this.#type;
    if (type === 'heatmap') { const n = this.#count; return [Math.floor(i / n), i % n]; }
    if (type === 'scatter') return scatterOrder(scatterPoints(this.#data, (k) => this.#labelAt(k)).points)[i] ?? [0, 0];
    return [-1, i];
  }
  #select(i: number) {
    const type = this.#type; const data = this.#data;
    const [si, k] = this.#locate(i);
    if (type === 'heatmap') return this.emit('pm-select', { index: k, label: this.#labelAt(k), values: [data[si]?.values[k]], series: si });
    if (type === 'scatter') {
      const { points, categorical } = scatterPoints(data, (j) => this.#labelAt(j));
      const p = points[si]?.[k];
      return this.emit('pm-select', { index: categorical ? p?.x ?? k : k, label: p?.label ?? data[si]?.name ?? '', values: [p?.x, p?.y, p?.size], series: si });
    }
    return this.emit('pm-select', { index: k, label: this.#labelAt(k), values: data.map((s) => s.values[k]) });
  }

  /** The title and rows of item `i`: its tooltip and what is read aloud. */
  #reading(i: number): { title: string; rows: Reading[] } {
    const type = this.#type; const data = this.#data;
    const [si, k] = this.#locate(i); const s = data[si], one = data[0];
    const value = (s: Series, v: number | undefined) => this.#fmt(v, false, s);
    if (type === 'heatmap' && s) {
      return { title: `${s.name}, ${this.#labelAt(k)}`, rows: [{ name: '', value: value(s, s.values[k]) }] };
    }
    const { points, categorical } = scatterPoints(type === 'scatter' ? data : [], (j) => this.#labelAt(j));
    const p = points[si]?.[k];
    if (s && p) {
      const [xn, yn, zn] = categorical ? [] : this.#labels;
      const title = categorical ? `${this.#labelAt(p.x)}${data.length > 1 ? `, ${s.name}` : ''}` : p.label ? `${p.label}${data.length > 1 ? `, ${s.name}` : ''}` : s.name;
      const rows: Reading[] = categorical ? [{ name: '', value: value(s, p.y) }]
        : [{ name: xn ?? 'x', value: this.#num(p.x) }, { name: yn ?? 'y', value: value(s, p.y) }];
      if (p.size !== undefined) rows.push({ name: zn ?? translate(this, 'size'), value: this.#num(p.size) });
      return { title, rows };
    }
    if (type === 'gauge' && one) {
      const [lo, hi] = gaugeRange(this.#context());
      return { title: this.#labels.length ? this.#labelAt(0) : this.label ?? translate(this, 'Value'), rows: [{ name: '', value: `${value(one, one.values[0])} (${translate(this, '{from} to {to}', { from: this.#fmt(lo, false, one), to: this.#fmt(hi, false, one) })})` }] };
    }
    if (type === 'funnel' && one) {
      const row = funnelRows(Array.from({ length: this.#count }, (_, j) => one.values[j]))[i];
      const rows: Reading[] = [{ name: '', value: value(one, one.values[i]) }];
      if (row?.ofFirst !== undefined) rows.push({ name: translate(this, 'Of first'), value: share(row.ofFirst) });
      if (i > 0 && row?.ofPrevious !== undefined) rows.push({ name: translate(this, 'Of previous'), value: share(row.ofPrevious) });
      return { title: this.#labelAt(i), rows };
    }
    const shown = type === 'donut' ? data.slice(0, 1) : data;
    const kinds = kindsOf({ type, data });
    const rows: Reading[] = shown.map((s, si) => ({ name: shown.length > 1 ? s.name : '', value: value(s, s.values[i]), color: type === 'donut' ? this.#slice(i) : this.#color(si, s), line: kinds[si] === 'line' && type === 'combo' }));
    const known = data.flatMap((s) => s.values[i] ?? []);
    if (this.stacked && (type === 'bar' || type === 'area') && data.length > 1 && known.length) rows.push({ name: translate(this, 'Total'), value: this.#fmt(known.reduce((a, v) => a + v)) });
    return { title: this.#labelAt(i), rows };
  }

  #context(W = this._w, H = 0): ChartContext {
    return {
      W, H, type: this.#type, data: this.#data, n: this.#count, labels: this.#labels, labelAt: (i) => this.#labelAt(i),
      fmt: (v, compact, s) => this.#fmt(v, compact, s), axis: this.#ticks, plain: (values) => this.#axis(values), color: (i, s) => this.#color(i, s), slice: this.#slice,
      k: this.#k, width: this.#width, clip: (text, room) => clip(text, room, this.#width), total: translate(this, 'Total'),
      active: this._active, setActive: (i) => this.#setActive(i), select: (i) => this.#select(i), stacked: !!this.stacked,
      min: this.min, max: this.max, well: this.#well, rtl: this.#rtl,
    };
  }

  #legend(): TemplateResult | typeof nothing {
    const type = this.#type; const data = this.#data;
    if (this.hideLegend) return nothing;
    if (type === 'heatmap') {
      const [lo, hi] = this.#ticks(heatRange(this.#context()));
      return html`<div class="pm-chart-legend pm-chart-scale" part="legend" aria-hidden="true"><span>${lo}</span>${Array.from({ length: HEAT_STEPS }, (_, k) => html`<span class="pm-chart-swatch" style="--_c:${heatFill(k + 1)}"></span>`)}<span>${hi}</span></div>`;
    }
    let items: { name: string; color: string; value?: string | undefined; line?: boolean }[] = [];
    if (type === 'donut') items = Array.from({ length: this.#count }, (_, i) => ({ name: this.#labelAt(i), color: this.#slice(i), value: this.#fmt(data[0]?.values[i], false, data[0]) }));
    else if (type !== 'funnel' && type !== 'gauge' && data.length > 1) {
      const kinds = kindsOf({ type, data }); const axes = axesOf({ type, data }, kinds); const two = axes.includes('secondary');
      items = data.map((s, i) => ({ name: two && axes[i] === 'secondary' ? translate(this, '{name} (right axis)', { name: s.name }) : s.name, color: this.#color(i, s), line: (type === 'combo' || type === 'line' || type === 'area') && kinds[i] !== 'bar' }));
    }
    if (!items.length) return nothing;
    return html`<ul class="pm-chart-legend" part="legend">${items.map((l, i) => html`<li><span class="pm-chart-swatch" style="--_c:${l.color}" ?data-line=${l.line}>${l.line ? html`<svg viewBox="0 0 28 4" width="28" height="4" aria-hidden="true"><path d="M0 2H28" stroke="currentColor" stroke-width="2" stroke-dasharray=${seriesDash(i)} /></svg>` : nothing}</span>${l.name}${l.value ? html` <strong>${l.value}</strong>` : nothing}</li>`)}</ul>`;
  }

  /** The data as a table for screen readers, laid out the way each type reads (in a visually hidden box, see render). */
  #table(): TemplateResult {
    const type = this.#type; const data = this.#data; const n = this.#count;
    const cell = (s: Series, v: number | undefined) => this.#fmt(v, false, s);
    const caption = html`<caption>${this.label ?? translate(this, 'Chart data')}</caption>`;
    if (type === 'heatmap') {
      return html`<table>${caption}<thead><tr><td></td>${Array.from({ length: n }, (_, i) => html`<th scope="col">${this.#labelAt(i)}</th>`)}</tr></thead>
        <tbody>${data.map((s) => html`<tr><th scope="row">${s.name}</th>${Array.from({ length: n }, (_, i) => html`<td>${cell(s, s.values[i])}</td>`)}</tr>`)}</tbody></table>`;
    }
    if (type === 'scatter') {
      const { points, categorical } = scatterPoints(data, (j) => this.#labelAt(j));
      const sized = points.some((ps) => ps.some((p) => p.size !== undefined));
      const [xn, yn, zn] = categorical ? [translate(this, 'Category'), translate(this, 'Value')] : this.#labels;
      return html`<table>${caption}<thead><tr><th scope="col">${translate(this, 'Series')}</th><th scope="col">${translate(this, 'Point')}</th><th scope="col">${xn ?? 'x'}</th><th scope="col">${yn ?? 'y'}</th>${sized ? html`<th scope="col">${zn ?? translate(this, 'size')}</th>` : nothing}</tr></thead>
        <tbody>${data.flatMap((s, si) => (points[si] ?? []).map((p, k) => html`<tr><td>${s.name}</td><th scope="row">${categorical ? this.#labelAt(p.x) : p.label ?? String(k + 1)}</th><td>${categorical ? this.#labelAt(p.x) : this.#num(p.x)}</td><td>${cell(s, p.y)}</td>${sized ? html`<td>${p.size === undefined ? '' : this.#num(p.size)}</td>` : nothing}</tr>`))}</tbody></table>`;
    }
    const s = data[0];
    if (type === 'gauge' && s) {
      const [lo, hi] = gaugeRange(this.#context());
      return html`<table>${caption}<thead><tr><td></td><th scope="col">${translate(this, 'Value')}</th><th scope="col">${translate(this, 'Minimum')}</th><th scope="col">${translate(this, 'Maximum')}</th></tr></thead>
        <tbody><tr><th scope="row">${this.#labels.length ? this.#labelAt(0) : s.name}</th><td>${cell(s, s.values[0])}</td><td>${this.#fmt(lo, false, s)}</td><td>${this.#fmt(hi, false, s)}</td></tr></tbody></table>`;
    }
    const one = type === 'donut' || type === 'funnel';
    const shown = one ? data.slice(0, 1) : data;
    const rows = type === 'funnel' ? funnelRows(Array.from({ length: n }, (_, i) => s?.values[i])) : [];
    return html`<table>${caption}
      <thead><tr><th scope="col">${type === 'donut' ? translate(this, 'Segment') : type === 'funnel' ? translate(this, 'Stage') : translate(this, 'Category')}</th>${shown.map((s) => html`<th scope="col">${s.name}</th>`)}${type === 'funnel' ? html`<th scope="col">${translate(this, 'Of first')}</th>` : nothing}</tr></thead>
      <tbody>${Array.from({ length: n }, (_, i) => html`<tr><th scope="row">${this.#labelAt(i)}</th>${shown.map((s) => html`<td>${cell(s, s.values[i])}</td>`)}${type === 'funnel' ? html`<td>${share(rows[i]?.ofFirst)}</td>` : nothing}</tr>`)}</tbody>
    </table>`;
  }

  #height(): number {
    if (this.height) return this.height;
    const type = this.#type;
    if (type === 'donut' || type === 'gauge') return 200;
    if (type === 'funnel') return Math.min(Math.max(this.#count * 44, 140), 320);
    if (type === 'heatmap') return Math.min(Math.max(this.#data.length * 30 + 24, 120), 360);
    return 240;
  }

  override render() {
    const H = this.#height();
    if (this.loading) return html`<div class="pm-chart" part="base" aria-busy="true"><div class="pm-chart-loading" style="block-size:${H}px" role="status" aria-label=${translate(this, 'Loading chart')}></div></div>`;
    if (!this.#data.length || !this.#items) return html`<div class="pm-chart" part="base"><div class="pm-chart-empty" style="block-size:${H}px">${this.emptyText ?? translate(this, 'Nothing here')}</div></div>`;
    const active = this._active < this.#items ? this._active : -1;
    const reading = active >= 0 ? this.#reading(active) : undefined;
    const spoken = reading ? `${reading.title}: ${reading.rows.map((r) => `${r.name ? `${r.name} ` : ''}${r.value}`).join(', ')}` : '';
    const drawn = this._w ? DRAW[this.#type]({ ...this.#context(this._w, H), active }) : undefined;
    const W = Math.max(this._w, 120);
    // The data table sits in a hidden box: a table is never narrower than its cells, so hidden itself it can still
    // widen the page (large text on a phone).
    return html`<figure class="pm-chart" part="base" style="margin:0">
      <div class="pm-chart-plot" part="plot" tabindex="0" role="group" aria-roledescription=${translate(this, 'Chart')}
        aria-label=${translate(this, '{label}. Use the arrow keys to read values.', { label: this.label ?? translate(this, 'Chart') })}
        @keydown=${this.#onKey} @blur=${() => this.#setActive(-1)}>
        ${drawn ? drawn.svg : /* The font of the labels is read from an empty one, before the first is drawn. */ html`<div style="block-size:${H}px"><text></text></div>`}
        ${drawn?.at && reading ? tip(drawn.at.x, drawn.at.y, W, H, reading.title, reading.rows) : nothing}
      </div>
      ${this.#legend()}
      <span class="pm-visually-hidden" aria-live="polite">${spoken}</span>
      <div class="pm-visually-hidden">${this.#table()}</div>
    </figure>`;
  }
}

defineElement('pm-chart', PmChart);

declare global {
  interface HTMLElementTagNameMap {
    'pm-chart': PmChart;
  }
}
