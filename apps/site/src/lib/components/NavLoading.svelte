<script lang="ts">
  /**
   * What the site shows while the next page loads. A quick page shows nothing. Past 120 ms Prismora's indeterminate
   * progress bar runs along the top edge; past 450 ms a veil settles over the content with the Prismora prism in the
   * middle, light passing through its faces in turn. The header and the tab bar stay above the veil and take taps, so
   * choosing another page takes over at once; the veil itself lets every click through.
   */
  import { navigating, page } from '$app/state';
  import { COLORS, EDGES, FACETS, OUTLINE, SPARK } from '@prismora/brand';

  /** A brand gradient's stops (@prismora/brand), evenly spaced. */
  const stops = (c: readonly string[]) => c.map((color, i) => ({ color, at: c.length === 1 ? 0 : i / (c.length - 1) }));
  /** The spectrum leaving the prism: the brand's colours, round to the first again so it loops. */
  const beam = [COLORS.left[1], COLORS.left[2], COLORS.bottom[1], COLORS.bottom[2], COLORS.left[1]].join(', ');

  type Stage = 'idle' | 'bar' | 'veil';
  let stage = $state<Stage>('idle');

  /** Another page is being opened (a change of hash or query on the same page is not). */
  const loading = $derived(!!navigating.to && navigating.to.url.pathname !== page.url.pathname);

  $effect(() => {
    if (!loading) { stage = 'idle'; return; }
    const bar = setTimeout(() => (stage = 'bar'), 120);
    const veil = setTimeout(() => (stage = 'veil'), 450);
    return () => { clearTimeout(bar); clearTimeout(veil); };
  });
</script>

<div class="nav-loading" data-stage={stage}>
  {#if stage !== 'idle'}
    <progress class="pm-progress nav-loading-bar" data-size="sm" aria-label="Loading page"></progress>
  {/if}
  <div class="nav-loading-veil" aria-hidden="true">
    <svg class="nav-loading-mark" viewBox="0 0 64 64" width="64" height="64" style:--brand={COLORS.seed}>
      <defs>
        <clipPath id="nl-clip"><path d={OUTLINE} /></clipPath>
        <linearGradient id="nl-l" x1="20" y1="10" x2="18" y2="50" gradientUnits="userSpaceOnUse">{#each stops(COLORS.left) as s (s.at)}<stop offset={s.at} stop-color={s.color} />{/each}</linearGradient>
        <linearGradient id="nl-r" x1="34" y1="8" x2="56" y2="50" gradientUnits="userSpaceOnUse">{#each stops(COLORS.right) as s (s.at)}<stop offset={s.at} stop-color={s.color} />{/each}</linearGradient>
        <linearGradient id="nl-b" x1="6" y1="53" x2="58" y2="45" gradientUnits="userSpaceOnUse">{#each stops(COLORS.bottom) as s (s.at)}<stop offset={s.at} stop-color={s.color} />{/each}</linearGradient>
        <linearGradient id="nl-sheen" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="white" stop-opacity="0" /><stop offset="0.5" stop-color="white" stop-opacity=".75" /><stop offset="1" stop-color="white" stop-opacity="0" /></linearGradient>
      </defs>
      <g clip-path="url(#nl-clip)">
        <path class="face f1" d={FACETS.left} fill="url(#nl-l)" />
        <path class="face f2" d={FACETS.right} fill="url(#nl-r)" />
        <path class="face f3" d={FACETS.bottom} fill="url(#nl-b)" />
        <path d={EDGES} stroke="white" stroke-opacity=".6" stroke-width="1.1" stroke-linecap="round" fill="none" />
        <!-- A band of light sweeping across the glass. -->
        <rect class="sheen" x="-24" y="0" width="20" height="64" fill="url(#nl-sheen)" transform="skewX(-18)" />
      </g>
      <path class="spark" d={SPARK} fill={COLORS.spark} />
    </svg>
    <!-- The spectrum leaving the prism. -->
    <span class="nav-loading-beam" style:--beam={beam}></span>
  </div>
  <p class="pm-visually-hidden" role="status">{stage === 'idle' ? '' : 'Loading page'}</p>
</div>

<style>
  .nav-loading-bar {
    position: fixed;
    inset: 0 0 auto;
    z-index: calc(var(--pm-z-sticky) + 2);
    border-radius: 0;
    box-shadow: none;
    background-color: transparent;
    pointer-events: none;
  }
  /* Under the header, above the tab bar (native mode): the page's own area. */
  .nav-loading-veil {
    position: fixed;
    inset: var(--site-header) 0 var(--pm-bottom-inset, 0px);
    z-index: var(--pm-z-sticky);
    display: grid;
    place-content: center;
    justify-items: center;
    gap: var(--pm-space-4);
    background: color-mix(in oklab, var(--pm-sf-page) 55%, transparent);
    -webkit-backdrop-filter: blur(var(--pm-space-1-5)) saturate(1.2);
    backdrop-filter: blur(var(--pm-space-1-5)) saturate(1.2);
    pointer-events: none;
    opacity: 0;
    visibility: hidden;
    transition: opacity var(--pm-duration-normal) var(--pm-ease-standard), visibility 0s var(--pm-duration-normal);
  }
  [data-stage='veil'] .nav-loading-veil { opacity: 1; visibility: visible; transition: opacity var(--pm-duration-moderate) var(--pm-ease-standard), visibility 0s; }

  .nav-loading-mark {
    inline-size: var(--pm-space-16);
    block-size: var(--pm-space-16);
    overflow: visible;
    filter: drop-shadow(0 var(--pm-space-2-5) var(--pm-space-6) color-mix(in oklab, var(--brand) 35%, transparent));
    scale: 0.9;
    transition: scale var(--pm-duration-moderate) var(--pm-ease-standard);
  }
  [data-stage='veil'] .nav-loading-mark { scale: 1; }
  .nav-loading-beam {
    inline-size: calc(var(--pm-space-16) + var(--pm-space-12));
    block-size: var(--pm-space-0-5);
    border-radius: var(--pm-radius-full);
    background: linear-gradient(90deg, var(--beam)) 0 0 / 200% 100%;
    opacity: 0.85;
  }

  @media (prefers-reduced-motion: no-preference) {
    :root:not([data-motion='none'], [data-motion='reduced']) [data-stage='veil'] {
      /* Light passes through the faces in turn: left, right, base. */
      & .face { animation: nl-face 1.5s var(--pm-ease-standard) infinite; }
      & .f2 { animation-delay: 0.25s; }
      & .f3 { animation-delay: 0.5s; }
      & .sheen { animation: nl-sheen 1.5s var(--pm-ease-standard) infinite; }
      & .spark { transform-box: fill-box; transform-origin: center; animation: nl-spark 1.5s ease-in-out infinite; }
      & .nav-loading-mark { animation: nl-float 3s ease-in-out infinite; }
      & .nav-loading-beam { animation: nl-beam 1.5s linear infinite; }
    }
  }
  @keyframes nl-face { 0%, 100% { opacity: 0.45; } 35% { opacity: 1; } }
  @keyframes nl-sheen { from { translate: 0 0; } to { translate: 96px 0; } }
  @keyframes nl-spark { 0%, 100% { scale: 0.6; rotate: 0deg; opacity: 0.6; } 50% { scale: 1.15; rotate: 90deg; opacity: 1; } }
  @keyframes nl-float { 0%, 100% { translate: 0 0; } 50% { translate: 0 calc(-1 * var(--pm-space-1)); } }
  @keyframes nl-beam { from { background-position: 0 0; } to { background-position: -200% 0; } }
</style>
