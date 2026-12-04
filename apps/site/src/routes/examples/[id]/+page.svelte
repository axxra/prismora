<script lang="ts">
  import Code from '$lib/components/Code.svelte';
  import TemplatePreview, { type PreviewOptions } from '$lib/components/TemplatePreview.svelte';
  import Segmented from '$lib/components/Segmented.svelte';
  import { FRAMEWORKS, snippet, pascalName, catalogEntry, type Framework } from '@prismora/elements/catalog';
  import { THEME_NAMES } from '$lib/themes';

  let { data } = $props();
  const p = $derived(data.pattern);

  const FW_LABEL: Record<Framework, string> = { html: 'HTML', react: 'React', vue: 'Vue', svelte: 'Svelte', solid: 'Solid', angular: 'Angular' };
  /** Real device sizes; the frame is scaled down to fit the stage, never clipped. */
  const DEVICES = [
    { value: 'desktop', label: 'Desktop', width: 0, height: 0 },
    { value: 'tablet', label: 'Tablet', width: 820, height: 1180 },
    { value: 'phone', label: 'Phone', width: 390, height: 844 },
  ] as const;
  type Device = (typeof DEVICES)[number]['value'];
  const DEFAULTS: PreviewOptions = { mode: 'light', theme: 'default', surface: '', radius: '', density: '', mobile: 'native', state: 'ready' };

  let device = $state<Device>('desktop');
  let options = $state<PreviewOptions>({ ...DEFAULTS });
  let fw = $state<Framework>('html');
  const size = $derived(DEVICES.find((d) => d.value === device)!);

  // The preview starts in the site's own mode and follows it until a mode is picked here.
  let modePicked = false;
  const siteMode = () => (document.documentElement.dataset.mode as 'light' | 'dark' | undefined) ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  $effect(() => {
    const follow = () => { if (!modePicked) options.mode = siteMode(); };
    follow();
    const seen = new MutationObserver(follow);
    seen.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });
    const mq = matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', follow);
    return () => { seen.disconnect(); mq.removeEventListener('change', follow); };
  });
  const changed = $derived((['theme', 'surface', 'radius', 'density'] as const).filter((k) => options[k] !== DEFAULTS[k]).length);
  function reset() { modePicked = false; options = { ...DEFAULTS, mode: siteMode(), mobile: options.mobile, state: options.state }; }

  // Phone and tablet frames keep their real size and scale to fit the stage.
  let stage: HTMLElement | undefined = $state();
  let stageSize = $state({ w: 1200, h: 760 });
  $effect(() => {
    if (!stage) return;
    const ro = new ResizeObserver(([e]) => { stageSize = { w: e!.contentRect.width, h: e!.contentRect.height }; });
    ro.observe(stage);
    return () => ro.disconnect();
  });
  const BEZEL = 12;
  const STATUS = 30;
  const scale = $derived(size.width ? Math.min(1, (stageSize.h - 8) / (size.height + BEZEL * 2), (stageSize.w - 8) / (size.width + BEZEL * 2)) : 1);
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
  const query = $derived(new URLSearchParams(Object.entries(options).filter(([, v]) => v) as [string, string][]).toString());

  /** Components used, linked to their docs (child elements link to their parent's page). */
  const used = $derived([...new Set([...p.html.matchAll(/<(pm-[a-z-]+)/g)].map((m) => m[1]!))]
    .map((tag) => ({ tag, page: catalogEntry(tag)?.childOf ?? tag }))
    .filter((u, i, all) => all.findIndex((x) => x.page === u.page) === i)
    .sort((a, b) => a.page.localeCompare(b.page)));

  const CONTROLS = [
    { key: 'theme', label: 'Theme', opts: THEME_NAMES },
    { key: 'surface', label: 'Surface', opts: ['', 'flat', 'outline', 'gradient', 'glass', 'neumorphic'] },
    { key: 'radius', label: 'Corners', opts: ['', 'none', 'sharp', 'rounded', 'soft', 'pill'] },
    { key: 'density', label: 'Density', opts: ['', 'compact', 'comfortable', 'spacious'] },
  ] as const;
  const title = (v: string) => (v ? v[0]!.toUpperCase() + v.slice(1) : 'Theme default');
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
    <div class="toolbar">
      <div class="devices"><Segmented name="device" label="Device" bind:value={device} options={DEVICES} /></div>
      <!-- Native app layouts are for touch devices: the choice shows with the Phone and Tablet previews. -->
      <div class="layout-mode" data-device={device}>
        <Segmented name="mobile" label="Layout" bind:value={options.mobile} options={[
          { value: 'native', label: 'Native app', title: 'Tab bar or rail, back button, bottom sheets, pinned actions and swipe gestures' },
          { value: 'web', label: 'Responsive web', title: 'Menu drawer or icon sidebar, breadcrumbs and centred dialogs' },
        ]} />
      </div>
      {#if p.states?.length}
        <Segmented name="state" label="State" value={options.state ?? 'ready'} onchange={(value: string) => (options.state = value as PreviewOptions['state'])} options={[{ value: 'ready', label: 'Ready' }, ...p.states.map((s) => ({ value: s, label: s[0]!.toUpperCase() + s.slice(1) }))]} />
      {/if}
      <span class="pm-spacer"></span>
      <Segmented name="mode" label="Colour mode" bind:value={options.mode} onchange={() => (modePicked = true)} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
      <button type="button" class="pm-button" data-variant="outline" data-tone="neutral" data-size="sm" popovertarget="appearance" id="appearance-btn">
        <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h10M18 18h2"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="18" r="2"/></svg>
        Appearance{#if changed}<span class="pm-badge" data-variant="solid" data-size="md">{changed}</span>{/if}
      </button>
      <pm-popover id="appearance" class="appearance">
        <div class="pm-stack" style="--pm-gap: var(--pm-space-3)">
          {#each CONTROLS as c}
            <div class="pm-field">
              <label class="pm-label" for="tp-{c.key}">{c.label}</label>
              <select id="tp-{c.key}" class="pm-select" data-size="sm" value={options[c.key]} onchange={(e) => ((options as unknown as Record<string, string>)[c.key] = e.currentTarget.value)}>
                {#each c.opts as o}<option value={o}>{title(o)}</option>{/each}
              </select>
            </div>
          {/each}
          <button type="button" class="pm-button" data-variant="ghost" data-tone="neutral" data-size="sm" onclick={reset} disabled={!changed}>Reset</button>
        </div>
      </pm-popover>
      <a class="pm-button" data-variant="outline" data-tone="neutral" data-size="sm" href="/examples/{p.id}/preview?{query}" target="_blank" rel="noopener">
        <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>
        Full screen
      </a>
    </div>
    <div class="stage" bind:this={stage} data-device={device}>
      {#key p.id}
        {#if size.width}
          <div class="fit" style:inline-size="{(size.width + BEZEL * 2) * scale}px" style:block-size="{(size.height + BEZEL * 2) * scale}px">
            <div class="device" data-device={device} style:inline-size="{size.width + BEZEL * 2}px" style:block-size="{size.height + BEZEL * 2}px" style:scale={scale}>
              <div class="screen" data-mode={options.mode} data-theme={options.theme}>
                <div class="status" aria-hidden="true"><span>9:41</span><span class="island"></span><span class="sys"><i></i><i></i><i></i></span></div>
                <div class="view" style:block-size="{size.height - STATUS}px"><TemplatePreview id={p.id} title="{p.title} preview" {options} /></div>
                <span class="home" aria-hidden="true"></span>
              </div>
            </div>
          </div>
        {:else}
          <div class="browser"><TemplatePreview id={p.id} title="{p.title} preview" {options} /></div>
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
  .toolbar { display: flex; flex-wrap: wrap; gap: var(--pm-space-2) var(--pm-space-3); align-items: center; }
  .toolbar .pm-button { gap: .45em; }
  .appearance { inline-size: min(100vw - 2rem, 16rem); padding: var(--pm-space-4); }
  /* The stage: a quiet backdrop that fills the viewport height, so the page (not the preview) scrolls. */
  .stage {
    display: grid; place-items: center; overflow: hidden;
    block-size: clamp(30rem, 100dvh - 20rem, 64rem);
    border: 1px solid var(--pm-color-border); border-radius: var(--pm-radius-xl);
    background-color: var(--pm-color-bg-subtle);
    background-image: radial-gradient(circle at 1px 1px, color-mix(in oklab, var(--pm-color-fg) 12%, transparent) 1px, transparent 0);
    background-size: 20px 20px;
  }
  .stage[data-device='desktop'] { display: block; background: none; }
  .browser { inline-size: 100%; block-size: 100%; }
  .fit { position: relative; flex: none; }
  .device {
    position: absolute; inset: 0 auto auto 0; transform-origin: 0 0; box-sizing: border-box; padding: 12px;
    border-radius: 3.4rem; background: #101014; box-shadow: 0 0 0 1px #2a2a33, 0 0 0 3px #050507, var(--pm-elevation-5, 0 30px 60px rgb(0 0 0 / .35));
  }
  .device[data-device='tablet'] { border-radius: 2rem; }
  .screen { position: relative; block-size: 100%; overflow: hidden; border-radius: 2.7rem; background: var(--pm-color-bg-canvas); color: var(--pm-color-fg); }
  .device[data-device='tablet'] .screen { border-radius: 1.3rem; }
  .status { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; block-size: 30px; padding-inline: 1.9rem; font-size: 13px; font-weight: 600; }
  .island { inline-size: 5.4rem; block-size: 1.15rem; border-radius: 1rem; background: #050507; }
  .device[data-device='tablet'] .island { inline-size: .45rem; block-size: .45rem; }
  .sys { display: flex; justify-content: end; align-items: end; gap: 2px; }
  .sys i { inline-size: 3px; border-radius: 1px; background: currentColor; }
  .sys i:nth-child(1) { block-size: 5px; } .sys i:nth-child(2) { block-size: 8px; } .sys i:nth-child(3) { block-size: 11px; }
  .home { position: absolute; inset: auto 0 6px 0; margin-inline: auto; inline-size: 34%; block-size: 4px; border-radius: 4px; background: color-mix(in oklab, var(--pm-color-fg) 45%, transparent); pointer-events: none; }
  .device[data-device='tablet'] .home { inline-size: 18%; }
  .hint { margin: 0; }
  .hint-link { padding: 0; border: 0; background: none; color: var(--pm-color-accent-text); font: inherit; text-decoration: underline; cursor: pointer; }
  .layout-mode[data-device='desktop'] { display: none; }
  /* Narrow screens are already a phone or tablet: no device switch, the preview uses the real width. */
  @media (width < 52rem) {
    .layout-mode[data-device='desktop'] { display: block; }
    .devices, .hint { display: none; }
    .stage { block-size: clamp(28rem, 100dvh - 12rem, 48rem); }
  }
  .fw-tabs { display: flex; flex-wrap: wrap; gap: 2px; padding: 3px; border-radius: var(--pm-radius-md); background: var(--pm-color-bg-muted); inline-size: fit-content; max-inline-size: 100%; }
  .fw-tab { position: relative; padding: .3rem .75rem; border-radius: var(--pm-radius-sm); font-size: var(--pm-font-size-sm); cursor: pointer; color: var(--pm-color-fg-muted); }
  .fw-tab.file { font-family: var(--pm-font-mono); font-size: var(--pm-font-size-xs); }
  .fw-tab input { position: absolute; opacity: 0; inset: 0; cursor: pointer; margin: 0; }
  .fw-tab:has(:checked) { background: var(--pm-color-bg-surface); color: var(--pm-color-fg); box-shadow: var(--pm-elevation-1); }
  .fw-tab:has(:focus-visible) { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
  .tip :global(pre) { white-space: pre-wrap; overflow-wrap: anywhere; }
  .chips { display: flex; flex-wrap: wrap; gap: var(--pm-space-2); padding: 0; margin: 0; list-style: none; }
  .chips a { text-decoration: none; }
  .pager { display: grid; grid-template-columns: 1fr 1fr; gap: var(--pm-space-4); border-block-start: 1px solid var(--pm-color-border); padding-block-start: var(--pm-space-4); }
  .pager a { display: grid; gap: 2px; text-decoration: none; }
</style>
