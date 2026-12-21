import { previews } from '#lib/generated/previews.ts'
import { afterNavigate } from '#lib/app-state.ts'
import { PATTERN_ROUTES } from '@prismora/elements/patterns'
import { type IncomingOptions, applyPreviewOptions, optionsFromQuery } from '#lib/preview.ts'
import { onMount, state, tick, refTo } from '#lib/reactive.ts'
import { previewMessage, sendReady } from '#lib/preview-protocol.ts'

import { error, type RequestContext } from 'fyrqo/server'
import { PATTERNS, patternById } from '@prismora/elements/patterns'

export const prerender = { entries: () => PATTERNS.map((p) => ({ id: p.id })) }

export const loader = ({ params }: RequestContext) => {
  const pattern = patternById(params.id ?? '')
  if (!pattern) throw error(404, 'Unknown template')
  // Rewrite prototype links once on the server. Only this template travels with the page.
  const html = pattern.html.replace(/href="(\/[^"#?]*)([^"]*)"/g, (_m, path: string, rest: string) => {
    const id = PATTERN_ROUTES[path];
    return id ? `href="/examples/${id}/preview${rest.startsWith('#') ? rest : ''}"` : `href="#" data-route="${path}"`;
  });
  return { id: pattern.id, html }
}

export default function PreviewPage(props: { data: ReturnType<typeof loader> }) {
  'use island';
    /** Display options from the gallery frame (postMessage) or the URL (full screen); kept across prototype links. */
    let options: IncomingOptions | undefined;
    const applyOptions = () => applyPreviewOptions(options);
    // The template's behaviour module makes its controls work, exactly as it does in an app.
    const root = state<HTMLElement | undefined>();
    let stop: (() => void) | undefined;
    let revision = 0;
    async function start() {
      const current = ++revision;
      stop?.();
      stop = undefined;
      const el = root.value;
      const load = previews[props.data.id];
      const module = load && await load();
      if (current !== revision || !el?.isConnected) return;
      stop = module?.start(el);
      // Setup may put a region back into its initial state. Reapply the
      // latest frame or URL selection before announcing a ready preview.
      applyOptions();
      if (parent !== window) sendReady();
    }
    // A prototype link swaps the template markup (fresh `mobile` on its shell): start the new page and apply the options.
    afterNavigate(({ shallow, type }) => {
      if (shallow && type === 'goto') return;

      void tick().then(start);
    });

    onMount(() => {
      // Opened directly (not in the gallery frame): ?mode=dark&theme=…&surface=…&radius=…&density=…&mobile=native|web&state=loading|empty|error
      options = optionsFromQuery(new URLSearchParams(location.search));
      applyOptions();
      const onMessage = (e: MessageEvent) => {
        const message = previewMessage(e, parent);
        if (message?.type !== 'pm-preview-options') return;
        options = message.options;
        applyOptions();
      };
      addEventListener('message', onMessage);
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
      return () => { revision++; stop?.(); document.removeEventListener('submit', onSubmit); document.removeEventListener('click', onClick); removeEventListener('message', onMessage); };
    });
  return (
    <><div class="pm-contents" data-pm-preview ref={refTo(root)} innerHTML={props.data.html} /></>
  )
}
