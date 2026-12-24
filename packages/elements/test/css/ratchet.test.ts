/**
 * The foundation's rules for component CSS, each as a check (AGENTS.md, "Foundation"). Counts that stand for work
 * still to do may only fall: a lower count means lowering the number here, a higher one fails.
 */
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import recorded from './raw-lengths.json' with { type: 'json' };
import { PARAMS } from '../../src/theme/params';
import { styleRules, withoutComments } from '../../../../tools/css-rules';

const dir = join(import.meta.dir, '../../css/src/components');
/** Transitions still written out by hand rather than named in the motion vocabulary. Only lower it. */
const HAND_TRANSITIONS = 38;
const strip = (css: string) => withoutComments(css, true);
const files = readdirSync(dir).filter((f) => f.endsWith('.css')).sort().map((f) => {
  const raw = readFileSync(join(dir, f), 'utf8');
  return { f, raw, css: strip(raw) };
});
const lines = files.flatMap(({ f, raw, css }) => css.split('\n').map((line, i) => ({ where: `${f}:${i + 1}`, line, raw: raw.split('\n')[i] ?? '' })));
const decls = (property: string) => lines.flatMap(({ where, line, raw }) =>
  [...line.matchAll(new RegExp(`(?:^|[;{\\s])${property}:\\s*([^;{}]+)`, 'g'))].map((m) => ({ where, value: (m[1] ?? '').trim(), raw })));

