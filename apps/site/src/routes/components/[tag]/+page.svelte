<script lang="ts">
  import Segmented from '#lib/components/Segmented.svelte';
  import Code from '#lib/components/Code.svelte';
  import ApiTables from '#lib/components/ApiTables.svelte';
  import { applyAttrs, setAttrs, autoExamples, blockMd, demoAttrs, inlineMd, splitDoc, pascalName, type ApiAttribute } from '#lib/api.ts';
  import ComponentNav from '#lib/components/ComponentNav.svelte';
  import { FRAMEWORKS, snippet, type Framework } from '@prismora/elements/catalog';
  import PreviewToolbar from '#lib/components/PreviewToolbar.svelte';
  import PreviewFrame from '#lib/components/PreviewFrame.svelte';
  import DeviceFrame from '#lib/components/DeviceFrame.svelte';
  import PanelSheet, { openSheet } from '#lib/components/PanelSheet.svelte';
  import PageToc from '#lib/components/PageToc.svelte';
  import PropControls from '#lib/components/PropControls.svelte';
  import { chrome } from '#lib/chrome.svelte.ts';
  import { icon } from '@prismora/icons';
  import { sliders } from '#lib/site-icons.ts';
  import { type Device, type PreviewOptions, controlOptions, playgroundControls, propsToQuery } from '#lib/preview.ts';
  import { useSiteSurface } from '#lib/site-surface.svelte.ts';

  // The preview has its own theme, independent of the site header controls; its surface and mode are the site's
  // until one is picked in the toolbar. On Desktop the demo is part of this page; the Tablet and Phone previews show
  // it in a frame of that size, where it behaves as on that device.
  const DEFAULTS: PreviewOptions = { mode: 'light', theme: 'default', surface: '', radius: '', density: '', mobile: 'native' };
  const site = useSiteSurface();
  let device = $state<Device>('desktop');
  let options = $state<PreviewOptions>({ ...DEFAULTS });
  /** Until a colour mode is picked in the toolbar, the stage has the site's mode. */
  let modePicked = $state(false);
  const stageMode = $derived(modePicked ? options.mode : undefined);

  let { data } = $props();
  const api = $derived(data.api);
  const entry = $derived(data.entry);

  const controls = $derived(playgroundControls(entry, api));
  const optionsOf = (a: ApiAttribute) => controlOptions(entry, a);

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
  /** What the controls changed, the same for the demo on this page and the one in a device frame. */
  const changedValues = $derived(Object.fromEntries(Object.entries(values).filter(([k, v]) => v !== start[k])));
  const markup = $derived(applyAttrs(entry.demo, api.tag, changedValues));
  const slug = $derived(api.tag.replace(/^pm-/, ''));
  const fullScreen = $derived(`/components/${slug}/preview?${new URLSearchParams([...(Object.entries({ ...options, surface: options.surface || site.current }).filter(([, v]) => v) as [string, string][]), ...propsToQuery(changedValues), ['full', '1']])}`);
  /** Short summary as the intro; the details get their own section below the demo. */
  const doc = $derived(splitDoc(api.description));
  let fw = $state<Framework>('html');
  /** Plain HTML needs each element registered: show the imports that do it (one module per element, tree-shaken). */
  const code = $derived(fw === 'html' ? snippet(markup, 'html').replace(/^<link[^\n]*\n/, '') : snippet(markup, fw));
  const examples = $derived(autoExamples(entry.demo, api));
  /** The templates that use the component (+page.server.ts: looking here meant loading every template). */
  const usedIn = $derived(data.usedIn ?? []);
  const changedCount = $derived(Object.keys({ ...start, ...values }).filter((k) => values[k] !== start[k]).length);
  const changedProps = $derived(Object.keys(values).some((k) => values[k] !== start[k]) || Object.keys(start).some((k) => !(k in values)));
  const FW_LABEL: Record<Framework, string> = { html: 'HTML', react: 'React', vue: 'Vue', svelte: 'Svelte', solid: 'Solid', angular: 'Angular' };
</script>


