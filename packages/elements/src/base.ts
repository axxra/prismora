import { adoptStyles, css, defaultConverter, isServer, LitElement, type PropertyDeclarations, type PropertyValues } from 'lit';
import foundationCss from './styles/foundation';
import toneCss from './styles/tone';
import utilities from './styles/utilities';
import { CONTEXT_ATTRS } from './light-element';
export { SafeHTMLElement, CONTEXT_ATTRS, type ContextAttr, mirrorContext, contextAttributes } from './light-element';
import { afterTask, lookFirst } from './look';
import { endless } from './attribute-properties';
import { watchTheme } from './watch-ancestors';
import { usable } from './warn';
import { watchInputModality } from './input-modality';
import { tuneOf } from './tuned';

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

/** All shadow rules for custom components. Built-ins include only the parts their templates use. */
const allStyles = () => css`${foundationCss}${utilities}${toneCss}`;
export const sharedStyles = /* @__PURE__ */ allStyles();

export { adoptDocumentStyles, defineElement } from './register';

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

/** What each property of a component is before anything sets it, read once from an instance that is never used. */
const INITIAL = new WeakMap<typeof PmElement, Map<PropertyKey, unknown>>();
function initialOf(ctor: typeof PmElement, name: PropertyKey, given: unknown): unknown {
  let initial = INITIAL.get(ctor);
  if (!initial) {
    // Kept before it is filled: a constructor that writes `null` comes back here, and means it.
    INITIAL.set(ctor, initial = new Map());
    try {
      const fresh = new ctor();
      for (const key of ctor.elementProperties.keys()) initial.set(key, Reflect.get(fresh, key));
    } catch {
      // Not registered, or this is the constructor of one that the browser upgrades: ask again next time.
      INITIAL.delete(ctor);
    }
  }
  const value = initial.has(name) ? initial.get(name) : given;
  // A list or record a component starts with is its own: two elements never share one.
  return Array.isArray(value) ? [...value] : value && Object.getPrototypeOf(value) === Object.prototype ? { ...value } : value;
}

/** The classes whose properties take what their attributes take already, and Lit's own, where ours end. */
const adapted = new WeakSet<object>([LitElement]);

/** Let one property take what its attribute takes: see `PmElement.takeAttributes`. */
function takeAttribute(ctor: typeof PmElement, name: string): void {
  const { attribute, converter, noAccessor, state, type: declared } = ctor.getPropertyOptions(name);
  const own = Object.getOwnPropertyDescriptor(ctor.prototype, name);
  const set = own?.set;
  const read = typeof converter === 'function' ? converter : converter?.fromAttribute ?? defaultConverter.fromAttribute;
  if (!set || !read || noAccessor || state) return;
  const type = declared ?? (converter ? undefined : String);
  const asAttribute = (value: unknown) => {
    if (attribute === false) return value === false && type !== Boolean ? undefined : value;
    if (value == null || (type === Number && typeof value === 'number')) return value;
    if (typeof value === 'boolean') return !type || type === Boolean ? value : value ? read('', type) : undefined;
    const written = typeof value === 'number' ? type && type !== Boolean : typeof value === 'string' || type === String || type === Number;
    return written ? read(String(value), type) : value;
  };
  Object.defineProperty(ctor.prototype, name, { ...own, set(this: PmElement, value: unknown) {
    const taken = asAttribute(value);
    const none = taken == null || (type === Array && !Array.isArray(taken))
      // With `Number` itself as its converter a property has a use for what is no number.
      || (type === Number && converter !== Number && usable(this, typeof attribute === 'string' ? attribute : name.toLowerCase(), taken,
        typeof taken !== 'number' || (converter === endless ? !Number.isNaN(taken) : Number.isFinite(taken))) === undefined);
    set.call(this, none ? initialOf(this.constructor as typeof PmElement, name, value) : taken);
  } });
}

