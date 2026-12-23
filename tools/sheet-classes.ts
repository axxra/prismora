/**
 * Which `pm-*` classes each per-component sheet (`css/components/<name>.css`) styles, and how: an app that imports
 * one sheet must keep getting what it got from that path until the next major, even when a rule moves to another
 * sheet. `bun tools/sheet-classes.ts <git ref>` writes the record of a released ref to
 * packages/elements/test/css/sheet-classes.json; packages/elements/test/css/sheet-classes.test.ts checks the built
 * sheets against it.
 *
 * `neededSheets` turns the question around: which sheets a page has to import for the classes in its markup when it
 * loads the foundation alone. tools/build-css.ts writes the answer to packages/elements/src/sheet-classes.ts, with
 * the sheets an element adds to the page itself (`pageSheets`).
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

/** Where the bracket opened at `open` closes. Quoted text is skipped. */
function closing(s: string, open: number): number {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"' || ch === "'") { for (i++; i < s.length && s[i] !== ch; i++) if (s[i] === '\\') i++; }
    else if (ch === '(' || ch === '[') depth++;
    else if ((ch === ')' || ch === ']') && --depth === 0) return i;
  }
  return s.length;
}

/**
 * The selectors a selector stands for, each with the one class it needs ('' for none): `:where(.pm-a, .pm-b > .pm-c) p`
 * is `:where(.pm-a) p`, which needs pm-a, and one that needs two classes, which is left out. What `:not()` names is
 * not needed.
 */
function alternatives(selector: string): Map<string, string> {
  let all = new Map([['', '']]);
  const append = (next: readonly (readonly [string, string])[]) => {
    const longer = new Map<string, string>();
    for (const [a, one] of all) for (const [b, other] of next) if (!one || !other || one === other) longer.set(a + b, one || other);
    all = longer;
  };
  const token = /\.((?:[\w-]|\\.)+)|:(where|is|has)\(|:[\w-]+\(|\[|[^.:[]+|[.:]/gy;
  for (let m = token.exec(selector); m; m = token.exec(selector)) {
    const [text, name = '', list] = m;
    if (name || !/[([]$/.test(text)) { append([[text, name]]); continue; }
    const open = token.lastIndex - 1;
    const end = closing(selector, open);
    token.lastIndex = end + 1;
    const items = list ? splitList(selector.slice(open + 1, end)).map(alternatives) : [];
    // A list that names no class (`:is(:hover, :focus-visible)`) is one condition.
    if (items.every((item) => item.size && ![...item.values()].some(Boolean))) append([[selector.slice(m.index, end + 1), '']]);
    else append(items.flatMap((item) => [...item].map(([one, c]) => [`${text}${one})`, c] as const)));
  }
  return all;
}

/** A rule that needs one class and no other: its class, its selector, the at-rules and the layer around it, and what it sets. */
export interface ClassRule { name: string; selector: string; at: string[]; layer: string; sets: string }
/** The rules of a stylesheet that need one class and no other. A list of selectors is one rule for each. */
export function classRules(css: string): ClassRule[] {
  return styleRules(css).filter(({ declarations }) => declarations.length).flatMap(({ selector, at, layer, declarations }) => {
    const sets = declarations.map((d) => `${d.property}:${d.value}`).join(';');
    return splitList(selector).flatMap((sel) => [...alternatives(sel)]).filter(([, name]) => name.startsWith('pm-')).map(([one, name]) => ({ name, selector: one, at, layer, sets }));
  });
}

/** Those rules by their class. A rule is its conditions, its selector and what it sets. */
function rulesOf(css: string): Map<string, Set<string>> {
  const rules = new Map<string, Set<string>>();
  for (const { name, selector, at, sets } of classRules(css)) {
    const own = rules.get(name) ?? new Set();
    rules.set(name, own.add([...at, selector.replaceAll(`:where(.${name})`, `.${name}`), sets].join(' | ')));
  }
  return rules;
}

/** A rule that waits for an attribute above its class: an option of the page (`:root[data-page-transition]`) or what an element's script sets (`[data-sheet]`). */
const WAITS = /(?:^|\| )(?::where\()?(?::root)?\[[^ ]* /;

/**
 * The per-component sheets a page has to import for its classes when it loads `loaded` (the foundation): each sheet,
 * in the order given, with the classes that need it. A class needs the sheets that together hold every rule it has by
 * itself, chosen from the one that holds most, so a rule two sheets repeat asks for one of them. A rule that waits for
 * an attribute above it does not ask for one more sheet.
 */
export function neededSheets(loaded: string, sheets: ReadonlyMap<string, string>): Map<string, string[]> {
  const known = rulesOf(loaded);
  const bySheet = [...sheets].map(([name, css]) => ({ name, rules: rulesOf(css), classes: new Set<string>() }));
  for (const c of new Set(bySheet.flatMap(({ rules }) => [...rules.keys()]))) {
    const all = new Set(bySheet.flatMap(({ rules }) => [...(rules.get(c) ?? [])]).filter((rule) => !known.get(c)?.has(rule)));
    const always = new Set([...all].filter((rule) => !WAITS.test(rule)));
    for (const left = always.size ? always : all; left.size;) {
      const holds = ({ rules }: (typeof bySheet)[number]) => [...(rules.get(c) ?? [])].filter((rule) => left.has(rule)).length;
      const best = bySheet.reduce((a, b) => (holds(b) > holds(a) ? b : a));
      best.classes.add(c);
      for (const rule of best.rules.get(c) ?? []) left.delete(rule);
    }
  }
  return new Map(bySheet.filter(({ classes }) => classes.size).map(({ name, classes }) => [name, [...classes].sort()]));
}

/**
 * The sheets an element adds to the page when it registers (`defineElement('pm-editor', PmEditor, [ownCss], [buttonCss])`),
 * by its tag without `pm-`, read from the source of its module. `shared` is the module that names sheets for several
 * elements (transition-sheet.ts). Rules an element writes in its own module are not a sheet. A sheet of the page's
 * stylesheet (`bundled`) belongs in the second list: from the first, its rules would win over the page's.
 */
export function pageSheets(source: string, shared = '', bundled?: (sheet: string) => boolean): [string, string[]][] {
  const imports = `${source}\n${shared.replace(/^export \{ default as (\w+) \}/gm, 'import $1')}`;
  const sheets = new Map([...imports.matchAll(/^import (\w+) from '\.\.?\/styles\/([\w-]+)';$/gm)].map(([, name = '', sheet = '']) => [name, sheet]));
  return [...source.matchAll(/^defineElement\('pm-([\w-]+)', \w+, \[([^\]]*)\](?:, \[([^\]]+)\])?\);$/gm)].flatMap(([, tag = '', own = '', copied = '']): [string, string[]][] => {
    const names = [copied, own].flatMap((list, i) => list.split(', ').filter((name) => name && !source.includes(`const ${name} = css\``)).map((name) => {
      const sheet = sheets.get(name);
      if (!sheet) throw new Error(`pm-${tag}: ${name} is not a sheet of ../styles`);
      if (bundled && bundled(sheet) !== (i === 0)) throw new Error(`pm-${tag}: ${name} ${i ? 'is in the page\'s stylesheet too: pass it in the second list' : 'is only in the element: pass it in the first list'}`);
      return sheet;
    }));
    return names.length ? [[tag, names]] : [];
  });
}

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
