<script lang="ts">
  import Code from '#lib/components/Code.svelte';
  import { afterNavigate } from '$app/navigation';
  import { icon, check, listFilter, x, type IconData } from '@prismora/icons';
  import PanelSheet from '#lib/components/PanelSheet.svelte';
  import { chrome } from '#lib/chrome.svelte.ts';
  import { ICONS, ICON_NAMES } from '@prismora/icons/all';
  import * as BRAND_EXPORTS from '@prismora/icons/brands';
  import { BRAND_ICONS, ICON_GROUPS, ICON_WORDS, iconExportName } from '@prismora/icons/meta';

  const BRANDS: Record<string, IconData> = Object.fromEntries(Object.values(BRAND_EXPORTS as unknown as Record<string, IconData>).map((d) => [d.name, d]));
  const BRAND_TITLE: Record<string, string> = Object.fromEntries(BRAND_ICONS.map((b) => [b.name, b.title]));
  const BRAND_NAMES = BRAND_ICONS.map((b) => b.name);
  const data = (n: string) => ICONS[n] ?? BRANDS[n]!;
  /** How many icons each category shows on the overview before "Show all". */
  const PREVIEW = 12;

  let query = $state('');
  /** '' = overview of every category, a group id, or 'brands'. */
  let group = $state('');
  // /docs/icons?q=arrow (site search links here) pre-fills the filter.
  afterNavigate(({ shallow, type }) => {
    if (shallow && type === 'goto') return;

    const p = new URLSearchParams(location.search);
    const q = p.get('q');

    if (q) query = q;

    const g = p.get('group');

    if (g) group = g;
  });

  let size = $state(24);
  let stroke = $state(2);

  const q = $derived(query.trim().toLowerCase());
  /** Every word of the query must be in the icon's name or search words ("delete", "bin" → trash). */
  const matches = (n: string, words: string[]) => { const hay = `${n} ${ICON_WORDS[n] ?? BRAND_TITLE[n]?.toLowerCase() ?? ''}`; return words.every((w) => hay.includes(w)); };
  const found = $derived.by(() => {
    if (!q) return [] as string[];
    const words = q.split(/[\s-]+/).filter(Boolean);

    const pool = group === 'brands'
      ? BRAND_NAMES
      : group
        ? ICON_GROUPS.find((g) => g.id === group)?.icons ?? []
        : [...ICON_NAMES, ...BRAND_NAMES];

    // Names that start with the query first, then names that contain it, then matches by search word.
    const rank = (n: string) => n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 3;
    return pool.filter((n) => matches(n, words)).sort((a, b) => rank(a) - rank(b));
  });
  /** The categories to choose from: all of them, each group, and the brand marks. */
  const CATS = [{ id: '', label: 'All', n: 0 }, ...ICON_GROUPS.map((g) => ({ id: g.id, label: g.label, n: g.icons.length })), { id: 'brands', label: 'Brands', n: BRAND_NAMES.length }];
  /** What the grid shows: search results, one category, or the overview. */
  const sections = $derived.by(() => {
    if (q) return [{ id: 'results', label: '', icons: found, total: found.length }];
    if (group === 'brands') return [{ id: 'brands', label: 'Brands', icons: BRAND_NAMES, total: BRAND_NAMES.length }];
    const one = ICON_GROUPS.find((g) => g.id === group);
    if (one) return [{ id: one.id, label: one.label, icons: [...one.icons], total: one.icons.length }];
    return [
      ...ICON_GROUPS.map((g) => ({ id: g.id, label: g.label, icons: g.icons.slice(0, PREVIEW), total: g.icons.length })),
      { id: 'brands', label: 'Brands', icons: BRAND_NAMES.slice(0, PREVIEW), total: BRAND_NAMES.length },
    ];
  });
  const shownCount = $derived(sections.reduce((n, s) => n + s.icons.length, 0));

  /** The icon whose detail panel is open. */
  let current = $state('');
  let panel = $state<HTMLDialogElement>();
  const open = (n: string) => { current = n; panel?.showModal(); };
  const isBrand = (n: string) => n in BRANDS;
  const SNIPPETS = [
    { id: 'import', label: 'Import', text: (n: string) => `import { ${iconExportName(n)} } from '@prismora/icons${isBrand(n) ? '/brands' : ''}';` },
    { id: 'tag', label: 'Element', text: (n: string) => `<pm-icon name="${n}"${isBrand(n) ? ` label="${BRAND_TITLE[n]}"` : ''}></pm-icon>` },
    { id: 'svg', label: 'SVG', text: (n: string) => icon(data(n), { size: 24 }) },
  ];
