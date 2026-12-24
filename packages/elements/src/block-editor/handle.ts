/** What the handle asks of the editor. */
export interface HandleHost {
  locked(): boolean;
  /** The block the handle goes back to when the pointer has left. */
  resting(): HTMLElement | undefined;
  /** The handle stands beside another block. */
  named(): void;
  /** It was pressed. */
  pressed(): void;
  /** A block is dragged now: what is open over the text closes. */
  dragging(): void;
  /** It was dropped before or after another one. */
  dropped(block: HTMLElement, beside: Element, after: boolean): void;
}

/** The handle beside a block: drag it to move the block, press it for the menu of the block. */
export class Handle {
  /** The block it stands beside. */
  block: HTMLElement | undefined;
  readonly #button: HTMLElement;
  /** The line that shows where a dragged block goes. */
  readonly #line: HTMLElement;
  readonly #shell: HTMLElement;
  readonly #root: HTMLElement;
  readonly #host: HandleHost;
  #dragging = false;
  #moved = false;
  /** A mouse is over the editor: the handle follows it, and not the caret. */
  #hovered = false;

  constructor(button: HTMLElement, line: HTMLElement, shell: HTMLElement, root: HTMLElement, host: HandleHost) {
    this.#button = button;
    this.#line = line;
    this.#shell = shell;
    this.#root = root;
    this.#host = host;
    shell.addEventListener('pointermove', (e) => this.#hover(e));
    shell.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.#hovered = true; });
    shell.addEventListener('pointerleave', () => { this.#hovered = false; if (!this.#dragging) this.show(host.resting()); });
    button.addEventListener('pointerdown', (e) => this.#press(e));
    button.addEventListener('click', () => { if (!this.#moved) host.pressed(); });
  }

  /** The caret went to another block. */
  follow(block: HTMLElement | undefined) { if (!this.#dragging && !this.#hovered) this.show(block); }

  #hover(e: PointerEvent) {
    // A mouse moving over the editor is in it, also when it got there without an enter event (a menu over the
    // editor closed under it): the handle then follows the pointer, not a later caret move.
    if (e.pointerType === 'mouse') this.#hovered = true;
    if (this.#dragging || this.#host.locked() || (e.target instanceof Node && this.#button.contains(e.target))) return;
    const doc = this.#root.getBoundingClientRect();
    if (e.clientX < doc.left - 48 || e.clientX > doc.right) return;
    // The block level with the pointer, even when the pointer is in the gutter.
    for (const block of this.#root.children) {
      const box = block.getBoundingClientRect();
      if (block instanceof HTMLElement && e.clientY >= box.top - 4 && e.clientY <= box.bottom + 4) { this.show(block); return; }
    }
  }

  show(block: HTMLElement | undefined) {
    if (!block || this.#host.locked() || !this.#root.contains(block)) { if (!this.#dragging) this.#button.hidden = true; return; }
    this.block = block;
    const shell = this.#shell.getBoundingClientRect();
    const box = block.getBoundingClientRect();
    const line = parseFloat(getComputedStyle(block).lineHeight) || 24;
    const rtl = getComputedStyle(this.#root).direction === 'rtl';
    this.#button.hidden = false;
    // Centred on the first line, just before the block: its size is the stylesheet's (larger for a finger).
    this.#button.style.top = `${Math.round(box.top - shell.top + Math.min(line, box.height) / 2 - this.#button.offsetHeight / 2)}px`;
    this.#button.style.insetInlineStart = `${Math.round((rtl ? shell.right - box.right : box.left - shell.left) - (this.#button.offsetWidth || 24) - 6)}px`;
    this.#host.named();
  }

  #press(e: PointerEvent) {
    const { block } = this;
    if (e.button !== 0 || !block || this.#host.locked()) return;
    // The text keeps the focus and its selection.
    e.preventDefault();
    this.#moved = false;
    this.#button.setPointerCapture(e.pointerId);
    let target: { el: Element; after: boolean } | undefined;
    const done = new AbortController();
    const move = ({ clientY }: PointerEvent) => {
      if (!this.#moved) {
        if (Math.abs(clientY - e.clientY) < 5) return;
        this.#moved = this.#dragging = true;
        block.setAttribute('data-dragging', '');
        this.#host.dragging();
      }
      const others = [...this.#root.children].filter((other) => other !== block);
      const below = others.find((other) => { const box = other.getBoundingClientRect(); return clientY < box.top + box.height / 2; });
      const last = others.at(-1);
      target = below ? { el: below, after: false } : last && { el: last, after: true };
      if (target) {
        const box = target.el.getBoundingClientRect();
        this.#line.hidden = false;
        this.#line.style.top = `${Math.round((target.after ? box.bottom : box.top) - this.#shell.getBoundingClientRect().top - 2)}px`;
      }
      // Near the edges of the window the page scrolls along.
      if (clientY < 60) scrollBy(0, -12); else if (clientY > innerHeight - 60) scrollBy(0, 12);
    };
    const end = (up: PointerEvent) => {
      done.abort();
      this.#line.hidden = true;
      block.removeAttribute('data-dragging');
      this.#dragging = false;
      if (this.#moved && target && up.type === 'pointerup') this.#host.dropped(block, target.el, target.after);
      this.show(block);
      // The click that follows a drag does not open the menu.
      setTimeout(() => { this.#moved = false; });
    };
    const { signal } = done;
    this.#button.addEventListener('pointermove', move, { signal });
    this.#button.addEventListener('pointerup', end, { signal });
    this.#button.addEventListener('pointercancel', end, { signal });
  }
}