/** Listeners typed by the element's event map: `el.addEventListener('pm-change', (e) => e.detail.value)`. */
export interface PmElement<E extends object = Record<never, never>> {
  addEventListener: EventListeners<this, E>['add'];
  removeEventListener: EventListeners<this, E>['remove'];
}

/**
 * Base class for Prismora’s shadow elements.
 * - `tone`, `surface`, `radius`, `density`, `motion`, `elevation` are mirrored to `data-*` on the host,
 *   so the page's theme CSS supplies the right inherited tokens to the shadow tree and to descendants.
 * - Unset props fall back to theme-level defaults: `--pm-default-<component>-<prop>` custom properties.
 */
export class PmElement<E extends object = Record<never, never>> extends LitElement {
  // `hidden` must win over each element's own :host display (the browser's [hidden] rule loses to :host styles).
  // An element's own icons are on the icon scale (16 and 20 px at the default, following --pm-icon-base): the size of
  // the control they stand in, which says it for its icons (--pm-icon-size). Their lines are as wide as a named icon's.
  static override styles = [foundationCss, css`:host([hidden]) { display: none !important; }
    :where(svg[viewBox="0 0 24 24"][width="16"]) { inline-size: var(--pm-icon-size, var(--pm-icon-sm)); block-size: var(--pm-icon-size, var(--pm-icon-sm)); }
    :where(svg[viewBox="0 0 24 24"][width="20"]) { inline-size: var(--pm-icon-md); block-size: var(--pm-icon-md); }
    :where(svg[viewBox="0 0 24 24"][stroke-width="2"]) { stroke-width: var(--pm-icon-stroke, 2); }`];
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

  /**
   * A property takes what its attribute takes. A framework decides by itself which of the two it sets, and it writes
   * `null` or `undefined` for a prop that is gone:
   * - Text is read as in the attribute: `words="fast|easy"` in a template of Vue, Svelte or React is a property. The
   *   empty text is on for a boolean: that is what Vue makes of `inverse` alone.
   * - Where a text or a number belongs, whatever else is given is written out first, as the browser does for an
   *   attribute: a number in `label`, a list of messages in `error`. A number is, where a list belongs, too.
   * - Where no yes or no belongs, `true` is the attribute without a value (`collapse` alone in JSX) and `false` is none
   *   (`max={limited && 5}`).
   * - A property with a converter and no type reads its text only, and takes the rest as it is: a yes or no in `mobile`,
   *   a list in the `value` of a transfer list.
   * - Nothing, what is no list where a list belongs, and what is no finite number where a number belongs, is what the
   *   component starts with (the console says once which number that was). Lit alone leaves `null` or `NaN` there, and
   *   no component expects that of a text or a number.
   * Without an attribute only the start value is left of this: for nothing, and for a `false` that does not belong there.
   *
   * `defineShadow` calls this for Prismora's own elements. What an application declares in a class of its own keeps
   * Lit's rules: there a property without a type holds anything.
   * @ignore
   */
  static takeAttributes(): void {
    this.finalize();
    for (let ctor: typeof PmElement = this; !adapted.has(ctor); ctor = Object.getPrototypeOf(ctor)) {
      adapted.add(ctor);
      if (Object.hasOwn(ctor, 'properties')) for (const name of Object.keys(ctor.properties)) takeAttribute(ctor, name);
    }
  }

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

  /**
   * The children cannot be looked at: on a server, and in the first browser render of its markup. Draw the box of
   * every slot then, so that what is in it shows before the script; the next render leaves the empty ones out.
   * @ignore
   */
  protected get blind(): boolean { return isServer; }

  protected override createRenderRoot(): HTMLElement | DocumentFragment {
    const root = this.shadowRoot;
    if (!root) return super.createRenderRoot();
    // A server drew this. Without `@prismora/elements/hydrate` nothing takes it over, and it would stay next to what
    // the element draws.
    root.replaceChildren();
    adoptStyles(root, (this.constructor as typeof PmElement).elementStyles);
    return root;
  }

