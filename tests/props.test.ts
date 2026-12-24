/**
 * Every documented attribute of every element, in a real browser. The manifest lists 1,500 of them; a playground or
 * a hand-written test reaches a fraction, so a property that does nothing, crashes on a value, or works as an
 * attribute and not as a property is found by a user. Here each one is set on the component's own demo and checked:
 *
 * - it has a property of the documented name, and the property holds what the attribute said;
 * - no value throws or logs an error (wrong values included: an attribute is text someone typed);
 * - setting it as a property draws exactly what setting it as an attribute drew (frameworks set properties);
 * - removing it puts the element back as it was;
 * - a context attribute (`tone`, `surface`, `radius`, `density`, `motion`, `elevation`) changes its token on the host;
 * - every other attribute changes something that can be seen: a computed style, the markup, what a native control
 *   holds, or whether a form accepts the element. One that shows nothing as the demo stands is tried again opened,
 *   emptied, filled, on a phone and in native mode.
 *
 * What still shows nothing is in `props-unseen.ts` with the reason, and a test fails when an entry there is no longer
 * true; `props-behaviour.test.ts` has a test of what each of those attributes does. A new attribute is therefore
 * either seen to work here or tested there.
 *
 * `PROPS_REPORT=<file>` writes every row as JSON, for looking into a failure; `PROPS_ONLY=pm-tabs,pm-nav` runs
 * those components alone (the whole suite takes half an hour). The preflight runs one element at a time that way
 * (only those whose code changed), each saving what it found (`PROPS_SAVE=<folder>`), and then the checks over all
 * of them from the saved files, without a browser (`PROPS_FROM=<folder>`).
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser, BrowserContext } from 'playwright-core';
import { CATALOG } from '../packages/elements/src/catalog';
import { MANIFEST } from '../packages/elements/src/manifest';
import { unseenKeys } from './props-unseen';
import { elementDefined, elementsDefined, launch, serve } from './serve';
import { SITE_BUILD } from '../tools/browser';

setDefaultTimeout(240_000);

type Attr = { name: string; property: string; type: string; values?: string[]; off?: boolean };
type Row = { tag: string; attr: string; type: string; effect: 'style' | 'dom' | 'host' | 'none'; propOk: boolean; same: boolean; restored: boolean; context?: boolean; dead: string[]; errors: string[]; note: string; via?: string };

/**
 * What an attribute needs before it can show anything: set first (`null`: removed first), taken back after.
 * `^name` is an attribute of the parent element.
 * `selected` of a tag means something only on a tag that can be selected.
 */
const NEEDS: Record<string, Record<string, string | null>> = {
  'pm-tag.selected': { selectable: '' },
  'pm-alert.dismiss-label': { dismissible: '' },
  'pm-tag.disabled': { selectable: '' },
  'pm-indicator.show-zero': { count: '0' },
  'pm-tab.show-zero': { count: '0' },
  'pm-tab.max': { count: '120' },
  'pm-tab.count-label': { count: '120' },
  'pm-nav-item.max': { count: '120' },
  'pm-nav-item.count-label': { count: '120' },
  'pm-list-item.interactive': { href: null },
  'pm-date-picker.months': { range: '' },
  'pm-date-picker.presets-label': { presets: '[{"label":"Probe text","value":"2031-03-14"}]' },
  'pm-relative-time.date-style': { format: 'datetime' },
  'pm-relative-time.time-style': { format: 'datetime' },
  'pm-relative-time.numeric': { datetime: new Date(Date.now() - 864e5).toISOString() }, // yesterday, in every time zone
  'pm-collapsible.more-label': { 'preview-size': '1rem' },
  'pm-collapsible.less-label': { 'preview-size': '1rem', open: '' },
  'pm-input.password-toggle': { type: 'password' },
  'pm-input.strength': { type: 'password', value: 'Probe text 1' },
  'pm-pagination.total': { pages: null },
  'pm-pagination.page-size': { pages: null, total: '300' },
  'pm-marquee.play-label': { paused: '' },
  'pm-app-bar.menu-label': { 'nav-toggle': '' },
  'pm-button.target': { href: '#probe' },
  'pm-app.collapsible': { collapsed: '' },
  'pm-nav-filter.count-label': { value: 'install' },
  'pm-nav-filter.empty-label': { value: 'Probe' },
  'pm-step.disabled': { '^clickable': '' },
  'pm-tree-item.checked': { '^selection': 'checkbox' },
  'pm-tree-item.indeterminate': { '^selection': 'checkbox' },
  'pm-tree-select.value': { multiple: null, values: null },
  'pm-combobox.clearable': { value: 'jp' },
  'pm-slider.locale': { max: '100000', value: '50000' },
  'pm-table.manual': { sort: '{"key":"seats","direction":"desc"}' },
  'pm-chart.values': { series: null },
  'pm-ai-response.images': { value: 'Text ![A picture](data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==)' },
  'pm-ai-response.heading-level': { value: '# Title' },
  'pm-color-picker.alpha': { inline: '' },
  'pm-color-picker.swatches': { inline: '' },
};

/**
 * Values that mean something to an attribute, where the general ones (a word, a number, an empty list) do not:
 * a column to sort by, a list of the right shape. For unsupported inputs, assert the actual fallback too.
 */
