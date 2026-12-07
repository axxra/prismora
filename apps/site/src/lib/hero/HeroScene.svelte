<script lang="ts">
  /**
   * Illustrated hero: white light enters the crystal and leaves as a spectrum that "becomes" UI.
   * The scene cycles real themes (data-theme), so the floating components recolour from one seed.
   * Decorative only (aria-hidden); motion runs only with prefers-reduced-motion: no-preference.
   */
  import { onMount } from 'svelte';
  import { EDGES, FACETS, OUTLINE, SPARK } from '@prismora/brand';
  import { SITE_THEME } from '#lib/themes.ts';

  /** The site's own themes the scene cycles through, with their seeds (lib/themes.ts). */
  const CYCLE = [
    { theme: 'default', seed: String(SITE_THEME.seed) },
    ...(['ocean', 'sunset', 'forest', 'rose'] as const).map((theme) => ({ theme, seed: String(SITE_THEME.themes?.[theme]?.seed ?? SITE_THEME.seed) })),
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

<div class="scene" data-theme={cur.theme} aria-hidden="true" inert>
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

  <!-- Floating UI: Prismora's own pieces (glass cards, a button, a switch, a badge, swatches), recoloured by the theme. -->
  <div class="pm-card chip c1" data-surface="glass" data-size="sm">
    <span class="pm-cluster"><span class="pm-color-swatch dot" style:--_c={cur.seed}></span><code class="pm-text-xs">seed {cur.seed}</code></span>
  </div>
  <div class="chip c2"><span class="pm-button" data-size="sm">Get started</span></div>
  <div class="pm-card chip c3" data-surface="glass" data-size="sm">
    <label class="pm-cluster"><input type="checkbox" class="pm-switch" role="switch" checked={i % 2 === 0} tabindex="-1" /><span class="pm-text-sm">Dark mode</span></label>
  </div>
  <div class="chip c4"><span class="pm-badge" data-tone="success" data-size="md">+12% this week</span></div>
  <div class="pm-card pm-stack chip c5" data-surface="glass" data-size="sm">
    <span class="pm-color-swatches swatch-row">{#each [3, 5, 7, 9, 11] as s (s)}<span class="pm-color-swatch" style:--_c="var(--pm-accent-{s})"></span>{/each}</span>
    <span class="pm-text-xs pm-muted">{cur.theme}</span>
  </div>
</div>

<style>
  .scene { position: relative; inline-size: min(100%, 34rem); aspect-ratio: 560 / 460; background: none; color: var(--pm-color-fg); }
  .art { inline-size: 100%; block-size: 100%; overflow: visible; }
  .art :global(path) { transition: fill var(--pm-duration-slower) var(--pm-ease-standard), stroke var(--pm-duration-slower) var(--pm-ease-standard); }

  /* Placed over the art; the glass cards size to their content. */
  .chip { position: absolute; white-space: nowrap; }
  .chip .pm-cluster { --pm-gap: var(--pm-space-2); flex-wrap: nowrap; }
  .chip .pm-button { box-shadow: var(--pm-sf-lift-3); pointer-events: none; }
  .c1 { inset-block-start: 6%; inset-inline-start: 0; }
  .c2 { inset-block-start: 9%; inset-inline-end: 4%; }
  .c3 { inset-block-end: 16%; inset-inline-start: 2%; }
  .c4 { inset-block-end: 4%; inset-inline-start: 34%; }
  .c5 { inset-block-end: 10%; inset-inline-end: 0; --pm-gap: var(--pm-space-1); }
  .dot { inline-size: var(--pm-space-3); block-size: var(--pm-space-3); }
  .swatch-row { display: flex; flex-wrap: nowrap; gap: var(--pm-space-1); }
  .c5 .pm-color-swatch { inline-size: var(--pm-space-5); block-size: var(--pm-space-5); }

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
    }
  }
  @keyframes hs-flow { to { stroke-dashoffset: -32; } }
  @keyframes hs-spin { to { rotate: 360deg; } }
  @keyframes hs-float { 0%, 100% { translate: 0 0; } 50% { translate: 0 -2px; } }
  @keyframes hs-sheen { 0%, 100% { opacity: .1; } 50% { opacity: .45; } }
  @keyframes hs-twinkle { 0%, 100% { scale: 1; opacity: 1; } 50% { scale: .55; opacity: .6; } }
  @keyframes hs-pulse { 0%, 100% { opacity: .75; } 50% { opacity: 1; } }
  @keyframes hs-bob { 0%, 100% { translate: 0 0; } 50% { translate: 0 -10px; } }
</style>
