import './LiveTemplate.css'
import { computed } from 'fyrqo'
import { attach, boxSize, lens, state, watch } from '#lib/reactive.ts'
import { GallerySkeleton } from '#lib/components/GallerySkeleton.tsx'
import { PreviewFrame } from '#lib/components/PreviewFrame.tsx'
import { inView } from '#lib/in-view.ts'
import { useSiteLook } from '#lib/site-mode.ts'
import { type PreviewOptions, lookOptions } from '#lib/preview.ts'

export function LiveTemplate(props: { id: string; title: string }) {
  'use island';
  /**
     * A template drawn live in a gallery card: its own preview page in a frame at a desktop size, scaled down to the
     * card, in the site's mode, theme, surface, corners and density (a change in Display settings reaches it at once).
     * The frame is made when the card first comes near the window and then kept: scrolling away and back, or a change
     * of Display settings, never draws it again; a skeleton shaped like a page shows until it has drawn once. Only to look at: the card's
     * link opens the template.
     */
    
    
    
    
    

    
    /** The desktop the template is drawn on before it is scaled to the card (16:10, as the card). */
    const VIEW = { width: 1280, height: 800 };

    const box = state<HTMLElement>();
    const width = state(0);
    const near = state(false);
    const loaded = state(false);
    const look = useSiteLook();

    watch(() => { if (box.value) return inView(box.value, (v) => { if (v) near.value = true; }, '50%'); });
    // The site's own Display settings, as <html> carries them.
    const options = computed<PreviewOptions>(() => lookOptions(look.current));
  return (
    <><div class="live s-live-template" aria-busy={near.value && loaded.value ? undefined : 'true'} aria-hidden="true" ref={(node$: Element) => { box.value = node$ as never; attach(boxSize('clientWidth', (v) => (width.value = v)))(node$) }}>{(near.value && (width.value || loaded.value)) ? (<><div class="view" inert style={{ "inline-size": `${VIEW.width}px`, "block-size": `${VIEW.height}px`, "scale": width.value / VIEW.width }}><PreviewFrame src={`/examples/${props.id}/preview`} title={`${props.title} preview`} options={options.value} placeholder={false} loaded={lens(() => loaded.value, (v) => (loaded.value = v as never))} /></div></>) : null}
<GallerySkeleton kind="page" done={near.value && loaded.value} /></div></>
  )
}
