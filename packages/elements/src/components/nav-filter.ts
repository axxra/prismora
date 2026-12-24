import { composing } from '../composing';
import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { live } from 'lit/directives/live.js';
import { PmElement, defineElement } from '../base';
import { followLink } from '../follow-link';
import { lineIcon } from '../named-icon';
import { SEARCH } from '../shapes';
import { shared } from '../shared';
import buttonCss from '../styles/button';
import filterBarCss from '../styles/filter-bar';
import inputCss from '../styles/input';
import kbdCss from '../styles/kbd';
import navFilterCss from '../styles/nav-filter';

export interface PmNavFilterEvents {
  /** `value` is the text; `count` the links it leaves, out of `total`. */
  'pm-filter': { value: string; count: number; total: number };
}

/** What can be filtered: a link, or a `pm-nav-item` (which draws its own link). */
const ITEMS = 'a[href], pm-nav-item';
/** What holds one item: hidden with it. */
const BOXES = 'li, .pm-nav-item, [role="listitem"], pm-nav-item';
/** What holds a labelled group of items: hidden when none of them is left. */
const GROUPS = '.pm-nav-group, pm-nav-group, [role="group"]';

/** The words of a query, lower case. */
const wordsOf = (text: string): string[] => text.toLocaleLowerCase().split(/\s+/).filter(Boolean);

/** The ranges every filter on the page marks, drawn as one highlight: the highlight registry is the page's. */
const marks = shared('nav-filter-marks', () => new Map<object, Range[]>());
function drawMarks(): void {
  if (typeof CSS === 'undefined' || !('highlights' in CSS) || typeof Highlight !== 'function') return;
  const all = [...marks.values()].flat();
  if (all.length) CSS.highlights.set('pm-nav-filter', new Highlight(...all));
  else CSS.highlights.delete('pm-nav-filter');
}

/** Ranges over each place a word occurs in the text of `el`, across the text nodes it is split into. */
function rangesIn(el: Element, words: string[]): Range[] {
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n instanceof Text) nodes.push(n);
  const text = nodes.map((n) => n.data).join('').toLocaleLowerCase();
  const at = (i: number): [Text, number] | undefined => {
    for (const n of nodes) { if (i <= n.data.length) return [n, i]; i -= n.data.length; }
    return undefined;
  };
  const out: Range[] = [];
  for (const word of words) {
    for (let i = text.indexOf(word); i >= 0; i = text.indexOf(word, i + word.length)) {
      const start = at(i);
      const end = at(i + word.length);
      if (!start || !end) continue;
      const r = document.createRange();
      r.setStart(...start);
      r.setEnd(...end);
      out.push(r);
    }
  }
  return out;
}


/**
 * Nav filter: a field above a navigation that narrows its links to the ones whose text matches what you type.
 *
 * Wrap the navigation the server writes (`.pm-nav` markup, a `pm-nav`, or any list of links): it works on those links
 * as they are, and without JavaScript the whole list shows. A link matches when every word typed is in its text or in
 * the heading of its group, so a group's name finds all of its links; a group with no link left is hidden, and the
 * words are marked in the text where the browser can (the CSS highlight API, `::highlight(pm-nav-filter)`). Under the
 * field a status says how many are left, out of how many (`count-label`), or that none are (`empty-label`, with a
 * button that clears the field). Keys: Enter opens the first link left, Down moves to it and Up and Down move between
 * the links left, Escape empties the field (from a link, it goes back to the field). `shortcut` names a key that
 * focuses the field from anywhere on the page but another field (`shortcut="/"`), shown in the empty field. A list
 * that is drawn again (a framework, a client router) is filtered again at once.
 * @tag pm-nav-filter
 * @slot - The navigation: links in groups (`.pm-nav-group` with a `.pm-nav-heading`, `pm-nav-group`, `[role="group"]`).
 * @csspart controls - The field and the status line together, above the links (to keep them in sight as the links scroll).
 * @csspart input - The text field.
 * @csspart status - The line under the field that says how many links are left.
 * @csspart clear - The button that empties the field when nothing matches.
 * @fires pm-filter - The text changed: what it is, and how many links it leaves.
 * @example <pm-nav-filter label="Filter pages" shortcut="/"><nav class="pm-nav" aria-label="Guides"><div class="pm-nav-group" data-labelled><p class="pm-nav-heading">Start</p><a class="pm-nav-link" href="/docs">Getting started</a><a class="pm-nav-link" href="/docs/frameworks">Frameworks</a></div><div class="pm-nav-group" data-labelled><p class="pm-nav-heading">Guides</p><a class="pm-nav-link" href="/docs/theming">Theming</a><a class="pm-nav-link" href="/docs/accessibility">Accessibility</a></div></nav></pm-nav-filter>
 */
