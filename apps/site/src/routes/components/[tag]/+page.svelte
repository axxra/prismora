<script lang="ts">
  import Code from '$lib/components/Code.svelte';
  import ApiTables from '$lib/components/ApiTables.svelte';
  import { applyAttrs, autoExamples, blockMd, demoAttrs, inlineMd, splitDoc, pascalName, type ApiAttribute } from '$lib/api';
  import { PATTERNS } from '@prismora/elements/patterns';
  import ComponentNav from '$lib/components/ComponentNav.svelte';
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

  const currentTag = $derived(entry.childOf ?? api.tag);

  // Controls start from the demo's own attributes (so a demo with `selectable` shows that box ticked).
  // Only attributes that have a control are tracked; everything else in the demo is left untouched.
  const initial = () => {
    const d = demoAttrs(entry.demo, api.tag);
    return Object.fromEntries(controls.filter((a) => a.name in d).map((a) => [a.name, a.type === 'boolean' ? d[a.name] !== false : d[a.name]!]));
  };
  let values = $state<Record<string, string | boolean>>({});
  // Reset playground when navigating between components.
  // A link can carry the playground state: /components/button?variant=soft&loading=1
  const fromUrl = () => {
    const out: Record<string, string | boolean> = {};
    if (typeof location === 'undefined') return out;
    const q = new URLSearchParams(location.search);
    for (const c of controls) {
      const v = q.get(c.name);
      if (v === null) continue;
      if (c.type === 'boolean') out[c.name] = v !== '0' && v !== 'false';
      else if (c.type === 'number') { if (/^\d{1,6}(\.\d+)?$/.test(v)) out[c.name] = v; }
      else if (optionsOf(c).includes(v)) out[c.name] = v;
    }
    return out;
  };
  let synced = '';
  $effect(() => { void api.tag; values = { ...initial(), ...fromUrl() }; synced = api.tag; });
  // Keep the address in step with the controls, so the current state can be shared or bookmarked.
  $effect(() => {
    if (typeof history === 'undefined' || synced !== api.tag) return;
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(values)) if (v !== start[k] && v !== '' && !(v === false && !(k in start))) q.set(k, v === true ? '1' : v === false ? '0' : v);
    for (const k of Object.keys(start)) if (!(k in values)) q.set(k, '0');
    const next = `${location.pathname}${q.size ? `?${q}` : ''}${location.hash}`;
    if (next !== `${location.pathname}${location.search}${location.hash}`) history.replaceState(history.state, '', next);
  });

  // Apply only what the user changed, so the demo's other instances keep their own attributes until a control is used.
  const start = $derived(initial());
  const markup = $derived(applyAttrs(entry.demo, api.tag, Object.fromEntries(Object.entries(values).filter(([k, v]) => v !== start[k]))));
  /** Short summary as the intro; the details get their own section below the demo. */
  const doc = $derived(splitDoc(api.description));
  let fw = $state<Framework>('html');
  /** Plain HTML needs each element registered: show the imports that do it (one module per element, tree-shaken). */
  const code = $derived(fw === 'html' ? snippet(markup, 'html').replace(/^<link[^\n]*\n/, '') : snippet(markup, fw));
  const examples = $derived(autoExamples(entry.demo, api));
  const usedIn = $derived(PATTERNS.filter((p) => new RegExp(`<${api.tag}[\\s>]`).test(p.html)));
  const changedProps = $derived(Object.keys(values).some((k) => values[k] !== start[k]) || Object.keys(start).some((k) => !(k in values)));
  const FW_LABEL: Record<Framework, string> = { html: 'HTML', react: 'React', vue: 'Vue', svelte: 'Svelte', solid: 'Solid', angular: 'Angular' };
</script>


