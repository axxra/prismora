<script lang="ts">
  /**
   * The version of the site, and the way to the documentation of every other version. Each release line has its
   * own copy of the site (see `$lib/versions`); this menu links to them.
   */
  import { check, chevronDown, icon } from '@prismora/icons';
  import { LATEST_SITE, lineOf, type VersionList } from '$lib/versions';

  let { list, current, archive = false, id = 'site-versions' }: { list: VersionList; current: string; archive?: boolean; id?: string } = $props();
  const line = $derived(lineOf(current));
  /** A frozen copy that has not heard from the latest site yet still offers the way there. */
  const unknownLatest = $derived(archive && !list.versions.some((v) => v.version === list.latest));
</script>

<!-- The visible text is part of the name ("v0.2.0, choose a version"), so voice control finds the button by what it shows. -->
<button type="button" class="version-btn" popovertarget={id} aria-haspopup="menu">
  v{current}<span class="pm-visually-hidden">, choose a version</span>{@html icon(chevronDown)}
</button>
<pm-menu {id} label="Versions">
  {#if unknownLatest}
    <a role="menuitem" href={LATEST_SITE}><span class="v-name">Latest version</span><span class="v-note">prismora.design</span></a>
  {/if}
  {#each list.versions as v (v.line)}
    <a role="menuitem" href={v.line === line ? '/' : v.url} aria-current={v.line === line ? 'true' : undefined}>
      <span class="v-name">v{v.version}</span>
      <span class="v-note">{v.version === list.latest && !unknownLatest ? 'Latest' : `${v.line} line`}</span>
      {#if v.line === line}<span class="v-here" aria-hidden="true">{@html icon(check)}</span><span class="pm-visually-hidden">(this site)</span>{/if}
    </a>
  {/each}
  <hr />
  <a role="menuitem" href="{LATEST_SITE}/docs/changelog">Changelog</a>
  <a role="menuitem" href="{LATEST_SITE}/docs/versioning#docs">About versions</a>
</pm-menu>

<style>
  /* 0.1.3 has neither of these in its CSS (both are in 0.2). */
  :global(pm-menu:not(:defined)) { display: none; }
  pm-menu :global(a[role="menuitem"]) { box-sizing: border-box; }
  .version-btn {
    display: inline-flex; align-items: center; gap: .2rem; padding: .2rem .45rem .2rem .6rem; border: 1px solid var(--pm-color-border);
    border-radius: var(--pm-radius-full, 999px); background: none; color: var(--pm-color-fg-muted); cursor: pointer;
    font: inherit; font-size: var(--pm-font-size-xs); font-weight: var(--pm-font-weight-medium); font-variant-numeric: tabular-nums; white-space: nowrap;
  }
  .version-btn:hover, .version-btn:focus-visible { color: var(--pm-color-fg); border-color: var(--pm-color-border-strong); }
  .version-btn:focus-visible { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
  .version-btn :global(svg) { inline-size: .9rem; block-size: .9rem; }
  .v-name { font-weight: var(--pm-font-weight-medium); font-variant-numeric: tabular-nums; }
  .v-note { margin-inline-start: auto; white-space: nowrap; padding-inline-start: var(--pm-space-4); color: var(--pm-color-fg-muted); font-size: var(--pm-font-size-xs); }
  .v-here { display: inline-flex; color: var(--pm-color-accent-text); }
  .v-here :global(svg) { inline-size: 1rem; block-size: 1rem; }
</style>
