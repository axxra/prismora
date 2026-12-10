import type { JSX } from 'fyrqo'
import './SideMenu.css'
import { attach, bindable, refTo } from '#lib/reactive.ts'
import type { Snippet } from '#lib/snippet.ts'
import { press } from '#lib/elements.ts'
import { chrome } from '#lib/chrome.ts'
import { icon } from '@prismora/icons'
import { menu } from '#lib/site-icons.ts'
import { openSheet, putBackSheet } from '#lib/components/PanelSheet.tsx'

export function SideMenu(props: {
    id: string; label: string; heading: string; button: string;
    head?: Snippet; foot?: Snippet; children: JSX.Element; navEl?: HTMLElement;
  }) {
  'use island';
  /**
     * The docs and component sidebars: Prismora's nav beside the page on wide screens; narrower, a floating action
     * button opens it in Prismora's drawer (from the start edge on the web, a bottom sheet in native mode), with the
     * title and close button in its header, the list scrolling in its body and `foot` in its footer.
     */
    const navEl = bindable(() => props.navEl);

    /** Opened: the current item in the middle of the list. */
    const onOpen = (e: Event) => (e.currentTarget as HTMLElement).querySelector('[aria-current="location"], [aria-current="true"], [aria-current="page"]')?.scrollIntoView({ block: 'center' });
  // The menu is in the page once: beside it from 52rem (site.css), and below that in the drawer, moved in while open.
  // CSS picks by the width, so the first paint fits the screen; `#<id>` is the menu, `#<id>-sheet` its drawer.
  return (
    <>
<div class="side-menu-inline s-side-menu site-from-52" id={`${props.id}-inline`}><nav class="pm-nav site-doc-nav s-side-menu" aria-label={props.label} id={props.id} ref={refTo(navEl)}>{props.head?.()}{props.children}</nav></div>
<pm-fab class="doc-menu-btn s-side-menu site-below-52" label={props.button} extended ref={attach(press(() => openSheet(`${props.id}-sheet`)))}><span slot="icon" innerHTML={icon(menu)} /></pm-fab>{' '}
<pm-drawer class="side-menu s-side-menu site-below-52" id={`${props.id}-sheet`} data-inline={`${props.id}-inline`} side={chrome.native ? 'bottom' : 'start'} heading={props.heading} onPm-open={onOpen} onPm-close={putBackSheet}><div class="panel-body"></div>
{(props.foot) ? (<><div class="side-menu-foot" slot="footer">{props.foot()}</div></>) : null}</pm-drawer></>
  )
}
