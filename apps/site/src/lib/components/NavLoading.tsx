import './NavLoading.css'
import { computed } from 'fyrqo'
import { each, state, watch } from '#lib/reactive.ts'
import { navigating, page } from '#lib/app-state.ts'
import { COLORS, EDGES, FACETS, OUTLINE, SPARK } from '@prismora/brand'

type Stage = 'idle' | 'bar' | 'veil';

export function NavLoading(props: Record<string, any>) {
  'use island';
  /**
     * What the site shows while the next page loads. A quick page shows nothing. Past 120 ms Prismora's indeterminate
     * progress bar runs along the top edge; past 450 ms a veil settles over the content with the Prismora prism in the
     * middle, light passing through its faces in turn. The header and the tab bar stay above the veil and take taps, so
     * choosing another page takes over at once; the veil itself lets every click through.
     */
    
    

    /** A brand gradient's stops (@prismora/brand), evenly spaced. */
    const stops = (c: readonly string[]) => c.map((color, i) => ({ color, at: c.length === 1 ? 0 : i / (c.length - 1) }));
    /** The spectrum leaving the prism: the brand's colours, round to the first again so it loops. */
    const beam = [COLORS.left[1], COLORS.left[2], COLORS.bottom[1], COLORS.bottom[2], COLORS.left[1]].join(', ');

    
    const stage = state<Stage>('idle');

    /** Another page is being opened (a change of hash or query on the same page is not). */
    const loading = computed(() => !!navigating.to && navigating.to.url.pathname !== page.url.pathname);

    watch(() => {
      if (!loading.value) { stage.value = 'idle'; return; }
      const bar = setTimeout(() => (stage.value = 'bar'), 120);
      const veil = setTimeout(() => (stage.value = 'veil'), 450);
      return () => { clearTimeout(bar); clearTimeout(veil); };
    });
  return (
    <><div class="nav-loading s-nav-loading" data-stage={stage.value}>{(stage.value !== 'idle') ? (<><progress class="pm-progress nav-loading-bar" data-size="sm" aria-label="Loading page"></progress></>) : null}
<div class="nav-loading-veil" aria-hidden="true"><svg class="nav-loading-mark" viewBox="0 0 64 64" width="64" height="64" style={{ "--brand": COLORS.seed }}><defs><clipPath id="nl-clip"><path d={OUTLINE}></path></clipPath>{' '}
<linearGradient id="nl-l" x1="20" y1="10" x2="18" y2="50" gradientUnits="userSpaceOnUse">{each(stops(COLORS.left), (s) => (<><stop offset={s.at} stop-color={s.color}></stop></>))}</linearGradient>{' '}
<linearGradient id="nl-r" x1="34" y1="8" x2="56" y2="50" gradientUnits="userSpaceOnUse">{each(stops(COLORS.right), (s) => (<><stop offset={s.at} stop-color={s.color}></stop></>))}</linearGradient>{' '}
<linearGradient id="nl-b" x1="6" y1="53" x2="58" y2="45" gradientUnits="userSpaceOnUse">{each(stops(COLORS.bottom), (s) => (<><stop offset={s.at} stop-color={s.color}></stop></>))}</linearGradient>{' '}
<linearGradient id="nl-sheen" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="white" stop-opacity="0"></stop><stop offset="0.5" stop-color="white" stop-opacity=".75"></stop><stop offset="1" stop-color="white" stop-opacity="0"></stop></linearGradient></defs>{' '}
<g clip-path="url(#nl-clip)"><path class="face f1" d={FACETS.left} fill="url(#nl-l)"></path>{' '}
<path class="face f2" d={FACETS.right} fill="url(#nl-r)"></path>{' '}
<path class="face f3" d={FACETS.bottom} fill="url(#nl-b)"></path>{' '}
<path d={EDGES} stroke="white" stroke-opacity=".6" stroke-width="1.1" stroke-linecap="round" fill="none"></path>
{/* A band of light sweeping across the glass. */}
<rect class="sheen" x="-24" y="0" width="20" height="64" fill="url(#nl-sheen)" transform="skewX(-18)"></rect></g>{' '}
<path class="spark" d={SPARK} fill={COLORS.spark}></path></svg>
{/* The spectrum leaving the prism. */}
<span class="nav-loading-beam" style={{ "--beam": beam }}></span></div>
<p class="pm-visually-hidden" role="status">{stage.value === 'idle' ? '' : 'Loading page'}</p></div></>
  )
}
