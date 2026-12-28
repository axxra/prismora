import type { PmFileUploadEvents } from '@prismora/elements/file-upload'
import './GeneratorPage.css'
import { computed, For, onCleanup as onDestroy, type JSX } from 'fyrqo'
import { capitalized, attach, each, lazyPanel, snapshot, state, watch, onMount, bindTo } from '#lib/reactive.ts'
import { Segmented } from '#lib/components/Segmented.tsx'
import { NEUTRAL_CHROMA, extractColors, toHex } from '@prismora/elements/color'
import { DEFAULT_THEME, SCALE_STEPS, decodeTheme, encodeTheme, STYLE_GROUPS, resolveThemes, tuningOptions, type ModePreference, type ThemeConfig } from '@prismora/elements/theme'
import { FONT_PAIRINGS } from '@prismora/elements/tokens'
import { EXAMPLES, type ExampleId } from '#lib/examples/index.ts'
import { Showcase } from '#lib/examples/Showcase.tsx'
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
import { replaceState } from '#lib/app-state.ts'
import { inView } from '#lib/in-view.ts'
import { COMPONENT_DEFAULTS } from '#lib/generator/defaults.ts'
import { bookmarkPlus, chevronDown, history as historyIcon, link as linkIcon, palette, share2, shuffle, sparkles, undo2, x } from '#lib/site-icons.ts'
import type { StyleColor, StyleControl, StyleGroup } from '@prismora/elements/theme'
import {
    DEFAULT_CONFIG, FONT_STACKS, HARMONIES, PIN_ROLES, PRESETS, STATUS, SURFACES, radiusLabel,
    aiPrompt, audit, autoFix, clean, freeName, previewCss, previewTheme as previewName, randomize, toHexSafe, type Locks,
    type PastTheme, type SavedTheme, type UnreadTheme, readThemes, saveJson, storedJson,
  } from '#lib/generator/model.ts'
import { isKey, isRecord } from '@prismora/elements/utils/validate'
import { Raw } from '#lib/components/Raw.tsx'

export const loader = () => ({ defaults: COMPONENT_DEFAULTS })

// The lower demos start together, when any of them comes near: a jump down the page passes the first ones. Start on
// keyboard entry too, before Tab reaches their controls.
function prepareDemos(root: Element): (() => void) | undefined {
  const sections = [...root.querySelectorAll('[data-defer-elements="preview"]')];
  if (!sections.length) return;

  function load() {
    stop();
    for (const section of sections) section.removeAttribute('data-defer-elements');
    void registerElements(root);
  }
  const unwatch = sections.map((section) => inView(section, (near) => { if (near) load(); }, '80px'));
  root.addEventListener('focusin', load);
  // The visible editor may hydrate after keyboard focus has entered the server-rendered demo.
  if (root.matches(':focus-within')) load();
  function stop() {
    for (const end of unwatch) end();
    root.removeEventListener('focusin', load);
  }
  return stop;
}

// The generator knows these icons at build time. Ship their SVG in the controls
// so the first paint needs neither a custom icon element nor a lazy icon group.
const slotted = (data: IconData, slot = 'start') => icon(data).replace('<svg', '<svg slot="' + slot + '"')

const defaultPreview = JSON.stringify(clean(DEFAULT_CONFIG))
const sheetBelow = 62
const SCHEMES = ['both', 'light', 'dark'] as const

// A page island preloads its full import graph alongside the first paint. Keep
// the complete preview in HTML and start the editor when visible or on input.
// The screen that is shown first has no script of its own: as the island's children it stays the server's HTML, and
// the start of the editor doesn't go through it.
export default function GeneratorPage(props: { data: ReturnType<typeof loader> }) {
  return <Generator data={props.data} client:visible><Showcase uid="glight" /></Generator>
}

