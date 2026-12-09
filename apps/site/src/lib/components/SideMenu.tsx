import type { JSX } from 'fyrqo'
import './SideMenu.css'
import { attach, bindable } from '#lib/reactive.ts'
import type { Snippet } from '#lib/snippet.ts'
import { press } from '#lib/elements.ts'
import { chrome } from '#lib/chrome.ts'
import { icon } from '@prismora/icons'
import { menu } from '#lib/site-icons.ts'
import { openSheet } from '#lib/components/PanelSheet.tsx'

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
  const list = () => (<><nav class="pm-nav site-doc-nav s-side-menu" aria-label={props.label} id={chrome.sidebar ? props.id : undefined} ref={(node$: Element) => { navEl.value = node$ as never }}>{props.head?.()}{props.children}</nav></>)
  return (
    <>
{(chrome.sidebar) ? (<>{list()}</>) : (<><pm-fab class="doc-menu-btn s-side-menu" label={props.button} extended ref={attach(press(() => openSheet(props.id)))}><span slot="icon" innerHTML={icon(menu)} /></pm-fab>{' '}
<pm-drawer class="side-menu s-side-menu" id={props.id} side={chrome.native ? 'bottom' : 'start'} heading={props.heading} onPm-open={onOpen}>{list()}
{(props.foot) ? (<><div class="side-menu-foot" slot="footer">{props.foot()}</div></>) : null}</pm-drawer></>)}</>
  )
}
