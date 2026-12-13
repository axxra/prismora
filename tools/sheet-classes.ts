/**
 * Which `pm-*` classes each per-component sheet (`css/components/<name>.css`) styles, and how: an app that imports
 * one sheet must keep getting what it got from that path until the next major, even when a rule moves to another
 * sheet. `bun tools/sheet-classes.ts <git ref>` writes the record of a released ref to
 * packages/elements/test/css/sheet-classes.json; packages/elements/test/css/sheet-classes.test.ts checks the built
 * sheets against it.
 */
import { $ } from 'bun';
import { splitList, styleRules } from './css-rules';

/**
 * How a sheet reaches a class: `own` when a rule is about the class alone (`.pm-x`, `:where(.pm-x):hover`), `part`
 * when the class is what a rule styles inside something else (`.pm-y .pm-x`), `named` when a selector only names it.
 */
export type Reach = 'own' | 'part' | 'named';
const RANK: Record<Reach, number> = { named: 0, part: 1, own: 2 };

/** The compounds of a selector: split at combinators outside parentheses and brackets. */
function compounds(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    if (depth === 0 && /[\s>+~]/.test(ch)) { if (cur) out.push(cur); cur = ''; } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * Every style rule's selectors, nesting resolved (`&` and implicit descendants), at-rules passed through: the rules
 * of css-rules.ts, which the build reads too (strings, comments and `@position-try` included).
 */
export const selectors = (css: string): string[] => styleRules(css).flatMap((r) => splitList(r.selector));

/** The classes a stylesheet reaches, each with the strongest way it does. */
export function classReach(css: string): Map<string, Reach> {
  const reach = new Map<string, Reach>();
  const raise = (c: string, r: Reach) => { const was = reach.get(c); if (!was || RANK[r] > RANK[was]) reach.set(c, r); };
  for (const sel of selectors(css)) {
    const parts = compounds(sel);
    const last = parts.at(-1) ?? '';
    for (const m of sel.matchAll(/\.(pm-[a-z0-9-]+)/g)) {
      const c = m[1] ?? '';
      const re = new RegExp(`\\.${c}(?![a-z0-9-])`);
      if (parts.length === 1 && re.test(last)) raise(c, 'own');
      else if (re.test(last)) raise(c, 'part');
      else raise(c, 'named');
    }
  }
  return reach;
}

/** True when `now` reaches the class at least as `then` did. */
export const keeps = (then: Reach, now: Reach | undefined): boolean => now !== undefined && RANK[now] >= RANK[then];

/** The record of a git ref: per component sheet, each class it reaches and how. */
export async function record(ref: string): Promise<Record<string, Record<string, Reach>>> {
  const dir = 'packages/elements/css/src/components/';
  const files = (await $`git ls-tree --name-only ${ref} ${dir}`.text()).trim().split('\n').filter((f) => f.endsWith('.css'));
  const out: Record<string, Record<string, Reach>> = {};
  for (const f of files.sort()) {
    const reach = classReach(await $`git show ${ref}:${f}`.text());
    if (reach.size) out[f.slice(dir.length, -4)] = Object.fromEntries([...reach].sort(([a], [b]) => a.localeCompare(b)));
  }
  return out;
}

if (import.meta.main) {
  const ref = process.argv[2];
  if (!ref) throw new Error('usage: bun tools/sheet-classes.ts <git ref of the last release>');
  const out = 'packages/elements/test/css/sheet-classes.json';
  await Bun.write(out, `${JSON.stringify({ ref: (await $`git rev-parse --short ${ref}`.text()).trim(), sheets: await record(ref) }, null, 1)}\n`);
  console.log(`wrote ${out}`);
}
