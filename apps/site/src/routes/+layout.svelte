<script lang="ts">
  import '@prismora/css';
  // The fonts of the default pairing. Every other pairing is offered in Display settings: their fonts are a
  // stylesheet of their own ($lib/other-fonts), which no page waits for unless it draws with them.
  import '@prismora/fonts/pairing-inter.css';
  import '../site.css';
  import { page } from '$app/state';
  import { afterNavigate, beforeNavigate, onNavigate } from '$app/navigation';
  import { onMount } from 'svelte';
  import { SITE_SURFACE, THEME_NAMES } from '#lib/themes.ts';
  import Seo from '#lib/components/Seo.svelte';
  import SiteSearch from '#lib/components/SiteSearch.svelte';
  import VersionMenu from '#lib/components/VersionMenu.svelte';
  import NavLoading from '#lib/components/NavLoading.svelte';
  import { closeSheet, openSheet } from '#lib/components/PanelSheet.svelte';
  import { LATEST_SITE, isVersionList, lineOf, mergeLatest, versionList, type VersionList } from '#lib/versions.ts';
  import { DENSITY_PRESETS, FONT_PAIRINGS, RADIUS_PRESETS } from '@prismora/tokens';
  import { MOTION_LEVELS, SURFACES, THEME_TRANSITIONS, type StyleControl, type ThemeController, type ThemeState } from '@prismora/theme';
  import StyleControls from '#lib/components/StyleControls.svelte';
  import { icon } from '@prismora/icons';
  import { fileText, github, globe, grid, layout, menu, palette, phone, rotateCcw, settings, x } from '#lib/site-icons.ts';
  import { VERSION } from '@prismora/elements/version';
  import { chrome, shownPath } from '#lib/chrome.svelte.ts';
  import { registerAll, registerElements } from '#lib/elements.ts';
  import { loadOtherFonts } from '#lib/other-fonts.ts';

  let { data, children } = $props();
  /** Previews (/examples/<id>/preview, /components/<tag>/preview) render alone, without the site chrome, inside an iframe or full screen. */
  const bare = $derived(page.route.id === '/examples/[id]/preview' || page.route.id === '/components/[tag]/preview');
  const meta = $derived(data.meta);

  /**
   * The versions the menu offers. The frozen site of an earlier version (`data.archive`) knows only itself and what
   * came before, so it asks the latest site what has been released since.
   */
  const own = versionList(VERSION);
  // Starts from this build (a frozen copy knows no later release); the newest list replaces it once fetched.
  let versions = $derived<VersionList>(data.archive ? { ...own, latest: '' } : own);
  /** On a frozen site: this is not the newest release line (true until the latest site says otherwise). */
  const outdated = $derived(data.archive && (!versions.latest || lineOf(versions.latest) !== lineOf(VERSION)));
  onMount(() => {
    if (!data.archive) return;
    fetch(`${LATEST_SITE}/versions.json`).then((answer) => answer.ok ? answer.json() : null).then((list) => {
      if (isVersionList(list)) versions = mergeLatest(own, list, location.origin);
    }).catch(() => {
      /* offline or blocked: the menu keeps the link to the latest site */
    });
  });

  let controller = $state.raw<ThemeController | undefined>();
  let prefs = $state<ThemeState>({ mode: 'system', theme: null });
  /** The surface the site is drawn on: the visitor's choice, else the site's default. */
  const surface = $derived(prefs.surface ?? SITE_SURFACE);

  /** Display settings: Prismora's drawer. At the end edge on wide screens, a bottom sheet (swipe down to close) on phones. */
  let settingsPanel: (HTMLElement & { show?: () => void }) | undefined = $state();
  let settingsSheet = $state(false);
  // Every phone, and every phone-sized screen (tablets held upright included) in native mode.
  $effect(() => {
    const native = prefs.mobile === 'native';
    const phone = matchMedia('(width < 40rem)');
    const narrow = matchMedia('(width < 52rem)');

    const fit = () => {
      settingsSheet = phone.matches || narrow.matches && native;
    };

    fit();
    phone.addEventListener('change', fit);
    narrow.addEventListener('change', fit);
    return () => { phone.removeEventListener('change', fit); narrow.removeEventListener('change', fit); };
  });

  /** Every user-adjustable option. `''` means "the theme's default". Saved in this browser and restored before first paint. */
  const OPTIONS = [
    { key: 'font', label: 'Font', values: Object.keys(FONT_PAIRINGS), names: Object.fromEntries(Object.entries(FONT_PAIRINGS).map(([k, p]) => [k, p.label])) },
    { key: 'surface', label: 'Surface', values: SURFACES },
    { key: 'radius', label: 'Corners', values: Object.keys(RADIUS_PRESETS) },
    { key: 'density', label: 'Density', values: Object.keys(DENSITY_PRESETS) },
    { key: 'textSize', label: 'Text size', values: ['sm', 'md', 'lg', 'xl'], names: { sm: 'Small', md: 'Medium', lg: 'Large', xl: 'Extra large' } },
    { key: 'motion', label: 'Motion', values: [...MOTION_LEVELS].reverse() },
    { key: 'transition', label: 'Theme transition', values: THEME_TRANSITIONS, names: { fade: 'Fade', circle: 'Circle from where you click', wipe: 'Wipe across', prism: 'Prism sweep', blur: 'Blur and focus', none: 'None (instant)' } },
    { key: 'mobile', label: 'Phone layout', values: ['native', 'web'], names: { native: 'Native style (sheets, swipe, tab bar)', web: 'Web (responsive only)' } },
  ] as const;
  type OptKey = (typeof OPTIONS)[number]['key'];
  /** The choices pm-theme-settings does not have: the site adds them below it. */
  const SITE_ONLY: readonly string[] = ['font', 'mobile'];
  /** What the empty choice of an option means, where "Theme default" does not say enough. */
  const DEFAULT_LABEL: Partial<Record<OptKey, string>> = { mobile: 'Page default', motion: 'Follow device', transition: 'Default (circle after a click, else fade)', font: 'Theme default (Inter)', surface: `Theme default (${SITE_SURFACE})` };

  /** Text direction for trying right-to-left layouts. A site setting (apps set `dir` on <html> from the user's language). */
  let dir = $state<'' | 'rtl'>('');
  const setDir = (v: string) => {
    dir = v === 'rtl' ? 'rtl' : '';
    document.documentElement.dir = dir || 'ltr';
    try { if (dir) localStorage.setItem('pm-site-dir', dir); else localStorage.removeItem('pm-site-dir'); } catch { /* storage blocked: applies for this visit */ }
  };

  // The first page loads only the elements it shows. Moving on within the site, the rest is fetched, so the pages
  // that follow have their elements at once, as when every page registered all of them.
  beforeNavigate((navigation) => {
    if (navigation.shallow && navigation.type === 'goto') return;
    if (!navigation.willUnload && navigation.to && navigation.to.url.pathname !== navigation.from?.url.pathname) {
      registerAll();
      // A link followed from the menus closes them at the tap, as an app does, not once the next page has loaded.
      for (const id of ['site-menu', 'doc-menu']) closeSheet(id);
    }
  });

  // Cross-fade between pages where the browser supports view transitions and motion is welcome.
  onNavigate((navigation) => {
    if (navigation.shallow && navigation.type === 'goto') return;

    const doc = document as 
      Document &
      { startViewTransition?: (cb: () => Promise<void>) => unknown };

    const still = matchMedia('(prefers-reduced-motion: reduce)').matches || ['none', 'reduced'].includes(document.documentElement.dataset.motion ?? '');
    if (!doc.startViewTransition || still || bare || navigation.from?.url.pathname === navigation.to?.url.pathname) return;
    const root = document.documentElement;
    root.setAttribute('data-site-nav', '');
    return new Promise<void>((resolve) => {
      const vt = doc.startViewTransition!(async () => {
        resolve();
        // A navigation cut short (another link, Back) rejects here: the transition then ends on what is on screen.
        await navigation.complete.catch(() => {});
        // The new page's elements defined first, so the new picture is not taken half-built (capped: a slow
        // network must not hold the page).
        await Promise.race([registerElements(), new Promise((r) => setTimeout(r, 250))]);
      }) as { ready: Promise<void>; updateCallbackDone: Promise<void>; finished: Promise<void> };
      // A transition skipped (a second one started, the tab hidden) rejects these; nothing waits on them.
      vt.ready.catch(() => {});
      vt.updateCallbackDone.catch(() => {});
      vt.finished.finally(() => root.removeAttribute('data-site-nav')).catch(() => {});
    });
  });

  /**
   * Start-up: the elements this page shows (and the icons they name), the saved theme and the sheets. The page
   * answers to input once it is through.
   */
  async function start() {
    await registerElements();
    try { if (!bare && localStorage.getItem('pm-site-dir') === 'rtl') setDir('rtl'); } catch { /* storage blocked */ }
    if (bare) return;
    const { ThemeController } = await import('@prismora/theme');
    controller = new ThemeController();
    // One-time move of the old separate surface key into the saved preferences.
    const legacy = localStorage.getItem('pm-surface');
    if (legacy) {
      localStorage.removeItem('pm-surface');
      if (!controller.state.surface && legacy !== SITE_SURFACE) await controller.set({ surface: legacy });
    }
    controller.subscribe((s) => { prefs = s; });
  }
  // `data-hydrated` tells the tests the page is ready: a slow browser needs longer than any fixed pause. Ready
  // includes the other pairings' fonts, which are asked for at once and held up by nothing else.
  onMount(() => {
    const fonts = loadOtherFonts();
    void start().then(() => fonts).finally(() => { document.documentElement.dataset.hydrated = ''; });
  });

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
  afterNavigate(({ shallow, type }) => {
    if (shallow && type === 'goto') return;

    for (const id of ['site-menu', 'doc-menu']) closeSheet(id);
  });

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
    { title: 'Project', links: [{ href: 'https://github.com/axxra/prismora', label: 'GitHub' }, { href: 'https://github.com/axxra/prismora/discussions', label: 'Discussions' }, { href: 'https://github.com/axxra/prismora/issues/new/choose', label: 'Report an issue' }, { href: '/docs/changelog', label: 'Changelog' }, { href: '/docs/contributing', label: 'Contributing' }, { href: '/llms.txt', label: 'llms.txt' }, { href: 'https://www.fyrqo.com', label: 'Fyrqo, our web framework' }] },
  ];
  /** How the main nav is drawn: a row in the bar on wide screens; on narrow ones the bottom tab bar in native mode,
   * else a list in the slide-in panel. */
  $effect(() => {
    const wide = matchMedia('(width >= 60rem)');
    const side = matchMedia('(width >= 52rem)');
    const toc = matchMedia('(width >= 80rem)');
    const fit = () => { chrome.wide = wide.matches; chrome.sidebar = side.matches; chrome.toc = toc.matches; };
    fit();
    for (const mq of [wide, side, toc]) mq.addEventListener('change', fit);
    return () => { for (const mq of [wide, side, toc]) mq.removeEventListener('change', fit); };
  });
  $effect(() => { chrome.native = prefs.mobile === 'native'; });
  const navMode = $derived(chrome.wide ? 'top' : chrome.native ? 'bar' : 'list');
  /** Most specific nav link containing the page shown (or being opened). */
  const activeNav = $derived.by(() => { const path = shownPath(); return nav.map((n) => n.href).filter((h) => path === h || path.startsWith(`${h}/`)).sort((a, b) => b.length - a.length)[0]; });
