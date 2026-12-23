/**
 * What a visitor did with an element before its script came.
 *
 * A field a server drew can be typed in, ticked or moved at once. What it holds then is the element's value, and the
 * application hears of it with the usual events, once it can: one that takes the page over itself comes after the
 * elements, writes the values the server had, then listens. So the events wait for its listener, and until then a
 * value the server had does not replace the visitor's.
 */
import { Served } from './hydration';

const NATIVE = 'input, textarea';
const STATE = ['value', 'checked'];

const isField = (el: Node | undefined): el is HTMLInputElement | HTMLTextAreaElement => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;

/** Typed in, ticked or moved: it holds something else than a new one with the server's value would. */
function used(el: Element): boolean {
  if (el instanceof HTMLInputElement && el.type === 'checkbox') return el.checked !== el.defaultChecked;
  const fresh = el.cloneNode();
  if (!isField(el) || !isField(fresh)) return false;
  fresh.value = el.defaultValue;
  return fresh.value !== el.value;
}

/** Keep what a control holds, the caret and a word being composed: what is written to it until it is let go is dropped. */
function freeze(el: Element): VoidFunction {
  for (const key of STATE) {
    const value: unknown = Reflect.get(el, key);
    Object.defineProperty(el, key, { configurable: true, get: () => value, set() {} });
  }
  return () => { for (const key of STATE) Reflect.deleteProperty(el, key); };
}

/** The same value, or both none at all. */
const same = (a: unknown, b: unknown) => String(a ?? '') === String(b ?? '');

/** An application that listens to the form or the document, not to the element: how long it gets once the page has loaded. */
const PATIENCE = 1000;

/** An element whose markup came from a server, until the application knows what a visitor did with it meanwhile. */
export class Visited extends Served {
  readonly #el: HTMLElement;
  readonly #props: PropertyKey[];
  /** The properties as the server had them, and as the visitor left them. */
  #drawn: unknown[] = [];
  #left: unknown[] = [];
  /** What to tell: the newest of each event. */
  #news: Map<string, VoidFunction> | undefined;
  #heard = false;
  /** Something is being done with the element now: what it holds is newer than `#left`. */
  #busy = false;
  readonly #gone = new AbortController();

  constructor(el: HTMLElement, props: PropertyKey[], done: VoidFunction) {
    super(el, props, done);
    this.#el = el;
    this.#props = props;
    const listen = el.addEventListener;
    Object.defineProperty(el, 'addEventListener', {
      configurable: true,
      value: (type: string, ...rest: [EventListener]) => {
        listen.call(el, type, ...rest);
        if (!type.startsWith('pm-')) return;
        this.#heard = true;
        if (this.#news) setTimeout(this.#tell);
      },
    });
  }

  override takeOver(root: ShadowRoot, draw: VoidFunction): void {
    const before = [...root.querySelectorAll(NATIVE)];
    const active = root.activeElement;
    // A range and a checkbox know no read-only: what the visitor did to one is not kept.
    const thaw = new Map(Reflect.get(this.#el, 'readonly') ? [] : before.filter(used).map((el) => [el, freeze(el)]));
    // What was opened or closed since the server wrote it stays so.
    const toggled = [...root.querySelectorAll('details')].filter((el) => el.open !== this.#el.hasAttribute('open'));
    super.takeOver(root, draw, toggled, () => {
      this.#left = this.#drawn = this.#values();
      const after = root.querySelectorAll(NATIVE);
      const changed = before.flatMap((el, i) => {
        thaw.get(el)?.();
        const now = after[i];
        if (now !== el && el === active && isField(now)) now.focus();
        if (!thaw.has(el) || !isField(now)) return [];
        if (now !== el) for (const key of STATE) Reflect.set(now, key, Reflect.get(el, key));
        return [now];
      });
      // Each says what happened to it, now that all of them hold what the visitor left there.
      for (const field of changed) {
        field.dispatchEvent(new Event('input', { bubbles: true }));
        // A text is finished when its field is left.
        if (!field.matches(':focus') || /^(checkbox|range)$/.test(field.type)) field.dispatchEvent(new Event('change', { bubbles: true }));
      }
      // One that is open from the start says so once: the element waits for that. A popover says it was opened.
      for (const el of root.querySelectorAll('details')) if (el.open || toggled.includes(el)) el.dispatchEvent(new Event('toggle'));
      for (const el of root.querySelectorAll('[popover]')) if (el.matches(':popover-open')) el.dispatchEvent(new ToggleEvent('toggle', { oldState: 'closed', newState: 'open' }));
      // A picture came, or failed, before the element listened. A drawing may have no width: ask whether it can be shown.
      for (const img of root.querySelectorAll('img')) if (img.complete && img.currentSrc) {
        const say = (type: string) => { img.dispatchEvent(new Event(type)); };
        if (img.naturalWidth) say('load'); else img.decode().then(() => say('load'), () => say('error'));
      }
      this.#left = this.#values();
      // Whether a picture came or failed takes a moment to find out: that is news too.
      if (this.#news?.size || root.querySelector('img') || !this.#left.every((value, i) => same(value, this.#drawn[i]))) this.#wait(); else this.#tell();
    });
    this.#news = new Map();
  }

  #values = () => this.#props.map((key): unknown => Reflect.get(this.#el, key));

  #wait() {
    const signal = this.#gone.signal;
    const busy = () => {
      this.#busy = true;
      setTimeout(() => { this.#left = this.#values(); this.#busy = false; });
    };
    for (const type of ['pointerdown', 'keydown', 'input', 'click']) this.#el.addEventListener(type, busy, { capture: true, signal });
    document.addEventListener('reset', busy, { capture: true, signal });
    const patiently = () => { setTimeout(this.#tell, PATIENCE); };
    if (this.#heard) setTimeout(this.#tell);
    else if (document.readyState === 'complete') patiently();
    else addEventListener('load', patiently, { once: true });
  }

  override later(type: string, tell: VoidFunction): boolean {
    if (!this.#news) return false;
    this.#news.delete(type);
    this.#news.set(type, tell);
    return true;
  }

  /** A value the server had came from an application that does not know the visitor's yet. */
  override keep(): void {
    if (this.#news && !this.#busy) this.#props.forEach((key, i) => {
      if (!same(this.#left[i], this.#drawn[i]) && same(Reflect.get(this.#el, key), this.#drawn[i])) Reflect.set(this.#el, key, this.#left[i]);
    });
  }

  #tell = () => {
    const news = this.#news;
    if (!news) return;
    this.#news = undefined;
    this.#gone.abort();
    Reflect.deleteProperty(this.#el, 'addEventListener');
    this.done();
    for (const tell of news.values()) tell();
  };
}
