<script lang="ts">
  import type { Snippet } from 'svelte';
  import { chrome } from '#lib/chrome.svelte.ts';
  import { icon } from '@prismora/icons';
  import { menu } from '#lib/site-icons.ts';
  import { openSheet } from '#lib/components/PanelSheet.svelte';

  /**
   * The docs and component sidebars: Prismora's nav beside the page on wide screens; narrower, a floating action
   * button opens it in Prismora's drawer (from the start edge on the web, a bottom sheet in native mode), with the
   * title and close button in its header, the list scrolling in its body and `foot` in its footer.
   */
  let { id, label, heading, button, head, foot, children, navEl = $bindable() }: {
    id: string; label: string; heading: string; button: string;
    head?: Snippet; foot?: Snippet; children: Snippet; navEl?: HTMLElement;
  } = $props();

  /** Opened: the current item in the middle of the list. */
  const onOpen = (e: Event) => (e.currentTarget as HTMLElement).querySelector('[aria-current="location"], [aria-current="true"], [aria-current="page"]')?.scrollIntoView({ block: 'center' });
</script>

{#snippet list()}
  <nav class="pm-nav doc-nav" aria-label={label} bind:this={navEl} id={chrome.sidebar ? id : undefined}>{@render head?.()}{@render children()}</nav>
{/snippet}

{#if chrome.sidebar}
  {@render list()}
{:else}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (the click comes from the button inside the FAB, which keys activate too) -->
  <pm-fab class="doc-menu-btn" label={button} extended onclick={() => openSheet(id)}><span slot="icon">{@html icon(menu)}</span></pm-fab>
  <pm-drawer {id} class="side-menu" side={chrome.native ? 'bottom' : 'start'} {heading} onpm-open={onOpen}>
    {@render list()}
    {#if foot}<div slot="footer" class="side-menu-foot">{@render foot()}</div>{/if}
  </pm-drawer>
{/if}

<style>
  /* The footer's links share its width. */
  .side-menu-foot { display: flex; gap: var(--pm-space-2); inline-size: 100%; }
  .side-menu-foot > :global(.pm-button) { flex: 1; }
</style>
