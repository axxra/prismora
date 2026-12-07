<script lang="ts">
  /**
   * A component's demo alone on a page, for the Tablet and Phone previews of its docs page and for Full screen.
   * It has its own viewport, so at a phone width the component behaves as on a phone (a dialog is a bottom sheet).
   * Display options and playground props come from the frame (postMessage) or from the address:
   *   /components/button/preview?mode=dark&theme=forest&mobile=native&p.variant=soft&p.loading=1
   * Opened as Full screen (`full=1`, from the docs' Full screen button) it has its controls too: back to the docs, light or dark, and the props, in a
   * panel beside the demo on a wide screen and in a sheet on a phone. The address follows them, to share.
   */
  import { onMount } from 'svelte';
  import { loadElements } from '#lib/elements.ts';
  import { setAttrs, demoAttrs, pascalName } from '#lib/api.ts';
  import { type IncomingOptions, type PropValues, applyPreviewOptions, cleanProps, optionsFromQuery, playgroundControls, propsFromQuery, propsToQuery } from '#lib/preview.ts';
  import PanelSheet, { openSheet } from '#lib/components/PanelSheet.svelte';
  import PropControls from '#lib/components/PropControls.svelte';
  import Segmented from '#lib/components/Segmented.svelte';
  import { icon } from '@prismora/icons';
  import { arrowLeft, sliders } from '#lib/site-icons.ts';

  let { data } = $props();
  const controls = $derived(playgroundControls(data.entry, data.api));
  /** What the demo's own markup sets, so a control shows the demo's state before it is touched. */
  const start = $derived.by(() => {
    const d = demoAttrs(data.entry.demo, data.api.tag);
    return Object.fromEntries(controls.filter((a) => a.name in d).map((a) => [a.name, a.type === 'boolean' ? d[a.name] !== false : d[a.name]!])) as PropValues;
  });
  let values = $state<PropValues>({});
  const slug = $derived(data.api.tag.replace(/^pm-/, ''));

  /** Full screen: opened by the docs' Full screen button. Opened bare (thumbnails, tests) it is the demo alone. */
  let alone = $state(false);
  let wide = $state(true);
  let options: IncomingOptions | undefined;
  let mode = $state<'light' | 'dark'>('light');
  /** The controls show the demo's state plus what was changed; a change is kept as a change. */
  let shown = $state<PropValues>({});
  $effect(() => { if (alone) values = Object.fromEntries(Object.entries(shown).filter(([k, v]) => v !== start[k])); });
  const changed = $derived(Object.keys(values).length);
  // The address follows the controls, so this state can be shared or bookmarked.
  $effect(() => {
    if (!alone) return;
    const q = new URLSearchParams(location.search);
    for (const k of [...q.keys()]) if (k.startsWith('p.')) q.delete(k);
    for (const [k, v] of propsToQuery(values)) q.set(k, v);
    q.set('mode', mode);
    history.replaceState(history.state, '', `${location.pathname}?${q}`);
  });
  const back = $derived(`/components/${slug}${Object.keys(values).length ? `?${new URLSearchParams(Object.entries(values).map(([k, v]) => [k, v === true ? '1' : v === false ? '0' : v]))}` : ''}`);

  onMount(() => {
    const query = new URLSearchParams(location.search);
    options = optionsFromQuery(query);
    applyPreviewOptions(options);
    values = cleanProps(controls, data.entry, propsFromQuery(query));
    // The full-screen bar is drawn once its segmented control is registered: made before and registered while the
    // bar is being put in, Safari never upgrades it (its mode switch would do nothing).
    const full = parent === window && query.get('full') === '1';
    if (full) void loadElements('pm-segmented').then(() => { alone = true; });
    if (full) {
      shown = { ...start, ...values };
      mode = (document.documentElement.dataset.mode as 'light' | 'dark' | undefined) ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      const mq = matchMedia('(width >= 52rem)');
      const fit = () => (wide = mq.matches);
      fit();
      mq.addEventListener('change', fit);
    }
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== parent) return;
      if (e.data?.type === 'pm-preview-options') { options = e.data.options as IncomingOptions; applyPreviewOptions(options); }
      if (e.data?.type === 'pm-preview-props') values = cleanProps(controls, data.entry, e.data.props);
    };
    addEventListener('message', onMessage);
    if (!full) parent.postMessage({ type: 'pm-preview-ready' }, location.origin);
    return () => removeEventListener('message', onMessage);
  });
  function setMode(m: 'light' | 'dark') { mode = m; options = { ...(options ?? {}), mode: m } as IncomingOptions; applyPreviewOptions(options); }