<div class="pm-container doc-shell">
  <ComponentNav current={currentTag} />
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
          {#if controls.length}<p class="pm-text-xs pm-muted props-h">Props
            <button type="button" id="pg-reset" class="pm-button" data-variant="ghost" data-size="sm" disabled={!changedProps} onclick={() => (values = initial())}>Reset</button></p>{/if}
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

    {#each examples as set (set.id)}
      <h2 id={set.id}>{set.title}</h2>
      <p class="pm-muted">{@html inlineMd(set.note)}</p>
      <div class="demo-box ex-grid" data-theme={stageTheme} data-surface={stageSurface} data-mode={stageMode === 'site' ? undefined : stageMode}>
        {#each set.items as item}
          <figure class="ex"><div class="ex-demo">{@html item.html}</div><figcaption><code>{item.label}</code></figcaption></figure>
        {/each}
      </div>
    {/each}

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
    {#if usedIn.length}
      <h2 id="used-in">Used in templates</h2>
      <p class="pm-cluster used-in">
        {#each usedIn as p}<a class="pm-badge" data-variant="outline" data-size="md" href="/examples/{p.id}">{p.title}</a>{/each}
      </p>
    {/if}
  </article>
</div>

<style>
  .ex-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 13rem), 1fr)); gap: var(--pm-space-5) var(--pm-space-4); align-items: end; }
  .ex { display: grid; gap: var(--pm-space-2); margin: 0; min-inline-size: 0; justify-items: start; }
  .ex-demo { inline-size: 100%; min-inline-size: 0; }
  .ex figcaption { font-size: var(--pm-font-size-xs); color: var(--pm-color-fg-muted); }
  .props-h { display: flex; align-items: center; justify-content: space-between; }
  .used-in a { text-decoration: none; }
  .desc { display: grid; gap: var(--pm-space-3); }
  .desc :global(p) { margin: 0; }
  .desc :global(ul) { margin: 0; padding-inline-start: 1.25rem; display: grid; gap: var(--pm-space-2); }

  .playground { display: grid; grid-template-columns: minmax(0, 1fr) 13rem; gap: var(--pm-space-4); }
  @media (width < 50rem) { .playground { grid-template-columns: minmax(0, 1fr); } }
  .stage { min-block-size: 16rem; align-self: start; position: sticky; inset-block-start: 5rem; display: grid; place-items: center; background: var(--pm-color-bg-canvas); color: var(--pm-color-fg); }
  .stage[data-surface='glass'], .stage[data-surface='gradient'] { background: radial-gradient(circle at 20% 20%, var(--pm-color-accent-soft), transparent 60%), radial-gradient(circle at 85% 80%, var(--pm-color-secondary-soft, var(--pm-color-accent-soft-hover)), transparent 55%), var(--pm-color-bg-canvas); }
  .stage-opts { display: grid; gap: var(--pm-space-3); border: 0; padding: 0 0 var(--pm-space-3); margin: 0; border-block-end: 1px solid var(--pm-color-border); }
  .props-h { margin: 0; }
  .demo-content { justify-content: center; inline-size: 100%; }
  .demo-content > :global(:is(pm-card, pm-input, pm-textarea, pm-select, pm-alert, pm-progress, pm-tabs, pm-accordion, pm-radio-group, pm-slider, pm-combobox, pm-date-picker, pm-number-input, pm-file-upload, pm-empty-state, pm-color-picker, pm-time-picker, pm-range-slider, pm-list, pm-sortable, pm-meter, pm-description-list, pm-image)) { inline-size: min(100%, 28rem); }
  /* Wide components fill the stage. */
  .demo-content > :global(:is(pm-data-table, pm-table, pm-carousel, pm-steps, pm-timeline, pm-tree, pm-stat, pm-chart)) { flex: 1 1 18rem; min-inline-size: 0; }
  .demo-content > :global(:is(pm-data-table, pm-table, pm-carousel, pm-splitter, pm-toolbar, pm-banner)) { flex-basis: 100%; }
  .controls { display: grid; gap: var(--pm-space-3); align-content: start; }
  .fw-tabs { display: flex; flex-wrap: wrap; max-inline-size: 100%; gap: 2px; padding: 3px; border-radius: var(--pm-radius-md); background: var(--pm-color-bg-muted); inline-size: fit-content; }
  .fw-tab { position: relative; padding: .3rem .75rem; border-radius: var(--pm-radius-sm); font-size: var(--pm-font-size-sm); cursor: pointer; color: var(--pm-color-fg-muted); }
  .fw-tab input { position: absolute; opacity: 0; inset: 0; cursor: pointer; }
  .fw-tab:has(:checked) { background: var(--pm-color-bg-surface); color: var(--pm-color-fg); box-shadow: var(--pm-elevation-1); }
  .fw-tab:has(:focus-visible) { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
</style>
