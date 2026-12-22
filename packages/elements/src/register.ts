import type { CSSResult } from 'lit';
import layersCss from './styles/layers';

/**
 * Register a custom element once (no-op during SSR or when already defined). Light-DOM elements pass the
 * stylesheets they need; those are adopted into the document once, so no global CSS import is required.
 */
export function defineElement(tag: string, ctor: CustomElementConstructor | typeof HTMLElement, documentStyles: CSSResult[] = []): void {
  if (typeof customElements === 'undefined') return;
  if (documentStyles.length) adoptDocumentStyles(documentStyles);
  defineShadow(tag, ctor);
}

/** Shadow roots adopt their own styles. Keep document-layer adoption out of shadow-only apps. */
export function defineShadow(tag: string, ctor: CustomElementConstructor | typeof HTMLElement): void {
  if (typeof customElements !== 'undefined' && !customElements.get(tag)) customElements.define(tag, ctor as CustomElementConstructor);
}

/**
 * Adopt Lit stylesheets into the document (deduplicated; browser only). The order of Prismora's layers comes first:
 * an element's sheets do not repeat it (in a shadow root the foundation sets it).
 */
export function adoptDocumentStyles(styles: CSSResult[], root: Document | ShadowRoot = globalThis.document): void {
  const sheets = root?.adoptedStyleSheets;
  if (!sheets) return;
  for (const style of [layersCss, ...styles]) {
    const sheet = style.styleSheet;
    if (sheet && !sheets.includes(sheet)) sheets.push(sheet);
  }
}
