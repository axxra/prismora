import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isCompound, splitList, styleRules, withoutComments } from './css-rules';

/**
 * Joined recipes: the `@layer pm.components` block of recipes.css. Each of its rules lists the element rules that take
 * a declaration (`:where(.pm-a, .pm-b)[data-open] { box-shadow: … }`: the rule `:where(.pm-a)[data-open]` in some element sheet,
 * and the one of `.pm-b`). recipes.css is where that declaration is decided and the element sheets do not write it;
 * the build writes it into each element's own rule, at its start, so the cascade and the shipped size are those of
 * an element sheet that wrote it itself. Each listed item must name exactly one element rule (with the same at-rules
 * around it), or the build fails.
 */
type Join = { at: string[]; items: string[]; rest: string; body: string };
function blockEnd(css: string, open: number): number {
  let depth = 0;
  for (let j = open; j < css.length; j++) { if (css[j] === '{') depth++; else if (css[j] === '}' && --depth === 0) return j; }
  throw new Error('recipes.css: unbalanced braces');
}
/** Where the joined block is in recipes.css: its start and its end. */
export function joinedBlock(css: string): [number, number] | undefined {
  const m = /@layer pm\.components\s*\{/.exec(css);
  if (!m) return undefined;
  return [m.index, blockEnd(css, m.index + m[0].length - 1) + 1];
}
/** `:where(a, b)rest` → its items and the rest; any other selector is one item. */
function whereItems(sel: string): { items: string[]; rest: string } {
  if (sel.startsWith(':where(')) {
    let depth = 0;
    for (let j = 6; j < sel.length; j++) {
      if (sel[j] === '(') depth++;
      else if (sel[j] === ')' && --depth === 0) return { items: splitList(sel.slice(7, j)), rest: sel.slice(j + 1) };
    }
  }
  return { items: [sel], rest: '' };
}
/**
 * What the joined recipes write into the component sheets: `joiner(src, files)(sheet, css)` is that sheet's CSS with
 * them, for the build and for a check that reads the sheets as they ship.
 */
export function joiner(src: string, componentFiles: readonly string[]): (sheet: string, css: string) => string {
  const raw = (f: string) => readFileSync(join(src, f), 'utf8');
  const JOINS: Join[] = (() => {
    const css = raw('recipes.css');
    const span = joinedBlock(css);
    if (!span) return [];
    const block = css.slice(span[0], span[1]);
    return styleRules(block).map((r) => {
      const end = block.indexOf('}', r.bodyStart);
      return { at: r.at, ...whereItems(r.selector), body: withoutComments(block.slice(r.bodyStart, end)).trim().replace(/;?$/, ';') };
    });
  })();
  const JOINED = (() => {
    const rules = componentFiles.map((f) => ({ sheet: f.slice(0, -4), rules: styleRules(raw(`components/${f}`)) }));
    const plan = new Map<string, Map<number, Set<string>>>();
    const sameAt = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
    for (const j of JOINS) {
      for (const item of j.items) {
        const cls = /^\.pm-[a-z0-9-]+$/.test(item) ? item : undefined;
        const hits = rules.flatMap(({ sheet, rules }) => rules.filter((r) => {
          if (!sameAt(r.at, j.at)) return false;
          if (!cls) return r.selector === `${item}${j.rest}`;
          const m = /^:where\(((?:\.pm-[a-z0-9-]+\s*,\s*)*\.pm-[a-z0-9-]+)\)(.*)$/.exec(r.selector);
          return !!m && m[2] === j.rest && isCompound(m[2] ?? '') && (m[1] ?? '').split(',').map((c) => c.trim()).includes(cls);
        }).map((r) => ({ sheet, at: r.bodyStart })));
        if (hits.length !== 1) throw new Error(`recipes.css: ${item}${j.rest} ${j.at.join(' ')} names ${hits.length} element rules, not one`);
        const hit = hits[0];
        if (!hit) continue;
        const bySheet = plan.get(hit.sheet) ?? new Map<number, Set<string>>();
        plan.set(hit.sheet, bySheet);
        const decls = bySheet.get(hit.at) ?? new Set<string>();
        bySheet.set(hit.at, decls);
        decls.add(j.body);
      }
    }
    return plan;
  })();
  return function joinedInto(sheet: string, css: string): string {
    const at = JOINED.get(sheet);
    if (!at) return css;
    let out = css;
    for (const [offset, decls] of [...at].sort((a, b) => b[0] - a[0])) out = `${out.slice(0, offset)}${[...decls].join('')}${out.slice(offset)}`;
    return out;
  };
}