<div class="pm-container doc-shell">
  <ComponentNav current={currentTag} />
  <article class="prose component-doc" data-wide>
    <div class="pm-cluster">
      <span class="pm-eyebrow">{entry.category}</span>
      {#if api.formAssociated}<span class="pm-badge" data-tone="info" data-size="md">Form-associated</span>{/if}
    </div>
    <h1>{pascalName(api.tag)} <code class="pm-text-lg pm-muted">&lt;{api.tag}&gt;</code></h1>
    <p class="pm-lead">{@html inlineMd(doc.summary)}</p>

    <PreviewToolbar bind:device bind:options bind:picked={modePicked} defaults={DEFAULTS} {fullScreen} title={pascalName(api.tag)} layoutOnNarrow={false}>
      {#snippet actions()}
        {#if controls.length}
          <button type="button" class="pm-button" data-variant="soft" data-tone="neutral" data-size="sm" popovertarget={chrome.sidebar ? 'pg-props' : undefined} onclick={chrome.sidebar ? undefined : () => openSheet('pg-props')} aria-haspopup={chrome.sidebar ? undefined : 'dialog'} id="pg-props-btn" aria-label={changedCount ? `Props, ${changedCount} changed` : 'Props'}>
            {@html icon(sliders)}<span class="btn-label">Props</span>{#if changedCount}<span class="pm-badge" data-variant="solid" data-size="md">{changedCount}</span>{/if}
          </button>
        {/if}
      {/snippet}
    </PreviewToolbar>
    <section class="playground" aria-label="Live playground">
      {#if device === 'desktop'}
        <div class="demo-box stage" data-peek-target data-theme={options.theme} data-surface={options.surface || undefined}
          data-radius={options.radius || undefined} data-density={options.density || undefined} data-mode={stageMode}>
          <!-- Drawn once per component; a changed prop is set on the drawn elements (setAttrs), never a new demo. -->
          {#key entry.demo}
            <div class="pm-cluster demo-content" {@attach (el) => setAttrs(el, api.tag, changedValues)}>{@html entry.demo}</div>
          {/key}
        </div>
      {:else}
        <div class="device-stage" data-peek-target>
          {#key api.tag}
            <DeviceFrame {device} mode={options.mode} theme={options.theme}>
              <PreviewFrame src="/components/{slug}/preview" title="{pascalName(api.tag)} on a {device}" {options} values={changedValues} />
            </DeviceFrame>
          {/key}
        </div>
      {/if}
      {#snippet resetProps()}
        <button type="button" id="pg-reset" class="pm-button" data-variant="ghost" data-size="sm" disabled={!changedProps} onclick={() => (values = initial())}>Reset</button>
      {/snippet}
      <!-- The preview keeps the whole width (a data table, a scheduler need it). Props open from the toolbar: a
           dropdown under the button on a wide screen, a sheet that leaves the preview in sight on a phone. -->
      {#if controls.length && chrome.sidebar}
        <pm-popover id="pg-props" class="props-pop" aria-label="Props">
          <header><div class="pm-cluster"><strong>Props</strong><span class="pm-spacer"></span>{@render resetProps()}</div></header>
          <form class="controls pm-popover-body" onsubmit={(e) => e.preventDefault()}>
            <PropControls {controls} {entry} bind:values />
          </form>
        </pm-popover>
      {:else if controls.length}
        <PanelSheet id="pg-props" title="Props" sheet peek actions={resetProps}>
          <form class="controls" onsubmit={(e) => e.preventDefault()}><PropControls {controls} {entry} bind:values /></form>
        </PanelSheet>
      {/if}
    </section>
    {#if device !== 'desktop'}
      <p class="pm-text-xs pm-muted device-hint">
        The demo runs in a frame of a {device}'s size, so it behaves as it does there. Native app: bottom sheets, larger touch targets and swipe to close. Responsive web: the desktop patterns at that width.
      </p>
    {/if}

    <Segmented bind:value={fw} options={FRAMEWORKS.map((f) => ({ value: f, label: FW_LABEL[f] }))} name="fw" label="Code framework" />
    <Code {code} label="{FW_LABEL[fw]} code" />

    {#each examples as set (set.id)}
      <h2 id={set.id}>{set.title}</h2>
      <p class="pm-muted">{@html inlineMd(set.note)}</p>
      <div class="demo-box ex-grid" data-theme={options.theme} data-surface={options.surface || undefined} data-radius={options.radius || undefined} data-density={options.density || undefined} data-mode={stageMode}>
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
  <PageToc scan=".component-doc" key={api.tag} />
</div>

<style>
  .ex-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 13rem), 1fr)); gap: var(--pm-space-5) var(--pm-space-4); align-items: end; }
  .ex { display: grid; gap: var(--pm-space-2); margin: 0; min-inline-size: 0; justify-items: start; }
  .ex-demo { inline-size: 100%; min-inline-size: 0; }
  .ex figcaption { font-size: var(--pm-font-size-xs); color: var(--pm-color-fg-muted); }
  .used-in a { text-decoration: none; }
  .desc { display: grid; gap: var(--pm-space-3); }
  .desc :global(p) { margin: 0; }
  .desc :global(ul) { margin: 0; padding-inline-start: 1.25rem; display: grid; gap: var(--pm-space-2); }

  .playground { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--pm-space-4); margin-block-start: var(--pm-space-3); }
  .props-pop { inline-size: 18rem; }
  /* The Tablet and Phone previews: a quiet dotted backdrop with the device in the middle. */
  .device-stage {
    display: grid; place-items: center; overflow: hidden; block-size: clamp(26rem, 100dvh - 22rem, 48rem);
    border: var(--pm-border-width, 1px) solid var(--pm-sf-border); border-radius: var(--pm-radius-xl); background-color: var(--pm-sf-well); box-shadow: var(--pm-sf-well-shadow);
    background-image: radial-gradient(circle at 1px 1px, color-mix(in oklab, var(--pm-color-fg) 12%, transparent) 1px, transparent 0);
    background-size: 20px 20px;
  }
  .device-hint { margin: 0; }
  .stage { min-block-size: 16rem; align-self: start; position: sticky; inset-block-start: 5rem; display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; background-color: var(--pm-sf-page); background-image: var(--pm-sf-page-image); color: var(--pm-color-fg); }
  /* The stage paints the page of the surface chosen for it (what shows through glass, the tone neumorphic is made of). */
  .controls { display: grid; gap: var(--pm-space-3); align-content: start; }
</style>
