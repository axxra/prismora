import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import { placeIndicator } from '../indicator';
import { builtIn } from '../locale';
import { beforePaint } from '../look';
import { reducedMotion } from '../reduced-motion';
import tocCss from '../styles/toc';
import { followHeadings } from '../utils/dom';
import { arrowIcon } from '../named-icon';

export interface PmTocEvents {
  /** `id` is the section now being read (its heading's id). */
  'pm-change': { id: string };
}

/** The id a link points to (`#a%20b` is the element with the id `a b`). */
const target = (link: Element): string => {
  const id = link.getAttribute('href')?.slice(1) ?? '';
  try { return decodeURIComponent(id); } catch { return id; }
};

/**
 * On this page: the links to an article's sections, with the section being read marked as the page scrolls.
 *
 * It wraps the plain-HTML list the server writes (`<nav class="pm-toc">` of `<a href="#id">` links), which works and
 * is drawn without JavaScript. Once defined it marks the link of the section in view with `aria-current="location"`,
 * slides an indicator to it with the motion vocabulary, and scrolls the box it scrolls in (never the page) to keep
 * that link in sight in a long list. A subsection's link takes `data-level="3"`.
 *
 * `collapse` makes it a disclosure: one button naming the list and the section being read, which opens the links
 * under it; choosing a link closes it. Give it a media query to collapse on narrow screens only
 * (`collapse="(width < 72rem)"`), or no value to collapse everywhere. A page that rewrites the links (a client
 * router moving to the next article) is followed: the element marks the new links as soon as they are in.
 * @tag pm-toc
 * @slot - The list: a `<nav class="pm-toc">` of `<a href="#id">` links.
 * @csspart toggle - The disclosure's button (with `collapse`).
 * @csspart list - The box of the links, which draws the indicator.
 * @fires pm-change - The section being read changed. The first one is told with the frame that shows the list.
 * @example <pm-toc collapse="(width < 72rem)"><nav class="pm-toc" aria-label="On this page"><a href="#install">Install</a><a href="#usage">Usage</a><a href="#options" data-level="3">Options</a></nav></pm-toc>
 */
export class PmToc extends PmElement<PmTocEvents> {
  static override componentName = 'toc';
  static override styles = [...PmElement.styles, tocCss, css`:host { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--pm-space-2); }`];
  static override properties: PropertyDeclarations = {
    label: {}, collapse: {}, offset: { type: Number }, open: { type: Boolean, reflect: true },
    _collapsed: { state: true }, _current: { state: true },
  };
  /** Text of the disclosure's button, before the section being read (default "On this page"). */
  declare label?: string | undefined;
  /** A disclosure instead of a list: a media query to do so only where it matches, or empty for always. */
  declare collapse?: string | undefined;
  /** Pixels below a heading's own scroll margin where its section counts as being read (default 0). */
  declare offset: number;
  /** The disclosure is open (with `collapse`). */
  declare open: boolean;
  declare _collapsed: boolean;
  declare _current: string;

  #internals = this.attachInternals?.();
  #currentId = '';
  #hrefs = '';
  #stopFollow?: (() => void) | undefined;
  #stopMedia?: (() => void) | undefined;
  #observer?: MutationObserver | undefined;
  #resize?: ResizeObserver | undefined;
  #queued = false;

  constructor() { super(); this.offset = 0; this.open = false; this._collapsed = false; this._current = ''; }

