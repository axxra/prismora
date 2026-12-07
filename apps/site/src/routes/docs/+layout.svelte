<script lang="ts">
  import { chrome, shownPath } from '#lib/chrome.svelte.ts';
  import { changelogView } from '#lib/changelog-view.svelte.ts';
  import { page } from '$app/state';
  import { DOC_NAV } from '#lib/docs.ts';
  import PrismField from '#lib/hero/PrismField.svelte';
  import PageToc from '#lib/components/PageToc.svelte';
  import SideMenu from '#lib/components/SideMenu.svelte';
  import Pager from '#lib/components/Pager.svelte';
  import { icon } from '@prismora/icons';
  import { arrowRight, chevronRight } from '#lib/site-icons.ts';
  /** The section being read, from PageToc. */
  let active = $state('');
  let { data, children } = $props();

  /** The docs menu's search: pages whose title (or a section of the current one) has the words typed. */
  let query = $state('');
  const words = $derived(query.trim().toLowerCase().split(/\s+/).filter(Boolean));
  const matches = (text: string) => words.every((w) => text.toLowerCase().includes(w));
  const groups = $derived(DOC_NAV.map((g) => ({ ...g, items: g.items.filter((it) => !words.length || matches(`${g.group} ${it.label}`)) })).filter((g) => g.items.length));
  const onChangelog = $derived(page.url.pathname.replace(/\/$/, '') === '/docs/changelog');
  /** The release open on the changelog page (the newest until one is chosen). */
  const release = $derived(onChangelog ? (data.releases.find((r) => r.id === changelogView.release) ?? data.releases[0]) : undefined);
  /** The sections of this page: its headings, or on the changelog the areas of the release shown. */
  const headings = $derived(release ? release.sections.map((x) => ({ level: 2, id: x.id, text: x.text })) : data.headings);

  // Beside the page, the menu scrolls on its own: bring the current page into its view (the menu only, not the page).
  $effect(() => {
    void page.url.pathname;
    const nav = document.getElementById('doc-menu');
    const item = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !item || !chrome.sidebar) return;
    const top = item.getBoundingClientRect().top - nav.getBoundingClientRect().top;
    if (top < 0 || top > nav.clientHeight - item.offsetHeight) nav.scrollTop += top - nav.clientHeight / 3;
  });

</script>

<!-- The areas of the changelog's release, nested under it in the docs menu where there is no column for them. -->
<!-- Points right when the item has more inside, down when that is shown. -->
{#snippet chevron()}{@html icon(chevronRight, { class: 'pm-nav-chevron' })}{/snippet}
{#snippet sections(list: { id: string; text: string; level: number }[])}
  <div class="pm-nav-children" data-guide role="list" aria-label="On this page">
    {#each list as h}
      <div class="pm-nav-item" role="listitem"><a class="pm-nav-link" style="--_depth: {h.level - 2}" href="#{h.id}" aria-current={active === h.id ? 'location' : undefined}><span class="pm-nav-label">{h.text}</span></a></div>
    {/each}
  </div>
{/snippet}

<PrismField band intensity={0.5} pulses={false} />
<div class="pm-container doc-shell">
  <SideMenu id="doc-menu" label="Documentation" heading="Documentation" button="Docs menu">
    {#snippet head()}
    <label class="pm-visually-hidden" for="doc-search">Search the docs</label>
    <input id="doc-search" class="pm-input doc-search" data-size="sm" type="search" placeholder="Search docs…" autocomplete="off" bind:value={query} />
    {/snippet}
    {#each groups as g, i (g.group)}
      <div class="pm-nav-group" data-labelled>
        <h2 class="pm-nav-heading" id="doc-group-{i}">{g.group}</h2>
        <div role="list" aria-labelledby="doc-group-{i}">
          {#each g.items as it}
            {@const here = shownPath() === it.href}
            {@const open = /* its sections unfold once its page is loaded */ here && page.url.pathname.replace(/(.)\/$/, '$1') === it.href}
            {@const nests = it.href === '/docs/changelog'}
            <div class="pm-nav-item" role="listitem"><a class="pm-nav-link" href={it.href} aria-current={here ? 'page' : undefined} aria-expanded={nests ? open : undefined}><span class="pm-nav-label">{it.label}</span>{#if nests}{@render chevron()}{/if}</a>
              {#if open && it.href === '/docs/changelog'}
                <!-- The changelog nests its releases, and under the one shown its areas. -->
                <div class="pm-nav-children" data-guide role="list" aria-label="Releases">
                  {#each data.releases as r}
                    <div class="pm-nav-item" role="listitem">
                      <a class="pm-nav-link" href="#{r.id}" aria-current={release?.id === r.id ? 'true' : undefined} aria-expanded={r.sections.length && !chrome.toc ? release?.id === r.id : undefined}>
                        <span class="pm-nav-label">{r.version}</span>{#if r.date}<span class="pm-nav-end pm-text-xs pm-muted">{r.date}</span>{/if}{#if !chrome.toc}<span class="chev-slot" style:visibility={r.sections.length ? undefined : 'hidden'}>{@render chevron()}</span>{/if}</a>
                      {#if release?.id === r.id && !chrome.toc}{@render sections(r.sections.map((x) => ({ id: x.id, text: x.text, level: 2 })))}{/if}
                    </div>
                  {/each}
                </div>
              {/if}
            </div>
          {/each}
        </div>
      </div>
    {/each}
    {#if !groups.length}<p class="pm-text-sm pm-muted doc-none">No page matches. <button type="button" class="pm-button" data-variant="link" onclick={() => (query = '')}>Clear the search</button> or try the site search (Ctrl K).</p>{/if}
    {#snippet foot()}
      <a href="/components" class="pm-button" data-variant="soft" data-tone="neutral" data-size="sm">Components</a>
      <a href="/docs" class="pm-button" data-variant="soft" data-size="sm">Get started {@html icon(arrowRight)}</a>
    {/snippet}
  </SideMenu>
  <div class="doc-main">
    <article class="prose">{@render children()}</article>
    <Pager label="Docs pages" prev={data.prev} next={data.next} />
  </div>
  <PageToc {headings} title={release ? release.version : 'On this page'} bind:active />
</div>