const TRY: Record<string, (string | { input: string; expected: string })[]> = {
  // A value that no option has shows an empty field, as these two are in their demos.
  'pm-select.value': ['jp'],
  'pm-combobox.value': ['jp'],
  'pm-radio-group.value': ['Probe text', 'team'],
  'pm-checkbox-group.value': ['Probe text', 'replies,billing'],
  'pm-segmented.value': ['Probe text', 'calendar'],
  'pm-toggle-group.value': ['Probe text', 'bold,italic'],
  'pm-transfer.value': ['Probe text', 'email,role'],
  'pm-slider.value': [{ input: 'Probe text', expected: '0' }, { input: '120', expected: '100' }, '65'],
  'pm-slider.marks': ['[25, 50, 75]'],
  'pm-toc.collapse': [''], // a media query: the probe text is none, so it matches nowhere; empty collapses everywhere
  'pm-cookie-consent.categories': ['[{"id":"probe","label":"Probe text","description":"Tried by the test"}]'],
  'pm-slider.locale': ['de-DE'],
  'pm-table.sort': ['{"key":"seats","direction":"desc"}'],
  'pm-chart.values': ['[4, 8, 6, 3, 9, 5]'],
  'pm-chart.min': ['4000'], // the demo's axis starts at 0, and the general numbers (up to 1,000) are rounded down to that 0
  'pm-tree.value': ['Button.ts'],
  'pm-tree-select.value': ['invoices'],
  'pm-ai-response.heading-level': ['4'],
  'pm-avatar.src': ['data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='],
  'pm-pagination.total': ['300', '40'],
  'pm-color-picker.swatches': ['["#336699", "#993366"]'],
  'pm-select.options': ['[{"value":"probe","label":"Probe text"}]'],
  'pm-date-picker.presets': ['[{"label":"Probe text","value":"2031-03-14"}]'],
};

/** Which instance in the demo an attribute is tried on, where the first one cannot show it. */
const AT: Record<string, string> = {
  'pm-nav-item.expanded': 'pm-nav-item:has(pm-nav-item)',
  'pm-fab.href': 'pm-fab:not(:has(pm-button))',
  'pm-toc.open': 'pm-toc[collapse]',
  'pm-scroll-area.arrows': 'pm-scroll-area[orientation="horizontal"]:not([when])', // a row that overflows sideways
  'pm-toc.label': 'pm-toc[collapse]',
};

const NORMALISES = new Set(['pm-button.form', 'pm-phone-input.value', 'pm-tree-select.values', 'pm-block-editor.value']); // form: an id in the markup only, as on the browser's own button; values: the 0.2.0 attribute, read as a list; the block editor's value is its document (loose text becomes a paragraph)
/** Elements that move by themselves (a clock, a spinner turning): two looks a moment apart differ whatever is set. */
const TICKING = new Set(['pm-countdown', 'pm-spinner']);
/**
 * Not back exactly as it was after the attribute is removed, for a reason that is not a fault.
 */
const KEEPS: Record<string, string> = {
  'pm-calendar.value': 'the calendar stays on the month it was showing',
  'pm-nav.auto-current': 'the page it marked stays marked: `current` belongs to the items',
  'pm-notification-center.open': 'closing the panel hands focus back to the bell it was in, which then shows its focus ring',
  'pm-tab.count': 'the badge goes, and the shadow root it was drawn in stays: an element cannot give one back',
  'pm-tree.value': 'without a value the tree leaves the selection as it is: items can carry `selected` themselves',
  'pm-zoom.min': 'a scale that a higher `min` raised stays where it is when the limit goes: the view does not zoom out on its own',
};

const api = new Map(MANIFEST.components.map((c) => [c.tag, c]));
const ONLY = process.env.PROPS_ONLY?.split(',');
/** Each element's results are saved here, one file per element, for the checks over all of them. */
const SAVE = process.env.PROPS_SAVE;
/** The checks over every element alone, from the results the elements saved here (no browser). */
const FROM = process.env.PROPS_FROM;

/** Elements that are as wide as the screen when open, by design: [tag, why]. */
const FULL_WIDTH: [string, string][] = [];
/** Elements the width check has to reach: one of each way of opening. */
const MUST_OPEN = ['pm-tree-select', 'pm-combobox', 'pm-date-picker', 'pm-menu', 'pm-menubar', 'pm-dialog', 'pm-drawer', 'pm-popover', 'pm-cascader', 'pm-color-picker', 'pm-time-picker'];
const TOP = CATALOG.filter((e) => !e.childOf).map((e) => e.tag).filter((tag) => !ONLY || ONLY.includes(tag));
const family = (top: string) => CATALOG.filter((e) => e.tag === top || e.childOf === top).map((e) => e.tag);
const unseen = unseenKeys();
// `name` means the form field only on a form control (it is the person on an avatar and the glyph on an icon).
const excused = (tag: string, attr: string) => unseen.get(`${tag}.${attr}`) ?? (attr === 'name' && !api.get(tag)?.formAssociated ? undefined : unseen.get(`*.${attr}`));

