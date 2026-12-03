<script lang="ts">
  import Code from '$lib/components/Code.svelte';
  import HeroScene from '$lib/hero/HeroScene.svelte';
  import { CATALOG } from '@prismora/elements/catalog';
  import { icon } from '@prismora/icons';
  import { ICON_NAMES, iconByName } from '@prismora/icons/all';
  import { CATEGORIES } from '$lib/api';
  const top = CATALOG.filter((e) => !e.childOf);
  const byCategory = CATEGORIES.map((c) => ({ c, items: top.filter((e) => e.category === c) }));
  const showcaseIcons = ['home', 'search', 'bell', 'user', 'settings', 'calendar', 'mail', 'message-circle', 'heart', 'star', 'bookmark', 'share',
    'upload', 'download', 'file-text', 'folder', 'image', 'camera', 'credit-card', 'shopping-cart', 'bar-chart', 'trending-up', 'zap', 'code',
    'terminal', 'database', 'cloud', 'lock', 'shield-check', 'globe', 'map-pin', 'sparkles'];
  const surfaces = ['flat', 'outline', 'gradient', 'glass', 'neumorphic'] as const;
  const frameworks = ['HTML', 'React', 'Next.js', 'Vue', 'Nuxt', 'Svelte', 'SvelteKit', 'Solid', 'Astro', 'Angular', 'Qwik', 'Lit'];
  const features = [
    { t: 'One seed → every theme', d: 'An OKLCH engine generates 12-step scales for accent, secondary, neutral and status roles — light, dark and any named theme — with contrast guaranteed by tests.' },
    { t: 'Five surface styles', d: 'Flat, outline, gradient, glass and neumorphic are token sets. Every component supports every surface, globally or per component.' },
    { t: 'Motion that respects people', d: 'Spring easings as CSS linear(), entry/exit with @starting-style, scroll-driven reveals and view transitions — all reduced-motion aware.' },
    { t: 'Works in every framework', d: 'Layered CSS + standard web components, with generated typed wrappers for React, Vue, Svelte, Solid and Angular.' },
    { t: 'Accessible by default', d: 'Native dialog, popover, details and form controls; WCAG 2.2 contrast checks; forced-colors support; visible focus everywhere.' },
    { t: 'Built for AI agents', d: 'A machine-readable components.json, llms.txt, an MCP server and a CLI, so coding agents use the system correctly.' },
  ];
</script>

<svelte:head>
  <title>Prismora — one seed, every theme</title>
  <meta name="description" content="A framework-agnostic design system: OKLCH theme generation, glass, gradient and neumorphic surfaces, motion, and web components for every framework." />
</svelte:head>

<section class="hero">
  <div class="pm-container hero-grid">
    <div class="pm-stack" style="--pm-gap: var(--pm-space-6)">
      <span class="eyebrow" data-animate="slide-up">Design system · 2026</span>
      <h1 class="headline" data-animate="slide-up">One seed.<br /><span class="pm-gradient-text">Every theme.</span></h1>
      <p class="lead" data-animate="slide-up">
        Prismora turns a single brand colour into accessible light, dark and custom themes, five surface styles and a
        motion system — then ships it as plain CSS and web components that work in any framework.
      </p>
      <div class="pm-cluster" data-animate="slide-up">
        <a class="pm-button" data-size="lg" href="/generator">Open the theme generator</a>
        <a class="pm-button" data-size="lg" data-variant="outline" data-tone="neutral" href="/docs">Read the docs</a>
      </div>
      <pre class="code install" aria-label="Install command"><code>bun add @prismora/css @prismora/elements</code></pre>
    </div>
    <div class="prism-stage"><HeroScene /></div>
  </div>
</section>

