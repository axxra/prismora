import { capitalized } from './reactive.ts'
import { CATALOG, CATALOG_CATEGORIES, FRAMEWORKS, catalogEntry, pascalName } from '@prismora/elements/catalog';
import { ROLES } from '@prismora/elements/color';

import { COMPONENTS, type ApiAttribute, type ApiComponent } from '@prismora/elements/manifest';
import { inlineMd } from './md';
export { COMPONENTS, type ApiAttribute, type ApiComponent };
export const component = (tag: string) => COMPONENTS.find((c) => c.tag === tag);
export const TOP_LEVEL = /* @__PURE__ */ CATALOG.filter((e) => !e.childOf);
export const CATEGORIES = CATALOG_CATEGORIES;
/** The frameworks code is written for, as prose names: HTML, React, Vue… */
export const FRAMEWORK_NAMES = FRAMEWORKS.map((f) => (f === 'html' ? 'HTML' : capitalized(f)));
/** The ones with a package of their own (@prismora/elements/react, …): all but plain HTML. */
export const WRAPPER_NAMES = FRAMEWORK_NAMES.filter((n) => n !== 'HTML');
/** "a, b and c". */
export const listOf = (items: readonly string[], last = 'and') => (items.length > 1 ? `${items.slice(0, -1).join(', ')} ${last} ${items.at(-1)}` : items.join(''));
export { catalogEntry, pascalName };

export { inlineMd };

/**
 * Block Markdown for JSDoc descriptions: paragraphs (blank-line separated, soft-wrapped lines joined) and "- " bullet
 * lists whose indented lines continue the item. Output is escaped; only the tags produced here are HTML.
 */
export function blockMd(text = ''): string {
  const out: string[] = [];
  let para: string[] = [];
  let list: string[] | null = null;
  const flushPara = () => { if (para.length) out.push(`<p>${inlineMd(para.join(' '))}</p>`); para = []; };
  const flushList = () => { if (list) out.push(`<ul>${list.map((i) => `<li>${inlineMd(i)}</li>`).join('')}</ul>`); list = null; };
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim()) { flushPara(); flushList(); continue; }
    const [bullet, item = ''] = line.match(/^\s*[-*] (.*)$/) ?? [];
    if (bullet) { flushPara(); (list ??= []).push(item); continue; }
    if (list && /^\s+/.test(line)) { list[list.length - 1] += ` ${line.trim()}`; continue; }
    flushList();
    para.push(line.trim());
  }
  flushPara();
  flushList();
  return out.join('');
}

/** One attribute of a tag: its name, and its value in double or in single quotes. */
const ATTRIBUTE = /([\w:-]+)(?:=(?:"([^"]*)"|'([^']*)'))?/g;

/** Attributes on the first opening tag of `tag` in demo markup (boolean attributes → true), so playground controls start in sync. */
export function demoAttrs(html: string, tag: string): Record<string, string | boolean> {
  const [, written = ''] = html.match(new RegExp(`<${tag}((?:\\s+[\\w:-]+(?:=(?:"[^"]*"|'[^']*'))?)*)\\s*>`)) ?? [];
  const out: Record<string, string | boolean> = {};
  for (const [, name = '', quoted, single] of written.matchAll(ATTRIBUTE)) {
    const v = quoted ?? single;
    out[name] = v === undefined ? true : v === 'false' ? false : v;
  }
  return out;
}

/** Override attributes on every opening tag of `tag` in canonical demo markup. */
export function applyAttrs(html: string, tag: string, attrs: Record<string, string | boolean | undefined>): string {
  return html.replace(new RegExp(`<${tag}((?:\\s+[\\w:-]+(?:=(?:"[^"]*"|'[^']*'))?)*)\\s*>`, 'g'), (_, raw: string) => {
    const map = new Map<string, string | true>();
    for (const [, name = '', quoted, single] of raw.matchAll(ATTRIBUTE)) map.set(name, quoted ?? (single !== undefined ? `'${single}'` : true));
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === false || v === '') map.delete(k);
      else map.set(k, v === true ? true : v);
    }
    const s = [...map].map(([k, v]) => (v === true ? k : v.startsWith("'") ? `${k}=${v}` : `${k}="${v}"`)).join(' ');
    return `<${tag}${s ? ` ${s}` : ''}>`;
  });
}

const ORIGINAL = new WeakMap<Element, Map<string, string>>();
const TOUCHED = new WeakMap<Element, Set<string>>();
/**
 * The same as `applyAttrs`, on the drawn demo: every `tag` element under `root` gets `attrs` in place (as the
 * markup would have them), and an attribute no longer in `attrs` goes back to what the demo's markup had. The
 * elements are kept, so changing a prop never draws the demo again (its state, focus and scroll stay).
 */
