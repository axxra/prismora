/**
 * The live preview shared by the template pages and the component pages: a toolbar (device, phone layout, colour
 * mode, appearance, full screen), a device frame, and an iframe that shows `/…/preview` with those options.
 *
 * The page in the iframe has its own viewport, so a phone width gives the real phone layout (bottom sheets, tab
 * bar). It gets the options from its frame (`postMessage`) or, opened alone, from its address.
 */
import { isRecord } from '@prismora/elements/utils/validate';
import { STYLE_CONTROLS } from '@prismora/elements/theme';
import type { ApiAttribute } from './api';
import type { SiteLook } from './site-mode';

export interface PreviewOptions { mode: 'light' | 'dark'; theme: string; surface: string; radius: string; density: string; mobile: 'native' | 'web'; state?: 'ready' | 'loading' | 'empty' | 'error' | undefined }

/** A preview drawn as the site around it is (a gallery card, its full-screen dialog): its look, the web layout. */
export const lookOptions = (look: SiteLook): PreviewOptions => ({ ...look, theme: look.theme || 'default', mobile: 'web' });

/** Real device sizes; the frame is scaled down to fit the stage, never clipped. Desktop is the page's own width. */
export const DEVICES = [
  { value: 'desktop', label: 'Desktop', width: 0, height: 0 },
  { value: 'tablet', label: 'Tablet', width: 820, height: 1180 },
  { value: 'phone', label: 'Phone', width: 390, height: 844 },
] as const;
export type Device = (typeof DEVICES)[number]['value'];

/* ---- Inside the preview page ---- */

/** Options as they arrive: from a message or an address, so nothing about them is trusted. */
export type IncomingOptions = Partial<Record<'mode' | 'theme' | 'surface' | 'radius' | 'density' | 'mobile' | 'dir' | 'state', string | null | undefined>>;
const KEYS = ['mode', 'theme', 'surface', 'radius', 'density', 'mobile', 'dir', 'state'] as const;
const token = (v: unknown) => (typeof v === 'string' && /^[a-z0-9-]{1,32}$/.test(v) ? v : undefined);

/**
 * The corners and density of a preview are numbers, the theme's parameters (`--pm-radius` in pixels, `--pm-density`
 * as a factor); '' is the theme's own. Their ranges are the style controls'.
 */
export const PREVIEW_TUNES = {
  radius: STYLE_CONTROLS.find((c) => c.token === '--pm-radius'),
  density: STYLE_CONTROLS.find((c) => c.token === '--pm-density'),
} as const;

/** A number in the parameter's range, as CSS, or nothing for anything else ('', a name, junk). */
export function tuneValue(k: keyof typeof PREVIEW_TUNES, v: unknown): string | undefined {
  const c = PREVIEW_TUNES[k];
  if (!c || typeof v !== 'string' || !/^\d{1,3}(\.\d{1,3})?$/.test(v)) return undefined;
  const n = Number(v);
  return n >= c.min && n <= c.max ? `${n}${c.unit}` : undefined;
}

/** Draw a preview's corners and density on an element: the parameters set inline, `data-tune` so the tokens follow. */
export function applyTune(el: HTMLElement, options: Pick<IncomingOptions, 'radius' | 'density'>): void {
  let any = false;
  for (const k of ['radius', 'density'] as const) {
    const token = PREVIEW_TUNES[k]?.token;
    if (!token) continue;
    const v = tuneValue(k, options[k]);
    if (v) any = true;
    if (el.style.getPropertyValue(token) === (v ?? '')) continue;
    if (v) el.style.setProperty(token, v); else el.style.removeProperty(token);
  }
  el.toggleAttribute('data-tune', any);
}

/** The same as a style attribute, for markup. */
export function tuneStyle(options: Pick<IncomingOptions, 'radius' | 'density'>): string | undefined {
  const parts = (['radius', 'density'] as const).flatMap((k) => { const v = tuneValue(k, options[k]); const t = PREVIEW_TUNES[k]?.token; return v && t ? [`${t}: ${v}`] : []; });
  return parts.length ? parts.join('; ') : undefined;
}

/** `?mode=dark&theme=…&surface=…&radius=…&density=…&mobile=native|web&state=loading|empty|error`, or nothing. */
export function optionsFromQuery(query: URLSearchParams): IncomingOptions | undefined {
  if (!KEYS.some((key) => query.has(key))) return undefined;
  return Object.fromEntries(KEYS.map((key) => [key, query.get(key)]));
}

