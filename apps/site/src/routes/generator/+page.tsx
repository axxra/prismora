import './GeneratorPage.css'
import { computed, For, onCleanup as onDestroy } from 'fyrqo'
import { attach, each, lazyPanel, snapshot, state, watch, onMount, bindTo } from '#lib/reactive.ts'
import { Segmented } from '#lib/components/Segmented.tsx'
import { extractColors, toHex, type Harmony } from '@prismora/elements/color'
import { decodeTheme, encodeTheme, resolveThemes, tuningOptions, type ModePreference, type ThemeConfig } from '@prismora/elements/theme'
import { FONT_PAIRINGS } from '@prismora/elements/tokens'
import { EXAMPLES, type ExampleId } from '#lib/examples/index.ts'
import { ColorField } from '#lib/generator/ColorField.tsx'
import { OklchSliders } from '#lib/generator/OklchSliders.tsx'
import { CvdFilters } from '#lib/generator/CvdFilters.tsx'
import { PaletteView } from '#lib/generator/PaletteView.tsx'
import { ContrastReport } from '#lib/generator/ContrastReport.tsx'
import '#lib/generator/ExportPanel.css'
import { PanelSheet, closeSheet, openSheet } from '#lib/components/PanelSheet.tsx'
import { StyleControls } from '#lib/components/StyleControls.tsx'
import { icon, type IconData } from '@prismora/icons'
import { press, registerElements } from '#lib/elements.ts'
import { inView } from '#lib/in-view.ts'
import { COMPONENT_DEFAULTS } from '#lib/generator/defaults.ts'
import { bookmarkPlus, chevronDown, history as historyIcon, link as linkIcon, palette, share2, shuffle, sparkles, undo2, x } from '#lib/site-icons.ts'
import type { StyleColor, StyleControl, StyleGroup } from '@prismora/elements/theme'
import {
    DEFAULT_CONFIG, FONT_STACKS, HARMONIES, PIN_ROLES, PRESETS, STATUS, SURFACES, radiusLabel,
    aiPrompt, audit, autoFix, clean, previewCss, randomize, toHexSafe, type Locks,
    type PastTheme, type SavedTheme, isPastTheme, isSavedTheme, isThemeConfig, saveJson, storedJson,
  } from '#lib/generator/model.ts'
import { isRecord } from '@prismora/elements/utils/validate'
import { Raw } from '#lib/components/Raw.tsx'

export const loader = () => ({ defaults: COMPONENT_DEFAULTS })

// The lower demos share a loading point. Start on keyboard entry too, before Tab reaches their controls.
function prepareDemos(root: Element): (() => void) | undefined {
  const sections = root.querySelectorAll('[data-defer-elements="preview"]');
  const first = sections[0];
  if (!first) return;

  function load() {
    stop();
    for (const section of sections) section.removeAttribute('data-defer-elements');
    void registerElements(root);
  }
  const unwatch = inView(first, (near) => { if (near) load(); }, '80px');
  root.addEventListener('focusin', load);
  // The visible editor may hydrate after keyboard focus has entered the server-rendered demo.
  if (root.matches(':focus-within')) load();
  function stop() {
    unwatch();
    root.removeEventListener('focusin', load);
  }
  return stop;
}

// The generator knows these icons at build time. Ship their SVG in the controls
// so the first paint needs neither a custom icon element nor a lazy icon group.
const slotted = (data: IconData, slot = 'start') => icon(data).replace('<svg', '<svg slot="' + slot + '"')

const defaultPreview = JSON.stringify(clean(DEFAULT_CONFIG))
const sheetBelow = 62

// A page island preloads its full import graph alongside the first paint. Keep
// the complete preview in HTML and start the editor when visible or on input.
export default function GeneratorPage(props: { data: ReturnType<typeof loader> }) {
  return <Generator data={props.data} client:visible />
}

