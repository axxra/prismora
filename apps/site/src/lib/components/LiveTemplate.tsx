import './LiveTemplate.css'
import { computed } from 'fyrqo'
import { boxSize, state, watch, refTo, bindTo } from '#lib/reactive.ts'
import { GallerySkeleton } from '#lib/components/GallerySkeleton.tsx'
import { PreviewFrame } from '#lib/components/PreviewFrame.tsx'
import { inTurn, inView } from '#lib/in-view.ts'
import { useSiteLook } from '#lib/site-mode.ts'
import { type PreviewOptions, lookOptions } from '#lib/preview.ts'

export function LiveTemplate(props: { id: string; title: string }) {
  'use island';
  /**
     * A template drawn live in a gallery card: its own preview page in a frame at a desktop size, scaled down to the
     * card, in the site's mode, theme, surface, corners and density (a change in Display settings reaches it at once).
     * The frame is made when the card first comes near the window, one card after the other, and then kept: scrolling away and back, or a change
     * of Display settings, never draws it again; a skeleton shaped like a page shows until it has drawn once. Only to look at: the card's
     * link opens the template.
     */

    /** The desktop the template is drawn on before it is scaled to the card (16:10, as the card). */
    const viewWidth = 1280;

    const box = state<HTMLElement>();
    const width = state(0);
    const near = state(false);
    const loaded = state(false);
    const look = useSiteLook();

    // The frames are made one after the other, and a card that has left before its turn gives it up.
    let endTurn: (() => void) | undefined;
    watch(() => {
      if (!box.value) return;
      const unwatch = inView(box.value, (v) => {
        if (v) endTurn ??= inTurn(() => { near.value = true; });
        else if (!near.value) { endTurn?.(); endTurn = undefined; }
      }, '50%');
      return () => { unwatch(); endTurn?.(); };
    });
    watch(() => { if (loaded.value) endTurn?.(); });
    watch(() => {
      if (box.value && near.value) return boxSize('clientWidth', (v) => (width.value = v))(box.value);
    });
    // The site's own Display settings, as <html> carries them.
    const options = computed<PreviewOptions>(() => lookOptions(look.current));
  return (
    <><div class="live s-live-template" aria-busy={near.value && loaded.value ? undefined : 'true'} aria-hidden="true" ref={refTo(box)}>{(near.value) ? (<><div class="view" inert style={{ "--view-width": `${viewWidth}px`, "--view-scale": width.value / viewWidth }}><PreviewFrame src={`/examples/${props.id}/preview`} title={`${props.title} preview`} options={options.value} placeholder={false} loaded={bindTo(loaded)} /></div></>) : null}
<GallerySkeleton kind="page" done={near.value && loaded.value} /></div></>
  )
}
