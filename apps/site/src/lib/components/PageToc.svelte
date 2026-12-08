<script lang="ts">
  /**
   * "On this page": the sections of a page, the one being read marked, in Prismora's nav. A column of its own on a
   * wide screen (chrome.toc); narrower, a sheet opened by a floating "On this page" button. Docs and component
   * pages share it. Give the headings, or a selector to read them from the page (`h2[id]` inside it).
   */
  import { tick } from 'svelte';
  import { on } from 'svelte/events';
  import { press } from '#lib/elements.ts';
  import PanelSheet, { openSheet, closeSheet } from './PanelSheet.svelte';
  import { chrome } from '#lib/chrome.svelte.ts';
  import { icon } from '@prismora/icons';
  import { tableOfContents } from '#lib/site-icons.ts';

  type Heading = { level: number; id: string; text: string };
  let { headings: given, scan, title = 'On this page', key, active = $bindable('') }: {
    headings?: Heading[];
    /** Read the headings from the page instead: the `h2[id]` inside the element this selects (not those of its sheets and popovers). */
    scan?: string;
    title?: string;
    /** Changes when the page does (scan again). */
    key?: unknown;
    /** The section being read (the docs menu marks it too). */
    active?: string;
  } = $props();

  let scanned = $state<Heading[]>([]);
  $effect(() => {
    void key;
    if (!scan) return;
    void tick().then(() => {
      const root = document.querySelector(scan);
      scanned = root ? [...root.querySelectorAll<HTMLElement>('h2[id]')].filter((h) => !h.closest('[popover]')).map((h) => ({ level: 2, id: h.id, text: h.textContent?.trim() ?? '' })) : [];
    });
  });
  const headings = $derived(given ?? scanned);
  /** Sections with their subsections, drawn as the docs menu draws a page's sections: hanging from a guide line. */
  const tree = $derived.by(() => {
    const out: { h: Heading; children: Heading[] }[] = [];
    const top = Math.min(...headings.map((h) => h.level));
    for (const h of headings) {
      if (h.level === top || !out.length) out.push({ h, children: [] });
      else out.at(-1)!.children.push(h);
    }
    return out;
  });

  // The last heading above the reading line (a third down the viewport); the first before any is reached.
  $effect(() => {
    const ids = headings.map((h) => h.id);
    active = ids[0] ?? '';
    if (!ids.length) return;
    const els = ids.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => !!el);
    const pick = () => {
      const line = innerHeight / 3;
      let current = els[0]?.id ?? '';
      for (const el of els) { if (el.getBoundingClientRect().top <= line) current = el.id; else break; }
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) current = els.at(-1)?.id ?? current;
      active = current;
    };
    pick();
    addEventListener('scroll', pick, { passive: true });
    addEventListener('resize', pick);
    return () => { removeEventListener('scroll', pick); removeEventListener('resize', pick); };
  });
</script>

{#if headings.length > 1}
  <PanelSheet id="doc-toc-sheet" {title} sheet={!chrome.toc}>
    <!-- Following a link inside closes the sheet. -->
    <nav class="pm-nav doc-toc" aria-label="On this page" {@attach (nav) => on(nav, 'click', (e) => { if ((e.target as HTMLElement).closest('a')) closeSheet('doc-toc-sheet'); })}>
      {#if chrome.toc}<h2 class="pm-nav-heading">{title}</h2>{/if}
      <div class="pm-nav-list" role="list">
        {#each tree as { h, children } (h.id)}
          <!-- A section holding the one being read stays marked; Prismora's nav fills only the deepest. -->
          <div class="pm-nav-item" role="listitem">
            <a class="pm-nav-link" href="#{h.id}" aria-current={active === h.id || children.some((c) => c.id === active) ? 'location' : undefined}><span class="pm-nav-label">{h.text}</span></a>
            {#if children.length}
              <div class="pm-nav-children" data-guide role="list" aria-label={h.text}>
                {#each children as c (c.id)}
                  <div class="pm-nav-item" role="listitem"><a class="pm-nav-link" href="#{c.id}" aria-current={active === c.id ? 'location' : undefined}><span class="pm-nav-label">{c.text}</span></a></div>
                {/each}
              </div>
            {/if}
          </div>
        {/each}
      </div>
    </nav>
  </PanelSheet>
  {#if !chrome.toc}
    <pm-fab class="doc-toc-btn" label="On this page" extended position="start" variant="soft" {@attach press(() => openSheet('doc-toc-sheet'))}><span slot="icon">{@html icon(tableOfContents)}</span></pm-fab>
  {/if}
{/if}
