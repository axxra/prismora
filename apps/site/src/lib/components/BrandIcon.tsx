import type { JSX } from 'fyrqo'
import { COLORS, EDGES, FACETS, OUTLINE, SPARK } from '@prismora/brand'
import { each } from '#lib/reactive.ts'

/** A brand gradient's stops, evenly spaced. */
const stops = (colors: readonly string[]) => colors.map((color, i) => ({ color, at: i / (colors.length - 1) }))

/**
 * The Prismora mark, drawn in the page from the geometry of `@prismora/brand`: no request, and there with the first
 * paint. Decorative: the name stands beside it, or on the link around it. `id` names its gradients, so each mark of a
 * page has its own. The children are drawn on the glass, within its outline.
 */
export function BrandIcon(props: { id: string; size: number; class?: string; children?: JSX.Element }) {
  const { id } = props
  return (
    <svg class={props.class} viewBox="0 0 64 64" width={props.size} height={props.size} aria-hidden="true">
      <defs>
        <clipPath id={`${id}-clip`}><path d={OUTLINE} /></clipPath>
        <linearGradient id={`${id}-l`} x1="20" y1="10" x2="18" y2="50" gradientUnits="userSpaceOnUse">{each(stops(COLORS.left), (s) => <stop offset={s.at} stop-color={s.color} />)}</linearGradient>
        <linearGradient id={`${id}-r`} x1="34" y1="8" x2="56" y2="50" gradientUnits="userSpaceOnUse">{each(stops(COLORS.right), (s) => <stop offset={s.at} stop-color={s.color} />)}</linearGradient>
        <linearGradient id={`${id}-b`} x1="6" y1="53" x2="58" y2="45" gradientUnits="userSpaceOnUse">{each(stops(COLORS.bottom), (s) => <stop offset={s.at} stop-color={s.color} />)}</linearGradient>
      </defs>
      <g clip-path={`url(#${id}-clip)`}>
        <path class="face f1" d={FACETS.left} fill={`url(#${id}-l)`} />
        <path class="face f2" d={FACETS.right} fill={`url(#${id}-r)`} />
        <path class="face f3" d={FACETS.bottom} fill={`url(#${id}-b)`} />
        <path d={EDGES} stroke="#fff" stroke-opacity=".6" stroke-width="1.1" stroke-linecap="round" />
        {props.children}
      </g>
      <path class="spark" d={SPARK} fill={COLORS.spark} />
    </svg>
  )
}
