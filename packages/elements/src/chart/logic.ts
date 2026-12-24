/**
 * DOM-free arithmetic of `<pm-chart>`: axis ticks, scales, heat levels, bubble sizes, funnel shares, gauge and radar
 * geometry, and the order the keyboard reads items in. Pure functions, unit-tested without a browser.
 */
import { numberOf } from './numbers';
import type { ChartPoint, ChartType, Series } from './types';

/**
 * The text around a series' values. A series that sets its own `prefix` or `suffix` is formatted by itself alone:
 * the chart's `value-prefix` and `value-suffix` are for series that set neither ("$" on the chart, a "%" rate beside
 * it, never "$38%").
 */
export function affixes(series: Pick<Series, 'prefix' | 'suffix'> | undefined, prefix = '', suffix = ''): [string, string] {
  if (series && (series.prefix !== undefined || series.suffix !== undefined)) return [series.prefix ?? '', series.suffix ?? ''];
  return [prefix, suffix];
}

/** Round axis steps: 1, 2 or 5 times a power of ten. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (![min, max, count].every(Number.isFinite) || count <= 0) return [0, 1];
  count = Math.min(count, 100);
  if (min > max) [min, max] = [max, min];
  if (min === max) { max = min + 1; }
  const raw = (max - min) / count;
  if (!Number.isFinite(raw) || !raw) return [0, 1];
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const out: number[] = [];
  // Repeated addition may not advance at large magnitudes. Bound work by the requested scale.
  for (let i = 0; i <= count * 2 + 2; i++) {
    const v = lo + i * step;
    if (!Number.isFinite(v) || v > hi + step / 2) break;
    const rounded = Number(v.toPrecision(12));
    if (Number.isFinite(rounded) && rounded !== out.at(-1)) out.push(rounded);
  }
  return out.length > 1 && out[0] !== out.at(-1) ? out : min < max ? [min, max] : [0, 1];
}

/** Round axis steps, fewer than usual where an axis has room for no more than `lines` labels above each other. */
export function roomyTicks(min: number, max: number, lines: number): number[] {
  let count = 4;
  let ticks = niceTicks(min, max, count);
  while (ticks.length - 1 > lines && count > 1) ticks = niceTicks(min, max, --count);
  return ticks;
}

/** How many digits tell the values of an axis from each other: 3 for 0, 10, 20, and 5 for 12500, 12520, 12540. */
export function axisDigits(values: readonly number[]): number {
  const digits = Math.floor(Math.log10(Math.max(...values.map(Math.abs)) / Math.abs((values[1] ?? 0) - (values[0] ?? 0)))) + 3;
  return clamp(digits || 3, 1, 21);
}

/** Decimals of a value: `least`, and more for a small one, so that it keeps two digits that say something (0.0042). */
export const decimals = (v: number, least: number) => clamp(least - Math.floor(Math.log10(Math.abs(v) || 1)), least, 20);

/** Decimals that tell the values of a series from each other: 2, and more where they lie close together (1.2345, 1.2346). */
export function seriesDecimals(values: readonly (number | undefined)[]): number {
  let [low, high] = [Infinity, -Infinity];
  for (const v of values) if (v !== undefined) { low = Math.min(low, v); high = Math.max(high, v); }
  return high > low ? decimals(high - low, 2) : 2;
}

/**
 * Ticks with exactly `steps` equal, round intervals that cover min..max: a second axis whose ticks sit on the first
 * axis' grid lines.
 */
export function alignedTicks(min: number, max: number, steps: number): number[] {
  if (![min, max, steps].every(Number.isFinite)) return [0, 1];
  if (min > max) [min, max] = [max, min];
  if (min === max) max = min + 1;
  steps = Math.max(1, Math.min(202, Math.round(steps)));
  let mag = 10 ** Math.floor(Math.log10((max - min) / steps));
  for (let i = 0; i < 3 && mag > 0 && Number.isFinite(mag); i++) {
    for (const m of [1, 2, 2.5, 5]) {
      const step = m * mag;
      const lo = Math.floor(min / step) * step;
      if (Number.isFinite(lo + step * steps) && lo + step * steps >= max - step * 1e-9) {
        const ticks = Array.from({ length: steps + 1 }, (_, i) => Number((lo + step * i).toPrecision(12)));
        if (ticks[0] !== ticks.at(-1) && ticks.every(Number.isFinite)) return ticks;
      }
    }
    mag *= 10;
  }
  return min < max ? Array.from({ length: steps + 1 }, (_, i) => min * (1 - i / steps) + max * (i / steps)) : [0, 1];
}

/** `v` kept within lo..hi. */
export const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/** Which of `steps` colour steps a heat-map value falls in: 1 (lowest) to `steps` (highest). */
export function heatLevel(v: number, lo: number, hi: number, steps = 5): number {
  if (!(hi > lo)) return steps;
  return clamp(Math.ceil(((v - lo) / (hi - lo)) * steps), 1, steps);
}

/** Radius of a bubble whose area follows `size`, the largest `maxR`; never under `minR` so small ones stay visible. */
export function bubbleRadius(size: number, maxSize: number, maxR: number, minR = 3): number {
  if (!(maxSize > 0)) return minR;
  return Math.max(minR, maxR * Math.sqrt(Math.max(size, 0) / maxSize));
}

