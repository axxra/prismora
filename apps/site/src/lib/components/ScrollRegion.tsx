import type { JSX } from 'fyrqo'
import { attach } from '#lib/reactive.ts'
import type { Snippet } from '#lib/snippet.ts'
import { scrollable } from '#lib/scrollable.ts'

export function ScrollRegion(props: { label: string; class?: string; children: JSX.Element }) {
  'use island';

  return (
    <>{/* A horizontally scrollable region (wide tables, code). While its content is wider than it, it takes keyboard focus so
  keyboard users can scroll it (WCAG 2.1.1; axe "scrollable-region-focusable"); it is a labelled region so screen
  readers announce what it is. */}

<div class={(props.class ?? 'pm-table-scroll')} role="region" aria-label={props.label} ref={attach(scrollable)}>{props.children}</div></>
  )
}
