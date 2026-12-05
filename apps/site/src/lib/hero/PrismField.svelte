<script lang="ts">
  /**
   * Prismora's backdrop: light running through a prism. A lattice of triangular facets fans out from one point at
   * the top, under a glow of the theme's colour, and pulses of light run along its lines, each a streak of the
   * spectrum from the accent to the secondary with a bright head, as a ray leaves a facet. Every colour comes from
   * the theme, so it changes with the generator, the theme menu and light or dark mode.
   *
   * The lattice is three families of parallel lines (0°, 60° and -60°) through the same point. Each family is one
   * layer turned to its angle, and its pulses ride inside that layer, so a pulse always lies exactly on a line and
   * only its `translate` animates.
   *
   * Decorative only. Place it as the first child of a section; the section becomes its positioning box. With `band`
   * it lies across the top of the page instead (`#main` is its box), full width even where the content is centred.
   * Motion only plays when it is welcome (no reduced-motion preference, site motion not "reduced" or "none"),
   * pauses while off screen, and the button in the corner stops it on every page (WCAG 2.2.2).
   */
  import { onMount } from 'svelte';
  import { FIELD_KEY } from './field.ts';

  let { origin = 'start', intensity = 1, band = false, pulses = true }: {
    /** Where the light comes from: the start corner (headers) or the middle (centred sections). */
    origin?: 'start' | 'center';
    /** Overall strength, 0–1: lower behind dense content. */
    intensity?: number;
    /** Across the top of the page, under a page header in a centred container. */
    band?: boolean;
    /** Light running along the lattice; off where people read (the docs), so nothing crosses the text. */
    pulses?: boolean;
  } = $props();

  let el: HTMLElement | undefined = $state();
  let still = $state(false);
  let off = $state(false);

  onMount(() => {
    still = document.documentElement.dataset.field === 'still';
    const io = new IntersectionObserver(([e]) => { off = !e!.isIntersecting; });
    io.observe(el!);
    return () => io.disconnect();
  });

  /** The pulses: which family (angle), which line of it (from the point, in lattice steps), how long a run takes,
   * where in its run it starts, its colour, and the way it runs. */
  // Every line here crosses the field whether the light is at the start corner or the middle: horizontal lines
  // below the point, 60° lines to its end side (negative), -60° lines below it (positive).
  const PULSES = [
    { angle: 0, line: 2, dur: 9, at: -1, tone: 'a', back: false },
    { angle: 0, line: 6, dur: 12, at: -7, tone: 'b', back: true },
    { angle: 0, line: 10, dur: 10, at: -4, tone: 'm', back: false },
    { angle: 0, line: 13, dur: 11, at: -9, tone: 'a', back: true },
    { angle: 60, line: -14, dur: 8, at: -3, tone: 'm', back: false },
    { angle: 60, line: -8, dur: 11, at: -9, tone: 'a', back: true },
    { angle: 60, line: -3, dur: 9.5, at: -5, tone: 'b', back: false },
    { angle: 60, line: 2, dur: 10, at: -1, tone: 'a', back: false },
    { angle: -60, line: 3, dur: 10.5, at: -2, tone: 'b', back: true },
    { angle: -60, line: 8, dur: 8.5, at: -6, tone: 'a', back: false },
    { angle: -60, line: 13, dur: 12.5, at: -10, tone: 'm', back: false },
    { angle: -60, line: 18, dur: 9, at: -4, tone: 'b', back: true },
  ] as const;
  const FAMILIES = [0, 60, -60] as const;

  function toggle() {
    still = !still;
    const root = document.documentElement;
    if (still) root.dataset.field = 'still'; else delete root.dataset.field;
    try { if (still) localStorage.setItem(FIELD_KEY, 'still'); else localStorage.removeItem(FIELD_KEY); } catch { /* private mode */ }
  }
</script>