export class PmNavFilter extends PmElement<PmNavFilterEvents> {
  static override componentName = 'nav-filter';
  static override styles = [...PmElement.styles, inputCss, buttonCss, kbdCss, filterBarCss, navFilterCss, css`:host { display: grid; gap: var(--pm-space-3); min-inline-size: 0; }`];
  static override properties: PropertyDeclarations = {
    value: {}, label: {}, placeholder: {}, shortcut: {}, countLabel: { attribute: 'count-label' }, emptyLabel: { attribute: 'empty-label' },
    _count: { state: true }, _total: { state: true },
  };
  /** The text the links are filtered by. */
  declare value: string;
  /** Accessible name of the field (default "Filter"); also its placeholder unless `placeholder` is set. */
  declare label?: string | undefined;
  /** Text in the empty field (default: the label). */
  declare placeholder?: string | undefined;
  /** A key that focuses the field from anywhere but another field (`/`), shown in the empty field. */
  declare shortcut?: string | undefined;
  /** The status while filtering, with `{count}` and `{total}` (default "{count} of {total}"). */
  declare countLabel?: string | undefined;
  /** The status when no link matches (default "No results"). */
  declare emptyLabel?: string | undefined;
  declare _count: number;
  declare _total: number;

  /** Elements this filter hid, and only those: one the page hid itself stays hidden. */
  #hid = new Set<Element>();
  #observer?: MutationObserver | undefined;
  #queued = false;

  constructor() { super(); this.value = ''; this._count = 0; this._total = 0; }

