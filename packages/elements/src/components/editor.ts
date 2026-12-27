import { closestTarget } from '../event-target';
import { type MessageKey, msg as translate } from '../messages';
import { watchLanguage } from '../watch-ancestors';
import { svg } from '../block-editor/icons';
import { trustedHtml } from '../trusted-html';
import { composing } from '../composing';
import { escapeHtml } from '../escape-html';
import { focused } from '../focused';
import { type Points, pointUnder, selectionIn } from '../selection';
import { shortcutKey } from '../shortcut-key';
import { carry, closest, contentOf, isCaret, lineHolder, type Places, placesOf, pointsAt, sanitizeRichText, savedForm, savedFormOf, setList, textOf } from '../editor/content';
import { linkAddress } from '../link-address';
import { nextId, SafeHTMLElement, defineElement, contextAttributes, type ContextProps } from '../light-element';
import { ownClass } from '../own-class';
import editorCss from '../styles/editor';
import fieldCss from '../styles/field';
import inputCss from '../styles/input';
import buttonCss from '../styles/button';
import { attributeProperties, type AttributeProps, givenText } from '../attribute-properties';
import { inPlaceOfChildren, writesChildren } from '../own-children';
import { fieldError } from '../field-error';
import { keptState } from '../kept-state';
import { askQuietly, hearRefusal, quietly } from '../quiet-check';

export { sanitizeRichText } from '../editor/content';

type Tool = { label: MessageKey; icon: string; command: string; block?: string; list?: 'ul' | 'ol' };
const TOOLS: Record<string, Tool> = {
  bold: { label: 'Bold', icon: 'bold', command: 'bold' },
  italic: { label: 'Italic', icon: 'italic', command: 'italic' },
  underline: { label: 'Underline', icon: 'underline', command: 'underline' },
  strike: { label: 'Strikethrough', icon: 'strikethrough', command: 'strikeThrough' },
  h2: { label: 'Heading', icon: 'heading2', command: 'formatBlock', block: 'h2' },
  h3: { label: 'Subheading', icon: 'heading3', command: 'formatBlock', block: 'h3' },
  bullet: { label: 'Bulleted list', icon: 'list', command: 'insertUnorderedList', list: 'ul' },
  number: { label: 'Numbered list', icon: 'listOrdered', command: 'insertOrderedList', list: 'ol' },
  quote: { label: 'Quote', icon: 'quote', command: 'formatBlock', block: 'blockquote' },
  code: { label: 'Code block', icon: 'squareCode', command: 'formatBlock', block: 'pre' },
  link: { label: 'Link', icon: 'link', command: 'link' },
  clear: { label: 'Clear formatting', icon: 'removeFormatting', command: 'removeFormat' },
  undo: { label: 'Undo', icon: 'undo2', command: 'undo' },
  redo: { label: 'Redo', icon: 'redo2', command: 'redo' },
};
/** Tools that do something once: they are never shown as switched on. */
const ONCE = ['clear', 'undo', 'redo'];
/** The tool of a button in the toolbar. */
const toolOf = (button: HTMLElement): Tool | undefined => TOOLS[button.dataset['tool'] ?? ''];
const SHORTCUTS: Record<string, string> = { b: 'bold', i: 'italic', u: 'underline' };
/** Tools and `inputType`s that go back or forth in the steps of undo. */
const HISTORY: Record<string, -1 | 1> = { undo: -1, redo: 1, historyUndo: -1, historyRedo: 1 };
const DEFAULT_TOOLBAR = 'bold italic underline | h2 h3 | bullet number quote | link clear | undo redo';
/** Letters typed with less than this between them (in milliseconds) are one step of undo. */
const PAUSE = 1000;
/** Steps of undo that are kept. */
const STEPS = 100;

/** A document in the area, and what the form sends for it. */
interface Content { html: string; value: string }
/** The document after a change, and where the selection was before and after that change. */
interface Step extends Content { before: Places | null; after: Places | null }

export interface PmEditorEvents {
  'pm-input': { value: string; text: string };
  'pm-change': { value: string; text: string };
}

interface Parts { label: HTMLElement; box: HTMLElement; bar: HTMLElement; linkRow: HTMLElement; url: HTMLInputElement; refusal: HTMLElement; area: HTMLElement; hint: HTMLElement; error: HTMLElement }

