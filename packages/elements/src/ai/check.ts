import { safeUrl } from '../safe-url';
export { safeUrl };
/**
 * Cleans what a model wrote before anything is drawn: only catalogue components, only their props, each value of
 * the declared kind, links and images of a safe kind. What does not fit is left out and reported, never drawn.
 * No DOM: a server can run the same check and ask the model to correct itself.
 */
import { isRecord as isObject } from '../utils/validate';
import { type UiComponent, type UiField, type UiFields, type UiKind, type UiNode, type UiPolicy, component, isUiType } from './catalog';

/** The limits `checkUi` keeps to when it is given none: nesting depth, components and pieces of data in one answer block. */
export const UI_LIMITS = { depth: 12, nodes: 400, values: 10_000 } as const;

export interface UiLimits extends UiPolicy {
  /** Deepest nesting of components (default `UI_LIMITS.depth`, 12). */
  depth?: number | undefined;
  /** Most components in one answer block, with the rows of a list, the steps, facts and suggestions (default `UI_LIMITS.nodes`, 400). */
  nodes?: number | undefined;
  /** Most pieces of data in one answer block: cells of tables, values and points of charts, options (default `UI_LIMITS.values`, 10,000). */
  values?: number | undefined;
  /** Decide about a link or an image yourself; return false to leave it out. Runs after the built-in check. An address it throws on is left out. */
  allowUrl?: ((url: string, kind: 'link' | 'image') => boolean) | undefined;
  /** `false`: no images at all (an image address can carry data to another server). */
  images?: boolean | undefined;
}
export interface UiCheck { nodes: UiNode[]; problems: string[] }

/** An address that the built-in check and the app's own rule accept. */
export function allowedUrl(value: unknown, kind: 'link' | 'image', limits: UiLimits): string | undefined {
  if (kind === 'image' && limits.images === false) return undefined;
  const url = safeUrl(value, kind);
  // A rule that fails on an address (`new URL()` does for one it cannot read) has not accepted it.
  try { return url && (limits.allowUrl?.(url, kind) ?? true) ? url : undefined; } catch { return undefined; }
}

/** Marks objects whose JSON had not closed yet (see `parsePartial`). */
const open = new WeakSet<object>();
export const markOpen = (value: object): void => { open.add(value); };
export const isOpen = (value: unknown): boolean => typeof value === 'object' && value !== null && open.has(value);

const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/**
 * The rows of a table and the series of a chart, how many places each has, and how many of these places were counted
 * when their values were read. All places are drawn, also the ones nothing was given for, so all of them count.
 */
function gridOf(props: Record<string, unknown>): { rows: unknown[]; width: number; given: number } {
  if (props['columns'] && props['rows']) { const rows = arr(props['rows']); return { rows, width: arr(props['columns']).length, given: rows.length }; }
  const rows = arr(props['series']);
  const lengths = rows.map((s) => (isObject(s) ? arr(s['values']).length : 0));
  return { rows, width: Math.max(arr(props['labels']).length, ...lengths), given: lengths.reduce((sum, n) => sum + n, 0) };
}

const NEEDS: Partial<Record<string, string>> = { currency: 'an ISO currency code such as EUR', ratio: 'width by height from 1/10 to 10, such as 16/9' };
const describe = (kind: UiKind): string => (typeof kind === 'string' ? NEEDS[kind] ?? kind : Array.isArray(kind) ? `one of ${kind.join(', ')}` : 'a list');

