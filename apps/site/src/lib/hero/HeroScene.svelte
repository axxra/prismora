<script lang="ts">
  /**
   * Illustrated hero: white light enters the crystal and leaves as a spectrum that "becomes" UI.
   * The scene cycles real themes (data-theme), so the floating components recolour from one seed.
   * Decorative only (aria-hidden); motion runs only with prefers-reduced-motion: no-preference.
   */
  import { onMount } from 'svelte';
  import { EDGES, FACETS, OUTLINE, SPARK } from '@prismora/brand';

  const CYCLE = [
    { theme: 'default', seed: '#7c5cff' },
    { theme: 'ocean', seed: '#0ea5e9' },
    { theme: 'sunset', seed: '#f97316' },
    { theme: 'forest', seed: '#16a34a' },
    { theme: 'rose', seed: '#e11d48' },
  ];
  let i = $state(0);
  const cur = $derived(CYCLE[i]!);

  onMount(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      clearInterval(timer);
      if (!reduce.matches && document.documentElement.dataset.motion !== 'none') timer = setInterval(() => { if (!document.hidden) i = (i + 1) % CYCLE.length; }, 3200);
    };
    start();
    reduce.addEventListener('change', start);
    return () => { clearInterval(timer); reduce.removeEventListener('change', start); };
  });

  const RAYS = ['accent', 'secondary', 'success', 'info', 'warning'] as const;
</script>

