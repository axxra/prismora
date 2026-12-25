import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import { watchMotion } from '../reduced-motion';
import typewriterCss from '../styles/typewriter';

const wordList = {
  fromAttribute: (v: string | null): string[] => {
    const t = (v ?? '').trim();
    if (t.startsWith('[')) { try { return (JSON.parse(t) as unknown[]).map(String); } catch { return []; } }
    return t ? t.split('|').map((s) => s.trim()).filter(Boolean) : [];
  },
};
/** Letters as a reader counts them, so an emoji or an accented letter is typed in one step. */
const letters = (text: string): string[] => {
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: 'grapheme' }) => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter;
  return Seg ? Array.from(new Seg(undefined, { granularity: 'grapheme' }).segment(text), (s) => s.segment) : Array.from(text);
};

export interface PmTypewriterEvents {
  'pm-change': { index: number; word: string | undefined };
  'pm-finish': void;
}

/**
 * Typewriter: types a phrase, holds it, deletes it and types the next one, for the changing word in a headline.
 *
 * It is inline text: put it inside a heading or a sentence. Screen readers get all the phrases once, as plain text
 * (or `label`), not letter by letter. It starts with the first phrase in full, waits offscreen or in a hidden tab, and
 * with reduced motion (the system setting, or `motion="none"` / `"reduced"`) it shows the first phrase and stays
 * still. Between phrases only the letters that differ are retyped. A "Pause" button appears on keyboard focus (the name
 * of a heading or a link around it stays its words), and after the last letter the cursor stops blinking.
 * @tag pm-typewriter
 * @fires pm-change - A phrase was typed in full.
 * @fires pm-finish - With `once`: the last phrase was typed.
 * @csspart cursor - The blinking cursor.
 * @example <h1>Build apps that are <pm-typewriter words="fast|accessible|yours"></pm-typewriter></h1>
 */
export class PmTypewriter extends PmElement<PmTypewriterEvents> {
  static override componentName = 'typewriter';
  static override styles = [...PmElement.styles, typewriterCss, css`:host { display: inline; } .sr { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }`];
  static override properties: PropertyDeclarations = {
    words: { type: Array, converter: wordList }, speed: { type: Number }, deleteSpeed: { type: Number, attribute: 'delete-speed' }, hold: { type: Number },
    once: { type: Boolean }, paused: { type: Boolean, reflect: true }, noCursor: { type: Boolean, attribute: 'no-cursor' }, label: {},
    _text: { state: true }, _busy: { state: true },
  };
  /** The phrases: `words="fast|accessible|yours"`, a JSON array, or an array as a property. */
  declare words: string[];
  /** Milliseconds per typed letter (default 70). */
  declare speed: number;
  /** Milliseconds per deleted letter (default 35). */
  declare deleteSpeed: number;
  /** How long a finished phrase stays, in milliseconds (default 1800). */
  declare hold: number;
  /** Stop at the last phrase instead of starting over. */
  declare once: boolean;
  /** Stopped. Set it, or call `stop()` and `play()`. */
  declare paused: boolean;
  /** Hide the cursor. */
  declare noCursor: boolean;
  /** Text for screen readers instead of the list of phrases. */
  declare label?: string | undefined;
  declare _text: string;
  declare _busy: boolean;

  #index = 0;
  #count = 0;
  #phase: 'hold' | 'delete' | 'type' | 'done' = 'hold';
  #timer?: ReturnType<typeof setTimeout> | undefined;
  #unwatch?: () => void;
  #active = false;
  #still = false;

  constructor() {
    super();
    this.words = []; this.speed = 70; this.deleteSpeed = 35; this.hold = 1800;
    this.once = false; this.paused = false; this.noCursor = false; this._text = ''; this._busy = false;
  }

  /** Stop typing. */
  stop() { this.paused = true; }
  /** Go on typing. */
  play() { this.paused = false; }

