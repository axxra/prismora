import { endless } from '../attribute-properties';
import { appUrl } from '../safe-url';
import { defaultMessage, msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement } from '../base';
import { focused } from '../focused';
import { defineShadow as defineElement } from '../register';
import paginationCss from '../styles/pagination';
import { lineIcon } from '../named-icon';
import { AFTER, BEFORE } from '../shapes';

type Item = number | 'gap';

/** Page numbers to show: first/last `boundaries`, `siblings` around the current page, gaps in between. */
export function pageItems(page: number, pages: number, siblings = 1, boundaries = 1): Item[] {
  const set = new Set<number>();
  // Above this a number and the next one are the same, and no loop gets to its end.
  pages = Math.min(pages, Number.MAX_SAFE_INTEGER);
  const few = (n: number) => (n >= 0 ? Math.min(100, n) : 1);
  const near = few(siblings), ends = few(boundaries);
  const add = (from: number, to: number) => {
    for (let i = Math.max(1, from); i <= Math.min(to, pages); i++) set.add(i);
  };
  add(1, ends);
  add(pages - ends + 1, pages);
  add(page - near, page + near);
  const sorted = [...set].sort((a, b) => a - b);
  const out: Item[] = [];
  sorted.forEach((n, i) => {
    const prev = sorted[i - 1];
    if (prev !== undefined && n - prev === 2) out.push(prev + 1);
    else if (prev !== undefined && n - prev > 2) out.push('gap');
    out.push(n);
  });
  return out;
}

export interface PmPaginationEvents { 'pm-change': { page: number } }

/**
 * Pagination. Give `pages`, or `total` items with `page-size`. Buttons by default; links with `href-template`.
 * @tag pm-pagination
 * @fires pm-change - Page changed.
 * @csspart page - A page button, and the buttons to the page before and the next one.
 * @example <pm-pagination page="4" pages="12"></pm-pagination>
 */
export class PmPagination extends PmElement<PmPaginationEvents> {
  static override componentName = 'pagination';
  static override styles = [...PmElement.styles, paginationCss, css`:host { display: block; }`];
  static override properties: PropertyDeclarations = { prevLabel: { attribute: 'prev-label' }, nextLabel: { attribute: 'next-label' },
    page: { type: Number, converter: endless, reflect: true },
    pages: { type: Number },
    total: { type: Number },
    pageSize: { type: Number, converter: endless, attribute: 'page-size' },
    siblings: { type: Number, converter: endless },
    boundaries: { type: Number, converter: endless },
    variant: { reflect: true },
    hrefTemplate: { attribute: 'href-template' },
    label: {},
    disabled: { type: Boolean, reflect: true },
    size: { reflect: true },
  };
  /** Current page (1-based). */
  declare page: number;
  /** Text of the previous button (default "Previous"; its name is "Previous page"), for another language. */
  declare prevLabel?: string | undefined;
  /** Text of the next button (default "Next"; its name is "Next page"). */
  declare nextLabel?: string | undefined;
  /** Number of pages (or use `total` + `page-size`). */
  declare pages?: number | undefined;
  /** Total number of items. */
  declare total?: number | undefined;
  /** Rows per page, used with `total` to count pages. */
  declare pageSize: number;
  /** Pages shown either side of the current one. */
  declare siblings: number;
  /** Pages always shown at the start and end. */
  declare boundaries: number;
  /** `simple`: Previous · Page x of y · Next. */
  declare variant: 'full' | 'simple';
  /** Render links, e.g. "?page={page}". */
  declare hrefTemplate?: string | undefined;
  declare label: string;
  /** Every page control is disabled (e.g. while a page loads). */
  declare disabled: boolean;
  /** Control size. */
  declare size?: 'sm' | 'md' | 'lg' | undefined;

  constructor() {
    super();
    this.page = 1;
    this.pageSize = 10;
    this.siblings = 1;
    this.boundaries = 1;
    this.variant = 'full';
    this.label = 'Pagination';
    this.disabled = false;
  }

