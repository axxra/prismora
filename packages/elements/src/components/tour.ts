import { closestTarget, commandOf } from '../event-target';
import { composing, held } from '../composing';
import { watchLanguage } from '../watch-ancestors';
import { msg as translate } from '../messages';
import { SafeHTMLElement, defineElement, contextAttributes, type ContextProps } from '../light-element';
import { announce } from '../announce';
import { focused, holdsFocus } from '../focused';
import { reducedMotion } from '../reduced-motion';
import { adoptShared } from '../register';
import buttonCss from '../styles/button';
import extrasCss from '../styles/extras';
import { escapeTaken, followModal, topModal } from '../top-layer';
import { attributeProperties, type AttributeProps } from '../attribute-properties';

export interface TourStep {
  /** CSS selector of the element this step points at. Without it (or when nothing matches) the card is centred. */
  target?: string | undefined;
  title: string;
  text?: string | undefined;
}

export interface PmTourEvents {
  'pm-step': { index: number; step: TourStep };
  'pm-finish': { index: number };
  'pm-skip': { index: number };
}

/** What can move the target: also the end of the transition of the dialog it is in. */
const MOVES = ['resize', 'scroll', 'pm-open-end'];

/**
 * Product tour: a card that points at one part of the page at a time, with Back, Next and Skip.
 *
 * Give it `steps` and call `start()`, or use a button: `<pm-button commandfor="tour" command="--start">`. The highlighted element is scrolled into view, the rest of the page is
 * dimmed, focus moves into the card and returns to where it was when the tour ends. Escape skips the tour. A step can
 * point into a dialog, one that opens during the tour too.
 * @tag pm-tour
 * @attr {TourStep[]} steps - JSON array of `{ target, title, text }` (also a property).
 * @attr {string} label - Accessible name of the tour, before the title of its step (default "Tour").
 * @fires pm-step - A step is shown.
 * @fires pm-finish - The last step was completed.
 * @fires pm-skip - The tour was closed early.
 * @example <pm-tour id="tour" steps='[{"target":"#new","title":"Create","text":"Start a project here."}]'></pm-tour>
 */
export class PmTour extends SafeHTMLElement<PmTourEvents> {
  /**
   * Type only: the events this element fires and their detail.
   * @ignore Not a property: it stays out of custom-elements.json.
   */
  declare readonly $events: PmTourEvents;
  static get observedAttributes() { return ['steps']; }
  #steps: TourStep[] = [];
  #index = -1;
  #card?: HTMLElement | undefined;
  #ring?: HTMLElement | undefined;
  #returnTo: Element | null = null;
  #unfollow?: VoidFunction | undefined;
  #raf = 0;

