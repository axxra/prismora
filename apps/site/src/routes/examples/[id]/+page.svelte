<script lang="ts">
  import Code from '#lib/components/Code.svelte';
  import PreviewFrame from '#lib/components/PreviewFrame.svelte';
  import PreviewToolbar from '#lib/components/PreviewToolbar.svelte';
  import DeviceFrame from '#lib/components/DeviceFrame.svelte';
  import Segmented from '#lib/components/Segmented.svelte';
  import type { Device, PreviewOptions } from '#lib/preview.ts';
  import { useSiteSurface } from '#lib/site-surface.svelte.ts';
  import { FRAMEWORKS, snippet, pascalName, catalogEntry, type Framework } from '@prismora/elements/catalog';

  let { data } = $props();
  const p = $derived(data.pattern);

  const FW_LABEL: Record<Framework, string> = { html: 'HTML', react: 'React', vue: 'Vue', svelte: 'Svelte', solid: 'Solid', angular: 'Angular' };
  const DEFAULTS: PreviewOptions = { mode: 'light', theme: 'default', surface: '', radius: '', density: '', mobile: 'native', state: 'ready' };

  let device = $state<Device>('desktop');
  let options = $state<PreviewOptions>({ ...DEFAULTS });
  let fw = $state<Framework>('html');
  const pageName = $derived(`${pascalName(`pm-${p.id}`)}Page`);
  // Data-driven templates render from their data and run a behaviour module; the others are plain markup.
  const pageCode = $derived(p.source
    ? snippet(p.source, fw, pageName, { data: p.data, behavior: !!p.behavior, from: `./prismora/${p.id}` })
    : fw === 'html' ? p.html : snippet(p.html, fw, pageName));
  // Templates with working controls are three files: the page, its sample data and its behaviour.
  let file = $state<'page' | 'data' | 'behavior'>('page');
  const files = $derived([
    { id: 'page' as const, name: `${p.id}.${fw === 'html' ? 'html' : fw === 'react' || fw === 'solid' ? 'tsx' : fw === 'angular' ? 'component.ts' : fw}` },
    ...(data.files?.data ? [{ id: 'data' as const, name: `prismora/${p.id}/data.ts` }] : []),
    ...(data.files?.behavior ? [{ id: 'behavior' as const, name: `prismora/${p.id}/behavior.ts` }] : []),
  ]);
  const shown = $derived(files.some((f) => f.id === file) ? file : 'page');
  const code = $derived(shown === 'page' ? pageCode : (data.files?.[shown]?.ts ?? pageCode));
  // The preview alone is told the surface: the one picked here, else the one the site is in.
  const site = useSiteSurface();
  const query = $derived(new URLSearchParams(Object.entries({ ...options, surface: options.surface || site.current }).filter(([, v]) => v) as [string, string][]).toString());

  /** Components used, linked to their docs (child elements link to their parent's page). */
  const used = $derived([...new Set([...p.html.matchAll(/<(pm-[a-z-]+)/g)].map((m) => m[1]!))]
    .map((tag) => ({ tag, page: catalogEntry(tag)?.childOf ?? tag }))
    .filter((u, i, all) => all.findIndex((x) => x.page === u.page) === i)
    .sort((a, b) => a.page.localeCompare(b.page)));

</script>