</script>

<h1>Icons</h1>

<p class="lead">
  <code>@prismora/icons</code>
  has {ICON_NAMES.length.toLocaleString('en')} stroke icons on a 24×24 grid, in {ICON_GROUPS.length} categories from navigation and files to finance, health, travel and food, plus {BRAND_NAMES.length} brand marks. They inherit
  <code>currentColor</code>, are
  <code>1em</code>
  by default, and every icon is its own export, so your bundle contains only the icons you import.
</p>

<p class="pm-muted pm-text-sm">
  The stroke icons are drawn by
  <a href="https://lucide.dev" rel="noopener">Lucide</a>
  (ISC licence) and the brand marks come from
  <a href="https://simpleicons.org" rel="noopener">Simple Icons</a>
  (CC0). Both licences are in the package.
</p>

<h2>Use them</h2>
<p>Import icons by name. Bundlers keep only those icons (each is about 100–300 bytes):</p>
<Code code={`import { icon, iconElement, iconDataUrl, trash, checkCircle, search } from '@prismora/icons';

button.innerHTML = icon(trash) + ' Delete';                 // decorative (aria-hidden)
status.append(iconElement(checkCircle, { label: 'Saved', size: 20 }));
el.style.maskImage = iconDataUrl(search);                    // pure-CSS usage
/* thinner strokes anywhere: */ .toolbar { --pm-icon-stroke: 1.5; }`} />

<p>With web components or a framework wrapper, register the icons you use once, then refer to them by name in <code>&lt;pm-icon&gt;</code>:</p>
<Code code={`import { registerIcons } from '@prismora/elements/icon';
import { bell, check, star } from '@prismora/icons';
registerIcons([bell, check, star]);

<pm-icon name="check"></pm-icon>                     <!-- decorative -->
<pm-icon name="bell" label="Notifications"></pm-icon> <!-- meaningful: role="img" -->
<pm-icon name="star" size="lg" stroke-width="1.5"></pm-icon>`} />

<p>
  Need lookup by a runtime string, such as icon names stored in a CMS?
  <code>@prismora/icons/all</code>
  has the whole set. It ships every icon, so use it only when you need it:
</p>

<Code
  code={`import { ICONS, ICON_NAMES, iconByName } from '@prismora/icons/all';
icon(iconByName(item.iconName));`}
/>

<h2>Brand marks</h2>
<p>Logos such as GitHub, Stripe or Visa are filled shapes in their own entry. They work everywhere a stroke icon does. A brand mark is its owner's trademark: use it only to refer to that brand, and follow the brand's guidelines.</p>
<Code code={`import { registerIcons } from '@prismora/elements/icon';
import { github, stripe, visa } from '@prismora/icons/brands';
registerIcons([github, stripe, visa]);

<pm-button variant="outline" icon-start="github">Continue with GitHub</pm-button>
<pm-icon name="visa" label="Visa"></pm-icon>`} />

