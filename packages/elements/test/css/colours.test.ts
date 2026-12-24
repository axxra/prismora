/** The colours of the stylesheets, read from their rules. */
import { describe, expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { styleRules, withoutComments } from '../../../../tools/css-rules';
import { TEXT_PAIRS, UI_PAIRS } from '../../src/color/index';
import { type Pair, colourRules, drawnPairs } from './drawn-pairs';

const src = join(import.meta.dir, '../../css/src');
const elements = join(import.meta.dir, '../../src/components');
const sheets = readdirSync(join(src, 'components')).filter((file) => file.endsWith('.css')).sort().map((file) => ({ file, css: readFileSync(join(src, 'components', file), 'utf8') }));
const rules = sheets.flatMap(({ file, css }) => styleRules(css).map((rule) => ({ ...rule, file })));

describe('two colours that meet', () => {
  const page = (...files: string[]) => files.map((file) => ({ file, css: readFileSync(join(src, file), 'utf8') }));
  /** What an element's script adds to its sheets (`css\`…\``). */
  const own = readdirSync(elements).filter((file) => file.endsWith('.ts')).sort()
    .map((file) => ({ file, css: [...readFileSync(join(elements, file), 'utf8').matchAll(/\bcss`([^`]*)`/g)].map(([, css = '']) => css.replace(/\$\{[^}]*\}/g, '')).join('\n') }));
  // In the order of the cascade.
  const all = [...page('reset.css', 'base.css', 'recipes.css'), ...sheets, ...page('typography.css', 'utilities.css', 'layout.css'), ...own];
  const drawn = drawnPairs(all.flatMap(({ file, css }) => colourRules(file, css)));
  const name = ([fg, bg]: readonly [string, string]) => `${fg} on ${bg}`;
  const listed = { text: new Set(TEXT_PAIRS.map(name)), ui: new Set(UI_PAIRS.map(name)) };
  const missing = (pairs: Pair[], known: (pair: Pair) => boolean) => [...new Set(pairs.filter((pair) => !known(pair)).map(({ fg, bg, where }) => `${fg} on ${bg}: ${where}`))];

  /** Pairs that need no check, each with the reason. */
  const NOT_READ: Record<string, string> = {
    '*-on-solid on bg-surface': 'the tick of a box that is not ticked: it is not drawn',
    '*-text on *-solid': 'the icon in .pm-art, on a tint of its own that holds 30 % of the solid colour: 3.6:1 or more',
  };

  test('are a pair that is checked, for each text', () => {
    expect(drawn.text.length).toBeGreaterThan(500);
    // A star or a line of a chart takes its colour from `color` too.
    expect(missing(drawn.text, ({ fg, bg }) => (/-mark$/.test(fg) ? listed.ui : listed.text).has(`${fg} on ${bg}`) || `${fg} on ${bg}` in NOT_READ)).toEqual([]);
  });
  test('are a pair that is checked, for each edge, line and ring', () => {
    expect(drawn.edge.length).toBeGreaterThan(200);
    expect(missing(drawn.edge, ({ fg, bg }) => listed.ui.has(`${fg} on ${bg}`))).toEqual([]);
  });
  // The rule for the ring names no ground: a control can stand on every one that a text stands on. Only what is pressed
  // at this moment has the ground of a pressed part, and no other control stands in it.
  test('are a pair that is checked, for the ring and a control on every ground of a text', () => {
    const grounds = [...new Set(drawn.text.map(({ bg }) => bg))].filter((bg) => !/^\*-solid|^\*-soft-active$|^bg-inverse$/.test(bg));
    expect(grounds).toContain('bg-active');
    expect(grounds.filter((bg) => !listed.ui.has(`ring on ${bg}`))).toEqual([]);
    expect(grounds.filter((bg) => !bg.startsWith('*-soft-') && !listed.ui.has(`border-strong on ${bg}`))).toEqual([]);
  });

  /** Where the theme's strong line is drawn as it is, each with what it is there: no control. */
  const PLAIN_LINES: Record<string, string> = {
    'base.css': 'a scrollbar', 'scroll-area.css': 'its scrollbar', 'kanban.css': 'its scrollbar, and a card under the pointer', 'data-table.css': 'rows that stay in view, and the total',
    'typography.css': 'the edge of a key', 'editor.css': 'the side of a quote', 'breadcrumb.css': 'the mark between two links', 'breadcrumb.ts': 'the same mark', 'chart.css': 'the zero line and the guide',
    'extras.css': 'the line to sign on, and a code that cannot be drawn', 'empty-state.css': 'a box with nothing in it', 'site.css': 'the dots of a picture of a window',
  };
  // The page shows through glass, and neumorphic draws on a darker one: a control's line is a step stronger there.
  test('take the colour that the surface has for it, for the line of a control', () => {
    expect(all.filter(({ css }) => withoutComments(css).includes('var(--pm-color-border-strong)')).map(({ file }) => file).sort()).toEqual(Object.keys(PLAIN_LINES).sort());
  });
});

describe('a label on a solid colour', () => {
  // A browser prints no backgrounds unless the person asks for them, and a white label alone is missing on paper.
  test('is printed with its ground', () => {
    const labels = rules.filter(({ declarations }) => declarations.some(({ property, value }) => property === 'color' && /-on-solid|fg-inverse/.test(value)));
    expect(labels.length).toBeGreaterThan(3);
    // A tooltip is never open on paper, and the skip link shows only while it has the focus. A box that is not ticked
    // draws no tick; ticked, it has the recipe of what is filled.
    const alone = labels.filter(({ declarations, file, selector }) => file !== 'tooltip.css' && !selector.includes('.pm-skip-link') && !/^:where\((?:\.pm-checkbox, \.pm-radio|\.pm-tree-check)\)$/.test(selector)
      && !declarations.some(({ property, value }) => property === 'print-color-adjust' && value === 'exact'));
    expect(alone.map(({ file, selector }) => `${file}: ${selector}`)).toEqual([]);
  });
});
