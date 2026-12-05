<script lang="ts">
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
  import StyleControls from '#lib/components/StyleControls.svelte';
  import { icon } from '@prismora/icons';
  import { bookmarkPlus, chevronDown, history as historyIcon, shuffle, undo2, x } from '#lib/site-icons.ts';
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
      history.replaceState(history.state, '', `#t=${await encodeTheme(value)}`);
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
  let dragging = $state(false);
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
    document.getElementById('rand-menu')?.hidePopover();
  }
  function restore(i: number) {
    const item = past[i];
    if (!item) return;
    remember();
    past = past.filter((h) => h !== item && JSON.stringify(h.config) !== JSON.stringify(item.config));
    config = $state.snapshot(item.config) as ThemeConfig;
    // Closed once a theme is picked: the list reorders (the replaced theme goes on top), so it would shift under the pointer.
    document.getElementById('gen-history')?.hidePopover();
    announce('Earlier theme restored');
  }
  function saveFromHistory(i: number) {
    const c = past[i] && ($state.snapshot(past[i].config) as ThemeConfig);
    if (!c) return;
    const name = `${c.name || 'Theme'} ${c.seed}`;
    saved = [{ name, config: c }, ...saved.filter((s) => s.name !== name)].slice(0, 20);
    localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
    announce(`Saved “${name}”`);
  }
  const ago = (t: number) => {
    const s = Math.round((t - Date.now()) / 1000);
    const f = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto', style: 'short' });
    return s > -60 ? f.format(s, 'second') : s > -3600 ? f.format(Math.round(s / 60), 'minute') : s > -86400 ? f.format(Math.round(s / 3600), 'hour') : f.format(Math.round(s / 86400), 'day');
  };
  function doFix() {
    const { config: next, applied } = autoFix($state.snapshot(config) as ThemeConfig);
    config = next;
    announce(applied.length ? `Auto-fix: ${applied.join(', ')}` : 'Nothing to fix');
  }

  const sans = $derived(FONT_STACKS.find((f) => f.stack === config.typography?.sans)?.id ?? 'system');
  const display = $derived(FONT_STACKS.find((f) => f.stack === config.typography?.display)?.id ?? '');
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
      <div class="pm-button-group rand">
        <button type="button" class="pm-button" data-variant="soft" onclick={() => doRandom()}>{@html icon(shuffle)} Randomize</button>
        <button type="button" class="pm-button" data-variant="soft" data-icon popovertarget="rand-menu" aria-label="Randomize only part of the theme">{@html icon(chevronDown)}</button>
      </div>
      <div id="rand-menu" popover class="pm-popover gen-pop rand-menu">
        <b class="pm-text-xs pm-muted">Randomize</b>
        {#each Object.entries(RANDOM) as [k, r] (k)}
          <button type="button" class="gen-row" onclick={() => doRandom(k as keyof typeof RANDOM)}>{r.label}</button>
        {/each}
      </div>
      <button type="button" class="pm-button hist-btn" data-variant="soft" data-tone="neutral" popovertarget="gen-history"
        aria-label={past.length ? `History: ${past.length} earlier themes` : 'History: no earlier themes yet'}>
        {@html icon(historyIcon)} History{#if past.length}<span class="pm-badge" data-size="sm">{past.length}</span>{/if}
      </button>
      <div id="gen-history" popover class="pm-popover gen-pop history">
        <div class="hist-head">
          <b class="pm-text-sm">Earlier themes</b>
          <span class="pm-spacer"></span>
          {#if past.length}<button type="button" class="pm-button" data-variant="ghost" data-tone="neutral" data-size="xs" onclick={() => (past = [])}>Clear</button>{/if}
        </div>
        {#each past as h, i (h.at)}
          <div class="hist-row">
            <button type="button" class="hist-restore" onclick={() => restore(i)} aria-label="Restore {h.config.seed}, {h.config.surface ?? 'flat'}, {ago(h.at)}">
              <span class="dots" aria-hidden="true"><i style="background: {toHexSafe(h.config.seed)}"></i><i style="background: {toHexSafe(h.config.secondary as string | undefined, toHexSafe(h.config.seed))}"></i></span>
              <span class="hist-text"><span>{h.config.seed}</span><span class="pm-text-xs pm-muted">{h.config.surface ?? 'flat'} · {h.config.radius ?? 'rounded'}</span></span>
              <time class="pm-text-xs pm-muted" datetime={new Date(h.at).toISOString()}>{ago(h.at)}</time>
              <span class="hist-go" aria-hidden="true">{@html icon(undo2)}</span>
            </button>
            <button type="button" class="pm-button" data-variant="ghost" data-tone="neutral" data-size="sm" data-icon aria-label="Save {h.config.seed}" title="Save in this browser" onclick={() => saveFromHistory(i)}>{@html icon(bookmarkPlus)}</button>
          </div>
        {:else}
          <p class="pm-text-sm pm-muted hist-empty">The last {HISTORY_MAX} themes you change away from (Randomize, a preset) show here, so you can go back to any of them.</p>
        {/each}
      </div>
      <button type="button" class="pm-button" data-variant="soft" data-tone="neutral" onclick={copyLink}>Copy link</button>
      <button type="button" class="pm-button" data-variant="soft" data-tone="neutral" onclick={copyPrompt}>Copy AI prompt</button>
      <pm-button commandfor="export-dlg" command="--open">Export</pm-button>
    </div>
  </header>

  <div class="gen-body">
    <!-- ======================= CONTROLS ======================= -->
    <!-- Phones: the preview comes first and the settings open as a bottom sheet from this button. -->
    <button type="button" class="pm-button gen-open" popovertarget="gen-controls">Customise theme</button>
    <aside id="gen-controls" class="controls" aria-label="Theme settings" popover>
      <div class="sheet-head">
        <span class="pm-weight-semibold">Theme settings</span>
        <button type="button" class="pm-button" data-variant="ghost" data-tone="neutral" data-size="sm" popovertarget="gen-controls" popovertargetaction="hide">Done</button>
      </div>
      <details open>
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

      <details>
        <summary>From an image</summary>
        <div class="sec">
          <label class="drop" class:dragging
            ondragover={(e) => { e.preventDefault(); dragging = true; }}
            ondragleave={() => (dragging = false)}
            ondrop={(e) => { e.preventDefault(); dragging = false; void fromImage(e.dataTransfer?.files[0]); }}>
            <input type="file" accept="image/*" class="pm-visually-hidden" onchange={(e) => fromImage(e.currentTarget.files?.[0])} />
            <span>Drop a logo or photo, or <u>browse</u></span>
            <span class="pm-text-xs pm-muted">Processed locally; never uploaded.</span>
          </label>
          {#if extracted.length}
            <div class="pm-cluster pm-text-sm">
              Apply to
              <label class="pm-check-label"><input type="radio" class="pm-radio" name="apply" checked={applyTo === 'seed'} onchange={() => (applyTo = 'seed')} /> seed</label>
              <label class="pm-check-label"><input type="radio" class="pm-radio" name="apply" checked={applyTo === 'secondary'} onchange={() => (applyTo = 'secondary')} /> secondary</label>
            </div>
            <div class="chips">
              {#each extracted as hex}
                <button type="button" class="chip" style="background: {hex}" aria-label="Use {hex} as {applyTo}" title={hex}
                  onclick={() => (applyTo === 'seed' ? (config.seed = hex) : (config.secondary = hex))}></button>
              {/each}
            </div>
          {/if}
        </div>
      </details>

      <details>
        <summary>Light &amp; dark</summary>
        <div class="sec">
          <p class="pm-text-xs pm-muted">Optional: use a different seed per mode (e.g. a brighter brand colour in dark mode).</p>
          <ColorField label="Light-mode seed" value={config.light?.seed as string | undefined} clearable placeholder="same as seed" onchange={(v) => modeSeed('light', v)} />
          <ColorField label="Dark-mode seed" value={config.dark?.seed as string | undefined} clearable placeholder="same as seed" onchange={(v) => modeSeed('dark', v)} />
        </div>
      </details>

      <details>
        <summary>Status colours</summary>
        <div class="sec">
          {#each STATUS as role}
            <ColorField label={role} value={config.status?.[role] as string | undefined} clearable placeholder="harmonized default" onchange={(v) => statusSeed(role, v)} />
          {/each}
        </div>
      </details>

      <details>
        <summary>Named themes <span class="pm-badge" data-size="md" data-tone="neutral">{Object.keys(config.themes ?? {}).length}</span></summary>
        <div class="sec">
          <p class="pm-text-xs pm-muted">Extra themes switched with <code>data-theme="name"</code>. They inherit everything you don't override.</p>
          {#each Object.entries(config.themes ?? {}) as [name, t] (name)}
            <div class="named">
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
          <form class="pm-cluster" style="flex-wrap: nowrap" onsubmit={(e) => { e.preventDefault(); addTheme(); }}>
            <input class="pm-input" data-size="sm" placeholder="e.g. midnight" aria-label="New theme name" bind:value={newTheme} />
            <button class="pm-button" data-size="sm" disabled={!newThemeValid}>Add</button>
          </form>
        </div>
      </details>

      <details>
        <summary>Pinned steps <span class="pm-badge" data-size="md" data-tone="neutral">{Object.keys(config.pins ?? {}).length}</span></summary>
        <div class="sec">
          <p class="pm-text-xs pm-muted">Force an exact colour for one scale step (Alt-click a swatch in the palette to pin it). The contrast report checks pins.</p>
          {#each Object.entries(config.pins ?? {}) as [key, c] (key)}
            <div class="pm-cluster" style="flex-wrap: nowrap">
              <span class="chip small" style="background: {toHexSafe(c)}"></span><code class="pm-text-sm">{key}</code><span class="pm-text-xs pm-muted">{toHexSafe(c)}</span>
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

      <details open>
        <summary>Style</summary>
        <div class="sec">
          <fieldset class="opts"><legend>Surface</legend>
            {#each SURFACES as s}<label><input type="radio" name="g-surface" value={s} checked={config.surface === s} onchange={() => (config.surface = s)} />{s}</label>{/each}
          </fieldset>
          <fieldset class="opts"><legend>Radius</legend>
            {#each RADII as s}<label><input type="radio" name="g-radius" value={s} checked={config.radius === s} onchange={() => (config.radius = s)} />{s}</label>{/each}
          </fieldset>
          <fieldset class="opts"><legend>Density</legend>
            {#each DENSITIES as s}<label><input type="radio" name="g-density" value={s} checked={config.density === s} onchange={() => (config.density = s)} />{s}</label>{/each}
          </fieldset>
          <fieldset class="opts"><legend>Motion</legend>
            {#each MOTIONS as s}<label><input type="radio" name="g-motion" value={s} checked={config.motion === s} onchange={() => (config.motion = s)} />{s}</label>{/each}
          </fieldset>
          <StyleControls id="g" surface={config.surface ?? 'flat'} get={styleGet} set={styleSet} getColor={styleColor} setColor={styleSet} />
        </div>
      </details>

      <details>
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

      <details>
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

      <details>
        <summary>Presets</summary>
        <div class="sec">
          <div class="presets">
            {#each PRESETS as p}
              <button type="button" class="preset" onclick={() => loadPreset(p.config)}>
                <span class="dots"><i style="background: {toHexSafe(p.config.seed)}"></i><i style="background: {toHexSafe(p.config.secondary as string | undefined, toHexSafe(p.config.seed))}"></i></span>
                {p.name}<span class="pm-text-xs pm-muted">{p.config.surface}</span>
              </button>
            {/each}
          </div>
          <div class="pm-cluster"><b class="pm-text-sm">Saved in this browser</b><span class="pm-spacer"></span><button type="button" class="pm-button" data-size="xs" data-variant="soft" onclick={savePreset}>Save current</button></div>
          {#each saved as s (s.name)}
            <div class="pm-cluster" style="flex-wrap: nowrap">
              <button type="button" class="pm-button" data-size="xs" data-variant="ghost" data-tone="neutral" onclick={() => loadPreset(s.config)}><span class="chip small" style="background: {toHexSafe(s.config.seed)}"></span>{s.name}</button>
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

    <!-- ======================= PREVIEW ======================= -->
    <section class="main" aria-label="Preview">
      <div class="toolbar">
        <div class="seg" role="radiogroup" aria-label="Preview mode">
          {#each [['split', 'Light + dark'], ['light', 'Light'], ['dark', 'Dark']] as [v, l]}
            <label><input type="radio" name="g-view" value={v} checked={view === v} onchange={() => (view = v as typeof view)} />{l}</label>
          {/each}
        </div>
        <select class="pm-select" data-size="sm" aria-label="Preview screen" style="inline-size: auto" bind:value={example}>
          {#each EXAMPLES as e}<option value={e.id}>{e.label}</option>{/each}
        </select>
        {#if themeNames.length > 1}
          <select class="pm-select" data-size="sm" aria-label="Preview theme" style="inline-size: auto" bind:value={previewTheme}>
            {#each themeNames as t}<option value={t}>{t}</option>{/each}
          </select>
        {/if}
        <span class="pm-spacer"></span>
        <label class="pm-text-xs pm-muted vis">Vision
          <select class="pm-select" data-size="sm" style="inline-size: auto" bind:value={vision}>
            <option value="none">Typical</option><option value="protanopia">Protanopia</option><option value="deuteranopia">Deuteranopia</option>
            <option value="tritanopia">Tritanopia</option><option value="achromatopsia">Achromatopsia</option>
          </select>
        </label>
      </div>

      <div class="gen-scope panes" class:split={view === 'split'} style={vision === 'none' ? '' : `filter: url(#cvd-${vision})`}>
        {#each view === 'split' ? ['light', 'dark'] : [view] as mode (mode)}
          <div class="pane" data-mode={mode} data-theme={previewTheme === 'default' ? undefined : previewTheme}>
            <span class="pane-label">{mode}{previewTheme !== 'default' ? ` · ${previewTheme}` : ''}</span>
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
  .gen { padding: var(--pm-space-6) clamp(1rem, 2.5vw, 2rem) var(--pm-space-10); display: grid; gap: var(--pm-space-5); }
  .gen-head { display: flex; flex-wrap: wrap; gap: var(--pm-space-4); align-items: end; }
  .gen-head h1 { font-size: var(--pm-font-size-3xl); letter-spacing: -0.02em; }
  /* Shown only while open: a display set here would draw a closed popover too. */
  .gen-pop:popover-open { display: grid; gap: var(--pm-space-1); }
  .rand-menu { min-inline-size: 13rem; }
  .history { inline-size: min(24rem, 100vw - 1rem); }
  .hist-head { display: flex; align-items: center; padding-block-end: var(--pm-space-1); }
  .hist-row { display: flex; align-items: center; gap: var(--pm-space-1); }
  :is(.hist-restore, .gen-row) {
    border: 0; border-radius: var(--pm-radius-md); background: none; color: inherit; font: inherit; text-align: start; cursor: pointer;
    &:hover { background: var(--pm-sf-hover); box-shadow: var(--pm-sf-hover-shadow); }
    &:focus-visible { outline: 2px solid var(--pm-color-ring); outline-offset: -2px; }
  }
  /* After the shared rule, whose font: inherit would reset the size. */
  .gen-row { padding: var(--pm-space-2); font-size: var(--pm-font-size-sm); }
  .hist-restore {
    flex: 1; display: grid; grid-template-columns: auto 1fr auto auto; align-items: center; gap: var(--pm-space-3);
    padding: var(--pm-space-2);
    & .hist-go { display: grid; color: var(--pm-color-fg-muted); opacity: 0; }
    &:is(:hover, :focus-visible) .hist-go { opacity: 1; }
  }
  .hist-text { display: grid; font-family: var(--pm-font-mono); font-size: var(--pm-font-size-sm); }
  .hist-empty { max-inline-size: 20rem; margin: 0; padding: var(--pm-space-2); }
  .hist-btn .pm-badge { margin-inline-start: 2px; }
  .gen-body { display: grid; grid-template-columns: 21rem minmax(0, 1fr); gap: var(--pm-space-6); align-items: start; }
  /* The settings panel carries `popover` for the phone sheet; on wide screens it is simply part of the page. */
  .gen-open, .sheet-head { display: none; }
  @media (width >= 62rem) { .controls:not(:popover-open) { display: block; } }
  @media (width < 62rem) {
    .gen-body { grid-template-columns: minmax(0, 1fr); }
    .gen-open { display: inline-flex; position: fixed; inset-inline: var(--pm-space-4); inset-block-end: calc(var(--pm-space-4) + var(--pm-bottom-inset, env(safe-area-inset-bottom))); z-index: 30; justify-content: center; box-shadow: var(--pm-sf-lift-3); }
    .gen { padding-block-end: 4.5rem; }
    .controls:popover-open {
      position: fixed; inset: auto 0 0 0; inline-size: 100%; max-inline-size: none; max-block-size: min(78dvh, 40rem); margin: 0;
      border-radius: var(--pm-radius-xl) var(--pm-radius-xl) 0 0; border-block-end: 0; padding-block-end: env(safe-area-inset-bottom);
      background: var(--pm-sf-image), var(--pm-sf-float-bg); box-shadow: var(--pm-sf-float-shadow); overscroll-behavior: contain;
      -webkit-backdrop-filter: var(--pm-sf-float-backdrop); backdrop-filter: var(--pm-sf-float-backdrop);
    }
    .controls::backdrop { background: var(--pm-color-overlay); }
    .sheet-head { display: flex; align-items: center; justify-content: space-between; position: sticky; inset-block-start: 0; z-index: 1; padding: var(--pm-space-2) var(--pm-space-4);
      background: var(--pm-sf-opaque); border-block-end: var(--pm-border-width, 1px) solid var(--pm-sf-border); }
  }

  .controls {
    position: sticky; inset-block-start: 4.5rem; max-block-size: calc(100dvh - 5.5rem); overflow: auto;
    border: var(--pm-border-width, 1px) solid var(--pm-sf-border); border-radius: var(--pm-radius-lg);
    /* A panel of the surface in use. */
    background: var(--pm-sf-image), var(--pm-sf-bg); box-shadow: var(--pm-sf-shadow);
    -webkit-backdrop-filter: var(--pm-sf-backdrop); backdrop-filter: var(--pm-sf-backdrop);
    scrollbar-width: thin;
  }
  details { border-block-end: var(--pm-border-width, 1px) solid var(--pm-sf-border); }
  details:last-child { border-block-end: 0; }
  summary { padding: .8rem 1rem; font-weight: 600; font-size: var(--pm-font-size-sm); cursor: pointer; display: flex; gap: .5rem; align-items: center; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  summary::after { content: '+'; margin-inline-start: auto; color: var(--pm-color-fg-muted); font-weight: 400; }
  details[open] > summary::after { content: '−'; }
  summary:hover { background: var(--pm-sf-hover); box-shadow: var(--pm-sf-hover-shadow); }
  .sec { display: grid; gap: var(--pm-space-3); padding: 0 1rem 1rem; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: var(--pm-space-2); }
  .named { display: grid; gap: var(--pm-space-2); padding: var(--pm-space-3); border: var(--pm-border-width, 1px) solid var(--pm-sf-border); border-radius: var(--pm-radius-md); }

  .opts { border: 0; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 4px; }
  .opts legend { font-size: var(--pm-font-size-sm); font-weight: 500; margin-block-end: .3rem; padding: 0; }
  /* Choices are raised pieces of the surface in use; the chosen one is pressed in. */
  .opts label, .seg label { position: relative; padding: .25rem .6rem; border-radius: var(--pm-radius-sm); border: var(--pm-border-width, 1px) solid var(--pm-sf-border); background: var(--pm-sf-raise-bg); box-shadow: var(--pm-sf-raise); font-size: var(--pm-font-size-xs); cursor: pointer; text-transform: capitalize; }
  .opts input, .seg input { position: absolute; inset: 0; opacity: 0; cursor: pointer; margin: 0; }
  .opts label:has(:checked) { background: var(--pm-color-accent-soft); border-color: var(--pm-color-accent-border-strong); box-shadow: var(--pm-sf-press); color: var(--pm-color-accent-text); font-weight: 600; }
  :is(.opts, .seg) label:has(:focus-visible) { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }

  .drop { display: grid; gap: .25rem; place-items: center; text-align: center; padding: 1.25rem; border: 2px dashed var(--pm-sf-control-border); border-radius: var(--pm-radius-md); cursor: pointer; font-size: var(--pm-font-size-sm); }
  .drop.dragging, .drop:hover { border-color: var(--pm-color-accent-solid); background: var(--pm-color-accent-soft); }
  .drop:has(:focus-visible) { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { inline-size: 2rem; block-size: 2rem; border-radius: 50%; border: 2px solid var(--pm-sf-opaque); box-shadow: 0 0 0 1px var(--pm-sf-control-border); cursor: pointer; padding: 0; display: inline-block; }
  .chip.small { inline-size: .9rem; block-size: .9rem; border-width: 1px; cursor: default; flex: none; }
  .presets { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .preset { display: grid; justify-items: start; gap: 2px; padding: .5rem .6rem; border: var(--pm-border-width, 1px) solid var(--pm-sf-border); border-radius: var(--pm-radius-md); background: var(--pm-sf-raise-bg); box-shadow: var(--pm-sf-raise); color: inherit; font: inherit; font-size: var(--pm-font-size-sm); font-weight: 600; cursor: pointer; text-align: start; }
  .preset:hover { border-color: var(--pm-color-accent-border-strong); background: var(--pm-sf-hover); box-shadow: var(--pm-sf-hover-shadow); }
  .preset:active { background: var(--pm-sf-active); box-shadow: var(--pm-sf-press); }
  .dots { display: flex; } .dots i { inline-size: .9rem; block-size: .9rem; border-radius: 50%; border: 2px solid var(--pm-sf-opaque); margin-inline-end: -4px; }

  .main { display: grid; gap: var(--pm-space-4); min-inline-size: 0; }
  .toolbar { display: flex; flex-wrap: wrap; gap: var(--pm-space-2); align-items: center; }
  .seg { display: flex; gap: 2px; padding: 3px; border-radius: var(--pm-radius-md); background: var(--pm-sf-well); box-shadow: var(--pm-sf-well-shadow); }
  .seg label { border: 0; background: none; box-shadow: none; text-transform: none; font-size: var(--pm-font-size-sm); color: var(--pm-color-fg-muted); }
  .seg label:has(:checked) { background: var(--pm-sf-raise-bg); color: var(--pm-color-fg); box-shadow: var(--pm-sf-raise); }
  .vis { display: flex; gap: .4rem; align-items: center; }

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
  .pane-label { position: absolute; inset-block-start: .7rem; inset-inline-start: 1rem; font-size: var(--pm-font-size-xs); text-transform: uppercase; letter-spacing: .1em; color: var(--pm-color-fg-muted); font-weight: 700; }

  .below { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(26rem, 100%), 1fr)); gap: var(--pm-space-6); align-items: start; margin-block-start: var(--pm-space-4); }
  .pals { display: grid; gap: var(--pm-space-2); }
</style>