export function Generator(props: { data: ReturnType<typeof loader>; children?: JSX.Element }) {
  'use island';
  const STORE_KEY = 'pm-gen-config';
    const SAVED_KEY = 'pm-gen-saved';
    /** The themes that another one replaced (Randomize, a preset, a link, a picture…), newest first, so any of them can come back. */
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
    const snap = computed(() => clean(snapshot(config.value)));
    const pristine = computed(() => JSON.stringify(snap.value) === defaultPreview);
    const css = computed(() => pristine.value ? '' : previewCss(snap.value));
    const report = computed(() => audit(snap.value));

    // Preview UI state
    const view = state<'split' | 'light' | 'dark'>('split');
    // One served pane is enough on a phone. Keep the light pane in place
    // when a wide screen adds the second preview after hydration.
    const split = state(false);
    const example = state<ExampleId>('components');
    /** The named theme that was picked for the preview. */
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
      void customElements.whenDefined('pm-theme-switch').then(() => { Object.assign(el, { controller: previewMode }); });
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
    /** The one on show: another theme (from the History, of a link) need not have a named theme of that name. */
    const shownTheme = computed(() => themeNames.value.includes(previewTheme.value) ? previewTheme.value : 'default');
    const current = computed(() => EXAMPLES.find((e) => e.id === example.value) ?? EXAMPLES[0]);

    const past = state<PastTheme[]>([]);
    /** What Randomize changes: everything, or one part, the rest kept. */
    const RANDOM = {
      all: { label: 'Everything', keep: { seed: false, secondary: false, style: false, type: false } },
      colours: { label: 'Only colours', keep: { seed: false, secondary: false, style: true, type: true } },
      style: { label: 'Only surface & corners', keep: { seed: true, secondary: true, style: false, type: true } },
      type: { label: 'Only typography', keep: { seed: true, secondary: true, style: true, type: false } },
    } satisfies Record<string, { label: string; keep: Locks }>;
    const saved = state<SavedTheme[]>([]);
    // Entries of the stored lists that this version cannot read. They are shown, and go back with every save.
    const unreadSaved = state<UnreadTheme[]>([]);
    const unreadPast = state<UnreadTheme[]>([]);
    const entries = (list: UnreadTheme[]) => list.map((u) => u.entry);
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
    /** The next theme is the one the page started with: it is stored already. */
    let initial = true;
    function flush() {
      if (pending) saveJson(STORE_KEY, pending);
      pending = undefined;
    }
    const saveHistory = () => saveJson(HISTORY_KEY, [...past.value, ...entries(unreadPast.value)]);
    function readLists() {
      const kept = readThemes(storedJson(SAVED_KEY), ({ name }) => (typeof name === 'string' ? { name } : undefined));
      const earlier = readThemes(storedJson(HISTORY_KEY), ({ at }) => (typeof at === 'number' ? { at } : undefined));
      saved.value = kept.themes;
      unreadSaved.value = kept.unread;
      past.value = earlier.themes.slice(0, HISTORY_MAX);
      unreadPast.value = earlier.unread;
    }
    /** Another tab changed the lists. This one writes them whole, so it has to know what is in them. */
    const otherTab = ({ key }: StorageEvent) => { if (!key || key === SAVED_KEY || key === HISTORY_KEY) readLists(); };
    /** The theme that the address holds (`#t=…`), if it is a link to one. */
    const linkHere = () => new URLSearchParams(location.hash.slice(1)).get('t');
    /** A link was pasted into the address of the open page. */
    const pasted = () => { const t = linkHere(); if (t) void openLink(t, !pristine.value); };
    /**
     * Opens the theme of a link. What it replaces goes to the History when it is the visitor's `own`. True when they
     * changed something while the link was read.
     */
    async function openLink(t: string, own: boolean): Promise<boolean> {
      const before = JSON.stringify(snap.value);
      // The theme of the link, unchanged: exported from here it is what the CLI builds from the same link.
      const linked = await decodeTheme(t).catch(() => undefined);
      if (disposed) return false;
      // Reading a link takes a moment on a slow device: a theme the visitor made in it stays.
      const made = JSON.stringify(snap.value) !== before;
      if (!linked) {
        announce('Could not read that theme link. Keeping your last theme.');
        if (made) saveHistory();
        return made;
      }
      const theme = clean(linked);
      if (made) {
        remember(theme);
        announce('The theme of the link is in the History.');
      } else {
        // The visitor's own theme makes room for the one of the link: it goes to the History.
        if (own && before !== JSON.stringify(theme)) {
          remember();
          announce('This is the theme of the link. Your last theme is in the History.');
        }
        config.value = theme;
        saveJson(STORE_KEY, theme);
      }
      saveHistory();
      return made;
    }
    onMount(async () => {
      window.addEventListener('pagehide', flush);
      window.addEventListener('storage', otherTab);
      window.addEventListener('hashchange', pasted);
      // The stored lists come first: whatever a visitor does from now on writes them again.
      readLists();
      const stored = storedJson(STORE_KEY);
      // The next edit is stored here, so a theme that cannot be read moves to the saved ones first.
      const last = readThemes(stored === undefined ? [] : [{ name: 'Your last theme', config: stored }], () => ({}));
      const [own] = last.themes;
      if (own) config.value = own.config;
      const known = new Set(entries(unreadSaved.value).map((entry) => JSON.stringify(entry)));
      const unread = last.unread.filter((u) => !known.has(JSON.stringify(u.entry)));
      if (unread.length && updatePresets(saved.value, [...unread, ...unreadSaved.value]))
        announce('Your last theme cannot be read by this version. It is kept under Presets.');
      const t = linkHere();
      // What was changed meanwhile is stored and written into the address like any other edit. Without a link there is
      // nothing to wait for: a tap that came before the page had started follows at once, and is such an edit, too.
      if (t) initial = !await openLink(t, !!own);
      if (!disposed) ready.value = true;
    });
    onDestroy(() => {
      disposed = true;
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('storage', otherTab);
      window.removeEventListener('hashchange', pasted);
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
      void [past.value, unreadPast.value];
      if (!initialHistory) saveHistory();
      initialHistory = false;
    });

    // Debounce edits, flush the latest theme on exit and discard obsolete link encodings.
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
        if (active && link && page === location.href) replaceState(`#t=${link}`);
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
    const setPath = <T extends object, K extends keyof T>(obj: T, key: K, v: T[K] | '' | undefined) => {
      if (v === undefined || v === '') delete obj[key];
      else obj[key] = v;
    };
    function modeSeed(mode: 'light' | 'dark', v: string | undefined) {
      setPath((config.value[mode] ??= {}), 'seed', v);
    }
    function statusSeed(role: (typeof STATUS)[number], v: string | undefined) {
      setPath((config.value.status ??= {}), role, v);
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
    /** Any text is a name; "default" is the theme itself. */
    const newThemeName = computed(() => newTheme.value.trim());
    const newThemeValid = computed(() => !['', 'default', ...Object.keys(config.value.themes ?? {})].includes(newThemeName.value));
    function addTheme() {
      if (!newThemeValid.value) return;
      const name = newThemeName.value;
      config.value.themes ??= {};
      config.value.themes[name] = { seed: toHexSafe(config.value.seed), scheme: 'dark' };
      previewTheme.value = name;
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
    function addPin(name = `${pinRole.value}-${pinStep.value}`, color = pinColor.value) {
      const step = SCALE_STEPS.find((s) => s === name);
      if (!step) return;
      config.value.pins ??= {};
      config.value.pins[step] = color;
    }
    function removePin(key: string) {
      config.value.pins = Object.fromEntries(Object.entries(config.value.pins ?? {}).filter(([name]) => name !== key));
    }

    // Image extraction
    const extracted = state<string[]>([]);
    const applyTo = state<'seed' | 'secondary'>('seed');
    /** A picture to draw. A bitmap is made of every kind but SVG, which an <img> reads. */
    async function picture(file: File): Promise<ImageBitmap | HTMLImageElement> {
      if (!file.type.startsWith('image/svg')) return createImageBitmap(file);
      const img = new Image(128, 128);
      img.src = `data:image/svg+xml,${encodeURIComponent(await file.text())}`;
      await img.decode();
      return img;
    }
    async function fromImage(file: File | undefined) {
      if (!file || !file.type.startsWith('image/')) return;
      const image = await picture(file).catch(() => undefined);
      if (!image) return announce('Could not read that picture. Try it as PNG, JPEG, WebP or SVG.');
      const scale = Math.min(1, 128 / Math.max(image.width, image.height));
      const w = Math.max(1, Math.round(image.width * scale));
      const h = Math.max(1, Math.round(image.height * scale));
      const canvas = new OffscreenCanvas(w, h);
      const ctx = canvas.getContext('2d');
      if (!ctx) return announce('This browser cannot read pictures here.');
      ctx.drawImage(image, 0, 0, w, h);
      const colors = extractColors(ctx.getImageData(0, 0, w, h).data, { count: 6 });
      extracted.value = colors.map((c) => toHex(c.color));
      const [seed] = extracted.value;
      if (!seed) return announce('That picture is empty: no colour to take.');
      remember();
      config.value.seed = seed;
      announce(`Extracted ${extracted.value.length} colours — seed set to ${seed}`);
    }

    // Presets
    function loadPreset(c: ThemeConfig) {
      remember();
      config.value = structuredClone(c);
      previewTheme.value = 'default';
      announce(`Loaded ${c.name ?? 'preset'}`);
    }
    function updatePresets(next: SavedTheme[], unread = unreadSaved.value) {
      if (!saveJson(SAVED_KEY, [...next, ...entries(unread)])) {
        announce('Could not save changes in this browser. Copy a share link to keep the theme.');
        return false;
      }
      saved.value = next;
      unreadSaved.value = unread;
      return true;
    }
    /** Another theme with this name stays: the new one gets a number. */
    function saveTheme(wanted: string, theme: ThemeConfig) {
      const same = saved.value.find((s) => JSON.stringify(s.config) === JSON.stringify(theme));
      if (same) return announce(`This theme is saved as “${same.name}”`);
      const name = freeName(wanted, [...saved.value, ...unreadSaved.value].map((s) => s.name));
      if (updatePresets([{ name, config: theme }, ...saved.value])) announce(`Saved “${name}”`);
    }
    function savePreset() {
      saveTheme(snap.value.name?.trim() || 'untitled', snap.value);
    }
    /** A row goes, and would take the focus of its button along: it moves to the heading of the section. */
    const leaveRow = (button: Element) => button.closest('details')?.querySelector('summary')?.focus({ preventScroll: true });
    function deletePreset(theme: SavedTheme | UnreadTheme, button: Element) {
      leaveRow(button);
      updatePresets(saved.value.filter((s) => s !== theme), unreadSaved.value.filter((u) => u !== theme));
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
    /** Keep a theme (the one on screen, before something replaces it) in the history, once: the same is not listed twice. */
    function remember(theme = snap.value) {
      const now = JSON.stringify(theme);
      past.value = [{ at: Date.now(), config: theme }, ...past.value.filter((h) => JSON.stringify(h.config) !== now)].slice(0, HISTORY_MAX);
    }
    function doRandom(kind: (typeof RANDOM)[keyof typeof RANDOM] = RANDOM.all) {
      remember();
      config.value = randomize(snapshot(config.value), kind.keep);
    }
    type Past = (typeof past.value)[number];
    /** The entry itself, not its place: the list can change between drawing a row and its click. */
    function restore(item: Past) {
      if (!past.value.includes(item)) return;
      // Closed once a theme is picked: the list reorders (the replaced theme goes on top), so it would shift under the
      // pointer. First of all, while the pressed button is there: the focus then goes back to the History button.
      document.getElementById('gen-history')?.hidePopover();
      remember();
      past.value = past.value.filter((h) => h !== item && JSON.stringify(h.config) !== JSON.stringify(item.config));
      config.value = snapshot(item.config);
      announce('Earlier theme restored');
    }
    function saveFromHistory(item: Past) {
      const c = snapshot(item.config);
      if (!c) return;
      saveTheme(`${c.name || 'Theme'} ${toHexSafe(c.seed)}`, c);
    }
    function doFix() {
      const { config: next, applied } = autoFix(snapshot(config.value));
      if (!applied.length) return announce('Nothing to fix');
      remember();
      config.value = next;
      announce(`Auto-fix: ${applied.join(', ')}`);
    }

    /** The greys' tint on the slider. Not set, light and dark have their own, and it stands between them. */
    const tint = computed(() => config.value.neutralChroma ?? (NEUTRAL_CHROMA.light + NEUTRAL_CHROMA.dark) / 2);
    const sans = computed(() => FONT_STACKS.find((f) => f.stack === config.value.typography?.sans)?.id ?? 'system');
    const display = computed(() => FONT_STACKS.find((f) => f.stack === config.value.typography?.display)?.id ?? '');

  return (
    <><CvdFilters />
<div class="gen s-generator-page"><header class="gen-head"><div><h1>Theme generator</h1>
<p class="pm-text-sm pm-muted">Runs entirely in your browser. The URL is the theme: share it or import it with the CLI.</p></div>
<span class="pm-spacer"></span>
<div class="pm-cluster"><pm-button-group class="rand" label="Randomize"><pm-button class="rand-main" variant="soft" label="Randomize" title="Randomize" ref={attach(press(() => doRandom()))}><Raw html={slotted(shuffle)} /><span class="wide-label">Randomize</span></pm-button>{' '}
<pm-button variant="soft" icon popovertarget="rand-menu" label="Randomize only part of the theme"><Raw html={slotted(chevronDown)} /></pm-button></pm-button-group>{' '}
<pm-menu id="rand-menu" aria-label="Randomize"><span class="pm-menu-label">Randomize</span>
{each(Object.values(RANDOM), (r) => (<><button type="button" role="menuitem" onClick={() => doRandom(r)}>{r.label}</button></>))}</pm-menu>{' '}
<pm-button class="hist-btn" variant="soft" tone="neutral" popovertarget="gen-history" label={past.value.length ? `History: ${past.value.length} earlier themes` : 'History: no earlier themes yet'}><Raw html={slotted(historyIcon)} /><span class="wide-label">History</span>{(past.value.length) ? (<><span class="pm-badge" data-size="sm">{past.value.length}</span></>) : null}</pm-button>{' '}
<pm-popover class="history" id="gen-history" placement="bottom"><header><strong>Earlier themes</strong></header>
{(past.value.length) ? (<><div class="pm-popover-body pm-list" role="list" aria-label="Earlier themes">{each(past.value, (h) => (<><div class="pm-list-item" role="listitem"><span class="pm-list-start" aria-hidden="true"><span class="pm-color-swatch" style={{ "--_c": toHexSafe(h.config.seed) }}></span><span class="pm-color-swatch" style={{ "--_c": toHexSafe(h.config.secondary, toHexSafe(h.config.seed)) }}></span></span>{' '}
<span class="pm-list-body"><span class="pm-list-heading">{toHexSafe(h.config.seed)}</span><span class="pm-list-desc">{h.config.surface ?? 'flat'}{' '}·{' '}{radiusLabel(h.config.radius)}{' '}·{' '}<pm-relative-time datetime={new Date(h.at).toISOString()}></pm-relative-time></span></span>{' '}
<span class="pm-list-end"><button class="pm-button hist-restore" type="button" data-variant="ghost" data-tone="neutral" data-size="sm" data-icon aria-label={`Restore ${toHexSafe(h.config.seed)}, ${h.config.surface ?? 'flat'}`} title="Restore" onClick={() => restore(h)} innerHTML={icon(undo2)} />{' '}
<button class="pm-button" type="button" data-variant="ghost" data-tone="neutral" data-size="sm" data-icon aria-label={`Save ${toHexSafe(h.config.seed)}`} title="Save in this browser" onClick={() => saveFromHistory(h)} innerHTML={icon(bookmarkPlus)} /></span></div></>))}</div></>) : (<><p class="pm-text-sm pm-muted">The last{' '}{HISTORY_MAX}{' '}themes that another one replaced (Randomize, a preset, a link, a picture) show here, so you can go back to any of them.</p></>)}
{(past.value.length + unreadPast.value.length) ? (<><footer>{unreadPast.value.length ? <p class="pm-text-xs pm-muted">Themes this version cannot read:{' '}{unreadPast.value.length}. They are kept.</p> : null}<button class="pm-button" type="button" data-variant="ghost" data-tone="neutral" data-size="sm" onClick={() => { document.getElementById('gen-history')?.hidePopover(); past.value = []; unreadPast.value = []; }}>Clear history</button></footer></>) : null}</pm-popover>{' '}
<button type="button" class="pm-button wide-only" data-variant="soft" data-tone="neutral" onClick={copyLink}>Copy link</button>{' '}
<button type="button" class="pm-button wide-only" data-variant="soft" data-tone="neutral" onClick={copyPrompt}>Copy AI prompt</button>
{/* On phones both copy actions share one menu. */}
<pm-button class="narrow-only" variant="soft" tone="neutral" icon popovertarget="share-menu" label="Share: copy the link or an AI prompt"><Raw html={slotted(share2)} /></pm-button>{' '}
<pm-menu id="share-menu" aria-label="Share"><button type="button" role="menuitem" onClick={copyLink}><Raw html={icon(linkIcon)} />{' '}Copy link</button>{' '}
<button type="button" role="menuitem" onClick={copyPrompt}><Raw html={icon(sparkles)} />{' '}Copy AI prompt</button></pm-menu>
{/* A phone: the preview's colour mode is this one button (the preview row keeps only its two choices). */}
<pm-theme-switch class="narrow-only" variant="toggle" label="Preview colour mode" ref={attach(drivePreviewMode)}></pm-theme-switch>{' '}
<pm-button class="gen-export" commandfor="export-dlg" command="--open">Export</pm-button></div></header>
<div class="gen-body">{/* ======================= CONTROLS ======================= */}
{/* Phones: the preview comes first and the settings open as a bottom sheet from this button. */}
<pm-fab class="gen-open" label="Customise theme" extended ref={attach(press(() => { prepareControls(); openSheet('gen-controls'); }))} innerHTML={slotted(palette, 'icon')} />
{/* Prismora's accordion (class="pm-accordion"); on phones in Prismora's bottom sheet. */}
<PanelSheet id="gen-controls" title="Theme settings" sheet={{ below: sheetBelow }} actions={() => (<><button class="pm-button" type="button" data-variant="soft" onClick={() => closeSheet('gen-controls')}>Done</button></>)}><aside class="controls pm-accordion" id="gen-settings" aria-label="Theme settings">{controls.value ? (<><details class="pm-accordion-item" open><summary>Colour</summary>
<div class="sec"><div class="pm-field"><label for="g-name">Theme name</label><input class="pm-input" id="g-name" data-size="sm" value={config.value.name ?? ''} onInput={(e) => (config.value.name = e.currentTarget.value)} /></div>
<ColorField label="Seed (brand colour)" value={toHexSafe(config.value.seed)} onchange={(v) => v && (config.value.seed = v)} />
<OklchSliders value={toHexSafe(config.value.seed)} onchange={(v) => (config.value.seed = v)} />
<div class="pm-field"><label for="g-harmony">Harmony (secondary hue)</label>
<select class="pm-select" id="g-harmony" data-size="sm" value={config.value.harmony ?? DEFAULT_THEME.harmony} onChange={(e) => { const harmony = HARMONIES.find((h) => h === e.currentTarget.value); if (harmony) config.value.harmony = harmony; }}>{each(HARMONIES, (h) => (<><option value={h}>{h}</option></>))}</select></div>
<ColorField label="Secondary override" value={config.value.secondary} clearable placeholder="from harmony" onchange={(v) => { if (v) config.value.secondary = v; else delete config.value.secondary; }} />
<div class="pm-field"><label for="g-nc">Neutral tint{' '}<output class="pm-muted">{config.value.neutralChroma?.toFixed(3) ?? 'as designed'}</output></label>{' '}
<input class="pm-slider" id="g-nc" type="range" min="0" max="0.04" step="0.001" value={tint.value} onInput={(e) => (config.value.neutralChroma = +e.currentTarget.value)} style={`--pm-value: ${(tint.value / 0.04) * 100}%`} /></div>
<label class="pm-check-label pm-text-sm"><input class="pm-switch" type="checkbox" switch role="switch" checked={config.value.contrast === 'more'} onChange={(e) => (config.value.contrast = e.currentTarget.checked ? 'more' : 'normal')} />{' '}High contrast (AAA targets)</label></div></details>
<details class="pm-accordion-item"><summary>From an image</summary>
<div class="sec">{/* Prismora's file upload: drop or browse. The picture is read here and let go (no list of files). */}
<pm-file-upload label="Image" hide-label accept="image/*" hint="Processed locally; never uploaded." onPm-change={(e: CustomEvent<PmFileUploadEvents['pm-change']>) => { const [file] = e.detail.files; if (file) { void fromImage(file); Object.assign(e.currentTarget ?? {}, { files: [] }); } }}>Drop a logo or photo, or browse</pm-file-upload>
{(extracted.value.length) ? (<><div class="pm-cluster pm-text-sm">
Apply to{' '}
<label class="pm-check-label"><input class="pm-radio" type="radio" name="apply" checked={applyTo.value === 'seed'} onChange={() => (applyTo.value = 'seed')} />{' '}seed</label>{' '}
<label class="pm-check-label"><input class="pm-radio" type="radio" name="apply" checked={applyTo.value === 'secondary'} onChange={() => (applyTo.value = 'secondary')} />{' '}secondary</label></div>
<div class="pm-color-swatches">{each(extracted.value, (hex) => (<><button class="pm-color-swatch" type="button" aria-label={`Use ${hex} as ${applyTo.value}`} title={hex} onClick={() => (applyTo.value === 'seed' ? (config.value.seed = hex) : (config.value.secondary = hex))} style={{ "--_c": hex }}></button></>))}</div></>) : null}</div></details>
<details class="pm-accordion-item"><summary>Light &amp; dark</summary>
<div class="sec"><p class="pm-text-xs pm-muted">Optional: use a different seed per mode (e.g. a brighter brand colour in dark mode).</p>
<ColorField label="Light-mode seed" value={config.value.light?.seed} clearable placeholder="same as seed" onchange={(v) => modeSeed('light', v)} />
<ColorField label="Dark-mode seed" value={config.value.dark?.seed} clearable placeholder="same as seed" onchange={(v) => modeSeed('dark', v)} /></div></details>
<details class="pm-accordion-item"><summary>Status colours</summary>
<div class="sec">{each(STATUS, (role) => (<><ColorField label={role} value={config.value.status?.[role]} clearable placeholder="harmonized default" onchange={(v) => statusSeed(role, v)} /></>))}</div></details>
<details class="pm-accordion-item"><summary>Named themes{' '}<span class="pm-badge" data-size="md" data-tone="neutral">{Object.keys(config.value.themes ?? {}).length}</span></summary>
<div class="sec"><p class="pm-text-xs pm-muted">Extra themes switched with{' '}<code>data-theme="name"</code>. They inherit everything you don't override.</p>
{each(Object.entries(config.value.themes ?? {}), ([name, t], i) => (<><div class="pm-card named"><div class="pm-cluster"><b>{name}</b><span class="pm-spacer"></span>{' '}
<button class="pm-button" type="button" data-size="xs" data-variant="ghost" onClick={() => (previewTheme.value = name)}>Preview</button>{' '}
<button class="pm-button" type="button" data-size="xs" data-variant="ghost" data-tone="danger" onClick={(e) => { leaveRow(e.currentTarget); removeTheme(name); }}>Remove</button></div>
<ColorField label="Seed" value={toHexSafe(t.seed ?? config.value.seed)} onchange={(v) => v && (t.seed = v)} />
<div class="two"><div class="pm-field"><label for={`nt-s-${i}`}>Scheme</label>
<select class="pm-select" id={`nt-s-${i}`} data-size="sm" value={t.scheme ?? 'both'} onChange={(e) => { const scheme = SCHEMES.find((s) => s === e.currentTarget.value); if (scheme) t.scheme = scheme; }}><option value="both">follows mode</option><option value="light">always light</option><option value="dark">always dark</option></select></div>
<div class="pm-field"><label for={`nt-f-${i}`}>Surface</label>
<select class="pm-select" id={`nt-f-${i}`} data-size="sm" value={t.surface ?? ''} onChange={(e) => setPath(t, 'surface', SURFACES.find((s) => s === e.currentTarget.value))}><option value="">inherit</option>{each(SURFACES, (s) => (<><option value={s}>{s}</option></>))}</select></div></div></div></>))}
<form class="pm-cluster" data-nowrap onSubmit={(e) => { e.preventDefault(); addTheme(); }}><input class="pm-input" data-size="sm" placeholder="e.g. midnight" aria-label="New theme name" value={newTheme.value} onInput={(e) => (newTheme.value = e.currentTarget.value)} />{' '}
<button class="pm-button" data-size="sm" disabled={!newThemeValid.value}>Add</button></form></div></details>
<details class="pm-accordion-item"><summary>Pinned steps{' '}<span class="pm-badge" data-size="md" data-tone="neutral">{Object.keys(config.value.pins ?? {}).length}</span></summary>
<div class="sec"><p class="pm-text-xs pm-muted">Force an exact colour for one scale step (Alt-click a swatch in the palette to pin it). The contrast report checks pins.</p>
{each(Object.entries(config.value.pins ?? {}), ([key, c]) => (<><div class="pm-cluster" data-nowrap><span class="pm-color-swatch dot" style={{ "--_c": toHexSafe(c) }}></span><span class="pm-text-sm"><code>{key}</code></span><span class="pm-text-xs pm-muted">{toHexSafe(c)}</span>{' '}
<span class="pm-spacer"></span>{' '}
<button class="pm-button" type="button" data-size="xs" data-variant="ghost" data-tone="danger" onClick={() => removePin(key)}>Remove</button></div></>))}
<div class="two"><div class="pm-field"><label for="pin-role">Role</label><select class="pm-select" id="pin-role" data-size="sm" value={pinRole.value} onChange={(e) => { const role = PIN_ROLES.find((r) => r === e.currentTarget.value); if (role) pinRole.value = role; }}>{each(PIN_ROLES, (r) => (<><option value={r}>{r}</option></>))}</select></div>
<div class="pm-field"><label for="pin-step">Step</label><select class="pm-select" id="pin-step" data-size="sm" value={pinStep.value} onChange={(e) => (pinStep.value = Number(e.currentTarget.value))}>{each(Array.from({ length: 12 }, (_, i) => i + 1), (n) => (<><option value={n}>{n}</option></>))}</select></div></div>
<ColorField label="Colour" value={pinColor.value} onchange={(v) => v && (pinColor.value = v)} />
<button class="pm-button" type="button" data-size="sm" data-variant="soft" onClick={() => addPin()}>Pin{' '}{pinRole.value}-{pinStep.value}</button></div></details>
<details class="pm-accordion-item" open><summary>Style</summary>
<div class="sec"><div class="pm-field"><span class="pm-label" aria-hidden="true">Surface</span>
<Segmented value={config.value.surface ?? DEFAULT_THEME.surface} onchange={(v) => (config.value.surface = v)} options={SURFACES.map((v) => ({ value: v, label: capitalized(v) }))} name="g-surface" label="Surface" /></div>
<StyleControls id="g" surface={config.value.surface ?? 'flat'} groups={STYLE_GROUPS.filter((g) => g !== 'typography')} get={styleGet} set={styleSet} getColor={styleColor} setColor={styleSet} /></div></details>
<details class="pm-accordion-item"><summary>Typography</summary>
<div class="sec"><div class="pm-field"><label for="g-font">Font pairing</label>
<select class="pm-select" id="g-font" data-size="sm" value={config.value.typography?.font ?? ''} onChange={(e) => { const v = e.currentTarget.value; const t = { ...config.value.typography }; if (isKey(FONT_PAIRINGS, v)) { t.font = v; delete t.sans; delete t.display; } else delete t.font; config.value.typography = t; }}><option value="">Custom (system fonts below)</option>
{each(Object.entries(FONT_PAIRINGS), ([id, p]) => (<><option value={id}>{p.label}{' '}—{' '}{p.description}</option></>))}</select>
{(config.value.typography?.font && config.value.typography.font !== 'system') ? (<><span class="pm-hint">Load it in your app:{' '}<code>import '@prismora/fonts/pairing-{config.value.typography.font}'</code></span></>) : null}</div>
{(!config.value.typography?.font) ? (<><div class="pm-field"><label for="g-sans">Body font</label>
<select class="pm-select" id="g-sans" data-size="sm" value={sans.value} onChange={(e) => { config.value.typography = { ...config.value.typography, sans: FONT_STACKS.find((f) => f.id === e.currentTarget.value)?.stack }; }}>{each(FONT_STACKS, (f) => (<><option value={f.id}>{f.label}</option></>))}</select></div>
<div class="pm-field"><label for="g-display">Display font</label>
<select class="pm-select" id="g-display" data-size="sm" value={display.value} onChange={(e) => { const f = FONT_STACKS.find((x) => x.id === e.currentTarget.value); const t = { ...config.value.typography }; if (f) t.display = f.stack; else delete t.display; config.value.typography = t; }}><option value="">same as body</option>
{each(FONT_STACKS, (f) => (<><option value={f.id}>{f.label}</option></>))}</select></div></>) : null}
<StyleControls id="gt" surface={config.value.surface ?? 'flat'} groups={['typography']} get={styleGet} set={styleSet} /></div></details>
<details class="pm-accordion-item"><summary>Component defaults</summary>
<div class="sec"><p class="pm-text-xs pm-muted">Default props for every instance; explicit attributes still win.</p>
{each(props.data.defaults, (d) => (<><div class="pm-field"><label for={`cd-${d.component}-${d.prop}`}>{d.component}{' '}·{' '}{d.prop}</label>
<select class="pm-select" id={`cd-${d.component}-${d.prop}`} data-size="sm" value={defaultValue(d.component, d.prop)} onChange={(e) => setDefault(d.component, d.prop, e.currentTarget.value)}><option value="">default</option>{each(d.values, (v) => (<><option value={v}>{v}</option></>))}</select></div></>))}</div></details>
<details class="pm-accordion-item"><summary>Presets</summary>
<div class="sec"><div class="presets">{each(PRESETS, (p) => (<><button class="pm-card preset" type="button" data-size="sm" data-interactive onClick={() => loadPreset(p.config)}><span class="dots" aria-hidden="true"><span class="pm-color-swatch dot" style={{ "--_c": toHexSafe(p.config.seed) }}></span><span class="pm-color-swatch dot" style={{ "--_c": toHexSafe(p.config.secondary, toHexSafe(p.config.seed)) }}></span></span>{' '}
{p.name}<span class="pm-text-xs pm-muted">{p.config.surface}</span></button></>))}</div>
<div class="pm-cluster"><b class="pm-text-sm">Saved in this browser</b><span class="pm-spacer"></span><button class="pm-button" type="button" data-size="xs" data-variant="soft" onClick={savePreset}>Save current</button></div>
{each(saved.value, (x) => x).length ? each(saved.value, (s) => (<><div class="pm-cluster" data-nowrap><button class="pm-button" type="button" data-size="xs" data-variant="ghost" data-tone="neutral" onClick={() => loadPreset(s.config)}><span class="pm-color-swatch dot" style={{ "--_c": toHexSafe(s.config.seed) }}></span>{s.name}</button>{' '}
<span class="pm-spacer"></span>{' '}
<button class="pm-button" type="button" data-size="xs" data-variant="ghost" data-tone="danger" data-icon aria-label={`Delete ${s.name}`} onClick={(e) => deletePreset(s, e.currentTarget)} innerHTML={icon(x)} /></div></>)) : unreadSaved.value.length ? null : (<><p class="pm-text-xs pm-muted">Nothing saved yet.</p></>)}
{each(unreadSaved.value, (u) => (<><div class="pm-cluster unread" data-nowrap><p class="pm-text-xs"><b>{u.name}</b>{' '}cannot be read by this version. It is kept.{' '}<span class="pm-muted">{u.reason}</span></p>
<span class="pm-spacer"></span>{' '}
<button class="pm-button" type="button" data-size="xs" data-variant="ghost" data-tone="danger" data-icon aria-label={`Delete ${u.name}`} onClick={(e) => deletePreset(u, e.currentTarget)} innerHTML={icon(x)} /></div></>))}
<button class="pm-button" type="button" data-size="xs" data-variant="ghost" data-tone="neutral" onClick={() => loadPreset(DEFAULT_CONFIG)}>Reset to default</button></div></details></>) : null}</aside>
</PanelSheet>
{/* ======================= PREVIEW ======================= */}
<section class="main" aria-label="Preview"><div class="pm-toolbar gen-toolbar" role="toolbar" aria-label="Preview"><div class="wide-only"><Segmented value={bindTo(view)} options={[{ value: 'split', label: 'Light + dark' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} name="g-view" label="Preview mode" /></div>
<pm-select class="pick" label="Preview screen" hide-label size="sm" value={example.value} onPm-change={(e: CustomEvent<{ value: string }>) => { const screen = EXAMPLES.find((x) => x.id === e.detail.value); if (screen) example.value = screen.id; }}>{each(EXAMPLES, (e) => (<><option value={e.id}>{e.label}</option></>))}</pm-select>
{(themeNames.value.length > 1) ? (<><pm-select class="pick" label="Preview theme" hide-label size="sm" value={shownTheme.value} onPm-change={(e: CustomEvent<{ value: string }>) => (previewTheme.value = e.detail.value)}>{each(themeNames.value, (t) => (<><option value={t}>{t}</option></>))}</pm-select></>) : null}
<span class="pm-spacer"></span>{' '}
<pm-select class="pick" label="Vision" hide-label size="sm" title="Vision" value={vision.value} onPm-change={(e: CustomEvent<{ value: string }>) => (vision.value = e.detail.value)}><option value="none">Typical vision</option><option value="protanopia">Protanopia</option><option value="deuteranopia">Deuteranopia</option>
<option value="tritanopia">Tritanopia</option><option value="achromatopsia">Achromatopsia</option></pm-select></div>
<div class={`gen-scope panes${pristine.value ? ' gen-default' : ''}${view.value === 'split' ? ' split' : ''}`.trim()} style={vision.value === 'none' ? '' : `filter: url(#cvd-${vision.value})`}>
<For each={view.value === 'split' ? (split.value ? ['light', 'dark'] : ['light']) : [view.value]}>{(mode) => (<div class="pane" data-mode={mode} data-theme={shownTheme.value === 'default' ? undefined : previewName(shownTheme.value)}><span class="pm-eyebrow pane-label">{mode}{shownTheme.value !== 'default' ? ` · ${shownTheme.value}` : ''}</span>{' '}
{() => { const Screen = current.value.component; return <div ref={attach(prepareDemos)}>{mode === 'light' && Screen === Showcase ? props.children : <Screen uid={`g${mode}`} />}</div> }}</div>)}</For></div>
<div class="below" ref={attach(observeAnalysis)}>{analysis.value ? (<><section class="pm-stack pm-gap-3"><h2 class="pm-section-title">Palette</h2>
<div class="pals"><PaletteView palettes={palettes.value} mode="light" theme={shownTheme.value} onpin={(k, hex) => addPin(k, hex)} />
<PaletteView palettes={palettes.value} mode="dark" theme={shownTheme.value} onpin={(k, hex) => addPin(k, hex)} /></div></section>
<section class="pm-stack pm-gap-3"><h2 class="pm-section-title">Contrast report</h2>
<ContrastReport report={report.value} palettes={palettes.value} onfix={doFix} /></section></>) : null}</div></section></div></div>
<pm-dialog class="s-generator-page" id="export-dlg" heading="Export theme" description="Every format is generated from the same config." size="lg" onPm-open={openExport} onPm-close={() => (exportOpen.value = false)}>{exportOpen.value ? exportContent() : null}</pm-dialog>
<p class="pm-visually-hidden s-generator-page" aria-live="polite">{status.value}</p></>
  )
}
