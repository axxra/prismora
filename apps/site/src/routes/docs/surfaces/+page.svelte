<script lang="ts">
  import Code from '$lib/components/Code.svelte';
  const surfaces = [
    ['flat', 'Solid surfaces, hairline borders, soft elevation. The default.'],
    ['outline', 'Transparent fills with strong 3:1 borders. Great for dense tools.'],
    ['gradient', 'OKLCH gradients from the accent and secondary hues, with a sheen on solid controls.'],
    ['glass', 'Backdrop blur, translucent tint and a specular edge. Falls back to opaque with prefers-reduced-transparency or without blur support.'],
    ['neumorphic', 'Dual light/dark shadows from the canvas colour. Always keeps a visible boundary for WCAG 1.4.11.'],
  ];
</script>

<svelte:head><title>Surfaces — Prismora</title></svelte:head>

<h1>Surfaces</h1>
<p class="lead">A surface is a set of inherited UI tokens (<code>--pm-sf-*</code>). Components only read these tokens, so every component supports every surface automatically.</p>

{#each surfaces as [s, d]}
  <h2 style="text-transform: capitalize">{s}</h2>
  <p>{d}</p>
  <div class="demo-box" style={s === 'neumorphic' ? 'background: var(--pm-color-bg-canvas)' : ''}>
    <div class="pm-card" data-surface={s} style="max-inline-size: 26rem">
      <div class="pm-card-title">Invite teammates</div>
      <div class="pm-field"><label for="inv-{s}">Email</label><input id="inv-{s}" class="pm-input" placeholder="name@company.com" /></div>
      <div class="pm-cluster">
        <label class="pm-check-label"><input type="checkbox" switch role="switch" class="pm-switch" checked /> Admin</label>
        <span class="pm-spacer"></span>
        <button class="pm-button" data-variant="ghost" data-tone="neutral">Cancel</button>
        <button class="pm-button">Send invite</button>
      </div>
    </div>
  </div>
{/each}

<h2>Usage</h2>
<Code code={`<!-- whole app -->
<html data-surface="glass">

<!-- one region or one component -->
<section data-surface="neumorphic">…</section>
<pm-card surface="gradient">…</pm-card>`} />

<h2>Token contract</h2>
<Code code={`--pm-sf-bg  --pm-sf-image  --pm-sf-border  --pm-sf-shadow  --pm-sf-backdrop
--pm-sf-control-bg  --pm-sf-control-border  --pm-sf-control-shadow
--pm-sf-raise  --pm-sf-press  --pm-sf-solid-image  --pm-sf-soft-mix`} />
<p>To create your own surface, define these tokens under a selector such as <code>[data-surface="paper"]</code>.</p>
