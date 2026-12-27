import type { Rgb } from './convert';

/** Each of three channels, changed the same way. (`map()` forgets that there are three.) */
export const channels = ([a, b, c]: Rgb, to: (value: number) => number): Rgb => [to(a), to(b), to(c)];

/** One value for each step of a scale. */
export type Steps<T> = [T, T, T, T, T, T, T, T, T, T, T, T];
const isSteps = <T>(list: T[]): list is Steps<T> => list.length === 12;
/** Each of the twelve steps, changed the same way; `n` is the index, 0 for step 1. */
export function steps<T, U>(values: Readonly<Steps<T>>, to: (value: T, n: number) => U): Steps<U> {
  const out = values.map(to);
  if (!isSteps(out)) throw new Error('A scale has 12 steps');
  return out;
}
