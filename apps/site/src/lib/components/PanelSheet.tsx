import type { JSX } from 'fyrqo'
import { activate } from '#lib/elements.ts'
import type { Snippet } from '#lib/snippet.ts'
import { openHash, overlayLeft } from '#lib/app-state.ts'
import { prefersReducedMotion } from '@prismora/elements/utils/dom'

/** Where the content of a drawer goes: its child outside the footer. */
const BODY = ':scope > :not([slot])';
/** The sheet `id`. Its element can still be on its way: until it is registered, the drawer has no methods. */
const sheetOf = (id: string): Partial<HTMLElementTagNameMap['pm-drawer']> & HTMLElement | undefined => [...document.querySelectorAll('pm-drawer')].find((el) => el.id === id);
  /**
   * Opens the sheet `id` (a `<pm-drawer>`), once its element is registered. A panel that is inline on wide screens
   * (`sheet={{ below }}`) has its content moved into the sheet first; closing the sheet puts it back.
   */
  export function openSheet(id: string): void {
    void activate(sheetOf(id), (drawer) => {
      const inline = drawer.dataset.inline ? document.getElementById(drawer.dataset.inline) : null;
      const body = drawer.querySelector(BODY);
      if (inline && body && inline.childNodes.length) body.append(...inline.childNodes);
      void drawer.show?.();
    });
  }
  /** A sheet with content moved in by `openSheet` closed (its `pm-close`): the content goes back to its place. */
  export function putBackSheet(e: Event): void {
    const drawer = e.currentTarget;
    if (!(drawer instanceof HTMLElement)) return;
    const inline = drawer.dataset.inline ? document.getElementById(drawer.dataset.inline) : null;
    const body = drawer.querySelector(BODY);
    if (inline && body) inline.append(...body.childNodes);
  }
  /** Closes the sheet `id`. */
  export function closeSheet(id: string): void {
    void sheetOf(id)?.hide?.();
  }
  /** Whether the sheet `id` is open. */
  export const sheetOpen = (id: string): boolean => sheetOf(id)?.open === true;
  /**
   * Goes to a place on this page that was chosen inside the open sheet `sheet`, in this order: the sheet closes (it
   * is modal: the place would open behind it), its history entry is left (see `overlayLeft`: the choice then adds one
   * entry, and Back from it is the page as it was), the address gets the #hash and the page scrolls there, and the
   * focus goes to the place, which the closed sheet had returned to its button.
   */
  export async function chooseInSheet(sheet: string, id: string): Promise<void> {
    await sheetOf(sheet)?.hide?.();
    await overlayLeft();
    openHash(id);
    const place = document.getElementById(id);
    if (!place) return;
    if (!place.hasAttribute('tabindex') && !place.matches('a, button, input, select, textarea')) place.setAttribute('tabindex', '-1');
    place.focus({ preventScroll: true });
  }

export function PanelSheet(props: {
    /**
     * `true`: always a sheet. `{ below: 62 }`: inline from that width (rem) up, a sheet below it, chosen by CSS
     * (site.css `.site-from-*`) so the first paint fits the screen; the content is rendered once and moves into the
     * sheet while it is open.
     */
    id: string; title: string; sheet: boolean | { below: 62 | 80 }; peek?: boolean; actions?: Snippet; children: JSX.Element;
  }) {
  'use island';
  /**
     * A panel of the page that is a bottom sheet on a phone: beside the content (or wherever it is placed) on a wide
     * screen; narrower, Prismora's own bottom drawer (`<pm-drawer side="bottom">`: grab handle, swipe down to close,
     * a header with the title and the close button, a body that scrolls and a footer), as tall as its content.
     * Open it with `openSheet(id)`. `actions` go in the drawer's footer. `peek` keeps the page visible and undimmed
     * above it, for controls whose effect you watch (a playground's props): opening it brings the page's
     * `[data-peek-target]` (the preview) up under the header, and the sheet stops short of it.
     */
    

    

    function onOpen() {
      if (!(props.peek ?? false)) return;
      const target = document.querySelector<HTMLElement>('[data-peek-target]');
      if (!target) return;
      const header = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0;
      const top = target.getBoundingClientRect().top - header - 8;
      if (Math.abs(top) > 4) scrollBy({ top, behavior: prefersReducedMotion() ? 'instant' : 'smooth' });
    }
    const below = typeof props.sheet === 'object' ? props.sheet.below : undefined;
  return (
    <>
{(below !== undefined) ? (<>{/* No component class (s-…) here or on the drawer: the page's own style scope would end above its content. */}
<div class={`pm-contents site-from-${below}`} id={`${props.id}-inline`}>{props.children}</div>
<pm-drawer data-defer-elements class={`site-panel-sheet site-below-${below}`} id={props.id} side="bottom" heading={props.title} data-inline={`${props.id}-inline`} data-peek={(props.peek ?? false) ? '' : undefined} onPm-open={onOpen} onPm-close={putBackSheet}><div class="site-panel-body"></div>
{(props.actions) ? (<><div class="pm-cluster" slot="footer">{props.actions()}</div></>) : null}</pm-drawer></>) : (props.sheet) ? (<><pm-drawer data-defer-elements class="site-panel-sheet" id={props.id} side="bottom" heading={props.title} data-peek={(props.peek ?? false) ? '' : undefined} onPm-open={onOpen}><div class="site-panel-body">{props.children}</div>
{(props.actions) ? (<><div class="pm-cluster" slot="footer">{props.actions()}</div></>) : null}</pm-drawer></>) : (<>{props.children}</>)}</>
  )
}
