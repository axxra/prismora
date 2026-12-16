import { computed } from 'fyrqo'
import { afterNavigate } from '#lib/app-state.ts'
import { PATTERN_ROUTES } from '@prismora/elements/patterns'
import { type IncomingOptions, applyPreviewOptions, optionsFromQuery } from '#lib/preview.ts'
import { onMount, state, tick, refTo } from '#lib/reactive.ts'
import { previewMessage, sendReady } from '#lib/preview-protocol.ts'

import { error, type RequestContext } from 'fyrqo/server'
import { PATTERNS, type Pattern, patternById } from '@prismora/elements/patterns'

export const prerender = { entries: () => PATTERNS.map((p) => ({ id: p.id })) }

export const loader = ({ params }: RequestContext) => {
  const pattern = patternById(params.id ?? '')
  if (!pattern) throw error(404, 'Unknown template')
  // Only the id: island props travel as JSON, which has no functions (the pattern's behaviour), so the island looks
  // the pattern up itself, on the server and in the browser.
  return { id: pattern.id }
}

type PageData = ReturnType<typeof loader>

/**
 * A template's behaviour, started on its own sample data. definePattern() pairs the two, so they always match; `Pattern`
 * cannot say so (its behaviour takes `never`), but a method signature takes the pair as it is, its parameters being
 * compared both ways.
 */
interface Behaviour { setup(root: HTMLElement, data: Pattern['data']): () => void }
function startBehaviour(pattern: Pattern, root: HTMLElement): (() => void) | undefined {
  if (!pattern.behavior) return undefined
  const behaviour: Behaviour = { setup: pattern.behavior }
  return behaviour.setup(root, pattern.data)
}

export default function PreviewPage(props: { data: PageData }) {
  'use island';
  const pattern = patternById(props.data.id)!;
  /** Links between templates become a clickable prototype; other app routes are placeholders. */
    const html = computed(() => pattern.html.replace(/href="(\/[^"#?]*)([^"]*)"/g, (_m, path: string, rest: string) => {
      const id = PATTERN_ROUTES[path];
      return id ? `href="/examples/${id}/preview${rest.startsWith('#') ? rest : ''}"` : `href="#" data-route="${path}"`;
    }));

    /** Display options from the gallery frame (postMessage) or the URL (full screen); kept across prototype links. */
    let options: IncomingOptions | undefined;
    const applyOptions = () => applyPreviewOptions(options);
    // The template's behaviour module makes its controls work, exactly as it does in an app.
    const root = state<HTMLElement | undefined>();
    let stop: (() => void) | undefined;
    function start() {
      stop?.();
      stop = root.value ? startBehaviour(pattern, root.value) : undefined;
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
        const message = previewMessage(e, parent);
        if (message?.type !== 'pm-preview-options') return;
        options = message.options;
        applyOptions();
      };
      addEventListener('message', onMessage);
      if (parent !== window) sendReady();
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
  return (
    <><div class="pm-contents" data-pm-preview ref={refTo(root)} innerHTML={html.value} /></>
  )
}
