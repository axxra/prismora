import type { CSSResult } from 'lit';
import layersCss from './styles/layers';

/**
 * Register a custom element once (no-op during SSR or when already defined). Light-DOM elements pass the
 * stylesheets they need; those are adopted into the document once, so no global CSS import is required.
 */
export function defineElement(tag: string, ctor: CustomElementConstructor | typeof HTMLElement, documentStyles: CSSResult[] = []): void {
  if (typeof customElements === 'undefined') return;
  if (documentStyles.length) adoptDocumentStyles(documentStyles);
  if (!customElements.get(tag)) customElements.define(tag, ctor as CustomElementConstructor);
}

/**
 * Adopt Lit stylesheets into the document (deduplicated; browser only). The order of Prismora's layers comes first:
 * an element's sheets do not repeat it (in a shadow root the foundation sets it).
 */
export function adoptDocumentStyles(styles: CSSResult[]): void {
  if (typeof document === 'undefined' || !('adoptedStyleSheets' in Document.prototype)) return;
  const sheets = [layersCss, ...styles].map((s) => s.styleSheet).filter((s): s is CSSStyleSheet => !!s);
  const missing = sheets.filter((s) => !document.adoptedStyleSheets.includes(s));
  if (missing.length) document.adoptedStyleSheets = [...document.adoptedStyleSheets, ...missing];
}