  override connectedCallback() {
    super.connectedCallback();
    // Drawn again by a framework or a router (the marks and the hidden links gone): filtered again at once.
    this.#observer = new MutationObserver(() => this.#later());
    this.#observer.observe(this, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'label', 'disabled'] });
    this.addEventListener('keydown', this.#onItemKey);
    document.addEventListener('keydown', this.#onShortcut, true);
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#observer?.disconnect();
    this.removeEventListener('keydown', this.#onItemKey);
    document.removeEventListener('keydown', this.#onShortcut, true);
    marks.delete(this);
    drawMarks();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    if (changed.has('value')) this.#apply();
  }

  /** Empties the field and shows every link. */
  clear() {
    if (!this.value) return;
    this.value = '';
    this.#emit();
  }

  /** Puts the cursor in the field. */
  override focus(options?: FocusOptions) { this.#input()?.focus(options); }

  /** The items, in order, with the text each is found by: none for one that is disabled. */
  get #items(): { el: HTMLElement; text?: string }[] {
    return [...this.querySelectorAll<HTMLElement>(ITEMS)]
      .filter((el) => (el.localName === 'pm-nav-item' || !el.closest('pm-nav-item')) && !this.#hiddenByPage(el))
      .map((el) => {
        if (el.matches('[disabled], [aria-disabled="true"]')) return { el };
        let text = el.getAttribute('label') ?? el.textContent ?? '';
        for (let g = el.parentElement?.closest(GROUPS); g && this.contains(g); g = g.parentElement?.closest(GROUPS)) text += ` ${this.#heading(g)?.textContent ?? g.getAttribute('label') ?? ''}`;
        return { el, text: text.toLocaleLowerCase() };
      });
  }

  /** An item the page hid itself (not this filter): it is not one of the links, found or counted. */
  #hiddenByPage(el: Element): boolean {
    for (let h = el.closest('[hidden]'); h && this.contains(h); h = h.parentElement?.closest('[hidden]') ?? null) {
      if (!this.#hid.has(h)) return true;
    }
    return false;
  }

  /** The heading of a group: its `.pm-nav-heading` or first heading element. */
  #heading(group: Element): Element | null {
    return group.querySelector(':scope > :is(.pm-nav-heading, h2, h3, h4, h5, h6)');
  }

  /** The links that match, in order. */
  #left: HTMLElement[] = [];
  /** Those the keys can get to: not one in a parent that is closed. */
  get #shown() { return this.#left.filter((el) => el.checkVisibility()); }
  /** The parent items this filter opened, to show what matches in them. */
  #opened = new Set<Element>();

  #later() {
    if (this.#queued) return;
    this.#queued = true;
    queueMicrotask(() => { this.#queued = false; this.#apply(); });
  }

  /** Hides what does not match, shows the rest, and marks the words. */
  #apply() {
    const words = wordsOf(this.value);
    const items = this.#items;
    const keep = new Set<Element>();
    const parents = new Set<Element>();
    const ranges: Range[] = [];
    this.#left = [];
    for (const { el, text } of items) {
      if (text === undefined || !words.every((w) => text.includes(w))) continue;
      this.#left.push(el);
      // The item and everything above it in this list stay: its box, the boxes of a parent item, its groups.
      for (let up: Element | null = el; up && up !== this; up = up.parentElement) {
        keep.add(up);
        if (words.length && up !== el && up.localName === 'pm-nav-item') parents.add(up);
      }
      if (words.length && el.localName === 'a') ranges.push(...rangesIn(el, words));
    }
    // The parents of a match are open while it is looked for, and closed again after, but for the one of the open page.
    for (const el of parents) if (!el.hasAttribute('expanded')) { this.#opened.add(el); el.setAttribute('expanded', ''); }
    for (const el of this.#opened) if (!parents.has(el)) { this.#opened.delete(el); el.toggleAttribute('expanded', !!el.querySelector('[current]')); }
    if (words.length) {
      const headings = new Set<Element>();
      for (const g of this.querySelectorAll(GROUPS)) { const h = this.#heading(g); if (h && keep.has(g)) headings.add(h); }
      for (const h of headings) ranges.push(...rangesIn(h, words));
    }
    const hide = new Set<Element>();
    if (words.length) {
      for (const { el } of items) {
        const box = el.localName === 'pm-nav-item' ? el : el.closest(BOXES) ?? el;
        if (this.contains(box) && !keep.has(box)) hide.add(box);
      }
      for (const g of this.querySelectorAll(GROUPS)) if (!keep.has(g)) hide.add(g);
    }
    // Written only where it differs, so the observer sees no change of its own and stops there. An element the page
    // hid itself is never taken as one of this filter's: it stays hidden when the filter is cleared.
    const hid = new Set<Element>();
    for (const el of hide) {
      if (this.#hid.has(el) || !el.hasAttribute('hidden')) hid.add(el);
      if (!el.hasAttribute('hidden')) el.setAttribute('hidden', '');
    }
    for (const el of this.#hid) if (!hid.has(el) && el.hasAttribute('hidden')) el.removeAttribute('hidden');
    this.#hid = hid;
    marks.set(this, ranges);
    drawMarks();
    this._count = this.#left.length;
    this._total = items.filter(({ text }) => text !== undefined).length;
  }

  #input() { return this.renderRoot.querySelector<HTMLInputElement>('input'); }

  #emit() { this.emit('pm-filter', { value: this.value, count: this._count, total: this._total }); }

  #onInput(e: Event) {
    if (e.target instanceof HTMLInputElement) this.value = e.target.value;
    this.#apply();
    this.#emit();
  }

  /** Opens an item as a click on its link, so a client router takes it. */
  #open(el: HTMLElement) {
    const href = el.getAttribute('href');
    if (el.localName === 'a') el.click();
    else if (href) followLink(href);
  }

  #onFieldKey(e: KeyboardEvent) {
    if (composing(e)) return;
    const shown = this.#shown;
    const link = shown.find((el) => el.hasAttribute('href'));
    if (e.key === 'Enter' && this.value && link) { e.preventDefault(); this.#open(link); }
    else if (e.key === 'ArrowDown' && shown[0]) { e.preventDefault(); shown[0].focus(); }
    else if (e.key === 'Escape' && this.value) { e.preventDefault(); e.stopPropagation(); this.clear(); }
  }

  /** Up and Down move between the links left; Escape goes back to the field. */
  #onItemKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const at = e.target;
    if (!(at instanceof Element) || !at.matches(ITEMS)) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      // From a parent that is only there for what matches in it, too.
      const down = e.key === 'ArrowDown';
      const rest = this.#shown.filter((el) => at.compareDocumentPosition(el) & (down ? Node.DOCUMENT_POSITION_FOLLOWING : Node.DOCUMENT_POSITION_PRECEDING));
      const next = down ? rest[0] : rest[rest.length - 1];
      if (next) next.focus(); else if (!down) this.focus();
    } else if (e.key === 'Escape') { e.preventDefault(); this.focus(); }
  };

  /** The shortcut focuses the field of a filter on screen, unless the reader is typing somewhere. */
  #onShortcut = (e: KeyboardEvent) => {
    if (!this.shortcut || e.key !== this.shortcut || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    const at = e.composedPath()[0];
    if (at instanceof Element && at.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
    if (!(this.checkVisibility?.() ?? this.offsetParent !== null)) return;
    e.preventDefault();
    const input = this.#input();
    input?.focus();
    input?.select();
  };

  override render() {
    const label = this.label || translate(this, 'Filter');
    const filtering = wordsOf(this.value).length > 0;
    const none = filtering && this._count === 0;
    const status = !filtering ? '' : none ? this.emptyLabel || translate(this, 'No results')
      : (this.countLabel || translate(this, '{count} of {total}')).replaceAll('{count}', String(this._count)).replaceAll('{total}', String(this._total));
    return html`<div class="pm-nav-filter" part="controls">
      <span class="pm-filter-field">
        ${lineIcon(SEARCH)}
        <input class="pm-input" part="input" type="search" aria-label=${label} placeholder=${this.placeholder ?? label} .value=${live(this.value)}
          aria-describedby="status" autocomplete="off" spellcheck="false" enterkeyhint="go" @input=${this.#onInput} @keydown=${this.#onFieldKey} />
        ${this.shortcut && !this.value ? html`<kbd class="pm-kbd pm-nav-filter-key" aria-hidden="true">${this.shortcut}</kbd>` : nothing}
      </span>
      <div class=${filtering ? 'pm-nav-filter-status' : 'pm-nav-filter-status pm-visually-hidden'}>
        <span id="status" part="status" role="status">${status}</span>
        ${none ? html`<button type="button" class="pm-button" part="clear" data-variant="link" data-size="sm" @click=${() => { this.clear(); this.focus(); }}>${translate(this, 'Clear')}</button>` : nothing}
      </div>
    </div><slot></slot>`;
  }
}

// The marks are in the page's own text, so their rule is the document's. It is added from here because CSS bundlers
// cannot read the selector yet (a stylesheet with it would warn in every app that bundles Prismora's CSS).
const marksCss = css`::highlight(pm-nav-filter) { background-color: var(--pm-color-accent-soft); color: var(--pm-color-accent-text); }`;
defineElement('pm-nav-filter', PmNavFilter, [marksCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-nav-filter': PmNavFilter;
  }
}
