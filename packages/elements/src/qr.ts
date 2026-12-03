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
  const [, b1 = 0, d1 = 0, b2 = 0, d2 = 0] = BLOCKS[level][version - 1]!;
  const dataBits = (b1 * d1 + b2 * d2) * 8;
  return Math.floor((dataBits - 4 - (version < 10 ? 8 : 16)) / 8);
};
/** The largest text (in UTF-8 bytes) a level can hold. */
export const qrMaxBytes = (level: QrLevel = 'M') => capacity(10, level);

// Galois field GF(256) with polynomial 0x11d, for Reed–Solomon error correction.
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]!;
const mul = (a: number, b: number) => (a && b ? EXP[LOG[a]! + LOG[b]!]! : 0);

function reedSolomon(data: number[], eccLen: number): number[] {
  // Generator polynomial (x - a^0)(x - a^1)…(x - a^(n-1)).
  let gen = [1];
  for (let i = 0; i < eccLen; i++) {
    const next = new Array<number>(gen.length + 1).fill(0);
    for (let j = 0; j < gen.length; j++) { next[j] = next[j]! ^ gen[j]!; next[j + 1] = next[j + 1]! ^ mul(gen[j]!, EXP[i]!); }
    gen = next;
  }
  const rem = new Array<number>(eccLen).fill(0);
  for (const byte of data) {
    const factor = byte ^ rem.shift()!;
    rem.push(0);
    for (let j = 0; j < eccLen; j++) rem[j] = rem[j]! ^ mul(gen[j + 1]!, factor);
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

/**
 * Encode text as a QR code. Returns the modules as rows of booleans (true = dark), without the quiet zone.
 * Throws a RangeError when the text does not fit in a version 10 symbol at the chosen level.
 */
export function qrMatrix(text: string, level: QrLevel = 'M'): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)];
  let version = 1;
  while (version <= 10 && capacity(version, level) < bytes.length) version++;
  if (version > 10) throw new RangeError(`QR code: ${bytes.length} bytes do not fit (maximum ${qrMaxBytes(level)} at level ${level}).`);
  const [eccLen = 0, b1 = 0, d1 = 0, b2 = 0, d2 = 0] = BLOCKS[level][version - 1]!;
  const dataLen = b1 * d1 + b2 * d2;

  // Bit stream: mode 0100 (bytes), length, data, terminator, pad to a byte, then alternating pad bytes.
  const bits: number[] = [];
  const put = (value: number, length: number) => { for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
  put(4, 4);
  put(bytes.length, version < 10 ? 8 : 16);
  for (const b of bytes) put(b, 8);
  put(0, Math.min(4, dataLen * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let pad = 0xec; data.length < dataLen; pad ^= 0xec ^ 0x11) data.push(pad);

  // Split into blocks, add error correction, interleave.
  const blocks: number[][] = [];
  const eccs: number[][] = [];
  let at = 0;
  for (const [count, size] of [[b1, d1], [b2, d2]] as const) {
    for (let i = 0; i < count; i++) { const block = data.slice(at, at + size); at += size; blocks.push(block); eccs.push(reedSolomon(block, eccLen)); }
  }
  const stream: number[] = [];
  for (let i = 0; i < Math.max(d1, d2); i++) for (const b of blocks) if (i < b.length) stream.push(b[i]!);
  for (let i = 0; i < eccLen; i++) for (const e of eccs) stream.push(e[i]!);

  // Function patterns.
  const size = version * 4 + 17;
  const dark: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const fixed: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const set = (r: number, c: number, on: boolean) => { if (r >= 0 && r < size && c >= 0 && c < size) { dark[r]![c] = on; fixed[r]![c] = true; } };
  const finder = (r: number, c: number) => {
    for (let dr = -1; dr <= 7; dr++) for (let dc = -1; dc <= 7; dc++) {
      const ring = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
      set(r + dr, c + dc, ring !== 2 && ring !== 4);
    }
  };
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
  for (let i = 8; i < size - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const centres = ALIGN[version - 1]!;
  for (const r of centres) for (const c of centres) {
    if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) continue;
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
  }
  // Reserve the format areas (written per mask below) and place the dark module.
  for (let i = 0; i < 9; i++) { if (!fixed[8]![i]) set(8, i, false); if (!fixed[i]![8]) set(i, 8, false); }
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

  // Data modules: two-column zigzag from the bottom right, skipping the vertical timing column.
  let bit = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v++) {
      const upward = ((size - 1 - right) >> 1) % 2 === 0;
      const r = upward ? size - 1 - v : v;
      for (const c of [right, right - 1]) {
        if (fixed[r]![c]) continue;
        dark[r]![c] = bit < stream.length * 8 && ((stream[bit >> 3]! >>> (7 - (bit & 7))) & 1) === 1;
        bit++;
      }
    }
  }

  const MASKS: ((r: number, c: number) => boolean)[] = [
    (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (_r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ];
  const build = (mask: number): boolean[][] => {
    const m = dark.map((row, r) => row.map((on, c) => (fixed[r]![c] ? on : on !== MASKS[mask]!(r, c))));
    const format = (((LEVEL_BITS[level] << 3) | mask) << 10 | bch((LEVEL_BITS[level] << 3) | mask, 0x537)) ^ 0x5412;
    const f = (i: number) => ((format >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) m[i]![8] = f(i);
    m[7]![8] = f(6); m[8]![8] = f(7); m[8]![7] = f(8);
    for (let i = 9; i < 15; i++) m[8]![14 - i] = f(i);
    for (let i = 0; i < 8; i++) m[8]![size - 1 - i] = f(i);
    for (let i = 8; i < 15; i++) m[size - 15 + i]![8] = f(i);
    return m;
  };
  /** Penalty score of a masked symbol (the four rules of the standard); the lowest wins. */
  const penalty = (m: boolean[][]): number => {
    let score = 0;
    const line = (get: (i: number) => boolean) => {
      let run = 1;
      for (let i = 1; i <= size; i++) {
        if (i < size && get(i) === get(i - 1)) run++;
        else { if (run >= 5) score += run - 2; run = 1; }
      }
      // Finder-like pattern 1:1:3:1:1 with four light modules on either side.
      for (let i = 0; i + 10 < size; i++) {
        const s = Array.from({ length: 11 }, (_x, k) => (get(i + k) ? '1' : '0')).join('');
        if (s === '10111010000' || s === '00001011101') score += 40;
      }
    };
    let darkCount = 0;
    for (let r = 0; r < size; r++) {
      line((i) => m[r]![i]!);
      line((i) => m[i]![r]!);
      for (let c = 0; c < size; c++) {
        if (m[r]![c]) darkCount++;
        if (r + 1 < size && c + 1 < size && m[r]![c] === m[r]![c + 1] && m[r]![c] === m[r + 1]![c] && m[r]![c] === m[r + 1]![c + 1]) score += 3;
      }
    }
    return score + Math.floor(Math.abs((darkCount * 20) / (size * size) - 10)) * 10;
  };
  let best = build(0);
  let bestScore = penalty(best);
  for (let mask = 1; mask < 8; mask++) {
    const candidate = build(mask);
    const score = penalty(candidate);
    if (score < bestScore) { best = candidate; bestScore = score; }
  }
  return best;
}

/** SVG path data for a matrix: one square per dark module, on a grid of `matrix.length + 2 * margin` units. */
export function qrPath(matrix: boolean[][], margin = 4): string {
  let d = '';
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix.length; c++) {
      if (!matrix[r]![c]) continue;
      let w = 1;
      while (c + w < matrix.length && matrix[r]![c + w]) w++;
      d += `M${c + margin} ${r + margin}h${w}v1h-${w}z`;
      c += w - 1;
    }
  }
  return d;
}
