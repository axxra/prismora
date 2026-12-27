/**
 * QR code encoder (ISO/IEC 18004), dependency-free: byte mode (UTF-8), versions 1 to 10, all four error-correction
 * levels. That covers up to 271 bytes at level L and 213 at level M, enough for links, Wi-Fi and contact strings.
 */
export type QrLevel = 'L' | 'M' | 'Q' | 'H';

/** Per version and level: [ecc codewords per block, blocks in group 1, data codewords in group 1, blocks in group 2, data codewords in group 2]. */
const BLOCKS: Record<QrLevel, number[][]> = {
  L: [[7, 1, 19], [10, 1, 34], [15, 1, 55], [20, 1, 80], [26, 1, 108], [18, 2, 68], [20, 2, 78], [24, 2, 97], [30, 2, 116], [18, 2, 68, 2, 69]],
  M: [[10, 1, 16], [16, 1, 28], [26, 1, 44], [18, 2, 32], [24, 2, 43], [16, 4, 27], [18, 4, 31], [22, 2, 38, 2, 39], [22, 3, 36, 2, 37], [26, 4, 43, 1, 44]],
  Q: [[13, 1, 13], [22, 1, 22], [18, 2, 17], [26, 2, 24], [18, 2, 15, 2, 16], [24, 4, 19], [18, 2, 14, 4, 15], [22, 4, 18, 2, 19], [20, 4, 16, 4, 17], [24, 6, 19, 2, 20]],
  H: [[17, 1, 9], [28, 1, 16], [22, 2, 13], [16, 4, 9], [22, 2, 11, 2, 12], [28, 4, 15], [26, 4, 13, 1, 14], [26, 4, 14, 2, 15], [24, 4, 12, 4, 13], [28, 6, 15, 2, 16]],
};
const ALIGN: number[][] = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const LEVEL_BITS: Record<QrLevel, number> = { L: 1, M: 0, Q: 3, H: 2 };

/** Data capacity in bytes of a version at a level (after the mode and length header). */
const capacity = (version: number, level: QrLevel) => {
  const [, b1 = 0, d1 = 0, b2 = 0, d2 = 0] = BLOCKS[level][version - 1] ?? [];
  const dataBits = (b1 * d1 + b2 * d2) * 8;
  return Math.floor((dataBits - 4 - (version < 10 ? 8 : 16)) / 8);
};
/** The largest text (in UTF-8 bytes) a level can hold. */
export const qrMaxBytes = (level: QrLevel = 'M') => capacity(10, level);

/** The product of two bytes in the Galois field GF(256) with polynomial 0x11d, for Reed–Solomon error correction. */
function mul(a: number, b: number): number {
  let product = 0;
  for (let i = 7; i >= 0; i--) product = (product << 1) ^ ((product >>> 7) * 0x11d) ^ (((b >>> i) & 1) * a);
  return product;
}

function reedSolomon(data: number[], eccLen: number): number[] {
  // Generator polynomial (x - a^0)(x - a^1)…(x - a^(n-1)).
  let gen = [1];
  for (let i = 0, power = 1; i < eccLen; i++, power = mul(power, 2)) gen = [...gen, 0].map((g, j) => g ^ mul(gen[j - 1] ?? 0, power));
  let rem = new Array<number>(eccLen).fill(0);
  for (const byte of data) {
    const [first = 0, ...rest] = rem;
    rem = [...rest, 0].map((v, j) => v ^ mul(gen[j + 1] ?? 0, byte ^ first));
  }
  return rem;
}

/** BCH remainder used by the format (generator 0x537) and version (0x1f25) fields. */
function bch(value: number, poly: number): number {
  const top = 31 - Math.clz32(poly);
  let v = value << top;
  for (let bit = 31 - Math.clz32(v); bit >= top; bit = 31 - Math.clz32(v)) v ^= poly << (bit - top);
  return v;
}

