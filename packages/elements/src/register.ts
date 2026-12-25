import { type CSSResult, unsafeCSS } from '@lit/reactive-element/css-tag.js';
import type { Resettable } from './form-reset';
import layersCss from './styles/layers';

/**
 * Register a custom element once (no-op during SSR or when already defined). Light-DOM elements pass the
 * stylesheets they need; those are adopted into the document once, so no global CSS import is required, and into the
 * shadow root of an application's own element when one is put there: the page's styles do not reach it.
 * `shared` are the sheets that a page may link as well (`adoptShared`).
 */
export function defineElement(tag: string, ctor: CustomElementConstructor | typeof HTMLElement, documentStyles: CSSResult[] = [], shared: CSSResult[] = []): void {
  if (typeof customElements === 'undefined') return;
  if (shared.length || documentStyles.length) {
    const adopt = (root?: ShadowRoot) => { adoptShared(shared, root); adoptDocumentStyles(documentStyles, root); };
    const life: { connectedCallback?(): void } = ctor.prototype;
    const { connectedCallback } = life;
    life.connectedCallback = function (this: HTMLElement) {
      const root = this.getRootNode();
      // An element of Prismora has the styles of what it draws.
      if (root instanceof ShadowRoot && !root.host.localName.startsWith('pm-')) adopt(root);
      connectedCallback?.call(this);
    };
    adopt();
  }
  defineShadow(tag, ctor);
}

let waiting: (() => void)[] | undefined;
/** Define no element until `startElements()`: what an element writes on itself is not in the HTML that a framework compares. */
export function holdElements(): void { waiting ??= []; }
export function startElements(): void {
  const held = waiting;
  waiting = undefined;
  held?.forEach((define) => { define(); });
}

/** Shadow roots adopt their own styles. Keep document-layer adoption out of shadow-only apps. */
export function defineShadow(tag: string, ctor: CustomElementConstructor | typeof HTMLElement): void {
  if (typeof customElements === 'undefined' || customElements.get(tag)) return;
  if (waiting) { waiting.push(() => defineShadow(tag, ctor)); return; }
  // A framework wrapper hears of a form reset (form-reset.ts). Before `define`: the browser takes the callback from the
  // prototype then, and never looks again. A class that extends a defined one (the switch, a checkbox) has the function
  // written here from there: a class's own method has a name, this one has none.
  const control: { formResetCallback?(): void } = ctor.prototype;
  const reset = control.formResetCallback;
  if (reset?.name) control.formResetCallback = function (this: Resettable) { reset.call(this); this.__pmReset?.(); };
  // A property of ours takes what its attribute takes (base.ts). An application's own element keeps to Lit's rules.
  if (tag.startsWith('pm-')) Reflect.get(ctor, 'takeAttributes')?.call(ctor);
  // Chrome follows `:dir()` only once the page itself has set a direction. In a block out of a template (its `dir` was set
  // in the template's own document) nothing would match it, and arrows and thumbs would stand on the wrong side.
  // A server has a registry of elements, and no document.
  if (typeof document !== 'undefined') document.createElement('i').dir = 'ltr';
  customElements.define(tag, ctor as CustomElementConstructor);
}

/**
 * Adopt Lit stylesheets into the document (deduplicated; browser only). The order of Prismora's layers comes first:
 * an element's sheets do not repeat it (in a shadow root the foundation sets it).
 */
export function adoptDocumentStyles(styles: CSSResult[], root: Document | ShadowRoot = globalThis.document): void {
  const sheets = root?.adoptedStyleSheets;
  // A sheet is for the document that made it: an element that an app moves into a frame or a second window goes on without.
  if (!sheets || (root.ownerDocument ?? root) !== document) return;
  for (const style of [layersCss, ...styles]) {
    const sheet = style.styleSheet;
    if (sheet && !sheets.includes(sheet)) sheets.push(sheet);
  }
}

const copies = /* @__PURE__ */ new WeakMap<CSSResult, CSSResult>();
/**
 * Adopt copies of sheets that are in Prismora's stylesheet too. An adopted sheet comes after every linked one, and a
 * rule of the copy would win over the page's own rules of the same weight. So the copies have a layer of their own
 * inside each of Prismora's (`pm.components.own`): what a page links wins, and markup with Prismora's classes looks the
 * same before and after an element is imported. A page that links nothing gets its look from the copies.
 */
export function adoptShared(styles: CSSResult[], root: Document | ShadowRoot = globalThis.document): void {
  if (!root?.adoptedStyleSheets) return;
  adoptDocumentStyles(styles.map((style) => {
    let copy = copies.get(style);
    if (!copy) copies.set(style, copy = unsafeCSS(style.cssText.replace(/(@layer pm\.\w+)(?=\s*\{)/g, '$1.own')));
    return copy;
  }), root);
}
