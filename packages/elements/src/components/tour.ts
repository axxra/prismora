import { watchLanguage } from '../watch-ancestors';
import { msg as translate } from '../messages';
import { SafeHTMLElement, defineElement, contextAttributes, type ContextProps } from '../light-element';
import { focused } from '../focused';
import { reducedMotion } from '../reduced-motion';
import buttonCss from '../styles/button';
import extrasCss from '../styles/extras';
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

/**
 * Product tour: a card that points at one part of the page at a time, with Back, Next and Skip.
 *
 * Give it `steps` and call `start()`, or use a button: `<pm-button commandfor="tour" command="--start">`. The highlighted element is scrolled into view, the rest of the page is
 * dimmed, focus moves into the card and returns to where it was when the tour ends. Escape skips the tour.
 * @tag pm-tour
 * @attr {TourStep[]} steps - JSON array of `{ target, title, text }` (also a property).
 * @attr {string} label - Accessible name of the tour (default "Tour").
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
    const c = (e as Event & { command?: string | undefined }).command;
    if (c === '--start') this.start(); else if (c === '--skip') this.skip();
  };
  disconnectedCallback() { this.#unwatch?.(); this.#end(); }
  attributeChangedCallback(_name: string, _old: string | null, text: string | null) { this.#read(text); }

  /** Start the tour at a step (default the first). */
  start(index = 0) {
    if (!this.#steps.length) return;
    if (!this.active) this.#returnTo = focused();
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
    const card = document.createElement('div');
    card.className = 'pm-tour-card';
    card.setAttribute('popover', 'manual');
    card.setAttribute('role', 'dialog');
    card.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); this.skip(); } });
    card.addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset['act'];
      if (act === 'next') this.next(); else if (act === 'back') this.back(); else if (act === 'skip') this.skip();
    });
    this.append(ring, card);
    this.#ring = ring; this.#card = card;
    addEventListener('resize', this.#place);
    addEventListener('scroll', this.#place, true);
  }
  #end() {
    if (!this.#card) return;
    removeEventListener('resize', this.#place);
    removeEventListener('scroll', this.#place, true);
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
    const card = this.#card!;
    const step = this.#steps[index]!;
    this.#index = index;
    const last = index === this.#steps.length - 1;
    const el = (tag: string, cls: string, text: string) => { const n = document.createElement(tag); n.className = cls; n.textContent = text; return n; };
    const button = (act: string, variant: string) => { const b = el('button', 'pm-button', '') as HTMLButtonElement; b.type = 'button'; b.dataset['act'] = act; b.dataset['size'] = 'sm'; b.dataset['variant'] = variant; if (variant !== 'solid') b.dataset['tone'] = 'neutral'; return b; };
    const foot = el('div', 'pm-tour-foot', '');
    foot.append(el('span', 'pm-tour-count', ''));
    if (!last) foot.append(button('skip', 'ghost'));
    if (index > 0) foot.append(button('back', 'outline'));
    const primary = button('next', 'solid');
    foot.append(primary);
    const title = el('h2', 'pm-tour-title', step.title);
    title.id = 'pm-tour-title';
    card.setAttribute('aria-labelledby', 'pm-tour-title');
    card.replaceChildren(title, ...(step.text ? [el('p', 'pm-tour-text', step.text)] : []), foot, el('span', 'pm-visually-hidden', ''));
    (card.lastElementChild as HTMLElement).setAttribute('aria-live', 'polite');
    this.#labels();
    this.#target()?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: reducedMotion(this) ? 'auto' : 'smooth' });
    try { if (!card.matches(':popover-open')) card.showPopover(); } catch { /* not connected */ }
    this.#place();
    primary.focus({ preventScroll: true });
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
