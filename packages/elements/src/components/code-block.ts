import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { PmElement, defineElement } from '../base';
import { adoptShared } from '../register';
import { LANG_LABEL, type Lang, detectLang, highlight } from '../highlight';
import { drawNearScreen, lookAgain, stopWaiting, wake } from '../near-screen';
import codeCss from '../styles/code';
import undrawnCss from '../styles/undrawn';
import { CODE_VARIANTS_KEY, readCodeVariant, saveCodeVariant } from '../utils/code-variants';

/** Remove the indentation the markup around a snippet added, and blank lines at both ends. */
export function dedent(text: string): string {
  const lines = text.split('\n');
  while (lines.length && !lines[0]?.trim()) lines.shift();
  while (lines.length && !lines.at(-1)?.trim()) lines.pop();
  let prefix = lines[0]?.match(/^[ \t]*/)?.[0] ?? '';
  for (const line of lines) if (line.trim()) while (prefix && !line.startsWith(prefix)) prefix = prefix.slice(0, -1);
  return lines.map(line => line.startsWith(prefix) ? line.slice(prefix.length) : line).join('\n');
}

/**
 * Highlighted code in groups of fifty lines, or more where a token goes on over the end of one. A group that stays the
 * same is not drawn again: code that arrives in pieces, as in an answer that streams, draws its end and not the whole.
 */
function groups(marked: string): string[] {
  const out: string[] = [];
  let [from, at, lines, open] = [0, 0, 0, 0];
  for (const line of marked.split('\n')) {
    at += line.length + 1;
    for (const [mark] of line.matchAll(/<\/?span/g)) open += mark === '<span' ? 1 : -1;
    if (++lines < 50 || open) continue;
    out.push(marked.slice(from, at));
    [from, lines] = [at, 0];
  }
  return [...out, marked.slice(from)];
}

export interface PmCodeBlockEvents { 'pm-copy': { value: string }; 'pm-change': { variant: string } }

/** One version of the snippet: a `<pre data-variant="…">` child. */
interface Variant { name: string; text: string; label?: string | undefined; pre: HTMLElement }

/** Tells every block of a sync key on the page that a reader chose a variant. */
const VARIANT_EVENT = 'pm-code-variant';

/**
 * Code snippet with syntax colours, Wrap and Copy buttons, and optional line numbers. It sits in the page as a well
 * of the surface in use, in the page's text colours, as on www.prismora.design.
 *
 * Put the code in the `code` property, or as text inside the element (escape `<` as `&lt;` in HTML). The language
 * is detected when not given. Long snippets can start collapsed with `max-lines`.
 * Only indentation shared by every nonblank line is removed. Start the first line right after the opening tag
 * to preserve all indentation in the following lines, including tabs. Copy skips the buttons in `slot="actions"`.
 *
 * Code highlighted before it reaches the page (at build time or on the server, by Shiki or any highlighter) goes in
 * as its `<pre>`: `<pm-code-block label="app.ts"><pre>…highlighted markup…</pre></pm-code-block>`. That `<pre>` is
 * shown as it is (its own colours, never highlighted again), with the bar (label, Wrap, Copy) and `max-lines`; Copy
 * copies its text. `line-numbers` applies to text only. Shiki's two themes (`themes: { light, dark }`,
 * `defaultColor: false`) show the colours of the colour mode in use, with no script. Shiki's CSS-variables theme
 * (`createCssVariablesTheme`, prefix `--shiki-`) takes the theme's own token colours instead, so build-time code
 * follows the palette like the block's highlighting.
 *
 * Several versions of one snippet (TSX and JSX, npm, pnpm and bun) go in one block as several `<pre data-variant="…">`
 * (each may name its own `data-label`, a file name, and `data-variant-label`, the switch's text when it is not the
 * name: `data-variant="js" data-variant-label="JSX"`): a switch in the bar shows one at a time, and Copy copies it. With
 * `sync="key"` every block of that key shows the same choice: on the page, on the next page and the next visit (it is
 * kept in `localStorage`), and before first paint when `codeVariantScript` from `@prismora/elements/utils` is in the
 * page's `<head>`. Without JavaScript the first version shows.
 *
 * A block draws its bar and its colours when it comes near the screen, and at once when something needs it: the focus,
 * a search in the page, print, `updateComplete`, `copy()` or `choose()`. Until then its text stands in the page as
 * before the element was defined, in a box of the same size. Style both with
 * `pm-code-block:is(:not(:defined), :state(undrawn))`. A block that gets its text from `code` never waits.
 *
 * A command to run is a code block too: `prompt="$"` draws a prompt before each line (it is not copied, nor selected
 * with the line), and `compact` leaves the bar out for a snippet of a line or two, with Copy at the end of the code.
 * @tag pm-code-block
 * @slot - The code, as text (used when `code` is not set), or a `<pre>` of code highlighted elsewhere, shown as it is, or several `<pre data-variant>`, one shown at a time.
 * @slot actions - Buttons of your own in the bar, before Wrap and Copy (run, open in a playground).
 * @fires pm-copy - The code was copied.
 * @fires pm-change - The reader chose another variant (not fired in the other blocks that follow it with `sync`).
 * @csspart bar - The bar over the code: the file name or language and the buttons.
 * @csspart pre - The `<pre>` with the code.
 * @csspart copy - The copy button.
 * @csspart wrap - The button that breaks long lines.
 * @csspart switch - The buttons that change between variants of the code.
 * @example <pm-code-block label="install" language="shell">npm install @prismora/elements</pm-code-block>
 * @example <pm-code-block compact prompt="$" language="shell">npm create acme@latest</pm-code-block>
 * @example <pm-code-block sync="pm"><pre data-variant="npm">npm install @prismora/elements</pre><pre data-variant="bun">bun add @prismora/elements</pre></pm-code-block>
 */
