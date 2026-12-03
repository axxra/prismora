<script lang="ts">
  import Code from '$lib/components/Code.svelte';
  import { easings, durations } from '@prismora/motion';
  let key = $state(0);
  const presets = ['fade', 'scale', 'pop', 'slide-up', 'slide-down', 'blur'];
</script>

<svelte:head><title>Motion — Prismora</title></svelte:head>

<h1>Motion</h1>
<p class="lead">Motion tokens scale with <code>--pm-motion-scale</code> (set by <code>data-motion</code> or the OS reduced-motion preference). Spatial movement only plays for users who have not asked for reduced motion, and the final state is always kept.</p>

<h2>Presets</h2>
<p>Add <code>data-animate</code> to any element. Entry plays on insertion via <code>@starting-style</code>, with no JavaScript.</p>
<div class="demo-box pm-stack">
  <button class="pm-button" data-size="sm" style="inline-size: fit-content" onclick={() => key++}>Replay</button>
  {#key key}
    <div class="pm-grid" style="--pm-grid-min: 8rem" data-stagger>
      {#each presets as p}
        <div class="pm-card" data-size="sm" data-animate={p}><code>{p}</code></div>
      {/each}
    </div>
  {/key}
</div>

<h2>Tokens</h2>
<table>
  <thead><tr><th>Duration</th><th>ms</th></tr></thead>
  <tbody>{#each Object.entries(durations) as [k, v]}<tr><td><code>--pm-duration-{k}</code></td><td>{v}</td></tr>{/each}</tbody>
</table>
<table>
  <thead><tr><th>Easing</th><th>Value</th></tr></thead>
  <tbody>{#each Object.entries(easings) as [k, v]}<tr><td><code>--pm-ease-{k}</code></td><td style="word-break: break-all"><code>{v.length > 60 ? `${v.slice(0, 60)}…)` : v}</code></td></tr>{/each}</tbody>
</table>

<h2>Springs</h2>
<Code code={`import { spring } from '@prismora/motion';
const { easing, duration } = spring({ stiffness: 260, damping: 22 });
el.style.transition = \`scale \${duration}ms \${easing}\`;`} />

<h2>Scroll-driven and view transitions</h2>
<Code code={`<section data-reveal>…</section>          <!-- reveals as it enters the viewport -->
<img data-parallax style="--pm-parallax: 30px">

import { withViewTransition, animate, stagger } from '@prismora/motion';
await withViewTransition(() => list.sort());   // same-document VT when allowed
animate(card, 'pop');                           // WAAPI, reduced-motion aware`} />
