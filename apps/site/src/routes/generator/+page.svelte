<script lang="ts">
  import Segmented from '#lib/components/Segmented.svelte';
  import { onDestroy, onMount } from 'svelte';
  import { extractColors, toHex, type Harmony } from '@prismora/color';
  import { decodeTheme, encodeTheme, type ThemeConfig } from '@prismora/theme';
  import { FONT_PAIRINGS } from '@prismora/tokens';
  import { EXAMPLES, type ExampleId } from '#lib/examples/index.ts';
  import ColorField from '#lib/generator/ColorField.svelte';
  import OklchSliders from '#lib/generator/OklchSliders.svelte';
  import CvdFilters from '#lib/generator/CvdFilters.svelte';
  import PaletteView from '#lib/generator/PaletteView.svelte';
  import ContrastReport from '#lib/generator/ContrastReport.svelte';
  import ExportPanel from '#lib/generator/ExportPanel.svelte';
  import PanelSheet, { closeSheet, openSheet } from '#lib/components/PanelSheet.svelte';
  import StyleControls from '#lib/components/StyleControls.svelte';
  import { icon } from '@prismora/icons';
  import { press } from '#lib/elements.ts';
  import { bookmarkPlus, link as linkIcon, palette, sparkles, undo2, x } from '#lib/site-icons.ts';
  import type { StyleColor, StyleControl } from '@prismora/theme';
  import {
    COMPONENT_DEFAULTS, DEFAULT_CONFIG, DENSITIES, FONT_STACKS, HARMONIES, MOTIONS, PIN_ROLES, PRESETS, RADII, STATUS, SURFACES,
    aiPrompt, audit, autoFix, clean, previewCss, randomize, toHexSafe, type Locks,
  } from '#lib/generator/model.ts';

  const STORE_KEY = 'pm-gen-config';
  const SAVED_KEY = 'pm-gen-saved';
  /** The themes a change replaced (Randomize, a preset, a restore), newest first, so any of them can come back. */
  const HISTORY_KEY = 'pm-gen-history';
  const HISTORY_MAX = 10;

  let config = $state<ThemeConfig>(structuredClone(DEFAULT_CONFIG));
  // Style controls (light, shadows, borders, the surface's own): each is one key of the config, left out when not set.
  type Bag = Record<string, Record<string, unknown> | undefined>;
  const styleGet = (c: StyleControl) => (config as unknown as Bag)[c.group]?.[c.key] as number | undefined;
  const styleColor = (c: StyleColor) => { const v = (config as unknown as Bag)[c.group]?.[c.key]; return typeof v === 'string' ? toHexSafe(v) : undefined; };
  const styleSet = (c: StyleControl | StyleColor, value: number | string | null) => {
    const group = { ...(config as unknown as Bag)[c.group] };
    if (value === null) delete group[c.key]; else group[c.key] = value;
    (config as unknown as Bag)[c.group] = Object.keys(group).length ? group : undefined;
  };
  const snap = $derived(clean($state.snapshot(config) as ThemeConfig));
  const css = $derived(previewCss(snap));
  const report = $derived(audit(snap));

  // Preview UI state
  let view = $state<'split' | 'light' | 'dark'>('split');
  let example = $state<ExampleId>('components');
  let previewTheme = $state('default');
  let vision = $state('none');
  /**
   * The phone's preview mode is Prismora's theme switch (one toggle button), driving the preview instead of the page:
   * its `controller` is the preview's own light or dark.
   */
  const listeners = new Set<(s: { mode: 'light' | 'dark' | 'system' }) => void>();
  const previewMode = {
    get state() { return { mode: view === 'dark' ? 'dark' as const : 'light' as const }; },
    set({ mode }: { mode: 'light' | 'dark' | 'system' }) { view = mode === 'dark' ? 'dark' : 'light'; },
    subscribe(fn: (s: { mode: 'light' | 'dark' | 'system' }) => void) { listeners.add(fn); return () => listeners.delete(fn); },
  };
  $effect(() => { const state = { mode: view === 'dark' ? 'dark' as const : 'light' as const }; for (const fn of listeners) fn(state); });
  function drivePreviewMode(el: HTMLElement) {
    void customElements.whenDefined('pm-theme-switch').then(() => { (el as HTMLElement & { controller?: unknown }).controller = previewMode; });
  }
  // A phone shows one mode at a time (its toggle in the actions row): the side-by-side view becomes light.
  $effect(() => {
    const narrow = matchMedia('(width < 40rem)');
    const fit = () => { if (narrow.matches && view === 'split') view = 'light'; };
    fit();
    narrow.addEventListener('change', fit);
    return () => narrow.removeEventListener('change', fit);
  });
  const themeNames = $derived(['default', ...Object.keys(snap.themes ?? {})]);
  const current = $derived(EXAMPLES.find((e) => e.id === example)!);
  const previewKey = $derived(`${example}|${previewTheme}|${JSON.stringify(snap.components ?? {})}`);

  let past = $state<{ at: number; config: ThemeConfig }[]>([]);
  /** What Randomize changes: everything, or one part, the rest kept. */
  const RANDOM = {
    all: { label: 'Everything', keep: { seed: false, secondary: false, style: false, type: false } },
    colours: { label: 'Only colours', keep: { seed: false, secondary: false, style: true, type: true } },
    style: { label: 'Only surface & corners', keep: { seed: true, secondary: true, style: false, type: true } },
    type: { label: 'Only typography', keep: { seed: true, secondary: true, style: true, type: false } },
  } satisfies Record<string, { label: string; keep: Locks }>;
  let saved = $state<{ name: string; config: ThemeConfig }[]>([]);
  let status = $state('');
  let exportOpen = $state(false);
  let ready = $state(false);

  /* ---------------- stylesheet + persistence ---------------- */
  let sheet: CSSStyleSheet | undefined;
  onMount(async () => {
    sheet = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    const t = new URLSearchParams(location.hash.slice(1)).get('t');
    try {
      if (t) config = { ...structuredClone(DEFAULT_CONFIG), ...(await decodeTheme(t)) };
      else {
        const s = localStorage.getItem(STORE_KEY);
        if (s) config = JSON.parse(s);
      }
    } catch {
      announce('Could not read that theme link — loaded the default theme.');
    }
    saved = JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]');
    try { past = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]').slice(0, HISTORY_MAX); } catch { /* unreadable: start afresh */ }
    ready = true;
  });
  onDestroy(() => {
    if (sheet && typeof document !== 'undefined') document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
  });

  $effect(() => {
    const text = css;
    sheet?.replaceSync(text);
  });

  $effect(() => {
    const value = JSON.stringify(past);
    if (ready) localStorage.setItem(HISTORY_KEY, value);
  });

  let persistTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const value = snap;
    if (!ready) return;
    clearTimeout(persistTimer);
    persistTimer = setTimeout(async () => {
      localStorage.setItem(STORE_KEY, JSON.stringify(value));
      // The share link in the address bar is a convenience: if compressing fails (WebKit stops a stream read while the
      // page is being left), the previous link stays and the theme is still saved above.
      const link = await encodeTheme(value).catch(() => null);
      if (link) history.replaceState(history.state, '', `#t=${link}`);
    }, 350);
  });

  function announce(msg: string) {
    status = msg;
    void import('@prismora/elements').then(({ toast }) => toast({ title: msg, tone: 'neutral', duration: 2500 }));
  }

  /* ---------------- helpers ---------------- */
  const setPath = (obj: Record<string, unknown>, key: string, v: unknown) => {
    if (v === undefined || v === '') delete obj[key];
    else obj[key] = v;
  };
  function modeSeed(mode: 'light' | 'dark', v: string | undefined) {
    config[mode] ??= {};
    setPath(config[mode] as Record<string, unknown>, 'seed', v);
  }
  function statusSeed(role: (typeof STATUS)[number], v: string | undefined) {
    config.status ??= {};
    setPath(config.status as Record<string, unknown>, role, v);
  }
  function setDefault(component: string, prop: string, v: string) {
    config.components ??= {};
    config.components[component] ??= {};
    setPath(config.components[component] as Record<string, unknown>, prop, v);
  }

  // Named themes
  let newTheme = $state('');
  const newThemeValid = $derived(/^[a-z][a-z0-9-]{1,23}$/.test(newTheme) && newTheme !== 'default' && !(newTheme in (config.themes ?? {})));
  function addTheme() {
    if (!newThemeValid) return;
    config.themes ??= {};
    config.themes[newTheme] = { seed: toHexSafe(config.seed), scheme: 'dark' };
    previewTheme = newTheme;
    newTheme = '';
  }
  function removeTheme(name: string) {
    if (!config.themes) return;
    delete config.themes[name];
    if (previewTheme === name) previewTheme = 'default';
  }

  // Pins
  let pinRole = $state<(typeof PIN_ROLES)[number]>('accent');
  let pinStep = $state(9);
  let pinColor = $state('#7c5cff');
  function addPin(key = `${pinRole}-${pinStep}`, color = pinColor) {
    config.pins ??= {};
    config.pins[key] = color;
  }

  // Image extraction
  let extracted = $state<string[]>([]);
  let applyTo = $state<'seed' | 'secondary'>('seed');
  async function fromImage(file: File | undefined) {
    if (!file || !file.type.startsWith('image/')) return;
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 128 / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bmp, 0, 0, w, h);
    const colors = extractColors(ctx.getImageData(0, 0, w, h).data, { count: 6 });
    extracted = colors.map((c) => toHex(c.color));
    if (extracted[0]) {
      config.seed = extracted[0];
      announce(`Extracted ${extracted.length} colours — seed set to ${extracted[0]}`);
    }
  }

  // Presets
  function loadPreset(c: ThemeConfig) {
    remember();
    config = structuredClone(c);
    previewTheme = 'default';
    announce(`Loaded ${c.name ?? 'preset'}`);
  }
  function savePreset() {
    const name = snap.name || 'untitled';
    saved = [{ name, config: snap }, ...saved.filter((s) => s.name !== name)].slice(0, 20);
    localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
    announce(`Saved “${name}”`);
  }
  function deletePreset(name: string) {
    saved = saved.filter((s) => s.name !== name);
    localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
  }

  async function shareUrl() {
    return `${location.origin}/generator#t=${await encodeTheme(snap)}`;
  }
  async function copyLink() {
    await navigator.clipboard.writeText(await shareUrl());
    announce('Share link copied');
  }
  async function copyPrompt() {
    await navigator.clipboard.writeText(aiPrompt(snap, await shareUrl()));
    announce('AI prompt copied');
  }
  /** Keep the theme on screen in the history before something replaces it (once: the same theme is not listed twice). */
  function remember() {
    const now = JSON.stringify(snap);
    past = [{ at: Date.now(), config: snap }, ...past.filter((h) => JSON.stringify(h.config) !== now)].slice(0, HISTORY_MAX);
  }
  function doRandom(kind: keyof typeof RANDOM = 'all') {
    remember();
    config = randomize($state.snapshot(config) as ThemeConfig, RANDOM[kind].keep);
  }
  type Past = (typeof past)[number];
  /** The entry itself, not its place: the list can change between drawing a row and its click. */
  function restore(item: Past) {
    if (!past.includes(item)) return;
    remember();
    past = past.filter((h) => h !== item && JSON.stringify(h.config) !== JSON.stringify(item.config));
    config = $state.snapshot(item.config) as ThemeConfig;
    // Closed once a theme is picked: the list reorders (the replaced theme goes on top), so it would shift under the pointer.
    document.getElementById('gen-history')?.hidePopover();
    announce('Earlier theme restored');
  }
  function saveFromHistory(item: Past) {
    const c = $state.snapshot(item.config) as ThemeConfig;
    if (!c) return;
    const name = `${c.name || 'Theme'} ${c.seed}`;
    saved = [{ name, config: c }, ...saved.filter((s) => s.name !== name)].slice(0, 20);
    localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
    announce(`Saved “${name}”`);
  }
  function doFix() {
    const { config: next, applied } = autoFix($state.snapshot(config) as ThemeConfig);
    config = next;
    announce(applied.length ? `Auto-fix: ${applied.join(', ')}` : 'Nothing to fix');
  }

  const sans = $derived(FONT_STACKS.find((f) => f.stack === config.typography?.sans)?.id ?? 'system');
  const display = $derived(FONT_STACKS.find((f) => f.stack === config.typography?.display)?.id ?? '');

  /** Phones and narrow windows: the settings open as Prismora's bottom sheet. */
  let asSheet = $state(false);
  $effect(() => {
    const mq = matchMedia('(width < 62rem)');
    const fit = () => { asSheet = mq.matches; };
    fit();
    mq.addEventListener('change', fit);
    return () => mq.removeEventListener('change', fit);
  });