</script>

{#snippet propsForm()}
  <form class="fs-controls" onsubmit={(e) => e.preventDefault()}>
    {#if controls.length}
      <PropControls {controls} entry={data.entry} bind:values={shown} idPrefix="fs" />
    {:else}
      <p class="pm-text-sm pm-muted">This component has no props to try here.</p>
    {/if}
  </form>
{/snippet}
{#snippet resetProps()}
  <button type="button" class="pm-button" data-variant="ghost" data-size="sm" disabled={!changed} onclick={() => (shown = { ...start })}>Reset</button>
{/snippet}

<main data-pm-preview class="component-preview" class:alone class:with-panel={alone && wide && controls.length > 0}>
  <h1 class="pm-visually-hidden">{pascalName(data.api.tag)} preview</h1>
  {#if alone}
    <div class="pm-toolbar fs-bar" role="toolbar" aria-label="Preview">
      <a class="pm-button" data-variant="soft" data-tone="neutral" data-size="sm" href={back}>{@html icon(arrowLeft)}<span>{pascalName(data.api.tag)}</span></a>
      <span class="pm-toolbar-spacer"></span>
      <Segmented name="fs-mode" label="Colour mode" value={mode} onchange={(m: 'light' | 'dark') => setMode(m)} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
      {#if !wide && controls.length}
        <button type="button" class="pm-button" data-variant="soft" data-tone="neutral" data-size="sm" onclick={() => openSheet('fs-props')} aria-haspopup="dialog" id="fs-props-btn">
          {@html icon(sliders)}<span>Props</span>{#if changed}<span class="pm-badge" data-variant="solid" data-size="md">{changed}</span>{/if}
        </button>
      {/if}
    </div>
  {/if}
  <!-- Drawn once; a changed prop is set on the drawn elements (setAttrs), never a new demo. -->
  {#key data.entry.demo}
    <div class="pm-cluster demo-content" {@attach (el) => setAttrs(el, data.api.tag, values)}>{@html data.entry.demo}</div>
  {/key}
  {#if alone && controls.length}
    {#if wide}
      <aside class="pm-card fs-panel" aria-labelledby="fs-props-title">
        <div class="pm-section-header"><h2 id="fs-props-title" class="pm-card-title">Props</h2>{@render resetProps()}</div>
        {@render propsForm()}
      </aside>
    {:else}
      <PanelSheet id="fs-props" title="Props" sheet actions={resetProps}>{@render propsForm()}</PanelSheet>
    {/if}
  {/if}
</main>

<style>
  .component-preview {
    box-sizing: border-box; min-block-size: 100dvh; display: grid; place-items: center;
    padding: var(--pm-space-6) var(--pm-space-4); background-color: var(--pm-sf-page); background-image: var(--pm-sf-page-image); background-attachment: fixed; color: var(--pm-color-fg);
  }
  /* Full screen: a bar along the top, the demo in the space left, the props beside it on a wide screen. */
  .alone { --fs-top: calc(var(--pm-control-height-sm) + 2 * var(--pm-space-1) + 2 * var(--pm-space-3)); padding-block-start: var(--fs-top); }
  .with-panel { padding-inline-end: calc(var(--fs-panel) + var(--pm-space-4)); }
  .component-preview { --fs-panel: 17rem; }
  /* Prismora's toolbar, floating along the top. */
  .fs-bar { position: fixed; inset: var(--pm-space-3) var(--pm-space-3) auto; z-index: var(--pm-z-sticky); }
  /* Prismora's card, beside the demo under the bar. */
  .fs-panel {
    position: fixed; inset-block: var(--fs-top) var(--pm-space-3); inset-inline-end: var(--pm-space-3); z-index: var(--pm-z-raised); inline-size: var(--fs-panel); box-sizing: border-box;
    display: grid; grid-template-rows: auto minmax(0, 1fr); gap: var(--pm-space-3); padding: var(--pm-space-4);
  }
  .fs-controls { display: grid; gap: var(--pm-space-3); align-content: start; overflow-y: auto; }
</style>
