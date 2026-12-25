import { css, html, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import { ownClass } from '../own-class';
import type { UiPolicy } from '../ai/catalog';
import type { MdBlock } from '../ai/markdown';
import { parseMarkdown } from '../ai/markdown';
import { need } from '../ai/load';
import { type Notes, type UiActionDetail, type UiRenderOptions, drawBlock, noted, standing, watchActions } from '../ai/render';
import { writesChildren } from '../own-children';
import aiCss from '../styles/ai-response';
import answerCss from '../styles/answer';

interface Part { key: string; text: string; node: HTMLElement; prose: boolean; built: Map<string, HTMLElement>; notes: Notes }

// The detail of `pm-action`. Passed on from this module so the declarations of the wrappers can name it.
export type { UiActionDetail, UiPolicy };
export interface PmAiResponseEvents { 'pm-action': UiActionDetail }

/**
 * An AI answer drawn as interface: Markdown and typed components (cards, tables, charts, forms), safe while it streams.
 *
 * Set `value` to the answer so far, as often as text arrives: only what changed is redrawn, so a chart that is
 * finished does not flicker while the next paragraph is written. Components are JSON in a fenced block with the
 * language `ui`, or the input of the `show_ui` tool in `ui`; `uiPrompt()` from `@prismora/elements/ai` tells a
 * model how to write them.
 *
 * The answer is treated as untrusted: nothing in it becomes HTML, only catalogue components and their props are
 * drawn, and links and images must be http(s) (links also mailto, tel and this site). Buttons, suggestions and
 * forms do nothing themselves: they fire `pm-action` and the app decides.
 *
 * The content is in the light DOM, so the page's Prismora styles and theme apply to it. The element brings the rules
 * for its text and layout, for a page that loads only `base.css`.
 * @tag pm-ai-response
 * @fires pm-action - A button, a suggestion or a form of the answer was used. `detail.text` is a message to send to the model as the user's next turn. A sent form is then locked, unless the event is cancelled.
 * @example <pm-ai-response value="**Revenue** grew 12% this quarter."></pm-ai-response>
 */
export class PmAiResponse extends PmElement<PmAiResponseEvents> {
  static override componentName = 'ai-response';
  static override styles = [...PmElement.styles, css`:host { display: block; min-inline-size: 0; }`];
  static override properties: PropertyDeclarations = {
    value: {}, ui: { type: Object, converter: (text: string | null) => text }, streaming: { type: Boolean, reflect: true }, images: { reflect: true },
    headingLevel: { type: Number, attribute: 'heading-level' }, allowUrl: { attribute: false },
    types: { attribute: false }, actions: { attribute: false },
  };
  /** Allowed catalogue component types in JSON and Markdown blocks. An empty list disables components. */
  declare types?: UiPolicy['types'];
  /** Named actions the app accepts from answer components. An empty list disables forms and actions. */
  declare actions?: UiPolicy['actions'];
  /** The answer so far: Markdown, with components as JSON in fenced blocks of the language `ui`. Text inside the element is used when it is not set. */
  declare value?: string | undefined;
  /** Components as data: the input of the `show_ui` tool (`{ ui: [...] }`), a list of components, or their JSON text while it still arrives. Drawn after `value`. */
  declare ui?: Record<string, unknown>[] | Record<string, unknown> | string | undefined;
  /** The answer is still arriving: unfinished blocks are drawn as far as they are, and a caret follows the text. */
  declare streaming?: boolean | undefined;
  /** `off` leaves images out: an image address can carry data to another server. */
  declare images?: 'on' | 'off' | undefined;
  /** Heading level of a `#` heading in the answer (default 3). */
  declare headingLevel?: number | undefined;
  /** Decide about each link and image address: `(url, kind) => boolean`, after the built-in check. */
  declare allowUrl?: ((url: string, kind: 'link' | 'image') => boolean) | undefined;

  #parts: Part[] = [];
  /** More of the answer was to come when it was drawn last. */
  #going = false;
  #stop?: (() => void) | undefined;

  /** What was left out of the answer and why (an unknown component, a prop of the wrong kind, an address that is not allowed). */
  get problems(): string[] { return this.#parts.flatMap((p) => noted(p.notes)); }

  /** Add text to the answer, as it streams in. */
  write(text: string) { this.value = `${this.value ?? ''}${text}`; }

  /** The text found inside the element so far, when the answer comes from there and not from `value`. */
  #text: string | undefined;
  #taking = false;
  /**
   * Text written inside the element is the answer, until `value` is set. What this element draws are elements, so
   * text directly inside it is always the author's. It can arrive in pieces (a page that is still loading), and
   * each piece is added. Markup is indented with its page: the indentation all lines share is taken off.
   */
  #takeText = () => {
    if (this.value !== undefined && this.#text === undefined) return;
    const texts = [...this.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE);
    const text = texts.map((node) => node.textContent ?? '').join('');
    if (!text.trim()) return;
    for (const node of texts) node.remove();
    this.#text = `${this.#text ?? ''}${text}`;
    const lines = this.#text.replace(/^\s*\n/, '').trimEnd().split('\n');
    const indent = Math.min(...lines.filter((line) => line.trim()).map((line) => /^[ \t]*/.exec(line)![0].length));
    this.#taking = true;
    this.value = lines.map((line) => line.slice(indent)).join('\n');
  };
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    // A value the app set replaces the text for good.
    if (changed.has('value') && !this.#taking) this.#text = undefined;
    this.#taking = false;
  }

  override connectedCallback() {
    this.#takeText();
    super.connectedCallback();
    this.#stop = watchActions(this, (detail, source) => this.#report(detail, source));
  }
  override disconnectedCallback() { super.disconnectedCallback(); this.#stop?.(); }

  #report(detail: UiActionDetail, source: HTMLElement) {
    const event = new CustomEvent<PmAiResponseEvents['pm-action']>('pm-action', { detail, bubbles: true, composed: true, cancelable: true });
    if (!this.dispatchEvent(event) || !(source instanceof HTMLFormElement)) return;
    // The form went to the model: it stays as it was sent.
    source.dataset['sent'] = '';
    for (const field of source.querySelectorAll('[name], pm-button')) field.setAttribute('disabled', '');
  }

  /** Until then the page has its turn: the longer an answer, the longer it takes to draw, and its pieces can arrive faster than that. */
  #rest = 0;
  protected override scheduleUpdate(): void | Promise<unknown> {
    const wait = this.streaming ? this.#rest - performance.now() : 0;
    if (wait < 1) return super.scheduleUpdate();
    return new Promise<void>((go) => { setTimeout(go, wait); }).then(() => super.scheduleUpdate());
  }

  /** A copy of one that is drawn (`cloneNode`) holds its drawing, and would show the answer twice. What stands beside text of the author is the author's. */
  protected override firstUpdated() { if (this.#text === undefined && (this.value || this.ui)) this.replaceChildren(); }

  protected override updated(changed: PropertyValues<this>) {
    const from = performance.now();
    this.toggleAttribute('aria-busy', !!this.streaming);
    if (this.streaming) this.setAttribute('aria-busy', 'true');
    // Options that change how everything is drawn start from nothing.
    if (changed.has('types') || changed.has('actions') || changed.has('images') || changed.has('headingLevel') || changed.has('allowUrl')) this.#clear(0);
    this.#draw();
    const now = performance.now();
    this.#rest = now + (now - from);
  }

  /** Remove what was drawn from part `from` on, and a text section this leaves empty. */
  #clear(from: number) {
    for (const part of this.#parts.splice(from)) standing(part.node).remove();
    while (this.lastElementChild?.matches('.pm-prose:empty')) this.lastElementChild.remove();
  }

  #draw() {
    const streaming = !!this.streaming;
    const blocks: MdBlock[] = parseMarkdown(this.value ?? '');
    const ui = this.ui;
    if (ui !== undefined && ui !== null && ui !== '') blocks.push({ t: 'ui', text: typeof ui === 'string' ? ui : JSON.stringify(ui), open: typeof ui === 'string', raw: 'ui' });
    const next = blocks.map((block) => {
      // A block that never closed is finished when the stream is: it is drawn once more, as final.
      if (block.t === 'ui' || block.t === 'code') block.open = block.open && streaming;
      const text = block.raw === 'ui' ? block.t === 'ui' ? block.text : '' : block.raw ?? '';
      return { block, text, key: `${block.t}${'open' in block && block.open ? '…' : ''}${text}` };
    });
    let same = 0;
    while (same < next.length && same < this.#parts.length && next[same]!.key === this.#parts[same]!.key) same++;
    // The first changed block grows from what is drawn of it: a finished chart, a field one types in and a selection stay.
    // Only while the same answer goes on: another one does not start with the sections opened in the last.
    const [first, now] = [this.#parts[same], next[same]];
    const grows = first && now && first.prose === (now.block.t !== 'ui') && (this.#going || now.text.startsWith(first.text)) ? first.node : undefined;
    this.#going = streaming;
    if (grows) { this.#clear(same + 1); this.#parts.pop(); } else this.#clear(same);
    for (const [n, { block, text, key }] of next.slice(same).entries()) {
      const built: Part['built'] = new Map();
      const notes: Notes = [];
      const options: UiRenderOptions = {
        need, types: this.types, actions: this.actions, images: this.images !== 'off', built,
        ...(this.headingLevel ? { headingLevel: this.headingLevel } : {}), ...(this.allowUrl ? { allowUrl: this.allowUrl } : {}), ...(n === 0 && first ? { reuse: first.built } : {}),
      };
      const old = n === 0 ? grows : undefined;
      const part: Part = { key, text, node: drawBlock(block, options, this, notes, old), prose: block.t !== 'ui', built, notes };
      if (part.prose && !old) {
        // Text blocks share a section with the prose styles; components sit between sections at full width.
        let section = this.lastElementChild;
        if (!section?.matches('.pm-prose') || !this.#parts.at(-1)?.prose) section = this.appendChild(Object.assign(document.createElement('div'), { className: 'pm-prose' }));
        section.append(part.node);
      } else if (!old) this.appendChild(part.node);
      this.#parts.push(part);
    }
  }

  override render() { return html`<slot @slotchange=${this.#takeText}></slot>`; }
}

ownClass(PmAiResponse, 'pm-ai-response');
writesChildren(PmAiResponse);
defineElement('pm-ai-response', PmAiResponse, [aiCss], [answerCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-ai-response': PmAiResponse;
  }
}
