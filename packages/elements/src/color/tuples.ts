import type { Rgb } from './convert';

/** Each of three channels, changed the same way. (`map()` forgets that there are three.) */
export const channels = ([a, b, c]: Rgb, to: (value: number) => number): Rgb => [to(a), to(b), to(c)];

/** One value for each step of a scale. */
export type Steps<T> = [T, T, T, T, T, T, T, T, T, T, T, T];
/** Each of the twelve steps, changed the same way; `n` is the index, 0 for step 1. */
export const steps = <T, U>([a, b, c, d, e, f, g, h, i, j, k, l]: Readonly<Steps<T>>, to: (value: T, n: number) => U): Steps<U> =>
  [to(a, 0), to(b, 1), to(c, 2), to(d, 3), to(e, 4), to(f, 5), to(g, 6), to(h, 7), to(i, 8), to(j, 9), to(k, 10), to(l, 11)];
