<script lang="ts">
  import Code from '$lib/components/Code.svelte';
  import ApiTables from '$lib/components/ApiTables.svelte';
  import { CATEGORIES, TOP_LEVEL, applyAttrs, blockMd, demoAttrs, inlineMd, splitDoc, pascalName, type ApiAttribute } from '$lib/api';
  import { tick } from 'svelte';
  import { FRAMEWORKS, snippet, type Framework } from '@prismora/elements/catalog';
  import { THEME_NAMES } from '$lib/themes';

  // The stage has its own theme, surface and mode, independent of the site header controls.
  const SURFACES = ['flat', 'outline', 'gradient', 'glass', 'neumorphic'];
  let stageTheme = $state('default');
  let stageSurface = $state('flat');
  let stageMode = $state<'site' | 'light' | 'dark'>('site');

  let { data } = $props();
  const api = $derived(data.api);
  const entry = $derived(data.entry);

  const controls = $derived(
    (entry.playground ?? [])
      .map((n) => api.attributes.find((a: ApiAttribute) => a.name === n))
      .filter((a): a is ApiAttribute => !!a && (a.type === 'enum' || a.type === 'boolean' || a.type === 'number' || !!entry.choices?.[a.name])),
  );
  /** Options of a select control: the enum's values, or the catalog's suggestions for a free-text prop. */
  const optionsOf = (a: ApiAttribute) => (a.type === 'enum' ? a.values ?? [] : entry.choices?.[a.name] ?? []);

  // Sidebar: components grouped by category; the current one is highlighted and its group open.
  const slug = (tag: string) => tag.replace(/^pm-/, '');
  let filter = $state('');
  const groups = $derived(CATEGORIES.map((cat) => ({
    cat,
    items: TOP_LEVEL.filter((e) => e.category === cat && (!filter || pascalName(e.tag).toLowerCase().includes(filter.trim().toLowerCase()) || e.tag.includes(filter.trim().toLowerCase()))),
  })).filter((g) => g.items.length));
  const currentTag = $derived(entry.childOf ?? api.tag);
  let navEl = $state<HTMLElement>();
  // Keep the current item visible in the scrollable sidebar after navigation.
  $effect(() => {
    void currentTag;
    tick().then(() => navEl?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' }));
  });

  // Controls start from the demo's own attributes (so a demo with `selectable` shows that box ticked).
  // Only attributes that have a control are tracked; everything else in the demo is left untouched.
  const initial = () => {
    const d = demoAttrs(entry.demo, api.tag);
    return Object.fromEntries(controls.filter((a) => a.name in d).map((a) => [a.name, a.type === 'boolean' ? d[a.name] !== false : d[a.name]!]));
  };
  let values = $state<Record<string, string | boolean>>({});
  // Reset playground when navigating between components.
  $effect(() => { void api.tag; values = initial(); });

  // Apply only what the user changed, so the demo's other instances keep their own attributes until a control is used.
  const start = $derived(initial());
  const markup = $derived(applyAttrs(entry.demo, api.tag, Object.fromEntries(Object.entries(values).filter(([k, v]) => v !== start[k]))));
  /** Short summary as the intro; the details get their own section below the demo. */
  const doc = $derived(splitDoc(api.description));
  let fw = $state<Framework>('html');
  const code = $derived(fw === 'html' ? markup : snippet(markup, fw));
  const FW_LABEL: Record<Framework, string> = { html: 'HTML', react: 'React', vue: 'Vue', svelte: 'Svelte', solid: 'Solid' };
</script>

<svelte:head>
  <title>{pascalName(api.tag)} — Prismora components</title>
  <meta name="description" content={api.description.split('\n')[0]} />
</svelte:head>

<div class="pm-container doc-shell">
  <button type="button" class="pm-button doc-menu-btn" data-variant="outline" data-size="sm" popovertarget="doc-menu">
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
    Components
  </button>
  <nav id="doc-menu" class="doc-nav comp-nav" popover="auto" aria-label="Components" bind:this={navEl}>
    <span class="grab" aria-hidden="true"></span>
    <div class="panel-head doc-close"><strong>Components</strong>
      <button type="button" class="icon-btn" popovertarget="doc-menu" popovertargetaction="hide" aria-label="Close menu"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <a href="/components" class="all">All components <span class="count">{TOP_LEVEL.length}</span></a>
    <label class="pm-visually-hidden" for="comp-filter">Filter components</label>
    <input id="comp-filter" class="pm-input" data-size="sm" type="search" placeholder="Filter…" autocomplete="off" bind:value={filter} />
    {#each groups as g (g.cat)}
      <details open={filter ? true : g.items.some((e) => e.tag === currentTag) || undefined} class="group">
        <summary>
          <svg class="chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
          {g.cat}<span class="count">{g.items.length}</span>
        </summary>
        <ul role="list">
          {#each g.items as e (e.tag)}
            <li><a href="/components/{slug(e.tag)}" aria-current={e.tag === currentTag ? 'page' : undefined}>{pascalName(e.tag)}</a></li>
          {/each}
        </ul>
      </details>
    {:else}
      <p class="pm-text-sm pm-muted empty">No matches.</p>
    {/each}
  </nav>
  <article class="prose" style="max-inline-size: 60rem">
    <div class="pm-cluster">
      <span class="eyebrow">{entry.category}</span>
      {#if api.formAssociated}<span class="pm-badge" data-tone="info" data-size="md">Form-associated</span>{/if}
    </div>
    <h1>{pascalName(api.tag)} <code class="pm-text-lg pm-muted">&lt;{api.tag}&gt;</code></h1>
    <p class="lead">{@html inlineMd(doc.summary)}</p>

    <section class="playground" aria-label="Live playground">
      <div class="demo-box stage" data-theme={stageTheme} data-surface={stageSurface}
        data-mode={stageMode === 'site' ? undefined : stageMode}>
        {#key markup}
          <div class="pm-cluster demo-content">{@html markup}</div>
        {/key}
      </div>
      <form class="controls" onsubmit={(e) => e.preventDefault()}>
          <fieldset class="stage-opts">
            <legend class="pm-text-xs pm-muted">Preview</legend>
            <div class="pm-field">
              <label for="stage-theme">theme</label>
              <select id="stage-theme" class="pm-select" data-size="sm" bind:value={stageTheme}>
                {#each THEME_NAMES as t}<option value={t}>{t}</option>{/each}
              </select>
            </div>
            <div class="pm-field">
              <label for="stage-surface">surface</label>
              <select id="stage-surface" class="pm-select" data-size="sm" bind:value={stageSurface}>
                {#each SURFACES as sf}<option value={sf}>{sf}</option>{/each}
              </select>
            </div>
            <div class="pm-field">
              <label for="stage-mode">mode</label>
              <select id="stage-mode" class="pm-select" data-size="sm" bind:value={stageMode}>
                <option value="site">same as site</option><option value="light">light</option><option value="dark">dark</option>
              </select>
            </div>
          </fieldset>
          {#if controls.length}<p class="pm-text-xs pm-muted props-h">Props</p>{/if}
          {#each controls as a}
            {#if a.type === 'enum' || entry.choices?.[a.name]}
              <div class="pm-field">
                <label for="pg-{a.name}">{a.name}</label>
                <select id="pg-{a.name}" class="pm-select" data-size="sm"
                  value={(values[a.name] as string) ?? ''}
                  onchange={(e) => (values = { ...values, [a.name]: e.currentTarget.value })}>
                  <option value="">{a.type === 'enum' ? 'default' : 'none'}</option>
                  {#each optionsOf(a) as v}<option value={v}>{v}</option>{/each}
                </select>
              </div>
            {:else if a.type === 'number'}
              <div class="pm-field">
                <label for="pg-{a.name}">{a.name}</label>
                <input id="pg-{a.name}" class="pm-input" data-size="sm" type="number" min="0" placeholder={a.default ?? 'default'}
                  value={(values[a.name] as string) ?? ''}
                  oninput={(e) => (values = { ...values, [a.name]: e.currentTarget.value })} />
              </div>
            {:else}
              <label class="pm-check-label">
                <input id="pg-{a.name}" type="checkbox" class="pm-checkbox" checked={!!values[a.name]}
                  onchange={(e) => (values = { ...values, [a.name]: e.currentTarget.checked })} />
                {a.name}
              </label>
            {/if}
          {/each}
      </form>
    </section>

    <div class="fw-tabs" role="radiogroup" aria-label="Code framework">
      {#each FRAMEWORKS as f}
        <label class="fw-tab"><input type="radio" name="fw" value={f} checked={fw === f} onchange={() => (fw = f)} />{FW_LABEL[f]}</label>
      {/each}
    </div>
    <Code {code} label="{FW_LABEL[fw]} code" />

    {#if doc.details}
      <h2 id="overview">Overview</h2>
      <div class="desc">{@html blockMd(doc.details)}</div>
    {/if}
    <ApiTables {api} />
    {#each data.children as child}
      <h2><code>&lt;{child.tag}&gt;</code></h2>
      <div class="desc">{@html blockMd(child.description)}</div>
      <ApiTables api={child} level={3} />
    {/each}
  </article>
</div>

<style>
  .desc { display: grid; gap: var(--pm-space-3); }
  .desc :global(p) { margin: 0; }
  .desc :global(ul) { margin: 0; padding-inline-start: 1.25rem; display: grid; gap: var(--pm-space-2); }

  .comp-nav { gap: var(--pm-space-1); max-block-size: calc(100dvh - 6rem); overflow-y: auto; overscroll-behavior: contain; padding-inline-end: var(--pm-space-2); scrollbar-width: thin; }
  .comp-nav .all { display: flex; justify-content: space-between; font-weight: 600; color: var(--pm-color-fg); }
  .comp-nav input { margin-block: var(--pm-space-1) var(--pm-space-2); }
  .count { color: var(--pm-color-fg-muted); font-size: var(--pm-font-size-xs); font-weight: 500; font-variant-numeric: tabular-nums; margin-inline-start: auto; }
  .group summary { display: flex; align-items: center; gap: .4rem; padding: .4rem .5rem; border-radius: var(--pm-radius-sm); list-style: none; cursor: pointer;
    font-size: var(--pm-font-size-xs); font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--pm-color-fg-muted); }
  .group summary::-webkit-details-marker { display: none; }
  .group summary:hover { color: var(--pm-color-fg); background: var(--pm-color-bg-hover); }
  .group summary:focus-visible { outline: 2px solid var(--pm-color-ring); outline-offset: 1px; }
  .chev { flex: none; transition: rotate var(--pm-duration-fast) var(--pm-ease-standard); }
  .group[open] .chev { rotate: 90deg; }
  @media (prefers-reduced-motion: reduce) { .chev { transition: none; } }
  .group ul { list-style: none; margin: 2px 0 var(--pm-space-2); padding: 0; display: grid; gap: 1px; border-inline-start: 1px solid var(--pm-color-border); margin-inline-start: 1rem; }
  .group li a { display: block; position: relative; padding: .3rem .6rem; margin-inline-start: -1px; border-inline-start: 2px solid transparent; border-radius: 0 var(--pm-radius-sm) var(--pm-radius-sm) 0; }
  .group li a[aria-current='page'] { border-inline-start-color: var(--pm-color-accent-solid); }
  .empty { padding: .4rem .6rem; }
  @media (width < 52rem) { .comp-nav { max-block-size: 100dvh; } }
  .playground { display: grid; grid-template-columns: minmax(0, 1fr) 13rem; gap: var(--pm-space-4); }
  @media (width < 50rem) { .playground { grid-template-columns: minmax(0, 1fr); } }
  .stage { min-block-size: 16rem; align-self: start; position: sticky; inset-block-start: 5rem; display: grid; place-items: center; background: var(--pm-color-bg-canvas); color: var(--pm-color-fg); }
  .stage[data-surface='glass'], .stage[data-surface='gradient'] { background: radial-gradient(circle at 20% 20%, var(--pm-color-accent-soft), transparent 60%), radial-gradient(circle at 85% 80%, var(--pm-color-secondary-soft, var(--pm-color-accent-soft-hover)), transparent 55%), var(--pm-color-bg-canvas); }
  .stage-opts { display: grid; gap: var(--pm-space-3); border: 0; padding: 0 0 var(--pm-space-3); margin: 0; border-block-end: 1px solid var(--pm-color-border); }
  .props-h { margin: 0; }
  .demo-content { justify-content: center; inline-size: 100%; }
  .demo-content > :global(:is(pm-card, pm-input, pm-textarea, pm-select, pm-alert, pm-progress, pm-tabs, pm-accordion, pm-radio-group, pm-slider, pm-combobox, pm-date-picker, pm-number-input, pm-file-upload, pm-empty-state, pm-color-picker, pm-time-picker, pm-range-slider, pm-list, pm-sortable)) { inline-size: min(100%, 28rem); }
  /* Wide components fill the stage. */
  .demo-content > :global(:is(pm-data-table, pm-table, pm-carousel, pm-steps, pm-timeline, pm-tree, pm-stat)) { flex: 1 1 18rem; min-inline-size: 0; }
  .demo-content > :global(:is(pm-data-table, pm-table, pm-carousel, pm-splitter, pm-toolbar)) { flex-basis: 100%; }
  .controls { display: grid; gap: var(--pm-space-3); align-content: start; }
  .fw-tabs { display: flex; gap: 2px; padding: 3px; border-radius: var(--pm-radius-md); background: var(--pm-color-bg-muted); inline-size: fit-content; }
  .fw-tab { position: relative; padding: .3rem .75rem; border-radius: var(--pm-radius-sm); font-size: var(--pm-font-size-sm); cursor: pointer; color: var(--pm-color-fg-muted); }
  .fw-tab input { position: absolute; opacity: 0; inset: 0; cursor: pointer; }
  .fw-tab:has(:checked) { background: var(--pm-color-bg-surface); color: var(--pm-color-fg); box-shadow: var(--pm-elevation-1); }
  .fw-tab:has(:focus-visible) { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
</style>
