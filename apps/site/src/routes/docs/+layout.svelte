<script lang="ts">
  import { chrome, sidebarPanel } from '#lib/chrome.svelte.ts';
  import { changelogView } from '#lib/changelog-view.svelte.ts';
  const panel = $derived(sidebarPanel());
  import { page } from '$app/state';
  import { DOC_NAV } from '#lib/docs.ts';
  import PrismField from '#lib/hero/PrismField.svelte';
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
    if (!nav || !item || nav.matches('[popover]:popover-open')) return;
    const top = item.getBoundingClientRect().top - nav.getBoundingClientRect().top;
    if (top < 0 || top > nav.clientHeight - item.offsetHeight) nav.scrollTop += top - nav.clientHeight / 3;
  });

  // On this page: highlight the section being read.
  let active = $state('');
  $effect(() => {
    const ids = headings.map((h) => h.id);
    active = ids[0] ?? '';
    if (!ids.length) return;
    const els = ids.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => !!el);
    const pick = () => {
      // The last heading above the reading line (a third down the viewport); the first one before any is reached.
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

<!-- On this page, nested under the page in the docs menu where there is no column for it (under 80rem). -->
<!-- Points right when the item has more inside, down when that is shown. -->
{#snippet chevron()}<svg class="pm-nav-chevron" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>{/snippet}
{#snippet sections(list: { id: string; text: string; level: number }[])}
  <div class="pm-nav-children" data-guide role="list" aria-label="On this page">
    {#each list as h}
      <div class="pm-nav-item" role="listitem"><a class="pm-nav-link" style="--_depth: {h.level - 2}" href="#{h.id}" aria-current={active === h.id ? 'location' : undefined}><span class="pm-nav-label">{h.text}</span></a></div>
    {/each}
  </div>
{/snippet}

<PrismField band intensity={0.5} pulses={false} />
<div class="pm-container doc-shell">
  <!-- Narrow screens: the menu opens from Prismora's floating action button (above the tab bar in native mode). -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (the click comes from the button inside the FAB, which keys activate too) -->
  <pm-fab class="doc-menu-btn" label="Docs menu" extended onclick={() => document.getElementById('doc-menu')?.showPopover()}><span slot="icon"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></span></pm-fab>
  <!-- Prismora's nav: beside the page on wide screens; narrower, the app sidebar as a drawer (web) or a bottom
       sheet with its grab handle (native). -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (a delegated listener for the links inside, which keys activate) -->
  <nav id="doc-menu" class="pm-nav doc-nav" class:pm-app-side={panel.side} data-sheet={panel.sheet ? '' : undefined} popover="auto" aria-label="Documentation"
    onclick={(e) => { const nav = e.currentTarget; if ((e.target as Element).closest('a') && nav.matches(':popover-open')) nav.hidePopover(); }}
    ontoggle={(e) => { if (e.newState === 'open') e.currentTarget.querySelector('[aria-current="location"], [aria-current="true"], [aria-current="page"]')?.scrollIntoView({ block: 'center' }); }}>
    <div class="sheet-head">
    <div class="panel-head doc-close"><strong>Documentation</strong>
      <button type="button" class="pm-button icon-btn" data-variant="ghost" data-tone="neutral" data-icon popovertarget="doc-menu" popovertargetaction="hide" aria-label="Close menu"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <label class="pm-visually-hidden" for="doc-search">Search the docs</label>
    <input id="doc-search" class="pm-input doc-search" data-size="sm" type="search" placeholder="Search docs…" autocomplete="off" bind:value={query} />
    </div>
    <div class="sheet-body">
    {#each groups as g, i (g.group)}
      <div class="pm-nav-group" data-labelled>
        <h2 class="pm-nav-heading" id="doc-group-{i}">{g.group}</h2>
        <div role="list" aria-labelledby="doc-group-{i}">
          {#each g.items as it}
            {@const here = page.url.pathname.replace(/\/$/, '') === it.href}
            {@const nests = it.href === '/docs/changelog' || (here && !chrome.toc && headings.length > 1)}
            <div class="pm-nav-item" role="listitem"><a class="pm-nav-link" href={it.href} aria-current={here ? 'page' : undefined} aria-expanded={nests ? here : undefined}><span class="pm-nav-label">{it.label}</span>{#if nests}{@render chevron()}{/if}</a>
              {#if here && it.href === '/docs/changelog'}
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
              {:else if here && !chrome.toc && headings.length > 1}
                {@render sections(headings)}
              {/if}
            </div>
          {/each}
        </div>
      </div>
    {/each}
    {#if !groups.length}<p class="pm-text-sm pm-muted doc-none">No page matches. <button type="button" class="pm-button" data-variant="link" onclick={() => (query = '')}>Clear the search</button> or try the site search (Ctrl K).</p>{/if}
    </div>
    <div class="sheet-foot doc-close">
      <a href="/components" class="pm-button" data-variant="soft" data-tone="neutral" data-size="sm">Components</a>
      <a href="/docs" class="pm-button" data-variant="soft" data-size="sm">Get started <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>
    </div>
  </nav>
  <div class="doc-main">
    <article class="prose">{@render children()}</article>
    {#if data.prev || data.next}
      <nav class="doc-pager" aria-label="Docs pages">
        {#if data.prev}<a href={data.prev.href} rel="prev"><span class="pm-text-xs pm-muted">Previous</span>{data.prev.label}</a>{:else}<span></span>{/if}
        {#if data.next}<a href={data.next.href} rel="next" class="next"><span class="pm-text-xs pm-muted">Next</span>{data.next.label}</a>{/if}
      </nav>
    {/if}
  </div>
  {#if headings.length > 1}
    <!-- Prismora's nav: the sections of this page, the one being read marked. -->
    <nav class="pm-nav doc-toc" aria-label="On this page">
      <h2 class="pm-nav-heading">{release ? release.version : 'On this page'}</h2>
      <div class="pm-nav-list" role="list">
        {#each headings as h}
          <div class="pm-nav-item" role="listitem"><a class="pm-nav-link" style="--_depth: {h.level - 2}" href="#{h.id}" aria-current={active === h.id ? 'location' : undefined}><span class="pm-nav-label">{h.text}</span></a></div>
        {/each}
      </div>
    </nav>
  {/if}
</div>
