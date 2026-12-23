/**
 * The surface contract, checked without a browser: every surface defines every token (the types say so too), and
 * no component paints around them. A fixed background colour or shadow in a component is what makes it look the
 * same on every surface, so it is an error here, not something to find by looking.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { joiner } from '../../../../tools/css-joined';
import { withoutComments } from '../../../../tools/css-rules';
import { SURFACES, SURFACE_TOKENS, type SurfaceToken, buildThemeCss, surfaceTokens } from '../../src/theme';

const ROOT = join(import.meta.dir, '../../../..');
const CSS = join(ROOT, 'packages/elements/css/src');
const ELEMENTS = join(ROOT, 'packages/elements/src');
const SITE = join(ROOT, 'apps/site/src');
const TOKENS = Object.keys(SURFACE_TOKENS) as SurfaceToken[];

/** The body of the rule (or at-rule) that starts with `start`, up to its own closing brace. */
function block(css: string, start: string): string {
  const from = css.indexOf(start);
  if (from < 0) return '';
  let depth = 0;
  for (let i = from + start.length - 1; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(from + start.length, i);
  }
  return '';
}

const COMPONENTS = join(CSS, 'components');
// A component sheet as it ships: with what the joined recipes of recipes.css write into its rules.
const joined = joiner(CSS, readdirSync(COMPONENTS).filter((f) => f.endsWith('.css')));
const text = (file: string) => {
  const css = readFileSync(file, 'utf8');
  return file.startsWith(`${COMPONENTS}/`) ? joined(file.slice(COMPONENTS.length + 1, -4), css) : css;
};
const load = (files: string[]) => files.map((file) => ({ file: file.slice(ROOT.length + 1), text: text(file) }));
/** Every stylesheet and every component file (components carry a little CSS of their own). */
const sources = load([
  ...readdirSync(CSS).filter((f) => f.endsWith('.css')).map((f) => join(CSS, f)),
  ...readdirSync(join(CSS, 'components')).map((f) => join(CSS, 'components', f)),
  // Of theme/ only the tones: it is where the surfaces themselves are defined (SURFACE_TOKENS), out of the tokens this checks.
  ...(readdirSync(ELEMENTS, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts') && !f.startsWith('styles/') && (!f.startsWith('theme/') || f === 'theme/tone.ts')).map((f) => join(ELEMENTS, f)),
]);
/** The docs site's own styles: it has a surface switch, so its header, drawers and pages follow the rule too. */
const site = load((readdirSync(SITE, { recursive: true }) as string[]).filter((f) => /\.css$/.test(f)).map((f) => join(SITE, f)));

describe('surface contract', () => {
  test('every surface defines every token, and nothing else', () => {
    for (const s of SURFACES) expect(Object.keys(surfaceTokens[s]).sort(), s).toEqual([...TOKENS].sort());
    for (const s of SURFACES) for (const t of TOKENS) expect(surfaceTokens[s][t].trim(), `${s} ${t}`).not.toBe('');
    for (const t of TOKENS) expect(SURFACE_TOKENS[t].length, t).toBeGreaterThan(10);
  });

  test('a surface in the config gives what `data-surface` gives, also where the palette has a value for the name', () => {
    /** What each custom property of a rule ends up as: its last declaration counts. */
    const values = (body: string) => new Map([...body.matchAll(/(--pm-[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]] as const));
    for (const surface of SURFACES) {
      const css = buildThemeCss({ seed: '#7c5cff', surface });
      const root = values(block(css, ':root {'));
      const attribute = values(block(css, `[data-surface="${surface}"] :where([data-theme]:not([data-surface])) {`));
      expect(attribute.size, surface).toBeGreaterThan(TOKENS.length);
      for (const [name, value] of attribute) expect(`${name}: ${root.get(name)}`, surface).toBe(`${name}: ${value}`);
    }
  });

  test('a theme writes them on the root, on every named theme and for every data-surface', () => {
    const css = buildThemeCss({ seed: '#7c5cff', surface: 'glass', themes: { other: { seed: '#0ea5e9' } } });
    for (const start of [':root {', '[data-theme="other"] {', ...SURFACES.map((s) => `[data-surface="${s}"] :where([data-theme]:not([data-surface])) {`)]) {
      const body = block(css, start);
      expect(body, start).not.toBe('');
      // The block is one rule, not the rest of the sheet.
      expect(body, start).not.toContain('{');
      for (const t of TOKENS) expect(body, `${start} --pm-${t}`).toContain(`--pm-${t}:`);
    }
  });

  test('named themes on the same surface share the formulas but keep their own palettes', () => {
    const css = buildThemeCss({ seed: '#7c5cff', surface: 'glass', themes: {
      forest: { seed: '#16a34a' }, ink: { seed: '#64748b', surface: 'flat' },
      sea: { seed: '#0ea5e9', surface: 'glass', scheme: 'dark' },
    } }, { includeSurfaces: false });
    const combined = block(css, '[data-theme="forest"], :root[data-theme="forest"], [data-theme="sea"], :root[data-theme="sea"] {');
    expect(combined).toContain('--pm-surface: glass;');
    expect(combined).not.toContain('--pm-shadow-ink:');
    expect(block(css, '[data-theme="ink"] {')).toContain('--pm-surface: flat;');
    for (const name of ['forest', 'sea']) {
      const own = block(css, `[data-theme="${name}"] {`);
      expect(own).toContain('--pm-shadow-ink:');
      for (const token of TOKENS) {
        expect(own).not.toContain(`--pm-${token}:`);
        expect(combined).toContain(`--pm-${token}:`);
      }
    }
  });

  test('a named theme follows the surface around it, unless it names its own', () => {
    const css = buildThemeCss({ seed: '#7c5cff', themes: { plain: { seed: '#0ea5e9' }, glassy: { seed: '#0ea5e9', surface: 'glass' } } });
    // Inside data-surface="neumorphic" the plain theme is drawn neumorphic; the theme that chose glass stays glass.
    expect(css).toContain('[data-surface="neumorphic"] :where([data-theme]:not([data-surface], [data-theme="glassy"])) {');
    expect(block(css, '[data-theme="glassy"] {')).toContain('--pm-surface: glass;');
    expect(block(css, '[data-theme="plain"] {')).toContain('--pm-surface: flat;');
  });

  test('what people ask their system for wins wherever a surface or a theme is declared', () => {
    const css = buildThemeCss({ seed: '#7c5cff', themes: { other: { seed: '#0ea5e9' } } });
    const fallbacks = css.slice(css.indexOf('@supports not (backdrop-filter'));
    // One selector for all three, stronger than every surface and theme selector before it.
    expect(fallbacks.match(/:is\(:root, \[data-surface\], \[data-theme\]\):not\(#_\) \{/g)?.length).toBe(3);
    const calm = block(fallbacks, '@media (prefers-reduced-transparency: reduce) {');
    // Every backdrop a container or a floating layer can have is switched off.
    for (const t of TOKENS.filter((t) => t.endsWith('backdrop') && t !== 'sf-region-backdrop')) expect(calm, t).toContain(`--pm-${t}: none`);
  });

  test('components read only tokens the contract has, and every token is read', () => {
    const read = new Set<string>();
    for (const { file, text } of sources) {
      for (const [, name] of text.matchAll(/var\(--pm-(sf-[a-z0-9-]+)/g)) {
        expect(TOKENS as string[], `${file} reads --pm-${name}`).toContain(name!);
        read.add(name!);
      }
    }
    expect(TOKENS.filter((t) => !read.has(t))).toEqual([]);
  });

  test('no component paints a fixed neutral background or shadow', () => {
    // `--pm-color-bg-inverse` is not on this list: a tooltip is the inverse colour on every surface.
    const fixed = /var\(--pm-color-bg-(canvas|surface|raised|subtle|muted|hover|active)\b|var\(--pm-color-neutral-soft\b|var\(--pm-elevation-\d/;
    const found: string[] = [];
    for (const { file, text } of [...sources, ...site]) {
      // base.css names the canvas as the fallback of the page.
      text.split('\n').forEach((line, n) => {
        if (!fixed.test(line) || line.includes('surface: fixed')) return;
        if (file.endsWith('base.css') && line.includes('var(--pm-sf-page, var(--pm-color-bg-canvas))')) return;
        found.push(`${file}:${n + 1}: ${line.trim().slice(0, 140)}`);
      });
    }
    // Use the role the box plays (SURFACE_TOKENS in packages/elements/src/theme/surfaces.ts). If it really is the same on
    // every surface, say why on the same line: /* surface: fixed, <reason> */
    expect(found).toEqual([]);
  });

  test('the site paints no background, line or shadow with a fixed colour', () => {
    // The site has a surface switch and a surface of its own by default, so its chrome follows the rule as well,
    // and further than components do: lines too. A bar is a region, a panel a container or a float, code and
    // stages are wells, buttons and chips are raised pieces, and a line is
    // `var(--pm-border-width, 1px) solid var(--pm-sf-border)` (`--pm-sf-control-border` where it must be 3:1).
    const fixed = /var\(--pm-(?:color-bg-[a-z]+|color-border(?:-[a-z]+)?|color-neutral-soft|elevation-\d)\b/;
    const paints = /^(?:background|border|box-shadow|outline|column-rule|fill|stroke)/;
    const found: string[] = [];
    const kept: string[] = [];
    for (const { file, text } of site) {
      for (const { n, line } of styleLines(file, text)) {
        for (const [, property, value] of line.matchAll(/([a-z-]+)\s*:\s*([^;{}]+)/g)) {
          if (!paints.test(property!) || !fixed.test(value!)) continue;
          // The same on every surface, and the line says why: /* surface: fixed, <reason> */
          if (/surface: fixed, \S/.test(line)) kept.push(file);
          else found.push(`${file}:${n}: ${property}: ${value!.trim().slice(0, 110)}`);
        }
      }
    }
    expect(found).toEqual([]);
    // The exceptions, so a new one is a decision and not a habit: the bezel of the phone a preview is shown in is
    // a picture of a device, with a device's shadow.
    expect([...new Set(kept)]).toEqual(['apps/site/src/lib/components/DeviceFrame.css']);
  });

  test('a surface token never falls back to a fixed colour', () => {
    const found: string[] = [];
    for (const { file, text } of [...sources, ...site]) {
      for (const m of text.matchAll(/var\(--pm-sf-[a-z0-9-]+,\s*([^)]+)/g)) {
        if (file.endsWith('base.css')) continue;
        // Another custom property (a piece's own value, as with sf-joined-shadow) is fine; a colour written out is not.
        if (!/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\(|\b(?:white|black|transparent|gr[ae]y)\b/i.test(m[1]!)) continue;
        found.push(`${file}: ${m[0]}`);
      }
    }
    expect(found).toEqual([]);
  });

  test('a recessed track is drawn with its shadow', () => {
    // On neumorphic the well is the colour of the page and on outline it is transparent: the shadow is the track.
    const found: string[] = [];
    for (const { file, text } of [...sources, ...site]) {
      for (const rule of rules(text)) {
        if (/background(-color)?:[^;]*var\(--pm-sf-well\)/.test(rule) && !rule.includes('var(--pm-sf-well-shadow)')) found.push(`${file}: ${rule.trim().slice(0, 120)}`);
      }
    }
    // A fill that is not a track (a chip, a bubble, a count) is --pm-sf-neutral.
    expect(found).toEqual([]);
  });

  test('a piece the surface shadows is outlined by the surface too', () => {
    // A container, raised piece or floating layer that takes its shadow from the surface but keeps the fixed hairline
    // looks wrong on outline (whose line is strong) and on glass (whose edge is light): the line is `--pm-sf-border`.
    const shadowed = /box-shadow:[^;]*var\(--pm-sf-(?:shadow|raise|float-shadow|region-shadow)\)/;
    const found: string[] = [];
    for (const { file, text } of [...sources, ...site]) {
      for (const rule of ownRules(text)) {
        if (shadowed.test(rule) && /(?:^|[\s;])border:[^;]*var\(--pm-color-border\)/.test(rule)) found.push(`${file}: ${rule.trim().replace(/\s+/g, ' ').slice(0, 120)}`);
      }
    }
    expect(found).toEqual([]);
  });

  test('a native select inside an element draws no box of its own', () => {
    // WebKit draws a native select's own box and leaves out box-shadow, so the surface never reaches it: every
    // select an element renders resets `appearance` (and draws the chevron itself, see .pm-select).
    const css = sources.filter((s) => s.file.endsWith('.css')).map((s) => s.text).join('\n');
    const found: string[] = [];
    for (const { file, text } of sources) {
      if (!file.endsWith('.ts')) continue;
      for (const [, classes] of text.matchAll(/<select[^>]*\sclass="([^"]+)"/g)) {
        const own = classes!.split(/\s+/).some((c) => c === 'pm-select'
          || ownRules(css).some((r, i, all) => r.includes('appearance: none') && selectorsOf(css).get(i)?.includes(`.${c}`)));
        if (!own) found.push(`${file}: <select class="${classes}">`);
      }
    }
    expect(found).toEqual([]);
  });

  test('the prefixed backdrop-filter is written before the standard one', () => {
    // Vite 8's CSS minifier (LightningCSS) keeps only the last of the two when their value is a var(): the standard
    // property must be that last one, or Chrome and Firefox lose every blur of the glass surface.
    const found: string[] = [];
    for (const { file, text } of [...sources, ...site]) {
      for (const rule of ownRules(text)) {
        const std = rule.search(/(?<!-webkit-)backdrop-filter\s*:/);
        const pre = rule.search(/-webkit-backdrop-filter\s*:/);
        if (std >= 0 && pre > std) found.push(`${file}: ${rule.trim().replace(/\s+/g, ' ').slice(0, 100)}`);
      }
    }
    expect(found).toEqual([]);
  });

  test('hover styles only where a pointer really hovers', () => {
    // On a touch screen :hover sticks to whatever was tapped last (a tab stays lit after the next one is chosen).
    // So a hover-only style sits in @media (hover: hover). A selector that pairs :hover with focus, an open menu or a
    // drag shows a control that a tap should reveal too, and stays as it is.
    const both = /focus-visible|focus-within|data-dragging|aria-expanded|data-paused|data-pause/;
    const found: string[] = [];
    for (const { file, text } of sources) {
      if (file.endsWith('.ts')) {
        for (const line of text.split('\n')) {
          if (/:hover/.test(line) && !/matches\(/.test(line) && !/@media \(hover: hover\)/.test(line) && !both.test(line)) found.push(`${file}: ${line.trim().slice(0, 100)}`);
        }
        continue;
      }
      // The blocks a :hover is inside: one of them is the guard, or its own selector names another state.
      const css = withoutComments(text, true);
      const open: string[] = [];
      let from = 0;
      for (let i = 0; i < css.length; i++) {
        const c = css[i];
        if (c === '{') { open.push(css.slice(from, i).trim()); from = i + 1; }
        else if (c === '}') { open.pop(); from = i + 1; }
        else if (c === ';') from = i + 1;
        else if (css.startsWith(':hover', i)) {
          const selector = css.slice(from, css.indexOf('{', i));
          if (!open.some((b) => b.startsWith('@media (hover: hover)')) && !both.test(selector)) found.push(`${file}: ${selector.trim().replace(/\s+/g, ' ').slice(0, 100)}`);
        }
      }
    }
    expect(found).toEqual([]);
  });

  test('what is under the pointer rises on neumorphic', () => {
    // A hovered or highlighted row, option or button is drawn with the hover fill and --pm-sf-hover-shadow, so on
    // neumorphic it rises like a piece (and nothing changes on the other surfaces, where the token is `none`).
    // A rule whose element already has a shadow of its own (a field-like button, a choice card) keeps that one. An
    // accordion heading is a row joined to the rows beside it, edge to edge in a rounded box: it has no corners of its
    // own to rise with, so its fill alone marks the hover (as a table row's does).
    const flatRow = (file: string, selector: string) => file.endsWith('accordion.css') && /&:hover\b/.test(selector);
    const found: string[] = [];
    for (const { file, text } of [...sources, ...site]) {
      for (const { selector, body } of parseRules(text)) {
        if (/background(?:-color)?:\s*var\(--pm-sf-hover\)/.test(body) && !/box-shadow:/.test(body) && !flatRow(file, selector)) found.push(`${file}: ${body.trim().replace(/\s+/g, ' ').slice(0, 100)}`);
      }
    }
    expect(found).toEqual([]);
  });

  test('a shadow that can be `none` is never one of several', () => {
    // `box-shadow: none, 0 0 0 1px red` is not valid CSS: the whole declaration would be dropped on that surface.
    const maybeNone = TOKENS.filter((t) => SURFACES.some((s) => surfaceTokens[s][t] === 'none'));
    const found: string[] = [];
    for (const { file, text } of [...sources, ...site]) {
      for (const [declaration, value] of text.matchAll(/(?:box-shadow|backdrop-filter|background(?:-image)?):([^;{}]+)/g)) {
        const parts = topLevel(value!);
        if (parts.length < 2) continue;
        // `none` is a valid layer of a background image; in a shadow or a filter it is not.
        if (declaration!.startsWith('background')) continue;
        for (const t of maybeNone) if (parts.some((p) => p.includes(`var(--pm-${t})`))) found.push(`${file}: ${declaration!.trim().slice(0, 120)}`);
      }
    }
    expect(found).toEqual([]);
  });
});

/**
 * The lines of a site file that are styles, with their line numbers: a stylesheet whole; of a Svelte file its
 * `<style>` blocks and the `style`, `fill` and `stroke` attributes of its markup. Not its script, and not markup
 * that shows code as text (a line with a template literal).
 */
function styleLines(file: string, text: string): { n: number; line: string }[] {
  const lines = text.split('\n').map((line, i) => ({ n: i + 1, line }));
  if (!file.endsWith('.svelte')) return lines;
  const out: { n: number; line: string }[] = [];
  let inside: 'script' | 'style' | undefined;
  for (const { n, line } of lines) {
    if (!inside && /<script[\s>]/i.test(line)) inside = 'script';
    else if (!inside && /<style[\s>]/i.test(line)) inside = 'style';
    else if (inside === 'style' && !line.includes('</style>')) out.push({ n, line });
    else if (!inside && !line.includes('`')) {
      for (const [, name, value] of line.matchAll(/\s(style|fill|stroke)="([^"]*)"/g)) out.push({ n, line: name === 'style' ? value! : `${name}: ${value}` });
    }
    if (inside && line.includes(`</${inside}>`)) inside = undefined;
  }
  return out;
}

/** The innermost rules of a stylesheet (or of the CSS inside a component file): each `{ … }` without a nested one. */
function rules(text: string): string[] {
  return [...text.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]!);
}

/** A value split at its top-level commas. */
function topLevel(value: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let part = '';
  for (const c of value) {
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (c === ',' && depth === 0) { out.push(part); part = ''; } else part += c;
  }
  return [...out, part];
}

/** Every rule of a stylesheet with its own declarations only (nested rules taken out), in source order. */
function ownRules(text: string): string[] {
  return parseRules(text).map((r) => r.body);
}

/** The selector of each rule `ownRules` returns, by index. */
function selectorsOf(text: string): Map<number, string> {
  return new Map(parseRules(text).map((r, i) => [i, r.selector]));
}

const parsed = new Map<string, { selector: string; body: string }[]>();
function parseRules(text: string): { selector: string; body: string }[] {
  const cached = parsed.get(text);
  if (cached) return cached;
  const out: { selector: string; body: string }[] = [];
  const stack: { selector: string; body: string; index: number }[] = [];
  let pending = '';
  for (const c of text) {
    if (c === '{') {
      // The text since the last `;`, `{` or `}` is this rule's selector.
      const selector = pending.slice(Math.max(pending.lastIndexOf(';'), -1) + 1).trim();
      if (stack.length) stack[stack.length - 1]!.body += pending.slice(0, pending.length - selector.length);
      out.push({ selector, body: '' });
      stack.push({ selector, body: '', index: out.length - 1 });
      pending = '';
    } else if (c === '}') {
      const top = stack.pop();
      if (top) out[top.index]!.body = top.body + pending;
      pending = '';
    } else pending += c;
  }
  parsed.set(text, out);
  return out;
}
