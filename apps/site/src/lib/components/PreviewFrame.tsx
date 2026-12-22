import './PreviewFrame.css'
import { bindable, state, watch, refTo } from '#lib/reactive.ts'
import { applyPreviewOptions, type PreviewOptions, type PropValues } from '#lib/preview.ts'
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
  const loaded = bindable(() => props.loaded, false);
  const frame = state<HTMLIFrameElement>();
  const active = state<Document>();
  const site = useSiteSurface();

  // An iframe may finish before this island starts. Treat load, the ready
  // message and the saved ready marker as one hand-off per document.
  let settling: ReturnType<typeof setTimeout> | undefined;
  function settle() {
    const doc = frame.value?.contentDocument;
    if (!doc || doc.URL === 'about:blank') return;
    clearTimeout(settling);
    if (previewReady(frame.value)) {
      active.value = doc;
      loaded.value = true;
    } else if (doc.readyState === 'complete') {
      // Show the server markup if the script failed. A slow script can still
      // become active later and receive the current props for the first time.
      active.value = undefined;
      settling = setTimeout(() => {
        if (frame.value?.contentDocument === doc) loaded.value = true;
      }, 2500);
    }
  }
  watch(() => {
    const onMessage = (e: MessageEvent) => {
      if (previewMessage(e, frame.value?.contentWindow)?.type === 'pm-preview-ready') settle();
    };
    addEventListener('message', onMessage);
    settle();
    return () => { clearTimeout(settling); removeEventListener('message', onMessage); };
  });

  // Set the first paint synchronously. The child keeps these options for
  // prototype links. A slider move must never send a fresh copy of the props.
  watch(() => {
    const doc = active.value ?? (loaded.value ? frame.value?.contentDocument : undefined);
    if (!doc) return;
    const options = { ...props.options, surface: props.options.surface || site.current };
    applyPreviewOptions(options, doc.documentElement);
    if (active.value) sendOptions(doc.defaultView, options);
  });
  watch(() => {
    if (active.value && props.values) sendProps(active.value.defaultView, props.values);
  });
  return (
    <><div class="preview s-preview-frame" data-mode={props.options.mode} data-loaded={loaded.value ? '' : undefined} aria-busy={loaded.value ? undefined : 'true'}>{(!loaded.value && (props.placeholder ?? true)) ? (<><div class="pm-skeleton wait" role="status" aria-label="Loading preview"></div></>) : null}
<iframe src={props.src} title={props.title} onLoad={settle} ref={refTo(frame)}></iframe></div></>
  )
}