/**
 * Rich-text editor for short formatted content: comments, descriptions, notes. Form-associated; submits clean HTML.
 *
 * **Beta**: browsers differ in many corners of rich text. Please report what breaks.
 *
 * Supports bold, italic, underline, headings, lists, quotes, code and links, with the usual keyboard shortcuts.
 * Pasted, dropped and assigned content is reduced to those tags, so the value never contains scripts, styles or unknown
 * markup. Sanitise again on the server before storing or showing it: the browser is not a trust boundary.
 *
 * - A document that is only opened is sent as it was stored. Once somebody changes it, all its text is in paragraphs,
 *   headings, lists, quotes and code blocks.
 * - Undo and redo (Mod+Z, Mod+Shift+Z) cover typing, formatting, lists and pastes. A value set by the app starts anew.
 * - The link box completes an address: `example.com` gets `https://`, and `ada@example.com` becomes a mail link.
 *   Addresses of your own site (`/docs`, `#part`) stay as they are.
 * - While a keyboard composes a word (Android, Japanese, Chinese, Korean), a value set by the app waits for its end.
 * @tag pm-editor
 * @attr {string} label - Visible label (required for accessibility).
 * @attr {string} name - Form field name.
 * @attr {string} value - Initial HTML.
 * @attr {string} placeholder - Shown while empty.
 * @attr {string} hint - Help text under the editor.
 * @attr {string} error - Custom error message. It stops the form until the person changes the value. One that a script sets while the form is being filled in stops it until the script takes it back.
 * @attr {boolean} required - The form cannot be submitted while the editor is empty.
 * @attr {boolean} disabled - Not editable and not submitted.
 * @attr {boolean} readonly - Not editable, still submitted.
 * @attr {string} toolbar - Tools to show, space-separated, with `|` for a divider: bold italic underline strike h2 h3 bullet number quote code link clear undo redo.
 * @attr {number} maxlength - Longest allowed text, in characters.
 * @fires pm-input - The content changed.
 * @fires pm-change - The content changed and the editor lost focus.
 * @example <pm-editor label="Description" name="description" placeholder="Describe the change…"></pm-editor>
 */
export class PmEditor extends SafeHTMLElement<PmEditorEvents> {
  /**
   * Type only: the events this element fires and their detail.
   * @ignore Not a property: it stays out of custom-elements.json.
   */
  declare readonly $events: PmEditorEvents;
  static formAssociated = true;
  static get observedAttributes() { return ['label', 'name', 'value', 'placeholder', 'hint', 'error', 'required', 'disabled', 'readonly', 'toolbar', 'maxlength']; }
  #internals = this.attachInternals?.();
  #kept = this.#internals && keptState(this, this.#internals);
  #appError = fieldError(this, () => this.getAttribute('error'));
  #id = nextId('ed');
  /** What it is made of, from the moment it is in the page. */
  #ui: Parts | undefined;
  get #area() { return this.#ui?.area; }
  /** Last selection inside the editor, as plain positions (a live Range would follow later selection changes). */
  #saved: Points | undefined;
  #initial = '';
  /** The area when the value was read last. */
  #content: Content = { html: '', value: '' };
  #lastChange = '';
  /** The value the app heard of last. */
  #told = '';
  #touched = false;
  #built = false;
  /** Its first text is in. Before that nothing in it is selected, and asking has the browser lay the page out. */
  #ready = false;
  /**
   * Undo: the document after each change. The browser's own undo puts nodes back where they were, so it only knows
   * documents that nobody but the browser changes; here lists, pastes and values from the app are written, too.
   */
  #steps: Step[] = [];
  #now = 0;
  /** What made the last step, and when. */
  #last = { kind: '', time: 0 };
  /** The selection before the change that is being made. */
  #before: Places | null = null;
  /** A keyboard is composing a word: Japanese, Chinese, Korean, an accent, and every word on an Android phone. */
  #composing = false;
  /** A value the app set meanwhile, and the one it was set over. */
  #waiting: { value: string; over: string } | undefined;
  /** The editor itself runs commands or moves the focus: the events of it are no person's. */
  #busy = false;
  /** Text of this editor is being dragged. */
  #dragging = false;