describe('component CSS follows the foundation', () => {
  test('the focus ring is declared only in recipes.css', () => {
    // An outline for focus, or one in the ring's colour, in a component sheet is a copy of the recipe.
    // A selection outline that gives way to the ring (`:not(:focus-visible)`) is not a ring.
    const copies = lines.filter(({ line }) => {
      const own = line.replace(/:not\(:focus(?:-visible|-within)?\)/g, '');
      return /outline/.test(own) && (/:focus/.test(own) || /--pm-(?:color-)?ring/.test(own));
    }).map((l) => l.where);
    expect(copies).toEqual([]);
  });

  test('a control that is off is dimmed only by recipes.css', () => {
    // `cursor: not-allowed` with an opacity of its own is a copy of the "Off" recipe. A day struck through or a part
    // that keeps its look (a slider thumb, a list row that only stops the pointer) is not.
    const copies = lines.filter(({ line }) => /cursor:\s*not-allowed/.test(line) && /opacity:/.test(line)).map((l) => l.where);
    expect(copies).toEqual([]);
  });

  // A corner is a role (surface, control, chip, pill, full) or one of these, each for its reason.
  const CORNERS: Record<string, string> = {
    '0': 'no corner (a seam between joined parts, a full-bleed part)',
    '50%': 'a circle (an avatar, a dot, a radio)',
    inherit: 'the corner of the box it fills',
    '999px': 'a round end that stays round at any corner setting (a thumb, a track, a dot)',
    '1px': 'the corner of a mark a few pixels wide (a bar, a caret)',
    '2px': 'the corner of a small mark (a swatch, a highlight, a grip)',
  };
  test('a corner is a role token, or an allowed value with its reason', () => {
    // Every scale step it names is a role, and every value outside var() is an allowed corner. A part's own
    // property (`var(--pm-zoom-radius, var(--pm-radius-surface))`) is fine when it falls back to one.
    const ok = (value: string) => {
      const steps = [...value.matchAll(/--pm-radius-([a-z0-9-]+)/g)].map((m) => m[1]);
      if (steps.some((r) => !['surface', 'control', 'chip', 'pill', 'full'].includes(r ?? ''))) return false;
      if (/^(?:max|min|calc|clamp)\(/.test(value) || /var\(--_/.test(value)) return true;
      let bare = value;
      while (/var\([^()]*\)/.test(bare)) bare = bare.replace(/var\(([^(),]*)(?:,\s*([^()]*))?\)/g, (_m, _n, fb) => fb ?? ' ');
      return bare.split(/[\s/]+/).filter(Boolean).every((v) => v in CORNERS);
    };
    const wrong = decls('border-radius').filter(({ value, raw }) => !ok(value) && !/\/\* radius: /.test(raw))
      .map(({ where, value }) => `${where}: ${value}`);
    expect(wrong).toEqual([]);
  });

  test('a transition takes its times from the duration tokens', () => {
    // A number of seconds is allowed only as a fallback inside var() or as 0 (a discrete change at once).
    const bare = (v: string) => v.replace(/var\([^()]*(?:\([^()]*\))*[^()]*\)/g, ' ');
    const raw = [...decls('transition'), ...decls('transition-duration'), ...decls('transition-delay')]
      .filter(({ value }) => /(?:^|[\s,(])(?!0m?s\b)[0-9]*\.?[0-9]+m?s\b/.test(bare(value))).map(({ where, value }) => `${where}: ${value}`);
    expect(raw).toEqual([]);
  });

  test('a loop names its period (a cycle, not a motion), anything else animates from the vocabulary', () => {
    // A scroll-driven one (`linear both` on a view or scroll timeline) has no time at all.
    const scrolled = new Set(files.filter(({ css }) => /animation-timeline:/.test(css)).map(({ f }) => f));
    const own = decls('animation').filter(({ where, value }) => !/infinite|^none$|var\(--pm-|var\(--_t-/.test(value)
      && !(/ linear both$/.test(value) && scrolled.has(where.slice(0, where.indexOf(':'))))).map(({ where, value }) => `${where}: ${value}`);
    expect(own).toEqual([]);
  });

  test('transitions written out by hand (property by property, with duration and easing tokens) may only become fewer', () => {
    const vocabulary = /^(?:none|var\(--pm-transition-|var\(--_t-)/;
    const own = decls('transition').filter(({ value }) => !vocabulary.test(value));
    expect(own.length).toBeLessThanOrEqual(HAND_TRANSITIONS);
  });

  /** What still answers the mouse in a sheet of its own, and why it is none of the recipes. It may only get shorter. */
  const HOVER: Record<string, string> = {
    'button.css --_bg': 'the fills of a button are those of its variant', 'table.css --_row': 'the row paints its cells, and not while the rows scroll',
    'card.css box-shadow': 'a card that is pressed lifts', 'data-table.css box-shadow': 'a cell that can be edited shows the field it becomes',
    'data-table.css background': 'the handle of a column is a thin line', 'splitter.css background': 'the bar of a splitter is a thin line',
    'data-table.css opacity': 'the button is there under the mouse only', 'inline-edit.ts opacity': 'the pencil is there under the mouse only',
    'site.css border-inline-start-color': 'the line beside a point of the page', 'steps.css text-decoration': 'the words of a step belong to the button over its number', 'notification-center.css outline': 'forced colours show no fill',
  };
  test('how a part answers the mouse is decided in recipes.css', () => {
    // A sheet that wrote its own fill, text colour, line or shadow for `:hover` is how twenty of them came to differ.
    const LOOK = /^(?:background(?:-color|-image)?|color|border(?:-[a-z-]+)?|box-shadow|outline(?:-color)?|text-decoration(?:-[a-z]+)?|opacity|scale|filter|--_(?:bg|row))$/;
    const own = new Set<string>();
    const read = (file: string, css: string) => {
      for (const { selector, properties } of styleRules(css)) if (selector.includes(':hover')) for (const p of properties) if (LOOK.test(p)) own.add(`${file} ${p}`);
    };
    for (const { f, raw } of files) read(f, raw);
    const elements = join(import.meta.dir, '../../src/components');
    for (const f of readdirSync(elements).filter((f) => f.endsWith('.ts'))) for (const [, css = ''] of readFileSync(join(elements, f), 'utf8').matchAll(/css`([^`]*)`/g)) read(f, css.replace(/\$\{[^}]*\}/g, ''));
    expect([...own].sort()).toEqual(Object.keys(HOVER).sort());
  });

  // What a state is, not a setting a component could undo: each with its reason.
  const STATES: Record<string, string> = {
    none: 'no shadow at elevation 0',
    '0': 'where an animation starts (a meter filling from nothing)',
    '0 0': 'no offset: the page enters where it stays',
    '1': 'no scaling: the page enters at its size',
    '-1': 'a direction flipped for right-to-left text',
  };
  // Characters that are drawn as they are, each for its reason; what stands for a thing is drawn (src/shapes.ts), as
  // no two fonts have the same cross, and some have none.
  const CHARACTERS: Record<string, string> = {
    'css/field.css *': 'the mark of a field that has to be filled in, as print has it',
    'css/stat.css ↑': 'said in a line of text, before its figure',
    'css/stat.css ↓': 'said in a line of text, before its figure',
    'css/steps.css !': 'stands where the others have a number',
    'css/toc.css ·': 'between two words of a line',
    'block-editor/toolbar.ts ⌘': 'what is written on the key',
    'components/command.ts ↑': 'what is written on the key',
    'components/command.ts ↓': 'what is written on the key',
    'components/command.ts ↵': 'what is written on the key',
    'table-core.ts ✓': 'the value of a cell, which is copied and exported as text',
    'utils/dom.ts ⌘': 'what is written on the key',
    'utils/dom.ts ⌃': 'what is written on the key',
    'utils/dom.ts ⌥': 'what is written on the key',
    'utils/dom.ts ⇧': 'what is written on the key',
    'utils/dom.ts ↵': 'what is written on the key',
  };
  test('an icon is drawn, never a letter of a font', () => {
    const src = join(import.meta.dir, '../../src');
    const found = new Set(files.flatMap(({ f, css }) => [...css.matchAll(/content:\s*["']([^"']+)["']/g)].map((m) => (m[1] ?? '').trim()).filter((c) => c && !/[\p{L}\p{N}]/u.test(c)).map((c) => `css/${f} ${c}`)));
    // In the elements: a string that is one symbol, or a symbol alone between two tags.
    const SYMBOL = '[\\u2190-\\u21ff\\u2300-\\u23ff\\u25a0-\\u27bf\\u2b00-\\u2bff\\u2039\\u203a«»×•⋮⋯ℹ]\\ufe0f?';
    const alone = new RegExp(`(['"\`])(${SYMBOL})\\1|>\\s*(${SYMBOL}|[+−–!?])\\s*<`, 'g');
    for (const f of readdirSync(src, { recursive: true, encoding: 'utf8' })) {
      if (!f.endsWith('.ts') || /^(?:styles|icons|patterns)\/|^catalog\.ts$/.test(f)) continue;
      for (const m of readFileSync(join(src, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '').matchAll(alone)) found.add(`${f} ${(m[2] ?? m[3] ?? '').trim()}`);
    }
    expect([...found].filter((c) => !CHARACTERS[c])).toEqual([]);
    // One that is drawn now leaves the list.
    expect(Object.keys(CHARACTERS).filter((c) => !found.has(c))).toEqual([]);
  });

  test('a component reads a public setting (--pm-*) and never sets one to a value of its own', () => {
    // An app sets --pm-dialog-width, --pm-check-size or --pm-listbox-max on the page or a section. A component that
    // set one on itself (`--pm-dialog-width: 36rem`) would undo that without a word: its own default goes in the
    // var() fallback, a size scales the app's value through a private property (--_dw-scale), and a context's default
    // is a private property the setting still wins over. Worked out from other tokens is not a value of its own
    // (`--pm-radius-control: max(0px, calc(var(--_box) - var(--pm-space-1)))`, a corner inside another).
    const own = lines.flatMap(({ where, line }) => [...line.matchAll(/(?:^|[;{\s])(--pm-[a-z0-9-]+):\s*([^;{}]+)/g)]
      .filter((m) => !/var\(--/.test(m[2] ?? '') && !(STATES[(m[2] ?? '').trim()] !== undefined))
      .map((m) => `${where}: ${m[1]}: ${(m[2] ?? '').trim()}`));
    expect(own).toEqual([]);
  });

  test('a parameter of the theme is read with what applies without it', () => {
    // Nothing declares a parameter (theme/params.ts). Where one has no value the browser drops the whole declaration: a
    // focus ring that is written and never drawn.
    const bare = new RegExp(`var\\((?:${PARAMS.map((p) => p.token).join('|')})\\)`);
    const found = ['css/src', 'src'].flatMap((from) => {
      const root = join(import.meta.dir, '../..', from);
      return readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(?:css|ts)$/.test(f) && !f.startsWith('styles'))
        .flatMap((f) => withoutComments(readFileSync(join(root, f), 'utf8'), true).split('\n').flatMap((line, i) => bare.test(line) ? [`${from}/${f}:${i + 1}`] : []));
    });
    expect(found).toEqual([]);
  });

  test('raw lengths may only become fewer, file by file', () => {
    const counts: Record<string, number> = recorded;
    const now = Object.fromEntries(files.map(({ f, css }) => [f, (css.match(/:\s*-?[0-9]*\.?[0-9]+(?:px|rem)\b/g) ?? []).length]));
    const more = Object.entries(now).filter(([f, n]) => n > (counts[f] ?? 0)).map(([f, n]) => `${f}: ${n} raw lengths, ${counts[f] ?? 0} allowed (use a token)`);
    const fewer = Object.entries(now).filter(([f, n]) => n < (counts[f] ?? 0)).map(([f, n]) => `${f}: ${n}, recorded ${counts[f]} (lower it in raw-lengths.json)`);
    expect(more).toEqual([]);
    expect(fewer).toEqual([]);
  });
});

/** The `pm-*` keyframes a stylesheet animates with (not the duration or easing tokens on the same line). */
const animated = (css: string): Set<string> => {
  const out = new Set<string>();
  for (const m of css.matchAll(/animation(?:-name)?:\s*([^;{}]+)/g))
    for (const t of (m[1] ?? '').matchAll(/(?<![\w-])(pm-[\w-]+)/g)) {
      const name = t[1] ?? '';
      if (!/^pm-(duration|ease|motion)/.test(name)) out.add(name);
    }
  return out;
};
const defined = (css: string): Set<string> => new Set([...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1] ?? ''));

describe('keyframes are where a sheet can reach them', () => {
  test('a component sheet animates only with keyframes it defines or motion.css (in the foundation) does', () => {
    // A sheet imported on its own that names keyframes of another sheet animates nothing: site.css's page change
    // once drew the old page and the new one at once, since its keyframes were in app.css.
    const shared = defined(files.find((x) => x.f === 'motion.css')?.css ?? '');
    const unreachable = files.flatMap(({ f, css }) => {
      const own = defined(css);
      return [...animated(css)].filter((k) => !own.has(k) && !shared.has(k)).map((k) => `${f}: ${k}`);
    });
    expect(unreachable).toEqual([]);
  });

  test("an element's shadow stylesheet module carries every keyframes it animates with", () => {
    // A shadow root does not reach the document's keyframes in every browser (tools/build-css.ts adds them).
    const styles = join(import.meta.dir, '../../src/styles');
    const missing = readdirSync(styles).filter((f) => f.endsWith('.ts')).flatMap((f) => {
      const css = readFileSync(join(styles, f), 'utf8');
      const own = defined(css);
      return [...animated(css)].filter((k) => !own.has(k)).map((k) => `${f}: ${k}`);
    });
    expect(missing).toEqual([]);
  });
});