let browser: Browser;
let server: ReturnType<typeof serve>;
let desk: BrowserContext;
let phone: BrowserContext;
const rows: Row[] = [];
const probed = new Set<string>();
/** The elements the width check opened something of. */
const opened = new Set<string>();
/** What one element's run found, as `PROPS_SAVE` writes it. */
interface Saved { rows: Row[]; probed: string[]; opened: string[] }
/** Elements with no saved results in `PROPS_FROM`. */
const unsaved: string[] = [];
if (FROM) {
  for (const top of TOP) {
    const file = join(FROM, `${top}.json`);
    if (!existsSync(file)) { unsaved.push(top); continue; }
    const saved = JSON.parse(readFileSync(file, 'utf8')) as Saved;
    rows.push(...saved.rows);
    for (const tag of saved.probed) probed.add(tag);
    for (const tag of saved.opened) opened.add(tag);
  }
}

beforeAll(async () => {
  if (FROM) return;
  server = serve(SITE_BUILD);
  browser = await launch();
  desk = await browser.newContext({ viewport: { width: 1024, height: 700 }, reducedMotion: 'reduce' });
  phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => {
  if (process.env.PROPS_REPORT) await Bun.write(process.env.PROPS_REPORT, JSON.stringify(rows, null, 1));
  if (SAVE && !FROM) {
    mkdirSync(SAVE, { recursive: true });
    for (const top of TOP) {
      const mine = new Set(family(top));
      const saved: Saved = { rows: rows.filter((r) => mine.has(r.tag)), probed: [...probed].filter((t) => mine.has(t)), opened: [...opened].filter((t) => t === top) };
      writeFileSync(join(SAVE, `${top}.json`), JSON.stringify(saved));
    }
  }
  await browser?.close();
  server?.stop(true);
});

/** Runs in the page: sets every attribute of one element and reports what it did. */
/** Runs in the page: opens an element however it opens (a button that names it, a method, a property, its own state, the browser's popover). */
async function opens(el: HTMLElement & { updateComplete?: Promise<unknown> }) {
  const o = el as unknown as { open?: unknown; show?: (text?: string) => void; start?: () => void; _open?: boolean; openAt?: (x: number, y: number) => void };
  const invoker = el.id ? document.querySelector<HTMLElement>(`[popovertarget="${el.id}"]`) : null;
  try {
    if (invoker) invoker.click();
    else if (typeof o.open === 'function') (o.open as () => void)();
    else if ('open' in el) o.open = true;
    else if (typeof o.show === 'function') o.show('Probe text');
    else if (typeof o.start === 'function') o.start();
    else if ('_open' in el) o._open = true;
    else if (typeof o.openAt === 'function') o.openAt(40, 40);
    else if (el.hasAttribute('popover')) el.showPopover();
  } catch { /* opens another way */ }
  await el.updateComplete; await new Promise((r) => setTimeout(r, 120));
}

async function probe(args: { tag: string; selector?: string | undefined; parent?: string | undefined; setup: string; attrs: Attr[]; context: Record<string, string[]>; needs: Record<string, Record<string, string | null>>; tries: typeof TRY }) {
  // No transitions while probing: what is compared is where things end up. (`motion` itself is checked by its token.)
  document.documentElement.dataset.motion = 'none';
  const el = document.querySelector(args.selector ?? args.tag) as (HTMLElement & Record<string, unknown> & { updateComplete?: Promise<unknown> }) | null;
  if (!el) return null;
  // A child element shows in its parent: a radio in its group, a tab in its tabs.
  const root = (args.parent && el.closest<HTMLElement & Record<string, unknown>>(args.parent)) || el;
  // Taking the current tab away moves the selection. Restoring that tab must not select it again.
  // Assert the parent's new state, then replay the original selection before comparing the full rendering.
  const selections: Record<string, { key: string; after: string | number }> = {
    'pm-tab.disabled': { key: 'selected', after: 1 },
  };
  const setups = args.setup.split('+');
  if (setups.includes('native')) document.documentElement.setAttribute('mobile', '');
  if (setups.includes('open')) { await (window as unknown as { __opens: (el: Element) => Promise<void> }).__opens(el); }
  if (setups.includes('empty')) {
    if ('value' in el) el.value = Array.isArray(el.value) ? [] : '';
    for (const key of ['rows', 'options', 'items', 'data', 'nodes', 'events', 'messages', 'values', 'series']) if (Array.isArray(el[key])) el[key] = [];
  }
  if (setups.includes('filled') && 'value' in el && !el.value) el.value = typeof el.value === 'number' ? 3 : 'Probe text';
  const errors: string[] = [];
  const onError = (e: ErrorEvent | PromiseRejectionEvent) => errors.push(String((e as ErrorEvent).message ?? (e as PromiseRejectionEvent).reason));
  addEventListener('error', onError); addEventListener('unhandledrejection', onError);
  const consoleError = console.error; console.error = (...a: unknown[]) => { errors.push(a.map(String).join(' ')); };
  const PROPS = ['display', 'visibility', 'opacity', 'color', 'backgroundColor', 'backgroundImage', 'borderTopColor', 'borderTopWidth', 'borderTopStyle', 'borderInlineStartWidth', 'borderBottomWidth', 'borderTopLeftRadius', 'boxShadow', 'outlineStyle', 'paddingTop', 'paddingLeft', 'rowGap', 'columnGap', 'fontSize', 'fontWeight', 'lineHeight', 'textAlign', 'textTransform', 'textDecorationLine', 'flexDirection', 'flexWrap', 'justifyContent', 'alignItems', 'gridTemplateColumns', 'position', 'transform', 'transitionDuration', 'animationName', 'animationDuration', 'backdropFilter', 'cursor', 'pointerEvents', 'overflowX', 'whiteSpace', 'fill', 'stroke', 'strokeWidth', 'objectFit', 'aspectRatio', 'direction', 'order', 'scrollSnapType', 'resize', 'userSelect'] as const;
  const wait = async () => {
    await el.updateComplete; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); await el.updateComplete; await new Promise((r) => setTimeout(r, 30));
    // Transitions and entry animations jump to their end (looping ones cannot, and stay as they are).
    for (const a of document.getAnimations()) { try { a.finish(); } catch { /* endless */ } }
    await new Promise((r) => requestAnimationFrame(r));
  };
  // The element's own attributes other than the one being set: `label` becomes `aria-label` on some hosts.
  let skip = '';
  const hostOf = () => [...el.attributes].filter((a) => a.name !== skip && a.name !== `data-${skip}`).map((a) => `${a.name}=${a.value}`).sort().join(' ');
  const fp = () => {
    const styles: string[] = [];
    let count = 0;
    const walk = (node: Element) => {
      if (count++ > 500) return;
      const cs = getComputedStyle(node);
      const r = node.getBoundingClientRect();
      // What a native control holds is drawn too, and is not in its markup.
      const held = node instanceof HTMLInputElement ? `${node.value}/${node.checked}/${node.indeterminate}/${node.disabled}/${node.readOnly}/${node.required}` : node instanceof HTMLSelectElement || node instanceof HTMLTextAreaElement ? `${node.value}/${node.disabled}/${node.required}` : '';
      styles.push(`${node.localName}|${PROPS.map((p) => cs[p]).join('|')}|${Math.round(r.width)}x${Math.round(r.height)}@${Math.round(r.x)},${Math.round(r.y)}|${held}`);
      for (const c of node.children) walk(c);
      if (node.shadowRoot) for (const c of node.shadowRoot.children) if (c.localName !== 'style') walk(c);
    };
    walk(root);
    // Markup with attributes in a fixed order: the order they were written in is not part of what is drawn.
    const write = (node: Node): string => {
      if (node.nodeType === 3) return node.nodeValue ?? '';
      if (node.nodeType !== 1) return '';
      const e = node as Element;
      if (e.localName === 'style') return '';
      // The attribute being set is not an effect of itself (a property need not write it back).
      // Nor is which cell holds the roving tabindex: it moves when a grid is drawn again and nothing looks different.
      const own = [...e.attributes].filter((a) => a.name !== 'tabindex' && (e !== el || (a.name !== skip && a.name !== `data-${skip}`)));
      // Declarations of a style attribute in a fixed order too.
      const text = (a: { name: string; value: string }) => (a.name === 'style' ? a.value.split(';').map((d) => d.trim()).filter(Boolean).sort().join(';') : a.value);
      // What an element draws in its own shadow root is part of it (the heading of an accordion item).
      const shadow = e.shadowRoot ? `#shadow${[...e.shadowRoot.childNodes].map(write).join('')}#` : '';
      return `<${e.localName}${own.map((a) => ` ${a.name}="${text(a)}"`).sort().join('')}>${shadow}${[...e.childNodes].map(write).join('')}</${e.localName}>`;
    };
    const html = [...(root.shadowRoot?.childNodes ?? [])].map(write).join('') + '§' + [...root.childNodes].map(write).join('');
    // Whether a form would accept it: `required`, `min`, `max` and the like show here first.
    const validity = (el as unknown as { validity?: ValidityState }).validity;
    return { style: styles.join('\n'), html: `${html}§${validity ? `${validity.valid}/${validity.valueMissing}` : ''}`, host: '' };
  };
  const diff = (a: ReturnType<typeof fp>, b: ReturnType<typeof fp>) => {
    if (a.style !== b.style) {
      const x = a.style.split('\n'), y = b.style.split('\n');
      if (x.length !== y.length) return `elements ${x.length}→${y.length}`;
      const i = x.findIndex((line, n) => line !== y[n]);
      const p = x[i]!.split('|'), q = y[i]!.split('|');
      const k = p.findIndex((v, n) => v !== q[n]);
      return `${p[0]} ${k === 0 ? 'tag' : k === PROPS.length + 1 ? 'box' : k > PROPS.length ? 'held value' : PROPS[k - 1]}: ${p[k]!.slice(0, 40)} → ${q[k]!.slice(0, 40)}`;
    }
    if (a.html !== b.html) { let i = 0; while (a.html[i] === b.html[i]) i++; return `html: …${a.html.slice(Math.max(0, i - 30), i + 40)} → …${b.html.slice(Math.max(0, i - 30), i + 40)}`; }
    return '';
  };
  const TOKENS: Record<string, string[]> = { tone: ['--pm-tone-solid'], surface: ['--pm-surface'], radius: ['--pm-radius', '--pm-radius-control'], density: ['--pm-density'], motion: ['--pm-motion-scale'], elevation: ['--pm-sf-shadow'] };
  const tokens = (name: string) => (TOKENS[name] ?? []).map((t) => getComputedStyle(el).getPropertyValue(t)).join('|');
  const STRINGS = ['Probe text', 'star', '2', 'de-DE', '#probe', 'EUR', 'bottom', 'end', 'vertical', '2031-03-14', '14:30', '#336699'];
  const results = [];
  const b1 = fp(); await new Promise((r) => setTimeout(r, 150)); const b2 = fp();
  const unstable = b1.style !== b2.style || b1.html !== b2.html;
  let rest: typeof args.attrs = [];
  for (const [index, a] of args.attrs.entries()) {
    const before = errors.length;
    skip = a.name;
    // What the attribute needs before it can show: `selected` of a tag only means something on one that can be selected.
    const needs = Object.entries(args.needs[`${args.tag}.${a.name}`] ?? {});
    // `^name` is an attribute of the parent element (the list a step is in).
    const on = (name: string) => (name[0] === '^' ? { at: root, name: name.slice(1) } : { at: el, name });
    const hadNeeds = needs.map(([name]) => on(name).at.getAttribute(on(name).name));
    for (const [name, v] of needs) { if (v === null) on(name).at.removeAttribute(on(name).name); else on(name).at.setAttribute(on(name).name, v); }
    if (needs.length) await wait();
    const base = fp();
    const baseHost = hostOf();
    const had = el.hasAttribute(a.name);
    const original = el.getAttribute(a.name);
    const originalProp = el[a.property];
    const write = (value: string | boolean) => {
      if (value === false) el.removeAttribute(a.name);
      else el.setAttribute(a.name, value === true ? '' : value);
    };
    const selection = selections[`${args.tag}.${a.name}`];
    const selected = selection && root[selection.key];
    const restore = async () => {
      if (had) el.setAttribute(a.name, original!); else el.removeAttribute(a.name);
      await wait();
      if (!selection) return;
      const actual = root[selection.key];
      if (actual !== selection.after) throw new Error(`${root.localName}.${selection.key}: expected ${selection.after}, got ${String(actual)}`);
      root[selection.key] = selected;
      await wait();
    };
    const values = args.context[a.name] ?? a.values;
    let candidates: (string | boolean)[];
    // A boolean that can say "off" is tried as `"false"` too: that is not the same as leaving it out.
    const inherited = !!a.off;
    if (inherited) candidates = ['false', true];
    else if (a.type === 'boolean') candidates = [!had];
    else if (a.type === 'enum' || values) candidates = (values ?? []).filter((v) => v !== original);
    else if (a.type === 'number') candidates = [...new Set([String((Number(original ?? originalProp) || 0) + 1), '0', '2', '3', '5', '50', '1000'])].filter((v) => v !== original);
    else if (a.type === 'string') candidates = STRINGS.filter((v) => v !== original);
    else candidates = ['[]', '{}'];
    const tries = args.tries[`${args.tag}.${a.name}`];
    if (tries) candidates = tries.map(t => typeof t === 'string' ? t : t.input);
    const row = { tag: args.tag, attr: a.name, type: a.type, effect: 'none', propOk: true, same: true, restored: true, context: undefined as boolean | undefined, dead: [] as string[], errors: [] as string[], note: '' };
    const baseTokens = tokens(a.name);
    let threw = false;
    let last: { value: string | boolean; f: ReturnType<typeof fp> } | undefined;
    try {
      for (const c of candidates) {
        write(c);
        await wait();
        const f = fp();
        const fallback = tries?.find(t => typeof t !== 'string' && t.input === c);
        const want = fallback && typeof fallback !== 'string' ? fallback.expected
          : inherited ? c === true : a.type === 'boolean' ? c : a.type === 'number' ? Number(c) : c;
        if (a.type !== 'json' && el[a.property] !== want && !(a.type === 'boolean' && c === false && !el[a.property])) { row.propOk = false; row.note += ` prop=${String(el[a.property])} for ${String(c)};`; }
        // A fallback can change the drawing too. Only a supported value counts as the visible effect.
        if (fallback) continue;
        const effect = f.style !== base.style ? 'style' : f.html !== base.html ? 'dom' : hostOf() !== baseHost ? 'host' : 'none';
        if (TOKENS[a.name] && tokens(a.name) !== baseTokens) row.context = true;
        if (effect === 'none') row.dead.push(String(c));
        if (effect === 'style' || (effect === 'dom' && row.effect !== 'style') || (effect === 'host' && row.effect === 'none')) row.effect = effect;
        if (effect !== 'none' || !last) last = { value: c, f };
        if (effect !== 'none' && !(a.type === 'enum' || values) && !tries && !inherited) break;
      }
      await restore();
      if (last && row.effect !== 'none') {
        // The same value as a property (how React 19, Vue, Svelte and the wrappers set it) must draw the same thing.
        write(last.value);
        await wait();
        last.f = fp();
        await restore();
        el[a.property] = inherited ? last.value === true : a.type === 'boolean' ? last.value : a.type === 'number' ? Number(last.value) : a.type === 'json' ? JSON.parse(String(last.value)) : last.value;
        await wait();
        const f = fp();
        row.same = f.style === last.f.style && f.html === last.f.html;
        if (!row.same) row.note += ` as property ${String(last.value)}: ${diff(last.f, f)};`;
        el[a.property] = originalProp;
        await restore();
      }
      const back = fp();
      row.restored = back.style === base.style && back.html === base.html;
      if (!row.restored) row.note += ` not restored: ${diff(base, back)};`;
    } catch (e) { row.note += ` threw ${String(e)};`; threw = true; }
    if (TOKENS[a.name] && row.context === undefined) row.context = false;
    row.errors = errors.slice(before, before + 3);
    needs.forEach(([name], i) => { if (hadNeeds[i] === null) on(name).at.removeAttribute(on(name).name); else on(name).at.setAttribute(on(name).name, hadNeeds[i]!); });
    if (needs.length) await wait();
    results.push(row);
    // An element that threw is not to be trusted for the next attribute: the caller loads the page again.
    if (threw) { rest = args.attrs.slice(index + 1); break; }
  }
  removeEventListener('error', onError); removeEventListener('unhandledrejection', onError); console.error = consoleError;
  return { unstable, results, rest };
}