  /** @ignore */
  #unwatch: (() => void) | undefined;
  override connectedCallback() {
    super.connectedCallback();
    if (!this.ownerDocument?.head || typeof MutationObserver === 'undefined' || !(this.constructor as typeof PmElement).componentName) return;
    this.#defaults = this.ownerDocument.defaultView?.getComputedStyle(this);
    // Not now, where each element would have the browser style everything that was put in before it.
    afterTask(this.#refresh);
    if (this.hasUpdated) this.requestUpdate();
  }

  override disconnectedCallback() {
    this.#unwatch?.();
    this.#unwatch = undefined;
    this.#defaults = undefined;
    super.disconnectedCallback();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    if (!this.hasUpdated) watchInputModality();
    // A parent creates its slots on first render. Watch the assigned path, not the temporary light DOM.
    if (this.#defaults) this.#unwatch ??= watchTheme(this, this.#refresh);
    lookFirst(this.#refresh);
    // The parent may have assigned a property after the batch read.
    this.#refresh(changed)?.();
  }

  // Read only the defaults that a property leaves unset. A theme change with the
  // same effective values should produce neither attribute writes nor a render.
  /** @ignore */
  #refresh = (changed?: ReadonlyMap<PropertyKey, unknown> | true): VoidFunction | undefined => {
    if (changed === true) { this.requestUpdate(); return; }
    // The element left the page after it was asked to look.
    if (!changed && !this.#defaults) return;
    const ctor = this.constructor as typeof PmElement;
    // A parameter in the element's own `style` (`--pm-radius`) reaches the tokens built from it.
    const tune = changed && this.hasUpdated ? undefined : tuneOf(this);
    let patch: [string, string | undefined][] | undefined = tune && [tune];
    for (const key of ctor.themed.length ? [...CONTEXT_ATTRS, ...ctor.themed] : CONTEXT_ATTRS) {
      if (changed && !changed.has(key)) continue;
      const own: unknown = Reflect.get(this, key);
      const attr = 'data-' + key;
      const next = own != null && own !== '' ? String(own) : this.defaultFor(key, this.#defaults);
      if (this.getAttribute(attr) === (next ?? null)) continue;
      if (next || this.hasUpdated || ctor.themed.includes(key)) (patch ??= []).push([attr, next]);
    }
    if (!patch) return;
    return () => {
      for (const [attr, next] of patch) {
        if (next) this.setAttribute(attr, next);
        else this.removeAttribute(attr);
      }
      if (!changed && this.hasUpdated) this.requestUpdate();
    };
  };

  /** What a themed prop is: as written on the element, else the theme's default for it (see `themed`). */
  protected themedValue(prop: string): string | undefined {
    return this.getAttribute(`data-${prop}`) ?? undefined;
  }

  // The declaration stays live. Reuse it until disconnect, when the next document may be different.
  /** @ignore */
  #defaults: CSSStyleDeclaration | undefined;

  /** Read a theme-level default, e.g. `defaultFor('variant')` → `--pm-default-button-variant`. */
  protected defaultFor(prop: string, style?: CSSStyleDeclaration): string | undefined {
    const name = (this.constructor as typeof PmElement).componentName;
    return (style ?? this.#defaults)?.getPropertyValue(`--pm-default-${name}-${prop}`).trim() || undefined;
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

  /** Dispatch a composed, bubbling custom event. `{ cancelable: true }` where the answer is read, and only there: an app sees in `event.cancelable` whether it can stop what comes next. */
  protected emit<K extends keyof E & string>(name: K, detail?: E[K], opts: EventInit = {}): boolean {
    return this.dispatchEvent(
      new CustomEvent(name, { detail, bubbles: true, composed: true, ...opts }),
    );
  }
}

/** The `detail` of an event of an element: `EventDetail<PmInput, 'pm-change'>` is `{ value: string }`. */
export type EventDetail<T, K extends string> = T extends { readonly $events: infer E } ? (K extends keyof E ? E[K] : unknown) : unknown;

export { nextId } from './id';
