/**
 * Cleans what a model wrote before anything is drawn: only catalogue components, only their props, each value of
 * the declared kind, links and images of a safe kind. What does not fit is left out and reported, never drawn.
 * No DOM: a server can run the same check and ask the model to correct itself.
 */
import { isRecord as isObject } from '../utils/validate';
import { type UiComponent, type UiField, type UiFields, type UiKind, type UiNode, type UiType, component } from './catalog';

/** The limits `checkUi` keeps to when it is given none: nesting depth and components in one answer block. */
export const UI_LIMITS = { depth: 12, nodes: 400 } as const;

export interface UiLimits {
  /** Deepest nesting of components (default `UI_LIMITS.depth`, 12). */
  depth?: number | undefined;
  /** Most components in one answer block (default `UI_LIMITS.nodes`, 400). */
  nodes?: number | undefined;
  /** Decide about a link or an image yourself; return false to leave it out. Runs after the built-in check. */
  allowUrl?: ((url: string, kind: 'link' | 'image') => boolean) | undefined;
  /** `false`: no images at all (an image address can carry data to another server). */
  images?: boolean | undefined;
}
export interface UiCheck { nodes: UiNode[]; problems: string[] }

/** Marks objects whose JSON had not closed yet (see `parsePartial`). */
const open = new WeakSet<object>();
export const markOpen = (value: object): void => { open.add(value); };
export const isOpen = (value: unknown): boolean => typeof value === 'object' && value !== null && open.has(value);

/**
 * A link or image address that is safe to put in the page, or undefined.
 * Links: https, http, mailto, tel, and addresses of this site. Images: https, http and inline PNG, JPEG, GIF or WebP.
 * Never `javascript:`, `data:` documents or anything else with a scheme.
 */
export function safeUrl(value: unknown, kind: 'link' | 'image' = 'link'): string | undefined {
  if (typeof value !== 'string') return undefined;
  // Browsers drop tabs, line breaks and other control characters from an address before reading its scheme; so does this check.
  const url = value.replace(/[\u0000-\u001f\u007f-\u009f]+/g, '').trim();
  if (!url) return undefined;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url)?.[1]?.toLowerCase();
  if (!scheme) return url.startsWith('//') ? undefined : url;
  if (scheme === 'https' || scheme === 'http') return url;
  if (kind === 'link') return scheme === 'mailto' || scheme === 'tel' ? url : undefined;
  return /^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(url) ? url : undefined;
}

const describe = (kind: UiKind): string => (typeof kind === 'string' ? kind : Array.isArray(kind) ? `one of ${kind.join(', ')}` : 'a list');

/** What `checkUi` reads from a model's answer: the input of the `show_ui` tool is `{ ui: [...] }`, a ```ui block the components themselves. */
export const uiOf = (value: unknown): unknown => (isObject(value) && !('type' in value) && 'ui' in value ? value['ui'] : value);

