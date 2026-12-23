import type { MessageKey } from '../messages';
import { trustedHtml } from '../trusted-html';
import { atEdge, caretToEnd, caretToStart, elementAt, firstIn, fromPath, isSame, keepSelection, onEdgeLine, pathOf, pointIn, restore, type Saved, selectionIn, textBefore } from './caret';
import { codeSelection, indentLines, writeCode } from './code';
import { sanitizeBlocks, writeHtml } from './content';
import { insertHtml, splitLine } from './insert';
import { isText, kindOf, kindTyped, type Mark } from './kinds';
import { canIndent, dropItem, endOfWords, indentItem, itemsIn, toggleTick } from './lists';
import { toggleMark } from './marks';
import { normalize } from './normalize';
import { addColumn, addRow, removeColumn, removeRow, toggleHeader } from './tables';
import { emptyLine, isBare, isEmptyLine, isList, isNested } from './tags';
import { liftItem, turnInto } from './turn';

/** A step of undo: the blocks and the selection. A block that did not change is the same string in every step, so a photo in the document is held once. */
interface Snapshot { blocks: string[]; at: number[][] | null }

/** What the element does for the document in it. */
export interface Around {
  /** Nothing may be changed now (read-only, disabled). */
  locked(): boolean;
  /** The content changed: the form and the app hear of it. */
  changed(): void;
  /** What the tools show may have changed. */
  state(): void;
  /** This block is at hand now: the handle goes there. `said` is for a screen reader. */
  at(block: HTMLElement, said?: MessageKey): void;
  /** What an empty caption shows. */
  caption(): string;
}

/** A block the caret cannot stand in. It is chosen as a whole, with a press or with the arrow keys. */
const isIsland = (block: Element | null | undefined): block is HTMLElement => block instanceof HTMLElement && /^(?:FIGURE|HR)$/.test(block.tagName);

/** The document being edited: its blocks, its selection, its undo steps, and every command that changes it. */
export class EditedDocument {
  readonly root: HTMLElement;
  /** The last selection in the text: a command from a tool or a menu is for it. */
  #saved: Saved | null = null;
  /** Escape was the last key: the next Tab leaves the editor. */
  leaving = false;
  #around: Around;
  #chosen: HTMLElement | undefined;
  #past: Snapshot[] = [];
  #future: Snapshot[] = [];
  #typing = 0;
  /** A command of the browser is running: the events it sends are not the person's. */
  executing = false;
  /** A mark was chosen for what is typed next. */
  #waiting = false;
  /** How many documents were loaded. */
  #loads = 0;
  /** The document as it was read last. It is asked for several times for each letter. */
  #read = { source: '', html: '' };