/** A value of a simple kind; undefined when it is not one. */
function single(v: unknown, kind: UiKind, limits: UiLimits): unknown {
  if (Array.isArray(kind)) {
    const s = typeof v === 'number' ? String(v) : v;
    return typeof s === 'string' && kind.includes(s) ? s : undefined;
  }
  switch (kind) {
    case 'icon': return typeof v === 'string' && /^[a-z0-9-]{1,40}$/.test(v) ? v : undefined;
    case 'currency': return typeof v === 'string' && /^[a-z]{3}$/i.test(v) ? v : undefined;
    case 'ratio': {
      // As <pm-image> reads it: "16/9", "4:3" or "1.5". A taller or wider box would push the rest of the page away.
      const [, w, h = 1] = /^\s*([\d.]+)\s*(?:[/:]\s*([\d.]+)\s*)?$/.exec(String(v)) ?? [];
      const size = Number(w) / Number(h);
      return size >= 0.1 && size <= 10 ? String(v) : undefined;
    }
    case 'string': case 'text': return typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : undefined;
    case 'number': {
      const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
      return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
    }
    case 'boolean': return typeof v === 'boolean' ? v : v === 'true' ? true : v === 'false' ? false : undefined;
    case 'url': return allowedUrl(v, 'link', limits);
    case 'image': return allowedUrl(v, 'image', limits);
    case 'params': try { return isObject(v) ? JSON.parse(JSON.stringify(v)) : undefined; } catch { return undefined; /* not plain data */ }
  }
  return undefined;
}

/** What `checkUi` reads from a model's answer: the input of the `show_ui` tool is `{ ui: [...] }`, a ```ui block the components themselves. */
export const uiOf = (value: unknown): unknown => (isObject(value) && !Object.hasOwn(value, 'type') && Object.hasOwn(value, 'ui') ? value['ui'] : value);

