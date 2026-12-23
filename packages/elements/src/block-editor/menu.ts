import type { MessageKey, msg } from '../messages';
import { drawIcon } from '../draw-icon';
import { CHECK } from '../shapes';
import { svg } from './icons';
import { make } from './nodes';
import { openPopup, type Place } from './popup';

/** A phrase in the language of the editor. */
export type Say = (key: MessageKey, values?: Parameters<typeof msg>[2]) => string;

export interface MenuItem {
  id: string;
  label: MessageKey;
  values?: { label: string } | undefined;
  icon?: string | undefined;
  hint?: string | undefined;
  group?: MessageKey | undefined;
  /** It is what the document has now. The menu starts there, unless it is a switch and no choice (`toggle`). */
  checked?: boolean | undefined;
  toggle?: boolean | undefined;
  danger?: boolean | undefined;
}
export interface MenuOptions {
  label: MessageKey;
  at: DOMRect;
  /** The button of this menu: it gets the focus back, and a second press on it closes the menu. */
  opener?: HTMLElement | undefined;
  /** The block a person goes on typing in, to filter the menu (the slash menu). */
  typing?: HTMLElement | undefined;
  pick: (id: string) => void;
  closed?: VoidFunction | undefined;
}

/**
 * The one menu of the editor: for a block, for a tool, and for what is typed after "/". While it is open its keys are
 * handled here, whatever has the focus. In the text the focus stays there, and the text names the option at hand
 * (`aria-activedescendant`, as in a combobox). From a button the focus goes into the list, since a button cannot name one.
 */
export class Menu {
  #popup: HTMLElement;
  #list = document.createElement('ul');
  #text: HTMLElement;
  #place: Place;
  #say: Say;
  #items: MenuItem[] = [];
  #active = 0;
  #now: MenuOptions | undefined;
  #hide: VoidFunction | undefined;
  /** What has the focus and names the option: the text (or a caption in it), or the list. */
  #speaker: Element = this.#list;

