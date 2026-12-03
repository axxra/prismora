<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import { PATTERN_ROUTES } from '@prismora/elements/patterns';

  let { data } = $props();

  /** Links between templates become a clickable prototype; other app routes are placeholders. */
  const html = $derived(data.pattern.html.replace(/href="(\/[^"#?]*)([^"]*)"/g, (_m, path: string, rest: string) => {
    const id = PATTERN_ROUTES[path];
    return id ? `href="/examples/${id}/preview${rest.startsWith('#') ? rest : ''}"` : `href="#" data-route="${path}"`;
  }));

  /** Display options from the gallery frame (postMessage) or the URL (full screen); kept across prototype links. */
  type Options = { mode?: string | null; theme?: string | null; surface?: string | null; radius?: string | null; density?: string | null; mobile?: string | null; dir?: string | null; state?: string | null };
  let options: Options | undefined;
  const token = (v: unknown) => (typeof v === 'string' && /^[a-z0-9-]{1,32}$/.test(v) ? v : undefined);
  function applyOptions() {
    if (!options) return;
    const root = document.documentElement;
    if (options.mode === 'light' || options.mode === 'dark') root.dataset.mode = options.mode;
    root.dataset.theme = token(options.theme) ?? root.dataset.theme ?? 'default';
    for (const k of ['surface', 'radius', 'density'] as const) {
      const v = token(options[k]);
      if (v) root.setAttribute(`data-${k}`, v); else if (options[k] === '') root.removeAttribute(`data-${k}`);
    }
    if (options.dir === 'rtl' || options.dir === 'ltr') root.dir = options.dir;
    if (options.mobile === 'native' || options.mobile === 'web') {
      const value = options.mobile === 'native' ? '' : 'false';
      root.setAttribute('mobile', value);
      for (const el of document.querySelectorAll('[data-pm-preview] [mobile]')) el.setAttribute('mobile', value);
    }
    // The State control: every region of the page that has states shows the chosen one.
    if (options.state === 'ready' || options.state === 'loading' || options.state === 'empty' || options.state === 'error') {
      for (const el of document.querySelectorAll<HTMLElement>('[data-pm-preview] [data-state]')) el.dataset.state = options.state;
    }
  }
  // The template's behaviour module makes its controls work, exactly as it does in an app.
  let root: HTMLElement | undefined = $state();
  let stop: (() => void) | undefined;
  function start() {
    stop?.();
    stop = root && data.pattern.behavior ? data.pattern.behavior(root, data.pattern.data as never) : undefined;
  }
  // A prototype link swaps the template markup (fresh `mobile` on its shell): start the new page and apply the options.
  afterNavigate(() => { void tick().then(() => { start(); applyOptions(); }); });

  onMount(() => {
    // Opened directly (not in the gallery frame): ?mode=dark&theme=…&surface=…&radius=…&density=…&mobile=native|web&state=loading|empty|error
    const q = new URLSearchParams(location.search);
    if ([...q.keys()].length) {
      options = { mode: q.get('mode'), theme: q.get('theme'), surface: q.get('surface'), radius: q.get('radius'), density: q.get('density'), mobile: q.get('mobile'), dir: q.get('dir'), state: q.get('state') };
      applyOptions();
    }
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== parent || e.data?.type !== 'pm-preview-options') return;
      options = e.data.options as Options;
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