/** Clean and check one answer block: a component, or a list of them. */
export function checkUi(value: unknown, limits: UiLimits = {}): UiCheck {
  const problems: string[] = [];
  const types = limits.types && new Set<string>(limits.types);
  const actions = limits.actions && new Set(limits.actions.map((a) => a.name));
  const maxDepth = limits.depth ?? UI_LIMITS.depth;
  const left = { nodes: limits.nodes ?? UI_LIMITS.nodes, values: limits.values ?? UI_LIMITS.values };
  /** Room for `count` more components or values; the first that find none are reported. */
  const room = (what: keyof typeof left, at: string, count = 1): boolean => {
    const had = left[what];
    left[what] -= count;
    if (had >= 0 && left[what] < 0) problems.push(`${at}: too many ${what === 'nodes' ? 'components' : 'values'}`);
    return left[what] >= 0;
  };

  const isFields = (of: UiKind | UiFields): of is UiFields => typeof of === 'object' && !Array.isArray(of) && !('list' in of);
  const listOf = (v: unknown[], of: UiKind | UiFields, at: string, counts: keyof typeof left): unknown[] => {
    const out: unknown[] = [];
    for (const [i, item] of v.entries()) {
      if (!room(counts, `${at}[${i}]`)) break;
      if (!isFields(of)) {
        const value = coerce(item, of, `${at}[${i}]`);
        // A number or a name that is missing leaves its place empty: the ones after it stay where they belong.
        if (value !== undefined) out.push(value);
        else if (of === 'number' || of === 'string') out.push(of === 'number' ? null : '');
        continue;
      }
      if (!isObject(item)) { problems.push(`${at}[${i}]: expected an object`); continue; }
      // An item whose JSON is still arriving is shown when it has what it needs; nothing is reported for it yet.
      const partial = isOpen(item);
      const before = problems.length;
      const value = props(item, of, `${at}[${i}]`);
      if (partial) problems.length = before;
      if (value) out.push(value);
    }
    return out;
  };

  const coerce = (v: unknown, kind: UiKind, at: string, counts: keyof typeof left = 'values'): unknown => {
    if (v === null || v === undefined) return undefined;
    if (typeof kind === 'object' && 'list' in kind) {
      if (Array.isArray(v)) return listOf(v, kind.list, at, counts);
      problems.push(`${at}: expected a list`);
      return undefined;
    }
    const value = single(v, kind, limits);
    if (value === undefined) problems.push(kind === 'url' || kind === 'image' ? `${at}: ${kind === 'url' ? 'link' : kind} address not allowed` : `${at}: expected ${describe(kind)}`);
    return value;
  };

  /** The declared props of an object; undefined when a required one is missing. */
  const props = (source: Record<string, unknown>, fields: UiFields, at: string, skip: string[] = []): Record<string, unknown> | undefined => {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(source)) {
      if (skip.includes(key)) continue;
      const field: UiField | undefined = Object.hasOwn(fields, key) ? fields[key] : undefined;
      if (!field) { problems.push(`${at}.${key}: not a prop of this component`); continue; }
      // What a component lists as its `items` is drawn as elements of their own.
      const value = coerce(source[key], field.kind, `${at}.${key}`, key === 'items' ? 'nodes' : 'values');
      if (field.bounds && typeof value === 'number' && (value < field.bounds[0] || value > field.bounds[1])) {
        problems.push(`${at}.${key}: expected ${field.bounds.join(' to ')}`);
        continue;
      }
      if (key === 'action' && (value === '' || (actions && (typeof value !== 'string' || !actions.has(value))))) {
        problems.push(`${at}.action: undeclared action`);
        continue;
      }
      if (value !== undefined && !(key === 'params' && actions?.size === 0)) out[key] = value;
    }
    // Amounts in a currency that cannot be read are plain numbers, never those of the default one.
    if (out['type'] === 'currency' && source['currency'] && !out['currency']) out['type'] = 'number';
    for (const [key, field] of Object.entries(fields)) {
      if (field.required && out[key] === undefined) { problems.push(`${at}.${key}: required`); return undefined; }
    }
    return out;
  };

  const node = (source: unknown, at: string, depth: number, parent?: string, inForm = false, only?: string): UiNode | undefined => {
    if (!room('nodes', at)) return undefined;
    if (only && (!isObject(source) || source['type'] !== only)) {
      if (!isOpen(source)) problems.push(`${at}: ${parent} takes only ${only} children`);
      return undefined;
    }
    if (!isObject(source)) { problems.push(`${at}: expected a component`); return undefined; }
    const type = Object.hasOwn(source, 'type') ? source['type'] : undefined;
    const spec: UiComponent | undefined = typeof type === 'string' ? component(type) : undefined;
    if (typeof type !== 'string' || !isUiType(type) || !spec) { if (!isOpen(source) || type !== undefined) problems.push(`${at}: unknown component ${JSON.stringify(type)}`); return undefined; }
    if (types && (!types.has(String(type)) || (spec.only && !types.has(spec.only)))) { problems.push(`${at}: component ${String(type)} not allowed`); return undefined; }
    if (inForm && type === 'form') { problems.push(`${at}: forms cannot be nested`); return undefined; }
    if (spec.within && parent !== spec.within) { problems.push(`${at}: ${String(type)} belongs inside ${spec.within}`); return undefined; }
    if (depth > maxDepth) { problems.push(`${at}: nested too deep`); return undefined; }
    if (type === 'input' && source['kind'] === 'password') {
      problems.push(`${at}: password fields are not allowed`);
      return undefined;
    }
    const partial = isOpen(source);
    // Still arriving: containers and running text show what there is; a chart or a table waits until it is whole.
    if (partial && !spec.stream) return undefined;
    const before = problems.length;
    const clean = props(source, spec.props, `${at}(${String(type)})`, ['type', 'children']);
    if (partial) problems.length = before;
    if (!clean) return undefined;
    const { rows, width, given } = gridOf(clean);
    const empty = rows.length * width - given;
    if (empty > 0 && !room('values', `${at}(${String(type)})`, empty)) rows.splice(-Math.ceil(-left.values / width));
    const out: UiNode = { ...clean, type };
    if (spec.children) {
      const kids = source['children'];
      const items = kids === undefined || kids === null ? [] : Array.isArray(kids) ? kids : [kids];
      out.children = [];
      for (const [i, kid] of items.entries()) {
        if (left.nodes < 0) break;
        const path = `${at}.children[${i}]`;
        // A text is drawn as a paragraph and counts like any other component.
        const child = typeof kid === 'string' && !spec.only ? room('nodes', path) && kid : node(kid, path, depth + 1, String(type), inForm || type === 'form', spec.only);
        if (child) out.children.push(child);
      }
    } else if (source['children'] !== undefined) problems.push(`${at}(${String(type)}): takes no children`);
    if (partial) markOpen(out);
    return out;
  };

  const input = uiOf(value);
  const items = Array.isArray(input) ? input : [input];
  const nodes: UiNode[] = [];
  for (const [i, item] of items.entries()) {
    const result = node(item, Array.isArray(input) ? `[${i}]` : 'ui', 1);
    if (result) nodes.push(result);
    if (left.nodes < 0) break;
  }
  return { nodes, problems };
}
