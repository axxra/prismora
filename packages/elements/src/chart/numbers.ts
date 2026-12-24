/** Reads the numbers a chart or sparkline is given. A value that is missing keeps its place: it is a gap there. */

/** The number `v` holds, also one written as text ("4.5"); `undefined` when it holds none (`null`, `NaN`, "n/a"). */
export function numberOf(v: unknown): number | undefined {
  const n = typeof v === 'string' && v.trim() ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
}

/** The places of a list in an attribute: JSON, or values with commas or spaces between them. */
function placesOf(text: string): unknown[] {
  try {
    const list: unknown = JSON.parse(text);
    if (Array.isArray(list)) return list;
  } catch { /* a plain list */ }
  const plain = text.replace(/[[\]]/g, '').trim().replace(/,$/, '');
  return plain ? plain.split(',').flatMap((part) => part.trim().split(/\s+/)) : [];
}

/** "3, 5 8" or a JSON array → numbers. An empty place, or one that holds no number, is a gap: "4,,6", "4,-,6", "[4,null,6]". */
export const numberList = {
  fromAttribute: (v: string | null): (number | null)[] => placesOf(v ?? '').map((x) => numberOf(x) ?? null),
};

/** What is there, in stretches between the gaps: `[1, 2, undefined, 3]` → `[[1, 2], [3]]`. */
export function runsOf<T>(places: readonly (T | undefined)[]): T[][] {
  const runs: T[][] = [];
  let run: T[] | undefined;
  for (const place of places) {
    if (place === undefined) { run = undefined; continue; }
    if (!run) { run = []; runs.push(run); }
    run.push(place);
  }
  return runs;
}
