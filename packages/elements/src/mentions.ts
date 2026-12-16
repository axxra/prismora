/**
 * `@` mentions in a text box (the composer): finding the name being typed, the people it matches, writing the
 * chosen name in, and which of the chosen people the text still mentions. DOM-free.
 */

/** Someone (or something) that can be mentioned. */
export interface MentionCandidate {
  /** What `pm-send` reports for a mention of them. */
  id: string;
  /** The name written after `@`. */
  label: string;
  /** A second line in the list (a role, an email). */
  description?: string | undefined;
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Characters that end a name being typed: white space, and `@` itself. */
const STOP = /[\s@]/u;

/**
 * The mention being typed at `caret`: where its `@` is and the text after it. Only an `@` at the start of the text
 * or after a space or an opening bracket or quote starts one (an email address does not), and the text after it has
 * no space and is at most 40 characters.
 */
export function mentionQuery(text: string, caret: number): { start: number; query: string } | null {
  let i = caret;
  while (i > 0 && !STOP.test(text[i - 1]!)) i--;
  if (i === 0 || text[i - 1] !== '@') return null;
  const start = i - 1;
  const before = start > 0 ? text[start - 1]! : '';
  if (before && !/[\s([{"'“‘«]/u.test(before)) return null;
  const query = text.slice(i, caret);
  return query.length > 40 ? null : { start, query };
}

/** Candidates that match a query: names that start with it first, then names with a word that does, then the rest that contain it. */
export function matchMentions(candidates: readonly MentionCandidate[], query: string, limit = 8): MentionCandidate[] {
  const q = fold(query);
  if (!q) return candidates.slice(0, limit);
  const ranked: [number, number, MentionCandidate][] = [];
  candidates.forEach((c, i) => {
    const label = fold(c.label);
    const rank = label.startsWith(q) ? 0 : label.split(/[\s.\-_]+/).some((w) => w.startsWith(q)) ? 1 : label.includes(q) || fold(c.description ?? '').includes(q) ? 2 : -1;
    if (rank >= 0) ranked.push([rank, i, c]);
  });
  return ranked.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, limit).map((r) => r[2]);
}

/** Replace the `@query` from `start` to `caret` with `@label ` and give the caret after it. */
export function insertMention(text: string, start: number, caret: number, label: string): { text: string; caret: number } {
  const after = text.slice(caret);
  const token = `@${label}${/^\s/.test(after) ? '' : ' '}`;
  return { text: text.slice(0, start) + token + after, caret: start + token.length + (/^\s/.test(after) ? 1 : 0) };
}

/** Ids of the chosen people whose `@label` is still in the text, in the order they were first chosen, once each. */
export function mentionedIds(text: string, chosen: readonly MentionCandidate[]): string[] {
  const out: string[] = [];
  for (const c of chosen) {
    if (out.includes(c.id)) continue;
    const at = `@${c.label}`;
    let from = text.indexOf(at);
    while (from >= 0) {
      const next = text[from + at.length];
      // The whole name: what follows is the end, a space or punctuation, not more of a longer name.
      if (next === undefined || !/[\p{L}\p{N}_]/u.test(next)) { out.push(c.id); break; }
      from = text.indexOf(at, from + 1);
    }
  }
  return out;
}
