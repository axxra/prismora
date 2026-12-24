/**
 * Corners, shadows, transitions, cursors, control heights and font sizes are decided in recipes.css: an element sheet
 * joins a recipe by being listed in it (the joined block; tools/build-css.ts writes the declaration into the element's
 * rule) and does not write the value itself. What an element sheet still writes is counted per sheet, property and
 * reason in recipe-allowlist.json: a count may only fall (lower the record with it), and a declaration a recipe could
 * take (`joinable`) is never allowed.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { joinedBlock } from '../../../../tools/css-joined';
import { type StyleRule, isCompound, splitList, styleRules, withoutComments } from '../../../../tools/css-rules';
import { OPT_IN } from '../../../../tools/css-sheets';
import recorded from './recipe-allowlist.json' with { type: 'json' };

const src = join(import.meta.dir, '../../css/src');
const dir = join(src, 'components');

/** Why an element sheet still writes a declaration a recipe decides. */
export const REASONS = {
  'own value': 'a value no recipe gives, its own (a square inner corner, a tile, a heading size, none)',
  'kept in order': 'beside a declaration it must stay in order with in the same rule (`all`, a shorthand or longhand, a fallback)',
  'after a nested rule': 'written after a rule nested in the same rule; joined, it would come before that rule',
  'keeps its rule': 'the first of a rule that has nothing else (a state or variant that changes just this): the rule stays for the build to write the rest into',
  'selector list': 'its rule has several selectors',
  'shared selector': 'another rule has the same selector, so a recipe item could not name this one',
  'with its reason': 'it carries a comment with its reason',
  'opt-in sheet': 'in an opt-in sheet (tools/css-sheets.ts), which the build ships as written',
} as const;
type Reason = keyof typeof REASONS | 'joinable';

const PROPS = new Set(['border-radius', 'corner-shape', 'box-shadow', 'transition', 'cursor', 'font-size', 'min-block-size', 'block-size']);
/** A part that is the same in every element (what is empty, what is filled with a colour) takes its whole look from a recipe, so these too. */
const WHOLE = new Set(['padding', 'color', 'text-align', 'background', 'print-color-adjust']);
/** A title takes its whole type from a recipe (its weight is in its sheet), so these too. */
const TYPE = new Set(['font-family', 'line-height', 'letter-spacing']);
/** Dots and lines in a solid colour: a few pixels, too small for a sheen. This list may only get shorter. */
const MARKS = [
  ':where(.pm-be-drop)', ':where(.pm-dt-progress)::after', ':where(.pm-dt-resizer):hover::after, :where(.pm-dt-resizer):focus-visible::after',
  ':where(.pm-indicator-badge)[data-dot]', ':where(.pm-indicator-badge)[data-pulse]::after', ':where(.pm-kanban) :where(.pm-kanban-dot)', ':where(.pm-nav-count)[data-dot]',
  ':where(.pm-nav-item[data-collapsed]) :where(.pm-nav-count)', ':where(.pm-notify-dot)',
  ':where(.pm-scheduler) :where(.pm-scheduler-now)::before', ':where(.pm-splitter-bar):where(:not([aria-disabled="true"])):is(:hover, :focus-visible)::before',
  ':where(.pm-status) :where(.pm-status-dot)', ':where(.pm-step[data-status="complete"])::after',
  ':where(.pm-timeline-item) :where(.pm-timeline-dot:empty, .pm-timeline-dot[data-empty])::after',
];
/** Grounds that are full of text, which a sheen would lie under (tests/contrast.test.ts measures them). */
const READ = [
  ':where(:where(.pm-alert[data-variant="solid"]), :where(.pm-banner[data-variant="solid"]), .pm-indicator-badge, :where(.pm-message[data-from="me"]) :where(.pm-message-bubble))',
  ':where(.pm-dt-count)', ':where(.pm-nav-count)',
];
const tracked = (p: string, v: string) => PROPS.has(p) && (!p.endsWith('block-size') || v.includes('--pm-control-height'));
const FAMILY: Record<string, RegExp> = {
  'border-radius': /^border(?:-(?:start|end)-(?:start|end))?-radius$/,
  'corner-shape': /^corner-shape$/,
  'box-shadow': /^box-shadow$/,
  transition: /^transition(?:-[a-z]+)?$/,
  cursor: /^cursor$/,
  'font-size': /^font(?:-size)?$/,
  'min-block-size': /^min-block-size$/,
  'block-size': /^block-size$/,
};

// What the joined recipes give: each property with the values its recipes set.
const recipes = readFileSync(join(src, 'recipes.css'), 'utf8');
const given = new Set(styleRules(recipes.slice(...(joinedBlock(recipes) ?? [0, 0]))).flatMap((r) => r.declarations.map((d) => `${d.property}: ${d.value}`)));

const BASE = /^:where\(((?:\.pm-[a-z0-9-]+\s*,\s*)*\.pm-[a-z0-9-]+)\)(.*)$/;
const sheets = readdirSync(dir).filter((f) => f.endsWith('.css')).sort().map((f) => ({ f, rules: styleRules(readFileSync(join(dir, f), 'utf8')) }));
const all = sheets.flatMap(({ rules }) => rules);
const key = (r: StyleRule) => `${r.at.join(' ')}|${r.selector}`;
const exact = new Map<string, number>();
const byClass = new Map<string, number>();
for (const r of all) {
  exact.set(key(r), (exact.get(key(r)) ?? 0) + 1);
  const m = BASE.exec(r.selector);
  if (m && r.selectors === 1 && isCompound(m[2] ?? '')) for (const c of splitList(m[1] ?? '')) byClass.set(`${r.at.join(' ')}|${c}|${m[2]}`, (byClass.get(`${r.at.join(' ')}|${c}|${m[2]}`) ?? 0) + 1);
}
function unique(r: StyleRule): boolean {
  const m = BASE.exec(r.selector);
  if (m && isCompound(m[2] ?? '')) return splitList(m[1] ?? '').every((c) => byClass.get(`${r.at.join(' ')}|${c}|${m[2]}`) === 1);
  return exact.get(key(r)) === 1;
}

