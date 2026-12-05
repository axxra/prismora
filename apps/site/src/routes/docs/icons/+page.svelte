<script lang="ts">
  import Code from '#lib/components/Code.svelte';
  import { afterNavigate } from '$app/navigation';
  import { icon, type IconData } from '@prismora/icons';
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
  let copied = $state('');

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
  let panel = $state<HTMLElement>();
  const open = (n: string) => { current = n; copied = ''; panel?.showPopover(); };
  const isBrand = (n: string) => n in BRANDS;
  const SNIPPETS = [
    { id: 'import', label: 'Import', text: (n: string) => `import { ${iconExportName(n)} } from '@prismora/icons${isBrand(n) ? '/brands' : ''}';` },
    { id: 'tag', label: 'Element', text: (n: string) => `<pm-icon name="${n}"${isBrand(n) ? ` label="${BRAND_TITLE[n]}"` : ''}></pm-icon>` },
    { id: 'svg', label: 'SVG', text: (n: string) => icon(data(n), { size: 24 }) },
  ];
  async function copy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      copied = id;
      setTimeout(() => { if (copied === id) copied = ''; }, 1400);
    } catch { /* clipboard unavailable */ }
  }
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
<div class="controls">
  <div class="pm-field">
    <label for="icon-q">Search {(ICON_NAMES.length + BRAND_NAMES.length).toLocaleString('en')} icons</label>
    <input id="icon-q" class="pm-input" type="search" bind:value={query} placeholder="e.g. delete, money, calendar, github" />
  </div>
  <div class="pm-field">
    <label for="icon-size">Size: {size}px</label>

    <input
      id="icon-size"
      class="pm-slider"
      type="range"
      min="16"
      max="40"
      step="2"
      bind:value={size}
      style="--pm-value: {(size - 16) / 24 * 100}%"
    />
  </div>
  <div class="pm-field">
    <label for="icon-stroke">Stroke: {stroke}</label>
    <input id="icon-stroke" class="pm-slider" type="range" min="1" max="3" step="0.25" bind:value={stroke} />
  </div>
