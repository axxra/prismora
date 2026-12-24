/**
 * For a page whose HTML holds elements that a server drew (`@prismora/elements/ssr`): they keep that markup, and what
 * a visitor did with it before the script came. Import it before anything else that loads Lit or an element:
 *
 *     import '@prismora/elements/hydrate';
 *     import '@prismora/elements/button';
 *
 * Without it an element drops a server's markup and draws its own. It needs `@lit-labs/ssr-client`.
 *
 * No other page needs any of this, so it is not part of `PmElement`. The steps below are put around those of
 * `PmElement` here, as Lit's own support for hydration does with Lit's.
 */
import '@lit-labs/ssr-client/lit-element-hydrate-support.js';
import { hydrate } from '@lit-labs/ssr-client';
import { adoptStyles, type PropertyValues } from 'lit';
import { PmElement } from './base';
import { Served } from './hydration';
import { Visited } from './visitor';

/** What a visitor can use without a script, or what has news by the time there is one. */
const USABLE = 'input, textarea, details, [popover], img';

/** The elements whose markup came from a server, until they are live. */
const served = new WeakMap<Node, Served>();
/** The copies of them that read the markup (hydration.ts). */
const twins = new WeakSet<Node>();

const kindOf = (el: PmElement) => el.constructor as typeof PmElement;

/** The properties an application gives an element: not the element's own state, nor another view of one of them (`values`). */
const given = (el: PmElement): PropertyKey[] =>
  [...kindOf(el).elementProperties].flatMap(([key, { state }]) => (state ? [] : [key]));

/** From here on the element keeps its markup, if that is there. */
function take(el: PmElement): void {
  const root = el.shadowRoot;
  if (el.hasUpdated || served.has(el) || !root?.firstChild) return;
  const Kind = root.querySelector(USABLE) ? Visited : Served;
  served.set(el, new Kind(el, given(el), () => { served.delete(el); }));
}

/** Every element has the steps, once they are in place. */
const hasSteps = (node: Node | undefined): node is Steps => node instanceof PmElement;

class Steps extends PmElement<Record<string, unknown>> {
  /** The server knew nothing of the children. */
  protected override get blind(): boolean { return twins.has(this); }

  override connectedCallback(): void {
    // The browser is still reading the page and has seen the tag alone. The markup comes next, and has no place in an
    // element that has drawn itself: wait for it. Who holds the element back lets it go when the markup is there.
    if (!this.shadowRoot && this.hasAttribute('data-pm-ssr') && !this.hasAttribute('defer-hydration') && document.readyState === 'loading') {
      document.addEventListener('readystatechange', () => { if (this.isConnected && !this.renderRoot) own.connectedCallback.call(this); }, { once: true });
      return;
    }
    take(this);
    super.connectedCallback();
  }

  /** The styles are in the markup, unless the page's policy refused them there (a `<style>` without the nonce). */
  protected override createRenderRoot(): HTMLElement | DocumentFragment {
    take(this);
    const root = this.shadowRoot;
    if (!root || !served.has(this)) return super.createRenderRoot();
    if (!root.querySelector('style')?.sheet) adoptStyles(root, kindOf(this).elementStyles);
    return root;
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    served.get(this)?.keep();
    super.willUpdate(changed);
  }

  protected override update(changed: PropertyValues<this>): void {
    if (twins.has(this)) { hydrate(this.render(), this.renderRoot, this.renderOptions); return; }
    const markup = served.get(this);
    const twin = markup?.twin;
    const root = this.shadowRoot;
    if (!this.hasUpdated && root && hasSteps(twin)) markup?.takeOver(root, () => twin.read(this, root, changed));
    super.update(changed);
  }

  /** The one update of a twin: the markup of `el`, drawn with what a server knows of that element. */
  read(el: PmElement, root: ShadowRoot, changed: PropertyValues<this>): void {
    // What the application or the element around it gave it, it gave it on the server too.
    for (const key of given(el)) Reflect.set(this, key, Reflect.get(el, key));
    twins.add(this);
    this.renderOptions.host = el;
    Object.defineProperty(this, 'shadowRoot', { value: root });
    Reflect.set(this, 'renderRoot', root);
    this.willUpdate(changed);
    this.update(changed);
  }

  protected override emit(name: string, detail?: unknown, opts?: EventInit): boolean {
    return served.get(this)?.later(name, () => this.emit(name, detail, opts)) || super.emit(name, detail, opts);
  }
}

const own = PmElement.prototype;
const { constructor: _, ...steps } = Object.getOwnPropertyDescriptors(Steps.prototype);
// `super` in the steps is what `PmElement` did without them.
Object.setPrototypeOf(Steps.prototype, Object.create(Object.getPrototypeOf(own), Object.getOwnPropertyDescriptors(own)));
Object.defineProperties(own, steps);
