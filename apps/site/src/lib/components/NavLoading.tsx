import './NavLoading.css'
import { computed } from 'fyrqo'
import { state, watch } from '#lib/reactive.ts'
import { navigating, page } from '#lib/app-state.ts'
import { BrandIcon } from '#lib/components/BrandIcon.tsx'
import { COLORS } from '@prismora/brand'

type Stage = 'idle' | 'bar' | 'veil';

export function NavLoading() {
  'use island';
  /**
     * What the site shows while the next page loads. A quick page shows nothing. Prismora's busy bar runs along the
     * top edge (data-busy, set by followNavigation in SiteChrome); past 450 ms a veil settles over the content with the Prismora prism in the
     * middle, light passing through its faces in turn. The header and the tab bar stay above the veil and take taps, so
     * choosing another page takes over at once; the veil itself lets every click through.
     */
    
    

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
    <><div class="nav-loading s-nav-loading" data-stage={stage.value} style={{ "--brand": COLORS.seed }}><div class="nav-loading-veil" aria-hidden="true"><BrandIcon id="nl" class="nav-loading-mark" size={64}>
<linearGradient id="nl-sheen" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="white" stop-opacity="0" /><stop offset="0.5" stop-color="white" stop-opacity=".75" /><stop offset="1" stop-color="white" stop-opacity="0" /></linearGradient>
{/* A band of light sweeping across the glass. */}
<rect class="sheen" x="-24" y="0" width="20" height="64" fill="url(#nl-sheen)" transform="skewX(-18)" /></BrandIcon>
{/* The spectrum leaving the prism. */}
<span class="nav-loading-beam" style={{ "--beam": beam }}></span></div>
<p class="pm-visually-hidden" role="status">{stage.value === 'idle' ? '' : 'Loading page'}</p></div></>
  )
}
