import type { CSSResult } from 'lit';

/**
 * Register a custom element once (no-op during SSR or when already defined). Light-DOM elements pass the
 * stylesheets they need; those are adopted into the document once, so no global CSS import is required.
 */
export function defineElement(tag: string, ctor: CustomElementConstructor | typeof HTMLElement, documentStyles: CSSResult[] = []): void {
  if (typeof customElements === 'undefined') return;
  if (documentStyles.length) adoptDocumentStyles(documentStyles);
  if (!customElements.get(tag)) customElements.define(tag, ctor as CustomElementConstructor);
}

/** Adopt Lit stylesheets into the document (deduplicated; browser only). */
export function adoptDocumentStyles(styles: CSSResult[]): void {
  if (typeof document === 'undefined' || !('adoptedStyleSheets' in Document.prototype)) return;
  const sheets = styles.map((s) => s.styleSheet).filter((s): s is CSSStyleSheet => !!s);
  const missing = sheets.filter((s) => !document.adoptedStyleSheets.includes(s));
  if (missing.length) document.adoptedStyleSheets = [...document.adoptedStyleSheets, ...missing];
}
