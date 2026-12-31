/** How many slips (a letter added, left out, changed, or two swapped) make one word of the other. */
function slips(a: string, b: string): number {
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let least = Math.min((last[j - 1] ?? 0) + (same ? 0 : 1), (last[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) least = Math.min(least, (before[j - 2] ?? 0) + 1);
      row.push(least);
    }
    before = last;
    last = row;
  }
  return last[b.length] ?? 0;
}

const plain = (name: string) => name.toLowerCase().replace(/[\s_-]/g, '');

/**
 * The name that a mistyped one most likely stands for (`sufrace` → `surface`, `Inter` → `inter`), for a message that
 * asks "did you mean…". Undefined when none is close: at most one slip in every three letters, or `most` of them.
 */
export function nearest(name: string, names: Iterable<string>, most = Infinity): string | undefined {
  const given = plain(name);
  if (!given || given.length > 60) return undefined;
  let found: string | undefined;
  let least = Math.min(most, Math.max(1, Math.floor(given.length / 3))) + 1;
  for (const candidate of names) {
    const word = plain(candidate);
    if (Math.abs(word.length - given.length) >= least) continue;
    const n = slips(given, word);
    if (n < least) { least = n; found = candidate; }
  }
  return found;
}
