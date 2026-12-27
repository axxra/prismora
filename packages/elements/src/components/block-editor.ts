import { composing } from '../composing';
import { elementLocale } from '../locale';
import { type MessageKey, msg } from '../messages';
import { watchLanguage } from '../watch-ancestors';
import { nextId, SafeHTMLElement, defineElement, contextAttributes, type ContextProps } from '../light-element';
import { ownClass } from '../own-class';
import { attributeProperties, type AttributeProps, givenText } from '../attribute-properties';
import { transitionSheet } from '../transition-sheet';
import blockEditorCss from '../styles/block-editor';
import buttonCss from '../styles/button';
import fieldCss from '../styles/field';
import inputCss from '../styles/input';
import listboxCss from '../styles/listbox';
import { hidePopup, showPopup } from '../floating';
import { holdsFocus } from '../focused';
import { pointUnder, rangeNear } from '../selection';
import { type DocBlock, fromBlocks, toBlocks } from '../block-editor/blocks';
import { blockMenu } from '../block-editor/block-menu';
import { building, selectionIn } from '../block-editor/caret';
import { embedUrl, parse, readingStats, writeHtml } from '../block-editor/content';
import { EditedDocument } from '../block-editor/document';
import { Handle } from '../block-editor/handle';
import { svg } from '../block-editor/icons';
import { ALIGNS, isText, kindOf, KINDS, MARKS, matchKinds, shortcut } from '../block-editor/kinds';
import { boxAt } from '../block-editor/lists';
import { toMarkdown } from '../block-editor/markdown';
import { Menu, type MenuItem, type Say } from '../block-editor/menu';
import { make } from '../block-editor/nodes';
import { asPng, dataUrl, pictureUrl } from '../block-editor/pictures';
import { type Ask, Question } from '../block-editor/question';
import { isEmptyLine } from '../block-editor/tags';
import { type Tool, Tools } from '../block-editor/toolbar';
import { fieldError } from '../field-error';
import { isMac } from '../is-mac';
import { keptState } from '../kept-state';
import { linkAddress } from '../link-address';
import { beforePaint } from '../look';
import { inPlaceOfChildren, writesChildren } from '../own-children';
import { askQuietly, hearRefusal, quietly } from '../quiet-check';
import { TRANSITIONS } from '../transition';

export { fromBlocks, toBlocks, type DocBlock } from '../block-editor/blocks';
export { embedUrl, sanitizeBlocks } from '../block-editor/content';
export { toMarkdown } from '../block-editor/markdown';

export interface PmBlockEditorEvents {
  'pm-input': { value: string; text: string };
  'pm-change': { value: string; text: string };
  'pm-upload-error': { file: File; error: unknown };
}

/** The toolbar, group by group. */
const TOOLS: Tool[][] = [
  [{ cmd: 'type', label: 'Block type', icon: 'type', menu: true }],
  MARKS.map(({ id, label, icon, keys }) => ({ cmd: `mark:${id}`, label, icon, keys, toggle: true })),
  [{ cmd: 'align', label: 'Alignment', icon: 'alignLeft', menu: true }],
  [{ cmd: 'kind:ul', label: 'Bulleted list', icon: 'list', toggle: true }, { cmd: 'kind:ol', label: 'Numbered list', icon: 'listOrdered', toggle: true }, { cmd: 'kind:check', label: 'Checklist', icon: 'listChecks', toggle: true }],
  [{ cmd: 'insert', label: 'Insert block', icon: 'plus', menu: true }],
  [{ cmd: 'undo', label: 'Undo', icon: 'undo2', keys: 'Mod+Z' }, { cmd: 'redo', label: 'Redo', icon: 'redo2', keys: 'Mod+Shift+Z' }],
];
/** What the browser calls the commands it offers itself (a phone's own bar, the menu of a Mac). */
const BROWSER_COMMANDS: Record<string, string> = { historyUndo: 'undo', historyRedo: 'redo', formatBold: 'mark:bold', formatItalic: 'mark:italic', formatUnderline: 'mark:underline' };
const TICKABLE = 'ul[data-checklist] > li';

