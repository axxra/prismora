import './GallerySkeleton.css'
import { each } from '#lib/reactive.ts'

export function GallerySkeleton(props: { kind: 'page' | 'demo'; done?: boolean }) {
  /**
     * What a gallery card shows while its live preview loads: Prismora's skeleton shaped like what is coming (a page
     * with its bar, sidebar, figures and rows for a template; a few fields for a component), at the card's own size so
     * it reads on every surface, then fading out once the preview has drawn.
     */
  return (
    <><div class="sk s-gallery-skeleton" data-kind={props.kind} data-done={(props.done ?? false) ? '' : undefined}>{(props.kind === 'page') ? (<><div class="pm-skeleton bar"></div>
<div class="body"><div class="side">{each([0, 1, 2, 3, 4], (i) => (<><div class="pm-skeleton" data-shape="text"></div></>))}</div>
<div class="main"><div class="pm-skeleton" data-shape="text" style={{ "inline-size": "40%" }}></div>
<div class="tiles">{each([0, 1, 2], (i) => (<><div class="pm-skeleton tile"></div></>))}</div>
<div class="pm-skeleton chart"></div></div></div></>) : (<><div class="fields"><div class="pm-skeleton" data-shape="text" style={{ "inline-size": "35%" }}></div>
<div class="pm-skeleton field"></div>
<div class="pm-skeleton" data-shape="text" style={{ "inline-size": "55%" }}></div>
<div class="pm-skeleton field" style={{ "inline-size": "70%" }}></div></div></>)}</div></>
  )
}
