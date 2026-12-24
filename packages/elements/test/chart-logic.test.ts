import { describe, expect, test } from 'bun:test';
import { affixes, alignedTicks, arcPath, axisDigits, bubbleRadius, clip, decimals, funnelRows, gaugeAngle, gaugeMax, heatLevel, itemCount, nearestSpoke, niceTicks, placeLabels, polar, roomyTicks, scatterOrder, scatterPoints } from '../src/chart/logic';
import { axesOf, kindsOf } from '../src/chart/cartesian';
import { heatFill, heatRange } from '../src/chart/heatmap';
import { gaugeRange } from '../src/chart/gauge';
import { numberList, numberOf, runsOf } from '../src/chart/numbers';
import type { Series } from '../src/chart/types';

const label = (i: number) => `L${i}`;

describe('chart logic', () => {
  test('axis computation is bounded for malformed, repeated, tiny and extreme readings', () => {
    for (const [lo, hi] of [[NaN, 8], [1, Infinity], [1e20, 1e20], [-1e308, 1e308], [0, Number.MIN_VALUE], [1e308, Number.MAX_VALUE]] as const) {
      for (const ticks of [alignedTicks(lo, hi, 3), niceTicks(lo, hi, 1e12)]) {
        expect(ticks.length).toBeGreaterThan(1);
        expect(ticks.length).toBeLessThan(205);
        expect(ticks.every(Number.isFinite)).toBe(true);
      }
    }
  });

  test('affixes: a series with its own prefix or suffix replaces both of the chart\'s; others take the chart\'s', () => {
    expect(affixes({ suffix: '%' }, '$', '')).toEqual(['', '%']);
    expect(affixes({ prefix: '€' }, '$', ' USD')).toEqual(['€', '']);
    expect(affixes({ prefix: '$', suffix: 'k' }, '£', '%')).toEqual(['$', 'k']);
    expect(affixes({}, '$', '')).toEqual(['$', '']);
    expect(affixes(undefined, '$', '%')).toEqual(['$', '%']);
    expect(affixes(undefined)).toEqual(['', '']);
  });

  test('niceTicks: round steps covering the data, in either order', () => {
    expect(niceTicks(0, 40)).toEqual([0, 10, 20, 30, 40]);
    expect(niceTicks(40, 0)).toEqual([0, 10, 20, 30, 40]);
    expect(niceTicks(5, 5)).toEqual([5, 5.2, 5.4, 5.6, 5.8, 6]);
  });

  test('alignedTicks: exactly the steps asked for, round, covering the range', () => {
    for (const [lo, hi, k] of [[0, 37, 4], [0, 0.83, 4], [12, 97, 5], [-3, 18, 3]] as const) {
      const t = alignedTicks(lo, hi, k);
      expect(t.length).toBe(k + 1);
      expect(t[0]!).toBeLessThanOrEqual(lo);
      expect(t.at(-1)!).toBeGreaterThanOrEqual(hi);
      const step = t[1]! - t[0]!;
      expect(t.every((v, i) => Math.abs(v - (t[0]! + step * i)) < 1e-9)).toBe(true);
    }
    expect(alignedTicks(0, 40, 4)).toEqual([0, 10, 20, 30, 40]);
  });

  test('axisDigits: every value of an axis has a label of its own, exact, from 1e-6 to 1e12 and in every language', () => {
    const labels = (ticks: number[], locale = 'en', digits = axisDigits(ticks)) => ticks.map((t) => new Intl.NumberFormat(locale, { notation: 'compact', maximumSignificantDigits: digits }).format(t));
    expect(labels(niceTicks(12500, 12600))).toEqual(['12.5K', '12.52K', '12.54K', '12.56K', '12.58K', '12.6K']);
    expect(labels(alignedTicks(0, 1, 4))).toEqual(['0', '0.25', '0.5', '0.75', '1']);
    expect(labels(niceTicks(0, 40))).toEqual(['0', '10', '20', '30', '40']);
    for (const locale of ['en', 'de', 'ja', 'hi', 'ar-EG']) {
      for (let size = 1e-6; size < 2e12; size *= 10) {
        for (const [lo, hi] of [[0, 1], [0, 4.7], [9.9, 10], [-3, 2.2], [125, 126]] as const) {
          for (const ticks of [niceTicks(lo * size, hi * size), alignedTicks(lo * size, hi * size, 5)]) {
            const shown = labels(ticks, locale);
            expect(new Set(shown).size).toBe(ticks.length);
            expect(shown).toEqual(labels(ticks, locale, 21));
          }
        }
      }
    }
    // Two ends that are the same, or none.
    expect([axisDigits([5, 5]), axisDigits([0, 0]), axisDigits([])]).toEqual([21, 3, 3]);
  });

  test('decimals: a small value keeps two digits that say something', () => {
    const show = (v: number, least: number) => new Intl.NumberFormat('en', { maximumFractionDigits: decimals(v, least) }).format(v);
    expect([0.0042, 0.05, 0.25, 12.345, 0, -0.012].map((v) => show(v, 1))).toEqual(['0.0042', '0.05', '0.25', '12.3', '0', '-0.012']);
    expect([0.0042, 0.123456, 12.345].map((v) => show(v, 2))).toEqual(['0.0042', '0.123', '12.35']);
    expect(decimals(1e-30, 2)).toBe(20);
  });

  test('roomyTicks: no more steps than there is room for labels', () => {
    expect(roomyTicks(0, 40, 4)).toEqual([0, 10, 20, 30, 40]);
    expect(roomyTicks(0, 40, 3.9)).toEqual([0, 20, 40]);
    expect(roomyTicks(0, 40, 0)).toEqual([0, 50]);
  });

  test('placeLabels: as many as have room, none on another or past the edge, and always the active one', () => {
    const length = (text: string) => text.length;
    const place = (texts: string[], band: number, active?: number) => placeLabels(texts, (i) => (i + 0.5) * band, texts.length * band, 4, length, active).map(({ i, at }) => [i, at]);
    expect(place(['aa', 'bb', 'cc'], 10)).toEqual([[0, 5], [1, 15], [2, 25]]);
    // Two bands for each label of 6 and its gap. The first and the last keep inside.
    const months = Array.from({ length: 7 }, (_, i) => `month${i}`);
    expect(place(months, 5)).toEqual([[0, 3], [2, 12.5], [4, 22.5], [6, 32]]);
    expect(place(months, 5, 3)).toEqual([[0, 3], [3, 17.5], [6, 32]]);
    expect(place(['one label'], 4)[0]![0]).toBe(0);
    expect(place([], 4)).toEqual([]);
  });

  test('heatLevel: five steps from lowest to highest, flat data in the top step', () => {
    expect([0, 1, 5, 9, 10].map((v) => heatLevel(v, 0, 10))).toEqual([1, 1, 3, 5, 5]);
    expect(heatLevel(-5, 0, 10)).toBe(1);
    expect(heatLevel(3, 3, 3)).toBe(5);
    expect(heatFill(5)).toBe('color-mix(in oklab, var(--pm-tone-solid) 100%, transparent)');
  });

  test('bubbleRadius: area follows size, never under the minimum', () => {
    expect(bubbleRadius(100, 100, 20)).toBe(20);
    expect(bubbleRadius(25, 100, 20)).toBe(10);
    expect(bubbleRadius(0, 100, 20)).toBe(3);
    expect(bubbleRadius(5, 0, 20)).toBe(3);
  });

  test('funnelRows: share of the first and of the previous stage, none where one of the two is missing', () => {
    expect(funnelRows([200, 100, 25, undefined, 10, -5, 8])).toEqual([
      { value: 200, ofFirst: 1, ofPrevious: 1 }, { value: 100, ofFirst: 0.5, ofPrevious: 0.5 },
      { value: 25, ofFirst: 0.125, ofPrevious: 0.25 }, { value: undefined, ofFirst: undefined, ofPrevious: undefined },
      { value: 10, ofFirst: 0.05, ofPrevious: undefined }, { value: 0, ofFirst: 0, ofPrevious: 0 }, { value: 8, ofFirst: 0.04, ofPrevious: 0 },
    ]);
    expect(funnelRows([undefined, 5])[1]).toEqual({ value: 5, ofFirst: undefined, ofPrevious: undefined });
  });

  test('numberList: a list in an attribute has a place for every value, also for one that is missing', () => {
    const read = numberList.fromAttribute;
    for (const text of ['[4,null,6]', '4,,6', '4,-,6', '4 - 6', ' 4 , , 6 ', '[4, , 6]', '["4",null,"6"]', '[4,"n/a",6]', '4,NaN,6', '4,,6,']) expect([text, read(text)]).toEqual([text, [4, null, 6]]);
    expect(read('3, 5 8')).toEqual([3, 5, 8]);
    expect(read('[1.5, -2e3]')).toEqual([1.5, -2000]);
    expect(read('4,5,')).toEqual([4, 5]);
    expect(read(',4')).toEqual([null, 4]);
    expect(read('1  2 ,3,   4\t5')).toEqual([1, 2, 3, 4, 5]);
    for (const none of [null, '', '  ', '[]']) expect(read(none)).toEqual([]);
  });

  test('numberOf: a number, a number written as text, or nothing', () => {
    expect([4, '4', ' 1.5 ', 0, -0.5].map(numberOf)).toEqual([4, 4, 1.5, 0, -0.5]);
    for (const none of [null, undefined, NaN, Infinity, '', ' ', 'n/a', true, [], {}]) expect(numberOf(none)).toBeUndefined();
  });

  test('runsOf: what is there, split where something is missing', () => {
    expect(runsOf([undefined, 1, 2, undefined, undefined, 3, undefined])).toEqual([[1, 2], [3]]);
    expect(runsOf([1, 2])).toEqual([[1, 2]]);
    expect(runsOf([undefined])).toEqual([]);
  });

  test('gauge: angle over 240 degrees, default top and range', () => {
    expect(gaugeAngle(0, 0, 100)).toBe(-120);
    expect(gaugeAngle(50, 0, 100)).toBe(0);
    expect(gaugeAngle(150, 0, 100)).toBe(120);
    expect(gaugeMax(72, 0)).toBe(100);
    expect(gaugeMax(1300, 0)).toBe(1500);
    const data: Series[] = [{ name: 'Load', values: [72] }];
    expect(gaugeRange({ data, min: undefined, max: undefined })).toEqual([0, 100]);
    expect(gaugeRange({ data, min: 50, max: 80 })).toEqual([50, 80]);
    expect(arcPath(50, 50, 10, -90, 90)).toBe('M40.00,50.00A10.00,10.00 0 0 1 60.00,50.00');
    expect(arcPath(50, 50, 10, -120, 120)).toContain(' 0 1 1 ');
  });

  test('radar geometry: polar points clockwise from the top, nearest spoke either way round', () => {
    const [x, y] = polar(0, 0, 10, 90);
    expect([Math.round(x), Math.round(y) + 0]).toEqual([10, 0]);
    expect(nearestSpoke(0, -10, 4)).toBe(0);
    expect(nearestSpoke(10, 0, 4)).toBe(1);
    expect(nearestSpoke(10, 0, 4, -1)).toBe(3);
    expect(nearestSpoke(-1, 10, 6)).toBe(3);
  });

  test('scatter: points or values at their categories, read left to right', () => {
    const data: Series[] = [{ name: 'A', values: [], points: [{ x: 3, y: 1 }, { x: 1, y: 5 }, { x: Number.NaN, y: 2 }] }, { name: 'B', values: [], points: [{ x: 2, y: 2 }] }];
    const { points, categorical } = scatterPoints(data, label);
    expect(categorical).toBe(false);
    expect(points[0]!.length).toBe(2);
    expect(scatterOrder(points)).toEqual([[0, 1], [1, 0], [0, 0]]);
    const cats = scatterPoints([{ name: 'A', values: [4, 8] }], label);
    expect(cats).toEqual({ categorical: true, points: [[{ x: 0, y: 4, label: 'L0' }, { x: 1, y: 8, label: 'L1' }]] });
  });

  test('itemCount: categories, cells, points or one gauge value', () => {
    const data: Series[] = [{ name: 'A', values: [1, 2, 3] }, { name: 'B', values: [4, 5, 6] }];
    expect(itemCount('bar', data, 3, label)).toBe(3);
    expect(itemCount('heatmap', data, 3, label)).toBe(6);
    expect(itemCount('scatter', data, 3, label)).toBe(6);
    expect(itemCount('gauge', data, 3, label)).toBe(1);
    expect(itemCount('radar', [], 3, label)).toBe(0);
    // Nothing to read where every value is missing, or every value of the one series a type draws.
    const none: Series[] = [{ name: 'A', values: [undefined, undefined] }];
    for (const type of ['bar', 'line', 'area', 'combo', 'donut', 'scatter', 'radar', 'funnel', 'heatmap', 'gauge'] as const) expect([type, itemCount(type, none, 2, label)]).toEqual([type, 0]);
    expect(itemCount('donut', [...none, ...data], 3, label)).toBe(0);
    expect(itemCount('gauge', [{ name: 'A', values: [undefined, 5] }], 2, label)).toBe(0);
    expect(itemCount('bar', [...none, ...data], 3, label)).toBe(3);
  });

  test('combo: first series bars, the others lines on the secondary axis unless they say otherwise', () => {
    const data: Series[] = [{ name: 'Revenue', values: [1] }, { name: 'Margin', values: [1] }, { name: 'Target', values: [1], axis: 'primary' }, { name: 'Costs', values: [1], kind: 'bar' }];
    const kinds = kindsOf({ type: 'combo', data });
    expect(kinds).toEqual(['bar', 'line', 'line', 'bar']);
    expect(axesOf({ type: 'combo', data }, kinds)).toEqual(['primary', 'secondary', 'primary', 'primary']);
    // Lines alone share one axis; other types never have two.
    expect(axesOf({ type: 'combo', data: [{ name: 'a', values: [], kind: 'line' }, { name: 'b', values: [], kind: 'line' }] })).toEqual(['primary', 'primary']);
    expect(axesOf({ type: 'line', data: [{ name: 'a', values: [], axis: 'secondary' }] })).toEqual(['primary']);
    expect(axesOf({ type: 'combo', data: [{ name: 'a', values: [], axis: 'secondary' }] })).toEqual(['primary']);
  });

  test('heatRange: data extent unless min or max are set; clip cuts long names', () => {
    const data: Series[] = [{ name: 'A', values: [3, 9] }, { name: 'B', values: [1, undefined] }];
    expect(heatRange({ data, min: undefined, max: undefined })).toEqual([1, 9]);
    expect(heatRange({ data, min: 0, max: 20 })).toEqual([0, 20]);
    const length = (text: string) => text.length;
    expect(clip('Conversions', 6, length)).toBe('Conve…');
    expect(clip('Short', 6, length)).toBe('Short');
    // Letters that are twice as wide.
    expect(clip('月曜日の売上', 7, (text) => text.length * 2 - (text.endsWith('…') ? 1 : 0))).toBe('月曜日…');
    expect(clip('Conversions', 0, length)).toBe('C…');
  });
});