/**
 * Block editor for long content: articles, blog posts, documentation and notes, written in blocks you can format,
 * align and drag into a new order.
 *
 * **Beta**: rich text has many corner cases in browsers. Please report what breaks.
 *
 * Blocks: text, four heading levels, bulleted, numbered and check lists, quotes, callouts, code, images, videos,
 * tables and dividers.
 *
 * - Type `/` for the block menu, or start a line with Markdown: `#`, `-`, `1.`, `[]` or `>` then a space; three
 *   backticks or `---` then Enter.
 * - Select text for its formatting bar: bold, italic, underline, strikethrough, inline code, highlight, link. The
 *   commands work on every block a selection touches.
 * - Each block has a handle: drag it to move the block, or press it for the block menu (turn into, align, width,
 *   tone, rows and columns, alternative text, move, duplicate, delete).
 * - Paste or drop pictures to upload them (`upload`), and paste a YouTube or Vimeo link on an empty line to embed it.
 * - Its own undo and redo (Mod+Z, Mod+Shift+Z) cover typing, formatting and moves.
 *
 * Everything is within reach of the keyboard:
 *
 * - Mod+/ opens the menu of the block with the caret, Alt+F10 goes to the toolbar, and Escape comes back to the text.
 * - Alt+Shift+↑/↓ moves the block. Mod+Alt+0 to 4 makes it text or a heading. Mod+Enter ticks an item of a checklist.
 * - The arrow keys choose a picture, a video or a divider on their way. Mod+/ then opens its menu, Delete removes it.
 * - Tab moves an item of a list or a line of code in, and goes to the next cell of a table. Where there is nothing to
 *   move it leaves the editor, and Escape, then Tab, leaves it from everywhere.
 *
 * Form-associated: submits clean HTML (only the blocks and marks above; scripts and unknown markup never get in).
 * HTML written elsewhere keeps its text, its lines and its pictures; what cannot be kept (another site in a frame, a
 * drawing) is named in the console. Also as JSON blocks (`blocks`) and Markdown (`markdown`). Sanitise again on the
 * server before storing or showing. For a comment or a short description, `<pm-editor>` is lighter.
 * @tag pm-block-editor
 * @attr {string} label - Visible label (required for accessibility).
 * @attr {string} name - Form field name.
 * @attr {string} value - Initial HTML.
 * @attr {string} placeholder - Shown in an empty document (default: "Write, or press / for blocks").
 * @attr {string} hint - Help text under the editor.
 * @attr {string} error - Custom error message. It stops the form until the person changes the value. One that a script sets while the form is being filled in stops it until the script takes it back.
 * @attr {boolean} required - Must have content.
 * @attr {boolean} disabled - Not editable, not submitted.
 * @attr {boolean} readonly - Not editable, still submitted.
 * @attr {boolean} stats - Show the number of words and the reading time.
 * @attr {'full' | 'minimal'} toolbar - `full` (default), `minimal` (formatting bar and slash menu only).
 * @fires pm-input - The content changed.
 * @fires pm-change - The content changed and the editor lost focus.
 * @fires pm-upload-error - A picture could not be uploaded, or not be shown by this browser. `detail.file`, `detail.error`.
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

  #internals = this.attachInternals?.();
  #kept = this.#internals && keptState(this, this.#internals);
  #appError = fieldError(this, () => this.getAttribute('error'));
  #id = nextId('be');
  #label = make('span', 'pm-label', { id: `${this.#id}-l` });
  #shell = make('div', 'pm-be');
  #bar = make('div', 'pm-be-toolbar', { role: 'toolbar', 'aria-controls': `${this.#id}-d` });
  #root = make('div', 'pm-be-doc', { id: `${this.#id}-d`, role: 'textbox', 'aria-multiline': 'true', 'aria-labelledby': `${this.#id}-l`, spellcheck: 'true' });
  // An empty `form` keeps a control out of the form around it: the app neither sends nor checks the editor's own ones.
  #grip = make('button', 'pm-be-handle', { type: 'button', form: '', 'aria-haspopup': 'listbox', tabindex: '-1', hidden: '' });
  #line = make('div', 'pm-be-drop', { 'aria-hidden': 'true', hidden: '' });
  #anchor = make('span', 'pm-be-caret', { 'aria-hidden': 'true' });
  #foot = make('div', 'pm-be-foot');
  #hint = make('span', 'pm-hint', { id: `${this.#id}-h` });
  #error = make('span', 'pm-error', { id: `${this.#id}-e`, hidden: '' });
  /** How the keyboard gets out of the text, for the description of the field. */
  #keys = make('span', 'pm-visually-hidden', { id: `${this.#id}-k` });
  /** What a command did, for a screen reader. */
  #live = make('span', 'pm-visually-hidden', { role: 'status' });
  #bubble = make('div', 'pm-be-bubble', { role: 'toolbar', popover: 'manual' });
  #menuPopup = make('div', 'pm-listbox-popup pm-be-menu', { popover: 'manual' });
  #askPopup = make('div', 'pm-be-ask', { popover: 'manual', role: 'dialog', id: `${this.#id}-ask` });
  #file = make('input', '', { type: 'file', form: '', accept: 'image/*', multiple: '', hidden: '', tabindex: '-1', 'aria-hidden': 'true' });

  #say: Say = (key, values) => msg(this, key, values);
  #text = new EditedDocument(this.#root, {
    locked: () => this.#locked,
    changed: () => { this.#sync(); this.#notify('pm-input'); },
    state: () => this.#states(),
    at: (block, said) => { this.#handle.show(block); this.#announce(said ? this.#say(said) : this.#nameOf(block)); },
    caption: () => this.#say('Add a caption'),
  });
  #menu = new Menu(this.#menuPopup, this.#root, { anchor: this.#anchor, within: this.#shell }, this.#say);
  #ask = new Question(this.#askPopup, { anchor: this.#anchor, within: this.#shell }, this.#say, () => this.#text.focus());
  #tools = new Tools(this.#bar, TOOLS, this.#say, (cmd, button) => this.#command(cmd, button));
  /** The formatting bar over a selection, made when it is first shown. */
  #marks: Tools | undefined;
  #handle = new Handle(this.#grip, this.#line, this.#shell, this.#root, {
    locked: () => this.#locked,
    resting: () => this.#text.block,
    named: () => this.#nameHandle(),
    pressed: () => this.#openBlockMenu(this.#handle.block, this.#grip),
    dragging: () => { this.#menu.close(); hidePopup(this.#bubble); },
    dropped: (block, beside, after) => { this.#text.change(() => { if (after) beside.after(block); else beside.before(block); }); this.#announce(this.#say('Block moved')); },
  });

  #upload = dataUrl;
  #built = false;
  #initial = '';
  #lastChange = '';
  #touched = false;
  /** What a person drags within the document. */
  #dragged: Node | undefined;
  /** Where "/" was typed, while its menu is open. */
  #slash: { node: Text; start: number } | undefined;
  /** The picture "Upload another picture" swaps, while the file picker is open. */
  #replacing: HTMLImageElement | undefined;
  #unwatch?: VoidFunction;

  /* ------------------------------------------------------------ API ------------------------------------------------------------ */

  /** The document as sanitised HTML (empty string when there is nothing in it). */
  get value(): string { return this.#built ? this.#text.html : this.getAttribute('value') ?? ''; }
  set value(v: string) {
    const given = givenText(v);
    if (!this.#built) { this.setAttribute('value', given); return; }
    // A value from outside is a new document: undo does not go back into the old one.
    if (this.value !== given) this.#load(given);
  }
  /** The document as blocks (JSON): for storing, or for a renderer of your own. */
  get blocks(): DocBlock[] { return toBlocks(this.value); }
  set blocks(list: DocBlock[]) { this.value = fromBlocks(list || []); }
  /** The document as Markdown (GitHub flavoured). */
  get markdown(): string { return toMarkdown(this.value); }
  /** The document as plain text. */
  get text(): string { return this.#built ? this.#text.text : ''; }
  /**
   * Uploads a picture and gives its address. The default keeps it in the document as a data URL, which is fine for
   * a demo and small pictures; give your own to store pictures on your server.
   */
  get upload(): (file: File) => Promise<string> { return this.#upload; }
  set upload(v: ((file: File) => Promise<string>) | null | undefined) { this.#upload = typeof v === 'function' ? v : dataUrl; }
  /** @ignore */
  formAssociatedCallback(form: HTMLFormElement | null) { askQuietly(form); }
  get form() { return this.#internals?.form ?? null; }
  get validity() { return this.#internals?.validity; }
  checkValidity() { return quietly(() => this.#internals?.checkValidity() ?? true); }
  reportValidity() { this.#touched = true; this.#validate(); return this.#internals?.reportValidity() ?? true; }
  /** Check the content and show the error state now (as after leaving the field), without the browser's popup. */
  validate() { this.#touched = true; this.#validate(); return this.checkValidity(); }
  override focus(options?: FocusOptions) { this.#root.focus(options); }
  /** Undo the last change. */
  undo() { this.#text.step(true); }
  /** Redo what was undone. */
  redo() { this.#text.step(false); }

  /* ---------------------------------------------------------- Building ---------------------------------------------------------- */

  connectedCallback() {
    this.#unwatch = watchLanguage(this, () => this.#localize());
    // Moving the editor in the page disconnects and connects it again: it keeps listening.
    document.addEventListener('selectionchange', this.#onSelection);
    if (this.#built) { this.#localize(); return; }
    this.#built = true;
    this.#appError.set(true);
    // A copy of an editor (cloneNode, the HTML of a page kept for the Back button) holds all its parts: one is the document.
    const copied = this.querySelector('.pm-be-doc');
    this.#initial = this.getAttribute('value') ?? (copied ? writeHtml(copied) : this.innerHTML);
    this.#grip.append(svg('gripVertical'));
    // The tools, the text and the count are one group: off, all of it is.
    this.#shell.setAttribute('role', 'group');
    this.#shell.append(this.#bar, this.#root, this.#grip, this.#line, this.#anchor, this.#foot);
    const field = make('div', 'pm-field');
    field.append(this.#label, this.#shell, this.#hint, this.#error, this.#keys, this.#live);
    inPlaceOfChildren(this, field, this.#bubble, this.#menuPopup, this.#askPopup, this.#file);
    building.add(this.#root);
    this.#load(this.#initial);
    this.#render();
    building.delete(this.#root);
    this.#wire();
  }

  disconnectedCallback() {
    this.#unwatch?.();
    document.removeEventListener('selectionchange', this.#onSelection);
    this.#menu.close();
    this.#ask.close();
    hidePopup(this.#bubble);
  }

  attributeChangedCallback(name: string, _old: string | null, value: string | null) {
    if (!this.#built) return;
    if (name === 'value') { this.value = value ?? ''; return; }
    if (name === 'name') { this.#sync(); return; }
    if (name === 'error') this.#appError.set(false);
    if (name === 'disabled') this.#sync();
    this.#render();
  }
  formResetCallback() { if (this.#built) { this.#appError.reset(); this.#touched = false; this.#load(this.#initial); } }
  formDisabledCallback(d: boolean) { this.toggleAttribute('data-form-disabled', d); if (this.#built) this.#render(); }
  formStateRestoreCallback(state: string, reason?: string) { const text = this.#kept?.read(state, reason); if (text !== undefined) { this.value = text; if (this.#appError.end()) this.#validate(); } }

  /** Disabled by its own attribute or by a fieldset around it. */
  get #off() { return this.disabled || this.hasAttribute('data-form-disabled'); }
  get #locked() { return this.#off || this.hasAttribute('readonly'); }

  #load(html: string) {
    if (this.#text.load(html)) this.#lastChange = this.value;
    this.#sync();
  }

  // Keep the contenteditable, toolbar buttons, open question and selection in place.
  #localize() {
    const label = this.getAttribute('label') ?? this.#say('Content');
    this.#label.textContent = label;
    this.#root.setAttribute('data-placeholder', this.getAttribute('placeholder') ?? this.#say('Write, or press / for blocks'));
    for (const caption of this.#root.querySelectorAll('figcaption')) caption.setAttribute('data-placeholder', this.#say('Add a caption'));
    this.#bar.setAttribute('aria-label', this.#say('{label}: blocks and formatting', { label }));
    this.#bubble.setAttribute('aria-label', this.#say('Text formatting'));
    this.#keys.textContent = this.#say('{keys} opens the options of the block. Escape, then Tab, leaves the editor.', { keys: isMac() ? '⌘ /' : 'Ctrl /' });
    this.#tools.localize();
    this.#marks?.localize();
    this.#nameHandle();
    this.#menu.render();
    this.#ask.localize();
    this.#states();
    this.#stats();
    this.#validate();
  }
  /** What a block is called: its kind and, for a picture, what it shows. */
  #nameOf(block: Element | undefined): string {
    const kind = this.#say((block && kindOf(block)?.label) ?? 'Block');
    const alt = block?.querySelector(':scope > img, :scope > a > img')?.getAttribute('alt');
    return alt ? `${kind}, ${alt}` : kind;
  }
  #nameHandle() {
    const { block } = this.#handle;
    this.#grip.setAttribute('aria-label', this.#say('{label}: drag to move, or press for options', { label: this.#say((block && kindOf(block)?.label) ?? 'Block') }));
  }

  #render() {
    const locked = this.#locked;
    const root = this.#root;
    const state = (name: string, on: boolean) => { if (on) root.setAttribute(name, 'true'); else root.removeAttribute(name); };
    this.#label.toggleAttribute('data-required', this.hasAttribute('required'));
    const editable = String(!locked);
    // The captions, links and videos of figures go with it. Set again to the same, it would break off a composition.
    if (root.getAttribute('contenteditable') !== editable) { root.setAttribute('contenteditable', editable); this.#text.tidy(); }
    root.tabIndex = this.#off ? -1 : 0;
    state('aria-required', this.hasAttribute('required'));
    state('aria-readonly', this.hasAttribute('readonly'));
    state('aria-disabled', this.#off);
    if (locked) root.removeAttribute('aria-keyshortcuts'); else root.setAttribute('aria-keyshortcuts', `${isMac() ? 'Meta' : 'Control'}+/ Alt+F10`);
    if (this.#off) this.#shell.setAttribute('aria-disabled', 'true'); else this.#shell.removeAttribute('aria-disabled');
    this.#shell.toggleAttribute('data-disabled', this.#off);
    this.#shell.toggleAttribute('data-readonly', this.hasAttribute('readonly'));
    this.#shell.toggleAttribute('data-locked', locked);
    const hint = this.getAttribute('hint');
    this.#hint.textContent = hint ?? '';
    this.#hint.hidden = !hint;
    this.#bar.hidden = this.getAttribute('toolbar') === 'minimal';
    this.#localize();
  }

  #wire() {
    const root = this.#root;
    const text = this.#text;
    this.addEventListener('keydown', (e) => this.#onKey(e));
    root.addEventListener('beforeinput', (e) => {
      if (text.executing) return;
      const command = BROWSER_COMMANDS[e.inputType];
      if (command) { e.preventDefault(); this.#command(command); } else text.beforeInput(e);
    });
    root.addEventListener('compositionstart', () => text.compose());
    root.addEventListener('input', (e) => {
      if (text.executing || !(e instanceof InputEvent)) return;
      this.#touched = true;
      text.input(e);
      if (this.#slash) this.#filterSlash(); else if (/^insert(?:Composition)?Text$/.test(e.inputType) && e.data?.endsWith('/')) this.#openSlash();
    });
    root.addEventListener('paste', (e) => { if (!this.#locked && e.clipboardData) { e.preventDefault(); this.#take(e.clipboardData, text.block); } });
    // Text dragged within the document is moved by the browser; what comes from outside follows the rules of a paste.
    root.addEventListener('dragstart', (e) => { this.#dragged = e.target instanceof Node ? e.target : undefined; });
    root.addEventListener('dragend', () => { this.#dragged = undefined; });
    root.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
    root.addEventListener('drop', (e) => {
      // The `dragend` of nodes that are gone, because the app wrote the document anew, reaches nobody.
      const own = !!this.#dragged && root.contains(this.#dragged);
      this.#dragged = undefined;
      if (!own && !this.#locked && e.dataTransfer) this.#dropped(e, e.dataTransfer);
    });
    let finger = false;
    root.addEventListener('pointerdown', (e) => { finger = e.pointerType !== 'mouse'; });
    root.addEventListener('mousedown', (e) => {
      if (this.#locked) return;
      // A picture, a video or a divider is chosen as a whole (Delete removes it, Enter adds a line after).
      const island = e.target instanceof Element && !e.target.closest('figcaption') ? e.target.closest<HTMLElement>('figure, hr') : null;
      if (island) text.choose(island);
      // The box of an item is for ticking: the caret stays where it is, and a finger does not call up the keyboard.
      if (island || (boxAt(e) && (finger || holdsFocus(this)))) e.preventDefault();
    });
    root.addEventListener('click', (e) => {
      if (this.#locked) return;
      // A link around a picture is not followed while it is edited.
      if (e.target instanceof Element && e.target.closest('figure a') && !e.ctrlKey && !e.metaKey) e.preventDefault();
      const item = boxAt(e);
      if (!item) return;
      text.tick(item);
      // Nobody is writing: like a checkbox of its own, it is done at once.
      if (!holdsFocus(this)) this.#done();
    });
    root.addEventListener('focusin', () => this.toggleAttribute('data-focus', true));
    root.addEventListener('focusout', () => { this.removeAttribute('data-focus'); text.leaving = false; });
    this.addEventListener('focusout', (e) => this.#left(e));
    this.#label.addEventListener('click', () => this.focus());
    this.#file.addEventListener('change', () => {
      const files = [...(this.#file.files ?? [])];
      const replacing = this.#replacing;
      this.#file.value = '';
      this.#replacing = undefined;
      if (replacing) void this.#replaceImage(replacing, files.find((file) => file.type.startsWith('image/')));
      else void this.#insertImages(files, text.block);
    });
    // The picker closed without a file: nothing is being replaced any more.
    this.#file.addEventListener('cancel', () => { this.#replacing = undefined; });
    hearRefusal(this, () => { this.#touched = true; this.#validate(); });
  }

  /* ---------------------------------------------------------- Events ---------------------------------------------------------- */

  #notify(name: 'pm-input' | 'pm-change') {
    if (this.#appError.event(name)) this.#validate();
    this.dispatchEvent(new CustomEvent(name, { detail: { value: this.value, text: this.text }, bubbles: true, composed: true }));
  }

  /** The focus went elsewhere. Between the text, its tools and its menus it stays in the field. */
  #left({ relatedTarget }: FocusEvent) {
    if (relatedTarget instanceof Node && this.contains(relatedTarget)) return;
    queueMicrotask(() => { if (!holdsFocus(this)) { this.#menu.close(); hidePopup(this.#bubble); this.#text.choose(); } });
    this.#touched = true;
    this.#validate();
    this.#done();
  }
  /** Tell the app what changed since the last time. */
  #done() {
    const { value } = this;
    if (value === this.#lastChange) return;
    this.#lastChange = value;
    this.#notify('pm-change');
  }

  /** The one place for keys: first the menu that is open, then the tools, then the text. (A question has its own form.) */
  #onKey(e: KeyboardEvent) {
    const target = e.target;
    if (composing(e) || !(target instanceof Element) || this.#askPopup.contains(target)) return;
    if (this.#menu.isOpen && this.#menu.key(e)) return;
    if (this.#root.contains(target)) { this.#textKey(e); return; }
    if (e.key === 'Escape' && target.closest('[role="toolbar"]')) {
      e.stopPropagation();
      hidePopup(this.#bubble);
      this.#text.focus();
    } else if (target === this.#grip && e.key === 'ArrowDown') this.#openBlockMenu(this.#handle.block, this.#grip);
    else if (!(this.#bubble.contains(target) ? this.#marks : this.#tools)?.key(e)) return;
    e.preventDefault();
  }
  #textKey(e: KeyboardEvent) {
    if (this.#locked) return;
    const command = shortcut(e);
    // Ctrl+Enter is the app's (to send a form, say) where there is nothing to tick.
    if (command && (command !== 'tick' || this.#text.inside(TICKABLE)) && (command !== 'tools' || !this.#bar.hidden)) { e.preventDefault(); this.#command(command); return; }
    if (e.key === 'Escape' && this.#bubble.matches(':popover-open')) {
      // It closes the innermost: the formatting bar, and not a dialog around the editor as well.
      hidePopup(this.#bubble);
      e.stopPropagation();
      e.preventDefault();
    }
    if (this.#text.key(e)) e.preventDefault();
  }

  #onSelection = () => {
    const text = this.#text;
    const at = text.follow();
    if (!at) { if (!holdsFocus(this)) hidePopup(this.#bubble); return; }
    if (this.#slash && this.#slash.node !== at.f) this.#menu.close();
    this.#states();
    // The formatting bar: over a selection of text that is not code.
    if (!this.#isOff('mark') && document.getSelection()?.toString().trim()) this.#showBubble(); else hidePopup(this.#bubble);
    this.#handle.follow(text.block);
  };

  /* --------------------------------------------------------- Commands --------------------------------------------------------- */

  /** Whether a command makes no sense where the caret is: its tool is disabled, and its keys do nothing. */
  #isOff(cmd: string, blocks = this.#text.blocks): boolean {
    if (this.#locked) return true;
    if (cmd === 'undo') return !this.#text.canUndo;
    if (cmd === 'redo') return !this.#text.canRedo;
    if (!blocks.length) return false;
    if (cmd.startsWith('mark')) return this.#text.chosen || blocks.every((block) => block.tagName === 'PRE');
    if (cmd.startsWith('align')) return blocks.every((block) => /^(?:PRE|HR)$/.test(block.tagName));
    return /^(?:type|kind|turn)/.test(cmd) && !blocks.some(isText);
  }

  /** A command of a tool or of a key. */
  #command(cmd: string, button?: HTMLElement) {
    const text = this.#text;
    if (this.#isOff(cmd)) return;
    const menu = (label: MessageKey, items: MenuItem[], pick: (id: string) => void) => {
      this.#openMenu(items, { label, at: (button ?? this.#bar).getBoundingClientRect(), opener: button, pick: (id) => { text.focus(); pick(id); } });
    };
    if (cmd === 'tools') { this.#tools.focus(); return; }
    if (cmd === 'type') { const now = text.block && kindOf(text.block); menu('Block type', KINDS.filter((kind) => kind.text).map((kind) => ({ ...kind, checked: kind.id === (now?.id ?? 'p') })), (id) => text.turn(id)); return; }
    if (cmd === 'align') { const now = text.alignment(); menu('Alignment', ALIGNS.map((to) => ({ ...to, checked: to.id === now })), (id) => text.align(id)); return; }
    if (cmd === 'insert') { menu('Insert block', KINDS.filter((kind) => !kind.text), (id) => this.#insert(id)); return; }
    // From a tool, the command is for what was selected last.
    text.focus();
    const [what, arg = ''] = cmd.split(':');
    const mark = what === 'mark' ? MARKS.find(({ id }) => id === arg) : undefined;
    if (mark?.id === 'link') this.#editLink();
    else if (mark) text.mark(mark);
    else if (what === 'kind') text.turn(text.blocks.every((block) => kindOf(block)?.id === arg) ? 'p' : arg);
    else if (what === 'turn') text.turn(arg);
    else if (what === 'align') text.align(arg);
    else if (what === 'undo' || what === 'redo') text.step(what === 'undo');
    else if (what === 'up' || what === 'down') text.move(what === 'up');
    else if (what === 'tick') text.tick();
    else this.#openBlockMenu(text.block);
  }

  #openMenu(items: MenuItem[], options: Parameters<Menu['open']>[1]) {
    // Its lists move as the editor's transition says: they sit in the page, where showPopup finds no shadow host.
    const chosen = this.getAttribute('transition');
    if (chosen) this.#menuPopup.dataset['transition'] = chosen;
    this.#menu.open(items, options);
  }

  /** The menu of a block, from its handle or (without an opener) from the text. */
  #openBlockMenu(block: HTMLElement | undefined, opener?: HTMLElement) {
    if (!block || this.#locked) return;
    const at = opener || this.#text.chosen ? this.#grip.getBoundingClientRect() : this.#selectionRect();
    this.#openMenu(blockMenu(block, this.#text.alignment(block)), { label: 'Block options', at, opener, pick: (id) => this.#act(block, id) });
  }
  #act(block: HTMLElement, id: string) {
    const text = this.#text;
    const [what, arg = ''] = id.split(':');
    const set = (el: Element | null, name: string, value: string) => text.change(() => { if (value) el?.setAttribute(name, value); else el?.removeAttribute(name); });
    const ask = (question: Omit<Ask, 'at'>) => this.#ask.open({ ...question, at: block.getBoundingClientRect() });
    const picture = block.querySelector('img');
    const video = block.querySelector('iframe');
    if (what === 'kind') text.turn(arg, [block]);
    else if (what === 'align') text.align(arg, [block]);
    else if (what === 'tone') set(block, 'data-tone', arg);
    else if (what === 'width') set(block, 'data-width', arg === 'normal' ? '' : arg);
    else if (what === 'up' || what === 'down') text.move(what === 'up', block);
    else if (what === 'copy') text.change(() => block.after(block.cloneNode(true)));
    else if (what === 'delete') { text.remove(block); this.#announce(this.#say('Block deleted')); }
    else if (what === 'caption') text.edit(block.querySelector('figcaption'));
    else if (what === 'replace-upload') { this.#replacing = picture ?? undefined; this.#file.click(); }
    else if (what === 'replace-url') this.#askPicture(picture?.getAttribute('src') ?? '', block, (src) => set(picture, 'src', src));
    else if (what === 'video-url') this.#askVideo(video?.getAttribute('src') ?? '', block, (src) => set(video, 'src', src));
    else if (what === 'alt') ask({ label: 'Alternative text (what the picture shows)', placeholder: this.#say('A red bicycle against a white wall'), value: picture?.alt ?? '', done: (alt) => set(picture, 'alt', alt) });
    else if (what === 'lang') ask({ label: 'Language of the code', placeholder: 'ts, html, css, bash…', value: block.getAttribute('data-lang') ?? '', done: (lang) => set(block, 'data-lang', /^[\w+-]{1,20}$/.test(lang) ? lang.toLowerCase() : '') });
    else if (block instanceof HTMLTableElement) text.table(block, id);
  }

  /** Put a block that is not text (a picture, a video, a table, a divider) after the one at hand. */
  #insert(kind: string) {
    const text = this.#text;
    const near = text.block;
    if (kind === 'hr') text.place(make('hr', ''));
    else if (kind === 'table') {
      const row = (tag: 'td' | 'th') => make('tr', '', {}, ...[1, 2, 3].map(() => make(tag, '', {}, make('br', ''))));
      text.place(make('table', '', {}, make('tbody', '', {}, row('th'), row('td'), row('td'))));
    } else if (kind === 'embed') this.#askVideo('', near, (src) => text.place(this.#video(src), near));
    else {
      this.#openMenu([{ id: 'upload', label: 'Upload a picture', icon: 'image' }, { id: 'url', label: 'Picture from a link', icon: 'link' }], {
        label: 'Image',
        at: (near ?? this.#root).getBoundingClientRect(),
        pick: (id) => { if (id === 'upload') this.#file.click(); else this.#askPicture('', near, (src) => text.place(this.#picture(src, ''), near)); },
      });
    }
  }
  #askPicture(value: string, near: HTMLElement | undefined, done: (src: string) => void) {
    // A page's own picture is written from its root or from here: "example.com/a.png" would be neither.
    const check = (src: string) => (/^(?:https?:|\.{0,2}\/)/i.test(src) && pictureUrl(src) ? '' : 'Use an https:// address.');
    this.#ask.open({ label: 'Picture address', placeholder: 'https://…/picture.jpg', value, at: (near ?? this.#root).getBoundingClientRect(), check, done: (src) => { if (src) done(src); } });
  }
  #askVideo(value: string, near: HTMLElement | undefined, done: (src: string) => void) {
    const check = (url: string) => (embedUrl(url) ? '' : 'Use a YouTube or Vimeo address.');
    this.#ask.open({ label: 'Video address (YouTube or Vimeo)', placeholder: 'https://www.youtube.com/watch?v=…', value, at: (near ?? this.#root).getBoundingClientRect(), check, done: (url) => { const src = embedUrl(url); if (src) done(src); } });
  }
  #editLink() {
    const link = this.#text.inside('a');
    const check = (url: string) => (linkAddress(url) ? '' : 'Use an https:// address.');
    this.#ask.open({ label: 'Link address', placeholder: 'https://', value: link?.getAttribute('href') ?? '', remove: !!link, at: this.#selectionRect(), check, done: (url) => this.#text.link(linkAddress(url), url) });
  }

  /* Slash menu: "/" at the start of a line or after a space. */
  #openSlash() {
    const text = this.#text;
    const { block } = text;
    const caret = selectionIn(this.#root);
    const node = caret?.a;
    const start = (caret?.ao ?? 0) - 1;
    if (!(node instanceof Text) || !block || !isText(block) || block.tagName === 'PRE' || !/(?:^|\s)\/$/.test(node.data.slice(0, start + 1))) return;
    this.#openMenu(this.#blocksNamed(''), {
      label: 'Blocks',
      at: this.#selectionRect(),
      typing: block,
      closed: () => { this.#slash = undefined; },
      pick: (id) => {
        text.change(() => {
          // "/" and what was typed after it go out of the line.
          const now = selectionIn(this.#root);
          node.deleteData(start, (now?.f === node ? now.fo : node.length) - start);
          document.getSelection()?.collapse(node, start);
          text.turn(id, [block]);
        });
        if (!KINDS.find((kind) => kind.id === id)?.text) this.#insert(id);
      },
    });
    this.#slash = { node, start };
  }
  #blocksNamed(typed: string): MenuItem[] { return matchKinds(typed, (kind) => this.#say(kind.label)); }
  #filterSlash() {
    if (!this.#slash) return;
    const { node, start } = this.#slash;
    const at = selectionIn(this.#root);
    const typed = at?.f === node && at.fo > start && node.data[start] === '/' ? node.data.slice(start + 1, at.fo) : ' ';
    const items = this.#blocksNamed(typed);
    // With a space after it, or before words that name no block, the slash is a part of the sentence.
    if (/^\s/.test(typed) || (!items.length && /\s/.test(typed))) this.#menu.close(); else this.#menu.filter(items);
  }

  /* --------------------------------------------------------- Pictures, paste and drop --------------------------------------------------------- */

  #picture(src: string, alt: string) { const figure = make('figure', ''); figure.append(make('img', '', { src, alt })); return figure; }
  #video(src: string) { const figure = make('figure', '', { 'data-embed': '' }); figure.append(make('iframe', '', { src, title: 'Video' })); return figure; }

  /** The address of an uploaded picture. One the document cannot keep is drawn again as a PNG; if that fails, the app hears of it. */
  async #uploaded(file: File): Promise<string | undefined> {
    try {
      const src = await this.upload(file);
      return pictureUrl(src) ?? await asPng(src);
    } catch (error) {
      this.dispatchEvent(new CustomEvent('pm-upload-error', { detail: { file, error }, bubbles: true, composed: true }));
      return undefined;
    }
  }
  async #replaceImage(img: HTMLImageElement, file: File | undefined) {
    const src = file && await this.#uploaded(file);
    if (!src) return;
    this.#text.change(() => img.setAttribute('src', src));
    this.#announce(this.#say('Picture replaced'));
  }
  async #insertImages(files: File[], near: HTMLElement | undefined) {
    let at = near;
    for (const file of files.filter((f) => f.type.startsWith('image/'))) {
      const src = await this.#uploaded(file);
      if (!src) continue;
      const figure = this.#picture(src, file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '));
      this.#text.place(figure, at);
      at = figure;
    }
  }
  /** What was copied or dropped: pictures, a video, or text and HTML. */
  #take(data: DataTransfer, near: HTMLElement | undefined) {
    const html = data.getData('text/html');
    const text = data.getData('text/plain');
    const pictures = [...data.files].filter((file) => file.type.startsWith('image/'));
    // A spreadsheet puts a picture of its cells beside them. A picture copied from a page has no words beside it.
    if (pictures.length && !parse(html).textContent?.trim()) { void this.#insertImages(pictures, near); return; }
    // A video link alone on an empty line becomes the video.
    const video = embedUrl(text);
    if (video && near && isEmptyLine(near)) this.#text.place(this.#video(video), near);
    else this.#text.insert(html, text);
  }
  #dropped(e: DragEvent, data: DataTransfer) {
    e.preventDefault();
    const at = pointUnder(this.#root, e.clientX, e.clientY);
    if (at && this.#root.contains(at.anchor)) document.getSelection()?.collapse(at.anchor, at.anchorOffset);
    this.#take(data, this.#text.block);
  }

  /* ---------------------------------------------------------- Bubble & toolbar ---------------------------------------------------------- */

  #selectionRect(): DOMRect {
    const rect = rangeNear(this.#root)?.getBoundingClientRect();
    return rect && (rect.width || rect.height) ? rect : (this.#text.block ?? this.#root).getBoundingClientRect();
  }

  #showBubble() {
    this.#marks ??= new Tools(this.#bubble, TOOLS.slice(1, 2), this.#say, (cmd) => this.#command(cmd));
    this.#states();
    showPopup(this.#bubble);
    const rect = this.#selectionRect();
    const { offsetWidth: w, offsetHeight: h } = this.#bubble;
    const top = rect.top - h - 8 < 8 ? rect.bottom + 8 : rect.top - h - 8;
    const left = Math.min(Math.max(8, rect.left + rect.width / 2 - w / 2), document.documentElement.clientWidth - w - 8);
    this.#bubble.style.top = `${Math.round(top)}px`;
    this.#bubble.style.left = `${Math.round(left)}px`;
  }

  /** What the tools show, from where the caret is: which marks are on, the kind of the block, and what makes no sense there. */
  #states() {
    if (!this.#built) return;
    const text = this.#text;
    const { blocks } = text;
    const kind = blocks[0] && kindOf(blocks[0]);
    const isOn = (cmd: string) => cmd === `kind:${kind?.id}` || MARKS.some((mark) => cmd === `mark:${mark.id}` && text.has(mark));
    const isOff = (cmd: string) => this.#isOff(cmd, blocks);
    this.#tools.state(isOn, isOff);
    this.#marks?.state(isOn, isOff);
    const label = this.#say(kind?.label ?? 'Text');
    const type = this.#bar.querySelector('.pm-be-type-label');
    if (type) type.textContent = label;
    type?.parentElement?.setAttribute('aria-label', this.#say('Block type: {label}', { label }));
  }

  /* --------------------------------------------------------- Form & state --------------------------------------------------------- */

  #sync() {
    this.#root.toggleAttribute('data-empty', this.#text.empty);
    const { value } = this;
    this.#kept?.write(this.disabled || !this.getAttribute('name') ? null : value, value);
    this.#validate();
    this.#states();
    this.#stats();
  }
  #stats() {
    const on = this.hasAttribute('stats');
    this.#foot.hidden = !on;
    if (on) beforePaint(this, this.#count);
  }
  /** The text as it is seen has its line breaks from the layout. */
  #count = () => {
    const { words, minutes } = readingStats(this.text);
    const locale = elementLocale(this);
    const said = this.#say(words === 1 ? '1 word · {minutes} min read' : '{words} words · {minutes} min read', { words: words.toLocaleString(locale), minutes: minutes.toLocaleString(locale) });
    return () => { this.#foot.textContent = said; };
  };
  #announce(words: string) {
    this.#live.textContent = words;
    setTimeout(() => { if (this.#live.textContent === words) this.#live.textContent = ''; }, 1200);
  }
  #validate() {
    const stops = this.#appError.stops();
    const problem = stops || (this.hasAttribute('required') && this.#text.empty && !this.disabled ? this.#say('Please fill in this field.') : '');
    if (problem) this.#internals?.setValidity(stops ? { customError: true } : { valueMissing: true }, problem, this.#root);
    else this.#internals?.setValidity({});
    const shown = this.#appError.shown(this.#touched && problem);
    this.#error.textContent = shown;
    this.#error.hidden = !shown;
    if (shown) this.#error.setAttribute('role', 'alert'); else this.#error.removeAttribute('role');
    this.#shell.toggleAttribute('data-invalid', !!shown);
    if (shown) this.#root.setAttribute('aria-invalid', 'true'); else this.#root.removeAttribute('aria-invalid');
    const described = [this.getAttribute('hint') && this.#hint.id, shown && this.#error.id, !this.#locked && this.#keys.id].filter(Boolean).join(' ');
    if (described) this.#root.setAttribute('aria-describedby', described); else this.#root.removeAttribute('aria-describedby');
  }
}

const BLOCK_EDITOR_ATTRS = { label: String, name: String, placeholder: String, hint: String, error: String, required: Boolean, readonly: Boolean, disabled: Boolean, stats: Boolean, toolbar: ['full', 'minimal'], transition: TRANSITIONS } as const;
export interface PmBlockEditor extends AttributeProps<typeof BLOCK_EDITOR_ATTRS>, ContextProps {}
attributeProperties(PmBlockEditor, BLOCK_EDITOR_ATTRS);
contextAttributes(PmBlockEditor);

ownClass(PmBlockEditor, 'pm-block-editor');
writesChildren(PmBlockEditor);
defineElement('pm-block-editor', PmBlockEditor, [blockEditorCss], [transitionSheet, fieldCss, inputCss, buttonCss, listboxCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-block-editor': PmBlockEditor;
  }
}
