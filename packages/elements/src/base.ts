import { css, LitElement, type PropertyDeclarations, type PropertyValues } from 'lit';
import foundationCss from './styles/foundation';
import { attributeProperties } from './attribute-properties';
import { watchInputModality } from './input-modality';

export type Tone = 'accent' | 'secondary' | 'neutral' | 'success' | 'warning' | 'danger' | 'info';
/** The sizes every element that has a `size` takes, smallest first. */
export const SIZES = ['xs', 'sm', 'md', 'lg', 'xl'] as const;
export type Size = (typeof SIZES)[number];
/** The looks of a button and of every element drawn like one (`variant`). */
export const VARIANTS = ['solid', 'soft', 'outline', 'ghost', 'link'] as const;
export type Variant = (typeof VARIANTS)[number];
export type Surface = 'flat' | 'outline' | 'gradient' | 'glass' | 'neumorphic';
export type Radius = 'none' | 'sharp' | 'rounded' | 'soft' | 'pill';
export type Density = 'compact' | 'comfortable' | 'spacious';
export type Motion = 'none' | 'reduced' | 'full';
export type Elevation = '0' | '1' | '2' | '3' | '4' | '5';

/**
 * `HTMLElement` that is safe to extend during SSR (Node/Bun have no DOM). Classes are only
 * *declared* on the server; `define()` registers them in the browser.
 */
const NativeElement = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

/**
 * `addEventListener` / `removeEventListener` of an element `T` that fires the events of map `E`: a listener for one
 * of them gets a `CustomEvent` with its detail (`el.addEventListener('pm-change', (e) => e.detail.value)`), and the
 * DOM's own overloads (`'click'`, any other name) work as before.
 */
export interface EventListeners<T, E> {
  add<K extends keyof E & string>(type: K, listener: (this: T, ev: CustomEvent<E[K]>) => unknown, options?: boolean | AddEventListenerOptions): void;
  add<K extends keyof HTMLElementEventMap>(type: K, listener: (this: T, ev: HTMLElementEventMap[K]) => unknown, options?: boolean | AddEventListenerOptions): void;
  add(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions): void;
  remove<K extends keyof E & string>(type: K, listener: (this: T, ev: CustomEvent<E[K]>) => unknown, options?: boolean | EventListenerOptions): void;
  remove<K extends keyof HTMLElementEventMap>(type: K, listener: (this: T, ev: HTMLElementEventMap[K]) => unknown, options?: boolean | EventListenerOptions): void;
  remove(type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions): void;
}

/**
 * A light-DOM element that fires the events of map `E` (`class PmMenu extends SafeHTMLElement<PmMenuEvents>`): its
 * listeners are typed by the map. Type only: the class is the same for every `E`.
 */
export interface SafeHTMLElement<E extends object = Record<never, never>> {
  addEventListener: EventListeners<this, E>['add'];
  removeEventListener: EventListeners<this, E>['remove'];
}
// biome-ignore lint/correctness/noUnusedVariables: E types the listeners, in the interface of the same name above.
export class SafeHTMLElement<E extends object = Record<never, never>> extends NativeElement {
  constructor() {
    super();
    watchInputModality();
    // A framework may have set properties before the element was defined (elements loaded in a later chunk, or
    // hydration). Those sit on the instance and hide the accessors: hand them to the accessors once the class is
    // ready. (Elements built on Lit get the same from Lit.)
    const early = Object.keys(this);
    if (early.length) queueMicrotask(() => {
      const self = this as unknown as Record<string, unknown>;
      for (const key of early) {
        const value = self[key];
        delete self[key];
        try { self[key] = value; } catch { /* the class only reads this one */ }
      }
    });
  }
}

/** Layer order, shadow reset, tone context and utilities: shared by every shadow root (one constructable sheet). */
export const sharedStyles = foundationCss;

export { adoptDocumentStyles, defineElement } from './register';

