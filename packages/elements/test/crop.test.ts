import { describe, expect, test } from 'bun:test';
import { MAX_ZOOM, centredView, clampView, cropRect, frameSize, moveBy, outputSize, outputType, parseRatio, scaleAt, zoomLevel, zoomTo } from '../src/file-upload/crop';

const img = { w: 2000, h: 1000 };
const frame = { w: 300, h: 300 };

describe('crop', () => {
  test('ratios', () => {
    expect(parseRatio('1')).toBe(1);
    expect(parseRatio('16/9')).toBeCloseTo(16 / 9);
    expect(parseRatio('4:3')).toBeCloseTo(4 / 3);
    expect(parseRatio(' 3 x 2 ')).toBe(1.5);
    expect(parseRatio('1.5')).toBe(1.5);
    for (const v of ['', 'auto', 'wide', '0', '1/0', null, undefined]) expect(parseRatio(v)).toBeNull();
  });

  test('the frame fits the room in the shape asked for', () => {
    expect(frameSize(1, { w: 400, h: 300 })).toEqual({ w: 300, h: 300 });
    expect(frameSize(16 / 9, { w: 320, h: 400 })).toEqual({ w: 320, h: 180 });
  });

  test('the picture starts covering the frame, centred', () => {
    const v = centredView(img, frame);
    expect(v.scale).toBeCloseTo(0.3);
    expect(v.y).toBeCloseTo(0);
    expect(v.x).toBeCloseTo((300 - 600) / 2);
    expect(cropRect(v, img, frame)).toEqual({ sx: 500, sy: 0, sw: 1000, sh: 1000 });
  });

  test('never a gap at an edge, never smaller than the frame, never past the most zoom', () => {
    const v = centredView(img, frame);
    expect(moveBy(v, 500, 50, img, frame)).toEqual({ scale: v.scale, x: 0, y: 0 });
    expect(moveBy(v, -900, 0, img, frame).x).toBeCloseTo(-300);
    expect(clampView({ scale: 0.01, x: 0, y: 0 }, img, frame).scale).toBeCloseTo(0.3);
    expect(clampView({ scale: 99, x: 0, y: 0 }, img, frame).scale).toBeCloseTo(0.3 * MAX_ZOOM);
  });

  test('zoom keeps the point under it', () => {
    const v = centredView(img, frame);
    const z = zoomTo(v, v.scale * 2, img, frame);
    // The centre of the frame shows the same spot of the picture before and after.
    expect((150 - z.x) / z.scale).toBeCloseTo((150 - v.x) / v.scale);
    expect(zoomLevel(v, img, frame)).toBeCloseTo(0);
    expect(zoomLevel({ ...v, scale: scaleAt(1, img, frame) }, img, frame)).toBeCloseTo(1);
    expect(scaleAt(0.5, img, frame)).toBeCloseTo(0.3 * Math.sqrt(MAX_ZOOM));
  });

  test('output size and type', () => {
    expect(outputSize({ sx: 0, sy: 0, sw: 1000, sh: 500 })).toEqual({ w: 1000, h: 500 });
    expect(outputSize({ sx: 0, sy: 0, sw: 8000, sh: 4000 }, 4096)).toEqual({ w: 4096, h: 2048 });
    expect(outputType('image/jpeg')).toBe('image/jpeg');
    expect(outputType('image/gif')).toBe('image/png');
  });
});