/** An attribute that shows nothing as the demo stands is tried again where it could. */
const SETUPS = ['plain', 'open', 'empty', 'filled', 'phone', 'phone+open', 'phone+native', 'phone+native+open'] as const;

async function run(top: string): Promise<Row[]> {
  const mine: Row[] = [];
  for (const setup of SETUPS) {
    const todo = family(top).map((tag) => {
      const c = api.get(tag);
      // A boolean that can say "off": an inherited one (`mobile`), or one that is on unless switched off (`column-menu`).
      let attrs: Attr[] = (c?.attributes ?? []).map(({ name, property, type, values, inherited, default: initial }) => ({ name, property, type, ...(values && { values }), ...((inherited || (type === 'boolean' && initial === 'true')) && { off: true }) }));
      // Later rounds: only what has shown nothing yet and is not written down as unseen (context attributes are judged by their token).
      if (setup !== 'plain') attrs = attrs.filter((a) => !excused(tag, a.name) && mine.some((r) => r.tag === tag && r.attr === a.name && r.effect === 'none' && r.context === undefined));
      return { tag, attrs };
    }).filter((t) => t.attrs.length);
    if (!todo.length) continue;
    const page = await (setup.startsWith('phone') ? phone : desk).newPage();
    const load = async () => {
      await page.goto(`http://localhost:${server.port}/components/${top.slice(3)}/preview`);
      await elementsDefined(page);
      await page.waitForTimeout(250);
      await page.evaluate(`window.__opens = ${opens.toString()}`);
    };
    // One pass per instance: most attributes on the first one in the demo, the ones in AT on the one they name.
    const passes = todo.flatMap(({ tag, attrs }) => [...new Set(attrs.map((a) => AT[`${tag}.${a.name}`]))].map((selector) => ({ tag, selector, attrs: attrs.filter((a) => AT[`${tag}.${a.name}`] === selector) })));
    for (const { tag, selector, attrs: all } of passes) {
      let attrs = all;
      while (attrs.length) {
        await load();
        const r = await page.evaluate(probe, { tag, ...(selector && { selector }), parent: tag === top ? undefined : top, setup, attrs, context: MANIFEST.contextAttributes, needs: NEEDS, tries: TRY });
        if (!r) break;
        if (setup === 'plain') { probed.add(tag); mine.push(...(r.results as Row[])); }
        else for (const row of r.results as Row[]) {
          const first = mine.find((m) => m.tag === tag && m.attr === row.attr)!;
          if (row.effect !== 'none') { first.effect = row.effect; first.via = setup; }
          // A fault found in a later round counts as much as one in the first.
          if (row.errors.length) first.errors.push(...row.errors);
          if (row.note.includes('threw')) first.note += row.note;
        }
        attrs = r.rest;
      }
    }
    await page.close();
  }
  rows.push(...mine);
  return mine;
}

