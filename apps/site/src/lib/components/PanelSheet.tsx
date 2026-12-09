import type { JSX } from 'fyrqo'
import './PanelSheet.css'
import type { Snippet } from '#lib/snippet.ts'

type Drawer = HTMLElement & { show(): void; hide(): Promise<void> | void };
  /** Opens the sheet `id` (a `<pm-drawer>`), once its element is registered. */
  export function openSheet(id: string): void {
    void customElements.whenDefined('pm-drawer').then(() => (document.getElementById(id) as Drawer | null)?.show());
  }
  /** Closes the sheet `id`. */
  export function closeSheet(id: string): void {
    void (document.getElementById(id) as Partial<Drawer> | null)?.hide?.();
  }

export function PanelSheet(props: {
    id: string; title: string; sheet: boolean; peek?: boolean; actions?: Snippet; children: JSX.Element;
  }) {
  'use island';
  /**
     * A panel of the page that is a bottom sheet on a phone: beside the content (or wherever it is placed) on a wide
     * screen; narrower, Prismora's own bottom drawer (`<pm-drawer side="bottom">`: grab handle, swipe down to close,
     * a header with the title and the close button, a body that scrolls and a footer), as tall as its content.
     * Open it with `openSheet(id)`. `actions` go in the drawer's footer. `peek` keeps the page visible and undimmed
     * above it, for controls whose effect you watch (a playground's props): opening it brings the page's
     * `[data-peek-target]` (the preview) up under the header, and the sheet stops short of it.
     */
    

    

    function onOpen() {
      if (!(props.peek ?? false)) return;
      const target = document.querySelector<HTMLElement>('[data-peek-target]');
      if (!target) return;
      const header = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0;
      const top = target.getBoundingClientRect().top - header - 8;
      if (Math.abs(top) > 4) scrollBy({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
  return (
    <>
{(props.sheet) ? (<><pm-drawer class="panel-sheet s-panel-sheet" id={props.id} side="bottom" heading={props.title} data-peek={(props.peek ?? false) ? '' : undefined} onPm-open={onOpen}><div class="panel-body">{props.children}</div>
{(props.actions) ? (<><div class="pm-cluster" slot="footer">{props.actions()}</div></>) : null}</pm-drawer></>) : (<>{props.children}</>)}</>
  )
}
