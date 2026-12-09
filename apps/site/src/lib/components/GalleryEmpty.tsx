import type { JSX } from 'fyrqo'
import type { Snippet } from '#lib/snippet.ts'
import { icon } from '@prismora/icons'
import { search } from '#lib/site-icons.ts'

export function GalleryEmpty(props: {
    query: string; category: string; noun: readonly [one: string, many: string]; all?: string;
    /** Clears the search and the category. */
    reset: () => void;
    /** A hint under the message. */
    children?: JSX.Element;
  }) {
  'use island';
  /** What a gallery shows when the search and the category leave nothing: the same on every gallery (Prismora's empty state). */
  return (
    <><div class="pm-empty-state gallery-empty" data-bordered><span class="pm-empty-state-icon" aria-hidden="true" innerHTML={icon(search)} />
<p class="pm-empty-state-title">No{' '}{props.noun[0]}{' '}matches{props.query.trim() ? ` “${props.query.trim()}”` : ''}{props.category === (props.all ?? 'All') ? '' : ` in ${props.category}`}.</p>
{(props.children) ? (<><p class="pm-empty-state-description">{props.children}</p></>) : null}
<div class="pm-empty-state-actions"><button class="pm-button" type="button" data-variant="outline" data-tone="neutral" onClick={props.reset}>Show all{' '}{props.noun[1]}</button></div></div></>
  )
}
