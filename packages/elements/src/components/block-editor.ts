import { safeUrl } from '../safe-url';
import { composing } from '../composing';
import { elementLocale } from '../locale';
import { type MessageKey, msg as translate } from '../messages';
import { watchLanguage } from '../watch-ancestors';
import { nextId, SafeHTMLElement, defineElement, contextAttributes, type ContextProps } from '../light-element';
import { attributeProperties, type AttributeProps } from '../attribute-properties';
import { transitionSheet } from '../transition-sheet';
import blockEditorCss from '../styles/block-editor';
import buttonCss from '../styles/button';
import fieldCss from '../styles/field';
import inputCss from '../styles/input';
import listboxCss from '../styles/listbox';
import { attachBelow, hidePopup, showPopup } from '../floating';
import { type DocBlock, TONES, WIDTHS, embedUrl, fromBlocks, readingStats, sanitizeBlocks, toBlocks, toMarkdown } from '../block-editor/content';
import { svg } from '../block-editor/icons';
import { TRANSITIONS } from '../transition';
import { isMac } from '../is-mac';

export { embedUrl, fromBlocks, sanitizeBlocks, toBlocks, toMarkdown, type DocBlock } from '../block-editor/content';

export interface PmBlockEditorEvents {
  'pm-input': { value: string; text: string };
  'pm-change': { value: string; text: string };
  'pm-upload-error': { file: File; error: unknown };
}

/** What a block can be turned into (the slash menu, the block menu and the toolbar's block type). */
interface Kind { id: string; label: MessageKey; icon: string; hint?: string | undefined; words: string; text: boolean }
const KINDS: Kind[] = [
  { id: 'p', label: 'Text', icon: 'pilcrow', words: 'paragraph text plain', text: true },
  { id: 'h1', label: 'Heading 1', icon: 'heading1', hint: '#', words: 'title h1 heading', text: true },
  { id: 'h2', label: 'Heading 2', icon: 'heading2', hint: '##', words: 'h2 heading section', text: true },
  { id: 'h3', label: 'Heading 3', icon: 'heading3', hint: '###', words: 'h3 heading subheading', text: true },
  { id: 'h4', label: 'Heading 4', icon: 'heading4', hint: '####', words: 'h4 heading', text: true },
  { id: 'ul', label: 'Bulleted list', icon: 'list', hint: '-', words: 'bullet unordered list', text: true },
  { id: 'ol', label: 'Numbered list', icon: 'listOrdered', hint: '1.', words: 'number ordered list', text: true },
  { id: 'check', label: 'Checklist', icon: 'listChecks', hint: '[]', words: 'todo task checklist checkbox', text: true },
  { id: 'quote', label: 'Quote', icon: 'quote', hint: '>', words: 'quote blockquote citation', text: true },
  { id: 'callout', label: 'Callout', icon: 'info', words: 'callout note tip warning info', text: true },
  { id: 'code', label: 'Code', icon: 'squareCode', hint: '```', words: 'code snippet pre', text: true },
  { id: 'image', label: 'Image', icon: 'image', words: 'image picture photo upload', text: false },
  { id: 'embed', label: 'Video', icon: 'play', hint: 'YouTube, Vimeo', words: 'video youtube vimeo embed', text: false },
  { id: 'table', label: 'Table', icon: 'table', words: 'table grid rows columns', text: false },
  { id: 'hr', label: 'Divider', icon: 'minus', hint: '---', words: 'divider separator line rule', text: false },
];
const KIND = Object.fromEntries(KINDS.map((k) => [k.id, k]));
type Mark = 'bold' | 'italic' | 'underline' | 'strike' | 'code' | 'mark' | 'link';
const MARKS: { id: Mark; label: MessageKey; icon: string; keys: string }[] = [
  { id: 'bold', label: 'Bold', icon: 'bold', keys: 'Mod+B' },
  { id: 'italic', label: 'Italic', icon: 'italic', keys: 'Mod+I' },
  { id: 'underline', label: 'Underline', icon: 'underline', keys: 'Mod+U' },
  { id: 'strike', label: 'Strikethrough', icon: 'strikethrough', keys: 'Mod+Shift+X' },
  { id: 'code', label: 'Inline code', icon: 'code', keys: 'Mod+E' },
  { id: 'mark', label: 'Highlight', icon: 'highlighter', keys: 'Mod+Shift+H' },
  { id: 'link', label: 'Link', icon: 'link', keys: 'Mod+K' },
];
const toneNames: Record<(typeof TONES)[number], MessageKey> = { info: 'Info', success: 'Success', warning: 'Warning', danger: 'Danger', neutral: 'Neutral' };
const ALIGNS: { id: string; label: MessageKey; icon: string }[] = [
  { id: '', label: 'Align start', icon: 'alignLeft' },
  { id: 'center', label: 'Align centre', icon: 'alignCenter' },
  { id: 'right', label: 'Align end', icon: 'alignRight' },
  { id: 'justify', label: 'Justify', icon: 'alignJustify' },
];
const TEXT_BLOCKS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'BLOCKQUOTE', 'ASIDE', 'PRE', 'UL', 'OL']);
const CHECK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
const MOD = isMac() ? '⌘' : 'Ctrl';

interface MenuItem { id: string; label: MessageKey; language?: string | undefined; icon?: string | undefined; hint?: string | undefined; group?: MessageKey | undefined; checked?: boolean | undefined; danger?: boolean | undefined }
type Snapshot = { html: string; sel: number[][] | null };
type Saved = { a: Node; ao: number; f: Node; fo: number };

/**
 * Block editor for long content: articles, blog posts, documentation and notes, written in blocks you can format,
 * align and drag into a new order.
 *
 * Blocks: text, four heading levels, bulleted, numbered and check lists, quotes, callouts, code, images, videos,
 * tables and dividers.
 *
 * - Type `/` for the block menu, or start a line with Markdown: `#`, `-`, `1.`, `[]` or `>` then a space; three
 *   backticks or `---` then Enter.
 * - Select text for its formatting bar: bold, italic, underline, strikethrough, inline code, highlight, link.
 * - Each block has a handle: drag it to move the block, or press it for the block menu (turn into, align, width,
 *   tone, move, duplicate, delete). From the keyboard: Alt+Shift+↑/↓ moves the block.
 * - Paste or drop pictures to upload them (`upload`), and paste a YouTube or Vimeo link on an empty line to embed it.
 * - Its own undo and redo (Mod+Z, Mod+Shift+Z) cover typing, formatting and moves.
 *
 * Form-associated: submits clean HTML (only the blocks and marks above; scripts and unknown markup never get in).
 * Also as JSON blocks (`blocks`) and Markdown (`markdown`). Sanitise again on the server before storing or showing.
 * For a comment or a short description, `<pm-editor>` is lighter.
 * @tag pm-block-editor
 * @attr {string} label - Visible label (required for accessibility).
 * @attr {string} name - Form field name.
 * @attr {string} value - Initial HTML.
 * @attr {string} placeholder - Shown in an empty document (default: "Write, or press / for blocks").
 * @attr {string} hint - Help text under the editor.
 * @attr {string} error - Error message; marks the editor invalid.
 * @attr {boolean} required - Must have content.
 * @attr {boolean} disabled - Not editable, not submitted.
 * @attr {boolean} readonly - Not editable, still submitted.
 * @attr {boolean} stats - Show the number of words and the reading time.
 * @attr {'full' | 'minimal'} toolbar - `full` (default), `minimal` (formatting bar and slash menu only).
 * @fires pm-input - The content changed.
 * @fires pm-change - The content changed and the editor lost focus.
 * @fires pm-upload-error - A picture could not be uploaded. `detail.file`, `detail.error`.
 * @example <pm-block-editor label="Article" name="body" stats></pm-block-editor>
 * @attr {'none' | 'fade' | 'scale' | 'slide-up' | 'slide-down' | 'slide-start' | 'slide-end' | 'expand' | 'custom'} transition - How its slash-command and mention lists open and close (default scale, from the text).
 */