export function Generator(props: { data: ReturnType<typeof loader> }) {
  'use island';
  const STORE_KEY = 'pm-gen-config';
    const SAVED_KEY = 'pm-gen-saved';
    /** The themes a change replaced (Randomize, a preset, a restore), newest first, so any of them can come back. */
    const HISTORY_KEY = 'pm-gen-history';
    const HISTORY_MAX = 10;

    const config = state<ThemeConfig>(structuredClone(DEFAULT_CONFIG));
    // Style controls (light, shadows, borders, the surface's own): each is one key of the config, left out when not set.
    
    /** The config's style groups (`shadow`, `border`…) by name, each a record of its controls' values. */
    const styles = computed((): Partial<Record<StyleGroup, Record<string, unknown> | undefined>> => {
      // The parameters as numbers, whatever form the config gives them in (a number, an object, an older name).
      const t = tuningOptions(config.value);
      const rec = (o: object | undefined): Record<string, unknown> | undefined => (o ? Object.fromEntries(Object.entries(o)) : undefined);
      return { ...config.value, radius: rec(t.radius), space: rec(t.space), motion: rec(t.motion), typography: rec(t.typography), icon: rec(t.icon) };
    });
    const styleGet = (c: StyleControl) => { const v = styles.value[c.group]?.[c.key]; return typeof v === 'number' ? v : undefined; };
    const styleColor = (c: StyleColor) => { const v = styles.value[c.group]?.[c.key]; return typeof v === 'string' ? toHexSafe(v) : undefined; };
    const styleSet = (c: StyleControl | StyleColor, value: number | string | null) => {
      const all = styles.value;
      const group = { ...all[c.group] };
      if (value === null) delete group[c.key]; else group[c.key] = value;
      // Written back as the object form; the older single-value keys go (density is space.density now).
      const next: ThemeConfig = Object.assign({}, config.value, { [c.group]: Object.keys(group).length ? group : undefined });
      if (c.group === 'space') delete next.density;
      if (c.group === 'typography') Object.assign(next, { typography: { ...config.value.typography, ...group, ...(value === null && { [c.key]: undefined }) } });
      config.value = next;
    };
    const snap = computed(() => clean(snapshot(config.value) as ThemeConfig));
    const pristine = computed(() => JSON.stringify(snap.value) === defaultPreview);
    const css = computed(() => pristine.value ? '' : previewCss(snap.value));
    const report = computed(() => audit(snap.value));

    // Preview UI state
    const view = state<'split' | 'light' | 'dark'>('split');
    // One served pane is enough on a phone. Keep the light pane in place
    // when a wide screen adds the second preview after hydration.
    const split = state(false);
    const example = state<ExampleId>('components');
    const previewTheme = state('default');
    // The swatches in both modes and the report use the same resolved colours.
    const palettes = computed(() => resolveThemes(snap.value));
    const vision = state('none');
    /**
     * The phone's preview mode is Prismora's theme switch (one toggle button), driving the preview instead of the page:
     * its `controller` is the preview's own light or dark.
     */
    const listeners = new Set<(s: { mode: ModePreference }) => void>();
    const previewMode = {
      get state() { return { mode: view.value === 'dark' ? 'dark' as const : 'light' as const }; },
      set({ mode }: { mode: ModePreference }) { view.value = mode === 'dark' ? 'dark' : 'light'; },
      subscribe(fn: (s: { mode: ModePreference }) => void) { listeners.add(fn); return () => listeners.delete(fn); },
    };
    watch(() => { const state = { mode: view.value === 'dark' ? 'dark' as const : 'light' as const }; for (const fn of listeners) fn(state); });
    function drivePreviewMode(el: HTMLElement) {
      void customElements.whenDefined('pm-theme-switch').then(() => { (el as HTMLElement & { controller?: unknown }).controller = previewMode; });
    }
    // The server's single light pane already fits a phone. Keep the selected mode when resizing.
    // Rewriting the scope class here would invalidate every preview control's inherited defaults.
    onMount(() => {
      const narrow = matchMedia('(width < 40rem)');
      const fit = () => { split.value = !narrow.matches; };
      fit();
      narrow.addEventListener('change', fit);
      return () => narrow.removeEventListener('change', fit);
    });
    // These editors have no work on a phone until the sheet is requested.
    // Mount once and keep the edited values when it closes or the window resizes.
    const controls = state(false);
    const analysis = state(false);
    function observeAnalysis(el: Element) {
      const stop = inView(el, (near) => {
        if (!near) return;
        analysis.value = true;
        stop();
      });
      return stop;
    }
    function prepareControls() {
      controls.value = true;
      // An editor can pin a colour and check contrast before scrolling the preview.
      analysis.value = true;
    }
    onMount(() => {
      const wide = matchMedia(`(width >= ${sheetBelow}rem)`);
      if (wide.matches) return prepareControls();
      wide.addEventListener('change', prepareControls, { once: true });
      return () => wide.removeEventListener('change', prepareControls);
    });
    const themeNames = computed(() => ['default', ...Object.keys(snap.value.themes ?? {})]);
    const current = computed(() => EXAMPLES.find((e) => e.id === example.value)!);

    const past = state<PastTheme[]>([]);
    /** What Randomize changes: everything, or one part, the rest kept. */
    const RANDOM = {
      all: { label: 'Everything', keep: { seed: false, secondary: false, style: false, type: false } },
      colours: { label: 'Only colours', keep: { seed: false, secondary: false, style: true, type: true } },
      style: { label: 'Only surface & corners', keep: { seed: true, secondary: true, style: false, type: true } },
      type: { label: 'Only typography', keep: { seed: true, secondary: true, style: true, type: false } },
    } satisfies Record<string, { label: string; keep: Locks }>;
    const saved = state<SavedTheme[]>([]);
    const status = state('');
    const exportOpen = state(false);
    const { panel: exporter, open: loadExport } = lazyPanel(() =>
      import('#lib/generator/ExportPanel.tsx').then(({ ExportPanel }) => ExportPanel));
    function openExport() { exportOpen.value = true; loadExport(); }
    function exportContent() {
      const render = exporter.value;
      if (typeof render === 'function') return render({ config: snap.value });
      if (render === 'failed') return <p role="alert">Export could not load. Reopen to try again.</p>;
      return <p role="status">Loading export…</p>;
    }
    const ready = state(false);

    /* ---------------- stylesheet + persistence ---------------- */
    let sheet: CSSStyleSheet | undefined;
    let pending: ThemeConfig | undefined;
    let disposed = false;
    function flush() {
      if (pending) saveJson(STORE_KEY, pending);
      pending = undefined;
    }
    onMount(async () => {
      window.addEventListener('pagehide', flush);
      const t = new URLSearchParams(location.hash.slice(1)).get('t');
      let linked = false;
      if (t) {
        try {
          const theme = await decodeTheme(t);
          if (disposed) return;
          if (!isThemeConfig(theme)) throw new Error('Invalid theme seed');
          config.value = { ...structuredClone(DEFAULT_CONFIG), ...theme };
          linked = true;
          saveJson(STORE_KEY, snap.value);
        } catch {
          if (disposed) return;
          announce('Could not read that theme link. Keeping your last theme.');
        }
      }
      if (!linked) {
        const stored = storedJson(STORE_KEY);
        if (isThemeConfig(stored)) config.value = stored;
      }
      const list = (key: string) => { const v = storedJson(key); return Array.isArray(v) ? v : []; };
      saved.value = list(SAVED_KEY).filter(isSavedTheme);
      past.value = list(HISTORY_KEY).filter(isPastTheme).slice(0, HISTORY_MAX);
      ready.value = true;
    });
    onDestroy(() => {
      disposed = true;
      window.removeEventListener('pagehide', flush);
      flush();
      if (!sheet) return;
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
    });

    watch(() => {
      const text = css.value;
      if (!sheet) {
        if (!text) return;
        sheet = new CSSStyleSheet();
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      }
      sheet.replaceSync(text);
    });

    let initialHistory = true;
    watch(() => {
      if (!ready.value) return;
      const list = past.value;
      if (!initialHistory) saveJson(HISTORY_KEY, list);
      initialHistory = false;
    });

    // Debounce edits, flush the latest theme on exit and discard obsolete link encodings.
    let initial = true;
    watch(() => {
      if (!ready.value) return;
      const value = snap.value;
      if (initial) {
        initial = false;
        return;
      }
      pending = value;
      const page = location.href;
      let active = true;
      const timer = setTimeout(async () => {
        flush();
        const link = await encodeTheme(value).catch(() => null);
        if (active && link && page === location.href) history.replaceState(history.state, '', `#t=${link}`);
      }, 350);
      return () => {
        active = false;
        clearTimeout(timer);
      };
    });

    function announce(msg: string) {
      status.value = msg;
      void import('@prismora/elements/toast').then(({ toast }) => toast({ title: msg, tone: 'neutral', duration: 2500 }));
    }

    /* ---------------- helpers ---------------- */
    const setPath = (obj: Record<string, unknown>, key: string, v: unknown) => {
      if (v === undefined || v === '') delete obj[key];
      else obj[key] = v;
    };
    function modeSeed(mode: 'light' | 'dark', v: string | undefined) {
      config.value[mode] ??= {};
      setPath(config.value[mode] as Record<string, unknown>, 'seed', v);
    }
    function statusSeed(role: (typeof STATUS)[number], v: string | undefined) {
      config.value.status ??= {};
      setPath(config.value.status as Record<string, unknown>, role, v);
    }
    // The panel offers every element's props by name, so it reads and writes the typed defaults as records.
    function setDefault(component: string, prop: string, v: string) {
      const all: Record<string, unknown> = (config.value.components ??= {});
      const own = all[component];
      const props: Record<string, unknown> = isRecord(own) ? own : {};
      all[component] = props;
      setPath(props, prop, v);
    }
    function defaultValue(component: string, prop: string): string {
      const all: Record<string, unknown> = config.value.components ?? {};
      const own = all[component];
      const v = isRecord(own) ? own[prop] : undefined;
      return typeof v === 'string' ? v : '';
    }

    // Named themes
    const newTheme = state('');
    const newThemeValid = computed(() => /^[a-z][a-z0-9-]{1,23}$/.test(newTheme.value) && newTheme.value !== 'default' && !(newTheme.value in (config.value.themes ?? {})));
    function addTheme() {
      if (!newThemeValid.value) return;
      config.value.themes ??= {};
      config.value.themes[newTheme.value] = { seed: toHexSafe(config.value.seed), scheme: 'dark' };
      previewTheme.value = newTheme.value;
      newTheme.value = '';
    }
    function removeTheme(name: string) {
      if (!config.value.themes) return;
      delete config.value.themes[name];
      if (previewTheme.value === name) previewTheme.value = 'default';
    }

    // Pins
    const pinRole = state<(typeof PIN_ROLES)[number]>('accent');
    const pinStep = state(9);
    const pinColor = state('#7c5cff');
    function addPin(key = `${pinRole.value}-${pinStep.value}`, color = pinColor.value) {
      config.value.pins ??= {};
      config.value.pins[key] = color;
    }

    // Image extraction
    const extracted = state<string[]>([]);
    const applyTo = state<'seed' | 'secondary'>('seed');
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
      extracted.value = colors.map((c) => toHex(c.color));
      if (extracted.value[0]) {
        config.value.seed = extracted.value[0];
        announce(`Extracted ${extracted.value.length} colours — seed set to ${extracted.value[0]}`);
      }
    }

    // Presets
    function loadPreset(c: ThemeConfig) {
      remember();
      config.value = structuredClone(c);
      previewTheme.value = 'default';
      announce(`Loaded ${c.name ?? 'preset'}`);
    }
    function updatePresets(next: SavedTheme[]) {
      if (!saveJson(SAVED_KEY, next)) {
        announce('Could not save changes in this browser. Copy a share link to keep the theme.');
        return false;
      }
      saved.value = next;
      return true;
    }
    function saveTheme(name: string, theme: ThemeConfig) {
      const others = saved.value.filter((s) => s.name !== name);
      if (updatePresets([{ name, config: theme }, ...others].slice(0, 20))) announce(`Saved “${name}”`);
    }
    function savePreset() {
      saveTheme(snap.value.name || 'untitled', snap.value);
    }
    function deletePreset(name: string) {
      updatePresets(saved.value.filter((s) => s.name !== name));
    }

    async function copy(prompt: boolean) {
      const theme = snap.value;
      try {
        const url = `${location.origin}/generator#t=${await encodeTheme(theme)}`;
        await navigator.clipboard.writeText(prompt ? aiPrompt(theme, url) : url);
        announce(prompt ? 'AI prompt copied' : 'Share link copied');
      } catch {
        announce('Could not copy. Check clipboard access or export the theme.');
      }
    }
    const copyLink = () => copy(false);
    const copyPrompt = () => copy(true);
    /** Keep the theme on screen in the history before something replaces it (once: the same theme is not listed twice). */
    function remember() {
      const now = JSON.stringify(snap.value);
      past.value = [{ at: Date.now(), config: snap.value }, ...past.value.filter((h) => JSON.stringify(h.config) !== now)].slice(0, HISTORY_MAX);
    }
    function doRandom(kind: keyof typeof RANDOM = 'all') {
      remember();
      config.value = randomize(snapshot(config.value) as ThemeConfig, RANDOM[kind].keep);
    }
    type Past = (typeof past.value)[number];
    /** The entry itself, not its place: the list can change between drawing a row and its click. */
    function restore(item: Past) {
      if (!past.value.includes(item)) return;
      remember();
      past.value = past.value.filter((h) => h !== item && JSON.stringify(h.config) !== JSON.stringify(item.config));
      config.value = snapshot(item.config) as ThemeConfig;
      // Closed once a theme is picked: the list reorders (the replaced theme goes on top), so it would shift under the pointer.
      document.getElementById('gen-history')?.hidePopover();
      announce('Earlier theme restored');
    }
    function saveFromHistory(item: Past) {
      const c = snapshot(item.config) as ThemeConfig;
      if (!c) return;
      saveTheme(`${c.name || 'Theme'} ${c.seed}`, c);
    }
    function doFix() {
      const { config: next, applied } = autoFix(snapshot(config.value) as ThemeConfig);
      config.value = next;
      announce(applied.length ? `Auto-fix: ${applied.join(', ')}` : 'Nothing to fix');
    }

    const sans = computed(() => FONT_STACKS.find((f) => f.stack === config.value.typography?.sans)?.id ?? 'system');
    const display = computed(() => FONT_STACKS.find((f) => f.stack === config.value.typography?.display)?.id ?? '');

  return (
    <><CvdFilters />
<div class="gen s-generator-page"><header class="gen-head"><div><h1>Theme generator</h1>
<p class="pm-text-sm pm-muted">Runs entirely in your browser. The URL is the theme: share it or import it with the CLI.</p></div>
<span class="pm-spacer"></span>
<div class="pm-cluster"><pm-button-group class="rand" label="Randomize"><pm-button class="rand-main" variant="soft" label="Randomize" title="Randomize" ref={attach(press(() => doRandom()))}><Raw html={slotted(shuffle)} /><span class="wide-label">Randomize</span></pm-button>{' '}
<pm-button variant="soft" icon popovertarget="rand-menu" label="Randomize only part of the theme"><Raw html={slotted(chevronDown)} /></pm-button></pm-button-group>{' '}
<pm-menu id="rand-menu" label="Randomize"><span class="pm-menu-label">Randomize</span>
{each(Object.entries(RANDOM), ([k, r]) => (<><button type="button" role="menuitem" onClick={() => doRandom(k as keyof typeof RANDOM)}>{r.label}</button></>))}</pm-menu>{' '}
<pm-button class="hist-btn" variant="soft" tone="neutral" popovertarget="gen-history" label={past.value.length ? `History: ${past.value.length} earlier themes` : 'History: no earlier themes yet'}><Raw html={slotted(historyIcon)} /><span class="wide-label">History</span>{(past.value.length) ? (<><span class="pm-badge" data-size="sm">{past.value.length}</span></>) : null}</pm-button>{' '}
<pm-popover class="history" id="gen-history" placement="bottom"><header><strong>Earlier themes</strong></header>
{(past.value.length) ? (<><div class="pm-popover-body pm-list" role="list" aria-label="Earlier themes">{each(past.value, (h) => (<><div class="pm-list-item" role="listitem"><span class="pm-list-start" aria-hidden="true"><span class="pm-color-swatch" style={{ "--_c": toHexSafe(h.config.seed) }}></span><span class="pm-color-swatch" style={{ "--_c": toHexSafe(h.config.secondary as string | undefined, toHexSafe(h.config.seed)) }}></span></span>{' '}
<span class="pm-list-body"><span class="pm-list-heading">{String(h.config.seed)}</span><span class="pm-list-desc">{h.config.surface ?? 'flat'}{' '}·{' '}{radiusLabel(h.config.radius)}{' '}·{' '}<pm-relative-time datetime={new Date(h.at).toISOString()}></pm-relative-time></span></span>{' '}
<span class="pm-list-end"><button class="pm-button hist-restore" type="button" data-variant="ghost" data-tone="neutral" data-size="sm" data-icon aria-label={`Restore ${h.config.seed}, ${h.config.surface ?? 'flat'}`} title="Restore" onClick={() => restore(h)} innerHTML={icon(undo2)} />{' '}
<button class="pm-button" type="button" data-variant="ghost" data-tone="neutral" data-size="sm" data-icon aria-label={`Save ${h.config.seed}`} title="Save in this browser" onClick={() => saveFromHistory(h)} innerHTML={icon(bookmarkPlus)} /></span></div></>))}</div></>) : (<><p class="pm-text-sm pm-muted">The last{' '}{HISTORY_MAX}{' '}themes you change away from (Randomize, a preset) show here, so you can go back to any of them.</p></>)}
{(past.value.length) ? (<><footer><button class="pm-button" type="button" data-variant="ghost" data-tone="neutral" data-size="sm" onClick={() => (past.value = [])}>Clear history</button></footer></>) : null}</pm-popover>{' '}
<button type="button" class="pm-button wide-only" data-variant="soft" data-tone="neutral" onClick={copyLink}>Copy link</button>{' '}
<button type="button" class="pm-button wide-only" data-variant="soft" data-tone="neutral" onClick={copyPrompt}>Copy AI prompt</button>
{/* On phones both copy actions share one menu. */}
<pm-button class="narrow-only" variant="soft" tone="neutral" icon popovertarget="share-menu" label="Share: copy the link or an AI prompt"><Raw html={slotted(share2)} /></pm-button>{' '}
<pm-menu id="share-menu" label="Share"><button type="button" role="menuitem" onClick={copyLink}><Raw html={icon(linkIcon)} />{' '}Copy link</button>{' '}
<button type="button" role="menuitem" onClick={copyPrompt}><Raw html={icon(sparkles)} />{' '}Copy AI prompt</button></pm-menu>
{/* A phone: the preview's colour mode is this one button (the preview row keeps only its two choices). */}
<pm-theme-switch class="narrow-only" variant="toggle" label="Preview colour mode" ref={attach(drivePreviewMode)}></pm-theme-switch>{' '}
<pm-button class="gen-export" commandfor="export-dlg" command="--open">Export</pm-button></div></header>
<div class="gen-body">{/* ======================= CONTROLS ======================= */}
{/* Phones: the preview comes first and the settings open as a bottom sheet from this button. */}
<pm-fab class="gen-open" label="Customise theme" extended ref={attach(press(() => { prepareControls(); openSheet('gen-controls'); }))} innerHTML={slotted(palette, 'icon')} />
{/* Prismora's accordion (class="pm-accordion"); on phones in Prismora's bottom sheet. */}
<PanelSheet id="gen-controls" title="Theme settings" sheet={{ below: sheetBelow }} actions={() => (<><button class="pm-button" type="button" data-variant="soft" onClick={() => closeSheet('gen-controls')}>Done</button></>)}><aside class="controls pm-accordion" id="gen-settings" aria-label="Theme settings">{controls.value ? (<><details class="pm-accordion-item" open><summary>Colour</summary>
<div class="sec"><div class="pm-field"><label for="g-name">Theme name</label><input class="pm-input" id="g-name" data-size="sm" value={config.value.name} onInput={(e: Event) => (config.value.name = (e.currentTarget as HTMLInputElement).value)} /></div>
<ColorField label="Seed (brand colour)" value={toHexSafe(config.value.seed)} onchange={(v) => v && (config.value.seed = v)} />
<OklchSliders value={toHexSafe(config.value.seed)} onchange={(v) => (config.value.seed = v)} />
<div class="pm-field"><label for="g-harmony">Harmony (secondary hue)</label>
<select class="pm-select" id="g-harmony" data-size="sm" value={config.value.harmony ?? 'analogous'} onChange={(e) => (config.value.harmony = (e.currentTarget as HTMLInputElement).value as Harmony)}>{each(HARMONIES, (h) => (<><option value={h}>{h}</option></>))}</select></div>
<ColorField label="Secondary override" value={config.value.secondary as string | undefined} clearable placeholder="from harmony" onchange={(v) => { if (v) config.value.secondary = v; else delete config.value.secondary; }} />
<div class="pm-field"><label for="g-nc">Neutral tint{' '}<output class="pm-muted">{(config.value.neutralChroma ?? 0.012).toFixed(3)}</output></label>{' '}
<input class="pm-slider" id="g-nc" type="range" min="0" max="0.04" step="0.001" value={config.value.neutralChroma ?? 0.012} onInput={(e) => (config.value.neutralChroma = +(e.currentTarget as HTMLInputElement).value)} style={`--pm-value: ${((config.value.neutralChroma ?? 0.012) / 0.04) * 100}%`} /></div>
<label class="pm-check-label pm-text-sm"><input class="pm-switch" type="checkbox" switch role="switch" checked={config.value.contrast === 'more'} onChange={(e) => (config.value.contrast = (e.currentTarget as HTMLInputElement).checked ? 'more' : 'normal')} />{' '}High contrast (AAA targets)</label></div></details>
<details class="pm-accordion-item"><summary>From an image</summary>
<div class="sec">{/* Prismora's file upload: drop or browse. The picture is read here and let go (no list of files). */}
<pm-file-upload label="Image" hide-label accept="image/*" hint="Processed locally; never uploaded." onPm-change={(e: Event) => { const up = e.currentTarget as HTMLElement & { files: File[] }; const [file] = up.files; if (file) { void fromImage(file); up.files = []; } }}>Drop a logo or photo, or browse</pm-file-upload>
{(extracted.value.length) ? (<><div class="pm-cluster pm-text-sm">
Apply to{' '}
<label class="pm-check-label"><input class="pm-radio" type="radio" name="apply" checked={applyTo.value === 'seed'} onChange={() => (applyTo.value = 'seed')} />{' '}seed</label>{' '}
<label class="pm-check-label"><input class="pm-radio" type="radio" name="apply" checked={applyTo.value === 'secondary'} onChange={() => (applyTo.value = 'secondary')} />{' '}secondary</label></div>
<div class="pm-color-swatches">{each(extracted.value, (hex) => (<><button class="pm-color-swatch" type="button" aria-label={`Use ${hex} as ${applyTo.value}`} title={hex} onClick={() => (applyTo.value === 'seed' ? (config.value.seed = hex) : (config.value.secondary = hex))} style={{ "--_c": hex }}></button></>))}</div></>) : null}</div></details>
<details class="pm-accordion-item"><summary>Light &amp; dark</summary>
<div class="sec"><p class="pm-text-xs pm-muted">Optional: use a different seed per mode (e.g. a brighter brand colour in dark mode).</p>
<ColorField label="Light-mode seed" value={config.value.light?.seed as string | undefined} clearable placeholder="same as seed" onchange={(v) => modeSeed('light', v)} />
<ColorField label="Dark-mode seed" value={config.value.dark?.seed as string | undefined} clearable placeholder="same as seed" onchange={(v) => modeSeed('dark', v)} /></div></details>
<details class="pm-accordion-item"><summary>Status colours</summary>
<div class="sec">{each(STATUS, (role) => (<><ColorField label={role} value={config.value.status?.[role] as string | undefined} clearable placeholder="harmonized default" onchange={(v) => statusSeed(role, v)} /></>))}</div></details>
<details class="pm-accordion-item"><summary>Named themes{' '}<span class="pm-badge" data-size="md" data-tone="neutral">{Object.keys(config.value.themes ?? {}).length}</span></summary>
<div class="sec"><p class="pm-text-xs pm-muted">Extra themes switched with{' '}<code>data-theme="name"</code>. They inherit everything you don't override.</p>
{each(Object.entries(config.value.themes ?? {}), ([name, t]) => (<><div class="pm-card named"><div class="pm-cluster"><b>{name}</b><span class="pm-spacer"></span>{' '}
<button class="pm-button" type="button" data-size="xs" data-variant="ghost" onClick={() => (previewTheme.value = name)}>Preview</button>{' '}
<button class="pm-button" type="button" data-size="xs" data-variant="ghost" data-tone="danger" onClick={() => removeTheme(name)}>Remove</button></div>
<ColorField label="Seed" value={toHexSafe(t.seed ?? config.value.seed)} onchange={(v) => v && (t.seed = v)} />
<div class="two"><div class="pm-field"><label for={`nt-s-${name}`}>Scheme</label>
<select class="pm-select" id={`nt-s-${name}`} data-size="sm" value={t.scheme ?? 'both'} onChange={(e) => (t.scheme = (e.currentTarget as HTMLInputElement).value as 'both' | 'light' | 'dark')}><option value="both">follows mode</option><option value="light">always light</option><option value="dark">always dark</option></select></div>
<div class="pm-field"><label for={`nt-f-${name}`}>Surface</label>
<select class="pm-select" id={`nt-f-${name}`} data-size="sm" value={t.surface ?? ''} onChange={(e) => setPath(t as Record<string, unknown>, 'surface', (e.currentTarget as HTMLInputElement).value)}><option value="">inherit</option>{each(SURFACES, (s) => (<><option value={s}>{s}</option></>))}</select></div></div></div></>))}
<form class="pm-cluster" data-nowrap onSubmit={(e) => { e.preventDefault(); addTheme(); }}><input class="pm-input" data-size="sm" placeholder="e.g. midnight" aria-label="New theme name" value={newTheme.value} onInput={(e: Event) => (newTheme.value = (e.currentTarget as HTMLInputElement).value)} />{' '}
<button class="pm-button" data-size="sm" disabled={!newThemeValid.value}>Add</button></form></div></details>
<details class="pm-accordion-item"><summary>Pinned steps{' '}<span class="pm-badge" data-size="md" data-tone="neutral">{Object.keys(config.value.pins ?? {}).length}</span></summary>
<div class="sec"><p class="pm-text-xs pm-muted">Force an exact colour for one scale step (Alt-click a swatch in the palette to pin it). The contrast report checks pins.</p>
{each(Object.entries(config.value.pins ?? {}), ([key, c]) => (<><div class="pm-cluster" data-nowrap><span class="pm-color-swatch dot" style={{ "--_c": toHexSafe(c) }}></span><span class="pm-text-sm"><code>{key}</code></span><span class="pm-text-xs pm-muted">{toHexSafe(c)}</span>{' '}
<span class="pm-spacer"></span>{' '}
<button class="pm-button" type="button" data-size="xs" data-variant="ghost" data-tone="danger" onClick={() => config.value.pins && delete config.value.pins[key]}>Remove</button></div></>))}
<div class="two"><div class="pm-field"><label for="pin-role">Role</label><select class="pm-select" id="pin-role" data-size="sm" value={pinRole.value} onChange={(e: Event) => (pinRole.value = (e.currentTarget as HTMLSelectElement).value as typeof pinRole.value)}>{each(PIN_ROLES, (r) => (<><option value={r}>{r}</option></>))}</select></div>
<div class="pm-field"><label for="pin-step">Step</label><select class="pm-select" id="pin-step" data-size="sm" value={pinStep.value} onChange={(e: Event) => (pinStep.value = Number((e.currentTarget as HTMLSelectElement).value))}>{each(Array.from({ length: 12 }, (_, i) => i + 1), (n) => (<><option value={n}>{n}</option></>))}</select></div></div>
<ColorField label="Colour" value={pinColor.value} onchange={(v) => v && (pinColor.value = v)} />
<button class="pm-button" type="button" data-size="sm" data-variant="soft" onClick={() => addPin()}>Pin{' '}{pinRole.value}-{pinStep.value}</button></div></details>
<details class="pm-accordion-item" open><summary>Style</summary>
<div class="sec"><div class="pm-field"><span class="pm-label" aria-hidden="true">Surface</span>
<Segmented value={config.value.surface ?? ''} onchange={(v: string) => (config.value.surface = v as typeof config.value.surface)} options={SURFACES.map((v) => ({ value: v, label: v[0]!.toUpperCase() + v.slice(1) }))} name="g-surface" label="Surface" /></div>
<StyleControls id="g" surface={config.value.surface ?? 'flat'} groups={['radius', 'space', 'icon', 'motion', 'shadow', 'border', 'glass', 'gradient', 'neumorphic']} get={styleGet} set={styleSet} getColor={styleColor} setColor={styleSet} /></div></details>
<details class="pm-accordion-item"><summary>Typography</summary>
<div class="sec"><div class="pm-field"><label for="g-font">Font pairing</label>
<select class="pm-select" id="g-font" data-size="sm" value={config.value.typography?.font ?? ''} onChange={(e) => { const v = (e.currentTarget as HTMLInputElement).value; const t = { ...config.value.typography }; if (v) { t.font = v; delete t.sans; delete t.display; } else delete t.font; config.value.typography = t; }}><option value="">Custom (system fonts below)</option>
{each(Object.entries(FONT_PAIRINGS), ([id, p]) => (<><option value={id}>{p.label}{' '}—{' '}{p.description}</option></>))}</select>
{(config.value.typography?.font && config.value.typography.font !== 'system') ? (<><span class="pm-hint">Load it in your app:{' '}<code>import '@prismora/fonts/pairing-{config.value.typography.font}'</code></span></>) : null}</div>
{(!config.value.typography?.font) ? (<><div class="pm-field"><label for="g-sans">Body font</label>
<select class="pm-select" id="g-sans" data-size="sm" value={sans.value} onChange={(e) => { config.value.typography = { ...config.value.typography, sans: FONT_STACKS.find((f) => f.id === (e.currentTarget as HTMLInputElement).value)!.stack }; }}>{each(FONT_STACKS, (f) => (<><option value={f.id}>{f.label}</option></>))}</select></div>
<div class="pm-field"><label for="g-display">Display font</label>
<select class="pm-select" id="g-display" data-size="sm" value={display.value} onChange={(e) => { const f = FONT_STACKS.find((x) => x.id === (e.currentTarget as HTMLInputElement).value); const t = { ...config.value.typography }; if (f) t.display = f.stack; else delete t.display; config.value.typography = t; }}><option value="">same as body</option>
{each(FONT_STACKS, (f) => (<><option value={f.id}>{f.label}</option></>))}</select></div></>) : null}
<StyleControls id="gt" surface={config.value.surface ?? 'flat'} groups={['typography']} get={styleGet} set={styleSet} /></div></details>
<details class="pm-accordion-item"><summary>Component defaults</summary>
<div class="sec"><p class="pm-text-xs pm-muted">Default props for every instance; explicit attributes still win.</p>
{each(props.data.defaults, (d) => (<><div class="pm-field"><label for={`cd-${d.component}-${d.prop}`}>{d.component}{' '}·{' '}{d.prop}</label>
<select class="pm-select" id={`cd-${d.component}-${d.prop}`} data-size="sm" value={defaultValue(d.component, d.prop)} onChange={(e) => setDefault(d.component, d.prop, (e.currentTarget as HTMLInputElement).value)}><option value="">default</option>{each(d.values, (v) => (<><option value={v}>{v}</option></>))}</select></div></>))}</div></details>
<details class="pm-accordion-item"><summary>Presets</summary>
<div class="sec"><div class="presets">{each(PRESETS, (p) => (<><button class="pm-card preset" type="button" data-size="sm" data-interactive onClick={() => loadPreset(p.config)}><span class="dots"><i style={`background: ${toHexSafe(p.config.seed)}`}></i><i style={`background: ${toHexSafe(p.config.secondary as string | undefined, toHexSafe(p.config.seed))}`}></i></span>{' '}
{p.name}<span class="pm-text-xs pm-muted">{p.config.surface}</span></button></>))}</div>
<div class="pm-cluster"><b class="pm-text-sm">Saved in this browser</b><span class="pm-spacer"></span><button class="pm-button" type="button" data-size="xs" data-variant="soft" onClick={savePreset}>Save current</button></div>
{each(saved.value, (x) => x).length ? each(saved.value, (s) => (<><div class="pm-cluster" data-nowrap><button class="pm-button" type="button" data-size="xs" data-variant="ghost" data-tone="neutral" onClick={() => loadPreset(s.config)}><span class="pm-color-swatch dot" style={{ "--_c": toHexSafe(s.config.seed) }}></span>{s.name}</button>{' '}
<span class="pm-spacer"></span>{' '}
<button class="pm-button" type="button" data-size="xs" data-variant="ghost" data-tone="danger" data-icon aria-label={`Delete ${s.name}`} onClick={() => deletePreset(s.name)} innerHTML={icon(x)} /></div></>)) : (<><p class="pm-text-xs pm-muted">Nothing saved yet.</p></>)}
<button class="pm-button" type="button" data-size="xs" data-variant="ghost" data-tone="neutral" onClick={() => loadPreset(DEFAULT_CONFIG)}>Reset to default</button></div></details></>) : null}</aside>
</PanelSheet>
{/* ======================= PREVIEW ======================= */}
<section class="main" aria-label="Preview"><div class="pm-toolbar gen-toolbar" role="toolbar" aria-label="Preview"><div class="wide-only"><Segmented value={bindTo(view)} options={[{ value: 'split', label: 'Light + dark' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} name="g-view" label="Preview mode" /></div>
<pm-select class="pick" label="Preview screen" hide-label size="sm" value={example.value} onPm-change={(e: CustomEvent<{ value: string }>) => (example.value = e.detail.value as typeof example.value)}>{each(EXAMPLES, (e) => (<><option value={e.id}>{e.label}</option></>))}</pm-select>
{(themeNames.value.length > 1) ? (<><pm-select class="pick" label="Preview theme" hide-label size="sm" value={previewTheme.value} onPm-change={(e: CustomEvent<{ value: string }>) => (previewTheme.value = e.detail.value)}>{each(themeNames.value, (t) => (<><option value={t}>{t}</option></>))}</pm-select></>) : null}
<span class="pm-spacer"></span>{' '}
<pm-select class="pick" label="Vision" hide-label size="sm" title="Vision" value={vision.value} onPm-change={(e: CustomEvent<{ value: string }>) => (vision.value = e.detail.value as typeof vision.value)}><option value="none">Typical vision</option><option value="protanopia">Protanopia</option><option value="deuteranopia">Deuteranopia</option>
<option value="tritanopia">Tritanopia</option><option value="achromatopsia">Achromatopsia</option></pm-select></div>
<div class={`gen-scope panes${pristine.value ? ' gen-default' : ''}${view.value === 'split' ? ' split' : ''}`.trim()} style={vision.value === 'none' ? '' : `filter: url(#cvd-${vision.value})`}>
<For each={view.value === 'split' ? (split.value ? ['light', 'dark'] : ['light']) : [view.value]}>{(mode) => (<div class="pane" data-mode={mode} data-theme={previewTheme.value === 'default' ? undefined : previewTheme.value}><span class="pm-eyebrow pane-label">{mode}{previewTheme.value !== 'default' ? ` · ${previewTheme.value}` : ''}</span>{' '}
{() => { const Screen = current.value.component; return <div ref={attach(prepareDemos)}><Screen uid={`g${mode}`} /></div> }}</div>)}</For></div>
<div class="below" ref={attach(observeAnalysis)}>{analysis.value ? (<><section class="pm-stack pm-gap-3"><h2 class="pm-section-title">Palette</h2>
<div class="pals"><PaletteView palettes={palettes.value} mode="light" theme={previewTheme.value} onpin={(k, hex) => addPin(k, hex)} />
<PaletteView palettes={palettes.value} mode="dark" theme={previewTheme.value} onpin={(k, hex) => addPin(k, hex)} /></div></section>
<section class="pm-stack pm-gap-3"><h2 class="pm-section-title">Contrast report</h2>
<ContrastReport report={report.value} palettes={palettes.value} onfix={doFix} /></section></>) : null}</div></section></div></div>
<pm-dialog class="s-generator-page" id="export-dlg" heading="Export theme" description="Every format is generated from the same config." size="lg" onPm-open={openExport} onPm-close={() => (exportOpen.value = false)}>{exportOpen.value ? exportContent() : null}</pm-dialog>
<p class="pm-visually-hidden s-generator-page" aria-live="polite">{status.value}</p></>
  )
}
