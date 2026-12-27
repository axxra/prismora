import type { JSX } from 'fyrqo'
import './SideMenu.css'
import { attach, bindable, on, refTo } from '#lib/reactive.ts'
import type { Snippet } from '#lib/snippet.ts'
import { press } from '#lib/elements.ts'
import { chrome } from '#lib/chrome.ts'
import { icon } from '@prismora/icons'
import { menu } from '#lib/site-icons.ts'
import { placeChosen } from '#lib/app-state.ts'
import { chooseInSheet, openSheet, putBackSheet, sheetOpen } from '#lib/components/PanelSheet.tsx'

/**
 * The row of a menu that says most exactly where the reader is: the area being read, else the release shown (on the
 * changelog), else the page.
 */
export function deepestRow(menu: ParentNode): HTMLElement | null {
  for (const mark of ['location', 'true', 'page']) {
    const row = menu.querySelector<HTMLElement>(`[aria-current="${mark}"]`);
    if (row) return row;
  }
  return null;
}

/**
 * The box a menu scrolls in: the menu itself beside the page, the drawer's body when it is in the drawer (across its
 * shadow root). Never the page: a menu inside a box that does not scroll has nothing to bring in.
 */
function scrollerOf(nav: HTMLElement): HTMLElement | null {
  const scrolls = (el: Element) => el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY);
  if (scrolls(nav)) return nav;
  const drawer = nav.closest('pm-drawer');
  if (!drawer) return null;
  const up = (el: Element): Element | null => { const root = el.getRootNode(); return el.assignedSlot ?? el.parentElement ?? (root instanceof ShadowRoot ? root.host : null); };
  for (let el = up(nav); el && el !== drawer; el = up(el)) if (el instanceof HTMLElement && scrolls(el)) return el;
  return null;
}

/**
 * Brings the deepest marked row of a menu that scrolls on its own into the menu's view: the menu only (or the drawer
 * body it is in), never the page. A row that already shows whole is left where it is (so is the menu); one above or
 * below comes just inside the nearer edge, with the rows it is nested under when they fit with it. With `mark`, only
 * a row marked so (`aria-current="location"`: an area of the page) is brought in.
 */
export function revealRow(nav: HTMLElement, mark?: string): void {
  const row = deepestRow(nav);
  if (!row || (mark && row.getAttribute('aria-current') !== mark)) return;
  const scroller = scrollerOf(nav);
  if (!scroller) return;
  const style = getComputedStyle(scroller);
  const box = scroller.getBoundingClientRect();
  const top = box.top + scroller.clientTop + (Number.parseFloat(style.scrollPaddingTop) || 0);
  const bottom = box.top + scroller.clientTop + scroller.clientHeight - (Number.parseFloat(style.scrollPaddingBottom) || 0);
  const at = row.getBoundingClientRect();
  if (at.top >= top && at.bottom <= bottom) return;
  let first = at.top;
  for (let item = row.closest('.pm-nav-item')?.parentElement?.closest('.pm-nav-item'); item; item = item.parentElement?.closest('.pm-nav-item')) {
    const above = item.querySelector(':scope > .pm-nav-link')?.getBoundingClientRect().top;
    if (above === undefined || at.bottom - above > bottom - top) break;
    first = above;
  }
  if (first < top) scroller.scrollTop -= Math.ceil(top - first);
  else scroller.scrollTop += Math.ceil(at.bottom - bottom);
}

export function SideMenu(props: {
    id: string; label: string; heading: string; button: string;
    head?: Snippet; foot?: Snippet; children: JSX.Element; navEl?: HTMLElement | undefined;
  }) {
  'use island';
  /**
     * The docs and component sidebars: Prismora's nav beside the page on wide screens; narrower, a floating action
     * button opens it in Prismora's drawer (from the start edge on the web, a bottom sheet in native mode), with the
     * title and close button in its header, the list scrolling in its body and `foot` in its footer.
     */
    const navEl = bindable(() => props.navEl);

    /** Opened: the current item (the deepest that is marked) in the middle of the list. */
    const onOpen = (e: Event) => { if (e.currentTarget instanceof HTMLElement) deepestRow(e.currentTarget)?.scrollIntoView({ block: 'center' }); };
    /**
     * A place on this page chosen in the open drawer (a release of the changelog, an area of one): the drawer closes
     * and then the page goes there. Left to the browser, the place opened behind the drawer, which stayed open (only
     * a link to another page closed it), on top of the drawer's own history entry.
     */
    const choose = (drawer: HTMLElement) => on(drawer, 'click', (e) => {
      const id = sheetOpen(drawer.id) ? placeChosen(e) : undefined;
      if (!id) return;
      e.preventDefault();
      void chooseInSheet(drawer.id, id);
    });
  // The menu is in the page once: beside it from 52rem (site.css), and below that in the drawer, moved in while open.
  // CSS picks by the width, so the first paint fits the screen; `#<id>` is the menu, `#<id>-sheet` its drawer.
  return (
    <>
<div class="side-menu-inline s-side-menu site-from-52" id={`${props.id}-inline`}><nav class="pm-nav site-doc-nav s-side-menu" aria-label={props.label} id={props.id} ref={refTo(navEl)}>{props.head?.()}{props.children}</nav></div>
<pm-fab class="doc-menu-btn s-side-menu site-below-52" label={props.button} extended ref={attach(press(() => openSheet(`${props.id}-sheet`)))}><span slot="icon" innerHTML={icon(menu)} /></pm-fab>{' '}
<pm-drawer data-defer-elements class="side-menu s-side-menu site-below-52" id={`${props.id}-sheet`} data-inline={`${props.id}-inline`} side={chrome.native ? 'bottom' : 'start'} heading={props.heading} onPm-open={onOpen} onPm-close={putBackSheet} ref={attach(choose)}><div></div>
{(props.foot) ? (<><div class="side-menu-foot" slot="footer">{props.foot()}</div></>) : null}</pm-drawer></>
  )
}
