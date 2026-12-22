import './LiveDemo.css'
import { computed } from 'fyrqo'
import { state, tick, watch, refTo } from '#lib/reactive.ts'
import { GallerySkeleton } from '#lib/components/GallerySkeleton.tsx'
import { inView } from '#lib/in-view.ts'

export function LiveDemo(props: { html: string; stage: { width: number; height: number; column?: string | undefined; firstOnly: boolean } }) {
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

    watch(() => {
      const card = box.value;
      if (!card) return;
      if (!near.value) return inView(card, (v) => { if (v) near.value = true; });
      // Cards that have never been seen need no resize observer.
      const size = () => { width.value = card.clientWidth; height.value = card.clientHeight; };
      const ro = new ResizeObserver(size);
      ro.observe(card);
      size();
      return () => ro.disconnect();
    });
    // Shown once its elements are registered and have drawn (at most a few seconds: a slow one shows as it is).
    watch(() => {
      if (!near.value || !content.value) return;
      const demo = content.value;
      let gone = false;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      void tick().then(async () => {
        if (gone) return;
        const tags = [...new Set([...demo.querySelectorAll(':not(:defined)')].map((e) => e.localName))];
        if (tags.length) {
          await Promise.race([Promise.all(tags.map((t) => customElements.whenDefined(t))), new Promise((r) => { timeout = setTimeout(r, 4000); })]);
          clearTimeout(timeout);
          if (gone) return;
        }
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        if (!gone) ready.value = true;
      });
      return () => { gone = true; clearTimeout(timeout); };
    });
  return (
    <><div class="live s-live-demo" data-ready={ready.value ? '' : undefined} aria-busy={ready.value ? undefined : 'true'} aria-hidden="true" ref={refTo(box)}><GallerySkeleton kind="demo" done={ready.value} />
{(near.value) ? (<><div class="stage" inert style={{ "--stage-width": `${props.stage.width}px`, "--stage-height": `${props.stage.height}px`, "--stage-transform": transform.value }} ref={refTo(stageEl)}><div class={`pm-cluster site-demo-content${props.stage.firstOnly ? ' first-only' : ''}`.trim()} style={{ "--stage-column": props.stage.column }} ref={refTo(content)} innerHTML={props.html} /></div></>) : null}</div></>
  )
}
