<script lang="ts">
  import '@prismora/css';
  // Every pairing is offered in Display settings; browsers download only the faces a page actually uses.
  import '@prismora/fonts/all.css';
  import '../site.css';
  import { page } from '$app/state';
  import { afterNavigate, onNavigate } from '$app/navigation';
  import { onMount } from 'svelte';
  import { THEME_NAMES } from '$lib/themes';
  import Seo from '$lib/components/Seo.svelte';
  import SiteSearch from '$lib/components/SiteSearch.svelte';
  import VersionMenu from '$lib/components/VersionMenu.svelte';
  import { LATEST_SITE, isVersionList, lineOf, mergeLatest, versionList, type VersionList } from '$lib/versions';
  import { metaFor } from '$lib/seo';
  import { FONT_PAIRINGS } from '@prismora/tokens';
  import type { StyleControl, ThemeController, ThemeState } from '@prismora/theme';
  import StyleControls from '$lib/components/StyleControls.svelte';
  import { fileText, globe, grid, icon, layout, menu, monitor, moon, palette, phone, rotateCcw, settings, sun, x } from '@prismora/icons';
  import { github } from '@prismora/icons/brands';
  import { VERSION } from '@prismora/elements/version';

  let { data, children } = $props();
  /** Previews (/examples/<id>/preview, /components/<tag>/preview) render alone, without the site chrome, inside an iframe or full screen. */
  const bare = $derived(page.route.id === '/examples/[id]/preview' || page.route.id === '/components/[tag]/preview');
  const meta = $derived(metaFor(page.url.pathname));

  /**
   * The versions the menu offers. The frozen site of an earlier version (`data.archive`) knows only itself and what
   * came before, so it asks the latest site what has been released since.
   */
  const own = versionList(VERSION);
  // svelte-ignore state_referenced_locally (whether this build is a frozen copy never changes)
  let versions = $state<VersionList>(data.archive ? { ...own, latest: '' } : own);
  /** On a frozen site: this is not the newest release line (true until the latest site says otherwise). */
  const outdated = $derived(data.archive && (!versions.latest || lineOf(versions.latest) !== lineOf(VERSION)));
  onMount(() => {
    if (!data.archive) return;
    fetch(`${LATEST_SITE}/versions.json`)
      .then((answer) => (answer.ok ? answer.json() : null))
      .then((list) => { if (isVersionList(list)) versions = mergeLatest(own, list, location.origin); })
      .catch(() => { /* offline or blocked: the menu keeps the link to the latest site */ });
  });

  let controller: ThemeController | undefined;
  /** Re-attach swipe-to-close when a page brings a new sidebar (set once the sheet helper has loaded). */
  let bindSide: (() => void) | undefined;
  let prefs = $state<ThemeState>({ mode: 'system', theme: null });

  /** Every user-adjustable option. `''` means "the theme's default". Saved in this browser and restored before first paint. */
  const OPTIONS = [
    { key: 'font', label: 'Font', values: Object.keys(FONT_PAIRINGS), names: Object.fromEntries(Object.entries(FONT_PAIRINGS).map(([k, p]) => [k, p.label])) },
    { key: 'surface', label: 'Surface', values: ['flat', 'outline', 'gradient', 'glass', 'neumorphic'] },
    { key: 'radius', label: 'Corners', values: ['none', 'sharp', 'rounded', 'soft', 'pill'] },
    { key: 'density', label: 'Density', values: ['compact', 'comfortable', 'spacious'] },
    { key: 'textSize', label: 'Text size', values: ['sm', 'md', 'lg', 'xl'], names: { sm: 'Small', md: 'Medium', lg: 'Large', xl: 'Extra large' } },
    { key: 'motion', label: 'Motion', values: ['full', 'reduced', 'none'] },
    { key: 'mobile', label: 'Phone layout', values: ['native', 'web'], names: { native: 'Native style (sheets, swipe, tab bar)', web: 'Web (responsive only)' } },
  ] as const;
  type OptKey = (typeof OPTIONS)[number]['key'];

  /** Text direction for trying right-to-left layouts. A site setting (apps set `dir` on <html> from the user's language). */
  let dir = $state<'' | 'rtl'>('');
  const setDir = (v: string) => {
    dir = v === 'rtl' ? 'rtl' : '';
    document.documentElement.dir = dir || 'ltr';
    try { if (dir) localStorage.setItem('pm-site-dir', dir); else localStorage.removeItem('pm-site-dir'); } catch { /* storage blocked: applies for this visit */ }
  };

  // Cross-fade between pages where the browser supports view transitions and motion is welcome.
  onNavigate((navigation) => {
    const doc = document as Document & { startViewTransition?: (cb: () => Promise<void>) => unknown };
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches || ['none', 'reduced'].includes(document.documentElement.dataset.motion ?? '');
    if (!doc.startViewTransition || still || bare || navigation.from?.url.pathname === navigation.to?.url.pathname) return;
    return new Promise<void>((resolve) => {
      doc.startViewTransition!(async () => { resolve(); await navigation.complete; });
    });
  });

  /** Start-up: the elements, the icons, the saved theme and the sheets. The page answers to input once it is through. */
  async function start() {
    await import('@prismora/elements/define');
    try { if (!bare && localStorage.getItem('pm-site-dir') === 'rtl') setDir('rtl'); } catch { /* storage blocked */ }
    if (bare) {
      const [{ registerIcons }, { ICONS }] = await Promise.all([import('@prismora/elements/icon'), import('@prismora/icons/all')]);
      registerIcons(ICONS);
      return;
    }
    // The docs showcase every icon by name in <pm-icon>; apps register only the icons they use.
    const [{ registerIcons }, { ICONS }] = await Promise.all([import('@prismora/elements/icon'), import('@prismora/icons/all')]);
    registerIcons(ICONS);
    const { ThemeController } = await import('@prismora/theme');
    controller = new ThemeController();
    // One-time move of the old separate surface key into the saved preferences.
    const legacy = localStorage.getItem('pm-surface');
    if (legacy) {
      localStorage.removeItem('pm-surface');
      if (!controller.state.surface && legacy !== 'flat') await controller.set({ surface: legacy });
    }
    controller.subscribe((s) => { prefs = s; });
    // Bottom sheets on phones can be swiped down to close: settings always, the docs/component sidebar in native mode.
    const { enableSheetDrag } = await import('@prismora/elements/sheet');
    const sheet = document.getElementById('site-settings')!;
    enableSheetDrag(sheet, () => sheet.hidePopover(), { enabled: () => matchMedia('(width < 40rem)').matches });
    const native = () => matchMedia('(width < 52rem)').matches && nativeMobile();
    let side: HTMLElement | null = null;
    let undo: (() => void) | undefined;
    bindSide = () => {
      const el = document.getElementById('doc-menu');
      if (el === side) return;
      undo?.(); side = el;
      undo = el ? enableSheetDrag(el, () => el.hidePopover(), { enabled: native }) : undefined;
    };
    bindSide();
  }
  // `data-hydrated` tells the tests the page is ready: a slow browser needs longer than any fixed pause.
  onMount(() => { void start().finally(() => { document.documentElement.dataset.hydrated = ''; }); });

  /** Native-style phone layout is on (the `mobile` attribute, unless set to false/off/web). */
  const nativeMobile = () => { const m = document.documentElement.getAttribute('mobile'); return m !== null && !['false', 'off', 'web'].includes(m); };

  // Browser chrome (address bar, status bar) follows the page background of the chosen theme and mode.
  $effect(() => {
    void prefs.mode; void prefs.theme; void prefs.surface;
    const paint = () => {
      const bg = [document.body, document.documentElement].map((el) => getComputedStyle(el).backgroundColor).find((c) => c && c !== 'rgba(0, 0, 0, 0)');
      if (!bg) return;
      for (const m of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) m.content = bg;
    };
    const frame = requestAnimationFrame(paint);
    const mq = matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', paint);
    return () => { cancelAnimationFrame(frame); mq.removeEventListener('change', paint); };
  });

  // Close the phone menus after following a link.
  afterNavigate(() => {
    bindSide?.();
    for (const id of ['site-menu', 'doc-menu']) {
      const el = document.getElementById(id);
      if (el?.matches(':popover-open')) el.hidePopover();
    }
  });

  const MODES = [
    { v: 'light', label: 'Light', icon: icon(sun) },
    { v: 'dark', label: 'Dark', icon: icon(moon) },
    { v: 'system', label: 'System (follows your device)', icon: icon(monitor) },
  ] as const;
  let lastPointer = { x: 0, y: 0 };
  const setMode = (v: 'system' | 'light' | 'dark') => void controller?.set({ mode: v }, lastPointer);
  const setTheme = (v: string) => void controller?.set({ theme: v === 'default' ? null : v });
  const setOpt = (k: OptKey, v: string) => void controller?.set({ [k]: v || null } as Partial<ThemeState>);
  const changed = $derived(prefs.mode !== 'system' || !!prefs.theme || !!dir || !!prefs.tune || OPTIONS.some((o) => !!prefs[o.key]));
  // Fine-tuning: the style controls (light, shadows, borders, the surface's own), saved with the other choices.
  const tuned = (c: StyleControl) => { const v = prefs.tune?.[c.token]; return v === undefined ? undefined : parseFloat(v); };
  const tune = (c: StyleControl, value: number | null) => void controller?.tune({ [c.token]: value });

  const nav = [
    { href: '/docs', label: 'Docs', short: 'Docs', icon: icon(fileText) },
    { href: '/components', label: 'Components', short: 'Components', icon: icon(grid) },
    { href: '/generator', label: 'Theme generator', short: 'Generator', icon: icon(palette) },
    { href: '/examples', label: 'Templates', short: 'Templates', icon: icon(layout) },
  ];
  const FOOTER = [
    { title: 'Product', links: [{ href: '/components', label: 'Components' }, { href: '/examples', label: 'Templates' }, { href: '/generator', label: 'Theme generator' }, { href: '/docs/icons', label: 'Icons' }] },
    { title: 'Learn', links: [{ href: '/docs', label: 'Getting started' }, { href: '/docs/frameworks', label: 'Frameworks' }, { href: '/docs/theming', label: 'Theming' }, { href: '/docs/troubleshooting', label: 'Troubleshooting' }, { href: '/docs/ai', label: 'AI & MCP' }] },
    { title: 'Project', links: [{ href: 'https://github.com/axxra/prismora', label: 'GitHub' }, { href: 'https://github.com/axxra/prismora/discussions', label: 'Discussions' }, { href: 'https://github.com/axxra/prismora/issues/new/choose', label: 'Report an issue' }, { href: '/docs/changelog', label: 'Changelog' }, { href: '/docs/contributing', label: 'Contributing' }, { href: '/llms.txt', label: 'llms.txt' }] },
  ];
  /** Most specific nav link containing the current path. */
  const activeNav = $derived(nav.map((n) => n.href).filter((h) => page.url.pathname === h || page.url.pathname.startsWith(`${h}/`)).sort((a, b) => b.length - a.length)[0]);
