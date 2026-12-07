/** The QR encoder is checked by decoding what it draws with an independent decoder (jsQR). */
import { describe, expect, test } from 'bun:test';
import jsQR from 'jsqr';
import { type QrLevel, qrMatrix, qrMaxBytes, qrPath } from '../src/qr';

/** Paint a matrix as RGBA pixels (4 px per module, 4-module quiet zone) and decode it. */
function decode(matrix: boolean[][]): string | undefined {
  const scale = 4, margin = 4;
  const side = (matrix.length + margin * 2) * scale;
  const px = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let r = 0; r < matrix.length; r++) for (let c = 0; c < matrix.length; c++) {
    if (!matrix[r]![c]) continue;
    for (let y = 0; y < scale; y++) for (let x = 0; x < scale; x++) {
      const i = (((r + margin) * scale + y) * side + (c + margin) * scale + x) * 4;
      px[i] = px[i + 1] = px[i + 2] = 0;
    }
  }
  return jsQR(px, side, side)?.data;
}

describe('qr encoder', () => {
  const LEVELS: QrLevel[] = ['L', 'M', 'Q', 'H'];
  test('short and long texts decode at every level', () => {
    for (const level of LEVELS) {
      for (const text of ['A', 'https://www.prismora.design', 'WIFI:T:WPA;S:Office;P:correct horse battery;;', 'x'.repeat(qrMaxBytes(level))]) {
        expect(decode(qrMatrix(text, level)), `${level}: ${text.slice(0, 30)} (${text.length})`).toBe(text);
      }
    }
  });
  test('every version from 1 to 10 decodes (length grows until the capacity is reached)', () => {
    const sizes = new Set<number>();
    for (let n = 1; n <= qrMaxBytes('M'); n += 7) {
      const text = Array.from({ length: n }, (_x, i) => String.fromCharCode(48 + ((i * 7) % 74))).join('');
      const m = qrMatrix(text, 'M');
      sizes.add(m.length);
      expect(decode(m), `length ${n}`).toBe(text);
    }
    expect([...sizes].sort((a, b) => a - b)).toEqual([21, 25, 29, 33, 37, 41, 45, 49, 53, 57]);
  });
  test('UTF-8 text decodes', () => {
    expect(decode(qrMatrix('Grüße, 東京 ✓', 'Q'))).toBe('Grüße, 東京 ✓');
  });
  test('too much text is refused with the limit in the message', () => {
    expect(() => qrMatrix('x'.repeat(qrMaxBytes('H') + 1), 'H')).toThrow(/maximum 119/);
  });
  test('path draws one run per group of dark modules inside the quiet zone', () => {
    const m = qrMatrix('A');
    const d = qrPath(m, 4);
    expect(d.startsWith('M4 4h7v1h-7z')).toBe(true);
    expect(d).not.toMatch(/NaN|undefined/);
  });
});
