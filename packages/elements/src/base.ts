import { css, LitElement, type PropertyDeclarations, type PropertyValues } from 'lit';
import foundationCss from './styles/foundation';

export type Tone = 'accent' | 'secondary' | 'neutral' | 'success' | 'warning' | 'danger' | 'info';
export type Size = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type Variant = 'solid' | 'soft' | 'outline' | 'ghost' | 'link';
export type Surface = 'flat' | 'outline' | 'gradient' | 'glass' | 'neumorphic';
export type Radius = 'none' | 'sharp' | 'rounded' | 'soft' | 'pill';
export type Density = 'compact' | 'comfortable' | 'spacious';
export type Motion = 'none' | 'reduced' | 'full';

/**
 * `HTMLElement` that is safe to extend during SSR (Node/Bun have no DOM). Classes are only
 * *declared* on the server; `define()` registers them in the browser.
 */
const NativeElement = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;
export class SafeHTMLElement extends NativeElement {
  constructor() {
    super();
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

/** Attributes that establish inherited token context; mirrored to `data-*` on the host. */
const CONTEXT_ATTRS = ['tone', 'surface', 'radius', 'density', 'motion', 'elevation'] as const;

/**
 * Base class for every Prismora element.
 * - `tone`, `surface`, `radius`, `density`, `motion`, `elevation` are mirrored to `data-*` on the host,
 *   so the page's theme CSS supplies the right inherited tokens to the shadow tree and to descendants.
 * - Unset props fall back to theme-level defaults: `--pm-default-<component>-<prop>` custom properties.
 */
export class PmElement extends LitElement {
  // `hidden` must win over each element's own :host display (the browser's [hidden] rule loses to :host styles).
  static override styles = [foundationCss, css`:host([hidden]) { display: none !important; }`];
  /** Component name used for `--pm-default-<name>-<prop>` lookups. */
  static componentName = '';

  static override properties: PropertyDeclarations = {
    tone: { reflect: true },
    surface: { reflect: true },
    radius: { reflect: true },
    density: { reflect: true },
    motion: { reflect: true },
    elevation: { reflect: true },
  };

  /** Colour role. Inherited by descendants unless they set their own. */
  declare tone?: Tone;
  /** Surface style override for this component (and its descendants). */
  declare surface?: Surface;
  declare radius?: Radius;
  declare density?: Density;
  declare motion?: Motion;
  declare elevation?: '0' | '1' | '2' | '3' | '4' | '5';

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    // First render: unset context props fall back to `--pm-default-<component>-<prop>` theme defaults.
    const first = !this.hasUpdated;
    const style = first && (this.constructor as typeof PmElement).componentName && typeof getComputedStyle !== 'undefined'
      ? getComputedStyle(this) : undefined;
    for (const key of CONTEXT_ATTRS) {
      if (!first && !changed.has(key)) continue;
      const value = this[key] ?? (style ? this.defaultFor(key, style) : undefined);
      if (value) this.setAttribute(`data-${key}`, String(value));
      else if (!first) this.removeAttribute(`data-${key}`);
    }
  }

  /** Read a theme-level default, e.g. `defaultFor('variant')` → `--pm-default-button-variant`. */
  protected defaultFor(prop: string, style?: CSSStyleDeclaration): string | undefined {
    const name = (this.constructor as typeof PmElement).componentName;
    if (!name || typeof getComputedStyle === 'undefined' || !this.isConnected) return undefined;
    const v = (style ?? getComputedStyle(this)).getPropertyValue(`--pm-default-${name}-${prop}`).trim();
    return v || undefined;
  }

  /** Dispatch a composed, bubbling custom event. */
  protected emit<T>(name: string, detail?: T, opts: EventInit = {}): boolean {
    return this.dispatchEvent(
      new CustomEvent(name, { detail, bubbles: true, composed: true, cancelable: true, ...opts }),
    );
  }
}

export { nextId } from './id';