export class PmCodeBlock extends PmElement<PmCodeBlockEvents> {
  static override componentName = 'code-block';
  // A <pre> highlighted elsewhere sits in the block as its own <pre> would (the page's own rules for it still win).
  static override styles = [...PmElement.styles, codeCss, css`:host { display: block; min-inline-size: 0; }
::slotted(pre) { margin: 0; padding: var(--pm-space-4); overflow: auto; direction: ltr; tab-size: 2; font-family: var(--pm-font-mono); font-size: var(--pm-font-size-sm); line-height: 1.6; }
::slotted(pre:focus-visible) { outline: var(--pm-ring); outline-offset: var(--pm-ring-inset); }
[data-wrap] ::slotted(pre) { white-space: pre-wrap; overflow-wrap: anywhere; }
[data-compact] ::slotted(pre) { padding-block: var(--pm-space-3); }
::slotted(pre[hidden]) { display: none; }
[data-collapsed] ::slotted(pre) { max-block-size: var(--_max, 20rem); overflow: auto hidden; mask-image: linear-gradient(#000 70%, transparent); }`];
  static override properties: PropertyDeclarations = {
    code: {}, language: {}, label: {}, lineNumbers: { type: Boolean, attribute: 'line-numbers' }, wrap: { type: Boolean, reflect: true },
    maxLines: { type: Number, attribute: 'max-lines' }, hideCopy: { type: Boolean, attribute: 'hide-copy' }, hideWrap: { type: Boolean, attribute: 'hide-wrap' },
    variant: { reflect: true }, sync: {}, prompt: {}, compact: { type: Boolean, reflect: true },
    _copied: { state: true }, _open: { state: true }, _text: { state: true }, _pre: { state: true }, _variants: { state: true },
  };
  /** The code to show. When not set, the element's text content is used. */
  declare code?: string | undefined;
  /** markup (HTML, Vue, Svelte), js (also TypeScript and JSX), css, shell, json or text. Detected when omitted. */
  declare language?: Lang | undefined;
  /** File name or title shown in the bar instead of the language name. */
  declare label?: string | undefined;
  /** Number each line. */
  declare lineNumbers: boolean;
  /** Wrap long lines instead of scrolling sideways. The Wrap button in the bar turns it on and off. */
  declare wrap: boolean;
  /** Collapse snippets longer than this many lines behind a "Show all" button. */
  declare maxLines?: number | undefined;
  /** Hide the copy button. */
  declare hideCopy: boolean;
  /** Hide the Wrap button. */
  declare hideWrap: boolean;
  /** The variant shown, by its `data-variant` name (default: the saved choice of `sync`, else the first). */
  declare variant?: string | undefined;
  /** A key shared by blocks that show the same choice of variant, kept across pages and visits ("code-lang"). */
  declare sync?: string | undefined;
  /** A prompt drawn before each line of a command (`$`, `>`, `PS>`): shown, never copied or selected. For code given as text. */
  declare prompt?: string | undefined;
  /** No bar: a snippet of a line or two, with Copy at the end of the code (an install command under a headline). */
  declare compact: boolean;
  declare _variants: Variant[];
  declare _copied: boolean;
  declare _open: boolean;
  declare _text: string;
  /** The element holds a `<pre>` of code highlighted elsewhere, shown as it is. */
  declare _pre: boolean;
  #timer = 0;
  #observer?: MutationObserver | undefined;
  #internals = this.attachInternals?.();

