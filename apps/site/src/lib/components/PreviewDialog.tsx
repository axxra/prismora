import './PreviewDialog.css'
import { computed, onMount } from 'fyrqo'
import { attach, state, watch } from '#lib/reactive.ts'
import { PreviewFrame } from '#lib/components/PreviewFrame.tsx'
import { useSiteMode } from '#lib/site-mode.ts'
import { icon } from '@prismora/icons'
import { externalLink } from '#lib/site-icons.ts'
import type { PreviewOptions } from '#lib/preview.ts'
import { Raw } from '#lib/components/Raw.tsx'

/** What the dialog shows: a preview page and its name. */
  export interface PreviewTarget { src: string; title: string }
  /**
   * A press on a preview link that should open the dialog: a plain one. Ctrl, Cmd, Shift or the middle button keep
   * the browser's own choice (a new tab or window), so a new tab is always there when asked for, never forced.
   */
  export function plainPress(e: MouseEvent): boolean {
    return e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
  }

/** The open function of each dialog on the page, by its id. */
const OPEN = new Map<string, (next: PreviewTarget) => void>();

/** Show a preview in the dialog `id` (the one a page draws with `<PreviewDialog id>`). */
export function openPreview(next: PreviewTarget, id = 'preview-dialog'): void {
  OPEN.get(id)?.(next);
}

export function PreviewDialog(props: { id?: string; options?: PreviewOptions }) {
  /**
     * A preview at full size without leaving the page: Prismora's dialog (`size="full"`) holding the preview page in a
     * frame. A gallery card's preview is drawn in the site's mode, theme, surface, corners and density; a playground
     * passes its own options. Opening it in a new tab is a choice in the footer, not the default.
     */
    
    
    
    
    

    

    const dialog = state<HTMLElement & { show(): void; hide(): void }>();
    const target = state<PreviewTarget>();
    const mode = useSiteMode();
    const look = state({ theme: '', surface: '', radius: '', density: '' });
    watch(() => {
      const root = document.documentElement;
      const read = () => { look.value = { theme: root.dataset.theme ?? '', surface: root.dataset.surface ?? '', radius: root.dataset.radius ?? '', density: root.dataset.density ?? '' }; };
      read();
      const seen = new MutationObserver(read);
      seen.observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-surface', 'data-radius', 'data-density'] });
      return () => seen.disconnect();
    });
    const shown = computed<PreviewOptions>(() => props.options ?? { mode: mode.current, theme: look.value.theme || 'default', surface: look.value.surface, radius: look.value.radius, density: look.value.density, mobile: 'web' });

    /**
     * Escape closes the dialog also while the preview has the focus: a key pressed in the frame goes to the preview's own
     * page, which the dialog never hears. Each page the frame loads (same site) is listened to.
     */
    function escapeFromFrame(box: HTMLElement) {
      const listen = (e: Event) => {
        const win = (e.target as HTMLIFrameElement).contentWindow;
        win?.addEventListener('keydown', (k) => {
          // A dialog or menu open in the preview closes first.
          if (k.key === 'Escape' && !k.defaultPrevented && !win.document.querySelector(':modal, :popover-open')) dialog.value?.hide();
        });
      };
      box.addEventListener('load', listen, true);
      return () => box.removeEventListener('load', listen, true);
    }

    /** Show a preview in the dialog. */
    function open(next: PreviewTarget) {
      target.value = next;
      void customElements.whenDefined('pm-dialog').then(() => dialog.value?.show());
    }
    onMount(() => {
      const id = props.id ?? 'preview-dialog';
      OPEN.set(id, open);
      return () => { if (OPEN.get(id) === open) OPEN.delete(id); };
    });
  return (
    <>{' '}
<pm-dialog class="preview-dialog s-preview-dialog" id={(props.id ?? 'preview-dialog')} size="full" heading={target.value?.title ?? 'Preview'} onPm-close={() => (target.value = undefined)} ref={(node$: Element) => { dialog.value = node$ as never }}>{(target.value) ? (<><div class="frame" ref={attach(escapeFromFrame)}><PreviewFrame src={target.value.src} title={`${target.value.title} preview`} options={shown.value} /></div></>) : null}
<div class="pm-cluster pm-justify-end" slot="footer">{(target.value) ? (<><a class="pm-button" data-variant="soft" data-tone="neutral" href={target.value.src} target="_blank" rel="noopener"><Raw html={icon(externalLink)} />Open in a new tab</a></>) : null}</div></pm-dialog></>
  )
}