<div class="pf" class:off data-origin={origin} data-band={band || undefined} style:--pf-k={intensity} bind:this={el}>
  <div class="art" aria-hidden="true">
    <div class="pool a"></div>
    <div class="pool b"></div>
    <div class="spot"></div>
    {#each FAMILIES as angle (angle)}
      <div class="family" style:rotate="{angle}deg">
        <div class="lines"></div>
        {#each pulses ? PULSES.filter((p) => p.angle === angle) : [] as p, i (i)}
          <i class="pulse" data-tone={p.tone} data-back={p.back || undefined}
            style:--line={p.line} style:animation-duration="{p.dur}s" style:animation-delay="{p.at}s"></i>
        {/each}
      </div>
    {/each}
  </div>
  <button type="button" class="pause" onclick={toggle} aria-label={still ? 'Play background animation' : 'Pause background animation'} title={still ? 'Play background animation' : 'Pause background animation'}>
    {#if still}
      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M5 3.5v9l7-4.5z" fill="currentColor" /></svg>
    {:else}
      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4.5 3.5h2.5v9H4.5zM9 3.5h2.5v9H9z" fill="currentColor" /></svg>
    {/if}
  </button>
</div>

<style>
  .pf {
    --pf-a: var(--pm-color-accent-solid);
    --pf-b: var(--pm-color-secondary-solid, var(--pm-color-accent-solid));
    --pf-mid: color-mix(in oklch, var(--pf-a), var(--pf-b));
    --pf-x: 12%;
    --pf-play: running;
    &.off { --pf-play: paused; }
    position: absolute;
    inset: 0;
    z-index: -1;
    overflow: clip;
    border-radius: inherit;
    pointer-events: none;
    &[data-origin='center'] { --pf-x: 50%; }
    &[data-band] { inset: 0 0 auto; block-size: min(36rem, 90dvh); }
  }
  :global(:root[data-field='still']) .pf { --pf-play: paused; }
  /* The section it sits in draws above it and keeps it to itself (a band uses #main, set in site.css). */
  :global(:has(> .pf:not([data-band]))) { position: relative; isolation: isolate; }

  .art {
    position: absolute;
    inset: 0;
    opacity: var(--pf-k);
    /* Melts into the page at the bottom and the far side. */
    mask-image: radial-gradient(120% 95% at var(--pf-x) 0%, #000 35%, transparent 85%);
  }
  .art > * { position: absolute; }

  /* Two pools of the theme's colours under the light. */
  .pool { inline-size: 55%; aspect-ratio: 1; border-radius: 50%; filter: blur(64px); opacity: .32; }
  .pool.a { inset-block-start: -30%; inset-inline-start: calc(var(--pf-x) - 25%); background: var(--pf-a); }
  .pool.b { inset-block-start: 5%; inset-inline-start: calc(var(--pf-x) + 18%); background: var(--pf-b); opacity: .24; }

  /* A glow of the accent where the lattice starts, as a light above the page. */
  .spot {
    inset: 0;
    background: radial-gradient(42% 60% at var(--pf-x) 0%, color-mix(in oklch, var(--pf-a) 34%, transparent), transparent 70%);
  }

  /* One family of lattice lines, turned about the point the light comes from. */
  .family {
    --s: 56px;
    inset-block-start: 0;
    inset-inline-start: var(--pf-x);
    inline-size: 0;
    block-size: 0;
  }
  .lines {
    position: absolute;
    inset-inline-start: -1600px;
    inset-block-start: calc(var(--s) * -20);
    inline-size: 3200px;
    block-size: calc(var(--s) * 40);
    background: repeating-linear-gradient(to bottom, var(--pf-line) 0 1px, transparent 1px var(--s));
  }
  /* The lattice is strongest near the light. */
  .art { --pf-line: color-mix(in oklch, var(--pm-color-fg, currentColor) 8%, transparent); }

  /* A pulse of light on one line: a spectrum streak with a bright head. Hidden where nothing moves. */
  .pulse {
    --c: var(--pf-a);
    &[data-tone='m'] { --c: var(--pf-mid); }
    &[data-tone='b'] { --c: var(--pf-b); }
    display: none;
    position: absolute;
    inset-inline-start: -700px;
    inset-block-start: calc(var(--s) * var(--line) - 1px);
    inline-size: 160px;
    block-size: 3px;
    border-radius: 3px;
    --head: light-dark(color-mix(in oklch, var(--c) 75%, black), color-mix(in oklch, var(--c) 45%, white));
    background: linear-gradient(to right, transparent, color-mix(in oklch, var(--c) 70%, transparent) 65%, var(--head));
    box-shadow: 0 0 10px 1px color-mix(in oklch, var(--c) 55%, transparent);
    opacity: 0;
    &[data-back] { scale: -1 1; }
  }
  /* Motion: only when it is welcome, and not while stopped or off screen. */
  @media (prefers-reduced-motion: no-preference) {
    :global(:root:not([data-motion='none'], [data-motion='reduced'])) .pf {
      .pulse { display: block; animation-name: pf-run; animation-timing-function: linear; animation-iteration-count: infinite; }
      .pulse[data-back] { animation-direction: reverse; }
      .spot { animation: pf-breathe 9s ease-in-out infinite alternate; }
      .pool.a { animation: pf-drift-a 26s ease-in-out infinite alternate; }
      .pool.b { animation: pf-drift-b 32s ease-in-out infinite alternate; }
      /* After the shorthands above: stopped by the button, or off screen. */
      .pulse, .spot, .pool.a, .pool.b { animation-play-state: var(--pf-play); }
    }
  }
  /* Along the line and out of sight; the run starts and ends faded. */
  @keyframes pf-run {
    0% { translate: 0 0; opacity: 0; }
    8%, 85% { opacity: 1; }
    100% { translate: 2400px 0; opacity: 0; }
  }
  @keyframes pf-breathe { from { opacity: .75; } to { opacity: 1; } }
  @keyframes pf-drift-a { from { translate: 0 0; scale: 1; } to { translate: 12% 8%; scale: 1.15; } }
  @keyframes pf-drift-b { from { translate: 0 0; scale: 1.1; } to { translate: -14% 10%; scale: .9; } }

  /* Stops the motion on every page. Shown only where something moves. */
  .pause {
    display: none;
    position: absolute;
    inset-block-end: var(--pm-space-3);
    .pf[data-band] > & { inset-block: var(--pm-space-3) auto; }
    inset-inline-end: var(--pm-space-3);
    pointer-events: auto;
    place-items: center;
    inline-size: 1.75rem;
    block-size: 1.75rem;
    padding: 0;
    border: var(--pm-border-width, 1px) solid var(--pm-sf-border);
    border-radius: 50%;
    color: var(--pm-color-fg-muted);
    background: var(--pm-sf-raise-bg);
    box-shadow: var(--pm-sf-control-shadow);
    cursor: pointer;
    opacity: .7;
    transition: opacity var(--pm-duration-fast, .15s), color var(--pm-duration-fast, .15s);
    &:hover, &:focus-visible { opacity: 1; color: var(--pm-color-fg); }
  }
  @media (prefers-reduced-motion: no-preference) {
    :global(:root:not([data-motion='none'], [data-motion='reduced'])) .pause { display: grid; }
  }

  @media (forced-colors: active) { .art { display: none; } }
  @media print { .pf { display: none; } }
</style>