  constructor() { super(); this.lineNumbers = false; this.wrap = false; this.hideCopy = false; this.hideWrap = false; this.compact = false; this._copied = false; this._open = false; this._text = ''; this._pre = false; this._variants = []; }

  override connectedCallback() {
    document.addEventListener(VARIANT_EVENT, this.#onVariant);
    window.addEventListener('storage', this.#onStorage);
    this.#read();
    // Frameworks fill the text after the element connects.
    this.#observer = new MutationObserver(() => this.#read());
    this.#observer.observe(this, { childList: true, characterData: true, subtree: true });
    const start = () => super.connectedCallback();
    if (this.shadowRoot) start();
    else drawNearScreen(this, { states: this.#internals?.states, stands: () => this.#stands(), start, draw: () => this.performUpdate() });
  }
  /** Before it is drawn: the text in the page is the text it will draw, in a box of the same size. */
  #stands(): boolean {
    this.#hide();
    const children = [...this.children];
    // With more than Wrap and Copy in it, the bar of a narrow block can have two rows. A closed block has no width yet.
    const width = this.clientWidth;
    if (!this.compact && width && this.#extras.length && width < this.#extras.reduce((sum, text) => sum + 40 + text.length * 9, 240)) return false;
    return this.code === undefined && !this.wrap && !this.density && this.compact === this.hasAttribute('compact') && !this.#long
      && (this._pre ? children.every((child) => child.slot || child.localName === 'pre') : !children.length && this.textContent?.replace(/\n$/, '') === this._text);
  }
  override requestUpdate(...args: Parameters<PmElement['requestUpdate']>): void {
    super.requestUpdate(...args);
    lookAgain(this);
  }
  protected override getUpdateComplete(): Promise<boolean> {
    wake(this);
    return super.getUpdateComplete();
  }
  override disconnectedCallback() {
    stopWaiting(this);
    super.disconnectedCallback(); this.#observer?.disconnect(); clearTimeout(this.#timer);
    document.removeEventListener(VARIANT_EVENT, this.#onVariant); window.removeEventListener('storage', this.#onStorage);
  }
  #read() {
    const pres = [...this.querySelectorAll<HTMLElement>(':scope > pre')];
    const variants = pres.flatMap((pre): Variant[] => {
      const { variant: name, variantLabel, label } = pre.dataset;
      return name ? [{ name, text: variantLabel || name, label: label || undefined, pre }] : [];
    });
    this._variants = variants.length > 1 ? variants : [];
    const pre = this._variants.length ? this.#shown()?.pre : pres[0];
    this._pre = !!pre;
    // Highlighted markup is shown as it is, so it is copied as it is: no dedent.
    this._text = pre ? pre.textContent ?? '' : dedent([...this.childNodes]
      .filter(node => node.nodeType === Node.TEXT_NODE || (node instanceof Element && !node.slot))
      .map(node => node.textContent).join(''));
    // A <pre> that scrolls sideways is reached with the keyboard, as the block's own one is.
    for (const p of pres) if (!p.hasAttribute('tabindex')) p.tabIndex = 0;
    this.#hide();
  }

  /** The variant shown: the one named by `variant`, else the saved choice of `sync`, else the first. */
  #shown(): Variant | undefined {
    const by = (name: string | undefined) => (name ? this._variants.find((v) => v.name === name) : undefined);
    return by(this.variant) ?? by(this.sync ? readCodeVariant(this.sync) : undefined) ?? this._variants[0];
  }
  /** Every `<pre>` but the one shown is hidden (by the block, in the light DOM: the page's own rules still see it). */
  #hide() {
    const shown = this.#shown();
    for (const v of this._variants) {
      if (v === shown) v.pre.removeAttribute('hidden');
      else if (!v.pre.hasAttribute('hidden')) v.pre.setAttribute('hidden', '');
    }
  }
  /** Another block of the same key, or the app (`saveCodeVariant`), chose a variant. */
  #onVariant = (e: Event) => {
    if (!(e instanceof CustomEvent) || e.detail.sync !== this.sync) return;
    const chosen = this._variants.find((v) => v.name === e.detail.variant);
    if (chosen) this.variant = chosen.name;
  };
  /** Another tab chose one. */
  #onStorage = (e: StorageEvent) => {
    if (e.key !== CODE_VARIANTS_KEY || !this.sync) return;
    const chosen = readCodeVariant(this.sync);
    if (chosen && this._variants.some((v) => v.name === chosen)) this.variant = chosen;
  };
  /** Show a variant, as the switch in the bar does: kept and shown by every block of the same `sync` key. */
  choose(name: string) {
    wake(this);
    if (!this._variants.some((v) => v.name === name)) return;
    this.variant = name;
    if (this.sync) {
      saveCodeVariant(this.sync, name);
      document.dispatchEvent(new CustomEvent(VARIANT_EVENT, { detail: { sync: this.sync, variant: name } }));
    }
    this.emit('pm-change', { variant: name });
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (changed.has('variant') || changed.has('sync')) this.#hide();
  }

