import './PreviewFrame.css'
import { computed } from 'fyrqo'
import { bindable, state, watch, refTo } from '#lib/reactive.ts'
import type { PreviewOptions, PropValues } from '#lib/preview.ts'
import { useSiteSurface } from '#lib/site-surface.ts'
import { previewMessage, previewReady, sendOptions, sendProps } from '#lib/preview-protocol.ts'

export function PreviewFrame(props: {
    src: string; title: string; options: PreviewOptions; values?: PropValues;
    /** Whether the preview has drawn (bindable: a card with its own placeholder waits for it). */
    loaded?: boolean;
    /** Show the frame's own skeleton while it loads (off when the parent draws one). */
    placeholder?: boolean;
  }) {
  'use island';
  /**
     * A preview page (`/examples/<id>/preview`, `/components/<tag>/preview`) in an iframe: its own viewport, so phone
     * widths trigger the real phone layouts, with the display options applied to the iframe's <html>: mode, theme,
     * surface, radius, density and native/web phone layout. A component preview also gets the playground's props.
     * Fills its parent; the page decides the frame's size and chrome.
     */
    
    

    const loaded = bindable(() => props.loaded, false);

    const frame = state<HTMLIFrameElement | undefined>();
    // A preview that names no surface has the site's: the frame is a document of its own and has to be told.
    const site = useSiteSurface();
    const shown = computed(() => ({ ...props.options, surface: props.options.surface || site.current }));

    function apply() {
      const root = frame.value?.contentDocument?.documentElement;
      if (!root) return;
      root.dataset.mode = props.options.mode;
      root.dataset.theme = props.options.theme;
      for (const k of ['surface', 'radius', 'density'] as const) {
        if (shown.value[k]) root.setAttribute(`data-${k}`, shown.value[k]); else root.removeAttribute(`data-${k}`);
      }
      // Templates opt into native patterns on their own app shell; "web" switches them off everywhere.
      root.setAttribute('mobile', props.options.mobile === 'native' ? '' : 'false');
      for (const el of root.querySelectorAll('[mobile]')) el.setAttribute('mobile', props.options.mobile === 'native' ? '' : 'false');
      // The preview keeps the options too, and re-applies them when its own links swap the page.
      sendOptions(frame.value?.contentWindow, shown.value);
      if (props.values) sendProps(frame.value?.contentWindow, props.values);
    }
    /** A preview that loaded and never says it is ready (its script failed) is shown anyway, as the server drew it. */
    let settling: ReturnType<typeof setTimeout> | undefined;
    function settle() {
      apply();
      settling ??= setTimeout(() => (loaded.value = true), 2500);
    }
    watch(() => () => clearTimeout(settling));
    watch(() => { void [props.options.mode, props.options.theme, shown.value.surface, props.options.radius, props.options.density, props.options.mobile, props.options.state, JSON.stringify(props.values)]; apply(); });
    // The preview says when it has hydrated (after the iframe's load event): send the options again then.
    watch(() => {
      const onMessage = (e: MessageEvent) => {
        if (previewMessage(e, frame.value?.contentWindow)?.type !== 'pm-preview-ready') return;
        apply();
        loaded.value = true;
      };
      addEventListener('message', onMessage);
      // The frame is in the server's HTML and loads while this island's code is still on its way, so the preview
      // can be ready, and the frame loaded, before anything here listens. Neither event comes again: ask.
      if (previewReady(frame.value)) {
        apply();
        loaded.value = true;
      } else if (frame.value?.contentDocument?.readyState === 'complete' && frame.value.contentWindow?.location.href !== 'about:blank') settle();
      return () => removeEventListener('message', onMessage);
    });
  return (
    <><div class="preview s-preview-frame" data-mode={props.options.mode} data-loaded={loaded.value ? '' : undefined} aria-busy={loaded.value ? undefined : 'true'}>{(!loaded.value && (props.placeholder ?? true)) ? (<><div class="pm-skeleton wait" role="status" aria-label="Loading preview"></div></>) : null}
<iframe src={props.src} title={props.title} onLoad={settle} ref={refTo(frame)}></iframe></div></>
  )
}