export class PmBlockEditor extends SafeHTMLElement<PmBlockEditorEvents> {
  /**
   * Type only: the events this element fires and their detail.
   * @ignore Not a property: it stays out of custom-elements.json.
   */
  declare readonly $events: PmBlockEditorEvents;
  static formAssociated = true;
  static get observedAttributes() { return ['label', 'name', 'value', 'placeholder', 'hint', 'error', 'required', 'disabled', 'readonly', 'stats', 'toolbar']; }
  /**
   * Uploads a picture and gives its address. The default keeps it in the document as a data URL, which is fine for
   * a demo and small pictures; give your own to store pictures on your server.
   */
  upload: (file: File) => Promise<string> = (file) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });

  #internals = this.attachInternals?.();
  #id = nextId('be');
  #doc!: HTMLElement;
  #shell!: HTMLElement;
  #bar!: HTMLElement;
  #bubble!: HTMLElement;
  #menu!: HTMLElement;
  #ask!: HTMLElement;
  #handle!: HTMLButtonElement;
  #drop!: HTMLElement;
  #caret!: HTMLElement;
  #foot!: HTMLElement;
  #label!: HTMLElement;
  #hint!: HTMLElement;
  #error!: HTMLElement;
  #file!: HTMLInputElement;
  #built = false;
  #initial = '';
  #lastChange = '';
  #touched = false;
  #saved: Saved | null = null;
  #history: Snapshot[] = [];
  #future: Snapshot[] = [];
  #typing = 0;
  #hover: HTMLElement | null = null;
  #menuItems: MenuItem[] = [];
  #menuActive = 0;
  #menuPick: ((id: string) => void) | null = null;
  #menuDetach?: (() => void) | undefined;
  #slash: { block: HTMLElement; node: Text; start: number } | null = null;
  #askDone: ((v: string) => void) | null = null;
  #askDetach?: (() => void) | undefined;
  #cell: HTMLTableCellElement | null = null;
  #executing = false;

  /* ------------------------------------------------------------ API ------------------------------------------------------------ */

  /** The document as sanitised HTML (empty string when there is nothing in it). */
  get value(): string { return this.#built ? (this.#isEmpty() ? '' : sanitizeBlocks(this.#clean())) : this.getAttribute('value') ?? ''; }
  set value(v: string) {
    if (!this.#built) { this.setAttribute('value', v ?? ''); return; }
    if (this.value === v) return;
    // A value from outside is a new document: undo does not go back into the old one.
    this.#history = []; this.#future = [];
    this.#load(v ?? '');
    this.#remember();
    this.#lastChange = this.value;
  }
  /** The document as blocks (JSON): for storing, or for a renderer of your own. */
  get blocks(): DocBlock[] { return toBlocks(this.value); }
  set blocks(list: DocBlock[]) { this.value = fromBlocks(list ?? []); }
  /** The document as Markdown (GitHub flavoured). */
  get markdown(): string { return toMarkdown(this.value); }
  /** The document as plain text. */
  get text(): string { return (this.#doc?.innerText ?? '').replace(/ /g, ' ').trim(); }
  get disabled(): boolean { return this.hasAttribute('disabled'); }
  set disabled(v: boolean) { this.toggleAttribute('disabled', !!v); }
  get form() { return this.#internals?.form ?? null; }
  get validity() { return this.#internals?.validity; }
  checkValidity() { return this.#internals?.checkValidity() ?? true; }
  reportValidity() { this.#touched = true; this.#validate(); return this.#internals?.reportValidity() ?? true; }
  override focus(options?: FocusOptions) { this.#doc?.focus(options); }
  /** Undo the last change. */
  undo() { this.#step(true); }
  /** Redo what was undone. */
  redo() { this.#step(false); }

  /* ---------------------------------------------------------- Building ---------------------------------------------------------- */

  #unwatch?: VoidFunction;
  connectedCallback() {
    this.#unwatch = watchLanguage(this, () => this.#localize());
    // Moving the editor in the page disconnects and connects it again: it keeps listening.
    document.addEventListener('selectionchange', this.#onSelection);
    if (this.#built) { this.#localize(); return; }
    this.#built = true;
    this.classList.add('pm-block-editor');
    this.#initial = this.getAttribute('value') ?? this.innerHTML;
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, attrs: Record<string, string> = {}) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      return n;
    };
    const id = this.#id;
    const field = el('div', 'pm-field');
    this.#label = el('span', 'pm-label', { id: `${id}-l` });
    this.#shell = el('div', 'pm-be');
    this.#bar = el('div', 'pm-be-toolbar', { role: 'toolbar', 'aria-controls': `${id}-d` });
    this.#doc = el('div', 'pm-be-doc', { id: `${id}-d`, role: 'textbox', 'aria-multiline': 'true', 'aria-labelledby': `${id}-l`, contenteditable: 'true', spellcheck: 'true' });
    this.#handle = el('button', 'pm-be-handle', { type: 'button', 'aria-haspopup': 'menu', tabindex: '-1' });
    this.#handle.innerHTML = svg('gripVertical');
    this.#handle.hidden = true;
    this.#drop = el('div', 'pm-be-drop', { 'aria-hidden': 'true' });
    this.#drop.hidden = true;
    this.#caret = el('span', 'pm-be-caret', { 'aria-hidden': 'true' });
    this.#bubble = el('div', 'pm-be-bubble', { role: 'toolbar', popover: 'manual' });
    this.#menu = el('div', 'pm-listbox-popup pm-be-menu', { popover: 'manual' });
    this.#ask = el('div', 'pm-be-ask', { popover: 'manual', role: 'dialog' });
    this.#foot = el('div', 'pm-be-foot', { 'aria-live': 'polite' });
    this.#hint = el('span', 'pm-hint', { id: `${id}-h` });
    this.#error = el('span', 'pm-error', { id: `${id}-e`, hidden: '' });
    this.#file = el('input', '', { type: 'file', accept: 'image/*', multiple: '', hidden: '', tabindex: '-1', 'aria-hidden': 'true' });
    this.#shell.append(this.#bar, this.#doc, this.#handle, this.#drop, this.#caret, this.#foot);
    field.append(this.#label, this.#shell, this.#hint, this.#error);
    this.replaceChildren(field, this.#bubble, this.#menu, this.#ask, this.#file);
    this.#load(this.#initial);
    this.#lastChange = this.value;
    this.#remember();
    this.#render();
    this.#wire();
  }

  disconnectedCallback() { this.#unwatch?.();
    document.removeEventListener('selectionchange', this.#onSelection);
    this.#closeMenu(); this.#closeAsk(); hidePopup(this.#bubble);
  }

  attributeChangedCallback(name: string, _old: string | null, value: string | null) {
    if (!this.#built) return;
    if (name === 'value') { this.value = value ?? ''; return; }
    if (name === 'name') { this.#sync(); return; }
    if (name === 'disabled') this.#sync();
    this.#render();
    this.#validate();
  }
  formResetCallback() { if (this.#built) { this.#load(this.#initial); this.#touched = false; this.#history = []; this.#future = []; this.#remember(); } }
  formDisabledCallback(d: boolean) { this.toggleAttribute('data-form-disabled', d); this.#render(); }
  formStateRestoreCallback(state: string | File | FormData | null) { if (typeof state === 'string') this.value = state; }

  /** Disabled by its own attribute or by a fieldset around it. */
  get #off() { return this.disabled || this.hasAttribute('data-form-disabled'); }
  get #locked() { return this.#off || this.hasAttribute('readonly'); }

  #tools = new Map<HTMLButtonElement, { label: MessageKey; keys: string }>();
  #menuLabel: MessageKey = 'Blocks';
  #labelAsk?: VoidFunction | undefined;

  #nameTool(button: HTMLButtonElement, key: MessageKey, keys: string) {
    const label = translate(this, key);
    button.title = keys ? `${label} (${keys.replace('Mod', MOD)})` : label;
    button.setAttribute('aria-label', label);
  }

  // Keep the contenteditable, toolbar buttons, open question and selection in place.
  #localize() {
    const label = this.getAttribute('label') ?? translate(this, 'Content');
    this.#label.textContent = label;
    this.#doc.setAttribute('data-placeholder', this.getAttribute('placeholder') ?? translate(this, 'Write, or press / for blocks'));
    this.#doc.querySelectorAll('figcaption').forEach((cap) => cap.setAttribute('data-placeholder', translate(this, 'Add a caption')));
    this.#bar.setAttribute('aria-label', translate(this, '{label}: blocks and formatting', { label }));
    this.#bubble.setAttribute('aria-label', translate(this, 'Text formatting'));
    for (const [button, tool] of this.#tools) this.#nameTool(button, tool.label, tool.keys);
    this.#bubble.querySelectorAll<HTMLButtonElement>('button').forEach((button, i) => {
      const mark = MARKS[i];
      if (mark) this.#nameTool(button, mark.label, mark.keys);
    });
    this.#nameHandle(this.#hover);
    if (this.#menuPick) this.#renderMenu();
    this.#labelAsk?.();
    this.#states();
    this.#stats();
    this.#validate();
  }

  #nameHandle(block: HTMLElement | null) {
    const label = translate(this, block ? KIND[this.#kindOf(block)]?.label ?? 'Block' : 'Block');
    this.#handle.setAttribute('aria-label', translate(this, '{label}: drag to move, or press for options', { label }));
  }

  #render() {
    if (!this.#label) return;
    this.#label.toggleAttribute('data-required', this.hasAttribute('required'));
    const locked = this.#locked;
    this.#doc.setAttribute('contenteditable', locked ? 'false' : 'true');
    this.#doc.tabIndex = this.#off ? -1 : 0;
    this.#doc.toggleAttribute('aria-required', this.hasAttribute('required'));
    if (this.hasAttribute('readonly')) this.#doc.setAttribute('aria-readonly', 'true'); else this.#doc.removeAttribute('aria-readonly');
    this.#shell.toggleAttribute('data-disabled', this.#off);
    if (this.#off) this.#doc.setAttribute('aria-disabled', 'true'); else this.#doc.removeAttribute('aria-disabled');
    this.#shell.toggleAttribute('data-locked', locked);
    const hint = this.getAttribute('hint');
    this.#hint.textContent = hint ?? '';
    this.#hint.hidden = !hint;
    this.#bar.hidden = this.getAttribute('toolbar') === 'minimal';
    this.#renderBar();
    this.#localize();
  }

  /** The top toolbar: block type, marks, alignment, lists, inserts, undo and redo. One tab stop; arrows move. */
  #renderBar() {
    this.#tools.clear();
    const b = (cmd: string, label: MessageKey, icon: string, keys = '', pressed?: boolean) => {
      const n = document.createElement('button');
      n.type = 'button'; n.className = 'pm-be-tool'; n.dataset['cmd'] = cmd;
      this.#tools.set(n, { label, keys });
      if (pressed !== undefined) n.setAttribute('aria-pressed', String(pressed));
      n.innerHTML = svg(icon);
      n.disabled = this.#locked;
      n.tabIndex = -1;
      return n;
    };
    const sep = () => { const s = document.createElement('span'); s.className = 'pm-be-sep'; s.setAttribute('role', 'separator'); return s; };
    const type = document.createElement('button');
    type.type = 'button'; type.className = 'pm-be-tool pm-be-type'; type.dataset['cmd'] = 'type'; type.setAttribute('aria-haspopup', 'menu');
    type.innerHTML = `<span class="pm-be-type-label"></span>${svg('type')}`;
    type.disabled = this.#locked;
    const nodes: HTMLElement[] = [type, sep(), ...MARKS.map((m) => b(`mark:${m.id}`, m.label, m.icon, m.keys, false)), sep(),
      b('align', 'Alignment', 'alignLeft'), sep(),
      b('kind:ul', 'Bulleted list', 'list', '', false), b('kind:ol', 'Numbered list', 'listOrdered', '', false), b('kind:check', 'Checklist', 'listChecks', '', false), sep(),
      b('insert', 'Insert block', 'plus'), sep(),
      b('undo', 'Undo', 'undo2', 'Mod+Z'), b('redo', 'Redo', 'redo2', 'Mod+Shift+Z')];
    nodes[0]!.tabIndex = 0;
    this.#bar.replaceChildren(...nodes);
  }

  #wire() {
    const doc = this.#doc;
    doc.addEventListener('keydown', this.#onKey);
    doc.addEventListener('beforeinput', this.#onBeforeInput);
    doc.addEventListener('input', this.#onInput);
    doc.addEventListener('paste', this.#onPaste);
    doc.addEventListener('drop', this.#onDrop);
    doc.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
    doc.addEventListener('pointerdown', this.#onDocPointer);
    doc.addEventListener('focus', () => this.toggleAttribute('data-focus', true));
    doc.addEventListener('blur', () => {
      this.removeAttribute('data-focus');
      this.#touched = true; this.#validate();
      const v = this.value;
      if (v !== this.#lastChange) { this.#lastChange = v; this.#notify('pm-change'); }
    });
    this.#shell.addEventListener('pointermove', this.#onHover);
    this.#shell.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.#pointerIn = true; });
    this.#shell.addEventListener('pointerleave', () => { this.#pointerIn = false; if (!this.#dragging) this.#showHandle(this.#blockAtCaret()); });
    this.#handle.addEventListener('pointerdown', this.#onHandleDown);
    this.#handle.addEventListener('click', () => { if (!this.#moved) this.#toggleMenu(this.#handle, () => this.#openBlockMenu()); });
    this.#handle.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); this.#openBlockMenu(); } });
    // Toolbars keep the text selection while pressed with a pointer.
    for (const bar of [this.#bar, this.#bubble]) {
      bar.addEventListener('pointerdown', (e) => { if ((e.target as HTMLElement).closest('button')) e.preventDefault(); });
      bar.addEventListener('click', (e) => { const t = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-cmd]'); if (t && !t.disabled) this.#command(t.dataset['cmd']!, t); });
      bar.addEventListener('keydown', this.#onBarKey);
    }
    this.#menu.addEventListener('pointerdown', (e) => e.preventDefault());
    this.#file.addEventListener('change', () => {
      const files = [...(this.#file.files ?? [])]; this.#file.value = '';
      const replacing = this.#replacing; this.#replacing = null;
      if (replacing) { void this.#replaceImage(replacing, files.find((f) => f.type.startsWith('image/'))); return; }
      void this.#insertImages(files, this.#saved ? this.#blockOf(this.#saved.f) : null);
    });
    // The picker closed without a file: nothing is being replaced any more.
    this.#file.addEventListener('cancel', () => { this.#replacing = null; });
    this.addEventListener('invalid', () => { this.#touched = true; this.#validate(); });
    // A click outside closes the menus.
    this.addEventListener('focusout', () => queueMicrotask(() => { if (!this.contains(document.activeElement)) { this.#closeMenu(); hidePopup(this.#bubble); } }));
  }

  /* --------------------------------------------------------- Document --------------------------------------------------------- */

  #load(html: string) {
    this.#doc.innerHTML = sanitizeBlocks(html);
    this.#normalize();
    this.#sync();
  }

  /** The editing DOM made into clean HTML: the editor's own attributes off. */
  #clean(): string {
    const copy = this.#doc.cloneNode(true) as HTMLElement;
    for (const n of copy.querySelectorAll('[contenteditable], [data-selected], [data-placeholder], [data-dragging]')) {
      n.removeAttribute('contenteditable'); n.removeAttribute('data-selected'); n.removeAttribute('data-placeholder'); n.removeAttribute('data-dragging');
    }
    for (const cap of copy.querySelectorAll('figcaption')) if (!cap.textContent?.trim()) cap.remove();
    for (const code of copy.querySelectorAll('pre > code')) code.textContent = (code.textContent ?? '').replace(/\n$/, '');
    // The empty line kept at the end for the caret is not content.
    while (copy.lastElementChild?.tagName === 'P' && !copy.lastElementChild.textContent?.trim() && !copy.lastElementChild.querySelector('img')) copy.lastElementChild.remove();
    return copy.innerHTML;
  }

  #isEmpty() { return !this.text && !this.#doc.querySelector('img, iframe, hr, table, li'); }

  /**
   * Keep the document a list of blocks: loose text and wrappers become paragraphs, spans a browser adds when
   * blocks merge are unwrapped, pictures and videos are islands with an editable caption, and there is always a
   * line to type on after the last block. The caret stays where it was.
   */
  #normalize() {
    const doc = this.#doc;
    let sel = this.#selection();
    for (const n of [...doc.childNodes]) {
      if (n.nodeType === Node.TEXT_NODE) {
        if (!n.textContent?.trim()) { if (n.textContent === '' || !n.previousSibling) n.remove(); continue; }
        const p = document.createElement('p'); n.replaceWith(p); p.appendChild(n); continue;
      }
      if (n.nodeType !== Node.ELEMENT_NODE) { n.remove(); continue; }
      const el = n as HTMLElement;
      if (el.tagName === 'DIV' || el.tagName === 'SECTION') { const p = document.createElement('p'); el.replaceWith(p); while (el.firstChild) p.appendChild(el.firstChild); for (const a of ['style']) if (el.getAttribute(a)) p.setAttribute(a, el.getAttribute(a)!); continue; }
      if (!TEXT_BLOCKS.has(el.tagName) && !['FIGURE', 'HR', 'TABLE'].includes(el.tagName)) { const p = document.createElement('p'); el.replaceWith(p); p.appendChild(el); }
    }
    for (const span of doc.querySelectorAll('span:not(.pm-be-caret)')) span.replaceWith(...span.childNodes);
    for (const n of doc.querySelectorAll<HTMLElement>('b, i, strong, em, u, s, code, mark, a, li, p, h1, h2, h3, h4, blockquote, aside, td, th')) {
      const align = n.style.textAlign;
      if (n.getAttribute('style') !== null) { n.removeAttribute('style'); if (align && /^(center|right|justify)$/.test(align) && !/^(B|I|STRONG|EM|U|S|CODE|MARK|A)$/.test(n.tagName)) n.style.textAlign = align; }
    }
    for (const f of doc.querySelectorAll<HTMLElement>(':scope > figure')) {
      f.setAttribute('contenteditable', 'false');
      let cap = f.querySelector('figcaption');
      if (!cap) { cap = document.createElement('figcaption'); f.appendChild(cap); }
      cap.setAttribute('contenteditable', this.#locked ? 'false' : 'true');
      cap.setAttribute('data-placeholder', translate(this, 'Add a caption'));
      const img = f.querySelector('img');
      if (img) { img.draggable = false; img.setAttribute('loading', 'lazy'); }
    }
    for (const t of doc.querySelectorAll(':scope > hr')) t.setAttribute('contenteditable', 'false');
    // A code block is one <code> of plain text: text typed beside it goes in, and an empty one holds a <br>.
    for (const pre of doc.querySelectorAll<HTMLElement>(':scope > pre')) {
      let code = pre.querySelector(':scope > code');
      if (!code) { code = document.createElement('code'); pre.prepend(code); }
      const stray = [...pre.childNodes].filter((n) => n !== code);
      if (stray.length) {
        const at = sel?.a;
        const caret = at && stray.some((n) => n === at || n.contains(at)) ? this.#textBefore(pre).length : -1;
        code.textContent = pre.textContent ?? '';
        for (const n of stray) n.remove();
        if (caret >= 0 && code.firstChild) { this.#caretTo(code.firstChild, Math.min(caret, code.textContent.length)); sel = null; }
      }
      if (!code.textContent && !code.querySelector('br')) code.replaceChildren(document.createElement('br'));
    }
    // An empty line holds a <br>: without one a browser has no line to put the caret on.
    for (const b of doc.querySelectorAll<HTMLElement>(':scope > :is(p, h1, h2, h3, h4, blockquote, aside), :scope > :is(ul, ol) li, td, th')) {
      if (!b.textContent && !b.querySelector('br, img, ul, ol')) b.replaceChildren(document.createElement('br'));
    }
    const last = doc.lastElementChild;
    if (!last || !TEXT_BLOCKS.has(last.tagName) || last.tagName === 'PRE') doc.appendChild(Object.assign(document.createElement('p'), { innerHTML: '<br>' }));
    if (sel) this.#restore(sel);
  }

  /** The block (a child of the document) a node is in. */
  #blockOf(node: Node | null | undefined): HTMLElement | null {
    let n: Node | null | undefined = node;
    while (n && n.parentNode !== this.#doc) n = n.parentNode;
    return n && n.nodeType === Node.ELEMENT_NODE ? (n as HTMLElement) : null;
  }
  #blockAtCaret() { const s = document.getSelection(); return s && this.#doc.contains(s.anchorNode) ? this.#blockOf(s.anchorNode) : null; }
  #kindOf(b: Element | null): string {
    if (!b) return 'p';
    const t = b.tagName;
    if (t === 'UL') return b.hasAttribute('data-checklist') ? 'check' : 'ul';
    return ({ P: 'p', H1: 'h1', H2: 'h2', H3: 'h3', H4: 'h4', OL: 'ol', BLOCKQUOTE: 'quote', ASIDE: 'callout', PRE: 'code', HR: 'hr', TABLE: 'table' } as Record<string, string>)[t]
      ?? (b.querySelector('iframe') ? 'embed' : 'image');
  }

  /* --------------------------------------------------------- Selection --------------------------------------------------------- */

  #selection(): Saved | null {
    const s = document.getSelection();
    if (!s || !s.anchorNode || !this.#doc.contains(s.anchorNode) || !this.#doc.contains(s.focusNode)) return null;
    return { a: s.anchorNode, ao: s.anchorOffset, f: s.focusNode!, fo: s.focusOffset };
  }
  #restore(s: Saved) {
    const len = (n: Node) => (n.nodeType === Node.TEXT_NODE ? n.textContent!.length : n.childNodes.length);
    if (!this.#doc.contains(s.a) || !this.#doc.contains(s.f)) return;
    try { document.getSelection()?.setBaseAndExtent(s.a, Math.min(s.ao, len(s.a)), s.f, Math.min(s.fo, len(s.f))); } catch { /* moved: leave it */ }
  }
  #caretTo(node: Node, offset = 0) { const r = document.createRange(); r.setStart(node, offset); r.collapse(true); const s = document.getSelection(); s?.removeAllRanges(); s?.addRange(r); }
  #caretToEnd(el: Node) { const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const s = document.getSelection(); s?.removeAllRanges(); s?.addRange(r); }
  /** A selection as paths of child indexes from the document: it survives the document being rebuilt (undo). */
  #path(): number[][] | null {
    const s = this.#selection();
    if (!s) return null;
    const to = (n: Node, o: number) => { const p: number[] = [o]; let x: Node | null = n; while (x && x !== this.#doc) { p.unshift([...x.parentNode!.childNodes].indexOf(x as ChildNode)); x = x.parentNode; } return p; };
    return [to(s.a, s.ao), to(s.f, s.fo)];
  }
  #fromPath(p: number[][] | null) {
    if (!p) return;
    const at = (path: number[]) => { let n: Node = this.#doc; for (const i of path.slice(0, -1)) { const c = n.childNodes[i]; if (!c) break; n = c; } return [n, path.at(-1)!] as const; };
    const [a, ao] = at(p[0]!); const [f, fo] = at(p[1]!);
    this.#restore({ a, ao, f, fo });
  }
  #textBefore(block: HTMLElement): string {
    const s = document.getSelection();
    if (!s?.rangeCount) return '';
    const r = document.createRange();
    r.selectNodeContents(block);
    const at = s.getRangeAt(0);
    r.setEnd(at.startContainer, at.startOffset);
    return r.toString();
  }

  /* ---------------------------------------------------------- History ---------------------------------------------------------- */

  /** A snapshot of the document for undo, taken before each change (typing is grouped). */
  #remember() {
    const html = this.#doc.innerHTML;
    if (this.#history.at(-1)?.html === html) return;
    this.#history.push({ html, sel: this.#path() });
    if (this.#history.length > 200) this.#history.shift();
    this.#future = [];
    this.#states();
  }
  #step(back: boolean) {
    this.#flushTyping();
    let entry: Snapshot | undefined;
    if (back) { if (this.#history.length < 2) return; this.#future.push(this.#history.pop()!); entry = this.#history.at(-1)!; }
    else { entry = this.#future.pop(); if (!entry) return; this.#history.push(entry); }
    this.#doc.innerHTML = entry.html;
    this.#normalize();
    this.#doc.focus({ preventScroll: true });
    this.#fromPath(entry.sel);
    this.#sync();
    this.#notify('pm-input');
  }
  #flushTyping() { if (this.#typing) { clearTimeout(this.#typing); this.#typing = 0; this.#remember(); } }
  /** Wrap a change: snapshot after it, so one undo takes it back. */
  #change(fn: () => void) {
    this.#flushTyping();
    fn();
    this.#normalize();
    this.#remember();
    this.#sync();
    this.#notify('pm-input');
  }

  /* ---------------------------------------------------------- Events ---------------------------------------------------------- */

  #notify(name: 'pm-input' | 'pm-change') {
    this.dispatchEvent(new CustomEvent(name, { detail: { value: this.value, text: this.text }, bubbles: true, composed: true }));
  }

  #onInput = (e: Event) => {
    this.#normalize();
    if (this.#slash) this.#filterSlash();
    const ie = e as InputEvent;
    // Typing is one step of undo per pause, not per letter.
    if (this.#typing) clearTimeout(this.#typing);
    this.#typing = window.setTimeout(() => { this.#typing = 0; this.#remember(); }, ie.inputType === 'insertText' && ie.data !== ' ' ? 600 : 0);
    // A new item of a checklist starts unticked.
    const li = (document.getSelection()?.anchorNode as Element | null)?.parentElement?.closest?.('ul[data-checklist] > li');
    if (li && !li.textContent && li.getAttribute('data-checked')) li.removeAttribute('data-checked');
    this.#touched = true;
    this.#sync();
    this.#notify('pm-input');
  };

  #onBeforeInput = (e: InputEvent) => {
    if (this.#executing) return;
    if (e.inputType === 'historyUndo') { e.preventDefault(); this.undo(); }
    else if (e.inputType === 'historyRedo') { e.preventDefault(); this.redo(); }
    else if (e.inputType === 'formatBold') { e.preventDefault(); this.#mark('bold'); }
    else if (e.inputType === 'formatItalic') { e.preventDefault(); this.#mark('italic'); }
    else if (e.inputType === 'formatUnderline') { e.preventDefault(); this.#mark('underline'); }
  };

  #onKey = (e: KeyboardEvent) => {
    if (composing(e)) return;
    if (this.#menu.matches(':popover-open') && this.#menuKey(e)) return;
    const mod = e.metaKey || e.ctrlKey;
    const key = e.key.toLowerCase();
    const block = this.#blockAtCaret();
    if (mod && !e.altKey) {
      const marks: Record<string, Mark> = { b: 'bold', i: 'italic', u: 'underline', e: 'code', k: 'link' };
      if (!e.shiftKey && marks[key]) { e.preventDefault(); this.#mark(marks[key]!); return; }
      if (e.shiftKey && key === 'x') { e.preventDefault(); this.#mark('strike'); return; }
      if (e.shiftKey && key === 'h') { e.preventDefault(); this.#mark('mark'); return; }
      if (key === 'z') { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); return; }
      if (key === 'y') { e.preventDefault(); this.redo(); return; }
      if (e.shiftKey && /^[lerj]$/.test(key)) { e.preventDefault(); this.#align(({ l: '', e: 'center', r: 'right', j: 'justify' } as Record<string, string>)[key]!); return; }
      if (key === 'enter' && block?.matches('ul[data-checklist]')) { e.preventDefault(); this.#toggleCheck(); return; }
    }
    if (mod && e.altKey && /^[0-4]$/.test(e.key)) { e.preventDefault(); this.#turnInto(e.key === '0' ? 'p' : `h${e.key}`); return; }
    if (e.altKey && e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); this.#moveBlock(block, e.key === 'ArrowUp' ? -1 : 1); return; }
    if (!block) return;
    const sel = document.getSelection()!;
    const collapsed = sel.isCollapsed;
    // Markdown at the start of a line: "# " "- " "1. " "[] " "> ".
    if (e.key === ' ' && collapsed && /^(P|H[1-4])$/.test(block.tagName)) {
      const before = this.#textBefore(block);
      const map: Record<string, string> = { '#': 'h1', '##': 'h2', '###': 'h3', '####': 'h4', '-': 'ul', '*': 'ul', '1.': 'ol', '[]': 'check', '[ ]': 'check', '>': 'quote', '!': 'callout' };
      if (map[before] && block.tagName === 'P') { e.preventDefault(); this.#change(() => { this.#stripStart(block, before.length); this.#turnIntoNow(block, map[before]!); }); return; }
    }
    if (e.key === 'Enter' && !e.shiftKey && collapsed) {
      const before = block.tagName === 'P' ? this.#textBefore(block) : '';
      const all = block.textContent ?? '';
      if (block.tagName === 'P' && before === all && /^```[\w+-]*$/.test(all)) { e.preventDefault(); this.#change(() => { const lang = all.slice(3); block.textContent = ''; const pre = this.#turnIntoNow(block, 'code'); if (lang) pre.setAttribute('data-lang', lang); }); return; }
      if (block.tagName === 'P' && before === all && /^(---|\*\*\*|___)$/.test(all)) { e.preventDefault(); this.#change(() => { const hr = document.createElement('hr'); const p = Object.assign(document.createElement('p'), { innerHTML: '<br>' }); block.replaceWith(hr, p); this.#caretTo(p); }); return; }
      if (block.tagName === 'PRE') {
        e.preventDefault();
        // Enter on an empty last line leaves the code block.
        const before = this.#textBefore(block);
        const after = (block.textContent ?? '').slice(before.length);
        if (before.endsWith('\n') && /^\n?$/.test(after)) {
          this.#change(() => { block.querySelector('code')!.textContent = before.replace(/\n+$/, ''); const next = block.nextElementSibling; const p = next?.tagName === 'P' && !next.textContent ? next : block.after(Object.assign(document.createElement('p'), { innerHTML: '<br>' })) ?? block.nextElementSibling!; this.#caretTo(p, 0); });
          return;
        }
        this.#change(() => this.#insertCode(block, '\n'));
        return;
      }
      // At the end of a heading, quote or callout the next line is plain text.
      if (/^(H[1-4]|BLOCKQUOTE|ASIDE)$/.test(block.tagName) && this.#textBefore(block) === (block.textContent ?? '')) {
        e.preventDefault();
        this.#change(() => { const p = Object.assign(document.createElement('p'), { innerHTML: '<br>' }); block.after(p); this.#caretTo(p); });
        return;
      }
    }
    if (e.key === 'Tab') {
      if (block.tagName === 'PRE') { e.preventDefault(); this.#change(() => this.#insertCode(block, '  ')); return; }
      if (block.tagName === 'TABLE') { e.preventDefault(); this.#tableTab(e.shiftKey); return; }
      if (block.tagName === 'UL' || block.tagName === 'OL') { e.preventDefault(); this.#change(() => this.#indent(e.shiftKey)); return; }
    }
    if (e.key === 'Backspace' && collapsed && this.#textBefore(block) === '' && sel.anchorOffset === 0) {
      // At the start of a heading, quote, callout or list: back to plain text first.
      if (/^(H[1-4]|BLOCKQUOTE|ASIDE|PRE)$/.test(block.tagName)) { e.preventDefault(); this.#change(() => this.#turnIntoNow(block, 'p')); return; }
      if ((block.tagName === 'UL' || block.tagName === 'OL') && block.firstElementChild?.contains(sel.anchorNode)) { e.preventDefault(); this.#change(() => this.#turnIntoNow(block, 'p')); return; }
      const prev = block.previousElementSibling as HTMLElement | null;
      if (prev && (prev.tagName === 'FIGURE' || prev.tagName === 'HR' || prev.tagName === 'TABLE')) {
        e.preventDefault();
        if (prev.hasAttribute('data-selected') || prev.tagName === 'HR') this.#change(() => { prev.remove(); if (!block.textContent && block.tagName === 'P' && block.previousElementSibling) { /* keep the line */ } });
        else this.#select(prev);
        return;
      }
    }
    const selected = this.#doc.querySelector<HTMLElement>(':scope > [data-selected]');
    if (selected && (e.key === 'Backspace' || e.key === 'Delete')) { e.preventDefault(); this.#change(() => { const next = selected.nextElementSibling; selected.remove(); if (next) this.#caretTo(next, 0); }); return; }
    if (selected && e.key === 'Enter') { e.preventDefault(); this.#change(() => { const p = Object.assign(document.createElement('p'), { innerHTML: '<br>' }); selected.after(p); this.#caretTo(p); }); return; }
    if (selected && !['Shift', 'Control', 'Meta', 'Alt'].includes(e.key)) this.#select(null);
  };

  /**
   * Text into a code block at the caret, as plain characters (a browser's own insert turns newlines into <br>).
   * A newline at the very end gets a second one after the caret: a browser shows no line for a final newline.
   */
  #insertCode(pre: HTMLElement, text: string) {
    const code = pre.querySelector('code') ?? pre.appendChild(document.createElement('code'));
    const s = document.getSelection();
    if (!s?.rangeCount) return;
    const r = s.getRangeAt(0);
    r.deleteContents();
    const before = this.#textBefore(pre);
    const full = code.textContent ?? '';
    const after = full.slice(before.length);
    const tail = text.endsWith('\n') && after === '' ? '\n' : '';
    code.textContent = before + text + after + tail;
    const node = code.firstChild as Text;
    this.#caretTo(node, before.length + text.length);
  }

  #select(block: HTMLElement | null) {
    for (const s of this.#doc.querySelectorAll('[data-selected]')) s.removeAttribute('data-selected');
    if (block) { block.setAttribute('data-selected', ''); document.getSelection()?.removeAllRanges(); this.#doc.focus({ preventScroll: true }); this.#showHandle(block); }
  }

  #onDocPointer = (e: PointerEvent) => {
    const t = e.target as HTMLElement;
    // A figure or a divider is chosen as a whole (Delete removes it, Enter adds a line after).
    const island = t.closest('figure, hr');
    if (island && !t.closest('figcaption') && this.#doc.contains(island)) { e.preventDefault(); this.#select(island as HTMLElement); return; }
    this.#select(null);
    // The box of a checklist item ticks it.
    const li = t.closest<HTMLElement>('ul[data-checklist] > li');
    if (li && !this.#locked) {
      const r = li.getBoundingClientRect();
      const rtl = getComputedStyle(li).direction === 'rtl';
      const x = rtl ? r.right - e.clientX : e.clientX - r.left;
      if (x < 0) { e.preventDefault(); this.#change(() => li.toggleAttribute('data-checked', li.getAttribute('data-checked') !== 'true') && li.setAttribute('data-checked', 'true')); this.#fixChecked(li); }
    }
  };
  #fixChecked(li: HTMLElement) { if (li.hasAttribute('data-checked') && li.getAttribute('data-checked') !== 'true') li.removeAttribute('data-checked'); this.#remember(); this.#sync(); }
  #toggleCheck() {
    const li = (document.getSelection()?.anchorNode as Node | null);
    const item = (li?.nodeType === Node.ELEMENT_NODE ? (li as Element) : li?.parentElement)?.closest('ul[data-checklist] > li');
    if (!item) return;
    this.#change(() => { if (item.getAttribute('data-checked') === 'true') item.removeAttribute('data-checked'); else item.setAttribute('data-checked', 'true'); });
  }

  #onSelection = () => {
    const s = this.#selection();
    if (!s) { if (!this.contains(document.activeElement)) hidePopup(this.#bubble); return; }
    this.#saved = s;
    if (this.#slash && !this.#slash.block.contains(s.f)) this.#closeMenu();
    this.#states();
    const sel = document.getSelection()!;
    const block = this.#blockOf(s.a);
    // The formatting bar: over a selection of text that is not code.
    if (!sel.isCollapsed && !this.#locked && block && block.tagName !== 'PRE' && sel.toString().trim()) this.#showBubble();
    else hidePopup(this.#bubble);
    // The handle follows the pointer while it is over the editor, and the caret otherwise (keyboard, touch).
    if (!this.#dragging && !this.#pointerIn) this.#showHandle(block);
  };

  /* -------------------------------------------------------- Marks (inline) -------------------------------------------------------- */

  #inside(tag: string): HTMLElement | null {
    const s = document.getSelection();
    let n: Node | null | undefined = s?.anchorNode;
    while (n && n !== this.#doc) { if (n.nodeType === Node.ELEMENT_NODE && (n as Element).tagName === tag) return n as HTMLElement; n = n.parentNode; }
    return null;
  }

  #mark(m: Mark) {
    if (this.#locked) return;
    if (this.#saved && !this.#selection()) { this.#doc.focus({ preventScroll: true }); this.#restore(this.#saved); }
    if (this.#blockAtCaret()?.tagName === 'PRE') return;
    if (m === 'link') { this.#editLink(); return; }
    this.#change(() => {
      if (m === 'bold' || m === 'italic' || m === 'underline' || m === 'strike') {
        // WebKit sends beforeinput from inside execCommand: #onBeforeInput must not take it as the user's.
        this.#executing = true;
        try {
          document.execCommand('styleWithCSS', false, 'false');
          document.execCommand(m === 'strike' ? 'strikeThrough' : m, false);
        } finally { this.#executing = false; }
        return;
      }
      this.#toggleWrap(m === 'code' ? 'CODE' : 'MARK');
    });
  }

  /** Inline code and highlight: wrap the selection, or take the wrapper off when the selection is in one. */
  #toggleWrap(tag: 'CODE' | 'MARK') {
    const s = document.getSelection();
    if (!s?.rangeCount) return;
    const on = this.#inside(tag);
    if (on) { const kids = [...on.childNodes]; on.replaceWith(...kids); if (kids.length) { const r = document.createRange(); r.setStartBefore(kids[0]!); r.setEndAfter(kids.at(-1)!); s.removeAllRanges(); s.addRange(r); } return; }
    const r = s.getRangeAt(0);
    if (r.collapsed) return;
    const frag = r.extractContents();
    for (const same of frag.querySelectorAll(tag.toLowerCase())) same.replaceWith(...same.childNodes);
    const w = document.createElement(tag.toLowerCase());
    w.appendChild(frag);
    r.insertNode(w);
    const nr = document.createRange(); nr.selectNodeContents(w); s.removeAllRanges(); s.addRange(nr);
  }

  #editLink() {
    const current = this.#inside('A') as HTMLAnchorElement | null;
    const saved = this.#selection();
    this.#askFor({ label: 'Link address', placeholder: 'https://', value: current?.getAttribute('href') ?? '', remove: !!current, anchor: this.#selectionRect() }, (href) => {
      if (saved) { this.#doc.focus({ preventScroll: true }); this.#restore(saved); }
      this.#change(() => {
        const link = this.#inside('A') as HTMLAnchorElement | null;
        if (!href) { if (link) link.replaceWith(...link.childNodes); else document.execCommand('unlink'); return; }
        if (!safeUrl(href)) return;
        if (link) { link.setAttribute('href', href); return; }
        const sel = document.getSelection()!;
        if (sel.isCollapsed) { const a = Object.assign(document.createElement('a'), { href, textContent: href }); sel.getRangeAt(0).insertNode(a); this.#caretToEnd(a); }
        else document.execCommand('createLink', false, href);
      });
    });
  }

  /* ----------------------------------------------------------- Blocks ----------------------------------------------------------- */

  #stripStart(block: HTMLElement, chars: number) {
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    let left = chars;
    for (let t = walker.nextNode() as Text | null; t && left > 0; t = walker.nextNode() as Text | null) {
      const take = Math.min(left, t.length);
      t.deleteData(0, take);
      left -= take;
    }
  }

  #turnInto(kind: string) {
    const block = this.#blockAtCaret() ?? this.#hover;
    if (!block || this.#locked) return;
    if (!KIND[kind]?.text) { this.#insert(kind, block); return; }
    this.#change(() => this.#turnIntoNow(block, kind));
  }

  /** Change a block's kind, keeping its text (a list's items become lines, lines become items). */
  #turnIntoNow(block: HTMLElement, kind: string): HTMLElement {
    const align = block.style.textAlign;
    const lines: Node[][] = block.tagName === 'UL' || block.tagName === 'OL'
      ? [...block.children].map((li) => [...li.childNodes].filter((c) => !(c.nodeType === Node.ELEMENT_NODE && /^(UL|OL)$/.test((c as Element).tagName))))
      : block.tagName === 'PRE' ? [[document.createTextNode(block.textContent ?? '')]]
      : [[...block.childNodes]];
    const caretAtEnd = true;
    let made: HTMLElement;
    if (kind === 'ul' || kind === 'ol' || kind === 'check') {
      made = document.createElement(kind === 'ol' ? 'ol' : 'ul');
      if (kind === 'check') made.setAttribute('data-checklist', '');
      for (const l of lines) { const li = document.createElement('li'); li.append(...l); if (!li.firstChild) li.appendChild(document.createElement('br')); made.appendChild(li); }
    } else if (kind === 'code') {
      made = document.createElement('pre');
      const code = document.createElement('code');
      code.textContent = lines.map((l) => l.map((n) => n.textContent).join('')).join('\n');
      made.appendChild(code);
    } else {
      const tag = ({ p: 'p', h1: 'h1', h2: 'h2', h3: 'h3', h4: 'h4', quote: 'blockquote', callout: 'aside' } as Record<string, string>)[kind] ?? 'p';
      // Several lines into one text block: they go one block each.
      const blocks = lines.map((l) => { const b = document.createElement(tag); b.append(...l); if (!b.firstChild) b.appendChild(document.createElement('br')); return b; });
      if (!blocks.length) blocks.push(Object.assign(document.createElement(tag), { innerHTML: '<br>' }));
      if (tag === 'aside') for (const b of blocks) b.setAttribute('data-tone', block.getAttribute('data-tone') ?? 'info');
      if (align && tag !== 'pre') for (const b of blocks) b.style.textAlign = align;
      block.replaceWith(...blocks);
      if (caretAtEnd) this.#caretToEnd(blocks[0]!);
      return blocks[0]!;
    }
    if (align && made.tagName !== 'PRE') made.style.textAlign = align;
    block.replaceWith(made);
    this.#caretToEnd(made.tagName === 'PRE' ? made.firstChild! : made.firstElementChild ?? made);
    return made;
  }

  #align(a: string) {
    const block = this.#blockAtCaret() ?? this.#hover;
    if (!block || this.#locked) return;
    this.#change(() => {
      const target = block.tagName === 'UL' || block.tagName === 'OL' ? [...block.children] as HTMLElement[] : [block];
      for (const t of target) { if (a) t.style.textAlign = a; else t.style.removeProperty('text-align'); if (!t.getAttribute('style')) t.removeAttribute('style'); }
    });
  }

  #moveBlock(block: HTMLElement | null, dir: -1 | 1) {
    if (!block || this.#locked) return;
    const sibling = dir < 0 ? block.previousElementSibling : block.nextElementSibling;
    if (!sibling) return;
    const sel = this.#selection();
    this.#change(() => { if (dir < 0) sibling.before(block); else sibling.after(block); });
    if (sel) this.#restore(sel);
    this.#showHandle(block);
    this.#announce(translate(this, dir < 0 ? 'Moved up' : 'Moved down'));
  }

  #indent(out: boolean) {
    const s = document.getSelection();
    const li = (s?.anchorNode?.nodeType === Node.ELEMENT_NODE ? (s.anchorNode as Element) : s?.anchorNode?.parentElement)?.closest('li');
    if (!li) return;
    const sel = this.#selection();
    if (!out) {
      const prev = li.previousElementSibling;
      if (!prev) return;
      let sub = prev.querySelector(':scope > ul, :scope > ol');
      if (!sub) { sub = document.createElement(li.parentElement!.tagName.toLowerCase()); if (li.parentElement!.hasAttribute('data-checklist')) sub.setAttribute('data-checklist', ''); prev.appendChild(sub); }
      sub.appendChild(li);
    } else {
      const list = li.parentElement!;
      const parentLi = list.parentElement?.closest('li');
      if (!parentLi) return;
      // The items after it come along, nested under it.
      const after = [...list.children].slice([...list.children].indexOf(li) + 1);
      parentLi.after(li);
      if (after.length) { const sub = document.createElement(list.tagName.toLowerCase()); sub.append(...after); li.appendChild(sub); }
      if (!list.children.length) list.remove();
    }
    if (sel) this.#restore(sel);
  }

  #tableTab(back: boolean) {
    const s = document.getSelection();
    const cell = (s?.anchorNode?.nodeType === Node.ELEMENT_NODE ? (s.anchorNode as Element) : s?.anchorNode?.parentElement)?.closest('td, th');
    const table = cell?.closest('table');
    if (!cell || !table) return;
    const cells = [...table.querySelectorAll('td, th')];
    const i = cells.indexOf(cell);
    if (!back && i === cells.length - 1) { this.#change(() => { this.#tableRow(table, cell.parentElement as HTMLTableRowElement, 1); }); const next = table.rows[table.rows.length - 1]!.cells[0]!; this.#caretToEnd(next); return; }
    const next = cells[i + (back ? -1 : 1)];
    if (next) this.#caretToEnd(next);
  }
  #tableRow(table: HTMLTableElement, row: HTMLTableRowElement, dir: 1 | 0 | -1) {
    if (dir === 0) { if (table.rows.length > 1) row.remove(); return; }
    const tr = document.createElement('tr');
    for (let c = 0; c < row.cells.length; c++) tr.appendChild(Object.assign(document.createElement('td'), { innerHTML: '<br>' }));
    if (dir > 0) row.after(tr); else row.before(tr);
  }
  #tableCol(table: HTMLTableElement, index: number, dir: 1 | 0) {
    for (const row of [...table.rows]) {
      const ref = row.cells[Math.min(index, row.cells.length - 1)]!;
      if (dir === 0) { if (row.cells.length > 1) ref.remove(); continue; }
      const c = document.createElement(ref.tagName.toLowerCase());
      c.innerHTML = '<br>';
      ref.after(c);
    }
  }

  /** Put a block that is not text (picture, video, table, divider) after a block, replacing it when it is an empty line. */
  #insert(kind: string, near: HTMLElement | null) {
    if (this.#locked) return;
    if (kind === 'image') { this.#saved = near ? { a: near, ao: 0, f: near, fo: 0 } : this.#saved; this.#imageChoice(near); return; }
    if (kind === 'embed') {
      this.#askFor({ label: 'Video address (YouTube or Vimeo)', placeholder: 'https://www.youtube.com/watch?v=…', value: '', anchor: (near ?? this.#doc).getBoundingClientRect(), check: (v) => (embedUrl(v) ? '' : 'Use a YouTube or Vimeo address.') }, (url) => {
        const src = embedUrl(url);
        if (src) this.#change(() => this.#place(near, Object.assign(document.createElement('figure'), { innerHTML: `<iframe src="${src}" title="Video"></iframe>` }), true));
      });
      return;
    }
    this.#change(() => {
      if (kind === 'hr') this.#place(near, document.createElement('hr'), true);
      else if (kind === 'table') {
        const t = document.createElement('table');
        t.innerHTML = `<tbody><tr><th><br></th><th><br></th><th><br></th></tr>${'<tr><td><br></td><td><br></td><td><br></td></tr>'.repeat(2)}</tbody>`;
        this.#place(near, t, false);
        this.#caretTo(t.querySelector('th')!, 0);
      }
    });
  }
  #place(near: HTMLElement | null, el: HTMLElement, lineAfter: boolean) {
    const empty = near && near.tagName === 'P' && !near.textContent?.trim() && !near.querySelector('img');
    if (empty) near.replaceWith(el); else if (near) near.after(el); else this.#doc.appendChild(el);
    if (el.tagName === 'FIGURE' && el.querySelector('iframe')) el.setAttribute('data-embed', '');
    if (lineAfter) {
      let next = el.nextElementSibling as HTMLElement | null;
      if (!next || next.tagName !== 'P') { next = Object.assign(document.createElement('p'), { innerHTML: '<br>' }); el.after(next); }
      this.#caretTo(next, 0);
    }
  }

  #imageChoice(near: HTMLElement | null) {
    this.#openMenu([
      { id: 'upload', label: 'Upload a picture', icon: 'image' },
      { id: 'url', label: 'Picture from a link', icon: 'link' },
    ], (near ?? this.#doc).getBoundingClientRect(), (id) => {
      if (id === 'upload') { this.#file.click(); return; }
      this.#askFor({ label: 'Picture address', placeholder: 'https://…/picture.jpg', value: '', anchor: (near ?? this.#doc).getBoundingClientRect(), check: (v) => (/^(https?:|\/(?!\/))/i.test(v) ? '' : 'Use an https:// address.') }, (src) => {
        if (src) this.#change(() => this.#place(near, this.#figure(src, ''), true));
      });
    }, 'Image');
  }
  #figure(src: string, alt: string) {
    const f = document.createElement('figure');
    const img = document.createElement('img');
    img.src = src; img.alt = alt;
    f.appendChild(img);
    return f;
  }
  /** The picture "Upload another picture" swaps, while the file picker is open. */
  #replacing: HTMLImageElement | null = null;
  async #replaceImage(img: HTMLImageElement, file: File | undefined) {
    if (!file) return;
    try {
      const src = await this.upload(file);
      this.#change(() => { img.src = src; });
      this.#announce(translate(this, 'Picture replaced'));
    } catch (error) {
      this.dispatchEvent(new CustomEvent('pm-upload-error', { detail: { file, error }, bubbles: true, composed: true }));
    }
  }
  async #insertImages(files: File[], near: HTMLElement | null) {
    const pics = files.filter((f) => f.type.startsWith('image/'));
    let at = near;
    for (const file of pics) {
      try {
        const src = await this.upload(file);
        this.#change(() => { const f = this.#figure(src, file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')); this.#place(at, f, true); at = f; });
      } catch (error) {
        this.dispatchEvent(new CustomEvent('pm-upload-error', { detail: { file, error }, bubbles: true, composed: true }));
      }
    }
  }

  /* --------------------------------------------------------- Paste & drop --------------------------------------------------------- */

  #onPaste = (e: ClipboardEvent) => {
    if (this.#locked) return;
    const data = e.clipboardData;
    if (!data) return;
    const files = [...data.files].filter((f) => f.type.startsWith('image/'));
    const block = this.#blockAtCaret();
    if (files.length) { e.preventDefault(); void this.#insertImages(files, block); return; }
    const text = data.getData('text/plain');
    if (block?.tagName === 'PRE') { e.preventDefault(); this.#change(() => this.#insertCode(block, text)); return; }
    // A video link alone on an empty line becomes the video.
    const video = embedUrl(text);
    if (video && block && !block.textContent?.trim()) { e.preventDefault(); this.#change(() => this.#place(block, Object.assign(document.createElement('figure'), { innerHTML: `<iframe src="${video}" title="Video"></iframe>` }), true)); return; }
    const html = data.getData('text/html');
    e.preventDefault();
    this.#flushTyping();
    if (html) {
      const clean = sanitizeBlocks(html, true);
      // Blocks pasted inside a line: the browser splits the line around them.
      document.execCommand('insertHTML', false, clean || text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!));
    } else document.execCommand('insertText', false, text);
    this.#normalize();
    this.#remember();
  };

  #onDrop = (e: DragEvent) => {
    if (this.#locked) return;
    const files = [...(e.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith('image/'));
    if (!files.length) {
      // Text and HTML dropped in: the same rules as a paste.
      const html = e.dataTransfer?.getData('text/html');
      if (html) { e.preventDefault(); this.#caretAtPoint(e.clientX, e.clientY); this.#change(() => document.execCommand('insertHTML', false, sanitizeBlocks(html))); }
      return;
    }
    e.preventDefault();
    const target = this.#blockOf(e.target as Node) ?? (this.#doc.lastElementChild as HTMLElement | null);
    void this.#insertImages(files, target);
  };
  #caretAtPoint(x: number, y: number) {
    const d = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null; caretRangeFromPoint?: (x: number, y: number) => Range | null };
    const p = d.caretPositionFromPoint?.(x, y);
    if (p) { this.#caretTo(p.offsetNode, p.offset); return; }
    const r = d.caretRangeFromPoint?.(x, y);
    if (r) { const s = document.getSelection(); s?.removeAllRanges(); s?.addRange(r); }
  }

  /* ---------------------------------------------------------- Handle & drag ---------------------------------------------------------- */

  #dragging: HTMLElement | null = null;
  #pointerIn = false;
  #moved = false;

  #onHover = (e: PointerEvent) => {
    // A mouse moving over the editor is in it, also when it got there without an enter event (a menu over the
    // editor closed under it): the handle then follows the pointer, not a later caret move.
    if (e.pointerType === 'mouse') this.#pointerIn = true;
    if (this.#dragging || this.#locked) return;
    if ((e.target as HTMLElement).closest('.pm-be-handle')) return;
    const doc = this.#doc.getBoundingClientRect();
    if (e.clientX < doc.left - 48 || e.clientX > doc.right) return;
    // The block level with the pointer, even when the pointer is in the gutter.
    const block = [...this.#doc.children].find((b) => { const r = b.getBoundingClientRect(); return e.clientY >= r.top - 4 && e.clientY <= r.bottom + 4; }) as HTMLElement | undefined;
    if (block) this.#showHandle(block);
  };

  #showHandle(block: HTMLElement | null) {
    if (!block || this.#locked || !this.#doc.contains(block)) { if (!this.#dragging) this.#handle.hidden = true; return; }
    this.#hover = block;
    const shell = this.#shell.getBoundingClientRect();
    const r = block.getBoundingClientRect();
    const line = parseFloat(getComputedStyle(block).lineHeight) || 24;
    const rtl = getComputedStyle(this.#doc).direction === 'rtl';
    this.#handle.hidden = false;
    // Centred on the first line, just before the block: its size is the stylesheet's (larger for a finger).
    const size = this.#handle.offsetWidth || 24;
    this.#handle.style.top = `${Math.round(r.top - shell.top + Math.min(line, r.height) / 2 - this.#handle.offsetHeight / 2)}px`;
    this.#handle.style.insetInlineStart = `${Math.round((rtl ? shell.right - r.right : r.left - shell.left) - size - 6)}px`;
    this.#nameHandle(block);
  }

  #onHandleDown = (e: PointerEvent) => {
    if (e.button !== 0 || !this.#hover || this.#locked) return;
    const block = this.#hover;
    const startY = e.clientY;
    this.#moved = false;
    this.#handle.setPointerCapture(e.pointerId);
    let target: { el: Element; after: boolean } | null = null;
    const move = (ev: PointerEvent) => {
      if (!this.#moved && Math.abs(ev.clientY - startY) < 5) return;
      if (!this.#moved) { this.#moved = true; this.#dragging = block; block.setAttribute('data-dragging', ''); this.#closeMenu(); hidePopup(this.#bubble); }
      const blocks = [...this.#doc.children].filter((b) => b !== block);
      const shell = this.#shell.getBoundingClientRect();
      target = null;
      for (const b of blocks) { const r = b.getBoundingClientRect(); if (ev.clientY < r.top + r.height / 2) { target = { el: b, after: false }; break; } }
      if (!target && blocks.length) target = { el: blocks.at(-1)!, after: true };
      if (target) {
        const r = target.el.getBoundingClientRect();
        this.#drop.hidden = false;
        this.#drop.style.top = `${Math.round((target.after ? r.bottom : r.top) - shell.top - 2)}px`;
      }
      // Near the edges of the window the page scrolls along.
      if (ev.clientY < 60) scrollBy(0, -12); else if (ev.clientY > innerHeight - 60) scrollBy(0, 12);
    };
    const end = (ev: PointerEvent) => {
      this.#handle.removeEventListener('pointermove', move);
      this.#handle.removeEventListener('pointerup', end);
      this.#handle.removeEventListener('pointercancel', end);
      this.#drop.hidden = true;
      block.removeAttribute('data-dragging');
      this.#dragging = null;
      if (this.#moved && target && ev.type === 'pointerup') {
        const t = target;
        this.#change(() => { if (t.after) t.el.after(block); else t.el.before(block); });
        this.#announce(translate(this, 'Block moved'));
      }
      this.#showHandle(block);
      // The click that follows a drag does not open the menu.
      setTimeout(() => { this.#moved = false; }, 0);
    };
    this.#handle.addEventListener('pointermove', move);
    this.#handle.addEventListener('pointerup', end);
    this.#handle.addEventListener('pointercancel', end);
  };

  #openBlockMenu() {
    const block = this.#hover;
    if (!block || this.#locked) return;
    const kind = this.#kindOf(block);
    const text = KIND[kind]?.text;
    const items: MenuItem[] = [];
    if (text) for (const k of KINDS.filter((x) => x.text)) items.push({ id: `kind:${k.id}`, label: k.label, icon: k.icon, group: 'Turn into', checked: k.id === kind });
    if (text && kind !== 'code') {
      const a = (block.tagName === 'UL' || block.tagName === 'OL' ? (block.firstElementChild as HTMLElement | null) : block)?.style.textAlign ?? '';
      for (const al of ALIGNS) items.push({ id: `align:${al.id}`, label: al.label, icon: al.icon, group: 'Align', checked: a === al.id });
    }
    if (kind === 'callout') for (const t of TONES) items.push({ id: `tone:${t}`, label: toneNames[t], group: 'Tone', checked: block.getAttribute('data-tone') === t });
    if (kind === 'image' || kind === 'embed') {
      const w = block.getAttribute('data-width') ?? 'normal';
      for (const x of WIDTHS) items.push({ id: `width:${x}`, label: x === 'normal' ? 'Text width' : x === 'wide' ? 'Wide' : 'Full width', group: 'Width', checked: w === x });
      if (kind === 'image') items.push({ id: 'replace-upload', label: 'Upload another picture', icon: 'image', group: 'Picture' }, { id: 'replace-url', label: 'Picture address…', icon: 'link', group: 'Picture' }, { id: 'alt', label: 'Alternative text…', group: 'Picture' });
      else items.push({ id: 'video-url', label: 'Video address…', icon: 'link', group: 'Video' });
    }
    if (kind === 'code') items.push({ id: 'lang', label: 'Language…', language: block.getAttribute('data-lang') ?? undefined, icon: 'squareCode', group: 'Code' });
    if (kind === 'table') {
      items.push({ id: 'row:1', label: 'Add a row', icon: 'plus', group: 'Table' }, { id: 'col:1', label: 'Add a column', icon: 'plus', group: 'Table' },
        { id: 'row:0', label: 'Remove the row', group: 'Table' }, { id: 'col:0', label: 'Remove the column', group: 'Table' },
        { id: 'header', label: 'Header row', group: 'Table', checked: !!block.querySelector('tr:first-child th') });
    }
    items.push({ id: 'up', label: 'Move up', icon: 'arrowUp', hint: 'Alt+Shift+↑', group: 'Block' }, { id: 'down', label: 'Move down', icon: 'arrowDown', hint: 'Alt+Shift+↓', group: 'Block' },
      { id: 'copy', label: 'Duplicate', icon: 'copy', group: 'Block' }, { id: 'delete', label: 'Delete', icon: 'trash2', group: 'Block', danger: true });
    this.#handle.setAttribute('aria-expanded', 'true');
    this.#openMenu(items, this.#handle.getBoundingClientRect(), (id) => this.#blockAction(block, id), 'Block options', undefined, this.#handle);
  }

  #blockAction(block: HTMLElement, id: string) {
    const [what, arg] = id.split(':') as [string, string | undefined];
    if (what === 'kind') { this.#change(() => this.#turnIntoNow(block, arg!)); return; }
    if (what === 'align') { this.#hover = block; this.#caretToEnd(block); this.#align(arg ?? ''); return; }
    if (what === 'tone') { this.#change(() => block.setAttribute('data-tone', arg!)); return; }
    if (what === 'width') { this.#change(() => { if (arg === 'normal') block.removeAttribute('data-width'); else block.setAttribute('data-width', arg!); }); return; }
    if (what === 'up' || what === 'down') { this.#moveBlock(block, what === 'up' ? -1 : 1); return; }
    if (what === 'copy') { this.#change(() => block.after(block.cloneNode(true))); return; }
    if (what === 'delete') { this.#change(() => { const next = (block.nextElementSibling ?? block.previousElementSibling) as HTMLElement | null; block.remove(); if (next) this.#caretToEnd(next); }); this.#announce(translate(this, 'Block deleted')); return; }
    if (what === 'replace-upload') { this.#replacing = block.querySelector('img'); this.#file.click(); return; }
    if (what === 'replace-url') {
      const img = block.querySelector('img')!;
      this.#askFor({ label: 'Picture address', placeholder: 'https://…/picture.jpg', value: img.getAttribute('src') ?? '', anchor: block.getBoundingClientRect(), check: (v) => (/^(https?:|\/(?!\/))/i.test(v) ? '' : 'Use an https:// address.') }, (src) => { if (src) this.#change(() => { img.src = src; }); });
      return;
    }
    if (what === 'video-url') {
      const frame = block.querySelector('iframe')!;
      this.#askFor({ label: 'Video address (YouTube or Vimeo)', placeholder: 'https://www.youtube.com/watch?v=…', value: frame.getAttribute('src') ?? '', anchor: block.getBoundingClientRect(), check: (v) => (embedUrl(v) ? '' : 'Use a YouTube or Vimeo address.') }, (url) => { const src = embedUrl(url); if (src) this.#change(() => { frame.src = src; }); });
      return;
    }
    if (what === 'alt') {
      const img = block.querySelector('img')!;
      this.#askFor({ label: 'Alternative text (what the picture shows)', placeholder: 'A red bicycle against a white wall', value: img.alt, anchor: block.getBoundingClientRect() }, (v) => this.#change(() => { img.alt = v; }));
      return;
    }
    if (what === 'lang') {
      this.#askFor({ label: 'Language of the code', placeholder: 'ts, html, css, bash…', value: block.getAttribute('data-lang') ?? '', anchor: block.getBoundingClientRect() }, (v) => this.#change(() => { const l = v.trim().toLowerCase(); if (/^[\w+-]{1,20}$/.test(l)) block.setAttribute('data-lang', l); else block.removeAttribute('data-lang'); }));
      return;
    }
    if (block.tagName === 'TABLE') {
      const table = block as HTMLTableElement;
      const cell = this.#cell && table.contains(this.#cell) ? this.#cell : table.rows[table.rows.length - 1]!.cells[0]!;
      const row = cell.parentElement as HTMLTableRowElement;
      this.#change(() => {
        if (what === 'row') this.#tableRow(table, row, arg === '1' ? 1 : 0);
        else if (what === 'col') this.#tableCol(table, cell.cellIndex, arg === '1' ? 1 : 0);
        else if (what === 'header') {
          const first = table.rows[0]!;
          const toHead = !first.querySelector('th');
          for (const c of [...first.cells]) { const n = document.createElement(toHead ? 'th' : 'td'); n.append(...c.childNodes); c.replaceWith(n); }
        }
      });
    }
  }

  /* ------------------------------------------------------------ Menus ------------------------------------------------------------ */

  #openMenu(items: MenuItem[], at: DOMRect, pick: (id: string) => void, label: MessageKey, closed?: () => void, opener?: HTMLElement) {
    this.#closeMenu();
    this.#menuOpener = opener ?? null;
    opener?.setAttribute('aria-expanded', 'true');
    this.#menuItems = items;
    this.#menuActive = Math.max(0, items.findIndex((i) => i.checked));
    this.#menuPick = pick;
    this.#menuClosed = closed ?? null;
    this.#menuLabel = label;
    this.#renderMenu();
    this.#caret.style.cssText = `position:fixed;left:${at.left}px;top:${at.top}px;width:${Math.max(1, at.width)}px;height:${Math.max(1, at.height)}px`;
    // Its lists move as the editor's transition says: they sit in the page, where showPopup finds no shadow host.
    const chosen = this.getAttribute('transition');
    if (chosen) this.#menu.dataset['transition'] = chosen;
    showPopup(this.#menu);
    // A menu from the end half of the editor lines up with its button's end edge, so it stays over the editor.
    this.#menuDetach = attachBelow(this.#menu, this.#caret, { matchWidth: false, gap: 6, align: this.#alignFor(at), within: this.#shell });
    // A press anywhere but the menu and its own button closes it (its button toggles it).
    document.addEventListener('pointerdown', this.#onOutside, true);
  }
  #menuOpener: HTMLElement | null = null;
  /** Which edge a popup lines up with: its anchor's end edge when the anchor is in the end half of the editor. */
  #alignFor(at: DOMRect): 'start' | 'end' {
    const shell = this.#shell.getBoundingClientRect();
    const rtl = getComputedStyle(this).direction === 'rtl';
    return (at.left + at.width / 2 > shell.left + shell.width / 2) !== rtl ? 'end' : 'start';
  }
  #onOutside = (e: PointerEvent) => {
    const path = e.composedPath();
    if (path.includes(this.#menu) || (this.#menuOpener && path.includes(this.#menuOpener))) return;
    // The slash menu follows the caret: typing and clicking in the same block keep it.
    if (this.#slash && path.includes(this.#slash.block)) return;
    this.#closeMenu();
  };
  /** Opens a toolbar or handle menu, or closes it when that button's menu is the one open. */
  #toggleMenu(opener: HTMLElement, open: () => void) {
    if (this.#menu.matches(':popover-open') && this.#menuOpener === opener) { this.#closeMenu(); return; }
    open();
  }
  #menuClosed: (() => void) | null = null;
  #closeMenu() {
    if (!this.#menu.matches(':popover-open') && !this.#menuPick) return;
    this.#menuDetach?.(); this.#menuDetach = undefined;
    document.removeEventListener('pointerdown', this.#onOutside, true);
    this.#menuOpener?.setAttribute('aria-expanded', 'false'); this.#menuOpener = null;
    hidePopup(this.#menu);
    this.#menuPick = null;
    this.#slash = null;
    this.#doc.removeAttribute('aria-activedescendant');
    this.#doc.removeAttribute('aria-controls');
    const done = this.#menuClosed; this.#menuClosed = null; done?.();
  }
  #renderMenu() {
    this.#menu.setAttribute('aria-label', translate(this, this.#menuLabel));
    const id = this.#id;
    const ul = document.createElement('ul');
    ul.className = 'pm-listbox';
    ul.setAttribute('role', 'listbox');
    ul.id = `${id}-menu`;
    ul.setAttribute('aria-label', this.#menu.getAttribute('aria-label') ?? '');
    let group = '';
    this.#menuItems.forEach((item, i) => {
      if (item.group && item.group !== group) { group = item.group; const g = document.createElement('li'); g.className = 'pm-listbox-group'; g.setAttribute('role', 'presentation'); g.textContent = translate(this, item.group); ul.appendChild(g); }
      const li = document.createElement('li');
      li.className = 'pm-option'; li.id = `${id}-o${i}`; li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(!!item.checked));
      if (item.danger) li.setAttribute('data-tone', 'danger');
      li.toggleAttribute('data-active', i === this.#menuActive);
      li.innerHTML = `<span class="pm-option-check">${CHECK}</span>${item.icon ? `<span class="pm-option-lead">${svg(item.icon)}</span>` : ''}<span class="pm-option-label"></span>${item.hint ? '<span class="pm-option-hint"></span>' : ''}`;
      li.querySelector('.pm-option-label')!.textContent = item.language ? translate(this, 'Language: {label}', { label: item.language }) : translate(this, item.label);
      if (item.hint) li.querySelector('.pm-option-hint')!.textContent = item.hint;
      li.addEventListener('pointermove', () => { if (this.#menuActive !== i) { this.#menuActive = i; this.#paintActive(); } });
      li.addEventListener('click', () => this.#menuChoose(i));
      ul.appendChild(li);
    });
    if (!this.#menuItems.length) { const none = document.createElement('li'); none.className = 'pm-listbox-empty'; none.setAttribute('role', 'presentation'); none.textContent = translate(this, 'No blocks match'); ul.appendChild(none); }
    this.#menu.replaceChildren(ul);
    this.#paintActive();
  }
  #paintActive() {
    for (const li of this.#menu.querySelectorAll('[role="option"]')) li.toggleAttribute('data-active', li.id === `${this.#id}-o${this.#menuActive}`);
    const active = this.#menu.querySelector(`#${this.#id}-o${this.#menuActive}`);
    active?.scrollIntoView({ block: 'nearest' });
    // The editor keeps focus while the slash menu is open; the active option is announced from it.
    if (this.#slash) { this.#doc.setAttribute('aria-controls', `${this.#id}-menu`); if (active) this.#doc.setAttribute('aria-activedescendant', active.id); }
  }
  #menuChoose(i: number) {
    const item = this.#menuItems[i];
    const pick = this.#menuPick;
    const slash = this.#slash;
    if (!item || !pick) return;
    if (slash) {
      // Take "/query" out of the line first.
      const s = document.getSelection();
      const end = s?.anchorNode === slash.node ? s.anchorOffset : slash.node.length;
      slash.node.deleteData(slash.start, Math.max(0, end - slash.start));
      this.#caretTo(slash.node, slash.start);
    }
    this.#closeMenu();
    pick(item.id);
    if (!slash && !['upload', 'url', 'alt', 'lang', 'replace-url', 'replace-upload', 'video-url'].includes(item.id) && !item.id.startsWith('kind:') && !item.id.startsWith('align:')) this.#handle.focus({ preventScroll: true });
  }
  /** Keys while a menu is open. True when the key was the menu's. */
  #menuKey(e: KeyboardEvent): boolean {
    const n = this.#menuItems.length;
    if (e.key === 'ArrowDown') { e.preventDefault(); this.#menuActive = n ? (this.#menuActive + 1) % n : 0; this.#paintActive(); return true; }
    if (e.key === 'ArrowUp') { e.preventDefault(); this.#menuActive = n ? (this.#menuActive - 1 + n) % n : 0; this.#paintActive(); return true; }
    if (e.key === 'Home' && !this.#slash) { e.preventDefault(); this.#menuActive = 0; this.#paintActive(); return true; }
    if (e.key === 'End' && !this.#slash) { e.preventDefault(); this.#menuActive = n - 1; this.#paintActive(); return true; }
    if (e.key === 'Enter' || (e.key === 'Tab' && this.#slash)) { if (!n) { this.#closeMenu(); return false; } e.preventDefault(); this.#menuChoose(this.#menuActive); return true; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const fromHandle = !this.#slash; this.#closeMenu(); if (fromHandle) this.#handle.focus({ preventScroll: true }); return true; }
    if (e.key === 'Tab') { this.#closeMenu(); return false; }
    return false;
  }

  /* Slash menu: "/" at the start of a line or after a space. */
  #openSlash() {
    const s = document.getSelection();
    const block = this.#blockAtCaret();
    if (!s?.anchorNode || s.anchorNode.nodeType !== Node.TEXT_NODE || !block || block.tagName === 'PRE' || block.tagName === 'TABLE') return;
    const node = s.anchorNode as Text;
    const start = s.anchorOffset - 1;
    if (start < 0 || node.data[start] !== '/' || (start > 0 && !/\s/.test(node.data[start - 1]!))) return;
    this.#slash = { block, node, start };
    const items = this.#slashItems('');
    this.#openMenu(items, this.#selectionRect(), (id) => {
      const target = this.#blockAtCaret() ?? block;
      const kind = id.slice(5);
      if (KIND[kind]?.text) this.#change(() => this.#turnIntoNow(target, kind)); else this.#insert(kind, target);
    }, 'Blocks');
    this.#slash = { block, node, start };
  }
  #slashItems(q: string): MenuItem[] {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return KINDS.filter((k) => words.every((w) => `${translate(this, k.label)} ${k.label} ${k.words}`.toLowerCase().includes(w)))
      .map((k) => ({ id: `kind:${k.id}`, label: k.label, icon: k.icon, hint: k.hint }));
  }
  #filterSlash() {
    const sl = this.#slash;
    if (!sl) return;
    const s = document.getSelection();
    if (!sl.node.isConnected || s?.anchorNode !== sl.node || s.anchorOffset <= sl.start || sl.node.data[sl.start] !== '/') { this.#closeMenu(); return; }
    const q = sl.node.data.slice(sl.start + 1, s.anchorOffset);
    if (q.length > 24 || /\s{2}/.test(q)) { this.#closeMenu(); return; }
    this.#menuItems = this.#slashItems(q);
    this.#menuActive = 0;
    this.#renderMenu();
  }

  /** A small question next to something: a link's address, a video's address, a picture's text. */
  #askFor(o: { label: MessageKey; placeholder: string; value: string; remove?: boolean; anchor: DOMRect; check?: (v: string) => MessageKey | '' }, done: (v: string) => void) {
    this.#closeAsk();
    this.#askDone = done;
    const form = document.createElement('form');
    form.className = 'pm-be-ask-form';
    const id = `${this.#id}-ask`;
    form.innerHTML = `<label class="pm-label" for="${id}"></label><div class="pm-be-ask-row"><input class="pm-input" data-size="sm" id="${id}" autocomplete="off" spellcheck="false"><button class="pm-button" data-size="sm" type="submit"></button>${o.remove ? '<button class="pm-button" data-size="sm" data-variant="soft" data-tone="danger" type="button" data-remove></button>' : ''}<button class="pm-button" data-size="sm" data-variant="ghost" data-tone="neutral" type="button" data-cancel></button></div><span class="pm-error" hidden></span>`;
    const input = form.querySelector('input')!;
    input.value = o.value;
    const err = form.querySelector<HTMLElement>('.pm-error')!;
    this.#labelAsk = () => {
      const name = translate(this, o.label);
      this.#ask.setAttribute('aria-label', name);
      const label = form.querySelector('label');
      if (label) label.textContent = name;
      input.placeholder = o.placeholder === 'A red bicycle against a white wall' ? translate(this, o.placeholder) : o.placeholder;
      for (const button of form.querySelectorAll('button')) {
        button.textContent = translate(this, button.type === 'submit' ? 'Apply' : button.hasAttribute('data-remove') ? 'Remove' : 'Cancel');
      }
      if (!err.hidden && problem) err.textContent = translate(this, problem);
    };
    let problem: MessageKey | '' = '';
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = input.value.trim();
      problem = v && o.check ? o.check(v) : '';
      if (problem) { err.textContent = translate(this, problem); err.hidden = false; input.setAttribute('aria-invalid', 'true'); return; }
      const fn = this.#askDone; this.#closeAsk(); fn?.(v);
    });
    form.querySelector('[data-remove]')?.addEventListener('click', () => { const fn = this.#askDone; this.#closeAsk(); fn?.(''); });
    const cancel = () => { this.#closeAsk(); this.#doc.focus({ preventScroll: true }); if (this.#saved) this.#restore(this.#saved); };
    form.querySelector('[data-cancel]')!.addEventListener('click', cancel);
    form.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); } });
    this.#labelAsk();
    this.#ask.replaceChildren(form);
    this.#caret.style.cssText = `position:fixed;left:${o.anchor.left}px;top:${o.anchor.top}px;width:${Math.max(1, o.anchor.width)}px;height:${Math.max(1, o.anchor.height)}px`;
    showPopup(this.#ask);
    this.#askDetach = attachBelow(this.#ask, this.#caret, { matchWidth: false, gap: 6, align: this.#alignFor(o.anchor), within: this.#shell });
    // A press outside the question dismisses it, as Escape does.
    document.addEventListener('pointerdown', this.#onAskOutside, true);
    input.focus();
  }
  #onAskOutside = (e: PointerEvent) => { if (!e.composedPath().includes(this.#ask)) this.#closeAsk(); };
  #closeAsk() { document.removeEventListener('pointerdown', this.#onAskOutside, true); this.#askDetach?.(); this.#askDetach = undefined; hidePopup(this.#ask); this.#askDone = null; this.#labelAsk = undefined; }

  /* ---------------------------------------------------------- Bubble & toolbar ---------------------------------------------------------- */

  #selectionRect(): DOMRect {
    const s = document.getSelection();
    if (!s?.rangeCount) return this.#doc.getBoundingClientRect();
    const r = s.getRangeAt(0);
    const rect = r.getBoundingClientRect();
    if (rect.width || rect.height) return rect;
    const block = this.#blockOf(r.startContainer);
    return (block ?? this.#doc).getBoundingClientRect();
  }

  #showBubble() {
    if (!this.#bubble.firstChild) {
      this.#bubble.replaceChildren(...MARKS.map((m, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'pm-be-tool'; b.dataset['cmd'] = `mark:${m.id}`; b.tabIndex = i === 0 ? 0 : -1;
        this.#nameTool(b, m.label, m.keys); b.setAttribute('aria-pressed', 'false');
        b.innerHTML = svg(m.icon);
        return b;
      }));
    }
    this.#states();
    showPopup(this.#bubble);
    const rect = this.#selectionRect();
    const w = this.#bubble.offsetWidth;
    const h = this.#bubble.offsetHeight;
    const vw = document.documentElement.clientWidth;
    let top = rect.top - h - 8;
    if (top < 8) top = rect.bottom + 8;
    const left = Math.min(Math.max(8, rect.left + rect.width / 2 - w / 2), vw - w - 8);
    this.#bubble.style.top = `${Math.round(top)}px`;
    this.#bubble.style.left = `${Math.round(left)}px`;
  }

  /** Pressed states of the marks and the block type, from where the caret is. */
  #states() {
    if (!this.#bar) return;
    const inside = !!this.#selection();
    const block = inside ? this.#blockAtCaret() : null;
    const kind = this.#kindOf(block);
    const on = (m: Mark) => {
      if (!inside) return false;
      if (m === 'code') return !!this.#inside('CODE');
      if (m === 'mark') return !!this.#inside('MARK');
      if (m === 'link') return !!this.#inside('A');
      try { return document.queryCommandState(m === 'strike' ? 'strikeThrough' : m); } catch { return false; }
    };
    for (const bar of [this.#bar, this.#bubble]) {
      for (const b of bar.querySelectorAll<HTMLButtonElement>('[data-cmd^="mark:"]')) b.setAttribute('aria-pressed', String(on(b.dataset['cmd']!.slice(5) as Mark)));
    }
    for (const b of this.#bar.querySelectorAll<HTMLButtonElement>('[data-cmd^="kind:"]')) b.setAttribute('aria-pressed', String(b.dataset['cmd'] === `kind:${kind}`));
    const type = this.#bar.querySelector('.pm-be-type-label');
    if (type) { const label = translate(this, KIND[kind]?.label ?? 'Text'); type.textContent = label; type.parentElement!.setAttribute('aria-label', translate(this, 'Block type: {label}', { label })); }
    const undo = this.#bar.querySelector<HTMLButtonElement>('[data-cmd="undo"]');
    const redo = this.#bar.querySelector<HTMLButtonElement>('[data-cmd="redo"]');
    if (undo) undo.disabled = this.#locked || this.#history.length < 2;
    if (redo) redo.disabled = this.#locked || !this.#future.length;
    const cell = (document.getSelection()?.anchorNode as Node | null);
    const c = (cell?.nodeType === Node.ELEMENT_NODE ? (cell as Element) : cell?.parentElement)?.closest('td, th');
    if (c && this.#doc.contains(c)) this.#cell = c as HTMLTableCellElement;
  }

  #command(cmd: string, button: HTMLElement) {
    if (this.#locked) return;
    const [what, arg] = cmd.split(':') as [string, string | undefined];
    if (!this.#selection() && this.#saved) { this.#doc.focus({ preventScroll: true }); this.#restore(this.#saved); }
    if (what === 'mark') { this.#mark(arg as Mark); return; }
    if (what === 'kind') { this.#turnInto(this.#kindOf(this.#blockAtCaret()) === arg ? 'p' : arg!); return; }
    if (what === 'undo') { this.undo(); return; }
    if (what === 'redo') { this.redo(); return; }
    const block = this.#blockAtCaret() ?? (this.#doc.lastElementChild as HTMLElement | null);
    if (what === 'type') {
      const kind = this.#kindOf(block);
      this.#toggleMenu(button, () => this.#openMenu(KINDS.filter((k) => k.text).map((k) => ({ id: k.id, label: k.label, icon: k.icon, hint: k.hint, checked: k.id === kind })), button.getBoundingClientRect(), (id) => { this.#restoreCaret(block); this.#turnInto(id); }, 'Block type', () => button.focus({ preventScroll: true }), button));
      return;
    }
    if (what === 'align') {
      const cur = (block && (block.tagName === 'UL' || block.tagName === 'OL') ? (block.firstElementChild as HTMLElement | null) : block)?.style.textAlign ?? '';
      this.#toggleMenu(button, () => this.#openMenu(ALIGNS.map((a) => ({ id: a.id || 'start', label: a.label, icon: a.icon, checked: a.id === cur })), button.getBoundingClientRect(), (id) => { this.#restoreCaret(block); this.#align(id === 'start' ? '' : id); }, 'Alignment', () => button.focus({ preventScroll: true }), button));
      return;
    }
    if (what === 'insert') {
      this.#toggleMenu(button, () => this.#openMenu(KINDS.filter((k) => !k.text).map((k) => ({ id: k.id, label: k.label, icon: k.icon, hint: k.hint })), button.getBoundingClientRect(), (id) => { this.#restoreCaret(block); this.#insert(id, block); }, 'Insert block', () => button.focus({ preventScroll: true }), button));
    }
  }
  #restoreCaret(block: HTMLElement | null) {
    this.#doc.focus({ preventScroll: true });
    if (this.#saved && this.#doc.contains(this.#saved.a)) this.#restore(this.#saved); else if (block) this.#caretToEnd(block);
  }

  #onBarKey = (e: KeyboardEvent) => {
    const bar = e.currentTarget as HTMLElement;
    const buttons = [...bar.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    const i = buttons.indexOf(e.target as HTMLButtonElement);
    if (i < 0) return;
    const rtl = getComputedStyle(this).direction === 'rtl';
    let next = -1;
    if (e.key === (rtl ? 'ArrowLeft' : 'ArrowRight')) next = (i + 1) % buttons.length;
    else if (e.key === (rtl ? 'ArrowRight' : 'ArrowLeft')) next = (i - 1 + buttons.length) % buttons.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = buttons.length - 1;
    else if (e.key === 'Escape' && bar === this.#bubble) { e.preventDefault(); hidePopup(this.#bubble); this.#doc.focus(); if (this.#saved) this.#restore(this.#saved); return; }
    else if (e.key === 'ArrowDown' && (e.target as HTMLElement).getAttribute('aria-haspopup')) { e.preventDefault(); (e.target as HTMLElement).click(); return; }
    if (this.#menu.matches(':popover-open') && this.#menuKey(e)) return;
    if (next < 0) return;
    e.preventDefault();
    for (const b of buttons) b.tabIndex = -1;
    buttons[next]!.tabIndex = 0;
    buttons[next]!.focus();
  };

  /* --------------------------------------------------------- Form & state --------------------------------------------------------- */

  #sync() {
    this.#doc.toggleAttribute('data-empty', this.#isEmpty());
    const name = this.getAttribute('name');
    this.#internals?.setFormValue(this.disabled || !name ? null : this.value);
    this.#validate();
    this.#states();
    this.#stats();
    // Slash to open the block menu: watched here, after the "/" is in the text.
    const s = document.getSelection();
    if (!this.#slash && s?.isCollapsed && s.anchorNode?.nodeType === Node.TEXT_NODE && this.#doc.contains(s.anchorNode) && (s.anchorNode as Text).data[s.anchorOffset - 1] === '/' && !this.#locked) this.#openSlash();
  }
  #stats() {
    const on = this.hasAttribute('stats');
    this.#foot.hidden = !on;
    if (!on) return;
    const { words, minutes } = readingStats(this.text);
    const locale = elementLocale(this);
    this.#foot.textContent = translate(this, words === 1 ? '1 word · {minutes} min read' : '{words} words · {minutes} min read', {
      words: words.toLocaleString(locale), minutes: minutes.toLocaleString(locale),
    });
  }
  #announce(text: string) {
    const live = this.#foot;
    const was = live.textContent;
    const hidden = live.hidden;
    live.hidden = false; live.textContent = text;
    setTimeout(() => { live.textContent = was; live.hidden = hidden; this.#stats(); }, 1200);
  }
  #validate() {
    if (!this.#error) return;
    const custom = this.getAttribute('error');
    const problem = custom || (this.hasAttribute('required') && this.#isEmpty() && !this.disabled ? translate(this, 'Please fill in this field.') : '');
    if (this.#internals) {
      if (problem) this.#internals.setValidity(custom ? { customError: true } : { valueMissing: true }, problem, this.#doc);
      else this.#internals.setValidity({});
    }
    const shown = custom || (this.#touched ? problem : '');
    this.#error.textContent = shown;
    this.#error.hidden = !shown;
    if (shown) this.#error.setAttribute('role', 'alert'); else this.#error.removeAttribute('role');
    this.#shell.toggleAttribute('data-invalid', !!shown);
    if (shown) this.#doc.setAttribute('aria-invalid', 'true'); else this.#doc.removeAttribute('aria-invalid');
    const described = [this.getAttribute('hint') ? this.#hint.id : '', shown ? this.#error.id : ''].filter(Boolean).join(' ');
    if (described) this.#doc.setAttribute('aria-describedby', described); else this.#doc.removeAttribute('aria-describedby');
  }
}

const BLOCK_EDITOR_ATTRS = { label: String, name: String, placeholder: String, hint: String, error: String, required: Boolean, readonly: Boolean, stats: Boolean, toolbar: ['full', 'minimal'], transition: TRANSITIONS } as const;
export interface PmBlockEditor extends AttributeProps<typeof BLOCK_EDITOR_ATTRS>, ContextProps {}
attributeProperties(PmBlockEditor, BLOCK_EDITOR_ATTRS);
contextAttributes(PmBlockEditor);

defineElement('pm-block-editor', PmBlockEditor, [transitionSheet, fieldCss, inputCss, buttonCss, listboxCss, blockEditorCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-block-editor': PmBlockEditor;
  }
}
