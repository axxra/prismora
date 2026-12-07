<script lang="ts" module>
  /** What the dialog shows: a preview page and its name. */
  export interface PreviewTarget { src: string; title: string }
  /**
   * A press on a preview link that should open the dialog: a plain one. Ctrl, Cmd, Shift or the middle button keep
   * the browser's own choice (a new tab or window), so a new tab is always there when asked for, never forced.
   */
  export function plainPress(e: MouseEvent): boolean {
    return e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
  }
</script>

<script lang="ts">
  /**
   * A preview at full size without leaving the page: Prismora's dialog (`size="full"`) holding the preview page in a
   * frame. A gallery card's preview is drawn in the site's mode, theme, surface, corners and density; a playground
   * passes its own options. Opening it in a new tab is a choice in the footer, not the default.
   */
  import PreviewFrame from '#lib/components/PreviewFrame.svelte';
  import { useSiteMode } from '#lib/site-mode.svelte.ts';
  import { icon } from '@prismora/icons';
  import { externalLink } from '#lib/site-icons.ts';
  import type { PreviewOptions } from '#lib/preview.ts';

  let { id = 'preview-dialog', options }: { id?: string; options?: PreviewOptions } = $props();

  let dialog = $state<HTMLElement & { show(): void; hide(): void }>();
  let target = $state<PreviewTarget>();
  const mode = useSiteMode();
  let look = $state({ theme: '', surface: '', radius: '', density: '' });
  $effect(() => {
    const root = document.documentElement;
    const read = () => { look = { theme: root.dataset.theme ?? '', surface: root.dataset.surface ?? '', radius: root.dataset.radius ?? '', density: root.dataset.density ?? '' }; };
    read();
    const seen = new MutationObserver(read);
    seen.observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-surface', 'data-radius', 'data-density'] });
    return () => seen.disconnect();
  });
  const shown = $derived<PreviewOptions>(options ?? { mode: mode.current, theme: look.theme || 'default', surface: look.surface, radius: look.radius, density: look.density, mobile: 'web' });

  /**
   * Escape closes the dialog also while the preview has the focus: a key pressed in the frame goes to the preview's own
   * page, which the dialog never hears. Each page the frame loads (same site) is listened to.
   */
  function escapeFromFrame(box: HTMLElement) {
    const listen = (e: Event) => {
      const win = (e.target as HTMLIFrameElement).contentWindow;
      win?.addEventListener('keydown', (k) => {
        // A dialog or menu open in the preview closes first.
        if (k.key === 'Escape' && !k.defaultPrevented && !win.document.querySelector(':modal, :popover-open')) dialog?.hide();
      });
    };
    box.addEventListener('load', listen, true);
    return () => box.removeEventListener('load', listen, true);
  }

  /** Show a preview in the dialog. */
  export function open(next: PreviewTarget) {
    target = next;
    void customElements.whenDefined('pm-dialog').then(() => dialog?.show());
  }
</script>

<pm-dialog bind:this={dialog} {id} class="preview-dialog" size="full" heading={target?.title ?? 'Preview'} onpm-close={() => (target = undefined)}>
  {#if target}
    <div class="frame" {@attach escapeFromFrame}><PreviewFrame src={target.src} title="{target.title} preview" options={shown} /></div>
  {/if}
  <div slot="footer" class="pm-cluster pm-justify-end">
    {#if target}
      <a class="pm-button" data-variant="soft" data-tone="neutral" href={target.src} target="_blank" rel="noopener">{@html icon(externalLink)}Open in a new tab</a>
    {/if}
  </div>
</pm-dialog>

<style>
  /* The frame fills the dialog's body. */
  .frame { block-size: calc(100dvh - var(--pm-space-24) * 2); min-block-size: 20rem; border-radius: var(--pm-radius-md); overflow: hidden; border: var(--pm-border-width, 1px) solid var(--pm-sf-border); }
</style>