  constructor(root: HTMLElement, around: Around) { this.root = root; this.#around = around; }

  /* ---- Content ---- */

  /**
   * A new document, with a history of its own. A caret in the text stays at its place in the same block. False when
   * the document is there already, perhaps written in another way (by a server that cleans it): its undo steps stay.
   */
  load(html: string): boolean {
    const load = ++this.#loads;
    const clean = sanitizeBlocks(html);
    // A browser that runs waiting microtasks while it parses can load a newer document meanwhile: that one stays.
    if (load !== this.#loads || (this.root.firstChild && clean === this.html)) return false;
    const block = this.root.contains(document.activeElement) ? this.block : undefined;
    const place = block && ([[...this.root.children].indexOf(block), textBefore(block).length] as const);
    this.root.innerHTML = trustedHtml(clean);
    this.#chosen = undefined;
    this.tidy();
    const same = place && (this.root.children[place[0]] ?? this.root.lastElementChild);
    const point = same && pointIn(same, place[1]);
    if (point) document.getSelection()?.collapse(...point); else if (same) caretToEnd(same);
    this.#past = [];
    this.#future = [];
    this.remember();
    return true;
  }
  /** The document as clean HTML. */
  get html(): string {
    const source = this.root.innerHTML;
    if (source !== this.#read.source) this.#read = { source, html: this.empty ? '' : writeHtml(this.root) };
    return this.#read.html;
  }
  get text(): string { return this.root.innerText.replace(/\u00a0/g, ' ').trim(); }
  /** Asked for with each letter: in a long document the first block has the answer. */
  get empty(): boolean { return ![...this.root.childNodes].some((n) => n.textContent?.trim()) && !this.root.querySelector('img, iframe, hr, table, li'); }

  /* ---- History ---- */

  get canUndo(): boolean { return this.#past.length > 1 || !!this.#typing; }
  get canRedo(): boolean { return this.#future.length > 0 && !this.#typing; }
  /** Note the document as a step for undo. False when nothing changed since the last one. */
  remember(): boolean {
    const last = this.#past.at(-1)?.blocks ?? [];
    const known = new Map(last.map((html) => [html, html]));
    // Which block is chosen is no part of the document.
    this.#paint(false);
    const blocks = Array.from(this.root.children, ({ outerHTML }) => known.get(outerHTML) ?? outerHTML);
    this.#paint(true);
    if (blocks.length === last.length && blocks.every((html, i) => html === last[i])) return false;
    this.#past.push({ blocks, at: pathOf(this.root) });
    if (this.#past.length > 200) this.#past.shift();
    this.#future = [];
    this.#around.state();
    return true;
  }
  #flush() { if (this.#typing) { clearTimeout(this.#typing); this.#typing = 0; this.remember(); } }
  step(back: boolean) {
    this.#flush();
    if (this.#around.locked() || !(back ? this.canUndo : this.canRedo)) return;
    const step = (back ? this.#past : this.#future).pop();
    if (step) (back ? this.#future : this.#past).push(step);
    const now = this.#past.at(-1);
    this.#paint(false);
    this.#chosen = undefined;
    this.#show(now?.blocks ?? []);
    this.tidy();
    this.root.focus({ preventScroll: true });
    fromPath(this.root, now?.at ?? null);
    this.follow();
    this.#around.changed();
  }
  /** Put the blocks of a step into the document. Those that are there already stay: a video goes on, and a long document is not drawn again. */
  #show(blocks: string[]) {
    const now = [...this.root.children];
    const shorter = Math.min(now.length, blocks.length);
    let [start, end] = [0, 0];
    while (start < shorter && now[start]?.outerHTML === blocks[start]) start++;
    while (end < shorter - start && now.at(-1 - end)?.outerHTML === blocks.at(-1 - end)) end++;
    const made = document.createElement('template');
    made.innerHTML = trustedHtml(blocks.slice(start, blocks.length - end).join(''));
    for (const old of now.slice(start, now.length - end)) old.remove();
    this.root.insertBefore(made.content, now[now.length - end] ?? null);
  }
  /** Change the document. One undo takes it back, and the app hears of it when something did change. */
  change(run: () => void) {
    if (this.#around.locked()) return;
    this.#flush();
    run();
    this.tidy();
    // The place of the chosen block may be another one now.
    if (this.#chosen) this.choose(this.root.contains(this.#chosen) ? this.#chosen : undefined);
    if (this.remember()) this.#around.changed();
  }
  tidy() { normalize(this.root, this.#around.caption(), this.#around.locked()); }

  /* ---- Selection ---- */

  #blockAt(node: Node, offset: number): HTMLElement | undefined {
    let at: Node | null | undefined = node === this.root ? node.childNodes[offset] ?? node.lastChild : node;
    while (at && at.parentNode !== this.root) at = at.parentNode;
    return at instanceof HTMLElement ? at : undefined;
  }
  /** All the blocks a command is for: the chosen one, or those the selection touches. */
  get blocks(): HTMLElement[] {
    if (this.#chosen) return [this.#chosen];
    const range = selectionIn(this.root) && document.getSelection()?.getRangeAt(0);
    if (!range) return [];
    if (range.collapsed) { const block = this.#blockAt(range.startContainer, range.startOffset); return block ? [block] : []; }
    const all = [...this.root.querySelectorAll<HTMLElement>(':scope > *')].filter((block) => range.intersectsNode(block));
    // A triple click ends at the very start of the block after the one it is for.
    const last = all.at(-1);
    if (all.length > 1 && last && !isIsland(last)) {
      const part = document.createRange();
      part.setStart(last, 0);
      part.setEnd(range.endContainer, range.endOffset);
      const inside = part.cloneContents();
      if (!inside.textContent && !inside.querySelector('img, iframe')) all.pop();
    }
    return all;
  }
  /** The block the selection begins in, or the chosen one. */
  get block(): HTMLElement | undefined { return this.blocks[0]; }
  get chosen(): boolean { return !!this.#chosen; }
  /** What the selection begins in, by a selector: a link, a cell, a caption. */
  inside(selector: string): HTMLElement | undefined {
    const range = selectionIn(this.root) && document.getSelection()?.getRangeAt(0);
    const found = elementAt(range && firstIn(range))?.closest<HTMLElement>(selector);
    return found && found !== this.root && this.root.contains(found) ? found : undefined;
  }
  /** Choose a picture, a video, a table or a divider as a whole: the selection is around it. Without one, none is chosen. */
  choose(block?: HTMLElement) {
    this.#paint(false);
    this.#chosen = block;
    this.#paint(true);
    if (block) {
      const at = [...this.root.childNodes].indexOf(block);
      this.root.focus({ preventScroll: true });
      restore(this.root, { a: this.root, ao: at, f: this.root, fo: at + 1 });
      this.#around.at(block);
    }
    this.#around.state();
  }
  /** Show which block is chosen. The player of a chosen video takes presses, and the Tab key. */
  #paint(on: boolean) {
    this.#chosen?.toggleAttribute('data-selected', on);
    const player = this.#chosen?.querySelector('iframe');
    if (player) player.tabIndex = on ? 0 : -1;
  }
  /** The selection changed. Gives the one in the text, if there is one, and sees whether it is around a block. */
  follow(): Saved | null {
    const at = selectionIn(this.root);
    if (!at) return null;
    this.#waiting &&= isSame(at, this.#saved);
    this.#saved = at;
    const block = at.a === this.root && at.f === this.root && Math.abs(at.fo - at.ao) === 1 ? this.root.childNodes[Math.min(at.ao, at.fo)] : undefined;
    const chosen = block instanceof HTMLElement && !isText(block) ? block : undefined;
    if (chosen !== this.#chosen) { this.#paint(false); this.#chosen = chosen; this.#paint(true); }
    return at;
  }
  /** Give the text the focus back, with the selection it has or had, or with the caret at its end. */
  focus() {
    const at = selectionIn(this.root) ?? this.#saved;
    // A caption is a field of its own in the text.
    const field = at && this.root.contains(at.a) ? elementAt(at.a)?.closest<HTMLElement>('[contenteditable="true"]') : undefined;
    (field ?? this.root).focus({ preventScroll: true });
    if (!restore(this.root, at) && this.root.lastElementChild) caretToEnd(this.root.lastElementChild);
    this.follow();
  }
  /** Go on typing at the end of a line: the caption of a picture. */
  edit(line: HTMLElement | null) {
    if (!line) return;
    this.choose();
    line.focus({ preventScroll: true });
    caretToEnd(line);
  }
  /** Go into a block from its start or from its end. One the caret cannot stand in is chosen. */
  #go(block: Element, end: boolean) {
    if (isIsland(block)) this.choose(block);
    else {
      this.choose();
      this.root.focus({ preventScroll: true });
      if (end) caretToEnd(block); else caretToStart(block);
    }
    block.scrollIntoView({ block: 'nearest' });
  }

  /* ---- Commands ---- */

  /** Turn blocks into another kind. Pictures, videos, tables and dividers stay what they are. */
  turn(kind: string, blocks = this.blocks) {
    const text = blocks.filter(isText);
    if (text.some((block) => kindOf(block)?.id !== kind)) this.change(() => keepSelection(this.root, text, () => turnInto(text, kind)));
  }
  /** What an alignment is for: the items of a list, the selected cells of a table, or the block. Code has none. */
  #aligned(blocks: HTMLElement[]): Element[] {
    const range = selectionIn(this.root) && document.getSelection()?.getRangeAt(0);
    return blocks.flatMap((block) => {
      if (isList(block)) return [...block.children];
      if (block.tagName !== 'TABLE') return /^(?:PRE|HR)$/.test(block.tagName) ? [] : [block];
      const cells = [...block.querySelectorAll('td, th')];
      const selected = cells.filter((cell) => range?.intersectsNode(cell));
      return selected.length ? selected : cells;
    });
  }
  alignment(block = this.block): string {
    const [first] = block ? this.#aligned([block]) : [];
    return first instanceof HTMLElement ? first.style.textAlign : '';
  }
  align(to: string, blocks = this.blocks) {
    this.change(() => {
      for (const el of this.#aligned(blocks)) {
        if (!(el instanceof HTMLElement)) continue;
        el.style.textAlign = to;
        if (!to) el.removeAttribute('style');
      }
    });
  }
  /** A command of the browser itself. */
  #run(command: string, value?: string) {
    // WebKit sends beforeinput from inside execCommand, and every browser sends input: neither is the person's.
    this.executing = true;
    try {
      document.execCommand('styleWithCSS', false, 'false');
      document.execCommand(command, false, value);
    } finally { this.executing = false; }
  }
  /** Mark the selected text, or take the mark off. */
  mark({ tag, selector, command }: Mark) {
    if (this.#around.locked() || !selectionIn(this.root)) return;
    if (!command || !document.getSelection()?.isCollapsed) { this.change(() => this.#mark(selector, () => document.createElement(tag))); return; }
    // Nothing selected: the browser keeps the mark for what is typed next, until the caret goes elsewhere.
    this.#run(command);
    this.#waiting = true;
    this.#around.state();
  }
  #mark(selector: string, make: () => HTMLElement) {
    const selection = document.getSelection();
    if (!selection) return;
    const range = toggleMark(this.root, selection.getRangeAt(0), selector, make);
    selection.removeAllRanges();
    selection.addRange(range);
  }
  /** Whether a mark is on where the selection begins, or for what is typed next. */
  has({ selector, command }: Mark): boolean { return this.#waiting && command ? document.queryCommandState(command) : !!this.inside(selector); }
  /** Make the selected words a link, or change the one at the caret. Without an address the link goes and its words stay. */
  link(address: string | undefined, typed: string) {
    this.change(() => {
      const link = this.inside('a');
      const selection = document.getSelection();
      const make = () => { const made = document.createElement('a'); made.setAttribute('href', address ?? ''); return made; };
      if (link && address) link.setAttribute('href', address);
      else if (link) link.replaceWith(...link.childNodes);
      else if (address && selection?.isCollapsed) {
        const made = make();
        made.textContent = typed;
        selection.getRangeAt(0).insertNode(made);
        caretToEnd(made);
      } else if (address) this.#mark('a', make);
    });
  }
  tick(item = this.inside('ul[data-checklist] > li')) { if (item) this.change(() => toggleTick(item)); }
  move(back: boolean, block = this.block) {
    const beside = back ? block?.previousElementSibling : block?.nextElementSibling;
    // The empty line at the end is there for the caret: nothing goes behind it.
    if (!block || !beside || (!back && beside === this.root.lastElementChild && isEmptyLine(beside))) return;
    const at = selectionIn(this.root);
    this.change(() => { if (back) beside.before(block); else beside.after(block); restore(this.root, at); });
    this.#around.at(block, back ? 'Moved up' : 'Moved down');
  }
  remove(block: HTMLElement) {
    const here = this.blocks.includes(block);
    const [before, after] = [block.previousElementSibling, block.nextElementSibling];
    this.change(() => {
      this.choose();
      block.remove();
      if (here && (after ?? before)) this.#go(after ?? before ?? block, !after);
    });
  }
  /** Put a block after another one, or in the place of an empty line. A caret that was there goes on after it. */
  place(block: HTMLElement, near = this.block) {
    const at = near && this.root.contains(near) ? near : this.root.lastElementChild;
    // A picture that took its time to upload does not take the caret away from where the person has gone on.
    const here = this.root.contains(document.activeElement) && (!this.block || this.block === at);
    this.change(() => {
      this.choose();
      if (at && isEmptyLine(at)) at.replaceWith(block); else if (at) at.after(block); else this.root.append(block);
      if (!here) return;
      if (block.tagName !== 'TABLE' && block.nextElementSibling?.tagName !== 'P') block.after(emptyLine());
      caretToStart(block.tagName === 'TABLE' ? block : block.nextElementSibling ?? block);
    });
  }
  /** Change the rows and columns of a table where the caret is, or at its end when the caret is elsewhere. */
  table(table: HTMLTableElement, what: string) {
    const here = this.inside('td, th');
    const cells = [...table.querySelectorAll<HTMLTableCellElement>('td, th')];
    const cell = cells.find((c) => c === here) ?? cells.at(-1);
    if (!cell) return;
    this.change(() => keepSelection(this.root, [table], () => {
      if (what === 'row:1') addRow(table, cell);
      else if (what === 'row:0') removeRow(table, cell);
      else if (what === 'col:1') addColumn(table, cell);
      else if (what === 'col:0') removeColumn(table, cell);
      else toggleHeader(table);
      return [table];
    }));
  }
  /** Go on in a new line after a block, with what was typed. */
  #newLine(after: Element, typed = '') {
    this.change(() => {
      const line = emptyLine();
      if (typed) line.textContent = typed.replace(/ $/, '\u00a0');
      after.after(line);
      this.choose();
      caretToEnd(line);
    });
  }
  /** Put HTML, or else text, in the place of the selection. */
  insert(html: string, text: string) {
    if (this.#chosen) this.#newLine(this.#chosen);
    const { block } = this;
    if (block?.tagName === 'PRE') { this.#type(block, text.replace(/\r\n?/g, '\n')); return; }
    this.change(() => {
      if (!html) { this.#run('insertText', text); return; }
      if (!document.getSelection()?.isCollapsed) { this.#run('delete'); this.tidy(); }
      // With all of it deleted, the caret can be left beside the blocks.
      if (this.block && !this.inside('*')) caretToStart(this.block);
      insertHtml(this.root, html);
    });
  }
  /** Text into a code block, over what is selected in it. */
  #type(pre: HTMLElement, added: string) {
    const { text, start, end } = codeSelection(pre);
    this.change(() => writeCode(pre, text.slice(0, start) + added + text.slice(end), start + added.length));
  }

  /* ---- Keys and typing ---- */

  /** A key in the text. True when it did something here, so the browser must not. */
  key(e: KeyboardEvent): boolean {
    const { leaving } = this;
    if (/^(?:Shift|Control|Alt|AltGraph|Meta)$/.test(e.key)) return false;
    this.leaving = e.key === 'Escape';
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
    if (e.key === 'Backspace' || e.key === 'Delete') return this.erase(e.key === 'Delete');
    if (this.#chosen) return plain && this.#keyOn(this.#chosen, e.key);
    const { block } = this;
    if (!block || !plain) return false;
    if (e.key === 'Tab') return !leaving && this.#tab(block, e.shiftKey);
    if (e.shiftKey) return false;
    return e.key === 'Enter' ? this.#enter(block) : e.key.startsWith('Arrow') && this.#arrow(block, e.key);
  }
  /** A key while a block is chosen as a whole. */
  #keyOn(block: HTMLElement, key: string): boolean {
    if (key === 'Enter') this.#newLine(block);
    if (!key.startsWith('Arrow')) return key === 'Enter';
    const forward = this.#isForward(key);
    const next = forward ? block.nextElementSibling : block.previousElementSibling;
    if (next) this.#go(next, !forward);
    return true;
  }
  #isForward(key: string): boolean { return key === 'ArrowDown' || key === (getComputedStyle(this.root).direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight'); }
  /** The arrow keys stop at a picture, a video and a divider, and lead out of a caption: a browser goes past them. */
  #arrow(block: HTMLElement, key: string): boolean {
    const forward = this.#isForward(key);
    const caption = this.inside('figcaption');
    const from = caption ?? block;
    const next = caption && !forward ? block : forward ? block.nextElementSibling : block.previousElementSibling;
    if (!next || !(caption || isIsland(next)) || !document.getSelection()?.isCollapsed) return false;
    if (!(/Up|Down/.test(key) ? onEdgeLine(from, forward) : atEdge(from, forward))) return false;
    this.#go(next, !forward);
    return true;
  }
  /** Delete at an edge of a block, where a browser would take text or a picture with it. True when it was handled here. */
  erase(forward: boolean): boolean {
    if (this.#around.locked()) return false;
    if (this.#chosen) { this.remove(this.#chosen); return true; }
    const { block } = this;
    if (!block || block.tagName === 'TABLE' || !document.getSelection()?.isCollapsed) return false;
    // WebKit takes words out of a caption, or puts the next ones into it.
    if (block.tagName === 'FIGURE') return atEdge(this.inside('figcaption') ?? block, forward);
    const edge = atEdge(block, forward);
    const item = this.inside('li');
    if (item && (forward || !edge) && this.#eraseItem(item, forward)) return true;
    if (!edge) return false;
    if (!forward && block.tagName !== 'P') {
      // At the start of a heading, a quote, a callout, code or a list: back to plain text first.
      if (item) this.#lift(item); else this.turn('p', [block]);
      return true;
    }
    const beside = forward ? block.nextElementSibling : block.previousElementSibling;
    if (!(beside instanceof HTMLElement)) return false;
    if (!/^(?:FIGURE|HR|TABLE)$/.test(beside.tagName)) {
      // What follows an empty heading does not become one.
      if (!forward || !isBare(block)) return false;
      this.change(() => { block.remove(); caretToStart(beside); });
      return true;
    }
    if (!forward && beside.tagName === 'HR') { this.change(() => beside.remove()); return true; }
    // An empty line goes; anything else stays, and what is beside it is chosen first. The next press removes it.
    if (isEmptyLine(block)) this.change(() => block.remove());
    this.choose(beside);
    return true;
  }
  /** Take an item out of its list. */
  #lift(item: HTMLElement) { this.change(() => keepSelection(this.root, [item], () => liftItem(item))); }
  /** An empty item goes, and Delete at the end of the last nested one brings the next to it: Firefox loses the caret there. */
  #eraseItem(item: HTMLElement, forward: boolean): boolean {
    const bare = isBare(item);
    if (!bare && !(forward && !item.nextElementSibling && atEdge(item, true))) return false;
    const block = this.block;
    const items: HTMLElement[] = [...(block?.querySelectorAll('li') ?? [])];
    const beside = items[items.indexOf(item) + (forward ? 1 : -1)];
    const next = beside ?? block?.nextElementSibling;
    if (!next || !(bare || beside)) return false;
    this.change(() => {
      const caret = document.getSelection();
      if (!bare) {
        const at = endOfWords(item);
        item.childNodes[at]?.remove();
        item.append(...next.childNodes);
        dropItem(next);
        caret?.collapse(item, at);
        return;
      }
      dropItem(item);
      if (beside) caret?.collapse(beside, forward ? 0 : endOfWords(beside)); else caretToStart(next);
    });
    return true;
  }
  #enter(block: HTMLElement): boolean {
    if (block.tagName === 'PRE') { this.#enterCode(block); return true; }
    if (!document.getSelection()?.isCollapsed) return false;
    const item = this.inside('li, pre, table');
    if (item?.tagName === 'LI') {
      // Browsers differ on how an empty item leaves its list, and on the words of an item with others nested in it.
      if (isBare(item)) { if (canIndent(item, true)) this.change(() => { indentItem(item, true); caretToEnd(item); }); else this.#lift(item); return true; }
      if (![...item.childNodes].some(isNested)) return false;
      this.change(() => splitLine(item));
      return true;
    }
    if (!atEdge(block, true)) {
      // Firefox makes one quote of two lines, the others two quotes.
      if (item || !/^(?:BLOCKQUOTE|ASIDE)$/.test(block.tagName)) return false;
      this.change(() => splitLine(block));
      return true;
    }
    if (/^(?:H[1-4]|BLOCKQUOTE|ASIDE)$/.test(block.tagName)) { this.#newLine(block); return true; }
    const line = block.tagName === 'P' ? block.textContent ?? '' : '';
    const fence = /^```([\w+-]*)$/.exec(line);
    if (!fence && !/^(?:---|\*\*\*|___)$/.test(line)) return false;
    this.change(() => {
      block.replaceChildren();
      if (!fence) { block.before(document.createElement('hr')); caretToStart(block); return; }
      const [pre] = turnInto([block], 'code');
      if (pre && fence[1]) pre.setAttribute('data-lang', fence[1].toLowerCase());
      if (pre) caretToStart(pre);
    });
    return true;
  }
  #enterCode(pre: HTMLElement) {
    const { text, start, end } = codeSelection(pre);
    const rest = text.slice(end);
    // Enter on an empty last line leaves the code. (The line break that ends a text gives no line of its own.)
    if (start !== end || text[start - 1] !== '\n' || (rest && (rest !== '\n' || pre.querySelector('br')))) { this.#type(pre, '\n'); return; }
    this.change(() => {
      writeCode(pre, text.slice(0, start - 1) + rest, 0);
      if (!pre.nextElementSibling || !isEmptyLine(pre.nextElementSibling)) pre.after(emptyLine());
      caretToStart(pre.nextElementSibling ?? pre);
    });
  }
  /** Tab moves an item, a line of code or on to the next cell. Where there is nothing to move, it leaves the editor. */
  #tab(block: HTMLElement, back: boolean): boolean {
    if (block.tagName === 'PRE') {
      const { text, start, end } = codeSelection(block);
      if (start === end && !back) { this.#type(block, '  '); return true; }
      const moved = indentLines(text, start, end, back);
      if (moved.text === text) return false;
      this.change(() => writeCode(block, moved.text, moved.start, moved.end));
      return true;
    }
    if (block instanceof HTMLTableElement) {
      const cells = [...block.querySelectorAll<HTMLTableCellElement>('td, th')];
      const here = this.inside('td, th');
      const at = cells.findIndex((cell) => cell === here);
      const [cell, next] = [cells[at], cells[at + (back ? -1 : 1)]];
      if (!cell || (back && !next)) return false;
      if (next) caretToEnd(next); else this.change(() => caretToStart(addRow(block, cell)));
      return true;
    }
    const selection = document.getSelection();
    const items = selection ? itemsIn(selection.getRangeAt(0), block) : [];
    if (!items[0] || !canIndent(items[0], back)) return false;
    const at = selectionIn(this.root);
    this.change(() => { for (const li of items) indentItem(li, back); restore(this.root, at); });
    return true;
  }
  /** The browser is about to change the text. On a phone, Delete and Backspace are only known from here. */
  beforeInput(e: InputEvent) {
    const erase = /^delete.*(Backward|Forward)$/.exec(e.inputType);
    if (erase && this.erase(erase[1] === 'Forward')) e.preventDefault();
    // What is typed goes after a chosen block, not in its place. (WebKit knows only the old place by now, so it is written here.)
    else if (this.#chosen && /^insert(?:Text|Paragraph|LineBreak)$/.test(e.inputType)) { e.preventDefault(); this.#newLine(this.#chosen, e.data ?? ''); }
    // While a phone's keyboard suggests words, its Enter has no name in `keydown`.
    else if (e.inputType === 'insertParagraph' && this.block && this.#enter(this.block)) e.preventDefault();
  }
  /** Letters are about to be put together (an input method). */
  compose() { if (this.#chosen) this.#newLine(this.#chosen); }
  /** The browser changed the text: tidy up, and turn a line that begins like Markdown into its block. */
  input(e: InputEvent) {
    // Dragged text is moved in two steps, and this is only the first: tidied now, its place could be gone for the second.
    if (e.inputType === 'deleteByDrag') { setTimeout(() => this.change(() => {})); return; }
    this.tidy();
    const { block } = this;
    // A new item of a checklist starts unticked: the one after the caret, or the empty one left before it.
    const item = e.inputType === 'insertParagraph' ? this.inside('li') : undefined;
    for (const li of [item, item?.previousElementSibling]) if (li && isBare(li)) li.removeAttribute('data-checked');
    const start = block?.tagName === 'P' && /^insert(?:Composition)?Text$/.test(e.inputType) && /\s$/.test(e.data ?? '') ? textBefore(block) : '';
    const kind = kindTyped(start);
    if (block && kind) {
      // Undo gives the typed characters back.
      this.remember();
      this.change(() => {
        const end = pointIn(block, start.length);
        const typed = document.createRange();
        typed.setStart(block, 0);
        if (end) typed.setEnd(...end);
        typed.deleteContents();
        keepSelection(this.root, [block], () => turnInto([block], kind));
      });
      return;
    }
    clearTimeout(this.#typing);
    // Typing is one step of undo per pause, not per letter.
    this.#typing = window.setTimeout(() => this.#flush(), e.inputType === 'insertText' && e.data !== ' ' ? 600 : 0);
    this.#around.changed();
  }
}