</script>

<svelte:head>
  {@html `<style id="pm-site-themes">${data.themeCss}</style>`}
</svelte:head>
<!-- The frozen site of an earlier version stays out of search results; its canonical address is the latest site. -->
{#if meta && page.status === 200}<Seo meta={data.archive ? { ...meta, noindex: true } : meta} />{/if}

{#snippet modeSwitch(name: string)}
  <div class="mode-seg" role="radiogroup" aria-label="Colour mode">
    {#each MODES as m}
      <label class="mode-opt" title={m.label}>
        <input type="radio" {name} value={m.v} checked={prefs.mode === m.v} aria-label={m.label}
          onpointerdown={(e) => (lastPointer = { x: e.clientX, y: e.clientY })}
          onchange={() => setMode(m.v)} />
        {@html m.icon}
      </label>
    {/each}
  </div>
{/snippet}

{#if bare}
  {@render children()}
{:else}
<a class="skip pm-button" href="#main">Skip to content</a>
{#if outdated}
  <aside class="old-version" aria-label="Version notice">
    <div class="pm-container">
      <p>This is the documentation of <strong>Prismora {lineOf(VERSION)}</strong> (v{VERSION}), an earlier version.</p>
      <a href="{LATEST_SITE}{page.url.pathname}">{versions.latest ? `See this page for v${versions.latest}` : 'See this page for the latest version'}</a>
    </div>
  </aside>
{/if}
<header class="site-header" data-surface={prefs.surface ? undefined : 'glass'}>
  <div class="pm-container bar">
    <button type="button" class="icon-btn menu-btn" popovertarget="site-menu" aria-label="Menu">{@html icon(menu)}</button>
    <div class="brand-group">
      <a class="brand" href="/" aria-label="Prismora home">
        <img src="/mark.svg" alt="" width="30" height="30" />
        <span>prismora</span>
      </a>
      <span class="wide-only"><VersionMenu list={versions} current={VERSION} archive={data.archive} /></span>
    </div>
    <!-- One nav: a row on wide screens, a slide-in panel (native popover: Esc and outside tap close it) on narrow ones. -->
    <nav id="site-menu" class="site-nav" popover="auto" aria-label="Main">
      <div class="panel-head">
        <span class="brand"><img src="/mark.svg" alt="" width="26" height="26" /><span>prismora</span></span>
        <button type="button" class="icon-btn" popovertarget="site-menu" popovertargetaction="hide" aria-label="Close menu">{@html icon(x)}</button>
      </div>
      {#each nav as item}
        <a href={item.href} aria-current={item.href === activeNav ? 'page' : undefined}>
          <span class="nav-ico" aria-hidden="true">{@html item.icon}</span><span class="nav-long">{item.label}</span><span class="nav-short">{item.short}</span>
        </a>
      {/each}
      <!-- Narrow screens have no room for the version menu in the bar: the panel links to the list of versions. -->
      <a class="nav-version" href="/docs/versioning#docs">v{VERSION}<span class="pm-muted">Other versions</span></a>
    </nav>
    <span class="pm-spacer"></span>
    <div class="site-controls">
      <SiteSearch />
      <a class="icon-btn gh-link" href="https://github.com/axxra/prismora" rel="noopener" aria-label="Prismora on GitHub" title="GitHub">{@html icon(github)}</a>
      <span class="wide-only">{@render modeSwitch('site-mode')}</span>
      <!-- Phones: flip the whole site between native-style (sheets, swipe, tab bar) and plain responsive web. -->
      <div class="mode-seg phone-only" role="radiogroup" aria-label="Phone layout">
        <label class="mode-opt" title="Native style: bottom sheets, swipe, tab bar">
          <input type="radio" name="site-mobile" value="native" checked={prefs.mobile === 'native'} aria-label="Native phone layout" onchange={() => setOpt('mobile', 'native')} />
          {@html icon(phone)}<span class="seg-text">Native</span>
        </label>
        <label class="mode-opt" title="Web: responsive only">
          <input type="radio" name="site-mobile" value="web" checked={prefs.mobile !== 'native'} aria-label="Web phone layout" onchange={() => setOpt('mobile', 'web')} />
          {@html icon(globe)}<span class="seg-text">Web</span>
        </label>
      </div>
      <button type="button" class="icon-btn" popovertarget="site-settings" aria-label="Display settings" title="Display settings">
        {@html icon(settings)}{#if changed}<span class="dot" aria-hidden="true"></span>{/if}
      </button>
    </div>
  </div>
</header>

<section id="site-settings" class="settings" popover="auto" aria-labelledby="settings-title">
  <span class="grab" aria-hidden="true"></span>
  <div class="panel-head">
    <h2 id="settings-title">Display settings</h2>
    <button type="button" class="icon-btn" popovertarget="site-settings" popovertargetaction="hide" aria-label="Close settings">{@html icon(x)}</button>
  </div>
  <p class="pm-text-xs pm-muted hint">Changes apply instantly and are saved in this browser.</p>
  <div class="pm-field">
    <span class="pm-label" id="set-mode-l">Colour mode</span>
    <div aria-labelledby="set-mode-l">{@render modeSwitch('settings-mode')}</div>
  </div>
  <div class="pm-field">
    <label class="pm-label" for="set-theme">Theme</label>
    <select id="set-theme" class="pm-select" data-size="sm" value={prefs.theme ?? 'default'} onchange={(e) => setTheme(e.currentTarget.value)}>
      {#each THEME_NAMES as t}<option value={t}>{t}</option>{/each}
    </select>
  </div>
  {#each OPTIONS as o}
    <div class="pm-field">
      <label class="pm-label" for="set-{o.key}">{o.label}</label>
      <select id="set-{o.key}" class="pm-select" data-size="sm" value={prefs[o.key] ?? ''} onchange={(e) => setOpt(o.key, e.currentTarget.value)}>
        <option value="">{o.key === 'mobile' ? 'Page default' : o.key === 'motion' ? 'Follow device' : o.key === 'font' ? 'Theme default (Inter)' : 'Theme default'}</option>
        {#each o.values as v}<option value={v}>{'names' in o ? (o.names as Record<string, string>)[v] : v}</option>{/each}
      </select>
    </div>
  {/each}
  <details class="fine" open={!!prefs.tune}>
    <summary>Fine-tune <span class="pm-muted">light, shadows, borders{prefs.surface && !['flat', 'outline'].includes(prefs.surface) ? `, ${prefs.surface}` : ''}</span></summary>
    <StyleControls id="tune" surface={prefs.surface ?? 'flat'} get={tuned} set={tune} />
  </details>
  <div class="pm-field">
    <label class="pm-label" for="set-dir">Direction</label>
    <select id="set-dir" class="pm-select" data-size="sm" value={dir} onchange={(e) => setDir(e.currentTarget.value)}>
      <option value="">Left to right</option>
      <option value="rtl">Right to left (Arabic, Hebrew…)</option>
    </select>
  </div>
  <button type="button" class="pm-button reset" data-variant="soft" data-size="sm" disabled={!changed} onclick={() => { setDir(''); void controller?.reset(); }}>
    {@html icon(rotateCcw)} Reset to defaults
  </button>
</section>

<main id="main">
  {@render children()}
</main>

<footer class="site-footer">
  <div class="pm-container foot">
    <div class="foot-brand">
      <a class="brand" href="/" aria-label="Prismora home"><img src="/mark.svg" alt="" width="26" height="26" /><span>prismora</span></a>
      <p class="pm-muted pm-text-sm">One seed, every theme. An open-source design system for every framework. This site is built with it.</p>
      <p class="pm-text-sm"><a href="/docs/changelog">Version {VERSION}</a> <span class="pm-muted">·</span> <a href="/docs/versioning#docs">Other versions</a> <span class="pm-muted">· MIT licence</span></p>
    </div>
    {#each FOOTER as col}
      <nav aria-label={col.title}>
        <h2>{col.title}</h2>
        {#each col.links as l}<a href={l.href} rel={l.href.startsWith('http') ? 'noopener' : undefined}>{l.label}</a>{/each}
      </nav>
    {/each}
  </div>
</footer>
{/if}