  /** The steps, in order. */
  get steps(): TourStep[] { return this.#steps; }
  set steps(v: TourStep[]) { this.#read(v); }
  /** A list of steps, or the JSON text of one, as in the attribute. */
  #read(v: unknown) {
    let list = v;
    if (typeof v === 'string') try { list = JSON.parse(v); } catch { /* no list */ }
    this.#steps = Array.isArray(list) ? list : [];
  }
  /** Index of the step being shown, or -1 when the tour is not running. */
  get index(): number { return this.#index; }
  get active(): boolean { return this.#index >= 0; }

  #unwatch?: VoidFunction;
  connectedCallback() {
    this.#unwatch = watchLanguage(this, () => this.#labels());
    // Invoker commands: <pm-button commandfor="tour" command="--start">
    this.addEventListener('command', this.#onCommand);
  }
  #onCommand = (e: Event) => {
    const c = commandOf(e);
    if (c === '--start') this.start(); else if (c === '--skip') this.skip();
  };
  disconnectedCallback() { this.#unwatch?.(); this.#end(); }
  attributeChangedCallback(_name: string, _old: string | null, text: string | null) { this.#read(text); }

  /** Start the tour at a step (default the first). */
  start(index = 0) {
    if (!this.#steps.length) return;
    this.#build();
    this.#show(Math.max(0, Math.min(index, this.#steps.length - 1)));
  }
  next() { if (this.#index >= this.#steps.length - 1) this.finish(); else this.#show(this.#index + 1); }
  back() { if (this.#index > 0) this.#show(this.#index - 1); }
  /** End the tour as completed. */
  finish() { const index = this.#index; if (index < 0) return; this.#end(); this.#notify('pm-finish', { index }); }
  /** End the tour early. */
  skip() { const index = this.#index; if (index < 0) return; this.#end(); this.#notify('pm-skip', { index }); }

  #notify<K extends keyof PmTourEvents>(name: K, detail: PmTourEvents[K]) { this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true })); }
  #build() {
    if (this.#card) return;
    const ring = document.createElement('div');
    ring.className = 'pm-tour-ring';
    ring.setAttribute('aria-hidden', 'true');
    ring.setAttribute('popover', 'manual');
    const card = document.createElement('div');
    card.className = card.id = 'pm-tour-card';
    card.setAttribute('popover', 'manual');
    card.setAttribute('role', 'dialog');
    // The name of the tour (its aria-label), then the title of the step.
    card.setAttribute('aria-labelledby', 'pm-tour-card pm-tour-title');
    card.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); this.skip(); } else held(e); });
    card.addEventListener('click', (e) => {
      const act = closestTarget(e, '[data-act]')?.dataset['act'];
      // The second press of a double click would skip a step, or end the tour with the last one unread.
      if (act === 'next') { if (e.detail < 2) this.next(); } else if (act === 'back') this.back(); else if (act === 'skip') this.skip();
    });
    this.#ring = ring; this.#card = card;
    for (const name of MOVES) addEventListener(name, this.#place, true);
    document.addEventListener('keydown', this.#onKey);
  }
  /** Escape when the focus has left the card, after a press beside it: what is open on the page closes first. */
  #onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || composing(e) || !this.#card || escapeTaken(e, this.#card)) return;
    e.preventDefault();
    this.skip();
  };
  /** Shown over all that is open, and in the modal dialog on top when there is one: beside it the card would be inert. */
  #put = (modal: Element | undefined) => {
    const card = this.#card, ring = this.#ring;
    if (!card || !ring) return;
    const root = modal?.getRootNode();
    if (root instanceof ShadowRoot) adoptShared([buttonCss, extrasCss], root);
    const had = holdsFocus(card);
    (modal ?? this).append(ring, card);
    try { ring.showPopover(); card.showPopover(); } catch { /* not connected */ }
    if (had) card.querySelector<HTMLElement>('[data-act="next"]')?.focus({ preventScroll: true });
    this.#target()?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: reducedMotion(this) ? 'auto' : 'smooth' });
    this.#place();
  };
  #end() {
    if (!this.#card) return;
    this.#unfollow?.();
    this.#unfollow = undefined;
    for (const name of MOVES) removeEventListener(name, this.#place, true);
    document.removeEventListener('keydown', this.#onKey);
    cancelAnimationFrame(this.#raf);
    try { this.#card.hidePopover(); } catch { /* not open */ }
    this.#card.remove(); this.#ring?.remove();
    this.#card = undefined; this.#ring = undefined; this.#index = -1;
    if (this.#returnTo instanceof HTMLElement) this.#returnTo.focus();
    this.#returnTo = null;
  }
  #target(): Element | null {
    const sel = this.#steps[this.#index]?.target;
    if (!sel) return null;
    try { const el = document.querySelector(sel); return el && el.getClientRects().length ? el : null; } catch { return null; }
  }
  #labels() {
    const card = this.#card;
    if (!card) return;
    card.setAttribute('aria-label', this.getAttribute('label') ?? translate(this, 'Tour'));
    const count = card.querySelector('.pm-tour-count');
    if (count) count.textContent = translate(this, '{count} of {total}', { count: this.#index + 1, total: this.#steps.length });
    for (const button of card.querySelectorAll<HTMLElement>('[data-act]')) {
      const action = button.dataset['act'];
      button.textContent = translate(this, action === 'skip' ? 'Skip' : action === 'back' ? 'Back' : this.#index === this.#steps.length - 1 ? 'Done' : 'Next');
    }
  }
  #show(index: number) {
    const card = this.#card;
    const step = this.#steps[index];
    if (!card || !step) return;
    const first = !this.active;
    this.#index = index;
    // Where the focus is before the card takes it: in a dialog that has opened since the tour began, too.
    const at = focused();
    if (at !== document.body && !card.contains(at)) this.#returnTo = at;
    const last = index === this.#steps.length - 1;
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text: string) => { const n = document.createElement(tag); n.className = cls; n.textContent = text; return n; };
    const button = (act: string, variant: string) => { const b = el('button', 'pm-button', ''); b.type = 'button'; b.dataset['act'] = act; b.dataset['size'] = 'sm'; b.dataset['variant'] = variant; if (variant !== 'solid') b.dataset['tone'] = 'neutral'; return b; };
    const foot = el('div', 'pm-tour-foot', '');
    const count = el('span', 'pm-tour-count', '');
    foot.append(count);
    if (!last) foot.append(button('skip', 'ghost'));
    if (index > 0) foot.append(button('back', 'outline'));
    const primary = button('next', 'solid');
    foot.append(primary);
    const title = el('h2', 'pm-tour-title', step.title);
    title.id = 'pm-tour-title';
    const text = el('p', 'pm-tour-text', step.text ?? '');
    text.id = 'pm-tour-text';
    if (step.text) card.setAttribute('aria-describedby', text.id); else card.removeAttribute('aria-describedby');
    card.replaceChildren(title, ...(step.text ? [text] : []), foot);
    this.#labels();
    if (this.#unfollow) this.#put(topModal()); else this.#unfollow = followModal(this.#put);
    primary.focus({ preventScroll: true });
    // A screen reader reads the card as the focus comes into it, not when the next step takes its place.
    if (!first) announce(topModal() ?? document.body, `${count.textContent}: ${step.title}. ${step.text ?? ''}`);
    this.#notify('pm-step', { index, step });
  }
  /** Put the ring on the target and the card next to it (below, above, or centred when there is no target). */
  #place = () => {
    cancelAnimationFrame(this.#raf);
    this.#raf = requestAnimationFrame(() => {
      const card = this.#card, ring = this.#ring;
      if (!card || !ring) return;
      const t = this.#target()?.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      if (!t) {
        Object.assign(ring.style, { top: '50%', left: '50%', width: '0px', height: '0px' });
        Object.assign(card.style, { top: `${Math.max(8, (innerHeight - c.height) / 2)}px`, left: `${Math.max(8, (innerWidth - c.width) / 2)}px` });
        return;
      }
      const pad = 6;
      Object.assign(ring.style, { top: `${t.top - pad}px`, left: `${t.left - pad}px`, width: `${t.width + pad * 2}px`, height: `${t.height + pad * 2}px` });
      const gap = 14;
      let top = t.bottom + gap;
      if (top + c.height > innerHeight - 8) top = t.top - c.height - gap;
      if (top < 8) top = Math.max(8, innerHeight - c.height - 8);
      const left = Math.max(8, Math.min(t.left + t.width / 2 - c.width / 2, innerWidth - c.width - 8));
      Object.assign(card.style, { top: `${top}px`, left: `${left}px` });
    });
  };
}

const TOUR_ATTRS = { label: String } as const;
export interface PmTour extends AttributeProps<typeof TOUR_ATTRS>, ContextProps {}
attributeProperties(PmTour, TOUR_ATTRS);
contextAttributes(PmTour);
defineElement('pm-tour', PmTour, [], [buttonCss, extrasCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-tour': PmTour;
  }
}