// CSS custom properties cascade automatically. Defaults mirrored into attributes also need to
// follow a replacement stylesheet or a change of theme. Share one observer per document.
const themes = new WeakMap<Document, Set<() => void>>();
function watchTheme(doc: Document, refresh: () => void) {
  let subscribers = themes.get(doc);
  if (!subscribers) {
    const callbacks = new Set<() => void>();
    themes.set(doc, subscribers = callbacks);
    const update = () => { for (const fn of callbacks) fn(); };
    const changes = new MutationObserver(update);
    changes.observe(doc.head, { childList: true, subtree: true, characterData: true });
    changes.observe(doc.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-mode'] });
    const scopes = new MutationObserver(update);
    scopes.observe(doc.body, { attributes: true, subtree: true, attributeFilter: ['data-theme', 'data-mode'] });
    doc.addEventListener('load', (e) => {
      if (e.target instanceof HTMLLinkElement && e.target.rel === 'stylesheet') update();
    }, true);
  }
  subscribers.add(refresh);
  return () => subscribers.delete(refresh);
}

/** Attributes that establish inherited token context; mirrored to `data-*` on the host. */
export const CONTEXT_ATTRS = ['tone', 'surface', 'radius', 'density', 'motion', 'elevation'] as const;
export type ContextAttr = (typeof CONTEXT_ATTRS)[number];

/** The per-instance theme properties: on every `PmElement`, and on a light-DOM element through `contextAttributes`. */
export interface ContextProps {
  /** Colour role. Inherited by descendants unless they set their own. */
  tone?: Tone | undefined;
  /** Surface style override for this component (and its descendants). */
  surface?: Surface | undefined;
  /** Corner radius override for this component (and its descendants). */
  radius?: Radius | undefined;
  /** Spacing density override for this component (and its descendants). */
  density?: Density | undefined;
  /** Motion override for this component (and its descendants). */
  motion?: Motion | undefined;
  /** Shadow depth override for this component (and its descendants). */
  elevation?: Elevation | undefined;
}

/** Write a context value to its `data-*` twin on the host, which the theme CSS keys on; no value removes it. */
export function mirrorContext(host: Element, key: ContextAttr, value: unknown): void {
  if (value !== undefined && value !== null && value !== '') host.setAttribute(`data-${key}`, String(value));
  else host.removeAttribute(`data-${key}`);
}

/**
 * Give an element that is not built on `PmElement` (the light-DOM ones: `pm-popover`, `pm-menu`, `pm-app`…) the same
 * per-instance theme attributes: `tone`, `surface`, `radius`, `density`, `motion` and `elevation`, as attributes and
 * properties, each mirrored to `data-*` on the element. Call it before the element is defined, and declare the types
 * with `export interface PmX extends ContextProps {}`.
 */
export function contextAttributes(ctor: typeof SafeHTMLElement, keys: readonly ContextAttr[] = CONTEXT_ATTRS): void {
  attributeProperties(ctor, Object.fromEntries(keys.map((k) => [k, String])));
  const statics = ctor as unknown as { observedAttributes?: readonly string[] | undefined };
  const observed = [...(statics.observedAttributes ?? []), ...keys];
  Object.defineProperty(ctor, 'observedAttributes', { configurable: true, get: () => observed });
  const proto = ctor.prototype as HTMLElement & { attributeChangedCallback?(name: string, old: string | null, value: string | null): void };
  const own = proto.attributeChangedCallback;
  proto.attributeChangedCallback = function (this: HTMLElement, name: string, old: string | null, value: string | null) {
    if ((keys as readonly string[]).includes(name)) mirrorContext(this, name as ContextAttr, value);
    else own?.call(this, name, old, value);
  };
}

/** What each property of a component is before anything sets it, read once from an instance that is never used. */
const INITIAL = new WeakMap<typeof PmElement, Record<string, unknown>>();
function initialOf(ctor: typeof PmElement): Record<string, unknown> {
  let initial = INITIAL.get(ctor);
  if (!initial) {
    initial = {};
    try {
      const fresh = new ctor() as unknown as Record<string, unknown>;
      for (const key of ctor.elementProperties.keys()) if (typeof key === 'string') initial[key] = fresh[key] ?? undefined;
    } catch { /* cannot be constructed here (not registered): properties go back to undefined */ }
    INITIAL.set(ctor, initial);
  }
  return initial;
}

/** A list or record a component starts with is its own: two elements never share one. */
const fresh = (value: unknown): unknown => (Array.isArray(value) ? [...value] : value && Object.getPrototypeOf(value) === Object.prototype ? { ...(value as object) } : value);

/** Listeners typed by the element's event map: `el.addEventListener('pm-change', (e) => e.detail.value)`. */
export interface PmElement<E extends object = Record<never, never>> {
  addEventListener: EventListeners<this, E>['add'];
  removeEventListener: EventListeners<this, E>['remove'];
}

/**
 * Base class for every Prismora element.
 * - `tone`, `surface`, `radius`, `density`, `motion`, `elevation` are mirrored to `data-*` on the host,
 *   so the page's theme CSS supplies the right inherited tokens to the shadow tree and to descendants.
 * - Unset props fall back to theme-level defaults: `--pm-default-<component>-<prop>` custom properties.
 */
export class PmElement<E extends object = Record<never, never>> extends LitElement {
  // `hidden` must win over each element's own :host display (the browser's [hidden] rule loses to :host styles).
  // An element's own icons are on the icon scale (16 and 20 px at the default, following --pm-icon-base); a
  // component's CSS that sizes them wins (no specificity here).
  static override styles = [foundationCss, css`:host([hidden]) { display: none !important; }
    :where(svg[viewBox="0 0 24 24"][width="16"]) { inline-size: var(--pm-icon-sm); block-size: var(--pm-icon-sm); }
    :where(svg[viewBox="0 0 24 24"][width="20"]) { inline-size: var(--pm-icon-md); block-size: var(--pm-icon-md); }`];
  /** Component name used for `--pm-default-<name>-<prop>` lookups. */
  static componentName = '';
  /**
   * The props besides the context ones that a theme may give a default (`components: { tabs: { variant: 'pills' } }`).
   * Each is mirrored, as written or from the theme, to `data-<prop>` on the host, and every style (the element's own
   * and the page's) keys on that and never on the written attribute: a default from the theme draws exactly as the
   * same value written on the element.
   */
  static themed: readonly string[] = [];

  static override properties: PropertyDeclarations = {
    tone: { reflect: true },
    surface: { reflect: true },
    radius: { reflect: true },
    density: { reflect: true },
    motion: { reflect: true },
    elevation: { reflect: true },
  };

  /** Colour role. Inherited by descendants unless they set their own. */
  declare tone?: Tone | undefined;
  /** Surface style override for this component (and its descendants). */
  declare surface?: Surface | undefined;
  /** Corner radius override for this component (and its descendants). */
  declare radius?: Radius | undefined;
  /** Spacing density override for this component (and its descendants). */
  declare density?: Density | undefined;
  /** Motion override for this component (and its descendants). */
  declare motion?: Motion | undefined;
  /** Shadow depth override for this component (and its descendants). */
  declare elevation?: Elevation | undefined;
  /**
   * Type only: the events this element fires and their detail.
   * @ignore Not a property: it stays out of custom-elements.json.
   */
  declare readonly $events: E;

  /** True while Lit reflects properties to attributes (the first half of `update`). */
  #reflecting = false;
  protected override update(changed: PropertyValues): void {
    this.#reflecting = true;
    try { super.update(changed); } finally { this.#reflecting = false; }
  }

  /**
   * A removed attribute puts its property back to what the component starts with. Lit alone leaves `null` there,
   * which no component expects of a string or a number: frameworks remove an attribute to say "not set".
   * The same for a list attribute whose text is not a list (`{}`, a word): the component keeps a list.
   */
  override attributeChangedCallback(name: string, old: string | null, value: string | null): void {
    super.attributeChangedCallback(name, old, value);
    const ctor = this.constructor as typeof PmElement;
    for (const [key, options] of ctor.elementProperties) {
      if (typeof key !== 'string' || options.attribute === false || (typeof options.attribute === 'string' ? options.attribute : key.toLowerCase()) !== name) continue;
      const self = this as unknown as Record<string, unknown>;
      if (value !== null && (options.type !== Array || Array.isArray(self[key]))) return;
      const initial = initialOf(ctor)[key];
      const reset = () => { if (self[key] === null || value !== null) self[key] = fresh(initial); };
      // While the element is writing its properties to its attributes, the removal is a `null` property being
      // reflected: a change made now would be dropped, so the property goes back once the update is over. Only
      // where there is something to go back to: an element that starts with nothing and sets `null` itself (a
      // list row that closed) means it, and a second change would fire its event twice.
      // Any other time it goes back at once: no render ever sees the `null`.
      if (!this.#reflecting) reset(); else if (initial != null || value !== null) void this.updateComplete.then(reset);
      return;
    }
  }

  /** @ignore */
  #unwatch?: () => void;
  /** @ignore */
  #defaults = true;
  /** @ignore */
  #refresh = () => {
    if (!this.isConnected || !this.hasUpdated) return;
    const style = getComputedStyle(this);
    for (const key of [...CONTEXT_ATTRS, ...(this.constructor as typeof PmElement).themed]) {
      const own: unknown = Reflect.get(this, key);
      if (own != null && own !== '') continue;
      if ((this.defaultFor(key, style) ?? null) !== this.getAttribute('data-' + key)) {
        this.#defaults = true;
        this.requestUpdate();
        return;
      }
    }
  };

  override connectedCallback() {
    super.connectedCallback();
    if (typeof MutationObserver === 'undefined' || !this.ownerDocument.body) return;
    this.#unwatch = watchTheme(this.ownerDocument, this.#refresh);
    this.#refresh();
  }

  override disconnectedCallback() {
    this.#unwatch?.();
    super.disconnectedCallback();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (!this.hasUpdated) watchInputModality();
    super.willUpdate(changed);
    // First render: unset context props fall back to `--pm-default-<component>-<prop>` theme defaults.
    const first = !this.hasUpdated;
    const defaults = this.#defaults;
    this.#defaults = false;
    const style = (first || defaults) && (this.constructor as typeof PmElement).componentName && typeof getComputedStyle !== 'undefined'
      ? getComputedStyle(this) : undefined;
    for (const key of CONTEXT_ATTRS) {
      if (!first && !defaults && !changed.has(key)) continue;
      const value = this[key] ?? this.defaultFor(key, style);
      if (value || !first) mirrorContext(this, key, value);
    }
    const changedKeys: ReadonlyMap<PropertyKey, unknown> = changed;
    for (const key of (this.constructor as typeof PmElement).themed) {
      if (!first && !defaults && !changedKeys.has(key)) continue;
      const own: unknown = Reflect.get(this, key);
      const value = own !== undefined && own !== null && own !== '' ? String(own) : this.defaultFor(key, style);
      if (value) this.setAttribute(`data-${key}`, value);
      else this.removeAttribute(`data-${key}`);
    }
  }

  /** What a themed prop is: as written on the element, else the theme's default for it (see `themed`). */
  protected themedValue(prop: string): string | undefined {
    return this.getAttribute(`data-${prop}`) ?? undefined;
  }

  /** Read a theme-level default, e.g. `defaultFor('variant')` → `--pm-default-button-variant`. */
  protected defaultFor(prop: string, style?: CSSStyleDeclaration): string | undefined {
    const name = (this.constructor as typeof PmElement).componentName;
    if (!name || typeof getComputedStyle === 'undefined' || !this.isConnected) return undefined;
    const v = (style ?? getComputedStyle(this)).getPropertyValue(`--pm-default-${name}-${prop}`).trim();
    return v || undefined;
  }

  /** An update is being worked out: asking for it from inside one would start it again. */
  #updating = false;
  protected override performUpdate(): void {
    if (this.#updating) return;
    this.#updating = true;
    try { void super.performUpdate(); } finally { this.#updating = false; }
  }

  /**
   * Draw a waiting change now, not after this task: what the element tells the page (a form value, its validity)
   * is then of the properties it has at this moment. Nothing happens when nothing waits or before the first draw.
   */
  protected settle(): void {
    if (this.isUpdatePending && this.hasUpdated) this.performUpdate();
  }

  /** Dispatch a composed, bubbling custom event. */
  protected emit<K extends keyof E & string>(name: K, detail?: E[K], opts: EventInit = {}): boolean {
    return this.dispatchEvent(
      new CustomEvent(name, { detail, bubbles: true, composed: true, cancelable: true, ...opts }),
    );
  }
}

/** The `detail` of an event of an element: `EventDetail<PmInput, 'pm-change'>` is `{ value: string }`. */
export type EventDetail<T, K extends string> = T extends { readonly $events: infer E } ? (K extends keyof E ? E[K] : unknown) : unknown;

export { nextId } from './id';