function reason(f: string, r: StyleRule, i: number): Reason {
  const d = r.declarations[i];
  if (!d) throw new Error('no declaration');
  if (OPT_IN.has(f.replace(/\.css$/, ''))) return 'opt-in sheet';
  if (!given.has(`${d.property}: ${d.value}`)) return 'own value';
  if (d.comment) return 'with its reason';
  if (r.declarations.filter((x) => FAMILY[d.property]?.test(x.property) || x.property === 'all').length > 1) return 'kept in order';
  if (d.afterNested) return 'after a nested rule';
  if (r.selectors > 1) return 'selector list';
  if (!unique(r)) return 'shared selector';
  // A rule that would be left with nothing keeps its first declaration.
  if (r.nested === 0 && r.declarations.every((_, j) => free(f, r, j)) && r.declarations.findIndex((_, j) => free(f, r, j)) === i) return 'keeps its rule';
  return 'joinable';
}
/** Joinable but for keeping its rule. */
function free(f: string, r: StyleRule, i: number): boolean {
  const d = r.declarations[i];
  if (!d || !tracked(d.property, d.value) || OPT_IN.has(f.replace(/\.css$/, '')) || !given.has(`${d.property}: ${d.value}`) || d.comment || d.afterNested) return false;
  return r.declarations.filter((x) => FAMILY[d.property]?.test(x.property) || x.property === 'all').length === 1 && r.selectors === 1 && unique(r);
}

type Counts = Record<string, Record<string, Partial<Record<Reason, number>>>>;
const counts: Counts = {};
const joinable: string[] = [];
for (const { f, rules } of sheets) {
  for (const r of rules) {
    r.declarations.forEach((d, i) => {
      if (!tracked(d.property, d.value)) return;
      const why = reason(f, r, i);
      if (why === 'joinable') { joinable.push(`${f}: ${r.selector} { ${d.property}: ${d.value} }`); return; }
      const byProp = (counts[f] ??= {});
      const byReason = (byProp[d.property] ??= {});
      byReason[why] = (byReason[why] ?? 0) + 1;
    });
  }
}

// PM_RECORD=1 writes the counts as they are now (after lowering them by moving declarations into recipes).
if (process.env['PM_RECORD']) writeFileSync(join(import.meta.dir, 'recipe-allowlist.json'), `${JSON.stringify(counts, null, 1)}\n`);

describe('recipes decide corners, shadows, transitions, cursors, control heights and font sizes', () => {
  test('there are joined recipes, and every value they give is one of these properties', () => {
    expect(given.size).toBeGreaterThan(20);
    for (const pv of given) expect([...PROPS, ...WHOLE, ...TYPE], pv).toContain(pv.split(':')[0] ?? '');
  });

  test('what is filled with a solid colour has the sheen of its surface over it, but for dots, lines and what is full of text', () => {
    const solid = /^var\(--pm-(?:tone|color-[a-z]+)-(?:solid|mark)\b/;
    const flat = [...all, ...styleRules(recipes)].filter(({ declarations }) => declarations.some((d) => /^background(-color)?$/.test(d.property) && solid.test(d.value)) && !declarations.some((d) => d.value.includes('--pm-sf-solid-image')));
    expect(flat.map((r) => r.selector.replace(/\s+/g, ' ')).sort()).toEqual([...MARKS, ...READ].sort());
  });

  test('no element sheet writes a declaration a recipe could take', () => {
    expect(joinable).toEqual([]);
  });

  test('what element sheets still write, per sheet, property and reason, may only fall', () => {
    const rec = recorded as Counts;
    const over: string[] = [];
    const under: string[] = [];
    for (const f of new Set([...Object.keys(counts), ...Object.keys(rec)])) {
      for (const p of new Set([...Object.keys(counts[f] ?? {}), ...Object.keys(rec[f] ?? {})])) {
        for (const why of new Set([...Object.keys(counts[f]?.[p] ?? {}), ...Object.keys(rec[f]?.[p] ?? {})]) as Set<Reason>) {
          const now = counts[f]?.[p]?.[why] ?? 0;
          const then = rec[f]?.[p]?.[why] ?? 0;
          if (now > then) over.push(`${f} ${p} (${why}): ${now}, recorded ${then}`);
          if (now < then) under.push(`${f} ${p} (${why}): ${now}, recorded ${then} (lower it)`);
        }
      }
    }
    expect(over).toEqual([]);
    expect(under).toEqual([]);
  });

  test('every reason recorded is one this test knows and explains', () => {
    const known = new Set(Object.keys(REASONS));
    const used = Object.values(recorded as Counts).flatMap((byProp) => Object.values(byProp).flatMap((r) => Object.keys(r)));
    expect(used.filter((r) => !known.has(r))).toEqual([]);
  });
});

test('withoutComments: comments go, a "/*" in a string stays, and keepPlace keeps offsets and lines', () => {
  const css = '/* a\n b */ .x { content: "/* not */"; } /* c */ .y{}';
  expect(withoutComments(css)).toBe(' .x { content: "/* not */"; }  .y{}');
  const kept = withoutComments(css, true);
  expect(kept.length).toBe(css.length);
  expect(kept.split('\n').length).toBe(2);
  expect(kept.indexOf('.y')).toBe(css.indexOf('.y'));
  expect(withoutComments('.a{} /* open')).toBe('.a{} ');
});