  /** The code as shown. */
  get value(): string { return this.code !== undefined ? dedent(this.code) : this.#shown()?.pre.textContent ?? this._text; }
  /** The texts of what the bar has beside its label, Wrap and Copy: the versions to choose from, and buttons of the page. */
  get #extras(): string[] { return [...this._variants.map((v) => v.text), ...[...this.children].filter((child) => child.slot === 'actions').map((child) => child.textContent.trim())]; }
  /** More lines than `maxLines`. */
  get #long(): boolean { return !!this.maxLines && this.value.split('\n').length > this.maxLines; }

  /** Copy the code (also done by the button). */
  async copy(): Promise<void> {
    wake(this);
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
    const long = this.#long;
    const collapsed = long && !this._open;
    // A <pre> highlighted elsewhere is shown as it is (slotted): nothing to highlight or number here.
    const own = !this._pre || this.code !== undefined;
    const marked = own ? highlight(code, lang) : '';
    // Line numbers need one element per line; tokens never span lines except comments and strings, which are re-wrapped.
    // A prompt is drawn by the line's ::before, from an attribute: it is not text, so it is never copied or selected.
    const prompt = this.prompt ? ` data-prompt="${this.prompt.replace(/[&"<]/g, (c) => `&#${c.charCodeAt(0)};`)}"` : '';
    const body = this.lineNumbers || prompt ? marked.split('\n').map((l) => `<span class="pm-code-line"${prompt}>${l}</span>`).join('\n') : marked;
    const shown = this.#shown();
    const title = shown?.label ?? this.label ?? LANG_LABEL[lang] ?? '';
    const copy = this.hideCopy ? nothing : html`<button type="button" class="pm-code-btn" part="copy" @click=${() => this.copy()}>${this._copied ? translate(this, 'Copied') : translate(this, 'Copy')}<span class="pm-visually-hidden"> ${translate(this, this.prompt ? 'command' : 'code')}</span></button>`;
    return html`<div class="pm-code" part="base" ?data-wrap=${this.wrap} ?data-lines=${this.lineNumbers} ?data-collapsed=${collapsed} ?data-compact=${this.compact}
      style=${long ? `--_max: ${(this.maxLines ?? 0) * 1.6 + 2}em` : nothing}>
      ${this.compact ? nothing : html`<div class="pm-code-bar" part="bar" ?data-more=${this.#extras.length > 0}>
        <span class="pm-code-label" dir="auto" title=${title}>${title}</span>
        ${this._variants.length ? html`<span class="pm-code-switch" part="switch" role="group" aria-label=${translate(this, 'Show as')}>${this._variants.map((v) => html`<button type="button" aria-pressed=${String(v === shown)} @click=${() => this.choose(v.name)}>${v.text}</button>`)}</span>` : nothing}
        <span class="pm-code-actions" part="actions"><slot name="actions"></slot>
        ${this.hideWrap ? nothing : html`<button type="button" class="pm-code-btn" part="wrap" aria-pressed=${String(this.wrap)} title=${translate(this, 'Wrap long lines')} @click=${() => { this.wrap = !this.wrap; }}>${translate(this, 'Wrap')}</button>`}
        ${copy}</span>
      </div>`}
      ${own ? html`<pre part="pre" tabindex="0" aria-label=${this.label ? translate(this, 'Code: {label}', { label: this.label }) : this.prompt ? translate(this, 'Command') : translate(this, 'Code')}><code>${groups(body).map((group) => unsafeHTML(group))}</code></pre>` : html`<slot></slot>`}
      ${this.compact ? copy : nothing}
      ${long ? html`<button type="button" class="pm-code-btn pm-code-more" aria-expanded=${String(this._open)} @click=${() => (this._open = !this._open)}>${this._open ? translate(this, 'Show less') : translate(this, 'Show all {n} lines', { n: lines.length })}</button>` : nothing}
      <span class="pm-visually-hidden" aria-live="polite">${this._copied ? translate(this, 'Copied') : ''}</span>
    </div>`;
  }
}

// In the page too: the colours of code highlighted elsewhere are a rule for the page's `<pre>`, which the element's own sheet does not reach.
defineElement('pm-code-block', PmCodeBlock, [], [codeCss]);
adoptShared([undrawnCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-code-block': PmCodeBlock;
  }
}
