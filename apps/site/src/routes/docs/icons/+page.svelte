<script lang="ts">
  import Code from '$lib/components/Code.svelte';
  import { icon } from '@prismora/icons';
  import { ICON_NAMES, iconByName } from '@prismora/icons/all';

  let query = $state('');
  let size = $state(24);
  let stroke = $state(2);
  let copied = $state('');
  const shown = $derived(ICON_NAMES.filter((n) => n.includes(query.trim().toLowerCase().replace(/\s+/g, '-'))));
  const exportName = (n: string) => n.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

  async function copy(n: string) {
    try {
      await navigator.clipboard.writeText(`import { ${exportName(n)} } from '@prismora/icons';`);
      copied = n;
      setTimeout(() => { if (copied === n) copied = ''; }, 1400);
    } catch { /* clipboard unavailable */ }
  }
</script>

<svelte:head><title>Icons — Prismora</title></svelte:head>

<h1>Icons</h1>
<p class="lead"><code>@prismora/icons</code> has {ICON_NAMES.length} stroke icons on a 24×24 grid. They inherit <code>currentColor</code>, are <code>1em</code> by default, and every icon is its own export, so your bundle contains only the icons you import.</p>

<h2>Use them</h2>
<p>Import icons by name. Bundlers keep only those icons (each is about 100–300 bytes):</p>
<Code code={`import { icon, iconElement, iconDataUrl, trash, checkCircle, search } from '@prismora/icons';

button.innerHTML = icon(trash) + ' Delete';                 // decorative (aria-hidden)
status.append(iconElement(checkCircle, { label: 'Saved', size: 20 }));
el.style.maskImage = iconDataUrl(search);                    // pure-CSS usage
/* thinner strokes anywhere: */ .toolbar { --pm-icon-stroke: 1.5; }`} />

<p>With web components or a framework wrapper, register the icons you use once, then refer to them by name in <code>&lt;pm-icon&gt;</code>:</p>
<Code code={`import { registerIcons } from '@prismora/elements/icon';
import { bell, check, star } from '@prismora/icons';
registerIcons([bell, check, star]);

<pm-icon name="check"></pm-icon>                     <!-- decorative -->
<pm-icon name="bell" label="Notifications"></pm-icon> <!-- meaningful: role="img" -->
<pm-icon name="star" size="lg" stroke-width="1.5"></pm-icon>`} />

<p>Need lookup by a runtime string, such as icon names stored in a CMS? <code>@prismora/icons/all</code> has the whole set. It ships every icon, so use it only when you need it:</p>
<Code code={`import { ICONS, ICON_NAMES, iconByName } from '@prismora/icons/all';
icon(iconByName(item.iconName));`} />

<h2>Browse</h2>
<div class="controls">
  <div class="pm-field">
    <label for="icon-q">Search {ICON_NAMES.length} icons</label>
    <input id="icon-q" class="pm-input" type="search" bind:value={query} placeholder="e.g. arrow, file, chart" />
  </div>
  <div class="pm-field">
    <label for="icon-size">Size: {size}px</label>
    <input id="icon-size" class="pm-slider" type="range" min="16" max="40" step="2" bind:value={size} />
  </div>
  <div class="pm-field">
    <label for="icon-stroke">Stroke: {stroke}</label>
    <input id="icon-stroke" class="pm-slider" type="range" min="1" max="3" step="0.25" bind:value={stroke} />
  </div>
</div>
<p class="pm-muted pm-text-sm" role="status">{shown.length} shown. Click an icon to copy its import.</p>
<ul class="icons" style="--pm-icon-stroke: {stroke}">
  {#each shown as n (n)}
    <li>
      <button type="button" class="ic" onclick={() => copy(n)} aria-label={`Copy import for ${n}`}>
        {@html icon(iconByName(n), { size })}
        <code class="pm-text-xs">{copied === n ? 'Copied!' : n}</code>
      </button>
    </li>
  {:else}
    <li class="pm-muted">No icons match “{query}”.</li>
  {/each}
</ul>

<style>
  .controls { display: grid; grid-template-columns: 2fr 1fr 1fr; gap: var(--pm-space-4); align-items: end; margin-block-end: var(--pm-space-2); }
  @media (width < 40rem) { .controls { grid-template-columns: 1fr; } }
  .icons { display: grid; grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr)); gap: var(--pm-space-2); margin: 0; padding: 0; list-style: none; }
  .ic { inline-size: 100%; display: grid; justify-items: center; align-content: center; gap: .6rem; min-block-size: 6.5rem; padding: var(--pm-space-4) var(--pm-space-2);
    border: 1px solid var(--pm-color-border); border-radius: var(--pm-radius-md); background: var(--pm-color-bg-surface); color: var(--pm-color-fg); font: inherit; cursor: pointer; }
  .ic:hover { border-color: var(--pm-color-accent-border); color: var(--pm-color-accent-text); }
  .ic:focus-visible { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
  .ic code { background: none; color: var(--pm-color-fg-muted); }
</style>