<div class="scene" data-theme={cur.theme} aria-hidden="true">
  <svg class="art" viewBox="0 0 560 460">
    <defs>
      <clipPath id="hs-clip"><path d={OUTLINE} /></clipPath>
      <linearGradient id="hs-beam" x1="0" x2="1"><stop offset="0" stop-color="var(--pm-color-fg)" stop-opacity="0" /><stop offset="1" stop-color="var(--pm-color-fg)" stop-opacity=".9" /></linearGradient>
      <radialGradient id="hs-glow"><stop offset="0" stop-color="var(--pm-accent-8)" stop-opacity=".55" /><stop offset="1" stop-color="var(--pm-accent-8)" stop-opacity="0" /></radialGradient>
    </defs>

    <circle class="glow" cx="245" cy="215" r="215" fill="url(#hs-glow)" />
    <g class="orbits" fill="none" stroke="var(--pm-sf-control-border)" stroke-dasharray="2 9" stroke-linecap="round">
      <circle class="orbit a" cx="245" cy="215" r="160" />
      <circle class="orbit b" cx="245" cy="215" r="212" />
    </g>

    <!-- incoming white light -->
    <path d="M-10 300 L168 246" stroke="url(#hs-beam)" stroke-width="5" stroke-linecap="round" />
    <path class="photons" d="M-10 300 L168 246" stroke="var(--pm-color-fg)" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 26" />

    <!-- spectrum fan -->
    {#each RAYS as r, k}
      {@const y = 120 + k * 52}
      <path d="M312 232 L560 {y - 10} L560 {y + 22} Z" fill="var(--pm-color-{r}-solid)" opacity=".2" />
      <path class="ray" style="--k: {k}" d="M312 232 L556 {y + 6}" stroke="var(--pm-color-{r}-solid)" stroke-width="4" stroke-linecap="round" stroke-dasharray="14 18" />
    {/each}

    <!-- the crystal (same geometry as the mark), coloured by the active theme -->
    <svg class="crystal" x="130" y="95" width="230" height="230" viewBox="0 0 64 64" overflow="visible">
      <g clip-path="url(#hs-clip)">
        <path d={FACETS.left} fill="color-mix(in oklab, var(--pm-accent-9) 40%, white)" />
        <path d={FACETS.right} fill="var(--pm-accent-9)" />
        <path d={FACETS.bottom} fill="var(--pm-secondary-8, var(--pm-accent-10))" />
        <path class="sheen" d={FACETS.left} fill="#fff" opacity=".2" />
        <path d={EDGES} stroke="#fff" stroke-opacity=".6" stroke-width=".5" stroke-linecap="round" />
      </g>
      <path class="spark" d={SPARK} fill="var(--pm-color-warning-solid)" />
    </svg>
  </svg>

  <!-- floating UI, real Prismora classes, recoloured by the cycling theme -->
  <div class="chip c1 glass">
    <span class="dot" style="background: {cur.seed}"></span>
    <span class="mono">seed {cur.seed}</span>
  </div>
  <div class="chip c2"><span class="pm-button" data-size="sm">Get started</span></div>
  <div class="chip c3 glass">
    <span class="toggle"><span></span></span><span class="pm-text-sm">Dark mode</span>
  </div>
  <div class="chip c4"><span class="pm-badge" data-tone="success" data-size="md">+12% this week</span></div>
  <div class="chip c5 glass">
    <span class="scale">{#each [3, 5, 7, 9, 11] as s}<i style="background: var(--pm-accent-{s})"></i>{/each}</span>
    <span class="pm-text-xs pm-muted">{cur.theme}</span>
  </div>
</div>

<style>
  .scene { position: relative; inline-size: min(100%, 34rem); aspect-ratio: 560 / 460; background: none; color: var(--pm-color-fg); }
  .art { inline-size: 100%; block-size: 100%; overflow: visible; }
  .art :global(path), .dot, .scale i, .toggle { transition: fill .9s ease, stroke .9s ease, background-color .9s ease; }

  .chip { position: absolute; display: flex; align-items: center; gap: .5rem; padding: .5rem .75rem; border-radius: var(--pm-radius-lg); box-shadow: var(--pm-sf-lift-3); white-space: nowrap; }
  .chip:not(.glass) { padding: 0; box-shadow: none; }
  .glass { background: color-mix(in oklab, var(--pm-sf-opaque) 80%, transparent); border: var(--pm-border-width, 1px) solid var(--pm-sf-border); backdrop-filter: blur(12px) saturate(1.4); }
  .chip .pm-button { box-shadow: var(--pm-sf-lift-3); pointer-events: none; }
  .c1 { inset-block-start: 6%; inset-inline-start: 0; }
  .c2 { inset-block-start: 9%; inset-inline-end: 4%; }
  .c3 { inset-block-end: 16%; inset-inline-start: 2%; }
  .c4 { inset-block-end: 4%; inset-inline-start: 34%; }
  .c5 { inset-block-end: 10%; inset-inline-end: 0; flex-direction: column; align-items: start; gap: .35rem; }
  .dot { inline-size: .8rem; block-size: .8rem; border-radius: 50%; box-shadow: 0 0 0 3px color-mix(in oklab, currentColor 12%, transparent); }
  .mono { font-family: var(--pm-font-mono); font-size: var(--pm-font-size-xs); }
  .toggle { inline-size: 2rem; block-size: 1.15rem; border-radius: 99px; background: var(--pm-color-accent-solid); position: relative; }
  .toggle span { position: absolute; inset-block-start: 2px; inset-inline-start: 2px; inline-size: calc(1.15rem - 4px); aspect-ratio: 1; border-radius: 50%; background: #fff; }
  .scale { display: flex; gap: 3px; }
  .scale i { inline-size: 1.1rem; block-size: 1.1rem; border-radius: 4px; }

  @media (prefers-reduced-motion: no-preference) {
    :global(:root:not([data-motion='none'])) .scene {
      .photons { animation: hs-flow 1.2s linear infinite; }
      .ray { animation: hs-flow 1.6s linear infinite; animation-delay: calc(var(--k) * -.3s); }
      .orbit { transform-origin: 245px 215px; animation: hs-spin 60s linear infinite; }
      .orbit.b { animation-duration: 90s; animation-direction: reverse; }
      .crystal { animation: hs-float 6s ease-in-out infinite; transform-box: fill-box; }
      .sheen { animation: hs-sheen 3.2s ease-in-out infinite; }
      .spark { transform-box: fill-box; transform-origin: center; animation: hs-twinkle 2.4s ease-in-out infinite; }
      .glow { animation: hs-pulse 3.2s ease-in-out infinite; }
      .chip { animation: hs-bob 5s ease-in-out infinite; }
      .c2 { animation-delay: -1s; } .c3 { animation-delay: -2.2s; } .c4 { animation-delay: -3.1s; } .c5 { animation-delay: -4s; }
      .toggle span { animation: hs-toggle 3.2s ease-in-out infinite; }
    }
  }
  @keyframes hs-flow { to { stroke-dashoffset: -32; } }
  @keyframes hs-spin { to { rotate: 360deg; } }
  @keyframes hs-float { 0%, 100% { translate: 0 0; } 50% { translate: 0 -2px; } }
  @keyframes hs-sheen { 0%, 100% { opacity: .1; } 50% { opacity: .45; } }
  @keyframes hs-twinkle { 0%, 100% { scale: 1; opacity: 1; } 50% { scale: .55; opacity: .6; } }
  @keyframes hs-pulse { 0%, 100% { opacity: .75; } 50% { opacity: 1; } }
  @keyframes hs-bob { 0%, 100% { translate: 0 0; } 50% { translate: 0 -10px; } }
  @keyframes hs-toggle { 0%, 40% { translate: 0 0; } 50%, 90% { translate: .85rem 0; } }
</style>