  override connectedCallback() {
    super.connectedCallback();
    this.#unwatch = watchMotion(this, (visible, still) => {
      this.#active = visible && !still;
      this.#still = still;
      if (still && this.#phase !== 'done') this.#first();
      this.requestUpdate();
      this.#run();
    });
  }
  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#unwatch?.();
    clearTimeout(this.#timer);
    this.#timer = undefined;
  }
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (changed.has('words')) this.#first();
  }
  #first() {
    this.#index = 0; this.#phase = 'hold';
    this._text = this.words[0] ?? '';
    this.#count = letters(this._text).length;
  }
  protected override updated(changed: PropertyValues<this>) {
    if (changed.has('words') || changed.has('paused')) { clearTimeout(this.#timer); this.#timer = undefined; this.#run(); }
  }

  #run() {
    const on = this.isConnected && !this.paused && this.#active && this.words.length > 1 && this.#phase !== 'done';
    if (!on) { clearTimeout(this.#timer); this.#timer = undefined; this._busy = false; return; }
    if (this.#timer === undefined) this.#timer = setTimeout(() => this.#step(), this.#phase === 'hold' ? this.hold : this.speed);
  }

  #step() {
    this.#timer = undefined;
    const word = letters(this.words[this.#index] ?? '');
    const nextIndex = (this.#index + 1) % this.words.length;
    let wait = this.speed;
    if (this.#phase === 'hold') {
      this.#phase = 'delete';
      wait = this.deleteSpeed;
    } else if (this.#phase === 'delete') {
      const next = letters(this.words[nextIndex] ?? '');
      let same = 0;
      while (same < word.length && same < next.length && word[same] === next[same]) same++;
      if (this.#count > same) { this.#count--; wait = this.deleteSpeed; }
      else { this.#index = nextIndex; this.#phase = 'type'; }
    } else if (this.#phase === 'type') {
      if (this.#count < word.length) this.#count++;
      if (this.#count >= word.length) {
        this.emit('pm-change', { index: this.#index, word: this.words[this.#index] });
        const last = this.once && this.#index === this.words.length - 1;
        this.#phase = last ? 'done' : 'hold';
        if (last) this.emit('pm-finish');
        wait = this.hold;
      }
    }
    this._text = letters(this.words[this.#index] ?? '').slice(0, this.#count).join('');
    this._busy = this.#phase === 'type' || this.#phase === 'delete';
    if (this.#phase === 'done') { this._busy = false; return; }
    this.#timer = setTimeout(() => this.#step(), wait);
  }

  /** Pause stands under the words, which may be at the end of a line: it is moved as far as it takes to stay in the page. */
  #inside = ({ currentTarget: button }: Event) => {
    if (!(button instanceof HTMLElement)) return;
    button.style.marginInlineStart = '';
    const { left, right } = button.getBoundingClientRect();
    button.style.marginInlineStart = `${Math.min(0, left, document.documentElement.clientWidth - right)}px`;
  };

  override render() {
    const ends = this.words.length < 2 || this.#phase === 'done';
    const words = this.label ?? this.words.join(', ');
    const button = !ends && !this.#still;
    // A heading, a link or a cell is named from what is in it, and the name of a button in it would be part of that. What
    // has a name of its own gives that name and nothing of its content (accname 1.2, steps 2D and 2F): so the words
    // are the name of a group, and the button stays what it is, in the heading and for everybody.
    // The same steady cursor while typing and while motion is suspended.
    return html`<span class="pm-typewriter" role=${button ? 'group' : nothing} aria-label=${button ? words : nothing} ?data-busy=${this._busy || this.paused || !this.#active} ?data-ends=${ends}><span class="sr">${words}</span><span aria-hidden="true">${this._text}</span>${
      this.noCursor ? nothing : html`<span class="pm-typewriter-cursor" part="cursor" aria-hidden="true"></span>`}${
      button ? html`<button type="button" class="pm-typewriter-toggle" @focus=${this.#inside} @click=${() => { this.paused = !this.paused; }}>${translate(this, this.paused ? 'Play' : 'Pause')}</button>` : nothing}</span>`;
  }
}

defineElement('pm-typewriter', PmTypewriter);

declare global {
  interface HTMLElementTagNameMap {
    'pm-typewriter': PmTypewriter;
  }
}