  get pageCount(): number {
    return Math.min(Number.MAX_SAFE_INTEGER, Math.max(1, Math.ceil(this.pages ?? (this.total ?? 0) / Math.max(1, this.pageSize)) || 1));
  }

  /** Go to a page (clamped) and emit pm-change. */
  goTo(page: number) {
    const p = Math.min(this.pageCount, Math.max(1, Math.round(page)));
    if (p === this.page) return;
    this.#pressed = this.matches(':focus-within');
    this.page = p;
    this.emit('pm-change', { page: p });
  }
  /** The page is turned from in here: what was pressed can be another page's control now, or be off or gone. */
  #pressed = false;
  protected override updated() {
    const nav = this.renderRoot.querySelector('.pm-pagination');
    if (!this.#pressed || !nav) return;
    this.#pressed = false;
    // The app has put the focus elsewhere, on the first of the new rows.
    const at = focused();
    if (at && at !== document.body && at.getRootNode() !== this.renderRoot) return;
    const arrows = [nav.firstElementChild, nav.lastElementChild];
    // An arrow keeps the focus while it works. Else the open page has it, or the other arrow where no numbers are seen.
    for (const el of [arrows.find((a) => a?.matches(':focus')), nav.querySelector('[aria-current]'), ...arrows]) {
      if (!(el instanceof HTMLElement) || el.matches(':disabled')) continue;
      el.focus();
      if (el.matches(':focus')) return;
    }
  }

  #item(page: number, content: unknown, opts: { label?: string; disabled?: boolean; current?: boolean; dir?: string } = {}) {
    const disabled = this.disabled || opts.disabled;
    if (this.hrefTemplate && !disabled && !opts.current) {
      return html`<a class="pm-page-btn" part="page" href=${appUrl(this.hrefTemplate.replace('{page}', String(page))) ?? nothing} aria-label=${opts.label ?? nothing}
        @click=${(e: MouseEvent) => {
          if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          this.goTo(page); }}>${content}</a>`;
    }
    return html`<button type="button" class="pm-page-btn" part="page" aria-label=${opts.label ?? nothing}
      aria-current=${opts.current ? 'page' : nothing} ?disabled=${disabled} @click=${() => !opts.current && this.goTo(page)}>${content}</button>`;
  }

  override render() {
    const n = this.pageCount;
    const page = Math.min(n, Math.max(1, Math.round(this.page) || 1));
    const prev = this.#item(page - 1, html`${lineIcon(BEFORE)}<span>${this.prevLabel ?? translate(this, 'Previous')}</span>`, { label: this.prevLabel ?? translate(this, 'Previous page'), disabled: page <= 1 });
    const next = this.#item(page + 1, html`<span>${this.nextLabel ?? translate(this, 'Next')}</span>${lineIcon(AFTER)}`, { label: this.nextLabel ?? translate(this, 'Next page'), disabled: page >= n });
    const status = translate(this, 'Page {page} of {total}', { page, total: n });
    const middle = this.variant === 'simple'
      ? html`<span class="pm-page-status" aria-live="polite">${status}</span>`
      : pageItems(page, n, this.siblings, this.boundaries).map((it) => it === 'gap'
          ? html`<span class="pm-page-gap" aria-hidden="true">…</span>`
          : this.#item(it, it, { label: translate(this, 'Page {page}', { page: it }), current: it === page }));
    // Phones: numbers collapse to "x / n" (CSS), same markup. It is read as the simple variant is.
    const compact = this.variant === 'simple' ? nothing : html`<span class="pm-page-status pm-page-compact" aria-live="polite"><span aria-hidden="true">${page} / ${n}</span><span class="pm-visually-hidden">${status}</span></span>`;
    return html`<nav class="pm-pagination" part="base" aria-label=${defaultMessage(this, 'label', this.label, 'Pagination')} data-size=${this.size ?? nothing}>${prev}${middle}${compact}${next}</nav>`;
  }
}

defineElement('pm-pagination', PmPagination);

declare global {
  interface HTMLElementTagNameMap {
    'pm-pagination': PmPagination;
  }
}