/** Clean and check one answer block: a component, or a list of them. */
export function checkUi(value: unknown, limits: UiLimits = {}): UiCheck {
  const problems: string[] = [];
  const maxDepth = limits.depth ?? UI_LIMITS.depth;
  let left = limits.nodes ?? UI_LIMITS.nodes;
  const url = (v: unknown, kind: 'link' | 'image') => {
    if (kind === 'image' && limits.images === false) return undefined;
    const safe = safeUrl(v, kind);
    return safe && (limits.allowUrl?.(safe, kind) ?? true) ? safe : undefined;
  };

  const coerce = (v: unknown, kind: UiKind, at: string): unknown => {
    if (v === null || v === undefined) return undefined;
    if (typeof kind === 'object' && 'list' in kind) {
      if (!Array.isArray(v)) { problems.push(`${at}: expected a list`); return undefined; }
      const of = kind.list;
      const fields = typeof of === 'object' && !Array.isArray(of) && !('list' in of) ? of as UiFields : undefined;
      return v.map((item, i) => {
        if (!fields) return coerce(item, of as UiKind, `${at}[${i}]`);
        if (!isObject(item)) { problems.push(`${at}[${i}]: expected an object`); return undefined; }
        // An item whose JSON is still arriving is shown when it has what it needs; nothing is reported for it yet.
        const partial = isOpen(item);
        const before = problems.length;
        const out = props(item, fields, `${at}[${i}]`);
        if (partial) problems.length = before;
        return out;
      }).filter((item) => item !== undefined);
    }
    if (Array.isArray(kind)) {
      const s = typeof v === 'number' ? String(v) : v;
      if (typeof s === 'string' && kind.includes(s)) return s;
      problems.push(`${at}: expected ${describe(kind)}`);
      return undefined;
    }
    switch (kind) {
      case 'string': case 'text': case 'icon':
        if (typeof v === 'string') return kind === 'icon' ? (/^[a-z0-9-]{1,40}$/.test(v) ? v : undefined) : v;
        if (typeof v === 'number' || typeof v === 'boolean') return String(v);
        break;
      case 'number': {
        const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
        if (typeof n === 'number' && Number.isFinite(n)) return n;
        break;
      }
      case 'boolean':
        if (typeof v === 'boolean') return v;
        if (v === 'true' || v === 'false') return v === 'true';
        break;
      case 'url': case 'image': {
        const safe = url(v, kind === 'url' ? 'link' : 'image');
        if (safe) return safe;
        problems.push(`${at}: ${kind === 'url' ? 'link' : 'image'} address not allowed`);
        return undefined;
      }
      case 'params':
        if (isObject(v)) { try { return JSON.parse(JSON.stringify(v)) as unknown; } catch { /* not plain data */ } }
        break;
    }
    problems.push(`${at}: expected ${describe(kind)}`);
    return undefined;
  };

  /** The declared props of an object; undefined when a required one is missing. */
  const props = (source: Record<string, unknown>, fields: UiFields, at: string, skip: string[] = []): Record<string, unknown> | undefined => {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(source)) {
      if (skip.includes(key)) continue;
      const field: UiField | undefined = Object.hasOwn(fields, key) ? fields[key] : undefined;
      if (!field) { problems.push(`${at}.${key}: not a prop of this component`); continue; }
      const value = coerce(source[key], field.kind, `${at}.${key}`);
      if (value !== undefined) out[key] = value;
    }
    for (const [key, field] of Object.entries(fields)) {
      if (field.required && out[key] === undefined) { problems.push(`${at}.${key}: required`); return undefined; }
    }
    return out;
  };

  const node = (source: unknown, at: string, depth: number, parent?: string): UiNode | undefined => {
    if (!isObject(source)) { problems.push(`${at}: expected a component`); return undefined; }
    const type = source['type'];
    const spec: UiComponent | undefined = typeof type === 'string' ? component(type) : undefined;
    if (!spec) { if (!isOpen(source) || type !== undefined) problems.push(`${at}: unknown component ${JSON.stringify(type)}`); return undefined; }
    if (spec.within && parent !== spec.within) { problems.push(`${at}: ${String(type)} belongs inside ${spec.within}`); return undefined; }
    if (depth > maxDepth) { problems.push(`${at}: nested too deep`); return undefined; }
    if (--left < 0) { if (left === -1) problems.push(`${at}: too many components`); return undefined; }
    const partial = isOpen(source);
    // Still arriving: containers and running text show what there is; a chart or a table waits until it is whole.
    if (partial && !spec.stream) return undefined;
    const before = problems.length;
    const clean = props(source, spec.props, `${at}(${String(type)})`, ['type', 'children']);
    if (partial) problems.length = before;
    if (!clean) return undefined;
    const out: UiNode = { ...clean, type: type as UiType };
    if (spec.children) {
      const kids = source['children'];
      const items = kids === undefined || kids === null ? [] : Array.isArray(kids) ? kids : [kids];
      out.children = items.map((kid, i) => (typeof kid === 'string' ? kid : node(kid, `${at}.children[${i}]`, depth + 1, type as string)))
        .filter((kid): kid is UiNode | string => kid !== undefined && kid !== '');
    } else if (source['children'] !== undefined) problems.push(`${at}(${String(type)}): takes no children`);
    if (partial) markOpen(out);
    return out;
  };

  const items = Array.isArray(value) ? value : [value];
  const nodes = items.map((item, i) => node(item, Array.isArray(value) ? `[${i}]` : 'ui', 1)).filter((n): n is UiNode => n !== undefined);
  return { nodes, problems };
}
