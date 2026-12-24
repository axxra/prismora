import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { inheritedBoolean } from '../attribute-properties';
import { unsafeSVG } from 'lit/directives/unsafe-svg.js';
import { PmElement, defineElement } from '../base';
import { shared } from '../shared';
import iconCss from '../styles/icon';

/** `{ name, body }` — the shape exported by `@prismora/icons` (no runtime dependency on it). */
export interface IconDefinition { readonly name: string; readonly body: string }

// Page-wide: icons registered through any copy of this package reach every <pm-icon>.
const REGISTRY = shared('icons', () => new Map<string, string>());
const listeners = shared('iconListeners', () => new Set<() => void>());

/**
 * Make icons available to `<pm-icon name="…">`. Register only what you use (tree-shakable):
 * `registerIcons([check, trash])` with icons from `@prismora/icons`, or your own `{ name, body }` (24×24 viewBox).
 * For names only known at run time, see `registerIconLoader`.
 */
export function registerIcons(icons: Iterable<IconDefinition> | Record<string, IconDefinition>): void {
  const list = Symbol.iterator in Object(icons) ? (icons as Iterable<IconDefinition>) : Object.values(icons);
  for (const i of list) REGISTRY.set(i.name, i.body);
  for (const l of listeners) l();
}

/** Fetches one icon by name (`loadIcon` from `@prismora/icons/lazy`, or your own). */
export type IconLoader = (name: string) => Promise<IconDefinition | undefined>;

// Page-wide like the registry: the loader, and the names already asked for (each is fetched once).
const LOADING = shared('iconLoader', () => ({ load: undefined as IconLoader | undefined, asked: new Set<string>() }));

/**
 * Fetch icons when a `<pm-icon>` names one that is not registered: for names from data or markup.
 * Load small groups on demand using `registerIconLoader(loadIcon)` with `loadIcon` from `@prismora/icons/lazy`.
 */
export function registerIconLoader(load: IconLoader): void {
  LOADING.load = load;
  LOADING.asked = new Set();
  for (const l of listeners) l();
}

/** Ask the loader for an icon the registry does not have, once per name. */
function lookup(name?: string): string | undefined {
  if (!name) return;
  const body = REGISTRY.get(name);
  if (body) return body;
  const { load, asked } = LOADING;
  if (!load || asked.has(name)) return;
  asked.add(name);
  load(name).then((icon) => {
    // A replaced loader or a later explicit registration takes precedence.
    if (asked === LOADING.asked && icon?.name === name && !REGISTRY.has(name)) registerIcons([icon]);
  }, () => { asked.delete(name); });
  return undefined;
}

/** What points along the line (back, next, undo, send, out of here, the panel at its side): on a page that is read from right to left it points the other way. */
const ALONG = /^((arrow(-up|-down)?|chevrons?|corner-(up|down)|panel)-(left|right)|chevron-(fir|la)st|panel-left-(open|close)|(un|re)do(-2)?|reply(-all)?|forward|send(-horizontal)?|log-(in|out)|external-link|(list-)?(in|out)dent(-\w+)?)$/;

/**
 * Icon. Renders a registered stroke icon; decorative unless `label` is set.
 *
 * On a right-to-left page an icon that points along the line is mirrored: arrows and chevrons to the left and right,
 * undo, redo, reply, forward, send, sign in and out. A check mark, a clock or a logo is not.
 * @tag pm-icon
 * @csspart svg - The SVG element.
 * @example <pm-icon name="check" label="Done"></pm-icon>
 */
export class PmIcon extends PmElement {
  static override componentName = 'icon';
  static override styles = [...PmElement.styles, iconCss, css`:host { display: inline-flex; vertical-align: -0.125em; line-height: 1; } [data-mirror]:dir(rtl) { scale: -1 1; }`];
  static override properties: PropertyDeclarations = {
    name: { reflect: true },
    label: {},
    size: { reflect: true },
    mirror: { converter: inheritedBoolean },
    strokeWidth: { type: Number, attribute: 'stroke-width' },
  };
  /** Registered icon name (see `registerIcons`). */
  declare name?: string | undefined;
  /** Accessible name. Omit for decorative icons. */
  declare label?: string | undefined;
  declare size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | undefined;
  /** Mirrored where the text runs from right to left: `mirror` for an icon of your own that points along the line, `mirror="false"` for one that stays as it is drawn. */
  declare mirror?: boolean | undefined;
  /** Stroke width (default `--pm-icon-stroke`, 2). */
  declare strokeWidth?: number | undefined;

  #body: string | undefined;
  #rerender = () => { if (lookup(this.name) !== this.#body) this.requestUpdate(); };
  override connectedCallback() { super.connectedCallback(); listeners.add(this.#rerender); this.#rerender(); }
  override disconnectedCallback() { super.disconnectedCallback(); listeners.delete(this.#rerender); }

  override render() {
    const body = lookup(this.name);
    this.#body = body;
    return html`<span class="pm-icon" data-size=${this.size ?? nothing} role=${this.label ? 'img' : nothing}
      aria-label=${this.label ?? nothing} aria-hidden=${this.label ? nothing : 'true'}>
      ${body
        ? html`<svg part="svg" ?data-mirror=${this.mirror ?? ALONG.test(this.name ?? '')} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"
            style="stroke-width: ${this.strokeWidth ?? 'var(--pm-icon-stroke, 2)'}">${unsafeSVG(body)}</svg>`
        : nothing}
    </span>`;
  }
}

defineElement('pm-icon', PmIcon);

declare global {
  interface HTMLElementTagNameMap {
    'pm-icon': PmIcon;
  }
}
