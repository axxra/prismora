import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { PmElement, defineElement } from '../base';
import { LANG_LABEL, type Lang, detectLang, highlight } from '../highlight';
import extrasCss from '../styles/extras';

/** Remove the indentation the markup around a snippet added, and blank lines at both ends. */
export function dedent(text: string): string {
  const lines = text.replace(/\t/g, '  ').split('\n');
  while (lines.length && !lines[0]!.trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1]!.trim()) lines.pop();
  const width = (l: string) => l.match(/^ */)![0].length;
  // Code that starts right after the opening tag has an unindented first line: measure the lines after it.
  const inline = lines.length > 1 && width(lines[0]!) === 0;
  const indent = Math.min(...lines.slice(inline ? 1 : 0).filter((l) => l.trim()).map(width));
  if (!Number.isFinite(indent)) return lines.join('\n');
  return lines.map((l, i) => (inline && i === 0 ? l : l.slice(Math.min(indent, width(l))))).join('\n');
}

export interface PmCodeBlockEvents { 'pm-copy': { value: string } }

/**
 * Code snippet with syntax colours, Wrap and Copy buttons, and optional line numbers. It sits in the page as a well
 * of the surface in use, in the page's text colours, like the code on prismora.design.
 *
 * Put the code in the `code` property, or as text inside the element (escape `<` as `&lt;` in HTML). The language
 * is detected when not given. Long snippets can start collapsed with `max-lines`.
 * @tag pm-code-block
 * @slot - The code, as text (used when `code` is not set).
 * @fires pm-copy - The code was copied.
 * @example <pm-code-block label="install" language="shell">npm install @prismora/elements</pm-code-block>
 */
export class PmCodeBlock extends PmElement<PmCodeBlockEvents> {
  static override componentName = 'code-block';
  static override styles = [...PmElement.styles, extrasCss, css`:host { display: block; min-inline-size: 0; } :host([hidden]) { display: none; }`];
  static override properties: PropertyDeclarations = {
    code: {}, language: {}, label: {}, lineNumbers: { type: Boolean, attribute: 'line-numbers' }, wrap: { type: Boolean, reflect: true },
    maxLines: { type: Number, attribute: 'max-lines' }, hideCopy: { type: Boolean, attribute: 'hide-copy' },
    _copied: { state: true }, _open: { state: true }, _text: { state: true },
  };
  /** The code to show. When not set, the element's text content is used. */
  declare code?: string;
  /** markup (HTML, Vue, Svelte), js (also TypeScript and JSX), css, shell, json or text. Detected when omitted. */
  declare language?: Lang;
  /** File name or title shown in the bar instead of the language name. */
  declare label?: string;
  /** Number each line. */
  declare lineNumbers: boolean;
  /** Wrap long lines instead of scrolling sideways. The Wrap button in the bar turns it on and off. */
  declare wrap: boolean;
  /** Collapse snippets longer than this many lines behind a "Show all" button. */
  declare maxLines?: number;
  /** Hide the copy button. */
  declare hideCopy: boolean;
  declare _copied: boolean;
  declare _open: boolean;
  declare _text: string;
  #timer = 0;
  #observer?: MutationObserver;

  constructor() { super(); this.lineNumbers = false; this.wrap = false; this.hideCopy = false; this._copied = false; this._open = false; this._text = ''; }

  override connectedCallback() {
    super.connectedCallback();
    this.#read();
    // Frameworks fill the text after the element connects.
    this.#observer = new MutationObserver(() => this.#read());
    this.#observer.observe(this, { childList: true, characterData: true, subtree: true });
  }
  override disconnectedCallback() { super.disconnectedCallback(); this.#observer?.disconnect(); clearTimeout(this.#timer); }
  #read() { this._text = dedent(this.textContent ?? ''); }

  /** The code as shown. */
  get value(): string { return this.code !== undefined ? dedent(this.code) : this._text; }

  /** Copy the code (also done by the button). */
  async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.value);
      this._copied = true;
      this.emit('pm-copy', { value: this.value });
      clearTimeout(this.#timer);
      this.#timer = window.setTimeout(() => (this._copied = false), 2000);
    } catch { /* clipboard blocked: the text can still be selected */ }
  }

  override render() {
    const code = this.value;
    const lang = this.language ?? detectLang(code);
    const lines = code.split('\n');
    const long = !!this.maxLines && lines.length > this.maxLines;
    const collapsed = long && !this._open;
    const marked = highlight(code, lang);
    // Line numbers need one element per line; tokens never span lines except comments and strings, which are re-wrapped.
    const body = this.lineNumbers ? marked.split('\n').map((l) => `<span class="pm-code-line">${l}</span>`).join('\n') : marked;
    const title = this.label ?? LANG_LABEL[lang] ?? '';
    return html`<div class="pm-code" part="base" ?data-wrap=${this.wrap} ?data-lines=${this.lineNumbers} ?data-collapsed=${collapsed}
      style=${long ? `--_max: ${this.maxLines! * 1.6 + 2}em` : nothing}>
      ${html`<div class="pm-code-bar" part="bar">
        <span class="pm-code-label">${title}</span>
        <button type="button" class="pm-code-btn" part="wrap" aria-pressed=${String(this.wrap)} title="Wrap long lines" @click=${() => { this.wrap = !this.wrap; }}>Wrap</button>
        ${this.hideCopy ? nothing : html`<button type="button" class="pm-code-btn" part="copy" @click=${() => this.copy()}>${this._copied ? 'Copied' : 'Copy'}<span class="pm-visually-hidden"> code</span></button>`}
      </div>`}
      <pre part="pre" tabindex="0" aria-label=${this.label ? `Code: ${this.label}` : 'Code'}><code>${unsafeHTML(body)}</code></pre>
      ${long ? html`<button type="button" class="pm-code-btn pm-code-more" aria-expanded=${String(this._open)} @click=${() => (this._open = !this._open)}>${this._open ? 'Show less' : `Show all ${lines.length} lines`}</button>` : nothing}
      <span class="pm-visually-hidden" aria-live="polite">${this._copied ? 'Copied' : ''}</span>
    </div>`;
  }
}

defineElement('pm-code-block', PmCodeBlock);

declare global {
  interface HTMLElementTagNameMap {
    'pm-code-block': PmCodeBlock;
  }
}