/** A square of modules, each dark (1) or light. What is outside of it is left out, and reads as light. */
type Grid = Uint8Array[];
const grid = (size: number): Grid => Array.from({ length: size }, () => new Uint8Array(size));
const at = (g: Grid, r: number, c: number) => g[r]?.[c] ?? 0;
/** A typed array takes nothing outside of its length. */
const put = (g: Grid, r: number, c: number, on: number | boolean) => { const row = g[r]; if (row) row[c] = Number(on); };

/** What a symbol holds, byte by byte: the text split into blocks, with their error correction, interleaved. */
function codewords(bytes: number[], version: number, level: QrLevel): number[] {
  const [eccLen = 0, b1 = 0, d1 = 0, b2 = 0, d2 = 0] = BLOCKS[level][version - 1] ?? [];
  const dataLen = b1 * d1 + b2 * d2;

  // Bit stream: mode 0100 (bytes), length, data, terminator, pad to a byte, then alternating pad bytes.
  const bits: number[] = [];
  const add = (value: number, length: number) => { for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
  add(4, 4);
  add(bytes.length, version < 10 ? 8 : 16);
  for (const b of bytes) add(b, 8);
  add(0, Math.min(4, dataLen * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let pad = 0xec; data.length < dataLen; pad ^= 0xec ^ 0x11) data.push(pad);

  const blocks: number[][] = [];
  for (const [count, size] of [[b1, d1], [b2, d2]] as const) for (let i = 0; i < count; i++) blocks.push(data.splice(0, size));
  const eccs = blocks.map((block) => reedSolomon(block, eccLen));
  /** The first of each block, then the second of each. A shorter block has no last one. */
  const interleaved = (all: number[][], length: number) => Array.from({ length }, (_x, i) => all.flatMap((block) => block.slice(i, i + 1))).flat();
  return [...interleaved(blocks, Math.max(d1, d2)), ...interleaved(eccs, eccLen)];
}

/** The parts every symbol of a version has: finders, timing, alignment, version. `fixed` marks them, and the place of the format. */
function functionPatterns(version: number): { dark: Grid; fixed: Grid } {
  const size = version * 4 + 17;
  const dark = grid(size);
  const fixed = grid(size);
  const set = (r: number, c: number, on: boolean) => { put(dark, r, c, on); put(fixed, r, c, 1); };
  const finder = (r: number, c: number) => {
    for (let dr = -1; dr <= 7; dr++) for (let dc = -1; dc <= 7; dc++) {
      const ring = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
      set(r + dr, c + dc, ring !== 2 && ring !== 4);
    }
  };
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
  const centres = ALIGN[version - 1] ?? [];
  for (const r of centres) for (const c of centres) {
    if (at(fixed, r, c)) continue; // a finder is there
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
  }
  // The timing lines go through the alignment patterns, which have the same modules there.
  for (let i = 8; i < size - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  // Reserve the format areas (written per mask in masked()) and place the dark module.
  for (let i = 0; i < 9; i++) { if (!at(fixed, 8, i)) set(8, i, false); if (!at(fixed, i, 8)) set(i, 8, false); }
  for (let i = 0; i < 8; i++) { set(8, size - 1 - i, false); set(size - 1 - i, 8, false); }
  set(size - 8, 8, true);
  if (version >= 7) {
    const info = (version << 12) | bch(version, 0x1f25);
    for (let i = 0; i < 18; i++) {
      const on = ((info >>> i) & 1) === 1;
      set(Math.floor(i / 3), size - 11 + (i % 3), on);
      set(size - 11 + (i % 3), Math.floor(i / 3), on);
    }
  }
  return { dark, fixed };
}

const MASKS: ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (_r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

/** The symbol with one of the masks over its data, and the format that names the mask and the level. */
function masked(dark: Grid, fixed: Grid, level: QrLevel, flips: (r: number, c: number) => boolean, mask: number): Grid {
  const size = dark.length;
  const m = dark.map((row, r) => row.map((on, c) => on ^ Number(!at(fixed, r, c) && flips(r, c))));
  const named = (LEVEL_BITS[level] << 3) | mask;
  const format = (named << 10 | bch(named, 0x537)) ^ 0x5412;
  for (let i = 0; i < 15; i++) {
    const on = (format >>> i) & 1;
    // Once around the first finder, past the timing lines, and once split over the other two.
    if (i < 8) { put(m, i + Number(i > 5), 8, on); put(m, 8, size - 1 - i, on); }
    else { put(m, 8, i < 9 ? 7 : 14 - i, on); put(m, size - 15 + i, 8, on); }
  }
  return m;
}

/** Penalty score of a masked symbol (the four rules of the standard); the lowest wins. */
function penalty(m: Grid): number {
  const size = m.length;
  let score = 0;
  const line = (get: (i: number) => number) => {
    let run = 1;
    for (let i = 1; i <= size; i++) {
      if (i < size && get(i) === get(i - 1)) run++;
      else { if (run >= 5) score += run - 2; run = 1; }
    }
    // Finder-like pattern 1:1:3:1:1 with four light modules on either side.
    for (let i = 0; i + 10 < size; i++) {
      const s = Array.from({ length: 11 }, (_x, k) => get(i + k)).join('');
      if (s === '10111010000' || s === '00001011101') score += 40;
    }
  };
  let darkCount = 0;
  for (let r = 0; r < size; r++) {
    line((i) => at(m, r, i));
    line((i) => at(m, i, r));
    for (let c = 0; c < size; c++) {
      const on = at(m, r, c);
      if (on) darkCount++;
      if (r + 1 < size && c + 1 < size && on === at(m, r, c + 1) && on === at(m, r + 1, c) && on === at(m, r + 1, c + 1)) score += 3;
    }
  }
  return score + Math.floor(Math.abs((darkCount * 20) / (size * size) - 10)) * 10;
}

/**
 * Encode text as a QR code. Returns the modules as rows of booleans (true = dark), without the quiet zone.
 * Throws a RangeError when the text does not fit in a version 10 symbol at the chosen level.
 */
export function qrMatrix(text: string, level: QrLevel = 'M'): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)];
  let version = 1;
  while (version <= 10 && capacity(version, level) < bytes.length) version++;
  if (version > 10) throw new RangeError(`QR code: ${bytes.length} bytes do not fit (maximum ${qrMaxBytes(level)} at level ${level}).`);
  const stream = codewords(bytes, version, level);
  const { dark, fixed } = functionPatterns(version);
  const size = dark.length;

  // Data modules: two-column zigzag from the bottom right, skipping the vertical timing column.
  let bit = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v++) {
      const upward = ((size - 1 - right) >> 1) % 2 === 0;
      const r = upward ? size - 1 - v : v;
      for (const c of [right, right - 1]) {
        if (at(fixed, r, c)) continue;
        put(dark, r, c, ((stream[bit >> 3] ?? 0) >>> (7 - (bit & 7))) & 1);
        bit++;
      }
    }
  }
  let best = dark;
  let lowest = Infinity;
  MASKS.forEach((flips, mask) => {
    const symbol = masked(dark, fixed, level, flips, mask);
    const score = penalty(symbol);
    if (score < lowest) { best = symbol; lowest = score; }
  });
  return best.map((row) => Array.from(row, Boolean));
}

/** SVG path data for a matrix: one square per dark module, on a grid of `matrix.length + 2 * margin` units. */
export function qrPath(matrix: boolean[][], margin = 4): string {
  let d = '';
  for (const [r, row] of matrix.entries()) {
    for (let c = 0; c < matrix.length; c++) {
      if (!row[c]) continue;
      let w = 1;
      while (c + w < matrix.length && row[c + w]) w++;
      d += `M${c + margin} ${r + margin}h${w}v1h-${w}z`;
      c += w - 1;
    }
  }
  return d;
}
