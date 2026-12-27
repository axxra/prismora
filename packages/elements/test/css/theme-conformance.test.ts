/**
 * Every element follows the theme (AGENTS.md, "Foundation"): its corners, borders, type sizes, focus rings, shadows,
 * motion, control heights, paddings and gaps come from the theme's parameters and role tokens, so one parameter
 * changes every element the same way. The stylesheets in css/src and the styles written in the elements' modules
 * (src/components/*.ts) are read; a literal length or time (px, rem, s, ms, outside a var() fallback) is allowed only
 * by a rule of ALLOWED below, each with its reason. `em` (relative to the element's own text), `%`, viewport units
 * and 0 are not literals of the theme.
 */
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { withoutComments } from '../../../../tools/css-rules';

const ROOT = join(import.meta.dir, '../..');
const cssFiles = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? cssFiles(join(dir, e.name)) : e.name.endsWith('.css') ? [join(dir, e.name)] : []);

/** Each source as CSS text, with the line each part of it starts on. */
const sources: { file: string; css: string; line: number }[] = [
  ...cssFiles(join(ROOT, 'css/src')).sort().map((f) => ({ file: relative(ROOT, f), css: readFileSync(f, 'utf8'), line: 1 })),
  ...readdirSync(join(ROOT, 'src/components')).filter((f) => f.endsWith('.ts')).sort().flatMap((f) => {
    const text = readFileSync(join(ROOT, 'src/components', f), 'utf8');
    const file = `src/components/${f}`;
    // The element's own css`…` blocks, and style="…" attributes of the markup it draws.
    const blocks = [...text.matchAll(/css`([^`]*)`/g), ...text.matchAll(/style="([^"]*)"/g)];
    return blocks.map((m) => ({ file, css: m[1] ?? '', line: text.slice(0, m.index).split('\n').length }));
  }),
];

const GROUPS = {
  corner: /^border(?:-(?:start|end)-(?:start|end)|-(?:top|bottom)-(?:left|right))?-radius$/,
  border: /^border(?:-(?:top|right|bottom|left|block|inline)(?:-start|-end)?)?(?:-width)?$/,
  type: /^font-size$/,
  focus: /^outline(?:-width|-offset)?$/,
  shadow: /^box-shadow$/,
  motion: /^(?:transition|animation)(?:-duration|-delay)?$/,
  height: /^(?:min-)?block-size$/,
  space: /^(?:padding(?:-(?:top|right|bottom|left|block|inline)(?:-start|-end)?)?|gap|row-gap|column-gap)$/,
} as const;
type Group = keyof typeof GROUPS;

interface Decl { where: string; group: Group; property: string; value: string; bare: string }
const declarations: Decl[] = sources.flatMap(({ file, css, line }) => {
  const text = withoutComments(css, true);
  return [...text.matchAll(/(?<![\w-])([a-z-]+)\s*:\s*([^;{}]+)/g)].flatMap((m) => {
    const property = m[1] ?? '';
    const group = (Object.keys(GROUPS) as Group[]).find((g) => GROUPS[g].test(property));
    if (!group) return [];
    const value = (m[2] ?? '').trim();
    // A var() stands for a token (its fallback is what applies without the theme, and is the token's default).
    let bare = value;
    while (/var\([^()]*(?:\([^()]*\))*[^()]*\)/.test(bare)) bare = bare.replace(/var\([^()]*(?:\([^()]*\))*[^()]*\)/g, ' ');
    return [{ where: `${file}:${line + text.slice(0, m.index).split('\n').length - 1}`, group, property, value, bare }];
  });
});

/** The literal lengths and times of a value outside var(): `2px`, `.5rem`, `2.4s` (never 0). */
const literals = (bare: string) => [...bare.matchAll(/(?<![\w.-])(-?\d*\.?\d+)(px|rem|ms|s)\b/g)].filter((m) => Number(m[1]) !== 0).map((m) => m[0]);

/** What may be written as a literal, per group, each for its reason. */
const ALLOWED: Record<Group, { reason: string; ok: (d: Decl) => boolean }[]> = {
  corner: [
    { reason: 'a circle (a radio dot, a round avatar, a status dot, a spinner, the colour picker\'s thumb)', ok: (d) => d.bare.trim() === '50%' },
    { reason: 'a hairline mark (a bar, a caret or a grip 1 to 3 px wide) rounds by a pixel or two at any corner setting', ok: (d) => /^(?:1px|2px)$/.test(d.bare.trim()) },
    { reason: 'a banner has the corners of a surface where it is narrower than the screen, and none across it', ok: (d) => d.value === 'var(--_straight, clamp(0px, (100vw - 100% - var(--pm-space-6)) * 999, var(--pm-radius-surface)))' },
    { reason: 'a box to tick has the corner of a chip, and at most this share of its side, or it would look like a radio', ok: (d) => d.value === 'min(var(--pm-radius-chip), 30%)' },
  ],
  border: [],
  type: [
    { reason: 'a field\'s text is at least 16 px: iOS zooms into a field with smaller text', ok: (d) => /^max\(1rem,/.test(d.value) },
  ],
  focus: [
    { reason: 'forced colours: the system draws the ring in its own colour and width', ok: (d) => /\b(?:Highlight|CanvasText|ButtonText)\b/.test(d.value) },
  ],
  shadow: [
    { reason: 'a hairline groove (a 1 px line of light or shade beside a divider, offset and not blurred)', ok: (d) => /^(?:inset )?-?(?:0|1px) -?(?:0|1px)(?: 0)? *$/.test(d.bare.trim()) },
    { reason: 'forced colours: a system colour outline', ok: (d) => /\b(?:Highlight|CanvasText)\b/.test(d.value) },
  ],
  motion: [],
  height: [
    { reason: 'the smallest target WCAG allows (24 px), raised to the touch target where the pointer is coarse', ok: (d) => /^max\(24px, var\(--pm-touch-min/.test(d.value) },
  ],
  space: [],
};

/** A control's height: between the smallest control (1.5rem) and the largest (3.5rem). A mark or a panel is not one. */
const controlSized = (lit: string) => {
  const n = Number.parseFloat(lit);
  const rem = lit.endsWith('px') ? n / 16 : n;
  return rem >= 1.5 && rem <= 3.5;
};

describe('every element follows the theme', () => {
  test('found the stylesheets and the elements\' own styles', () => {
    expect(sources.filter((s) => s.file.startsWith('css/src')).length).toBeGreaterThan(90);
    expect(sources.filter((s) => s.file.startsWith('src/components')).length).toBeGreaterThan(80);
  });

  test('a corner is one role: surface, control or chip (or derived from the outer one inside it)', () => {
    // The scale steps and the always-round value would keep their own shape when the theme's corners change.
    const named = declarations.filter((d) => d.group === 'corner' && /--pm-radius-(?!surface\b|control\b|chip\b)[a-z0-9-]+/.test(d.value))
      .map((d) => `${d.where}: ${d.property}: ${d.value}`);
    expect(named).toEqual([]);
  });

  for (const group of Object.keys(GROUPS) as Group[]) {
    test(`${group}: no literal outside the theme's tokens, but for the allowed ones`, () => {
      const wrong = declarations.filter((d) => d.group === group).filter((d) => {
        const own = [...literals(d.bare), ...(group === 'corner' ? d.bare.match(/\d+%/g) ?? [] : [])].filter((l) => group !== 'height' || controlSized(l));
        return own.length > 0 && !ALLOWED[group].some((a) => a.ok(d));
      }).map((d) => `${d.where}: ${d.property}: ${d.value}`);
      expect(wrong).toEqual([]);
    });
  }

  test('every allowed literal has a reason, and every rule is still used', () => {
    const unused = (Object.keys(ALLOWED) as Group[]).flatMap((g) => ALLOWED[g].filter((a) => !a.reason || !declarations.some((d) => d.group === g && a.ok(d))).map((a) => `${g}: ${a.reason}`));
    expect(unused).toEqual([]);
  });

  test('no rule keys on a written attribute a theme can also set: only on the data-* the element mirrors it to', () => {
    // An element takes theme defaults for its context props (tone, surface, radius, density, motion, elevation) and
    // for its `themed` list; it mirrors what it is to data-<prop> on its host. A rule on the written attribute draws
    // the attribute and not the same value from the theme (tabs drew three marks: pills from the theme, the
    // underline's rule on [variant="pills"] not matching).
    // What each element takes from the theme, as the generated config type lists it (tools/manifest.ts).
    const defaults = readFileSync(join(ROOT, 'src/theme/component-defaults.ts'), 'utf8');
    const themedOf = new Map([...defaults.matchAll(/\/\*\* <(pm-[a-z-]+)> \*\/\n\s*'[a-z-]+'\?: \{([^\n]*)\} \| undefined;/g)]
      .map((m) => [m[1] ?? '', [...(m[2] ?? '').matchAll(/(\w+)\?:/g)].map((p) => p[1] ?? '')]));
    const context = ['tone', 'surface', 'radius', 'density', 'motion', 'elevation'];
    const wrong: string[] = [];
    for (const { file, css, line } of sources) {
      const text = withoutComments(css, true);
      const own = file.startsWith('src/components/') ? themedOf.get(`pm-${file.slice('src/components/'.length, -3)}`) : undefined;
      expect(themedOf.size).toBeGreaterThan(90);
      for (const m of text.matchAll(/(pm-[a-z-]+)((?:\[[^\]]*\])*)\[(variant|size|tone|surface|radius|density|motion|elevation)(?:[~|^$*]?=[^\]]*)?\]|:host\(\[(variant|size|tone|surface|radius|density|motion|elevation)/g)) {
        const tag = m[1];
        const attr = m[3] ?? m[4] ?? '';
        const props = tag ? themedOf.get(tag) : own;
        if (!props || !(context.includes(attr) || props.includes(attr))) continue;
        // Before an element is defined only what is written is known: reset.css keeps its room until then.
        if (/:not\(:defined\)/.test(text.slice(m.index, text.indexOf('{', m.index)))) continue;
        wrong.push(`${file}:${line + text.slice(0, m.index).split('\n').length - 1}: ${m[0]}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});


/**
 * Where you are is marked the theme's one way (theme/current.ts): a rule that draws the current item of a navigation
 * (`aria-current`) takes its colours and mark from the `--pm-current-*` tokens, but the elements below, each for its
 * reason.
 */
const CURRENT_EXEMPT: { where: RegExp; reason: string }[] = [
  { where: /breadcrumb/, reason: 'a breadcrumb names the page you are on as its last step, in text: it is not one of a list to choose from' },
  { where: /pagination/, reason: 'a page number is a button of a row of them: the one you are on is the pressed (solid) button' },
  { where: /calendar|pickers|scheduler/, reason: 'today in a calendar is a date, not a place: it is ringed, and the chosen date filled' },
  { where: /carousel/, reason: 'a carousel\'s dot is a position, drawn longer in the mark colour' },
  { where: /data-current="accent"/, reason: 'a site bar\'s data-current="accent" is the choice of the accent\'s text for its current link, over the mark' },
  { where: /pm-combobox:not\(:has\(/, reason: 'a combobox of links without a current one is an empty field before its script: nothing in it is marked' },
];
/** Each rule's selector and its block (with what is nested in it), for selectors naming aria-current. */
const currentRules = sources.flatMap(({ file, css, line }) => {
  const text = withoutComments(css, true);
  const found: { where: string; selector: string; block: string }[] = [];
  for (const m of text.matchAll(/([^{};]*aria-current[^{};]*)\{/g)) {
    let depth = 1; let i = (m.index ?? 0) + m[0].length;
    for (; i < text.length && depth; i++) depth += text[i] === '{' ? 1 : text[i] === '}' ? -1 : 0;
    found.push({ where: `${file}:${line + text.slice(0, m.index).split('\n').length - 1}`, selector: (m[1] ?? '').trim(), block: text.slice((m.index ?? 0) + m[0].length, i - 1) });
  }
  return found;
});

describe('where you are is marked the theme\'s way', () => {
  test('every rule for a current item uses the --pm-current-* tokens, or its element is exempt for a reason', () => {
    const off = currentRules.filter((r) => !CURRENT_EXEMPT.some((e) => e.where.test(`${r.where} ${r.selector}`))
      // Hiding a mark (the defined element draws its own), or the aria-current="false" a rule excludes, draws nothing.
      && !/^\s*(?:background-color:\s*transparent;\s*)?(?:box-shadow:\s*none;\s*)?(?:&::before\s*\{\s*display:\s*none;?\s*\}\s*)?$/.test(r.block)
      // How heavy its words are is no mark: the recipe above it draws that.
      && !/^\s*font-weight:[^;]*;?\s*$/.test(r.block)
      && !/--pm-current-/.test(r.block) && !/:not\(\[aria-current\]|aria-current="false"\]\)?\s*$/.test(r.selector)
      && !/forced-colors|Highlight/.test(r.block));
    expect(off.map((r) => `${r.where}: ${r.selector.slice(0, 120)}`)).toEqual([]);
  });
  test('every exemption still has a rule it exempts', () => {
    expect(CURRENT_EXEMPT.filter((e) => !currentRules.some((r) => e.where.test(`${r.where} ${r.selector}`))).map((e) => e.reason)).toEqual([]);
  });
});
