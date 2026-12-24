/** Public types of `<pm-chart>` (series, points) and the context its drawing modules share. */
import type { TemplateResult } from 'lit';
import type { Tone } from '../base';

/** The kinds of chart `<pm-chart type>` draws (a string-literal union, so the manifest lists them). */
export type ChartType = 'bar' | 'line' | 'area' | 'donut' | 'combo' | 'scatter' | 'radar' | 'funnel' | 'heatmap' | 'gauge';

/** One point of a scatter or bubble chart. */
export interface ChartPoint {
  x: number;
  y: number;
  /** Bubble size: the circle's area follows it. Leave it out on every point for a plain scatter. */
  size?: number | undefined;
  /** Name of the point, shown in its tooltip and read aloud. */
  label?: string | undefined;
}

export interface ChartSeries {
  name: string;
  /** One value per label (bar, line, area, combo, radar, funnel, donut; a row of a heat map; the first is a gauge's value). `null` is a gap at its label. */
  values?: (number | null | undefined)[] | undefined;
  /** Colour role; defaults cycle through accent, secondary, info, success, warning, danger. */
  tone?: Tone | undefined;
  /** In a combo chart, how this series is drawn (default: the first series bars, the others lines). */
  kind?: 'bar' | 'line' | 'area' | undefined;
  /** In a combo chart, the value axis it is read against: `secondary` is drawn on the other side (default for lines next to bars). */
  axis?: 'primary' | 'secondary' | undefined;
  /** Scatter and bubble charts: the points of this series. */
  points?: ChartPoint[] | undefined;
  /** Text before this series' values, in place of the chart's `value-prefix` (a combo of money and a rate). */
  prefix?: string | undefined;
  /** Text after this series' values, in place of the chart's `value-suffix`. */
  suffix?: string | undefined;
}

/** A series as the drawing modules see it: `values` always there, `undefined` where one is missing, and the decimals they are read with. */
export type Series = Omit<ChartSeries, 'values'> & { values: (number | undefined)[]; decimals?: number | undefined };

/** One row of the tooltip and of what is read aloud. */
export interface Reading { name: string; value: string; color?: string | undefined; line?: boolean }

/** What every drawing module is given: size, data, formatting and the active item. */
export interface ChartContext {
  W: number;
  H: number;
  type: ChartType;
  data: Series[];
  /** Number of categories (labels or the longest series). */
  n: number;
  labels: string[];
  labelAt(i: number): string;
  /** A value with the series' (or the chart's) prefix and suffix ("No data" for a missing one); `compact` in the drawing. */
  fmt(v: number | undefined, compact?: boolean, s?: Series): string;
  /** The values of one axis, short, but each with a label of its own. */
  axis(values: number[], s?: Series): string[];
  /** The same without prefix and suffix (scatter x values). */
  plain(values: number[]): string[];
  /** How much larger than 12 pixels the labels are: distances between them are written for 12 and multiplied by it. */
  k: number;
  /** Width of a label in pixels, in the font it is shown in. */
  width(text: string): number;
  /** A label whole, or cut to this many pixels. */
  clip(text: string, room: number): string;
  /** The word for the sum of all slices. */
  total: string;
  /** Colour of series `si`. */
  color(si: number, s?: Series): string;
  /** Colour of category `i` (donut slices). */
  slice(i: number): string;
  active: number;
  setActive(i: number): void;
  select(i: number): void;
  stacked: boolean;
  min: number | undefined;
  max: number | undefined;
  /** Id of this chart's well filter (the neumorphic slot marks sit in). */
  well: string;
  rtl: boolean;
}

/** What a drawing module returns: the SVG, and where the active item's tooltip points. */
export interface Drawn { svg: TemplateResult; at?: { x: number; y: number } | undefined }