  /** The content as sanitised HTML (empty string when there is no text). */
  get value(): string {
    if (!this.#area) return this.getAttribute('value') ?? '';
    const html = this.#area.innerHTML;
    if (html !== this.#content.html) this.#content = { html, value: this.#isEmpty() ? '' : savedFormOf(this.#area) };
    return this.#content.value;
  }
  set value(v: string) {
    const given = givenText(v);
    if (!this.#area) { this.setAttribute('value', given); return; }
    const now = this.value;
    this.#waiting = undefined;
    if (now === given) return;
    const clean = sanitizeRichText(given);
    if (now === clean) return;
    // A word that is still being composed is not taken apart: the value waits for its end. An empty one ends it.
    if (this.#composing && clean) { this.#waiting = { value: clean, over: now }; return; }
    this.#load(clean);
  }
  /** The content as plain text. */
  get text(): string { return (this.#area?.innerText ?? '').replace(/\u00a0/g, ' ').trim(); }
  /** @ignore */
  formAssociatedCallback(form: HTMLFormElement | null) { askQuietly(form); }
  get form() { return this.#internals?.form ?? null; }
  get validity() { return this.#internals?.validity; }
  checkValidity() { return quietly(() => this.#internals?.checkValidity() ?? true); }
  reportValidity() { this.#touched = true; this.#validate(); return this.#internals?.reportValidity() ?? true; }
  /** Check the content and show the error state now (as after leaving the field), without the browser's popup. */
  validate() { this.#touched = true; this.#validate(); return this.checkValidity(); }
  override focus(options?: FocusOptions) { this.#area?.focus(options); }

  #unwatch?: VoidFunction;
  connectedCallback() {
    this.#unwatch = watchLanguage(this, () => this.#localize());
    document.addEventListener('selectionchange', this.#onSelection);
    if (this.#built) { this.#localize(); return; }
    this.#built = true;
    this.#appError.set(true);
    // A copy of an editor (cloneNode, a page stored as HTML) brings its label and tools along: only its text is content.
    this.#initial = this.getAttribute('value') ?? (this.querySelector('.pm-editor-area') ?? this).innerHTML;
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, attrs: Record<string, string> = {}) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      return n;
    };
    const field = el('div', 'pm-field');
    const label = el('span', 'pm-label', { id: `${this.#id}-l` });
    const box = el('div', 'pm-editor-box');
    const bar = el('div', 'pm-editor-toolbar', { role: 'toolbar', 'aria-controls': `${this.#id}-a` });
    const linkRow = el('div', 'pm-editor-link', { hidden: '' });
    // An empty `form` keeps a control out of the form around it: the app neither sends nor checks the editor's own ones.
    const url = el('input', 'pm-input', { type: 'text', inputmode: 'url', autocapitalize: 'none', spellcheck: 'false', form: '', 'data-size': 'sm', placeholder: 'https://', 'aria-describedby': `${this.#id}-u` });
    const apply = el('button', 'pm-button', { type: 'button', form: '', 'data-size': 'sm' });
    const remove = el('button', 'pm-button', { type: 'button', form: '', 'data-size': 'sm', 'data-variant': 'ghost', 'data-tone': 'neutral' });
    const refusal = el('span', 'pm-error', { id: `${this.#id}-u`, role: 'alert', hidden: '' });
    linkRow.append(url, apply, remove, refusal);
    const area = el('div', 'pm-editor-area', { id: `${this.#id}-a`, role: 'textbox', 'aria-multiline': 'true', 'aria-labelledby': `${this.#id}-l`, contenteditable: 'true', spellcheck: 'true' });
    const hint = el('span', 'pm-hint', { id: `${this.#id}-h` });
    const error = el('span', 'pm-error', { id: `${this.#id}-e`, hidden: '' });
    box.append(bar, linkRow, area);
    field.append(label, box, hint, error);
    this.#ui = { label, box, bar, linkRow, url, refusal, area, hint, error };
    inPlaceOfChildren(this, field);

    bar.addEventListener('click', (e) => { const b = closestTarget<HTMLButtonElement>(e, 'button[data-tool]'); if (b && !b.disabled) this.#run(toolOf(b)); });
    bar.addEventListener('keydown', this.#onBarKey);
    // Keep the text selection when a toolbar button is pressed with the pointer.
    bar.addEventListener('pointerdown', (e) => { if (closestTarget(e, 'button')) e.preventDefault(); });
    // One setting for the whole page, so each editor asks for it as the keyboard comes to its text.
    area.addEventListener('focus', () => { try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch { /* older browsers keep div */ } });
    area.addEventListener('beforeinput', this.#onBeforeInput);
    area.addEventListener('input', this.#onInput);
    area.addEventListener('compositionstart', () => { this.#before = this.#places(); this.#composing = true; });
    area.addEventListener('compositionend', this.#onComposed);
    area.addEventListener('blur', this.#onBlur);
    area.addEventListener('paste', this.#onPaste);
    area.addEventListener('dragstart', () => { this.#dragging = true; });
    area.addEventListener('dragend', () => { this.#dragging = false; });
    area.addEventListener('drop', this.#onDrop);
    area.addEventListener('keydown', this.#onKey);
    hearRefusal(this, () => { this.#touched = true; this.#validate(); });
    apply.addEventListener('click', () => this.#applyLink(url.value));
    remove.addEventListener('click', () => this.#applyLink(''));
    url.addEventListener('keydown', (e) => {
      if (composing(e) || (e.key !== 'Enter' && e.key !== 'Escape')) return;
      e.preventDefault();
      if (e.key === 'Enter') this.#applyLink(url.value); else this.#closeLink();
    });
    this.#render();
    // A value written before the element was defined is still a property of its own here; the base class hands it to
    // the setter in a microtask. WebKit runs that microtask inside the parser that cleans the content, so the setter's
    // text was written over with the empty start. Start from that value instead (the setter then writes the same).
    const early = Object.getOwnPropertyDescriptor(this, 'value');
    this.#load(sanitizeRichText(early ? `${early.value ?? ''}` : this.#initial));
    this.#ready = true;
  }
  disconnectedCallback() {
    this.#unwatch?.();
    document.removeEventListener('selectionchange', this.#onSelection);
    // Taken out of the page, or moved in it: the keyboard has let go of the text.
    if (this.#composing) this.#onComposed();
  }
  attributeChangedCallback(name: string, _old: string | null, value: string | null) {
    if (!this.#built) return;
    if (name === 'value') { this.value = value ?? ''; return; }
    if (name === 'error') this.#appError.set(false);
    if (name === 'name' || name === 'disabled') this.#sync();
    this.#render();
    this.#validate();
  }
  formResetCallback() { if (this.#area) { this.#appError.reset(); this.#touched = false; this.#load(sanitizeRichText(this.#initial)); } }
  formStateRestoreCallback(state: string, reason?: string) { const text = this.#kept?.read(state, reason); if (text !== undefined) { this.value = text; if (this.#appError.end()) this.#validate(); } }
  formDisabledCallback(d: boolean) { this.toggleAttribute('data-form-disabled', d); this.#render(); }

  /** Disabled by its own attribute or by a fieldset around it. */
  get #off() { return this.disabled || this.hasAttribute('data-form-disabled'); }
  get #locked() { return this.#off || this.hasAttribute('readonly'); }
  /** Asked several times for each letter: `textContent` needs no layout, as `innerText` does. */
  #isEmpty() { return !this.#area?.textContent?.trim() && !this.#area?.querySelector('li, pre, blockquote'); }
  #notify(name: keyof PmEditorEvents) { if (this.#appError.event(name)) this.#validate(); this.dispatchEvent(new CustomEvent<PmEditorEvents[typeof name]>(name, { detail: { value: this.value, text: this.text }, bubbles: true, composed: true })); }

  #localize() {
    if (!this.#ui) return;
    const { label: name, bar, linkRow, url } = this.#ui;
    const label = this.getAttribute('label') ?? translate(this, 'Text');
    name.textContent = label;
    bar.setAttribute('aria-label', translate(this, '{label}: formatting', { label }));
    bar.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((button) => {
      const tool = toolOf(button);
      if (!tool) return;
      button.title = translate(this, tool.label);
      button.setAttribute('aria-label', button.title);
    });
    url.setAttribute('aria-label', translate(this, 'Link address'));
    linkRow.querySelectorAll('button').forEach((button, i) => { button.textContent = translate(this, i ? 'Remove link' : 'Apply'); });
    this.#validate();
  }
  #render() {
    // A form may tell the editor it is disabled before the editor is in the page (Firefox does): nothing to draw yet.
    if (!this.#ui) return;
    const { label, box, bar, area, hint: help } = this.#ui;
    label.toggleAttribute('data-required', this.hasAttribute('required'));
    const locked = this.#locked;
    if (locked) this.#finish();
    area.setAttribute('contenteditable', locked ? 'false' : 'true');
    area.tabIndex = this.#off ? -1 : 0;
    area.setAttribute('data-placeholder', this.getAttribute('placeholder') ?? '');
    if (this.hasAttribute('required')) area.setAttribute('aria-required', 'true'); else area.removeAttribute('aria-required');
    if (this.hasAttribute('readonly')) area.setAttribute('aria-readonly', 'true'); else area.removeAttribute('aria-readonly');
    box.toggleAttribute('data-disabled', this.#off);
    box.toggleAttribute('data-readonly', this.hasAttribute('readonly'));
    const hint = this.getAttribute('hint');
    help.textContent = hint ?? '';
    help.hidden = !hint;
    // Toolbar: one tab stop; arrow keys move between the buttons.
    const spec = (this.getAttribute('toolbar') ?? DEFAULT_TOOLBAR).split(/\s+/).filter(Boolean);
    const nodes: HTMLElement[] = [];
    let first = true;
    for (const id of spec) {
      if (id === '|') { const sep = document.createElement('span'); sep.className = 'pm-editor-sep'; sep.setAttribute('role', 'separator'); nodes.push(sep); continue; }
      const tool = TOOLS[id];
      if (!tool) continue;
      const b = document.createElement('button');
      b.type = 'button'; b.dataset['tool'] = id;
      b.setAttribute('form', '');
      // The icon is decorative: the button's name is its label.
      b.append(svg(tool.icon));
      if (!ONCE.includes(id)) b.setAttribute('aria-pressed', 'false');
      b.disabled = locked;
      b.tabIndex = first ? 0 : -1;
      first = false;
      nodes.push(b);
    }
    bar.replaceChildren(...nodes);
    bar.hidden = !nodes.length;
    this.#localize();
    this.#states();
  }
  /** After every change: placeholder, form value, validity. */
  #sync() {
    this.#area?.toggleAttribute('data-empty', this.#isEmpty());
    const { value } = this;
    this.#kept?.write(this.disabled || !this.getAttribute('name') ? null : value, value);
    this.#validate();
    this.#states();
  }
  #validate() {
    if (!this.#ui) return;
    const { box, area, hint, error } = this.#ui;
    const stops = this.#appError.stops();
    const max = Number(this.getAttribute('maxlength')) || 0;
    const problem = stops || (this.hasAttribute('required') && this.#isEmpty() && !this.disabled ? translate(this, 'Please fill in this field.') : max && this.text.length > max ? translate(this, 'Please shorten this text to {max} characters or fewer (now {n}).', { max, n: this.text.length }) : '');
    if (!this.#internals) return;
    if (problem) this.#internals.setValidity(stops ? { customError: true } : this.#isEmpty() ? { valueMissing: true } : { tooLong: true }, problem, area);
    else this.#internals.setValidity({});
    const shown = this.#appError.shown(this.#touched && problem);
    error.textContent = shown;
    error.hidden = !shown;
    if (shown) error.setAttribute('role', 'alert'); else error.removeAttribute('role');
    box.toggleAttribute('data-invalid', !!shown);
    if (shown) area.setAttribute('aria-invalid', 'true'); else area.removeAttribute('aria-invalid');
    const described = [this.getAttribute('hint') ? hint.id : '', shown ? error.id : ''].filter(Boolean).join(' ');
    if (described) area.setAttribute('aria-describedby', described); else area.removeAttribute('aria-describedby');
  }
  #inArea(node: Node | null | undefined) { return !!node && !!this.#area?.contains(node); }
  get #focused() { const root = this.getRootNode(); return 'activeElement' in root && root.activeElement === this.#area; }
  /** Remember the selection while it is inside the editor. Formatting commands move it without an event, so this is also called directly. */
  #save(): Points | undefined {
    const at = this.#ready && this.#area ? selectionIn(this.#area) : undefined;
    if (at) this.#saved = at;
    return at;
  }
  /** Where in the text the selection is, or was last. */
  #places(): Places | null {
    this.#save();
    const at = this.#saved;
    const area = this.#area;
    return area && at && this.#inArea(at.anchor) && this.#inArea(at.focus) ? placesOf(area, at) : null;
  }
  /** Select these places. Outside the text they wait for its focus: a selection set now would take the focus along (Chrome). */
  #select(places: Places | null) {
    const area = this.#area;
    if (!places || !area) return;
    this.#saved = pointsAt(area, places);
    if (this.#focused) this.#restore();
  }
  #onSelection = () => { if (this.#save()) this.#states(); };
  /** The nearest of these elements around the caret, inside the editor. */
  #around(kinds: string) {
    const at = this.#save(), area = this.#area;
    return at && area ? closest(area, at.anchor, kinds) : null;
  }
  #blockTag() { return this.#around('h2, h3, blockquote, pre, p, li')?.localName; }
  /** Pressed state of the toolbar buttons for the current selection. */
  #states() {
    if (!this.#ui) return;
    const inside = this.#save();
    const block = this.#blockTag();
    for (const b of this.#ui.bar.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')) {
      const tool = toolOf(b);
      let on = false;
      if (inside && tool) {
        if (tool.block) on = block === tool.block;
        else if (tool === TOOLS['link']) on = !!this.#around('a');
        else { try { on = document.queryCommandState(tool.command); } catch { on = false; } }
      }
      b.setAttribute('aria-pressed', String(on));
    }
  }
  #restore() {
    const area = this.#area;
    if (!area) return;
    area.focus({ preventScroll: true });
    const s = this.#saved;
    if (!s || !this.#inArea(s.anchor) || !this.#inArea(s.focus)) return;
    const now = selectionIn(area);
    // Selecting the same again would switch off the bold that was switched on for the next letter.
    if (now?.anchor === s.anchor && now.anchorOffset === s.anchorOffset && now.focus === s.focus && now.focusOffset === s.focusOffset) return;
    const len = (n: Node) => (n.nodeType === Node.TEXT_NODE ? (n.textContent ?? '').length : n.childNodes.length);
    try { document.getSelection()?.setBaseAndExtent(s.anchor, Math.min(s.anchorOffset, len(s.anchor)), s.focus, Math.min(s.focusOffset, len(s.focus))); } catch { /* nodes changed: keep the caret where focus put it */ }
  }

  /** Write the area anew. A drag of its text ends with that: the `dragend` of nodes that are gone reaches nobody. */
  #write(area: HTMLElement, html: string) {
    this.#dragging = false;
    area.innerHTML = trustedHtml(html);
  }
  /** Show a whole document: the first one, one the app set, or the one a reset brings back. Undo starts anew with it. */
  #load(source: string) {
    const area = this.#area;
    if (!area) return;
    this.#finish();
    const at = this.#places();
    const was = textOf(area);
    this.#write(area, savedForm(source));
    const is = textOf(area);
    if (at) this.#select([carry(at[0], was, is), carry(at[1], was, is)]);
    // Only opened, a document stays as it was stored: the form sends that until a person changes it.
    this.#content = { html: area.innerHTML, value: this.#isEmpty() ? '' : source };
    this.#steps = [{ ...this.#content, before: null, after: null }];
    this.#now = 0;
    this.#sync();
    this.#lastChange = this.#told = this.value;
  }
  /** After a change: bring the area into the form that is saved, so that one sees what is sent, and remember it for undo. */
  #changed(kind = '') {
    const area = this.#area;
    if (!area) return;
    const after = this.#places();
    let shown = area.innerHTML;
    const html = savedFormOf(area);
    // Where the selection cannot be read (a shadow root in an older browser) the area stays as it is, and the caret with it.
    if (html !== shown && (after || !this.#focused)) { this.#write(area, html); shown = area.innerHTML; this.#select(after); }
    const step = this.#steps[this.#now];
    if (shown !== step?.html) {
      const time = Date.now();
      const same = this.#before?.join() === step?.after?.join();
      const joins = !!kind && kind === this.#last.kind && time - this.#last.time < PAUSE && same;
      this.#last = { kind, time };
      this.#content = { html: shown, value: this.#isEmpty() ? '' : html };
      this.#steps.splice(joins ? this.#now : this.#now + 1, STEPS, { ...this.#content, before: joins && step ? step.before : this.#before, after });
      if (this.#steps.length > STEPS) this.#steps.shift();
      this.#now = this.#steps.length - 1;
    }
    this.#tell();
  }
  #tell() {
    this.#touched = true;
    this.#sync();
    if (this.value === this.#told) return;
    this.#told = this.value;
    this.#notify('pm-input');
  }
  /** Undo (-1) or redo (1). */
  #step(by: -1 | 1) {
    const from = this.#steps[this.#now], to = this.#steps[this.#now + by];
    const area = this.#area;
    if (!from || !to || !area || this.#locked) return;
    this.#now += by;
    this.#last.kind = '';
    this.#write(area, to.html);
    this.#content = to;
    this.#select(by < 0 ? from.before : to.after);
    this.#tell();
  }
  /** A change the editor makes itself: one step of undo and one `pm-input`, however many commands it takes. */
  #change(edit: VoidFunction) {
    this.#before = this.#places();
    this.#busy = true;
    try { edit(); } catch { /* command not supported in this browser */ }
    this.#busy = false;
    this.#changed();
  }
  /** End the word that is being composed, as a click elsewhere does: the keyboard would write it again into the changed text. */
  #finish() {
    if (!this.#composing) return;
    this.#busy = true;
    this.#area?.blur();
    this.#area?.focus({ preventScroll: true });
    this.#busy = false;
  }
  #onBeforeInput = (e: InputEvent) => {
    const by = HISTORY[e.inputType];
    // From a menu or a gesture. The browser has only its own changes in its history.
    if (by && e.cancelable) { e.preventDefault(); this.#step(by); }
    // Dragged text is deleted first and then inserted: one change.
    else if (!this.#composing && !this.#busy && e.inputType !== 'insertFromDrop') this.#before = this.#places();
  };
  #onInput = (e: Event) => {
    if (this.#busy) return;
    const kind = e instanceof InputEvent ? e.inputType : '';
    const by = HISTORY[kind];
    if (by) this.#step(by);
    // The nodes of the text belong to the keyboard now.
    else if (this.#composing) this.#tell();
    // Moved text is deleted, inserted and selected: the browser still needs its nodes.
    else if (/ByDrag|FromDrop/.test(kind)) setTimeout(() => this.#changed());
    else this.#changed(kind);
  };
  #onComposed = () => {
    this.#composing = false;
    const waiting = this.#waiting;
    this.#waiting = undefined;
    // What was typed since then counts, as in a text field: the app heard of it.
    if (waiting && waiting.over === this.value) this.#load(waiting.value);
    else this.#changed('insertText');
  };
  #onBlur = () => {
    if (this.#composing) this.#onComposed();
    if (this.#busy || this.value === this.#lastChange) return;
    this.#lastChange = this.value;
    this.#notify('pm-change');
  };

  #run(tool: Tool | undefined) {
    const area = this.#area;
    if (!tool || !area || this.#locked) return;
    if (tool === TOOLS['link']) { this.#openLink(); return; }
    this.#finish();
    // The event for the last move of the selection may still be on its way.
    this.#save();
    this.#restore();
    const by = HISTORY[tool.command];
    if (by) { this.#step(by); return; }
    if (!tool.block && !tool.list) this.#leaveLink();
    // Block tools toggle: pressing "Heading" on a heading turns it back into a paragraph.
    const value = tool.block && this.#blockTag() === tool.block ? 'p' : tool.block;
    this.#change(() => {
      const at = this.#before;
      // Lists are written here: browsers put them into the paragraph, lose the caret or leave text without one.
      if (at && (tool.list || tool.block)) { setList(area, Math.min(...at), Math.max(...at), tool.list); this.#select(at); }
      if (!at || !tool.list) document.execCommand(tool.command, false, value);
      // Safari turns a selection made from right to left around.
      if (tool.block) this.#select(at);
    });
  }
  #openLink() {
    if (!this.#ui) return;
    const { linkRow, url } = this.#ui;
    this.#finish();
    this.#save();
    url.value = this.#around('a')?.getAttribute('href') ?? '';
    this.#refuse(false);
    linkRow.hidden = false;
    url.focus();
    url.select();
  }
  #closeLink() { if (this.#ui) this.#ui.linkRow.hidden = true; this.#restore(); }
  /** Say in the link box that its text is no address, or take that back. */
  #refuse(bad: boolean) {
    if (!this.#ui) return;
    const { url, refusal } = this.#ui;
    refusal.textContent = bad ? translate(this, 'Use an https:// address.') : '';
    refusal.hidden = !bad;
    url.setAttribute('aria-invalid', `${bad}`);
    if (bad) url.focus();
  }
  #applyLink(typed: string) {
    const href = linkAddress(typed);
    if (typed.trim() && !href) { this.#refuse(true); return; }
    this.#closeLink();
    const at = this.#save();
    const caret = !at || isCaret(at);
    const link = caret && this.#around('a');
    if (href && caret && !link) this.#insert(`<a href="${escapeHtml(href)}">${escapeHtml(href.replace(/^mailto:/i, ''))}</a>`);
    else this.#change(() => {
      // With only a caret in a link the browsers change nothing, or write the address into its text.
      if (link && href) link.setAttribute('href', href);
      else if (link) { link.replaceWith(...link.childNodes); this.#select(this.#before); }
      else document.execCommand(href ? 'createLink' : 'unlink', false, href);
    });
  }

  /** Put a caret at the end of a link after it, where the other browsers write on: Firefox puts bold letters into the link. */
  #leaveLink() {
    const link = this.#around('a'), at = this.#saved;
    if (!link || !at || !isCaret(at)) return;
    const rest = document.createRange();
    rest.setStart(at.anchor, at.anchorOffset);
    rest.setEndAfter(link);
    if (rest.toString()) return;
    // Firefox needs a text to write in: without one it takes the link again.
    const next = new Text();
    link.after(next);
    document.getSelection()?.collapse(next, 0);
  }

  /** Put HTML at the selection. Without any, as from a picture or a file, the selected text stays. */
  #insert(html: string) {
    if (!html) return;
    this.#change(() => {
      const line = this.#area && this.#saved && lineHolder(this.#area, this.#saved.anchor);
      document.execCommand('insertHTML', false, trustedHtml(html));
      // The line is not empty any more. Safari keeps its <br> in it, Firefox a line of it.
      line?.remove();
      // Firefox would write on inside a link that was inserted last.
      document.getSelection()?.collapseToEnd();
    });
  }
  #onPaste = (e: ClipboardEvent) => {
    if (this.#locked || !e.clipboardData) return;
    e.preventDefault();
    this.#insert(contentOf(e.clipboardData));
  };
  #onDrop = (e: DragEvent) => {
    // The browser moves the editor's own text. All other content comes in as with a paste, at the point of the drop.
    const own = this.#dragging;
    this.#dragging = false;
    if (own || this.#locked || !e.dataTransfer || !this.#area) return;
    e.preventDefault();
    const at = pointUnder(this.#area, e.clientX, e.clientY);
    if (this.#inArea(at?.anchor)) this.#saved = at;
    this.#restore();
    this.#insert(contentOf(e.dataTransfer));
  };
  #onKey = (e: KeyboardEvent) => {
    // The key chooses a word in the list of the keyboard.
    if (composing(e)) return;
    const key = (e.ctrlKey || e.metaKey) && !e.altKey ? shortcutKey(e) : '';
    if (key === 'k') { e.preventDefault(); if (!this.#locked) this.#openLink(); }
    else if (key === 'z' || key === 'y') { e.preventDefault(); this.#step(key === 'y' || e.shiftKey ? 1 : -1); }
    // Bold, italic and underline are handled here: not every browser has these shortcuts in editable text.
    else if (!e.shiftKey && SHORTCUTS[key]) { e.preventDefault(); this.#run(TOOLS[SHORTCUTS[key]]); }
    // Alt+F10 moves to the toolbar, as in other editors.
    else if (e.altKey && e.key === 'F10') { e.preventDefault(); this.#ui?.bar.querySelector<HTMLElement>('button[tabindex="0"]')?.focus(); }
  };
  #onBarKey = (e: KeyboardEvent) => {
    const buttons = [...this.#ui?.bar.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []];
    const at = focused();
    const i = buttons.findIndex((b) => b === at);
    if (i < 0) return;
    const rtl = getComputedStyle(this).direction === 'rtl';
    const to = e.key === 'ArrowRight' ? i + (rtl ? -1 : 1) : e.key === 'ArrowLeft' ? i + (rtl ? 1 : -1) : e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : null;
    if (to === null) { if (e.key === 'Escape') { e.preventDefault(); this.#restore(); } return; }
    e.preventDefault();
    const next = buttons[(to + buttons.length) % buttons.length];
    for (const b of buttons) b.tabIndex = b === next ? 0 : -1;
    next?.focus();
  };
}

const EDITOR_ATTRS = { label: String, placeholder: String, hint: String, error: String, required: Boolean, readonly: Boolean, disabled: Boolean, toolbar: String, maxlength: Number, name: String } as const;
export interface PmEditor extends AttributeProps<typeof EDITOR_ATTRS>, ContextProps {}
attributeProperties(PmEditor, EDITOR_ATTRS);
contextAttributes(PmEditor);
ownClass(PmEditor, 'pm-editor');
writesChildren(PmEditor);
defineElement('pm-editor', PmEditor, [], [fieldCss, inputCss, buttonCss, editorCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-editor': PmEditor;
  }
}
