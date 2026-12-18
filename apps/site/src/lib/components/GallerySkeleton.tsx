import './GallerySkeleton.css'
import { computed } from 'fyrqo'
import { attach, each } from '#lib/reactive.ts'
import { motionInView } from '#lib/in-view.ts'

export function GallerySkeleton(props: { kind: 'page' | 'demo'; done?: boolean }) {
  /**
     * What a gallery card shows while its live preview loads: Prismora's skeleton shaped like what is coming (a page
     * with its bar, figures and panels laid out as Prismora's bento, as the dashboard template's own loading state is;
     * a few fields for a component), at the card's own size so it reads on every surface, then fading out once the
     * preview has drawn.
     */
  const done = computed(() => props.done ?? false)
  return (
    <><div class="sk s-gallery-skeleton" ref={attach((el) => done.value ? undefined : motionInView(el))} data-kind={props.kind} data-done={done.value ? '' : undefined} role={done.value ? undefined : 'status'} aria-label={done.value ? undefined : 'Loading preview'}>{(props.kind === 'page') ? (<><div class="pm-skeleton bar"></div>
<div class="pm-bento body">{each([0, 1, 2, 3], () => (<><div class="pm-skeleton" data-span="3"></div></>))}
<div class="pm-skeleton" data-span="8"></div>
<div class="pm-skeleton" data-span="4"></div></div></>) : (<><div class="pm-stack fields"><div class="pm-skeleton label" data-shape="text"></div>
<div class="pm-skeleton field"></div>
<div class="pm-skeleton label" data-shape="text"></div>
<div class="pm-skeleton field"></div></div></>)}</div></>
  )
}
