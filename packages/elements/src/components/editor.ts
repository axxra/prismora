import { safeUrl } from '../safe-url';
import { type MessageKey, msg as translate } from '../messages';
import { watchLanguage } from '../watch-ancestors';
import { svg } from '../block-editor/icons';
import { nextId, SafeHTMLElement, defineElement, contextAttributes, type ContextProps } from '../light-element';
import editorCss from '../styles/editor';
import fieldCss from '../styles/field';
import inputCss from '../styles/input';
import buttonCss from '../styles/button';
import { attributeProperties, type AttributeProps } from '../attribute-properties';

const ALLOWED = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'H2', 'H3', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'CODE', 'PRE', 'A']);
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'NOSCRIPT', 'SVG', 'MATH', 'HEAD', 'TITLE', 'META', 'LINK']);

/**
 * Reduce HTML to the editor's small set of formatting tags. Everything else is unwrapped (its text is kept),
 * dangerous elements are removed with their content, and every attribute is dropped except safe link targets.
 */
export function sanitizeRichText(input: string): string {
  const doc = new DOMParser().parseFromString(`<body>${input}</body>`, 'text/html');
  const clean = (node: Node, out: Node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) { out.appendChild(document.createTextNode(child.textContent ?? '')); continue; }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const el = child as Element;
      const tag = el.tagName.toUpperCase();
      if (DROP.has(tag)) continue;
      // Common equivalents from other editors and browsers.
      const name = tag === 'DIV' ? 'P' : tag === 'H1' ? 'H2' : /^H[4-6]$/.test(tag) ? 'H3' : tag === 'STRIKE' || tag === 'DEL' ? 'S' : tag;
      if (!ALLOWED.has(name)) { clean(el, out); continue; }
      const copy = document.createElement(name.toLowerCase());
      if (name === 'A') {
        const href = (el.getAttribute('href') ?? '').trim();
        if (!safeUrl(href)) { clean(el, out); continue; }
        copy.setAttribute('href', href);
        if (/^https?:/i.test(href)) copy.setAttribute('rel', 'noopener noreferrer');
      }
      clean(el, copy);
      out.appendChild(copy);
    }
  };
  const box = document.createElement('div');
  clean(doc.body, box);
  return box.innerHTML;
}

type Tool = { id: string; label: MessageKey; icon: string; command: string; value?: string | undefined; state?: string; block?: string | undefined };
const TOOLS: Record<string, Tool> = {
  bold: { id: 'bold', label: 'Bold', icon: 'bold', command: 'bold', state: 'bold' },
  italic: { id: 'italic', label: 'Italic', icon: 'italic', command: 'italic', state: 'italic' },
  underline: { id: 'underline', label: 'Underline', icon: 'underline', command: 'underline', state: 'underline' },
  strike: { id: 'strike', label: 'Strikethrough', icon: 'strikethrough', command: 'strikeThrough', state: 'strikeThrough' },
  h2: { id: 'h2', label: 'Heading', icon: 'heading2', command: 'formatBlock', value: 'h2', block: 'h2' },
  h3: { id: 'h3', label: 'Subheading', icon: 'heading3', command: 'formatBlock', value: 'h3', block: 'h3' },
  bullet: { id: 'bullet', label: 'Bulleted list', icon: 'list', command: 'insertUnorderedList', state: 'insertUnorderedList' },
  number: { id: 'number', label: 'Numbered list', icon: 'listOrdered', command: 'insertOrderedList', state: 'insertOrderedList' },
  quote: { id: 'quote', label: 'Quote', icon: 'quote', command: 'formatBlock', value: 'blockquote', block: 'blockquote' },
  code: { id: 'code', label: 'Code block', icon: 'squareCode', command: 'formatBlock', value: 'pre', block: 'pre' },
  link: { id: 'link', label: 'Link', icon: 'link', command: 'link' },
  clear: { id: 'clear', label: 'Clear formatting', icon: 'removeFormatting', command: 'removeFormat' },
  undo: { id: 'undo', label: 'Undo', icon: 'undo2', command: 'undo' },
  redo: { id: 'redo', label: 'Redo', icon: 'redo2', command: 'redo' },
};
const SHORTCUTS: Record<string, string> = { b: 'bold', i: 'italic', u: 'underline' };
const DEFAULT_TOOLBAR = 'bold italic underline | h2 h3 | bullet number quote | link clear | undo redo';

export interface PmEditorEvents {
  'pm-input': { value: string; text: string };
  'pm-change': { value: string; text: string };
}