// A same-value attribute write still calls a custom element's attributeChangedCallback.
function set(el: Element, name: string, value: string) {
  if (el.getAttribute(name) !== value) el.setAttribute(name, value);
}

/** The same options apply to the server's frame and to the hydrated preview. */
export function applyPreviewOptions(options: IncomingOptions | undefined, root = document.documentElement): void {
  if (!options) return;
  if (options.mode === 'light' || options.mode === 'dark') set(root, 'data-mode', options.mode);
  set(root, 'data-theme', token(options.theme) ?? root.dataset.theme ?? 'default');
  const v = token(options.surface);
  if (v) set(root, 'data-surface', v); else if (options.surface === '') root.removeAttribute('data-surface');
  if (options.radius !== undefined || options.density !== undefined) applyTune(root, options);
  if (options.dir === 'rtl' || options.dir === 'ltr') set(root, 'dir', options.dir);
  if (options.mobile === 'native' || options.mobile === 'web') {
    const value = options.mobile === 'native' ? '' : 'false';
    set(root, 'mobile', value);
    for (const el of root.querySelectorAll('[data-pm-preview] [mobile]')) set(el, 'mobile', value);
  }
  // The State control: every region of the page that has states shows the chosen one.
  if (options.state === 'ready' || options.state === 'loading' || options.state === 'empty' || options.state === 'error') {
    for (const el of root.querySelectorAll('[data-pm-preview] [data-state]')) set(el, 'data-state', options.state);
  }
}

/* ---- Playground props of a component (the page and its preview agree on what a prop may be) ---- */

export type PlaygroundEntry = Pick<import('@prismora/elements/catalog').CatalogEntry, 'playground' | 'choices'>
export type PropValues = Record<string, string | boolean>;

/** What the demo's own markup sets (its attributes), for the props that have a control: a switch is on or off. */
export const startProps = (controls: ApiAttribute[], written: PropValues): PropValues =>
  Object.fromEntries(controls.flatMap(({ name, type }) => { const v = written[name]; return v === undefined ? [] : [[name, type === 'boolean' ? v !== false : v]]; }));

/** The options as an address has them: only those that are set. */
export const optionsToQuery = (options: PreviewOptions): [string, string][] => Object.entries(options).flatMap(([key, value]) => (value ? [[key, String(value)]] : []));

/** The props a component page offers as controls. */
export function playgroundControls(entry: PlaygroundEntry, api: { attributes: ApiAttribute[] }): ApiAttribute[] {
  return (entry.playground ?? [])
    .map((n) => api.attributes.find((a) => a.name === n))
    .filter((a): a is ApiAttribute => !!a && (a.type === 'enum' || a.type === 'boolean' || a.type === 'number' || !!entry.choices?.[a.name]));
}
/** Options of a select control: the enum's values, or the catalog's suggestions for a free-text prop. */
export const controlOptions = (entry: PlaygroundEntry, a: ApiAttribute): readonly string[] => (a.type === 'enum' ? a.values ?? [] : entry.choices?.[a.name] ?? []);

/**
 * Prop values from outside (a message or an address) reduced to what the controls could have produced: a known
 * prop, and a boolean, a number or one of its options. Anything else is dropped, so nothing unexpected reaches the markup.
 */
export function cleanProps(controls: ApiAttribute[], entry: PlaygroundEntry, raw: unknown): PropValues {
  const out: PropValues = {};
  if (!isRecord(raw)) return out;
  for (const c of controls) {
    const v = raw[c.name];
    if (v === undefined || v === null) continue;
    if (c.type === 'boolean') { if (typeof v === 'boolean') out[c.name] = v; else if (v === '1' || v === '0') out[c.name] = v === '1'; }
    else if (v === '') out[c.name] = '';
    else if (c.type === 'number') { if (typeof v === 'string' && /^\d{1,6}(\.\d+)?$/.test(v)) out[c.name] = v; }
    else if (typeof v === 'string' && controlOptions(entry, c).includes(v)) out[c.name] = v;
  }
  return out;
}

/** The props in an address: `?p.variant=soft&p.loading=1`. */
export function propsFromQuery(query: URLSearchParams): Record<string, string> {
  return Object.fromEntries([...query].filter(([key]) => key.startsWith('p.')).map(([key, value]) => [key.slice(2), value]));
}
export function propsToQuery(values: PropValues): [string, string][] {
  return Object.entries(values).map(([key, value]) => [`p.${key}`, value === true ? '1' : value === false ? '0' : value]);
}
