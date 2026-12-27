import { type Oklch, type Rgb, linearSrgbFromRgb, linearSrgbToOklab, oklabToOklch } from './convert';

export interface ExtractOptions {
  /** Number of clusters. */
  count?: number | undefined;
  /** Sample every Nth pixel. */
  stride?: number | undefined;
  /** Ignore pixels with alpha below this (0..255). */
  minAlpha?: number | undefined;
}

export interface ExtractedColor {
  color: Oklch;
  /** Share of sampled pixels (0..1). */
  weight: number;
  /** Suitability as a brand seed (weight × chroma, penalising extremes). */
  score: number;
}

/**
 * Extract dominant colours from RGBA pixel data (e.g. `ImageData.data`) with k-means in OKLab.
 * Pure and deterministic, so it runs in the browser generator, the CLI and tests alike.
 */
export function extractColors(pixels: ArrayLike<number>, opts: ExtractOptions = {}): ExtractedColor[] {
  const { count = 6, minAlpha = 128 } = opts;
  const total = pixels.length / 4;
  const stride = opts.stride ?? Math.max(1, Math.floor(total / 6000));

  const samples: Rgb[] = [];
  for (let i = 0; i < total; i += stride) {
    const o = i * 4;
    if ((pixels[o + 3] ?? 255) < minAlpha) continue;
    const rgb: Rgb = [(pixels[o] ?? 0) / 255, (pixels[o + 1] ?? 0) / 255, (pixels[o + 2] ?? 0) / 255];
    samples.push(linearSrgbToOklab(linearSrgbFromRgb(rgb)));
  }
  if (samples.length === 0) return [];

  // Deterministic k-means++-lite init: spread seeds across sorted lightness.
  const sorted = [...samples].sort((a, b) => a[0] - b[0]);
  const k = Math.min(count, samples.length);
  let centers: Rgb[] = Array.from({ length: k }).flatMap((_, i) => {
    const s = sorted[Math.floor(((i + 0.5) / k) * sorted.length)];
    return s ? [s] : [];
  });
  const assign = new Int32Array(samples.length);

  for (let iter = 0; iter < 12; iter++) {
    const groups = centers.map((center) => ({ center, l: 0, a: 0, b: 0, n: 0 }));
    samples.forEach((p, i) => {
      let best = 0;
      let bestD = Number.POSITIVE_INFINITY;
      centers.forEach((c, j) => {
        const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
        if (d < bestD) {
          bestD = d;
          best = j;
        }
      });
      assign[i] = best;
      const group = groups[best];
      if (!group) return;
      group.l += p[0];
      group.a += p[1];
      group.b += p[2];
      group.n++;
    });
    centers = groups.map(({ center, l, a, b, n }) => (n ? [l / n, a / n, b / n] : center));
  }

  return centers
    .map((c, j) => {
      const color = oklabToOklch(c);
      const weight = assign.filter((a) => a === j).length / samples.length;
      const midness = 1 - Math.abs(color.l - 0.6) * 1.4;
      return { color, weight, score: weight ** 0.5 * color.c * Math.max(0.05, midness) };
    })
    .filter((e) => e.weight > 0)
    .sort((a, b) => b.score - a.score);
}
