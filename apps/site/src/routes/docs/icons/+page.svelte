<script lang="ts">
  import Code from '#lib/components/Code.svelte';
  import { afterNavigate } from '$app/navigation';
  import { icon, check, listFilter, x } from '@prismora/icons';
  import PanelSheet, { openSheet, closeSheet } from '#lib/components/PanelSheet.svelte';
  import { chrome } from '#lib/chrome.svelte.ts';
  import { ICONS, ICON_NAMES } from '@prismora/icons/all';
  import { ICON_GROUPS, ICON_WORDS, iconExportName } from '@prismora/icons/meta';
  import { onMount } from 'svelte';

  let { data: page }: { data: { brandCount: number } } = $props();

  /**
   * Brand marks are not in this page's script: there are thousands. Their names come from brands.json (fetched once,
   * on load), and each tile draws its mark from /docs/icons/brand/<name>.svg as a CSS mask, so only the marks on
   * screen are downloaded and they take the text colour.
   */
  let BRAND_LIST = $state<[string, string][]>([]);
  const BRAND_TITLE = $derived(Object.fromEntries(BRAND_LIST));
  const BRAND_NAMES = $derived(BRAND_LIST.map(([n]) => n));
  let brandsFailed = $state(false);
  onMount(() => {
    fetch('/docs/icons/brands.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((list: [string, string][]) => (BRAND_LIST = list))
      .catch(() => (brandsFailed = true));
  });
  const brandSrc = (n: string) => `/docs/icons/brand/${encodeURIComponent(n)}.svg`;
  /** A few well-known marks for the overview, before the list has loaded and after. */
  const BRAND_PREVIEW = ['github', 'google', 'apple-logo', 'stripe', 'visa', 'figma', 'discord', 'youtube', 'spotify', 'notion', 'vercel', 'docker'];
  /** How many icons each category shows on the overview before "Show all". */
  const PREVIEW = 12;
  /** How many tiles a long list (a category, the brands, search results) shows at a time. */
  const PAGE = 120;
  let limit = $state(PAGE);

  let query = $state('');
  /** '' = overview of every category, a group id, or 'brands'. */
  let group = $state('');
  // /docs/icons?q=arrow (site search links here) pre-fills the filter.
  afterNavigate(({ shallow, type }) => {
    if (shallow && type === 'goto') return;
    limit = PAGE;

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
  const CATS = [{ id: '', label: 'All', n: 0 }, ...ICON_GROUPS.map((g) => ({ id: g.id, label: g.label, n: g.icons.length })), { id: 'brands', label: 'Brands', n: page.brandCount }];
  // A new search or category starts at the first page again.
  $effect(() => { void q; void group; limit = PAGE; });
  /** What the grid shows: search results, one category, or the overview. */
  const sections = $derived.by(() => {
    if (q) return [{ id: 'results', label: '', icons: found.slice(0, limit), total: found.length }];
    if (group === 'brands') return [{ id: 'brands', label: 'Brands', icons: BRAND_NAMES.slice(0, limit), total: page.brandCount }];
    const one = ICON_GROUPS.find((g) => g.id === group);
    if (one) return [{ id: one.id, label: one.label, icons: one.icons.slice(0, limit), total: one.icons.length }];
    return [
      ...ICON_GROUPS.map((g) => ({ id: g.id, label: g.label, icons: g.icons.slice(0, PREVIEW), total: g.icons.length })),
      { id: 'brands', label: 'Brands', icons: BRAND_PREVIEW, total: page.brandCount },
    ];
  });
  const shownCount = $derived(sections.reduce((n, s) => n + s.icons.length, 0));

  /** The icon whose detail panel is open. */
  let current = $state('');
  let panel = $state<HTMLElement & { show(): void }>();
  const open = (n: string) => { current = n; void customElements.whenDefined('pm-dialog').then(() => panel?.show()); };
  const isBrand = (n: string) => !(n in ICONS);
  /** The SVG of the brand whose dialog is open, fetched when it opens. */
  let brandSvg = $state('');
  $effect(() => {
    const n = current;
    brandSvg = '';
    if (!n || !isBrand(n)) return;
    fetch(brandSrc(n)).then((r) => r.text()).then((t) => { if (current === n) brandSvg = t.replace('<svg ', `<svg width="24" height="24" fill="currentColor" aria-hidden="true" `); });
  });
  const SNIPPETS = [
    { id: 'import', label: 'Import', text: (n: string) => `import { ${iconExportName(n)} } from '@prismora/icons${isBrand(n) ? '/brands' : ''}';` },
    { id: 'tag', label: 'Element', text: (n: string) => `<pm-icon name="${n}"${isBrand(n) ? ` label="${BRAND_TITLE[n]}"` : ''}></pm-icon>` },
    { id: 'svg', label: 'SVG', text: (n: string) => (isBrand(n) ? brandSvg : icon(ICONS[n]!, { size: 24 })) },
  ];
</script>

<h1>Icons</h1>

<p class="pm-lead">
  <code>@prismora/icons</code>
  has {ICON_NAMES.length.toLocaleString('en')} stroke icons on a 24×24 grid, in {ICON_GROUPS.length} categories from navigation and files to finance, health, travel and food, plus {page.brandCount.toLocaleString('en')} brand marks. They inherit
  <code>currentColor</code>, are
  <code>1em</code>
  by default, and every icon is its own export, so your bundle contains only the icons you import.
</p>

<p class="pm-muted pm-text-sm">
  The stroke icons are drawn by
  <a href="https://lucide.dev" rel="noopener">Lucide</a>
  (ISC licence) and the brand marks come from
  <a href="https://simpleicons.org" rel="noopener">Simple Icons</a>
  (CC0, apart from a few marks with their own licence, each listed in the package's LICENSE).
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
    <label for="icon-q" class={label ? undefined : 'pm-visually-hidden'}>Search {(ICON_NAMES.length + page.brandCount).toLocaleString('en')} icons</label>
    <input id="icon-q" class="pm-input" type="search" bind:value={query} placeholder={label ? 'e.g. delete, money, calendar, github' : 'Search icons'} />
  </div>
{/snippet}
{#snippet sliders()}
  <!-- Prismora's sliders: their fill follows the value. -->
  <pm-slider label="Size" min="16" max="40" step="2" value={size} show-value unit="px" onpm-input={(e: CustomEvent<{ value: string | number }>) => (size = Number(e.detail.value))}></pm-slider>
  <pm-slider label="Stroke" min="1" max="3" step="0.25" value={stroke} show-value onpm-input={(e: CustomEvent<{ value: string | number }>) => (stroke = Number(e.detail.value))}></pm-slider>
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
        onclick={() => openSheet('icon-filters')} aria-haspopup="dialog" aria-label="Category, size and stroke">{@html icon(listFilter)}</button>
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
          onclick={(e) => { group = c.id; closeSheet('icon-filters'); }}>
          <span class="pm-nav-label">{c.label}</span>{#if c.n}<span class="pm-nav-end n">{c.n}</span>{/if}{#if group === c.id}<span class="tick" aria-hidden="true">{@html icon(check)}</span>{/if}
        </button>
      {/each}
    </div>
  </PanelSheet>
{/if}
<p class="pm-muted pm-text-sm" role="status">{#if q}{found.length.toLocaleString('en')} found for “{query.trim()}”{#if group} in this category{/if}{#if found.length > shownCount}, {shownCount} shown{/if}.{:else}{shownCount} shown.{/if}{#if brandsFailed} The brand marks could not be loaded.{/if} Choose an icon for its sizes and code to copy.</p>
<div style="--pm-icon-stroke: {stroke}">
  {#each sections as sec (sec.id)}
    <section class="group" aria-label={sec.label || 'Search results'}>
      {#if sec.label && !group}
        <div class="pm-section-header group-head">
          <h3 class="pm-section-title">{sec.label}</h3>
          {#if sec.total > sec.icons.length}<button type="button" class="pm-button" data-variant="ghost" data-size="sm" onclick={() => { group = sec.id; document.getElementById('browse')?.scrollIntoView(); }}>Show all {sec.total}</button>{/if}
        </div>
      {/if}
      <ul class="icons">
        {#each sec.icons as n (n)}
          <li>
            <button type="button" class="pm-button ic" data-variant="outline" data-tone="neutral" onclick={() => open(n)} aria-haspopup="dialog" title={BRAND_TITLE[n]}>
              {#if isBrand(n)}<span class="brand" style="--src: url({brandSrc(n)}); --size: {size}px" aria-hidden="true"></span>{:else}{@html icon(ICONS[n]!, { size })}{/if}
              <code class="pm-text-xs">{n}</code>
            </button>
          </li>
        {:else}
          <li class="pm-muted none">No icons match “{query}”. Try another word, such as what the icon does (“delete”) or shows (“bin”).</li>
        {/each}
      </ul>
      {#if (q || group) && sec.total > sec.icons.length}
        <div class="more">
          <span class="pm-text-sm pm-muted">Showing {sec.icons.length.toLocaleString('en')} of {sec.total.toLocaleString('en')}</span>
          <button type="button" class="pm-button" data-variant="outline" onclick={() => (limit += PAGE)}>Show {Math.min(PAGE, sec.total - sec.icons.length)} more</button>
        </div>
      {/if}
    </section>
  {/each}
</div>

<!-- Prismora's dialog: its title and close button in the header, Esc and a click outside dismiss it. -->
<pm-dialog id="icon-detail" class="detail" heading={current} bind:this={panel} style="--pm-icon-stroke: {stroke}">
  {#if current}
    {#if isBrand(current)}<p class="pm-text-sm pm-muted">{BRAND_TITLE[current]}</p>{/if}
    <div class="sizes" aria-hidden="true">
      {#each [16, 20, 24, 32, 48] as px}
        <figure>{#if isBrand(current)}<span class="brand" style="--src: url({brandSrc(current)}); --size: {px}px"></span>{:else}{@html icon(ICONS[current]!, { size: px })}{/if}<figcaption class="pm-text-xs pm-muted">{px}</figcaption></figure>
      {/each}
    </div>
    <div class="pm-list" data-divided role="list" aria-label="Code">
      {#each SNIPPETS as sn}
        <div class="pm-list-item" role="listitem">
          <span class="pm-list-body"><span class="pm-list-desc">{sn.label}</span><code class="pm-list-heading pm-text-xs snip">{sn.text(current)}</code></span>
          <span class="pm-list-end"><pm-copy-button value={sn.text(current)} label="Copy {sn.label}" variant="soft" size="sm" show-label></pm-copy-button></span>
        </div>
      {/each}
    </div>
    {#if !isBrand(current) && ICON_WORDS[current]}<p class="pm-text-xs pm-muted words">Also found by: {ICON_WORDS[current].split(' ').join(', ')}</p>{/if}
  {/if}
</pm-dialog>

<style>
  .sizes { display: flex; align-items: end; justify-content: space-around; gap: var(--pm-space-4); margin-block: var(--pm-space-4); padding: var(--pm-space-5) var(--pm-space-3);
    border-radius: var(--pm-radius-lg); background: var(--pm-sf-well); box-shadow: var(--pm-sf-well-shadow); }
  .sizes figure { display: grid; justify-items: center; gap: var(--pm-space-2); margin: 0; }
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
  .group-head { margin-block-end: var(--pm-space-2); }
  /* The line of code itself, cut short where it runs past the dialog (the button copies all of it). */
  .snip { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0; background: none; box-shadow: none; }
  .none { grid-column: 1 / -1; padding-block: var(--pm-space-6); }
  .words { margin: var(--pm-space-3) 0 0; }
  /* .group raises the specificity above the docs' list indent (.prose ul). */
  .group .icons { display: grid; grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr)); gap: var(--pm-space-2); margin: 0; padding: 0; list-style: none; }
  /* Tiles are Prismora buttons (outline), the icon over its name. */
  .ic { inline-size: 100%; flex-direction: column; gap: .6rem; min-block-size: 6.5rem; padding: var(--pm-space-4) var(--pm-space-2); }
  .ic code { background: none; color: var(--pm-color-fg-muted); }
  /* A brand mark: its SVG file as a mask over the text colour, loaded only when the tile is drawn. */
  .brand { display: inline-block; inline-size: var(--size, 24px); block-size: var(--size, 24px); background: currentColor;
    mask: var(--src) center / contain no-repeat; }
  @media (forced-colors: active) { .brand { background: CanvasText; } }
  .more { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: var(--pm-space-3); margin-block-start: var(--pm-space-4); }
</style>
