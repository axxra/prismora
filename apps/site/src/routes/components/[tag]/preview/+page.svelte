<script lang="ts">
  /**
   * A component's demo alone on a page, for the Tablet and Phone previews of its docs page and for Full screen.
   * It has its own viewport, so at a phone width the component behaves as on a phone (a dialog is a bottom sheet).
   * Display options and playground props come from the frame (postMessage) or from the address:
   *   /components/button/preview?mode=dark&theme=forest&mobile=native&p.variant=soft&p.loading=1
   */
  import { onMount } from 'svelte';
  import { applyAttrs, pascalName } from '#lib/api.ts';
  import { type IncomingOptions, type PropValues, applyPreviewOptions, cleanProps, optionsFromQuery, playgroundControls, propsFromQuery } from '#lib/preview.ts';

  let { data } = $props();
  const controls = $derived(playgroundControls(data.entry, data.api));
  let values = $state<PropValues>({});
  const markup = $derived(applyAttrs(data.entry.demo, data.api.tag, values));

  onMount(() => {
    const query = new URLSearchParams(location.search);
    let options: IncomingOptions | undefined = optionsFromQuery(query);
    applyPreviewOptions(options);
    values = cleanProps(controls, data.entry, propsFromQuery(query));
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== parent) return;
      if (e.data?.type === 'pm-preview-options') { options = e.data.options as IncomingOptions; applyPreviewOptions(options); }
      if (e.data?.type === 'pm-preview-props') values = cleanProps(controls, data.entry, e.data.props);
    };
    addEventListener('message', onMessage);
    if (parent !== window) parent.postMessage({ type: 'pm-preview-ready' }, location.origin);
    return () => removeEventListener('message', onMessage);
  });
</script>

<main data-pm-preview class="component-preview">
  <h1 class="pm-visually-hidden">{pascalName(data.api.tag)} preview</h1>
  {#key markup}
    <div class="pm-cluster demo-content">{@html markup}</div>
  {/key}
</main>

<style>
  .component-preview {
    box-sizing: border-box; min-block-size: 100dvh; display: grid; place-items: center;
    padding: var(--pm-space-6) var(--pm-space-4); background-color: var(--pm-sf-page); background-image: var(--pm-sf-page-image); background-attachment: fixed; color: var(--pm-color-fg);
  }
</style>
