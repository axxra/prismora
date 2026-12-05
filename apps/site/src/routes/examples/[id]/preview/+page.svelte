<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import { PATTERN_ROUTES } from '@prismora/elements/patterns';
  import { type IncomingOptions, applyPreviewOptions, optionsFromQuery } from '#lib/preview.ts';

  let { data } = $props();

  /** Links between templates become a clickable prototype; other app routes are placeholders. */
  const html = $derived(data.pattern.html.replace(/href="(\/[^"#?]*)([^"]*)"/g, (_m, path: string, rest: string) => {
    const id = PATTERN_ROUTES[path];
    return id ? `href="/examples/${id}/preview${rest.startsWith('#') ? rest : ''}"` : `href="#" data-route="${path}"`;
  }));

  /** Display options from the gallery frame (postMessage) or the URL (full screen); kept across prototype links. */
  let options: IncomingOptions | undefined;
  const applyOptions = () => applyPreviewOptions(options);
  // The template's behaviour module makes its controls work, exactly as it does in an app.
  let root: HTMLElement | undefined = $state();
  let stop: (() => void) | undefined;
  function start() {
    stop?.();
    stop = root && data.pattern.behavior ? data.pattern.behavior(root, data.pattern.data as never) : undefined;
  }
  // A prototype link swaps the template markup (fresh `mobile` on its shell): start the new page and apply the options.
  afterNavigate(({ shallow, type }) => {
    if (shallow && type === 'goto') return;

    void tick().then(() => {
      start();
      applyOptions();
    });
  });

  onMount(() => {
    // Opened directly (not in the gallery frame): ?mode=dark&theme=…&surface=…&radius=…&density=…&mobile=native|web&state=loading|empty|error
    options = optionsFromQuery(new URLSearchParams(location.search));
    applyOptions();
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== parent || e.data?.type !== 'pm-preview-options') return;
      options = e.data.options as IncomingOptions;
      applyOptions();
    };
    addEventListener('message', onMessage);
    if (parent !== window) parent.postMessage({ type: 'pm-preview-ready' }, location.origin);
    // Forms are demos here: show what would happen instead of navigating to a missing endpoint.
    const onSubmit = async (e: SubmitEvent) => {
      if (e.defaultPrevented) return; // The template's own behaviour handled it.
      e.preventDefault();
      const { toast } = await import('@prismora/elements/toast');
      const form = e.target as HTMLFormElement;
      toast({ title: 'Demo form', description: `In your app this sends to ${form.getAttribute('action') ?? 'your handler'}.`, tone: 'info' });
    };
    document.addEventListener('submit', onSubmit);
    // Links to routes that have no template: say so instead of jumping to the top of the page.
    const onClick = async (e: MouseEvent) => {
      const link = e.composedPath().find((n): n is HTMLAnchorElement => n instanceof HTMLAnchorElement && n.hasAttribute('data-route'));
      if (!link) return;
      e.preventDefault();
      const { toast } = await import('@prismora/elements/toast');
      toast({ id: 'placeholder-route', title: 'Placeholder link', description: `In your app this opens ${link.dataset.route}.`, tone: 'info' });
    };
    document.addEventListener('click', onClick);
    return () => { stop?.(); document.removeEventListener('submit', onSubmit); document.removeEventListener('click', onClick); removeEventListener('message', onMessage); };
  });
</script>

<div data-pm-preview bind:this={root} class="pm-contents">
  {@html html}
</div>