</script>


<CvdFilters />

<div class="gen">
  <header class="gen-head">
    <div>
      <h1>Theme generator</h1>
      <p class="pm-text-sm pm-muted">Runs entirely in your browser. The URL is the theme: share it or import it with the CLI.</p>
    </div>
    <span class="pm-spacer"></span>
    <div class="pm-cluster">
      <pm-button-group label="Randomize" class="rand">
        <pm-button class="rand-main" variant="soft" icon-start="shuffle" label="Randomize" title="Randomize" {@attach press(() => doRandom())}><span class="wide-label">Randomize</span></pm-button>
        <pm-button variant="soft" icon icon-start="chevron-down" popovertarget="rand-menu" label="Randomize only part of the theme"></pm-button>
      </pm-button-group>
      <pm-menu id="rand-menu" label="Randomize">
        <span class="pm-menu-label">Randomize</span>
        {#each Object.entries(RANDOM) as [k, r] (k)}
          <button type="button" role="menuitem" onclick={() => doRandom(k as keyof typeof RANDOM)}>{r.label}</button>
        {/each}
      </pm-menu>
      <pm-button class="hist-btn" variant="soft" tone="neutral" icon-start="history" popovertarget="gen-history"
        label={past.length ? `History: ${past.length} earlier themes` : 'History: no earlier themes yet'}>
        <span class="wide-label">History</span>{#if past.length}<span class="pm-badge" data-size="sm">{past.length}</span>{/if}
      </pm-button>
      <pm-popover id="gen-history" class="history" placement="bottom">
        <header><strong>Earlier themes</strong></header>
        {#if past.length}
          <div class="pm-popover-body pm-list" role="list" aria-label="Earlier themes">
            {#each past as h (h.at)}
              <div class="pm-list-item" role="listitem">
                <span class="pm-list-start" aria-hidden="true"><span class="pm-color-swatch" style:--_c={toHexSafe(h.config.seed)}></span><span class="pm-color-swatch" style:--_c={toHexSafe(h.config.secondary as string | undefined, toHexSafe(h.config.seed))}></span></span>
                <span class="pm-list-body"><span class="pm-list-heading">{h.config.seed}</span><span class="pm-list-desc">{h.config.surface ?? 'flat'} · {h.config.radius ?? 'rounded'} · <pm-relative-time datetime={new Date(h.at).toISOString()}></pm-relative-time></span></span>
                <span class="pm-list-end">
                  <button type="button" class="pm-button hist-restore" data-variant="ghost" data-tone="neutral" data-size="sm" data-icon aria-label="Restore {h.config.seed}, {h.config.surface ?? 'flat'}" title="Restore" onclick={() => restore(h)}>{@html icon(undo2)}</button>
                  <button type="button" class="pm-button" data-variant="ghost" data-tone="neutral" data-size="sm" data-icon aria-label="Save {h.config.seed}" title="Save in this browser" onclick={() => saveFromHistory(h)}>{@html icon(bookmarkPlus)}</button>
                </span>
              </div>
            {/each}
          </div>
        {:else}
          <p class="pm-text-sm pm-muted">The last {HISTORY_MAX} themes you change away from (Randomize, a preset) show here, so you can go back to any of them.</p>
        {/if}
        {#if past.length}<footer><button type="button" class="pm-button" data-variant="ghost" data-tone="neutral" data-size="sm" onclick={() => (past = [])}>Clear history</button></footer>{/if}
      </pm-popover>
      <pm-button class="wide-only" variant="soft" tone="neutral" {@attach press(copyLink)}>Copy link</pm-button>
      <pm-button class="wide-only" variant="soft" tone="neutral" {@attach press(copyPrompt)}>Copy AI prompt</pm-button>
      <!-- A phone: both copies behind one Share button, so the actions fit one row. -->
      <pm-button class="narrow-only" variant="soft" tone="neutral" icon icon-start="share-2" popovertarget="share-menu" label="Share: copy the link or an AI prompt"></pm-button>
      <pm-menu id="share-menu" label="Share">
        <button type="button" role="menuitem" onclick={copyLink}>{@html icon(linkIcon)} Copy link</button>
        <button type="button" role="menuitem" onclick={copyPrompt}>{@html icon(sparkles)} Copy AI prompt</button>
      </pm-menu>
      <!-- A phone: the preview's colour mode is this one button (the preview row keeps only its two choices). -->
      <pm-theme-switch class="narrow-only" variant="toggle" label="Preview colour mode" {@attach drivePreviewMode}></pm-theme-switch>
      <span class="pm-spacer narrow-only"></span>
      <pm-button commandfor="export-dlg" command="--open">Export</pm-button>
    </div>
  </header>

  <div class="gen-body">
    <!-- ======================= CONTROLS ======================= -->
    <!-- Phones: the preview comes first and the settings open as a bottom sheet from this button. -->
    <pm-fab class="gen-open" label="Customise theme" extended {@attach press(() => openSheet('gen-controls'))}>{@html icon(palette).replace('<svg', '<svg slot="icon"')}</pm-fab>
    <!-- Prismora's accordion (class="pm-accordion"); on phones in Prismora's bottom sheet. -->
    <PanelSheet id="gen-controls" title="Theme settings" sheet={asSheet}>
    <aside id={asSheet ? undefined : 'gen-controls'} class="controls pm-accordion" aria-label="Theme settings">
      <details class="pm-accordion-item" open>
        <summary>Colour</summary>
        <div class="sec">
          <div class="pm-field"><label for="g-name">Theme name</label><input id="g-name" class="pm-input" data-size="sm" bind:value={config.name} /></div>
          <ColorField label="Seed (brand colour)" value={toHexSafe(config.seed)} onchange={(v) => v && (config.seed = v)} />
          <OklchSliders value={toHexSafe(config.seed)} onchange={(v) => (config.seed = v)} />
          <div class="pm-field">
            <label for="g-harmony">Harmony (secondary hue)</label>
            <select id="g-harmony" class="pm-select" data-size="sm" value={config.harmony ?? 'analogous'} onchange={(e) => (config.harmony = e.currentTarget.value as Harmony)}>
              {#each HARMONIES as h}<option value={h}>{h}</option>{/each}
            </select>
          </div>
          <ColorField label="Secondary override" value={config.secondary as string | undefined} clearable placeholder="from harmony"
            onchange={(v) => setPath(config as unknown as Record<string, unknown>, 'secondary', v)} />
          <div class="pm-field">
            <label for="g-nc">Neutral tint <output class="pm-muted">{(config.neutralChroma ?? 0.012).toFixed(3)}</output></label>
            <input id="g-nc" type="range" class="pm-slider" min="0" max="0.04" step="0.001" value={config.neutralChroma ?? 0.012} style="--pm-value: {((config.neutralChroma ?? 0.012) / 0.04) * 100}%" oninput={(e) => (config.neutralChroma = +e.currentTarget.value)} />
          </div>
          <label class="pm-check-label pm-text-sm"><input type="checkbox" switch role="switch" class="pm-switch" checked={config.contrast === 'more'} onchange={(e) => (config.contrast = e.currentTarget.checked ? 'more' : 'normal')} /> High contrast (AAA targets)</label>
        </div>
      </details>

      <details class="pm-accordion-item">
        <summary>From an image</summary>
        <div class="sec">
          <!-- Prismora's file upload: drop or browse. The picture is read here and let go (no list of files). -->
          <pm-file-upload label="Image" hide-label accept="image/*" hint="Processed locally; never uploaded."
            onpm-change={(e: Event) => { const up = e.currentTarget as HTMLElement & { files: File[] }; const [file] = up.files; if (file) { void fromImage(file); up.files = []; } }}>Drop a logo or photo, or browse</pm-file-upload>
          {#if extracted.length}
            <div class="pm-cluster pm-text-sm">
              Apply to
              <label class="pm-check-label"><input type="radio" class="pm-radio" name="apply" checked={applyTo === 'seed'} onchange={() => (applyTo = 'seed')} /> seed</label>
              <label class="pm-check-label"><input type="radio" class="pm-radio" name="apply" checked={applyTo === 'secondary'} onchange={() => (applyTo = 'secondary')} /> secondary</label>
            </div>
            <div class="pm-color-swatches">
              {#each extracted as hex}
                <button type="button" class="pm-color-swatch" style:--_c={hex} aria-label="Use {hex} as {applyTo}" title={hex}
                  onclick={() => (applyTo === 'seed' ? (config.seed = hex) : (config.secondary = hex))}></button>
              {/each}
            </div>
          {/if}
        </div>
      </details>

      <details class="pm-accordion-item">
        <summary>Light &amp; dark</summary>
        <div class="sec">
          <p class="pm-text-xs pm-muted">Optional: use a different seed per mode (e.g. a brighter brand colour in dark mode).</p>
          <ColorField label="Light-mode seed" value={config.light?.seed as string | undefined} clearable placeholder="same as seed" onchange={(v) => modeSeed('light', v)} />
          <ColorField label="Dark-mode seed" value={config.dark?.seed as string | undefined} clearable placeholder="same as seed" onchange={(v) => modeSeed('dark', v)} />
        </div>
      </details>

      <details class="pm-accordion-item">
        <summary>Status colours</summary>
        <div class="sec">
          {#each STATUS as role}
            <ColorField label={role} value={config.status?.[role] as string | undefined} clearable placeholder="harmonized default" onchange={(v) => statusSeed(role, v)} />
          {/each}
        </div>
      </details>

      <details class="pm-accordion-item">
        <summary>Named themes <span class="pm-badge" data-size="md" data-tone="neutral">{Object.keys(config.themes ?? {}).length}</span></summary>
        <div class="sec">
          <p class="pm-text-xs pm-muted">Extra themes switched with <code>data-theme="name"</code>. They inherit everything you don't override.</p>
          {#each Object.entries(config.themes ?? {}) as [name, t] (name)}
            <div class="pm-card named">
              <div class="pm-cluster"><b>{name}</b><span class="pm-spacer"></span>
                <button type="button" class="pm-button" data-size="xs" data-variant="ghost" onclick={() => (previewTheme = name)}>Preview</button>
                <button type="button" class="pm-button" data-size="xs" data-variant="ghost" data-tone="danger" onclick={() => removeTheme(name)}>Remove</button>
              </div>
              <ColorField label="Seed" value={toHexSafe(t.seed ?? config.seed)} onchange={(v) => v && (t.seed = v)} />
              <div class="two">
                <div class="pm-field"><label for="nt-s-{name}">Scheme</label>
                  <select id="nt-s-{name}" class="pm-select" data-size="sm" value={t.scheme ?? 'both'} onchange={(e) => (t.scheme = e.currentTarget.value as 'both' | 'light' | 'dark')}>
                    <option value="both">follows mode</option><option value="light">always light</option><option value="dark">always dark</option>
                  </select></div>
                <div class="pm-field"><label for="nt-f-{name}">Surface</label>
                  <select id="nt-f-{name}" class="pm-select" data-size="sm" value={t.surface ?? ''} onchange={(e) => setPath(t as Record<string, unknown>, 'surface', e.currentTarget.value)}>
                    <option value="">inherit</option>{#each SURFACES as s}<option value={s}>{s}</option>{/each}
                  </select></div>
              </div>
            </div>
          {/each}
          <form class="pm-cluster" data-nowrap onsubmit={(e) => { e.preventDefault(); addTheme(); }}>
            <input class="pm-input" data-size="sm" placeholder="e.g. midnight" aria-label="New theme name" bind:value={newTheme} />
            <button class="pm-button" data-size="sm" disabled={!newThemeValid}>Add</button>
          </form>
        </div>
      </details>

      <details class="pm-accordion-item">
        <summary>Pinned steps <span class="pm-badge" data-size="md" data-tone="neutral">{Object.keys(config.pins ?? {}).length}</span></summary>
        <div class="sec">
          <p class="pm-text-xs pm-muted">Force an exact colour for one scale step (Alt-click a swatch in the palette to pin it). The contrast report checks pins.</p>
          {#each Object.entries(config.pins ?? {}) as [key, c] (key)}
            <div class="pm-cluster" data-nowrap>
              <span class="pm-color-swatch dot" style:--_c={toHexSafe(c)}></span><code class="pm-text-sm">{key}</code><span class="pm-text-xs pm-muted">{toHexSafe(c)}</span>
              <span class="pm-spacer"></span>
              <button type="button" class="pm-button" data-size="xs" data-variant="ghost" data-tone="danger" onclick={() => config.pins && delete config.pins[key]}>Remove</button>
            </div>
          {/each}
          <div class="two">
            <div class="pm-field"><label for="pin-role">Role</label><select id="pin-role" class="pm-select" data-size="sm" bind:value={pinRole}>{#each PIN_ROLES as r}<option value={r}>{r}</option>{/each}</select></div>
            <div class="pm-field"><label for="pin-step">Step</label><select id="pin-step" class="pm-select" data-size="sm" bind:value={pinStep}>{#each Array.from({ length: 12 }, (_, i) => i + 1) as n}<option value={n}>{n}</option>{/each}</select></div>
          </div>
          <ColorField label="Colour" value={pinColor} onchange={(v) => v && (pinColor = v)} />
          <button type="button" class="pm-button" data-size="sm" data-variant="soft" onclick={() => addPin()}>Pin {pinRole}-{pinStep}</button>
        </div>
      </details>

      <details class="pm-accordion-item" open>
        <summary>Style</summary>
        <div class="sec">
          <div class="pm-field"><span class="pm-label" aria-hidden="true">Surface</span>
            <Segmented value={config.surface ?? ''} onchange={(v: string) => (config.surface = v as typeof config.surface)} options={SURFACES.map((v) => ({ value: v, label: v[0]!.toUpperCase() + v.slice(1) }))} name="g-surface" label="Surface" />
          </div>
          <div class="pm-field"><span class="pm-label" aria-hidden="true">Radius</span>
            <Segmented value={config.radius ?? ''} onchange={(v: string) => (config.radius = v as typeof config.radius)} options={RADII.map((v) => ({ value: v, label: v[0]!.toUpperCase() + v.slice(1) }))} name="g-radius" label="Radius" />
          </div>
          <div class="pm-field"><span class="pm-label" aria-hidden="true">Density</span>
            <Segmented value={config.density ?? ''} onchange={(v: string) => (config.density = v as typeof config.density)} options={DENSITIES.map((v) => ({ value: v, label: v[0]!.toUpperCase() + v.slice(1) }))} name="g-density" label="Density" />
          </div>
          <div class="pm-field"><span class="pm-label" aria-hidden="true">Motion</span>
            <Segmented value={config.motion ?? ''} onchange={(v: string) => (config.motion = v as typeof config.motion)} options={MOTIONS.map((v) => ({ value: v, label: v[0]!.toUpperCase() + v.slice(1) }))} name="g-motion" label="Motion" />
          </div>
          <StyleControls id="g" surface={config.surface ?? 'flat'} get={styleGet} set={styleSet} getColor={styleColor} setColor={styleSet} />
        </div>
      </details>

      <details class="pm-accordion-item">
        <summary>Typography</summary>
        <div class="sec">
          <div class="pm-field"><label for="g-font">Font pairing</label>
            <select id="g-font" class="pm-select" data-size="sm" value={config.typography?.font ?? ''}
              onchange={(e) => { const v = e.currentTarget.value; const t = { ...config.typography }; if (v) { t.font = v; delete t.sans; delete t.display; } else delete t.font; config.typography = t; }}>
              <option value="">Custom (system fonts below)</option>
              {#each Object.entries(FONT_PAIRINGS) as [id, p]}<option value={id}>{p.label} — {p.description}</option>{/each}
            </select>
            {#if config.typography?.font && config.typography.font !== 'system'}
              <span class="pm-hint">Load it in your app: <code>import '@prismora/fonts/pairing-{config.typography.font}'</code></span>
            {/if}
          </div>
          {#if !config.typography?.font}
          <div class="pm-field"><label for="g-sans">Body font</label>
            <select id="g-sans" class="pm-select" data-size="sm" value={sans} onchange={(e) => { config.typography = { ...config.typography, sans: FONT_STACKS.find((f) => f.id === e.currentTarget.value)!.stack }; }}>
              {#each FONT_STACKS as f}<option value={f.id}>{f.label}</option>{/each}
            </select></div>
          <div class="pm-field"><label for="g-display">Display font</label>
            <select id="g-display" class="pm-select" data-size="sm" value={display} onchange={(e) => { const f = FONT_STACKS.find((x) => x.id === e.currentTarget.value); const t = { ...config.typography }; if (f) t.display = f.stack; else delete t.display; config.typography = t; }}>
              <option value="">same as body</option>
              {#each FONT_STACKS as f}<option value={f.id}>{f.label}</option>{/each}
            </select></div>
          {/if}
          <div class="pm-field"><label for="g-scale">Type scale <output class="pm-muted">{config.typography?.scale ?? 1.2}</output></label>
            <input id="g-scale" type="range" class="pm-slider" min="1.067" max="1.5" step="0.001" list="g-ratios" value={config.typography?.scale ?? 1.2} style="--pm-value: {(((config.typography?.scale ?? 1.2) - 1.067) / (1.5 - 1.067)) * 100}%"
              oninput={(e) => (config.typography = { ...config.typography, scale: +(+e.currentTarget.value).toFixed(3) })} />
            <datalist id="g-ratios"><option value="1.125"></option><option value="1.2"></option><option value="1.25"></option><option value="1.333"></option><option value="1.5"></option></datalist>
          </div>
        </div>
      </details>

      <details class="pm-accordion-item">
        <summary>Component defaults</summary>
        <div class="sec">
          <p class="pm-text-xs pm-muted">Default props for every instance; explicit attributes still win.</p>
          {#each COMPONENT_DEFAULTS as d}
            <div class="pm-field"><label for="cd-{d.component}-{d.prop}">{d.component} · {d.prop}</label>
              <select id="cd-{d.component}-{d.prop}" class="pm-select" data-size="sm" value={config.components?.[d.component]?.[d.prop] ?? ''} onchange={(e) => setDefault(d.component, d.prop, e.currentTarget.value)}>
                <option value="">default</option>{#each d.values as v}<option value={v}>{v}</option>{/each}
              </select></div>
          {/each}
        </div>
      </details>

      <details class="pm-accordion-item">
        <summary>Presets</summary>
        <div class="sec">
          <div class="presets">
            {#each PRESETS as p}
              <button type="button" class="pm-card preset" data-size="sm" data-interactive onclick={() => loadPreset(p.config)}>
                <span class="dots"><i style="background: {toHexSafe(p.config.seed)}"></i><i style="background: {toHexSafe(p.config.secondary as string | undefined, toHexSafe(p.config.seed))}"></i></span>
                {p.name}<span class="pm-text-xs pm-muted">{p.config.surface}</span>
              </button>
            {/each}
          </div>
          <div class="pm-cluster"><b class="pm-text-sm">Saved in this browser</b><span class="pm-spacer"></span><button type="button" class="pm-button" data-size="xs" data-variant="soft" onclick={savePreset}>Save current</button></div>
          {#each saved as s (s.name)}
            <div class="pm-cluster" data-nowrap>
              <button type="button" class="pm-button" data-size="xs" data-variant="ghost" data-tone="neutral" onclick={() => loadPreset(s.config)}><span class="pm-color-swatch dot" style:--_c={toHexSafe(s.config.seed)}></span>{s.name}</button>
              <span class="pm-spacer"></span>
              <button type="button" class="pm-button" data-size="xs" data-variant="ghost" data-tone="danger" data-icon aria-label="Delete {s.name}" onclick={() => deletePreset(s.name)}>{@html icon(x)}</button>
            </div>
          {:else}
            <p class="pm-text-xs pm-muted">Nothing saved yet.</p>
          {/each}
          <button type="button" class="pm-button" data-size="xs" data-variant="ghost" data-tone="neutral" onclick={() => loadPreset(DEFAULT_CONFIG)}>Reset to default</button>
        </div>
      </details>
    </aside>
      {#snippet actions()}<button type="button" class="pm-button" data-variant="soft" onclick={() => closeSheet('gen-controls')}>Done</button>{/snippet}
    </PanelSheet>

    <!-- ======================= PREVIEW ======================= -->
    <section class="main" aria-label="Preview">
      <div class="pm-toolbar gen-toolbar" role="toolbar" aria-label="Preview">
        <div class="wide-only"><Segmented bind:value={view} options={[{ value: 'split', label: 'Light + dark' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} name="g-view" label="Preview mode" /></div>
        <pm-select class="pick" label="Preview screen" hide-label size="sm" value={example} onpm-change={(e: CustomEvent<{ value: string }>) => (example = e.detail.value as typeof example)}>
          {#each EXAMPLES as e}<option value={e.id}>{e.label}</option>{/each}
        </pm-select>
        {#if themeNames.length > 1}
          <pm-select class="pick" label="Preview theme" hide-label size="sm" value={previewTheme} onpm-change={(e: CustomEvent<{ value: string }>) => (previewTheme = e.detail.value)}>
            {#each themeNames as t}<option value={t}>{t}</option>{/each}
          </pm-select>
        {/if}
        <span class="pm-spacer"></span>
        <pm-select class="pick" label="Vision" hide-label size="sm" title="Vision" value={vision} onpm-change={(e: CustomEvent<{ value: string }>) => (vision = e.detail.value as typeof vision)}>
          <option value="none">Typical vision</option><option value="protanopia">Protanopia</option><option value="deuteranopia">Deuteranopia</option>
          <option value="tritanopia">Tritanopia</option><option value="achromatopsia">Achromatopsia</option>
        </pm-select>
      </div>

      <div class="gen-scope panes" class:split={view === 'split'} style={vision === 'none' ? '' : `filter: url(#cvd-${vision})`}>
        {#each view === 'split' ? ['light', 'dark'] : [view] as mode (mode)}
          <div class="pane" data-mode={mode} data-theme={previewTheme === 'default' ? undefined : previewTheme}>
            <span class="pm-eyebrow pane-label">{mode}{previewTheme !== 'default' ? ` · ${previewTheme}` : ''}</span>
            {#key previewKey}
              <current.component uid="g{mode}" />
            {/key}
          </div>
        {/each}
      </div>

      <div class="below">
        <section class="pm-stack" style="--pm-gap: var(--pm-space-3)">
          <h2 class="pm-text-lg">Palette</h2>
          <div class="pals">
            <PaletteView config={snap} mode="light" theme={previewTheme} onpin={(k, hex) => addPin(k, hex)} />
            <PaletteView config={snap} mode="dark" theme={previewTheme} onpin={(k, hex) => addPin(k, hex)} />
          </div>
        </section>
        <section class="pm-stack" style="--pm-gap: var(--pm-space-3)">
          <h2 class="pm-text-lg">Contrast report</h2>
          <ContrastReport {report} config={snap} onfix={doFix} />
        </section>
      </div>
    </section>
  </div>
</div>

<pm-dialog id="export-dlg" heading="Export theme" description="Every format is generated from the same config." size="lg"
  onpm-open={() => (exportOpen = true)} onpm-close={() => (exportOpen = false)}>
  {#if exportOpen}<ExportPanel config={snap} />{/if}
</pm-dialog>

<p class="pm-visually-hidden" aria-live="polite">{status}</p>

<style>
  /* One column that never grows past the screen: what is too wide wraps or shrinks inside it. */
  .gen { padding: var(--pm-space-6) clamp(1rem, 2.5vw, 2rem) var(--pm-space-10); display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--pm-space-5); }
  .gen-head > div:first-child { min-inline-size: 0; }
  .gen-head { display: flex; flex-wrap: wrap; gap: var(--pm-space-4); align-items: end; }
  .gen-head h1 { font-size: var(--pm-font-size-3xl); letter-spacing: -0.02em; }
  .narrow-only { display: none; }
  /* A phone: one row of actions (History and Share as icons) above the preview. */
  @media (width < 40rem) {
    /* Randomize takes the room left and shortens its label; History and Share are icons; Export keeps its size.
       A grid, so a count on History or a theme with bigger buttons cannot push the row past the screen. */
    .gen-head > .pm-cluster { inline-size: 100%; flex-wrap: nowrap; }
    .wide-only { display: none; }
    .narrow-only { display: inline-flex; }
    /* Randomize and History keep their names (aria-label) without the word: icon buttons. */
    .hist-btn .wide-label, .rand-main .wide-label { display: none; }
    .rand-main::part(base) { padding-inline: 0; inline-size: var(--pm-control-height-md); }
    /* The preview row: only its two choices (screen and vision), side by side. */
    .gen-toolbar { display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); }
    .gen-toolbar > .pm-spacer { display: none; }
    .gen-toolbar > .pick { min-inline-size: 0; }
  }
  .history { inline-size: min(24rem, 100vw - 2 * var(--pm-space-2)); }
  .history .pm-list-heading { font-family: var(--pm-font-mono); }
  .hist-btn .pm-badge { margin-inline-start: var(--pm-space-0-5); }
  /* Wide: the settings are a column from the top of the page, beside the title and the preview, so the whole
     column fits the window from the start and while it sticks (below the title it would end under the bottom edge). */
  @media (width >= 62rem) {
    .gen { grid-template-columns: 21rem minmax(0, 1fr); column-gap: var(--pm-space-6); align-items: start; }
    .gen-head { grid-column: 2; }
    .gen-body { display: contents; }
    .controls { grid-column: 1; grid-row: 1 / span 2; }
    .main { grid-column: 2; grid-row: 2; }
  }
  @media (width >= 62rem) { .gen-open { display: none; } }
  @media (width < 62rem) { .gen { padding-block-end: var(--pm-space-16); } }

  /* Beside the preview it stays in view and scrolls on its own. */
  /* It sticks where it starts (under the site header, after the page's top padding) and ends that far above the bottom. */
  @media (width >= 62rem) { .controls { position: sticky; inset-block-start: calc(var(--site-header) + var(--pm-space-6)); max-block-size: calc(100dvh - var(--site-header) - 2 * var(--pm-space-6)); overflow: auto; scrollbar-width: thin; } }
  /* A choice of five in a narrow column: a grid of equal buttons, not a pill that wraps one word to a second line. */
  .controls :global(pm-segmented) { display: block; }
  .controls :global(pm-segmented)::part(base) { box-sizing: border-box; inline-size: 100%; display: grid; grid-template-columns: repeat(auto-fit, minmax(5.25rem, 1fr)); border-radius: var(--pm-radius-lg); }
  .controls :global(pm-segment) { justify-content: center; }
  .sec { display: grid; gap: var(--pm-space-3); padding: 0 var(--pm-space-4) var(--pm-space-4); }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: var(--pm-space-2); }
  .named { display: grid; gap: var(--pm-space-2); padding: var(--pm-space-3); }


  /* A colour beside a name: a swatch the size of the text. */
  .dot { inline-size: 1em; block-size: 1em; border-radius: var(--pm-radius-full); cursor: default; }
  [data-nowrap] { flex-wrap: nowrap; }
  .presets { display: grid; grid-template-columns: 1fr 1fr; gap: var(--pm-space-1-5); }
  .preset { display: grid; justify-items: start; gap: 2px; color: inherit; font: inherit; font-size: var(--pm-font-size-sm); font-weight: 600; text-align: start; }

  .main { display: grid; gap: var(--pm-space-4); min-inline-size: 0; }
  .gen-toolbar > .pick { inline-size: auto; }

  .panes { display: grid; gap: var(--pm-space-3); border-radius: var(--pm-radius-xl); }
  .panes.split { grid-template-columns: 1fr 1fr; }
  @media (width < 90rem) { .panes.split { grid-template-columns: minmax(0, 1fr); } }
  .pane {
    position: relative; padding: clamp(1rem, 2.5vw, 2rem); padding-block-start: 2.5rem; border-radius: var(--pm-radius-xl);
    border: var(--pm-border-width, 1px) solid var(--pm-sf-border); color: var(--pm-color-fg); font-family: var(--pm-font-sans); font-size: var(--pm-font-size-md);
    background:
      radial-gradient(circle at 8% 0%, color-mix(in oklab, var(--pm-accent-6) 55%, transparent), transparent 38%),
      radial-gradient(circle at 100% 100%, color-mix(in oklab, var(--pm-secondary-6) 55%, transparent), transparent 42%),
      var(--pm-sf-page);
    min-inline-size: 0;
  }
  .pane :global(:is(h1, h2, h3)) { font-family: var(--pm-font-display, var(--pm-font-sans)); }
  .pane-label { position: absolute; inset-block-start: var(--pm-space-3); inset-inline-start: var(--pm-space-4); color: var(--pm-color-fg-muted); }

  .below { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(26rem, 100%), 1fr)); gap: var(--pm-space-6); align-items: start; margin-block-start: var(--pm-space-4); }
  .pals { display: grid; gap: var(--pm-space-2); }
</style>