/** Each funnel stage with its share of the first stage and of the stage before (0 to 1); no share where one of the two is missing. */
export function funnelRows(values: readonly (number | undefined)[]): { value: number | undefined; ofFirst: number | undefined; ofPrevious: number | undefined }[] {
  const v = values.map((x) => (x === undefined ? x : Math.max(x, 0)));
  const share = (a: number | undefined, b: number | undefined) => (a === undefined || b === undefined ? undefined : b ? a / b : 0);
  return v.map((value, i) => ({ value, ofFirst: share(value, v[0]), ofPrevious: i ? share(value, v[i - 1]) : 1 }));
}

/** A gauge sweeps 240 degrees, from lower left through the top to lower right. */
export const GAUGE_SWEEP = 240;

/** Angle of `v` on a gauge from lo to hi, in degrees from straight up (clockwise positive). */
export function gaugeAngle(v: number, lo: number, hi: number): number {
  const t = hi > lo ? clamp((v - lo) / (hi - lo), 0, 1) : 0;
  return -GAUGE_SWEEP / 2 + t * GAUGE_SWEEP;
}

/** A point at `deg` degrees from straight up (clockwise), `r` from the centre. */
export function polar(cx: number, cy: number, r: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
}

/** SVG path of a circular arc from `a0` to `a1` degrees (clockwise from straight up). */
export function arcPath(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const [x0, y0] = polar(cx, cy, r, a0);
  const [x1, y1] = polar(cx, cy, r, a1);
  return `M${x0.toFixed(2)},${y0.toFixed(2)}A${r.toFixed(2)},${r.toFixed(2)} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)},${y1.toFixed(2)}`;
}

/** The default top of a gauge: 100 when the value fits (a percentage), else a round number above it. */
export function gaugeMax(v: number, lo: number): number {
  if (v <= 100 && lo < 100) return 100;
  return niceTicks(lo, v).at(-1)!;
}

/** The spoke nearest a pointer at (dx, dy) from a radar's centre; `dir` is -1 when spokes run anticlockwise. */
export function nearestSpoke(dx: number, dy: number, n: number, dir = 1): number {
  const deg = ((Math.atan2(dx, -dy) * 180) / Math.PI) * dir;
  return ((Math.round(deg / (360 / n)) % n) + n) % n;
}

/**
 * The points of each series of a scatter chart. Without `points` anywhere, each value is drawn at its category
 * (`categorical`), so any data the other types take can be shown as dots.
 */
export function scatterPoints(data: readonly Series[], labelAt: (i: number) => string): { points: ChartPoint[][]; categorical: boolean } {
  const categorical = !data.some((s) => s.points?.length);
  const given = (s: Series): readonly { [K in keyof ChartPoint]?: ChartPoint[K] | undefined }[] => (categorical ? s.values.map((y, x) => ({ x, y, label: labelAt(x) })) : s.points ?? []);
  return {
    categorical,
    points: data.map((s) => given(s).flatMap((p) => {
      const x = numberOf(p?.x); const y = numberOf(p?.y);
      return x === undefined || y === undefined ? [] : [{ ...p, x, y, size: numberOf(p.size) }];
    })),
  };
}

/** The order the keyboard reads scatter points in: left to right, then bottom to top. Pairs of [series, point]. */
export function scatterOrder(points: readonly ChartPoint[][]): [number, number][] {
  return points.flatMap((ps, si) => ps.map((_, pi) => [si, pi] as [number, number]))
    .sort(([a, i], [b, j]) => points[a]![i]!.x - points[b]![j]!.x || points[a]![i]!.y - points[b]![j]!.y);
}

/** How many items the arrow keys step through: categories, cells of a heat map, scatter points, a gauge's one value. */
export function itemCount(type: ChartType, data: readonly Series[], n: number, labelAt: (i: number) => string): number {
  if (type === 'scatter') return scatterPoints(data, labelAt).points.reduce((a, p) => a + p.length, 0);
  if (type === 'gauge') return data[0]?.values[0] === undefined ? 0 : 1;
  // Nothing to read when every value is missing: the chart says "No data" instead of drawing an empty plot.
  const drawn = type === 'donut' || type === 'funnel' ? data.slice(0, 1) : data;
  if (!drawn.some((s) => s.values.some((v) => v !== undefined))) return 0;
  return type === 'heatmap' ? data.length * n : n;
}

/** `text` whole where it has `room` (in the unit of `width`), else as much of its start as fits, with an ellipsis. */
export function clip(text: string, room: number, width: (text: string) => number): string {
  if (width(text) <= room) return text;
  const signs = Array.from(text);
  let n = Math.min(signs.length, Math.ceil((signs.length * room) / width(text)) + 2);
  let cut: string;
  do cut = `${signs.slice(0, --n).join('').trimEnd()}…`; while (n > 1 && width(cut) > room);
  return cut;
}

/** A label under the plot: its number, its middle and its text. */
export interface Placed { i: number; at: number; text: string }
/**
 * The labels under a plot `W` wide, label `i` at `x(i)`: only as many as have room, none on another, and none past the
 * edge. The `active` one is always there, in place of those it would touch.
 */
export function placeLabels(texts: readonly string[], x: (i: number) => number, W: number, gap: number, width: (text: string) => number, active = -1): Placed[] {
  const wide = texts.map(width);
  const every = Math.max(1, Math.ceil((Math.max(...wide, 0) + gap) / Math.abs(x(1) - x(0))));
  const out: (Placed & { end: number })[] = [];
  texts.forEach((text, i) => {
    if (i % every && i !== active) return;
    const half = wide[i]! / 2;
    const at = clamp(x(i), half, W - half);
    const touches = () => out.length > 0 && at - half < out.at(-1)!.end + gap / 2;
    if (i === active) while (touches()) out.pop();
    else if (touches()) return;
    out.push({ i, at, text, end: at + half });
  });
  return out;
}