<h2 id="browse">Browse</h2>
{#snippet searchField(label: boolean)}
  <div class="pm-field find">
    <label for="icon-q" class={label ? undefined : 'pm-visually-hidden'}>Search {(ICON_NAMES.length + BRAND_NAMES.length).toLocaleString('en')} icons</label>
    <input id="icon-q" class="pm-input" type="search" bind:value={query} placeholder={label ? 'e.g. delete, money, calendar, github' : 'Search icons'} />
  </div>
{/snippet}
{#snippet sliders()}
  <div class="pm-field">
    <label for="icon-size">Size: {size}px</label>
    <input id="icon-size" class="pm-slider" type="range" min="16" max="40" step="2" bind:value={size} style="--pm-value: {(size - 16) / 24 * 100}%" />
  </div>
  <div class="pm-field">
    <label for="icon-stroke">Stroke: {stroke}</label>
    <input id="icon-stroke" class="pm-slider" type="range" min="1" max="3" step="0.25" bind:value={stroke} />
  </div>
{/snippet}
{#if chrome.sidebar}
  <div class="controls">
    {@render searchField(true)}
    {@render sliders()}
  </div>
  <div class="pm-toggle-group cats" role="group" aria-label="Category">
    {#each CATS as c (c.id)}
      <button type="button" class="pm-toggle" aria-pressed={group === c.id} onclick={() => (group = c.id)}>{c.label}{#if c.n} <span class="n">{c.n}</span>{/if}</button>
    {/each}
  </div>
{:else}
  <!-- A phone: the search, and a button for the category, size and stroke (a sheet). -->
  <search class="narrow-find">
    <div class="row">
      {@render searchField(false)}
      <button type="button" class="pm-button filter-btn" data-icon data-variant={group ? 'solid' : 'soft'} data-tone={group ? 'accent' : 'neutral'}
        popovertarget="icon-filters" aria-label="Category, size and stroke">{@html icon(listFilter)}</button>
    </div>
    {#if group}
      {@const c = CATS.find((x) => x.id === group)}
      <span class="pm-tag chosen" data-size="sm">{c?.label} <span class="n">{c?.n}</span>
        <button type="button" class="pm-tag-remove" aria-label="Show every category" onclick={() => (group = '')}>{@html icon(x)}</button></span>
    {/if}
  </search>
  <PanelSheet id="icon-filters" title="Icons" sheet>
    {@render sliders()}
    <div class="pm-nav cat-list" role="group" aria-label="Category">
      {#each CATS as c (c.id)}
        <button type="button" class="pm-nav-link" aria-pressed={group === c.id} aria-current={group === c.id ? 'true' : undefined}
          onclick={(e) => { group = c.id; (e.currentTarget.closest('[popover]') as HTMLElement | null)?.hidePopover(); }}>
          <span class="pm-nav-label">{c.label}</span>{#if c.n}<span class="pm-nav-end n">{c.n}</span>{/if}{#if group === c.id}<span class="tick" aria-hidden="true">{@html icon(check)}</span>{/if}
        </button>
      {/each}
    </div>
  </PanelSheet>
{/if}
<p class="pm-muted pm-text-sm" role="status">{#if q}{found.length} found for “{query.trim()}”{#if group} in this category{/if}.{:else}{shownCount} shown.{/if} Choose an icon for its sizes and code to copy.</p>
<div style="--pm-icon-stroke: {stroke}">
  {#each sections as sec (sec.id)}
    <section class="group" aria-label={sec.label || 'Search results'}>
      {#if sec.label && !group}
        <div class="group-head">
          <h3>{sec.label}</h3>
          {#if sec.total > sec.icons.length}<button type="button" class="pm-button" data-variant="ghost" data-size="sm" onclick={() => { group = sec.id; document.getElementById('browse')?.scrollIntoView(); }}>Show all {sec.total}</button>{/if}
        </div>
      {/if}
      <ul class="icons">
        {#each sec.icons as n (n)}
          <li>
            <button type="button" class="pm-button ic" data-variant="outline" data-tone="neutral" onclick={() => open(n)} aria-haspopup="dialog" title={BRAND_TITLE[n]}>
              {@html icon(data(n), { size })}
              <code class="pm-text-xs">{n}</code>
            </button>
          </li>
        {:else}
          <li class="pm-muted none">No icons match “{query}”. Try another word, such as what the icon does (“delete”) or shows (“bin”).</li>
        {/each}
      </ul>
    </section>
  {/each}
</div>

<!-- Prismora's dialog (class="pm-dialog"): Esc and Close dismiss it. -->
<dialog id="icon-detail" class="pm-dialog detail" aria-labelledby="icon-detail-title" bind:this={panel} closedby="any" style="--pm-icon-stroke: {stroke}">
  {#if current}
    <div class="pm-cluster">
      <h2 id="icon-detail-title" class="pm-text-lg pm-heading"><code>{current}</code>{#if isBrand(current)} <span class="pm-text-sm pm-muted">{BRAND_TITLE[current]}</span>{/if}</h2>
      <span class="pm-spacer"></span>
      <button type="button" class="pm-button" data-variant="ghost" data-tone="neutral" data-size="sm" onclick={() => panel?.close()}>Close</button>
    </div>
    <div class="sizes" aria-hidden="true">
      {#each [16, 20, 24, 32, 48] as px}
        <figure>{@html icon(data(current), { size: px })}<figcaption class="pm-text-xs pm-muted">{px}</figcaption></figure>
      {/each}
    </div>
    {#each SNIPPETS as sn}
      <div class="snip">
        <span class="pm-text-xs pm-muted">{sn.label}</span>
        <code class="pm-text-xs">{sn.text(current)}</code>
        <pm-copy-button value={sn.text(current)} label="Copy {sn.label}" variant="soft" size="sm" show-label></pm-copy-button>
      </div>
    {/each}
    {#if !isBrand(current) && ICON_WORDS[current]}<p class="pm-text-xs pm-muted words">Also found by: {ICON_WORDS[current].split(' ').join(', ')}</p>{/if}
  {/if}
</dialog>

<style>
  .detail { padding: var(--pm-space-5); }
  .detail h2 { margin: 0; }
  .detail h2 code { background: none; padding: 0; }
  .sizes { display: flex; align-items: end; justify-content: space-around; gap: var(--pm-space-4); margin-block: var(--pm-space-4); padding: var(--pm-space-5) var(--pm-space-3);
    border-radius: var(--pm-radius-lg); background: var(--pm-sf-well); box-shadow: var(--pm-sf-well-shadow); }
  .sizes figure { display: grid; justify-items: center; gap: var(--pm-space-2); margin: 0; }
  .snip { display: grid; grid-template-columns: 4rem minmax(0, 1fr) auto; align-items: center; gap: var(--pm-space-3); padding-block: var(--pm-space-2); border-block-start: var(--pm-border-width, 1px) solid var(--pm-sf-border); }
  .snip code { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; background: none; padding: 0; }
  .controls { display: grid; grid-template-columns: 2fr 1fr 1fr; gap: var(--pm-space-4); align-items: end; margin-block-end: var(--pm-space-2); }
  @media (width < 40rem) { .controls { grid-template-columns: 1fr; } }
  .cats { gap: var(--pm-space-1-5); margin-block: var(--pm-space-3); }
  .narrow-find { display: grid; gap: var(--pm-space-2); margin-block: var(--pm-space-3); }
  .narrow-find .row { display: flex; gap: var(--pm-space-2); align-items: end; }
  .narrow-find .find { flex: 1; }
  .filter-btn { flex: none; block-size: var(--pm-control-height-md); inline-size: var(--pm-control-height-md); }
  .chosen { justify-self: start; }
  .cat-list { display: grid; gap: 2px; }
  .cat-list .pm-nav-link { min-block-size: 2.75rem; }
  .tick { display: inline-flex; color: var(--pm-color-accent-text); }
  .cats .n { font-size: var(--pm-font-size-xs); font-variant-numeric: tabular-nums; }
  .group { margin-block-end: var(--pm-space-6); }
  .group-head { display: flex; align-items: center; justify-content: space-between; gap: var(--pm-space-3); margin-block-end: var(--pm-space-2); }
  .group-head h3 { margin: 0; font-size: var(--pm-font-size-md); }
  .none { grid-column: 1 / -1; padding-block: var(--pm-space-6); }
  .words { margin: var(--pm-space-3) 0 0; }
  /* .group raises the specificity above the docs' list indent (.prose ul). */
  .group .icons { display: grid; grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr)); gap: var(--pm-space-2); margin: 0; padding: 0; list-style: none; }
  /* Tiles are Prismora buttons (outline), the icon over its name. */
  .ic { inline-size: 100%; flex-direction: column; gap: .6rem; min-block-size: 6.5rem; padding: var(--pm-space-4) var(--pm-space-2); }
  .ic code { background: none; color: var(--pm-color-fg-muted); }
</style>