/** Controls that have a `name` and are rightly not in the form's data, with the reason. */
const NOT_SUBMITTED: Record<string, string> = {
  'pm-button': 'a button is submitted only when it is the one pressed',
  'pm-file-upload': 'files cannot be chosen by a script',
  'pm-signature': 'its value is what was drawn (tests/components.test.ts draws and submits)',
};

const named = (r: Row) => `${r.tag} ${r.attr}`;

describe('every attribute of every element', () => {
  if (!FROM) for (const top of TOP) {
    test(top, async () => {
      const mine = await run(top);
      expect(mine.filter((r) => r.note.includes('threw')).map((r) => `${named(r)}:${r.note}`), 'a value threw').toEqual([]);
      expect(mine.filter((r) => r.errors.length).map((r) => `${named(r)}: ${r.errors[0]}`), 'a value logged an error').toEqual([]);
      expect(mine.filter((r) => !r.propOk && !NORMALISES.has(`${r.tag}.${r.attr}`)).map((r) => `${named(r)}:${r.note}`), 'the property does not hold what the attribute said').toEqual([]);
      const still = mine.filter((r) => !TICKING.has(r.tag));
      expect(still.filter((r) => !r.same).map((r) => `${named(r)}:${r.note}`), 'set as a property it draws something else than as an attribute').toEqual([]);
      expect(still.filter((r) => !r.restored && !KEEPS[`${r.tag}.${r.attr}`]).map((r) => `${named(r)}:${r.note}`), 'removing it does not put the element back').toEqual([]);
      expect(mine.filter((r) => r.context === false).map(named), 'a context attribute does not change its token').toEqual([]);
      // Add what it does to the demo, or write it down in UNSEEN with the reason.
      expect(mine.filter((r) => r.effect === 'none' && r.context === undefined && !excused(r.tag, r.attr)).map(named), 'changes nothing that can be seen').toEqual([]);
    });
  }

  if (!FROM) test('`mobile="false"` keeps an element out of the phone patterns', async () => {
    // What else the element needs for the phone pattern to be something one can see.
    const WITH: Record<string, Record<string, string>> = { 'pm-drawer': { 'mobile-variant': 'fullscreen' } };
    // Where the pattern shows when that is not inside the element: a context menu opens a menu that stands beside it.
    const LOOK: Record<string, string> = { 'pm-context-menu': 'pm-menu' };
    const elements = MANIFEST.components.filter((c) => c.attributes.some((a) => a.name === 'mobile' && a.inherited) && (!ONLY || ONLY.includes(CATALOG.find((e) => e.tag === c.tag)?.childOf ?? c.tag)));
    expect(elements.length > 0 || !!ONLY).toBe(true);
    const page = await phone.newPage();
    const same: string[] = [];
    for (const c of elements) {
      const looks: string[] = [];
      for (const off of [false, true]) {
        await page.goto(`http://localhost:${server.port}/components/${(CATALOG.find((e) => e.tag === c.tag)?.childOf ?? c.tag).slice(3)}/preview`);
        await elementDefined(page, c.tag);
        await page.waitForTimeout(250);
        await page.evaluate(`window.__opens = ${opens.toString()}`);
        looks.push(await page.evaluate(async ({ tag, off, extra, look }) => {
          document.documentElement.setAttribute('mobile', '');
          const el = document.querySelector(tag) as HTMLElement & { updateComplete?: Promise<unknown> };
          for (const [name, value] of Object.entries(extra)) el.setAttribute(name, value);
          if (off) el.setAttribute('mobile', 'false');
          await el.updateComplete; await new Promise((r) => setTimeout(r, 150));
          await (window as unknown as { __opens: (el: Element) => Promise<void> }).__opens(el);
          await new Promise((r) => setTimeout(r, 250));
          for (const a of document.getAnimations()) { try { a.finish(); } catch { /* endless */ } }
          const out: string[] = [];
          const walk = (node: Element) => {
            const r = node.getBoundingClientRect();
            const cs = getComputedStyle(node);
            out.push(`${node.localName}|${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}|${cs.display}|${cs.position}|${[...node.attributes].filter((a) => a.name.startsWith('data-') && a.name !== 'data-mobile').map((a) => `${a.name}=${a.value}`).join(',')}`);
            for (const child of node.children) walk(child);
            if (node.shadowRoot) for (const child of node.shadowRoot.children) if (child.localName !== 'style') walk(child);
          };
          walk(el);
          if (look) for (const other of document.querySelectorAll(look)) walk(other);
          return out.join('\n');
        }, { tag: c.tag, off, extra: WITH[c.tag] ?? {}, look: LOOK[c.tag] }));
      }
      if (looks[0] === looks[1]) same.push(c.tag);
    }
    await page.close();
    expect(same, 'looks the same on a phone with `mobile="false"` as without').toEqual([]);
  });

  if (!FROM) test('what an element opens on a desktop is as wide as its content, not as wide as the screen', async () => {
    // A popup is in the top layer, where a percentage is of the screen: `inline-size: 100%` meant for "as wide as
    // the field" made the tree select's panel span the page. Every element is opened, also by pressing its own
    // trigger, and what it put in the top layer is measured.
    const tops = CATALOG.filter((e) => !e.childOf && (!ONLY || ONLY.includes(e.tag)));
    const page = await desk.newPage();
    const wide: string[] = [];
    for (const entry of tops) {
      await page.goto(`http://localhost:${server.port}/components/${entry.tag.slice(3)}/preview`);
      await elementDefined(page, entry.tag);
      await page.waitForTimeout(200);
      await page.evaluate(`window.__opens = ${opens.toString()}`);
      const found = await page.evaluate(async (tag) => {
        const out: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement & { updateComplete?: Promise<unknown> }>(tag)) {
          await (window as unknown as { __opens: (el: Element) => Promise<void> }).__opens(el);
          // Its own trigger: a field with a popup, a button with a menu.
          const inside = (root: Element): Element[] => [root, ...[...(root.shadowRoot?.querySelectorAll('*') ?? []), ...root.querySelectorAll('*')].flatMap((n) => (n.shadowRoot ? inside(n) : [n]))];
          const open = () => inside(el).filter((n) => n.matches(':popover-open, dialog[open]'));
          const settle = async () => { await el.updateComplete; await new Promise((r) => setTimeout(r, 150)); };
          // Its own trigger: a field with a popup, a button with a menu, a picture that opens large.
          for (const trigger of inside(el).filter((n) => n.matches('[aria-haspopup], [aria-expanded], [popovertarget], [role="menuitem"], img'))) {
            if (open().length) break;
            (trigger as HTMLElement).click(); await settle();
          }
          // A menu that opens where the pointer is.
          if (!open().length) { el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, composed: true, clientX: 200, clientY: 200 })); await settle(); }
          for (const a of document.getAnimations()) { try { a.finish(); } catch { /* endless */ } }
          for (const top of open()) {
            const width = top.getBoundingClientRect().width;
            out.push(`opened ${tag}`);
            if (width > innerWidth * 0.8) out.push(`${tag} ${top.localName}.${[...top.classList].join('.')} ${Math.round(width)} of ${innerWidth}`);
          }
        }
        return [...new Set(out)];
      }, entry.tag);
      if (found.length) opened.add(entry.tag);
      wide.push(...found.filter((line) => !line.startsWith('opened ') && !FULL_WIDTH.some(([tag]) => line.startsWith(`${tag} `))));
    }
    await page.close();
    if (process.env.PROPS_REPORT) await Bun.write(`${process.env.PROPS_REPORT}.opened.json`, JSON.stringify([...opened]));
    expect(wide).toEqual([]);
  });

  // The check is worth something only while it opens things: the pickers, menus and dialogs of the catalog.
  if (!ONLY) test('the width check opened every kind of popup', () => {
    for (const tag of MUST_OPEN) expect([...opened], `${tag} was not opened`).toContain(tag);
  });

  if (!FROM) test('a form control is submitted under its name', async () => {
    const controls = MANIFEST.components.filter((c) => c.formAssociated && c.attributes.some((a) => a.name === 'name') && !NOT_SUBMITTED[c.tag] && (!ONLY || ONLY.includes(CATALOG.find((e) => e.tag === c.tag)?.childOf ?? c.tag)));
    const page = await desk.newPage();
    const missing: string[] = [];
    for (const c of controls) {
      const top = CATALOG.find((e) => e.tag === c.tag)?.childOf ?? c.tag;
      await page.goto(`http://localhost:${server.port}/components/${top.slice(3)}/preview`);
      await elementDefined(page, c.tag);
      const result = await page.evaluate(async (tag) => {
        const el = document.querySelector(tag) as (HTMLElement & { value?: unknown; checked?: boolean; updateComplete?: Promise<unknown> }) | null;
        if (!el) return 'not in the demo';
        const form = document.createElement('form');
        el.before(form); form.append(el);
        el.setAttribute('name', 'probe-name');
        const sent = async () => { await el.updateComplete; await new Promise((r) => setTimeout(r, 30)); return new FormData(form).has('probe-name'); };
        if (await sent()) return '';
        // An empty or unchecked control sends nothing: give it something to send.
        if ('checked' in el) { el.checked = true; if (await sent()) return ''; }
        const offered = el.querySelector('option')?.value;
        for (const value of [...(offered ? [offered] : []), 'Probe text', '2', '2031-03-14', '14:30', '#336699', ['Probe text']]) {
          try { el.value = value; } catch { continue; }
          if (await sent()) return '';
        }
        return 'no value under its name in the form';
      }, c.tag);
      if (result) missing.push(`${c.tag}: ${result}`);
    }
    await page.close();
    expect(missing).toEqual([]);
  });

  if (FROM) test('every element saved its results', () => expect(unsaved, `no ${FROM}/<tag>.json: run those elements with PROPS_SAVE`).toEqual([]));

  // Over every element: not when some run alone (PROPS_ONLY), and from their saved results with PROPS_FROM.
  if (!ONLY) test('every element of the manifest was reached', () => {
    // A component whose demo has no instance of one of its elements is not tested at all: add one to the demo.
    expect(MANIFEST.components.filter((c) => c.attributes.length && !probed.has(c.tag)).map((c) => c.tag)).toEqual([]);
  });

  if (!ONLY) test('the lists of exceptions are still true', () => {
    const stale: string[] = [];
    const none = (tag: string, attr: string) => rows.some((r) => r.tag === tag && r.attr === attr && r.effect === 'none');
    for (const key of unseen.keys()) {
      if (key.startsWith('*.')) { if (!rows.some((r) => r.attr === key.slice(2) && r.effect === 'none')) stale.push(`UNSEEN ${key}: shows on every element now`); continue; }
      const [tag, attr] = key.split('.') as [string, string];
      if (!api.get(tag)?.attributes.some((a) => a.name === attr)) stale.push(`UNSEEN ${key}: no such attribute`);
      else if (!none(tag, attr)) stale.push(`UNSEEN ${key}: it shows now`);
      else if (unseen.has(`*.${attr}`)) stale.push(`UNSEEN ${key}: already covered by *.${attr}`);
    }
    for (const key of [...Object.keys(NEEDS).map((k) => `NEEDS ${k}`), ...Object.keys(TRY).map((k) => `TRY ${k}`), ...Object.keys(AT).map((k) => `AT ${k}`)]) {
      const [tag, attr] = key.split(' ')[1]!.split('.') as [string, string];
      if (!api.get(tag)?.attributes.some((a) => a.name === attr)) stale.push(`${key}: no such attribute`);
    }
    for (const key of Object.keys(KEEPS)) {
      const [tag, attr] = key.split('.') as [string, string];
      if (!rows.some((r) => r.tag === tag && r.attr === attr && !r.restored)) stale.push(`KEEPS ${key}: it is put back now`);
    }
    for (const key of NORMALISES) {
      const [tag, attr] = key.split('.') as [string, string];
      if (!rows.some((r) => r.tag === tag && r.attr === attr && !r.propOk)) stale.push(`NORMALISES ${key}: the property holds the value now`);
    }
    expect(stale).toEqual([]);
  });
});
