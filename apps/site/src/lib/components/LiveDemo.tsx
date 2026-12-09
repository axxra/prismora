import './LiveDemo.css'
import { computed } from 'fyrqo'
import { attach, boxSize, state, watch } from '#lib/reactive.ts'
import { GallerySkeleton } from '#lib/components/GallerySkeleton.tsx'
import { inView } from '#lib/in-view.ts'
import { tick } from '#lib/reactive.ts'

export function LiveDemo(props: { html: string; stage: { width: number; height: number; column?: string; firstOnly: boolean } }) {
  'use island';
  /**
     * A component's demo drawn live in a gallery card: the real elements on the site's own theme, mode and surface, so
     * a change in Display settings shows in every card at once. It is drawn when the card comes near the window (a
     * skeleton until then and while its elements load), on a stage the size of a page column, then zoomed so the demo
     * fills the card. Only to look at: nothing in it takes focus or clicks (the card's link does).
     */
    
    
    

    

    const box = state<HTMLElement>();
    const width = state(0);
    const near = state(false);
    const ready = state(false);
    const content = state<HTMLElement>();
    const stageEl = state<HTMLElement>();
    const height = state(0);
    /** The part of the stage the demo covers (stage pixels), measured once it has drawn and whenever it resizes. */
    const area = state<{ x: number; y: number; w: number; h: number }>();
    /** Room kept around the demo in the card, in card pixels. */
    const PAD = 12;

    function measure() {
      if (!stageEl.value || !content.value) return;
      const s = stageEl.value.getBoundingClientRect();
      const k = s.width / props.stage.width || 1;
      const boxes = [...content.value.children].map((el) => el.getBoundingClientRect()).filter((b) => b.width > 0 && b.height > 0);
      if (!boxes.length) return;
      const x = Math.min(...boxes.map((b) => b.left)), y = Math.min(...boxes.map((b) => b.top));
      const r = Math.max(...boxes.map((b) => b.right)), btm = Math.max(...boxes.map((b) => b.bottom));
      area.value = { x: (x - s.left) / k, y: (y - s.top) / k, w: (r - x) / k, h: (btm - y) / k };
    }
    /** The demo fills the card (never larger than life, never past the stage's own scale). */
    const transform = computed(() => {
      if (!width.value || !height.value) return 'scale(0)';
      const base = width.value / props.stage.width;
      if (!area.value) return `scale(${base})`;
      const k = Math.max(base, Math.min((width.value - 2 * PAD) / area.value.w, (height.value - 2 * PAD) / area.value.h, 1));
      const tx = width.value / 2 - (area.value.x + area.value.w / 2) * k, ty = height.value / 2 - (area.value.y + area.value.h / 2) * k;
      return `translate(${tx}px, ${ty}px) scale(${k})`;
    });
    watch(() => {
      if (!ready.value || !content.value) return;
      measure();
      const seen = new ResizeObserver(() => measure());
      for (const el of content.value.children) seen.observe(el);
      return () => seen.disconnect();
    });

    watch(() => { if (box.value) return inView(box.value, (v) => { if (v) near.value = true; }); });
    // Shown once its elements are registered and have drawn (at most a few seconds: a slow one shows as it is).
    watch(() => {
      if (!near.value || !content.value) return;
      let gone = false;
      void tick().then(async () => {
        const tags = [...new Set([...content.value!.querySelectorAll(':not(:defined)')].map((e) => e.localName))];
        await Promise.race([Promise.all(tags.map((t) => customElements.whenDefined(t))), new Promise((r) => setTimeout(r, 4000))]);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        if (!gone) ready.value = true;
      });
      return () => { gone = true; };
    });
  return (
    <><div class="live s-live-demo" data-ready={ready.value ? '' : undefined} aria-busy={ready.value ? undefined : 'true'} aria-hidden="true" ref={(node$: Element) => { box.value = node$ as never; attach(boxSize('clientWidth', (v) => (width.value = v)))(node$); attach(boxSize('clientHeight', (v) => (height.value = v)))(node$) }}><GallerySkeleton kind="demo" done={ready.value} />
{(near.value) ? (<><div class="stage" inert style={{ "inline-size": `${props.stage.width}px`, "block-size": `${props.stage.height}px`, "transform": transform.value }} ref={(node$: Element) => { stageEl.value = node$ as never }}><div class={`pm-cluster site-demo-content${props.stage.firstOnly ? ' first-only' : ''}`.trim()} style={{ "max-inline-size": props.stage.column }} ref={(node$: Element) => { content.value = node$ as never }} innerHTML={props.html} /></div></>) : null}</div></>
  )
}