  constructor(popup: HTMLElement, text: HTMLElement, place: Place, say: Say) {
    this.#popup = popup;
    this.#text = text;
    this.#place = place;
    this.#say = say;
    const list = this.#list;
    list.className = 'pm-listbox';
    list.id = `${text.id}-menu`;
    // It scrolls and it takes the focus, so it is a stop like any other. (Hidden it is none, and while it is open Tab closes it.)
    list.tabIndex = 0;
    list.setAttribute('role', 'listbox');
    popup.append(list);
    // A press in the menu leaves the focus where it is.
    popup.addEventListener('pointerdown', (e) => e.preventDefault());
    const at = (e: Event) => { const row = e.target instanceof Element ? e.target.closest('[role="option"]') : null; return row ? this.#options.indexOf(row) : -1; };
    list.addEventListener('pointermove', (e) => { const i = at(e); if (i >= 0 && i !== this.#active) { this.#active = i; this.#paint(); } });
    list.addEventListener('click', (e) => this.#choose(at(e)));
  }

  get #options() { return [...this.#list.querySelectorAll('[role="option"]')]; }
  get isOpen(): boolean { return !!this.#now; }

  open(items: MenuItem[], options: MenuOptions) {
    const again = options.opener && options.opener === this.#now?.opener;
    this.close(!!again);
    if (again) return;
    this.#now = options;
    this.#items = items;
    this.#active = Math.max(0, items.findIndex((item) => item.checked && !item.toggle));
    const focused = document.activeElement;
    this.#speaker = focused && this.#text.contains(focused) ? focused : this.#list;
    options.opener?.setAttribute('aria-expanded', 'true');
    this.#hide = openPopup(this.#popup, this.#place, options.at, (path) => {
      // Its own button closes it itself. The slash menu follows the caret: a press in the same block keeps it.
      if (!(options.opener && path.includes(options.opener)) && !(options.typing && path.includes(options.typing))) this.close();
    });
    if (this.#speaker === this.#list) this.#list.focus({ preventScroll: true });
    this.render();
  }
  /** Close it. `back`: the focus goes back to the button it was opened from. */
  close(back = false) {
    const now = this.#now;
    if (!now) return;
    this.#now = undefined;
    // Before the list is hidden: a hidden element loses the focus to the page.
    if (back && document.activeElement === this.#list) now.opener?.focus({ preventScroll: true });
    this.#hide?.();
    now.opener?.setAttribute('aria-expanded', 'false');
    this.#speaker.removeAttribute('aria-activedescendant');
    if (this.#speaker !== this.#list) this.#speaker.removeAttribute('aria-controls');
    now.closed?.();
  }
  /** Other items for the same menu: what still matches the text typed after "/". */
  filter(items: MenuItem[]) { this.#items = items; this.#active = 0; this.render(); }

  render() {
    if (!this.#now) return;
    const label = this.#say(this.#now.label);
    const li = (cls: string, role: string, text: string) => { const el = document.createElement('li'); el.className = cls; el.setAttribute('role', role); el.textContent = text; return el; };
    let group: string | undefined;
    const rows = this.#items.flatMap((item, i) => {
      const row = li('pm-option', 'option', '');
      row.id = `${this.#list.id}-${i}`;
      row.setAttribute('aria-selected', String(!!item.checked));
      if (item.danger) row.dataset['tone'] = 'danger';
      const text = (cls: string, words: string) => { const span = document.createElement('span'); span.className = cls; span.textContent = words; return span; };
      row.append(make('span', 'pm-option-check', {}, drawIcon(`<path d="${CHECK}"/>`)), ...(item.icon ? [make('span', 'pm-option-lead', {}, svg(item.icon))] : []));
      row.append(text('pm-option-label', this.#say(item.label, item.values)), ...(item.hint ? [text('pm-option-hint', item.hint)] : []));
      const head = item.group && item.group !== group ? [li('pm-listbox-group', 'presentation', this.#say(item.group))] : [];
      group = item.group;
      return [...head, row];
    });
    this.#list.setAttribute('aria-label', label);
    this.#list.replaceChildren(...(rows.length ? rows : [li('pm-listbox-empty', 'presentation', this.#say('No results'))]));
    this.#paint();
  }
  #paint() {
    const options = this.#options;
    for (const [i, option] of options.entries()) option.toggleAttribute('data-active', i === this.#active);
    const active = options[this.#active];
    active?.scrollIntoView({ block: 'nearest' });
    if (this.#speaker !== this.#list) this.#speaker.setAttribute('aria-controls', this.#list.id);
    if (active) this.#speaker.setAttribute('aria-activedescendant', active.id); else this.#speaker.removeAttribute('aria-activedescendant');
  }
  #choose(i: number) {
    const item = this.#items[i];
    const now = this.#now;
    if (!item || !now) return;
    this.close(true);
    now.pick(item.id);
  }

  /** A key while the menu is open. True when it was the menu's, so nothing else may take it. */
  key(e: KeyboardEvent): boolean {
    if (/^(?:Shift|Control|Alt|AltGraph|Meta)$/.test(e.key)) return true;
    const count = this.#items.length;
    const typing = this.#now?.typing;
    const go = (to: number) => { if (count) { this.#active = (to + count) % count; this.#paint(); } };
    if (e.key === 'Escape') { e.stopPropagation(); this.close(true); }
    else if (e.key === 'ArrowDown') go(this.#active + 1);
    else if (e.key === 'ArrowUp') go(this.#active - 1);
    else if (e.key === 'Enter' || (typing ? e.key === 'Tab' : e.key === ' ')) {
      // Nothing matches what was typed: the key is for the text.
      if (!count) { this.close(); return false; }
      this.#choose(this.#active);
    } else if (typing) return false;
    // Tab goes on from the button, or from the text.
    else if (e.key === 'Tab') { this.close(true); return true; }
    else if (e.ctrlKey || e.metaKey || e.altKey) { this.close(true); return false; }
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(-1);
    else if (e.key.length === 1) {
      const letter = e.key.toLocaleLowerCase();
      const names = this.#items.map((item) => this.#say(item.label, item.values).toLocaleLowerCase());
      const next = names.findIndex((name, i) => i > this.#active && name.startsWith(letter));
      const found = next < 0 ? names.findIndex((name) => name.startsWith(letter)) : next;
      if (found >= 0) go(found);
    }
    e.preventDefault();
    return true;
  }
}