  /** The links, in order. */
  get links(): HTMLAnchorElement[] { return [...this.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')]; }

  override connectedCallback() {
    super.connectedCallback();
    // A framework or router that rewrites the links (or takes the marks off) is followed.
    this.#observer = new MutationObserver(() => this.#later());
    this.#observer.observe(this, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['href', 'aria-current'] });
    this.#follow();
    this.#watchMedia();
    if (this.hasUpdated) this.#observe();
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#observer?.disconnect();
    this.#resize?.disconnect();
    this.#stopFollow?.();
    this.#stopMedia?.();
    this.#stopFollow = this.#stopMedia = undefined;
    this.#hrefs = '';
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    if (changed.has('collapse') && this.isConnected) this.#watchMedia();
    if (changed.has('offset') && this.isConnected) { this.#hrefs = ''; this.#follow(); }
  }

  protected override firstUpdated(): void { this.#observe(); }

  #observe() {
    const list = this.renderRoot.querySelector<HTMLElement>('.pm-toc-list');
    if (list && typeof ResizeObserver === 'function') {
      this.#resize = new ResizeObserver(() => this.#look()?.());
      this.#resize.observe(list);
    }
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    try { this.#internals?.states?.[this._collapsed ? 'add' : 'delete']('collapsed'); } catch { /* states not supported */ }
  }

  /** Opens or closes the disclosure (with `collapse`). */
  toggle(open = !this.open) { this.open = open; }

  #later() {
    if (this.#queued) return;
    this.#queued = true;
    queueMicrotask(() => { this.#queued = false; this.#follow(); this.#mark(this.#currentId, false); });
  }

  /** (Re)starts following the headings when the links point elsewhere than before. */
  #follow() {
    const hrefs = this.links.map((a) => a.getAttribute('href')).join(' ');
    if (hrefs === this.#hrefs) return;
    this.#hrefs = hrefs;
    this.#stopFollow?.();
    this.#currentId = '';
    this.#stopFollow = followHeadings(this, { offset: this.offset, onChange: (id) => this.#mark(id, true) });
  }

  #watchMedia() {
    this.#stopMedia?.();
    this.#stopMedia = undefined;
    const query = this.collapse;
    if (query === undefined || query === null) { this._collapsed = false; return; }
    if (!query.trim() || typeof matchMedia !== 'function') { this._collapsed = true; return; }
    const mq = matchMedia(query);
    const on = () => { this._collapsed = mq.matches; };
    on();
    mq.addEventListener('change', on);
    this.#stopMedia = () => mq.removeEventListener('change', on);
  }

  /** Marks the link of section `id`; `moved` when the reader got there (not a re-mark after the links changed). */
  #mark(id: string, moved: boolean) {
    const changed = id !== this.#currentId;
    this.#currentId = id;
    let current: HTMLAnchorElement | undefined;
    for (const a of this.links) {
      if (id && target(a) === id) {
        current = a;
        if (a.getAttribute('aria-current') !== 'location') a.setAttribute('aria-current', 'location');
      } else if (a.hasAttribute('aria-current')) a.removeAttribute('aria-current');
    }
    this._current = current?.textContent?.trim() ?? '';
    // While the reader moves this runs in a frame. After a change of the links the place is known with the next one.
    if (moved || !current) this.#look()?.(); else beforePaint(this, this.#look);
    if (current && moved) this.#reveal(current);
    if (changed && id) this.emit('pm-change', { id }, { cancelable: false });
  }

  // The indicator is there from the start: once defined, the links give up their own mark to it (toc.css).
  #look = () => placeIndicator(this.renderRoot?.querySelector<HTMLElement>('.pm-toc-list'), this.links.find((a) => a.getAttribute('aria-current') === 'location'), true);

  /** Scrolls the box the list scrolls in, not the page, so the current link is in sight with a line around it. */
  #reveal(link: HTMLElement) {
    let box: Element | null = this.parentElement;
    while (box && box !== document.documentElement) {
      const { overflowY } = getComputedStyle(box);
      if (/auto|scroll/.test(overflowY) && box.scrollHeight > box.clientHeight + 1) break;
      box = builtIn(box, 'parentElement');
    }
    if (!box || box === document.documentElement) return;
    const b = box.getBoundingClientRect();
    const l = link.getBoundingClientRect();
    const room = l.height;
    const delta = l.top - room < b.top ? l.top - room - b.top : l.bottom + room > b.bottom ? l.bottom + room - b.bottom : 0;
    if (delta) box.scrollTo({ top: box.scrollTop + delta, behavior: reducedMotion(this) ? 'auto' : 'smooth' });
  }

  #onClick(e: Event) {
    // A link chosen in the open disclosure: the list makes way for the section it goes to.
    if (this._collapsed && e.target instanceof Element && e.target.closest('a[href]')) this.open = false;
  }

  override render() {
    const collapsed = this._collapsed;
    return html`${collapsed
      ? html`<button type="button" class="pm-toc-toggle" part="toggle" aria-expanded=${this.open ? 'true' : 'false'} aria-controls="list"
          @click=${() => this.toggle()}><span class="pm-toc-toggle-label">${this.label || translate(this, 'On this page')}</span>${this._current
            ? html`<span class="pm-toc-toggle-current">${this._current}</span>` : nothing}${arrowIcon()}</button>`
      : nothing}
      <div class="pm-toc-list" id="list" part="list" ?hidden=${collapsed && !this.open} @click=${this.#onClick}><slot></slot></div>`;
  }
}

defineElement('pm-toc', PmToc, [], [tocCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-toc': PmToc;
  }
}