</div>
<div class="cats" role="group" aria-label="Category">
  <button
    type="button"
    class="cat"
    aria-pressed={group === ''}
    onclick={() => group = ''}
  >All</button>

  {#each ICON_GROUPS as g (g.id)}
    <button
      type="button"
      class="cat"
      aria-pressed={group === g.id}
      onclick={() => group = g.id}
    >{g.label} <span class="n">{g.icons.length}</span></button>
  {/each}

  <button
    type="button"
    class="cat"
    aria-pressed={group === 'brands'}
    onclick={() => group = 'brands'}
  >Brands <span class="n">{BRAND_NAMES.length}</span></button>
</div>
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
            <button type="button" class="ic" onclick={() => open(n)} aria-haspopup="dialog" title={BRAND_TITLE[n]}>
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

<section id="icon-detail" class="detail" popover role="dialog" aria-labelledby="icon-detail-title" bind:this={panel} style="--pm-icon-stroke: {stroke}">
  {#if current}
    <div class="pm-cluster">
      <h2 id="icon-detail-title" class="pm-text-lg pm-heading"><code>{current}</code>{#if isBrand(current)} <span class="pm-text-sm pm-muted">{BRAND_TITLE[current]}</span>{/if}</h2>
      <span class="pm-spacer"></span>
      <button type="button" class="pm-button" data-variant="ghost" data-tone="neutral" data-size="sm" popovertarget="icon-detail" popovertargetaction="hide">Close</button>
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
        <button type="button" class="pm-button" data-variant="soft" data-size="sm" onclick={() => copy(sn.id, sn.text(current))}>{copied === sn.id ? 'Copied' : 'Copy'}<span class="pm-visually-hidden"> {sn.label}</span></button>
      </div>
    {/each}
    {#if !isBrand(current) && ICON_WORDS[current]}<p class="pm-text-xs pm-muted words">Also found by: {ICON_WORDS[current].split(' ').join(', ')}</p>{/if}
  {/if}
</section>

<style>
  .detail { box-sizing: border-box; inline-size: min(32rem, 100% - 2rem); max-inline-size: calc(100% - 2rem); padding: var(--pm-space-5); border: var(--pm-border-width, 1px) solid var(--pm-sf-border); border-radius: var(--pm-radius-xl);
    background: var(--pm-sf-image), var(--pm-sf-float-bg); color: var(--pm-color-fg); box-shadow: var(--pm-sf-float-shadow); margin: auto;
    -webkit-backdrop-filter: var(--pm-sf-float-backdrop); backdrop-filter: var(--pm-sf-float-backdrop); }
  .detail::backdrop { background: var(--pm-color-overlay); }
  .detail h2 { margin: 0; }
  .detail h2 code { background: none; padding: 0; }
  .sizes { display: flex; align-items: end; justify-content: space-around; gap: var(--pm-space-4); margin-block: var(--pm-space-4); padding: var(--pm-space-5) var(--pm-space-3);
    border-radius: var(--pm-radius-lg); background: var(--pm-sf-well); box-shadow: var(--pm-sf-well-shadow); }
  .sizes figure { display: grid; justify-items: center; gap: var(--pm-space-2); margin: 0; }
  .snip { display: grid; grid-template-columns: 4rem minmax(0, 1fr) auto; align-items: center; gap: var(--pm-space-3); padding-block: var(--pm-space-2); border-block-start: var(--pm-border-width, 1px) solid var(--pm-sf-border); }
  .snip code { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; background: none; padding: 0; }
  .controls { display: grid; grid-template-columns: 2fr 1fr 1fr; gap: var(--pm-space-4); align-items: end; margin-block-end: var(--pm-space-2); }
  @media (width < 40rem) { .controls { grid-template-columns: 1fr; } }
  .cats { display: flex; flex-wrap: wrap; gap: var(--pm-space-1-5); margin-block: var(--pm-space-3); }
  /* Filter chips and icon tiles are raised pieces of the surface in use; the chosen chip is pressed in. */
  .cat { display: inline-flex; align-items: center; gap: var(--pm-space-1-5); min-block-size: 2rem; padding: 0 var(--pm-space-3); border: var(--pm-border-width, 1px) solid var(--pm-sf-border); border-radius: var(--pm-radius-full);
    background: var(--pm-sf-raise-bg); box-shadow: var(--pm-sf-raise); color: var(--pm-color-fg); font: inherit; font-size: var(--pm-font-size-sm); cursor: pointer; }
  .cat:hover { border-color: var(--pm-color-accent-border); }
  .cat:active { box-shadow: var(--pm-sf-press); }
  .cat:focus-visible { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
  .cat[aria-pressed="true"] { background: var(--pm-color-accent-solid); border-color: var(--pm-color-accent-solid); color: var(--pm-color-accent-on-solid); box-shadow: var(--pm-sf-press); }
  .cat .n { font-size: var(--pm-font-size-xs); opacity: .7; font-variant-numeric: tabular-nums; }
  @media (pointer: coarse) { .cat { min-block-size: 2.75rem; } }
  .group { margin-block-end: var(--pm-space-6); }
  .group-head { display: flex; align-items: center; justify-content: space-between; gap: var(--pm-space-3); margin-block-end: var(--pm-space-2); }
  .group-head h3 { margin: 0; font-size: var(--pm-font-size-md); }
  .none { grid-column: 1 / -1; padding-block: var(--pm-space-6); }
  .words { margin: var(--pm-space-3) 0 0; }
  /* .group raises the specificity above the docs' list indent (.prose ul). */
  .group .icons { display: grid; grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr)); gap: var(--pm-space-2); margin: 0; padding: 0; list-style: none; }
  .ic { inline-size: 100%; display: grid; justify-items: center; align-content: center; gap: .6rem; min-block-size: 6.5rem; padding: var(--pm-space-4) var(--pm-space-2);
    border: var(--pm-border-width, 1px) solid var(--pm-sf-border); border-radius: var(--pm-radius-md); background: var(--pm-sf-raise-bg); box-shadow: var(--pm-sf-raise); color: var(--pm-color-fg); font: inherit; cursor: pointer; }
  .ic:hover { border-color: var(--pm-color-accent-border); color: var(--pm-color-accent-text); }
  .ic:active { box-shadow: var(--pm-sf-press); }
  .ic:focus-visible { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
  .ic code { background: none; color: var(--pm-color-fg-muted); }
</style>