<section class="pm-container pm-stack" style="--pm-gap: var(--pm-space-6)">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="eyebrow">Surfaces</span>
    <h2>Same component, five materials</h2>
    <p class="pm-muted">Every card below is the same markup with a different <code>data-surface</code>.</p>
  </div>
  <div class="demo-box surfaces">
    {#each surfaces as s}
      <div class="pm-card" data-surface={s} data-reveal>
        <span class="eyebrow">{s}</span>
        <div class="pm-card-title">Monthly revenue</div>
        <div class="metric">$48.2k <span class="pm-badge" data-tone="success">+12%</span></div>
        <progress class="pm-progress" value="72" max="100" aria-label="Goal progress"></progress>
        <div class="pm-cluster">
          <button class="pm-button" data-size="sm">Details</button>
          <button class="pm-button" data-size="sm" data-variant="soft">Share</button>
        </div>
      </div>
    {/each}
  </div>
</section>

<section class="pm-container pm-stack" style="--pm-gap: var(--pm-space-6); margin-block-start: var(--pm-space-16)">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="eyebrow">Why Prismora</span>
    <h2>Modern platform features, not workarounds</h2>
  </div>
  <div class="pm-grid" style="--pm-grid-min: 18rem" data-stagger>
    {#each features as f}
      <div class="pm-card" data-size="sm" data-reveal>
        <div class="pm-card-title">{f.t}</div>
        <p class="pm-muted pm-text-sm">{f.d}</p>
      </div>
    {/each}
  </div>
</section>

<section class="pm-container pm-stack" style="--pm-gap: var(--pm-space-6); margin-block-start: var(--pm-space-16)">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="eyebrow">{top.length} components</span>
    <h2>Everything a real app needs</h2>
    <p class="pm-muted" style="max-inline-size: 44rem">Forms, data, navigation and overlays — combobox, date picker, data table, command palette, tree, file upload and more. Each one is keyboard-complete, form-associated where it makes sense, and themeable.</p>
  </div>
  <div class="cats">
    {#each byCategory as { c, items }}
      <div class="pm-card" data-size="sm">
        <div class="pm-card-title">{c} <span class="pm-muted pm-text-sm">{items.length}</span></div>
        <ul class="chips">
          {#each items as e}<li><a href="/components/{e.tag.replace(/^pm-/, '')}">{e.tag.replace(/^pm-/, '').replace(/-/g, ' ')}</a></li>{/each}
        </ul>
      </div>
    {/each}
  </div>
</section>

<section class="pm-container pm-stack" style="--pm-gap: var(--pm-space-6); margin-block-start: var(--pm-space-16)">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="eyebrow">Ship only what you use</span>
    <h2>Import one component, bundle one component</h2>
    <p class="pm-muted" style="max-inline-size: 44rem">Every element, stylesheet and icon is its own module. Bundlers drop everything you don't import — verified by real Vite builds in the test suite.</p>
  </div>
  <div class="pm-grid" style="--pm-grid-min: 20rem">
    <Code label="Tree-shaking example" code={`// tokens, theme and base styles
import '@prismora/css/foundation.css';
// just <pm-button> and its CSS
import '@prismora/elements/button';
import { toast } from '@prismora/elements/toast';
// one icon
import { check } from '@prismora/icons';`} />
    <table class="pm-table sizes">
      <caption class="pm-visually-hidden">Bundle size per import (gzip)</caption>
      <thead><tr><th scope="col">You import</th><th scope="col" style="text-align: end">Shipped (gzip)</th></tr></thead>
      <tbody>
        <tr><td><code>@prismora/elements/button</code></td><td>≈ 11 KB</td></tr>
        <tr><td><code>Button</code> from <code>@prismora/react</code></td><td>≈ 12 KB</td></tr>
        <tr><td><code>toast</code></td><td>≈ 4 KB</td></tr>
        <tr><td>one icon</td><td>&lt; 1 KB</td></tr>
        <tr><td><code>foundation.css</code></td><td>≈ 7 KB</td></tr>
      </tbody>
    </table>
  </div>
</section>

<section class="pm-container pm-stack" style="--pm-gap: var(--pm-space-6); margin-block-start: var(--pm-space-16)">
  <div class="pm-cluster" style="justify-content: space-between; align-items: end">
    <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
      <span class="eyebrow">{ICON_NAMES.length} icons</span>
      <h2>Icons that match the system</h2>
      <p class="pm-muted" style="max-inline-size: 40rem">One stroke style on a 24px grid. They inherit colour and size from text, and each is a separate export.</p>
    </div>
    <a class="pm-button" data-variant="soft" href="/docs/icons">Browse all icons</a>
  </div>
  <ul class="icon-wall" aria-label="Icon samples">
    {#each showcaseIcons as n}<li title={n}>{@html icon(iconByName(n), { label: n, size: 22 })}</li>{/each}
  </ul>
</section>

<section class="pm-container pm-stack" style="--pm-gap: var(--pm-space-6); margin-block-start: var(--pm-space-16)">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="eyebrow">Any stack</span>
    <h2>Install once, use everywhere</h2>
  </div>
  <div class="pm-cluster">
    {#each frameworks as f}<span class="pm-badge" data-size="lg" data-tone="neutral">{f}</span>{/each}
  </div>
  <div class="pm-grid" style="--pm-grid-min: 20rem">
    <Code label="Plain HTML example" code={`<!-- Plain HTML: zero JS -->
<button class="pm-button" data-variant="soft">
  Save
</button>`} />
    <Code label="React example" code={`// React
import { Button } from '@prismora/react';
<Button variant="soft" tone="success"
  onClick={save}>Save</Button>`} />
    <Code label="Svelte 5 example" code={`<!-- Svelte 5 -->
<script>
  import { Input } from '@prismora/svelte';
  let email = $state('');
<\/script>
<Input label="Email" bind:value={email} />`} />
  </div>
</section>

<style>
  .cats { display: grid; grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr)); gap: var(--pm-space-4); }
  .chips { display: flex; flex-wrap: wrap; gap: var(--pm-space-1-5, 0.375rem); margin: var(--pm-space-2) 0 0; padding: 0; list-style: none; }
  .chips a { display: inline-block; padding: 2px var(--pm-space-2); border-radius: 999px; background: var(--pm-color-bg-muted); color: var(--pm-color-fg); font-size: var(--pm-font-size-xs); text-decoration: none; text-transform: capitalize; }
  .chips a:hover { background: var(--pm-color-accent-soft); color: var(--pm-color-accent-text); }
  .sizes td:last-child { text-align: end; font-variant-numeric: tabular-nums; }
  .icon-wall { display: grid; grid-template-columns: repeat(auto-fill, minmax(3.25rem, 1fr)); gap: var(--pm-space-2); margin: 0; padding: 0; list-style: none; }
  .icon-wall li { display: grid; place-items: center; aspect-ratio: 1; border: 1px solid var(--pm-color-border); border-radius: var(--pm-radius-md); color: var(--pm-color-fg); background: var(--pm-color-bg-surface); }
  .icon-wall li:hover { color: var(--pm-color-accent-text); border-color: var(--pm-color-accent-border); }
  .hero { padding-block: var(--pm-space-20) var(--pm-space-16); overflow: clip; }
  .hero-grid { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: var(--pm-space-10); align-items: center; }
  @media (width < 56rem) { .hero-grid { grid-template-columns: 1fr; } .prism-stage { display: none; } }
  .headline { font-size: clamp(2.6rem, 1.4rem + 5vw, 5rem); line-height: 1.02; letter-spacing: -0.035em; }
  .lead { font-size: var(--pm-font-size-lg); color: var(--pm-color-fg-muted); max-inline-size: 38rem; }
  .install { inline-size: fit-content; }
  .prism-stage { position: relative; display: grid; place-items: center; }
  .surfaces { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: var(--pm-space-4); }
  .metric { font-size: var(--pm-font-size-2xl); font-weight: 700; display: flex; align-items: center; gap: .5rem; }
</style>