export function setAttrs(root: Element, tag: string, attrs: Record<string, string | boolean | undefined>): void {
  for (const el of root.querySelectorAll(tag)) {
    let original = ORIGINAL.get(el);
    if (!original) ORIGINAL.set(el, (original = new Map([...el.attributes].map((a) => [a.name, a.value]))));
    for (const k of TOUCHED.get(el) ?? []) {
      if (k in attrs) continue;
      const was = original.get(k);
      if (was === undefined) el.removeAttribute(k); else if (el.getAttribute(k) !== was) el.setAttribute(k, was);
    }
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === false || v === '') el.removeAttribute(k);
      else { const next = v === true ? '' : v; if (el.getAttribute(k) !== next) el.setAttribute(k, next); }
    }
    TOUCHED.set(el, new Set(Object.keys(attrs)));
  }
}

/** Split a JSDoc description into its summary (first paragraph) and the details that follow. */
export function splitDoc(text = ''): { summary: string; details: string } {
  const [summary = '', ...rest] = text.trim().split(/\n\s*\n/);
  return { summary: summary.replace(/\s*\n\s*/g, ' '), details: rest.join('\n\n') };
}

/** The first complete element of `tag` in demo markup (its outer HTML), allowing nested elements of the same tag. */
function firstElement(html: string, tag: string): string | undefined {
  const open = new RegExp(`<${tag}(?=[\\s>])`, 'g');
  const start = html.search(open);
  if (start < 0) return undefined;
  const token = new RegExp(`<${tag}(?=[\\s>])|</${tag}>`, 'g');
  token.lastIndex = start;
  let depth = 0;
  for (let m = token.exec(html); m; m = token.exec(html)) {
    depth += m[0].startsWith('</') ? -1 : 1;
    if (depth === 0) return html.slice(start, m.index + m[0].length);
  }
  return undefined;
}

export interface ExampleSet { id: string; title: string; note: string; items: { label: string; html: string }[] }

/** Components where a tone changes the meaning of the element itself (not just its container). */
const TONED = new Set(['pm-progress', 'pm-switch', 'pm-checkbox', 'pm-slider', 'pm-range-slider', 'pm-spinner', 'pm-rating', 'pm-radio-group', 'pm-segmented', 'pm-indicator', 'pm-avatar']);
const STATES: [attr: string, label: string][] = [['disabled', 'Disabled'], ['readonly', 'Read-only'], ['loading', 'Loading'], ['required', 'Required'], ['indeterminate', 'Indeterminate']];

/**
 * Example sets derived from the manifest: the demo's first element repeated with each variant, size, tone and state,
 * so every component page shows them side by side without hand-written markup for each.
 */
export function autoExamples(demo: string, api: ApiComponent): ExampleSet[] {
  const base = firstElement(demo, api.tag);
  // Elements wired to others by id (overlays and their triggers) cannot be repeated on one page.
  if (!base || base.length > 900 || /\s(id|for|popovertarget|commandfor)=/.test(base)) return [];
  const attr = (name: string) => api.attributes.find((a) => a.name === name);
  const vary = (name: string, values: readonly string[]) => values.map((v) => ({ label: `${name}="${v}"`, html: applyAttrs(base, api.tag, { [name]: v }) }));
  const out: ExampleSet[] = [];
  const variant = attr('variant');
  if (variant?.type === 'enum' && variant.values && variant.values.length > 1) out.push({ id: 'variants', title: 'Variants', note: 'Set with the `variant` attribute.', items: vary('variant', variant.values) });
  const size = attr('size');
  if (size?.type === 'enum' && size.values && size.values.length > 1) out.push({ id: 'sizes', title: 'Sizes', note: 'Set with the `size` attribute; controls keep touch-sized targets on phones.', items: vary('size', size.values) });
  if (attr('tone') && (variant || TONED.has(api.tag))) out.push({ id: 'tones', title: 'Tones', note: 'Set `tone` on the element, or `data-tone` on any ancestor to tone a whole area.', items: vary('tone', ROLES) });
  const states = STATES.filter(([name]) => attr(name)?.type === 'boolean').map(([name, label]) => ({ label, html: applyAttrs(base, api.tag, { [name]: true }) }));
  if (api.formAssociated && attr('error')) states.push({ label: 'Error', html: applyAttrs(base, api.tag, { error: 'This field needs a value.' }) });
  if (api.formAssociated && attr('hint') && !/\shint=/.test(base)) states.push({ label: 'With a hint', html: applyAttrs(base, api.tag, { hint: 'Shown below the control.' }) });
  if (states.length) out.push({ id: 'states', title: 'States', note: 'Each state is one attribute.', items: states });
  return out;
}
