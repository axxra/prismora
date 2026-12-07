<script lang="ts">
  /**
   * A preview page (`/examples/<id>/preview`, `/components/<tag>/preview`) in an iframe: its own viewport, so phone
   * widths trigger the real phone layouts, with the display options applied to the iframe's <html>: mode, theme,
   * surface, radius, density and native/web phone layout. A component preview also gets the playground's props.
   * Fills its parent; the page decides the frame's size and chrome.
   */
  import type { PreviewOptions, PropValues } from '#lib/preview.ts';
  import { useSiteSurface } from '#lib/site-surface.svelte.ts';

  let { src, title, options, values, loaded = $bindable(false), placeholder = true }: {
    src: string; title: string; options: PreviewOptions; values?: PropValues;
    /** Whether the preview has drawn (bindable: a card with its own placeholder waits for it). */
    loaded?: boolean;
    /** Show the frame's own skeleton while it loads (off when the parent draws one). */
    placeholder?: boolean;
  } = $props();

  let frame: HTMLIFrameElement | undefined = $state();
  // A preview that names no surface has the site's: the frame is a document of its own and has to be told.
  const site = useSiteSurface();
  const shown = $derived({ ...options, surface: options.surface || site.current });

  function apply() {
    const root = frame?.contentDocument?.documentElement;
    if (!root) return;
    root.dataset.mode = options.mode;
    root.dataset.theme = options.theme;
    for (const k of ['surface', 'radius', 'density'] as const) {
      if (shown[k]) root.setAttribute(`data-${k}`, shown[k]); else root.removeAttribute(`data-${k}`);
    }
    // Templates opt into native patterns on their own app shell; "web" switches them off everywhere.
    root.setAttribute('mobile', options.mobile === 'native' ? '' : 'false');
    for (const el of root.querySelectorAll('[mobile]')) el.setAttribute('mobile', options.mobile === 'native' ? '' : 'false');
    // The preview keeps the options too, and re-applies them when its own links swap the page.
    frame?.contentWindow?.postMessage({ type: 'pm-preview-options', options: { ...shown } }, location.origin);
    if (values) frame?.contentWindow?.postMessage({ type: 'pm-preview-props', props: { ...values } }, location.origin);
  }
  $effect(() => { void [options.mode, options.theme, shown.surface, options.radius, options.density, options.mobile, options.state, JSON.stringify(values)]; apply(); });
  // The preview says when it has hydrated (after the iframe's load event): send the options again then.
  $effect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame?.contentWindow || e.origin !== location.origin || e.data?.type !== 'pm-preview-ready') return;
      apply();
      loaded = true;
    };
    addEventListener('message', onMessage);
    return () => removeEventListener('message', onMessage);
  });
</script>

<div class="preview" data-mode={options.mode} data-loaded={loaded ? '' : undefined}>
  {#if !loaded && placeholder}<div class="pm-skeleton wait" aria-hidden="true"></div>{/if}
  <iframe bind:this={frame} {src} {title} onload={() => { apply(); setTimeout(() => (loaded = true), 2500); }}></iframe>
</div>

<style>
  .preview { position: relative; inline-size: 100%; block-size: 100%; background: var(--pm-sf-page); }
  iframe { display: block; inline-size: 100%; block-size: 100%; border: 0; }
  .wait { position: absolute; inset: 0; border-radius: 0; }
  .preview:not([data-loaded]) iframe { visibility: hidden; }
</style>