<div class="pm-container pm-stack page" style="--pm-gap: var(--pm-space-6)">
  <nav aria-label="Breadcrumb" class="crumbs pm-text-sm">
    <a href="/examples">Templates</a><span aria-hidden="true">/</span><span>{p.category}</span>
  </nav>
  <header class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="eyebrow">{p.category} template</span>
    <h1>{p.title}</h1>
    <p class="lead">{p.description}</p>
  </header>

  <section class="pm-stack" aria-labelledby="preview-title" style="--pm-gap: var(--pm-space-3)">
    <h2 id="preview-title" class="pm-visually-hidden">Live preview</h2>
    <PreviewToolbar bind:device bind:options defaults={DEFAULTS} fullScreen="/examples/{p.id}/preview?{query}">
      {#snippet extras()}
        {#if p.states?.length}
          <Segmented name="state" label="State" value={options.state ?? 'ready'} onchange={(value: string) => (options.state = value as PreviewOptions['state'])} options={[{ value: 'ready', label: 'Ready' }, ...p.states.map((s) => ({ value: s, label: s[0]!.toUpperCase() + s.slice(1) }))]} />
        {/if}
      {/snippet}
    </PreviewToolbar>
    <div class="stage" data-device={device}>
      {#key p.id}
        {#if device === 'desktop'}
          <div class="browser"><PreviewFrame src="/examples/{p.id}/preview" title="{p.title} preview" {options} /></div>
        {:else}
          <DeviceFrame {device} mode={options.mode} theme={options.theme}>
            <PreviewFrame src="/examples/{p.id}/preview" title="{p.title} preview" {options} />
          </DeviceFrame>
        {/if}
      {/key}
    </div>
    <p class="pm-text-xs pm-muted hint">
      {#if device === 'desktop'}
        Desktops have one layout. On phones and tablets the same markup can also lay itself out like a native app:
        <button type="button" class="hint-link" onclick={() => (device = 'phone')}>preview on a phone</button> or
        <button type="button" class="hint-link" onclick={() => (device = 'tablet')}>a tablet</button>.
      {:else if device === 'tablet'}
        Native app: a labelled rail and a back button. Responsive web: an icon sidebar that opens over the page.
      {:else}
        Native app: a tab bar, a back button and bottom sheets. Responsive web: a menu drawer and breadcrumbs.
      {/if}
    </p>
  </section>

  <section class="pm-stack" aria-labelledby="code-title">
    <h2 id="code-title">Code</h2>
    <p class="pm-muted">Copy it into a page of your app. Load the CSS and register the components once (see <a href="/docs/frameworks">framework setup</a>); links point at routes like <code>/orders</code> that you replace with your own.</p>
    {#if files.length > 1}
      <p class="pm-muted">This template works: the page renders from <code>data.ts</code> (sample rows, replace them with your API) and <code>behavior.ts</code> makes its controls work. The behaviour file is the same in every framework.</p>
    {/if}
    <div class="fw-tabs" role="radiogroup" aria-label="Code framework">
      {#each FRAMEWORKS as f}
        <label class="fw-tab"><input type="radio" name="fw" value={f} checked={fw === f} onchange={() => (fw = f)} />{FW_LABEL[f]}</label>
      {/each}
    </div>
    {#if files.length > 1}
      <div class="fw-tabs" role="radiogroup" aria-label="File">
        {#each files as f}
          <label class="fw-tab file"><input type="radio" name="file" value={f.id} checked={shown === f.id} onchange={() => (file = f.id)} />{f.name}</label>
        {/each}
      </div>
    {/if}
    <Code {code} label="{p.title} template, {shown === 'page' ? FW_LABEL[fw] : files.find((f) => f.id === shown)?.name}" />
    <div class="pm-grid" style="--pm-grid-min: 18rem">
      <div class="pm-stack tip" style="--pm-gap: var(--pm-space-2)">
        <h3 class="pm-text-sm">With the CLI</h3>
        {#if files.length > 1}
          <Code code="npx @prismora/cli add {p.id} --write" label="CLI command" />
          <p class="pm-text-sm pm-muted">Writes the page into your routes folder and both files into <code>prismora/{p.id}/</code>.</p>
        {:else}
          <Code code="npx @prismora/cli add {p.id} --framework {fw} -o src/pages/{p.id}.{fw === 'html' ? 'html' : fw === 'react' || fw === 'solid' ? 'tsx' : fw === 'angular' ? 'component.ts' : fw}" label="CLI command" />
        {/if}
      </div>
      <div class="pm-stack tip" style="--pm-gap: var(--pm-space-2)">
        <h3 class="pm-text-sm">With an AI agent (MCP)</h3>
        <Code code={`scaffold_page({ pattern: "${p.id}", framework: "${fw}" })`} label="MCP tool call" />
      </div>
    </div>
  </section>

  <section class="pm-stack" aria-labelledby="used-title" style="--pm-gap: var(--pm-space-3)">
    <h2 id="used-title">Components in this template</h2>
    <ul class="chips" role="list">
      {#each used as u}<li><a class="pm-tag" data-size="sm" href="/components/{u.page.replace(/^pm-/, '')}">{pascalName(u.page)}</a></li>{/each}
    </ul>
  </section>

  <nav class="pager" aria-label="More templates">
    {#if data.prev}<a href="/examples/{data.prev.id}" rel="prev"><span class="pm-text-xs pm-muted">Previous</span>{data.prev.title}</a>{:else}<span></span>{/if}
    {#if data.next}<a href="/examples/{data.next.id}" rel="next" style="text-align: end"><span class="pm-text-xs pm-muted">Next</span>{data.next.title}</a>{/if}
  </nav>
</div>

<style>
  .page { padding-block: var(--pm-space-8) var(--pm-space-12); }
  .crumbs { display: flex; gap: var(--pm-space-2); color: var(--pm-color-fg-muted); }
  /* The stage: a quiet backdrop that fills the viewport height, so the page (not the preview) scrolls. */
  .stage {
    display: grid; place-items: center; overflow: hidden;
    block-size: clamp(30rem, 100dvh - 20rem, 64rem);
    border: var(--pm-border-width, 1px) solid var(--pm-sf-border); border-radius: var(--pm-radius-xl);
    /* A device stands in a well of the surface in use; the desktop preview is a framed page on it. */
    background-color: var(--pm-sf-well); box-shadow: var(--pm-sf-well-shadow);
    background-image: radial-gradient(circle at 1px 1px, color-mix(in oklab, var(--pm-color-fg) 12%, transparent) 1px, transparent 0);
    background-size: 20px 20px;
  }
  .stage[data-device='desktop'] { display: block; background: none; box-shadow: var(--pm-sf-shadow); }
  .browser { inline-size: 100%; block-size: 100%; }
  .hint { margin: 0; }
  .hint-link { padding: 0; border: 0; background: none; color: var(--pm-color-accent-text); font: inherit; text-decoration: underline; cursor: pointer; }
  /* Narrow screens are already a phone or tablet: no device switch, the preview uses the real width. */
  @media (width < 52rem) {
    .hint { display: none; }
    .stage { block-size: clamp(28rem, 100dvh - 12rem, 48rem); }
  }
  .fw-tabs { display: flex; flex-wrap: wrap; gap: 2px; padding: 3px; border-radius: var(--pm-radius-md); background: var(--pm-sf-well); box-shadow: var(--pm-sf-well-shadow); inline-size: fit-content; max-inline-size: 100%; }
  .fw-tab { position: relative; padding: .3rem .75rem; border-radius: var(--pm-radius-sm); font-size: var(--pm-font-size-sm); cursor: pointer; color: var(--pm-color-fg-muted); }
  .fw-tab.file { font-family: var(--pm-font-mono); font-size: var(--pm-font-size-xs); }
  .fw-tab input { position: absolute; opacity: 0; inset: 0; cursor: pointer; margin: 0; }
  .fw-tab:has(:checked) { background: var(--pm-sf-raise-bg); color: var(--pm-color-fg); box-shadow: var(--pm-sf-raise); }
  .fw-tab:has(:focus-visible) { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
  .tip :global(pre) { white-space: pre-wrap; overflow-wrap: anywhere; }
  .chips { display: flex; flex-wrap: wrap; gap: var(--pm-space-2); padding: 0; margin: 0; list-style: none; }
  .chips a { text-decoration: none; }
  .pager { display: grid; grid-template-columns: 1fr 1fr; gap: var(--pm-space-4); border-block-start: var(--pm-border-width, 1px) solid var(--pm-sf-border); padding-block-start: var(--pm-space-4); }
  .pager a { display: grid; gap: 2px; text-decoration: none; }
</style>