</script>

<svelte:head>
  <!-- In the head of the prerendered page, so the saved theme is drawn at first paint. -->
  {#if data.themes}<link id="pm-site-themes" rel="stylesheet" href={data.themes} />{/if}
</svelte:head>
<!-- The frozen site of an earlier version stays out of search results; its canonical address is the latest site. -->
{#if meta && page.status === 200}<Seo meta={data.archive ? { ...meta, noindex: true } : meta} />{/if}

{#snippet mainNav()}
  <nav class="pm-nav" aria-label="Main" data-top={navMode === 'top' ? '' : undefined} data-bar={navMode === 'bar' ? '' : undefined}>
    <div class="pm-nav-list" role="list">
      {#each nav as item}
        <div class="pm-nav-item" role="listitem">
          <a class="pm-nav-link" href={item.href} aria-current={item.href === activeNav ? 'page' : undefined}
            data-top={navMode === 'top' ? '' : undefined} data-bar={navMode === 'bar' ? '' : undefined}>
            <span class="pm-nav-icon" aria-hidden="true" hidden={navMode === 'top' || undefined}>{@html item.icon}</span>
            <span class="pm-nav-label">{navMode === 'bar' ? item.short : item.label}</span>
          </a>
        </div>
      {/each}
    </div>
  </nav>
{/snippet}

{#snippet modeSwitch()}
  <!-- Prismora's light / dark / system switch, driving the site's ThemeController (the change grows from the tap). -->
  <pm-theme-switch {@attach (el: HTMLElement & { controller?: ThemeController }) => { const c = controller; if (c) customElements.whenDefined('pm-theme-switch').then(() => { el.controller = c; }); }}></pm-theme-switch>
{/snippet}

{#if bare}
  {@render children()}
{:else}
  <a class="skip pm-button pm-visually-hidden" href="#main">Skip to content</a>
  {#if outdated}
    <pm-banner class="old-version" tone="warning" label="Version notice">
      This is the documentation of <strong>Prismora {lineOf(VERSION)}</strong> (v{VERSION}), an earlier version.
      <a slot="actions" class="pm-button" data-variant="soft" data-tone="warning" data-size="sm" href="{LATEST_SITE}{page.url.pathname}">{versions.latest ? `See this page for v${versions.latest}` : 'See this page for the latest version'}</a>
    </pm-banner>
  {/if}
  <!-- Prismora's app bar (class="pm-app-bar") with its nav (class="pm-nav"): a row on wide screens, a slide-in panel
       on narrow ones on the web, the bottom tab bar in native mode. -->
  <header class="pm-app-bar site-header" data-site-chrome>
    <div class="pm-container bar">
      <button type="button" class="pm-app-bar-btn menu-btn" aria-haspopup="dialog" aria-label="Menu" onclick={() => openSheet('site-menu')}>{@html icon(menu)}</button>
      <div class="brand-group">
        <a class="pm-brand brand" href="/" aria-label="Prismora home">
          <img src="/mark.svg" alt="" width="30" height="30" />
          <span class="pm-brand-name">prismora</span>
        </a>
        <span class="wide-only"><VersionMenu list={versions} current={VERSION} archive={data.archive} /></span>
      </div>
      <!-- The main nav: a row in the bar on wide screens, the bottom tab bar in native mode; on narrow screens on the
           web it is in the drawer below. -->
      {#if navMode !== 'list'}<div id="site-menu" class="site-nav">{@render mainNav()}</div>{/if}
      <span class="pm-app-bar-space"></span>
      <div class="site-controls">
        <SiteSearch />
      <a class="pm-button icon-btn gh-link" data-variant="soft" data-tone="neutral" data-icon href="https://github.com/axxra/prismora" rel="noopener" aria-label="Prismora on GitHub" title="GitHub">{@html icon(github)}</a>
        <!-- Opens the drawer below: by its command where the browser has invoker commands, by the click everywhere. -->
      <span class="pm-indicator"><button type="button" class="pm-button icon-btn" data-variant="soft" data-tone="neutral" data-icon commandfor="site-settings" command="--open"
        aria-haspopup="dialog" aria-label="Display settings" title="Display settings" onclick={() => settingsPanel?.show?.()}>
        {@html icon(settings)}
        </button>{#if changed}<span class="pm-indicator-badge" data-dot aria-hidden="true"></span>{/if}</span>
        <!-- GitHub and Display settings sit together; the colour mode comes last, at the edge. -->
        <span class="wide-only">{@render modeSwitch()}</span>
        <!-- Phones: flip the whole site between native-style (sheets, swipe, tab bar) and plain responsive web. -->
      <pm-segmented class="phone-only layout-seg" label="Phone layout" value={prefs.mobile === 'native' ? 'native' : 'web'}
        onpm-change={(e: CustomEvent<{ value: string }>) => setOpt('mobile', e.detail.value)}>
        <pm-segment value="native" title="Native style: bottom sheets, swipe, tab bar" aria-label="Native phone layout">{@html icon(phone)}<span class="seg-text">Native</span></pm-segment>
        <pm-segment value="web" title="Web: responsive only" aria-label="Web phone layout">{@html icon(globe)}<span class="seg-text">Web</span></pm-segment>
      </pm-segmented>
      </div>
    </div>
  </header>
  {#if navMode === 'list'}
    <!-- Narrow screens on the web: the main nav in Prismora's drawer from the start edge. Narrow screens have no room
         for the version menu in the bar: its footer links to the list of versions. -->
    <pm-drawer id="site-menu" class="site-menu" side="start" heading="Prismora" data-site-chrome>
      {@render mainNav()}
      <a slot="footer" class="pm-nav-link nav-version" href="/docs/versioning#docs"><span class="pm-nav-label">v{VERSION}</span><span class="pm-nav-end pm-muted">Other versions</span></a>
    </pm-drawer>
  {/if}

  <!-- Display settings: the title and the close button stay at the top, the fields scroll, Reset sits in the footer. -->
<pm-drawer id="site-settings" class="settings" data-site-chrome bind:this={settingsPanel} heading="Display settings"
  description="Changes apply instantly and are saved in this browser." side={settingsSheet ? 'bottom' : 'end'}>
    <div class="settings-fields">
      <!-- Prismora's display settings (colour mode, theme, surface, corners, density, text size, motion, transition),
           driving the site's ThemeController; the site's own choices follow. Its Reset is the drawer's, below. -->
      <pm-theme-settings themes={THEME_NAMES.filter((t) => t !== 'default').join(',')} controller={controller} defaultLabels={DEFAULT_LABEL}></pm-theme-settings>
      {#each OPTIONS.filter((o) => SITE_ONLY.includes(o.key)) as o}
        <div class="pm-field">
          <label class="pm-label" for="set-{o.key}">{o.label}</label>
        <select id="set-{o.key}" class="pm-select" data-size="sm" value={prefs[o.key] ?? ''} onchange={(e) => setOpt(o.key, e.currentTarget.value)}>
            <option value="">{DEFAULT_LABEL[o.key] ?? 'Theme default'}</option>
          {#each o.values as v}<option value={v}>{'names' in o ? (o.names as Record<string, string>)[v] : v}</option>{/each}
          </select>
        </div>
      {/each}
      <details class="pm-details fine" open={!!prefs.tune}>
        <summary>
          <span class="fine-title">
            <span>Fine-tune</span>
            <small class="pm-muted">Light, shadows, borders{['flat', 'outline'].includes(surface) ? '' : `, ${surface}`}</small>
          </span>
        </summary>

        <StyleControls id="tune" surface={surface} get={tuned} set={tune} />
      </details>
      <div class="pm-field">
        <label class="pm-label" for="set-dir">Direction</label>
      <select id="set-dir" class="pm-select" data-size="sm" value={dir} onchange={(e) => setDir(e.currentTarget.value)}>
          <option value="">Left to right</option>
          <option value="rtl">Right to left (Arabic, Hebrew…)</option>
        </select>
      </div>
    </div>
  <button slot="footer" type="button" class="pm-button reset" data-variant="soft" data-size="sm" disabled={!changed} onclick={() => { setDir(''); void controller?.reset(); }}>
    {@html icon(rotateCcw)} Reset to defaults
  </button>
  </pm-drawer>

<main id="main">
  {@render children()}
</main>
{#if !bare}<NavLoading />{/if}

  <footer class="site-footer">
    <div class="pm-container foot">
      <div class="foot-brand">
      <a class="pm-brand" href="/" aria-label="Prismora home"><img src="/mark.svg" alt="" width="26" height="26" /><span class="pm-brand-name">prismora</span></a>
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