/**
 * Rich-text editor for short formatted content: comments, descriptions, notes. Form-associated; submits clean HTML.
 *
 * Supports bold, italic, underline, headings, lists, quotes, code and links, with the usual keyboard shortcuts.
 * Pasted and assigned content is reduced to those tags, so the value never contains scripts, styles or unknown
 * markup. Sanitise again on the server before storing or showing it: the browser is not a trust boundary.
 * @tag pm-editor
 * @attr {string} label - Visible label (required for accessibility).
 * @attr {string} name - Form field name.
 * @attr {string} value - Initial HTML.
 * @attr {string} placeholder - Shown while empty.
 * @attr {string} hint - Help text under the editor.
 * @attr {string} error - Custom error message. Setting it marks the field invalid.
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
  #id = nextId('ed');
  #area?: HTMLElement | undefined;
  #box?: HTMLElement | undefined;
  #bar?: HTMLElement | undefined;
  #linkRow?: HTMLElement | undefined;
  #label?: HTMLElement | undefined;
  #hint?: HTMLElement | undefined;
  #error?: HTMLElement | undefined;
  /** Last selection inside the editor, as plain positions (a live Range would follow later selection changes). */
  #saved: { anchor: Node; anchorOffset: number; focus: Node; focusOffset: number } | null = null;
  #initial = '';
  #lastChange = '';
  #touched = false;
  #built = false;

  /** The content as sanitised HTML (empty string when there is no text). */
  get value(): string { return this.#area && !this.#isEmpty() ? sanitizeRichText(this.#area.innerHTML) : this.#built ? '' : this.getAttribute('value') ?? ''; }
  set value(v: string) {
    if (!this.#area) { this.setAttribute('value', v ?? ''); return; }
    if (this.value === v) return;
    this.#area.innerHTML = sanitizeRichText(v ?? '');
    this.#sync();
  }
  /** The content as plain text. */
  get text(): string { return (this.#area?.innerText ?? '').replace(/ /g, ' ').trim(); }
  get disabled(): boolean { return this.hasAttribute('disabled'); }
  set disabled(v: boolean) { this.toggleAttribute('disabled', !!v); }
  get form() { return this.#internals?.form ?? null; }
  get validity() { return this.#internals?.validity; }
  checkValidity() { return this.#internals?.checkValidity() ?? true; }
  reportValidity() { this.#touched = true; this.#validate(); return this.#internals?.reportValidity() ?? true; }
  override focus(options?: FocusOptions) { this.#area?.focus(options); }

  #unwatch?: VoidFunction;
  connectedCallback() {
    this.#unwatch = watchLanguage(this, () => this.#localize());
    document.addEventListener('selectionchange', this.#onSelection);
    if (this.#built) { this.#localize(); return; }
    this.#built = true;
    this.classList.add('pm-editor');
    this.#initial = this.getAttribute('value') ?? this.innerHTML;
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, attrs: Record<string, string> = {}) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      return n;
    };
    const field = el('div', 'pm-field');
    this.#label = el('span', 'pm-label', { id: `${this.#id}-l` });
    this.#box = el('div', 'pm-editor-box');
    this.#bar = el('div', 'pm-editor-toolbar', { role: 'toolbar', 'aria-controls': `${this.#id}-a` });
    this.#linkRow = el('div', 'pm-editor-link', { hidden: '' });
    const url = el('input', 'pm-input', { type: 'url', 'data-size': 'sm', placeholder: 'https://' });
    const apply = el('button', 'pm-button', { type: 'button', 'data-size': 'sm' });
    const remove = el('button', 'pm-button', { type: 'button', 'data-size': 'sm', 'data-variant': 'ghost', 'data-tone': 'neutral' });
    this.#linkRow.append(url, apply, remove);
    this.#area = el('div', 'pm-editor-area', { id: `${this.#id}-a`, role: 'textbox', 'aria-multiline': 'true', 'aria-labelledby': `${this.#id}-l`, contenteditable: 'true', spellcheck: 'true' });
    this.#hint = el('span', 'pm-hint', { id: `${this.#id}-h` });
    this.#error = el('span', 'pm-error', { id: `${this.#id}-e`, hidden: '' });
    this.#box.append(this.#bar, this.#linkRow, this.#area);
    field.append(this.#label, this.#box, this.#hint, this.#error);
    this.replaceChildren(field);
    // A value written before the element was defined is still a property of its own here; the base class hands it to
    // the setter in a microtask. WebKit runs that microtask inside the parser that cleans the content, so the setter's
    // text was written over with the empty start. Start from that value instead (the setter then writes the same).
    const early = Object.getOwnPropertyDescriptor(this, 'value');
    this.#area.innerHTML = sanitizeRichText(early ? `${early.value ?? ''}` : this.#initial);
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch { /* not supported: browser default */ }

    this.#bar.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-tool]'); if (b && !b.disabled) this.#run(TOOLS[b.dataset['tool']!]!); });
    this.#bar.addEventListener('keydown', this.#onBarKey);
    // Keep the text selection when a toolbar button is pressed with the pointer.
    this.#bar.addEventListener('pointerdown', (e) => { if ((e.target as HTMLElement).closest('button')) e.preventDefault(); });
    this.#area.addEventListener('input', () => {
      // Text typed into an empty editor has no block around it yet: make it a paragraph, like every later line.
      const first = this.#area!.firstChild;
      if (first && first.nodeType === Node.TEXT_NODE && first.textContent?.trim()) { try { document.execCommand('formatBlock', false, 'p'); } catch { /* keep the bare text */ } }
      this.#touched = true; this.#sync(); this.#notify('pm-input');
    });
    this.#area.addEventListener('blur', () => { this.#touched = true; this.#validate(); if (this.value !== this.#lastChange) { this.#lastChange = this.value; this.#notify('pm-change'); } });
    this.#area.addEventListener('paste', this.#onPaste);
    this.#area.addEventListener('keydown', this.#onKey);
    this.addEventListener('invalid', () => { this.#touched = true; this.#validate(); });
    apply.addEventListener('click', () => this.#applyLink(url.value));
    remove.addEventListener('click', () => this.#applyLink(''));
    url.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.#applyLink(url.value); } else if (e.key === 'Escape') { e.preventDefault(); this.#closeLink(); } });
    this.#render();
    this.#lastChange = this.value;
    this.#sync();
  }
  disconnectedCallback() { this.#unwatch?.(); document.removeEventListener('selectionchange', this.#onSelection); }
  attributeChangedCallback(name: string, _old: string | null, value: string | null) {
    if (!this.#built) return;
    if (name === 'value') { this.value = value ?? ''; return; }
    if (name === 'name' || name === 'disabled') this.#sync();
    this.#render();
    this.#validate();
  }
  formResetCallback() { if (this.#area) { this.#area.innerHTML = sanitizeRichText(this.#initial); this.#touched = false; this.#sync(); } }
  formDisabledCallback(d: boolean) { this.toggleAttribute('data-form-disabled', d); this.#render(); }

  /** Disabled by its own attribute or by a fieldset around it. */
  get #off() { return this.disabled || this.hasAttribute('data-form-disabled'); }
  get #locked() { return this.#off || this.hasAttribute('readonly'); }
  #isEmpty() { return !this.text && !this.#area?.querySelector('li, pre, blockquote'); }
  #notify(name: keyof PmEditorEvents) { this.dispatchEvent(new CustomEvent<PmEditorEvents[typeof name]>(name, { detail: { value: this.value, text: this.text }, bubbles: true, composed: true })); }

  #localize() {
    const label = this.getAttribute('label') ?? translate(this, 'Text');
    if (this.#label) this.#label.textContent = label;
    this.#bar?.setAttribute('aria-label', translate(this, '{label}: formatting', { label }));
    this.#bar?.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((button) => {
      const tool = TOOLS[button.dataset['tool'] ?? ''];
      if (!tool) return;
      button.title = translate(this, tool.label);
      button.setAttribute('aria-label', button.title);
    });
    this.#linkRow?.querySelector('input')?.setAttribute('aria-label', translate(this, 'Link address'));
    this.#linkRow?.querySelectorAll('button').forEach((button, i) => { button.textContent = translate(this, i ? 'Remove link' : 'Apply'); });
    this.#validate();
  }
  #render() {
    // A form may tell the editor it is disabled before the editor is in the page (Firefox does): nothing to draw yet.
    if (!this.#label) return;
    this.#label!.toggleAttribute('data-required', this.hasAttribute('required'));
    const locked = this.#locked;
    this.#area!.setAttribute('contenteditable', locked ? 'false' : 'true');
    this.#area!.tabIndex = this.#off ? -1 : 0;
    this.#area!.setAttribute('data-placeholder', this.getAttribute('placeholder') ?? '');
    if (this.hasAttribute('required')) this.#area!.setAttribute('aria-required', 'true'); else this.#area!.removeAttribute('aria-required');
    if (this.hasAttribute('readonly')) this.#area!.setAttribute('aria-readonly', 'true'); else this.#area!.removeAttribute('aria-readonly');
    this.#box!.toggleAttribute('data-disabled', this.#off);
    const hint = this.getAttribute('hint');
    this.#hint!.textContent = hint ?? '';
    this.#hint!.hidden = !hint;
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
      // The icon is decorative: the button's name is its label.
      b.innerHTML = svg(tool.icon);
      if (tool.state || tool.block || id === 'link') b.setAttribute('aria-pressed', 'false');
      b.disabled = locked;
      b.tabIndex = first ? 0 : -1;
      first = false;
      nodes.push(b);
    }
    this.#bar!.replaceChildren(...nodes);
    this.#bar!.hidden = !nodes.length;
    this.#localize();
    this.#states();
  }
  /** After every change: placeholder, form value, validity. */
  #sync() {
    this.#area!.toggleAttribute('data-empty', this.#isEmpty());
    const name = this.getAttribute('name');
    this.#internals?.setFormValue(this.disabled || !name ? null : this.value);
    this.#validate();
    this.#states();
  }
  #validate() {
    if (!this.#error) return;
    const custom = this.getAttribute('error');
    const max = Number(this.getAttribute('maxlength')) || 0;
    const problem = custom || (this.hasAttribute('required') && this.#isEmpty() && !this.disabled ? translate(this, 'Please fill in this field.') : max && this.text.length > max ? `Please shorten this text to ${max} characters or fewer (now ${this.text.length}).` : '');
    if (!this.#internals) return;
    if (problem) this.#internals.setValidity(custom ? { customError: true } : this.#isEmpty() ? { valueMissing: true } : { tooLong: true }, problem, this.#area);
    else this.#internals.setValidity({});
    const shown = custom || (this.#touched ? problem : '');
    this.#error!.textContent = shown;
    this.#error!.hidden = !shown;
    if (shown) this.#error!.setAttribute('role', 'alert'); else this.#error!.removeAttribute('role');
    this.#box!.toggleAttribute('data-invalid', !!shown);
    if (shown) this.#area!.setAttribute('aria-invalid', 'true'); else this.#area!.removeAttribute('aria-invalid');
    const described = [this.getAttribute('hint') ? this.#hint!.id : '', shown ? this.#error!.id : ''].filter(Boolean).join(' ');
    if (described) this.#area!.setAttribute('aria-describedby', described); else this.#area!.removeAttribute('aria-describedby');
  }
  #inArea(node: Node | null | undefined) { return !!node && !!this.#area?.contains(node); }
  /** Remember the selection while it is inside the editor. Formatting commands move it without an event, so this is also called directly. */
  #save() {
    const sel = document.getSelection();
    if (!sel?.rangeCount || !sel.anchorNode || !sel.focusNode || !this.#inArea(sel.anchorNode) || !this.#inArea(sel.focusNode)) return false;
    this.#saved = { anchor: sel.anchorNode, anchorOffset: sel.anchorOffset, focus: sel.focusNode, focusOffset: sel.focusOffset };
    return true;
  }
  #onSelection = () => { if (this.#save()) this.#states(); };
  #blockTag(): string {
    let n: Node | null | undefined = document.getSelection()?.anchorNode;
    while (n && n !== this.#area) { if (n instanceof HTMLElement && /^(H2|H3|BLOCKQUOTE|PRE|P|LI)$/.test(n.tagName)) return n.tagName.toLowerCase(); n = n.parentNode; }
    return '';
  }
  #linkAtSelection(): HTMLAnchorElement | null {
    let n: Node | null | undefined = document.getSelection()?.anchorNode;
    while (n && n !== this.#area) { if (n instanceof HTMLAnchorElement) return n; n = n.parentNode; }
    return null;
  }
  /** Pressed state of the toolbar buttons for the current selection. */
  #states() {
    if (!this.#bar) return;
    const inside = this.#inArea(document.getSelection()?.anchorNode);
    const block = inside ? this.#blockTag() : '';
    for (const b of this.#bar.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')) {
      const tool = TOOLS[b.dataset['tool']!]!;
      let on = false;
      if (inside) {
        if (tool.block) on = block === tool.block;
        else if (tool.id === 'link') on = !!this.#linkAtSelection();
        else if (tool.state) { try { on = document.queryCommandState(tool.state); } catch { on = false; } }
      }
      b.setAttribute('aria-pressed', String(on));
    }
  }
  #restore() {
    this.#area!.focus({ preventScroll: true });
    const s = this.#saved;
    if (!s || !this.#inArea(s.anchor) || !this.#inArea(s.focus)) return;
    const len = (n: Node) => (n.nodeType === Node.TEXT_NODE ? (n.textContent ?? '').length : n.childNodes.length);
    try { document.getSelection()?.setBaseAndExtent(s.anchor, Math.min(s.anchorOffset, len(s.anchor)), s.focus, Math.min(s.focusOffset, len(s.focus))); } catch { /* nodes changed: keep the caret where focus put it */ }
  }
  #run(tool: Tool) {
    if (this.#locked) return;
    if (tool.id === 'link') { this.#openLink(); return; }
    this.#restore();
    // Block tools toggle: pressing "Heading" on a heading turns it back into a paragraph.
    const value = tool.block && this.#blockTag() === tool.block ? 'p' : tool.value;
    try { document.execCommand(tool.command, false, value); } catch { /* command not supported in this browser */ }
    this.#save();
    this.#touched = true;
    this.#sync();
    this.#notify('pm-input');
  }
  #openLink() {
    this.#save();
    const input = this.#linkRow!.querySelector('input')!;
    input.value = this.#linkAtSelection()?.getAttribute('href') ?? '';
    this.#linkRow!.hidden = false;
    input.focus();
    input.select();
  }
  #closeLink() { this.#linkRow!.hidden = true; this.#restore(); }
  #applyLink(raw: string) {
    const href = raw.trim() && /^[a-z\d-]+(?:\.[a-z\d-]+)*\.[a-z]{2,}(?::\d+)?(?:\/|$)/i.test(raw.trim()) && !/\.html?$/i.test(raw.trim()) ? `https://${raw.trim()}` : raw.trim();
    this.#linkRow!.hidden = true;
    this.#restore();
    try {
      if (!href || !safeUrl(href)) document.execCommand('unlink');
      else if (document.getSelection()?.isCollapsed && !this.#linkAtSelection()) document.execCommand('insertHTML', false, sanitizeRichText(`<a href="${href.replace(/"/g, '&quot;')}">${href.replace(/</g, '&lt;')}</a>`));
      else document.execCommand('createLink', false, href);
    } catch { /* not supported */ }
    this.#save();
    this.#sync();
    this.#notify('pm-input');
  }
  #onPaste = (e: ClipboardEvent) => {
    if (this.#locked || !e.clipboardData) return;
    e.preventDefault();
    const rich = e.clipboardData.getData('text/html');
    const plain = e.clipboardData.getData('text/plain');
    const safe = rich ? sanitizeRichText(rich) : plain.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\r?\n/g, '<br>');
    try { document.execCommand('insertHTML', false, safe); } catch { document.execCommand('insertText', false, plain); }
  };
  #onKey = (e: KeyboardEvent) => {
    const key = (e.ctrlKey || e.metaKey) && !e.altKey ? e.key.toLowerCase() : '';
    if (key === 'k') { e.preventDefault(); if (!this.#locked) this.#openLink(); }
    // Bold, italic and underline are handled here: not every browser has these shortcuts in editable text.
    else if (!e.shiftKey && SHORTCUTS[key]) { e.preventDefault(); this.#save(); this.#run(TOOLS[SHORTCUTS[key]]!); }
    // Alt+F10 moves to the toolbar, as in other editors.
    else if (e.altKey && e.key === 'F10') { e.preventDefault(); this.#bar?.querySelector<HTMLElement>('button[tabindex="0"]')?.focus(); }
  };
  #onBarKey = (e: KeyboardEvent) => {
    const buttons = [...this.#bar!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    const rtl = getComputedStyle(this).direction === 'rtl';
    const to = e.key === 'ArrowRight' ? i + (rtl ? -1 : 1) : e.key === 'ArrowLeft' ? i + (rtl ? 1 : -1) : e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : null;
    if (to === null) { if (e.key === 'Escape') { e.preventDefault(); this.#restore(); } return; }
    e.preventDefault();
    const next = buttons[(to + buttons.length) % buttons.length]!;
    for (const b of buttons) b.tabIndex = b === next ? 0 : -1;
    next.focus();
  };
}

const EDITOR_ATTRS = { label: String, placeholder: String, hint: String, error: String, required: Boolean, readonly: Boolean, toolbar: String, maxlength: Number, name: String } as const;
export interface PmEditor extends AttributeProps<typeof EDITOR_ATTRS>, ContextProps {}
attributeProperties(PmEditor, EDITOR_ATTRS);
contextAttributes(PmEditor);
defineElement('pm-editor', PmEditor, [fieldCss, inputCss, buttonCss, editorCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-editor': PmEditor;
  }
}
