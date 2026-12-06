<script lang="ts">
  /**
   * What the site shows while the next page loads. A quick page shows nothing. Past 120 ms Prismora's indeterminate
   * progress bar runs along the top edge; past 450 ms a veil settles over the content with the Prismora prism in the
   * middle, light passing through its faces in turn. The header and the tab bar stay above the veil and take taps, so
   * choosing another page takes over at once; the veil itself lets every click through.
   */
  import { navigating, page } from '$app/state';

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
    <svg class="nav-loading-mark" viewBox="0 0 64 64" width="64" height="64">
      <defs>
        <clipPath id="nl-clip"><path d="M34.70 9.79 L56.30 48.21 Q59 53 53.50 53.00 L10.50 53.00 Q5 53 7.70 48.21 L29.30 9.79 Q32 5 34.70 9.79Z" /></clipPath>
        <linearGradient id="nl-l" x1="20" y1="10" x2="18" y2="50" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffe0f1" /><stop offset="0.5" stop-color="#f08bd0" /><stop offset="1" stop-color="#b07cff" /></linearGradient>
        <linearGradient id="nl-r" x1="34" y1="8" x2="56" y2="50" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#a48bff" /><stop offset="1" stop-color="#4a2bd9" /></linearGradient>
        <linearGradient id="nl-b" x1="6" y1="53" x2="58" y2="45" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#7c5cff" /><stop offset="0.5" stop-color="#3f8dff" /><stop offset="1" stop-color="#2fd6e8" /></linearGradient>
        <linearGradient id="nl-sheen" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0" /><stop offset="0.5" stop-color="#fff" stop-opacity=".75" /><stop offset="1" stop-color="#fff" stop-opacity="0" /></linearGradient>
      </defs>
      <g clip-path="url(#nl-clip)">
        <path class="face f1" d="M32 0 L0 58 L32 39.5 Z" fill="url(#nl-l)" />
        <path class="face f2" d="M32 0 L64 58 L32 39.5 Z" fill="url(#nl-r)" />
        <path class="face f3" d="M0 58 L64 58 L32 39.5 Z" fill="url(#nl-b)" />
        <path d="M32 39.5 L32 4 M32 39.5 L6 53 M32 39.5 L58 53" stroke="#fff" stroke-opacity=".6" stroke-width="1.1" stroke-linecap="round" fill="none" />
        <!-- A band of light sweeping across the glass. -->
        <rect class="sheen" x="-24" y="0" width="20" height="64" fill="url(#nl-sheen)" transform="skewX(-18)" />
      </g>
      <path class="spark" d="M51 6 Q51.6 10.4 56 11 Q51.6 11.6 51 16 Q50.4 11.6 46 11 Q50.4 10.4 51 6 Z" fill="#ffd34d" />
    </svg>
    <!-- The spectrum leaving the prism. -->
    <span class="nav-loading-beam"></span>
  </div>
  <p class="pm-visually-hidden" role="status">{stage === 'idle' ? '' : 'Loading page'}</p>
</div>

<style>
  .nav-loading-bar {
    position: fixed;
    inset: 0 0 auto;
    z-index: calc(var(--pm-z-sticky) + 2);
    --_h: 3px;
    border-radius: 0;
    box-shadow: none;
    background-color: transparent;
    pointer-events: none;
  }
  /* Under the header, above the tab bar (native mode): the page's own area. */
  .nav-loading-veil {
    position: fixed;
    inset: calc(3.75rem + 1px) 0 var(--pm-bottom-inset, 0px);
    z-index: var(--pm-z-sticky);
    display: grid;
    place-content: center;
    justify-items: center;
    gap: var(--pm-space-4);
    background: color-mix(in oklab, var(--pm-sf-page) 55%, transparent);
    -webkit-backdrop-filter: blur(6px) saturate(1.2);
    backdrop-filter: blur(6px) saturate(1.2);
    pointer-events: none;
    opacity: 0;
    visibility: hidden;
    transition: opacity 180ms var(--pm-ease-standard), visibility 0s 180ms;
  }
  [data-stage='veil'] .nav-loading-veil { opacity: 1; visibility: visible; transition: opacity 240ms var(--pm-ease-standard), visibility 0s; }

  .nav-loading-mark {
    inline-size: 4rem;
    block-size: 4rem;
    overflow: visible;
    filter: drop-shadow(0 10px 24px color-mix(in oklab, #7c5cff 35%, transparent));
    scale: 0.9;
    transition: scale 320ms var(--pm-ease-standard);
  }
  [data-stage='veil'] .nav-loading-mark { scale: 1; }
  .nav-loading-beam {
    inline-size: 7rem;
    block-size: 3px;
    border-radius: 999px;
    background: linear-gradient(90deg, #f08bd0, #b07cff, #3f8dff, #2fd6e8, #f08bd0) 0 0 / 200% 100%;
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
  @keyframes nl-float { 0%, 100% { translate: 0 0; } 50% { translate: 0 -4px; } }
  @keyframes nl-beam { from { background-position: 0 0; } to { background-position: -200% 0; } }
</style>
