import { computed, onMount, signal } from 'fyrqo'
import { attach, each, state, watch, refTo } from '#lib/reactive.ts'
import { page, afterNavigate, beforeNavigate } from '#lib/app-state.ts'
import { SITE_SURFACE, THEME_NAMES } from '#lib/themes.ts'
import { SiteSearch } from '#lib/components/SiteSearch.tsx'
import { VersionMenu } from '#lib/components/VersionMenu.tsx'
import { closeSheet, openSheet } from '#lib/components/PanelSheet.tsx'
import { LATEST_SITE, isVersionList, lineOf, mergeLatest, versionList, type VersionList } from '#lib/versions.ts'
import { DENSITY_PRESETS, FONT_PAIRINGS, RADIUS_PRESETS } from '@prismora/elements/tokens'
import { MOTION_LEVELS, SURFACES, THEME_TRANSITIONS, type StyleControl, type ThemeController, type ThemeState } from '@prismora/elements/theme'
import { StyleControls } from '#lib/components/StyleControls.tsx'
import { icon } from '@prismora/icons'
import { fileText, github, globe, grid, layout, menu, palette, phone, rotateCcw, settings } from '#lib/site-icons.ts'
import { VERSION } from '@prismora/elements/version'
import { chrome, shownPath } from '#lib/chrome.ts'
import { registerAll, registerElements } from '#lib/elements.ts'
import { watchPairingFonts } from '#lib/other-fonts.ts'
import { Raw } from '#lib/components/Raw.tsx'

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

/**
 * The site chrome, one island for every page: the version notice of a frozen site, Prismora's app bar with the main
 * nav (a row on wide screens, a slide-in panel on narrow ones on the web, the bottom tab bar in native mode), the
 * site search, Display settings, and the start-up (elements, saved theme, `data-hydrated`). A preview alone
 * (`bare`) has only the start-up.
 */
export function SiteChrome(props: { archive: boolean; bare: boolean }) {
    const own = versionList(VERSION);
    // Starts from this build (a frozen copy knows no later release); the newest list replaces it once fetched.
    const versions = state<VersionList>(props.archive ? { ...own, latest: '' } : own);
    /** On a frozen site: this is not the newest release line (true until the latest site says otherwise). */
    const outdated = computed(() => props.archive && (!versions.value.latest || lineOf(versions.value.latest) !== lineOf(VERSION)));
    onMount(() => {
      if (!props.archive) return;
      fetch(`${LATEST_SITE}/versions.json`).then((answer) => answer.ok ? answer.json() : null).then((list) => {
        if (isVersionList(list)) versions.value = mergeLatest(own, list, location.origin);
      }).catch(() => {
        /* offline or blocked: the menu keeps the link to the latest site */
      });
    });

    const controller = signal<ThemeController | undefined>(undefined);
    const prefs = state<ThemeState>({ mode: 'system', theme: null });
    /** The surface the site is drawn on: the visitor's choice, else the site's default. */
    const surface = computed(() => prefs.value.surface ?? SITE_SURFACE);

    /** Display settings: Prismora's drawer. At the end edge on wide screens, a bottom sheet (swipe down to close) on phones. */
    const settingsPanel = state<(HTMLElement & { show?: () => void }) | undefined>();
    const settingsSheet = state(false);
    // Every phone, and every phone-sized screen (tablets held upright included) in native mode.
    watch(() => {
      const native = prefs.value.mobile === 'native';
      const phone = matchMedia('(width < 40rem)');
      const narrow = matchMedia('(width < 52rem)');

      const fit = () => {
        settingsSheet.value = phone.matches || narrow.matches && native;
      };

      fit();
      phone.addEventListener('change', fit);
      narrow.addEventListener('change', fit);
      return () => { phone.removeEventListener('change', fit); narrow.removeEventListener('change', fit); };
    });


    /** The choices pm-theme-settings does not have: the site adds them below it. */
    
    /** What the empty choice of an option means, where "Theme default" does not say enough. */
    

    /** Text direction for trying right-to-left layouts. A site setting (apps set `dir` on <html> from the user's language). */
    const dir = state<'' | 'rtl'>('');
    const setDir = (v: string) => {
      dir.value = v === 'rtl' ? 'rtl' : '';
      document.documentElement.dir = dir.value || 'ltr';
      try { if (dir.value) localStorage.setItem('pm-site-dir', dir.value); else localStorage.removeItem('pm-site-dir'); } catch { /* storage blocked: applies for this visit */ }
    };

    // The first page loads only the elements it shows. Moving on within the site, the rest is fetched, so the pages
    // that follow have their elements at once, as when every page registered all of them.
    beforeNavigate((navigation) => {
      if (navigation.to.pathname !== navigation.from.pathname) {
        registerAll();
        // A link followed from the menus closes them at the tap, as an app does, not once the next page has loaded.
        for (const id of ['site-menu', 'doc-menu-sheet']) closeSheet(id);
      }
    });

    // Fyrqo's router cross-fades between pages (view transitions); the site's own animation runs where motion is
    // welcome, marked by `data-site-nav` until the transition is over.
    onMount(() => {
      const root = document.documentElement;
      const start = (e: Event) => {
        const { from, to } = (e as CustomEvent<{ from: URL; to: URL }>).detail;
        const still = matchMedia('(prefers-reduced-motion: reduce)').matches || ['none', 'reduced'].includes(root.dataset.motion ?? '');
        if (still || props.bare || from.pathname === to.pathname) return;
        root.setAttribute('data-site-nav', '');
      };
      const end = () => {
        if (!root.hasAttribute('data-site-nav')) return;
        const running = root.getAnimations({ subtree: true }).filter((a) => (a.effect as KeyframeEffect | null)?.pseudoElement?.startsWith('::view-transition'));
        void Promise.allSettled(running.map((a) => a.finished)).then(() => root.removeAttribute('data-site-nav'));
      };
      document.addEventListener('fyrqo:navigate-start', start);
      for (const type of ['fyrqo:navigate-end', 'fyrqo:navigate-cancel', 'fyrqo:navigate-error']) document.addEventListener(type, end);
      return () => {
        document.removeEventListener('fyrqo:navigate-start', start);
        for (const type of ['fyrqo:navigate-end', 'fyrqo:navigate-cancel', 'fyrqo:navigate-error']) document.removeEventListener(type, end);
      };
    });

    /**
     * Start-up: the elements this page shows (and the icons they name), the saved theme and the sheets. The page
     * answers to input once it is through.
     */
    // Which step of the start-up is under way: a test that waits for `data-hydrated` names it when it never comes.
    const step = (name: string) => { document.documentElement.dataset.startup = name; };
    async function start() {
      step('elements');
      await registerElements();
      step('theme');
      try { if (!props.bare && localStorage.getItem('pm-site-dir') === 'rtl') setDir('rtl'); } catch { /* storage blocked */ }
      if (props.bare) return;
      const { ThemeController } = await import('@prismora/elements/theme');
      controller.value = new ThemeController();
      // One-time move of the old separate surface key into the saved preferences.
      const legacy = localStorage.getItem('pm-surface');
      if (legacy) {
        localStorage.removeItem('pm-surface');
        if (!controller.value.state.surface && legacy !== SITE_SURFACE) await controller.value.set({ surface: legacy });
      }
      controller.value.subscribe((s) => { prefs.value = s; });
    }
    // `data-hydrated` tells the tests the page is ready: a slow browser needs longer than any fixed pause. Ready
    // includes the fonts of the pairings the page uses, which are asked for at once and held up by nothing else.
    onMount(() => {
      const fonts = watchPairingFonts();
      void start().then(() => { step('fonts'); return fonts; }).finally(() => { step('done'); document.documentElement.dataset.hydrated = ''; });
    });

    // Browser chrome (address bar, status bar) follows the page background of the chosen theme and mode.
    watch(() => {
      void prefs.value.mode; void prefs.value.theme; void prefs.value.surface;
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
      for (const id of ['site-menu', 'doc-menu-sheet']) closeSheet(id);
    });

    const setOpt = (k: OptKey, v: string) => void controller.value?.set({ [k]: v || null } as Partial<ThemeState>);
    const changed = computed(() => prefs.value.mode !== 'system' || !!prefs.value.theme || !!dir.value || !!prefs.value.tune || OPTIONS.some((o) => !!prefs.value[o.key]));
    // Fine-tuning: the style controls (light, shadows, borders, the surface's own), saved with the other choices.
    const tuned = (c: StyleControl) => { const v = prefs.value.tune?.[c.token]; return v === undefined ? undefined : parseFloat(v); };
    const tune = (c: StyleControl, value: number | null) => void controller.value?.tune({ [c.token]: value });

    const nav = [
      { href: '/docs', label: 'Docs', short: 'Docs', icon: icon(fileText) },
      { href: '/components', label: 'Components', short: 'Components', icon: icon(grid) },
      { href: '/generator', label: 'Theme generator', short: 'Generator', icon: icon(palette) },
      { href: '/examples', label: 'Templates', short: 'Templates', icon: icon(layout) },
    ];
    /** How the main nav is drawn: a row in the bar on wide screens; on narrow ones the bottom tab bar in native mode,
     * else a list in the slide-in panel. */
    watch(() => {
      const wide = matchMedia('(width >= 60rem)');
      const side = matchMedia('(width >= 52rem)');
      const toc = matchMedia('(width >= 80rem)');
      const fit = () => { chrome.wide = wide.matches; chrome.sidebar = side.matches; chrome.toc = toc.matches; };
      fit();
      for (const mq of [wide, side, toc]) mq.addEventListener('change', fit);
      return () => { for (const mq of [wide, side, toc]) mq.removeEventListener('change', fit); };
    });
    watch(() => { chrome.native = prefs.value.mobile === 'native'; });
    const navMode = computed(() => chrome.wide ? 'top' : chrome.native ? 'bar' : 'list');
    /** Most specific nav link containing the page shown (or being opened). */
    const activeNav = computed(() => { const path = shownPath(); return nav.map((n) => n.href).filter((h) => path === h || path.startsWith(`${h}/`)).sort((a, b) => b.length - a.length)[0]; });
  /** The main nav: in the bar (`inBar`: a row on wide screens, the tab bar in native mode) or in the menu drawer. */
  const mainNav = (inBar: boolean) => (<><nav class="pm-nav" aria-label="Main" data-top={inBar && navMode.value !== 'bar' ? '' : undefined} data-bar={inBar && navMode.value === 'bar' ? '' : undefined}><div class="pm-nav-list" role="list">{each(nav, (item) => (<><div class="pm-nav-item" role="listitem"><a class="pm-nav-link" href={item.href} aria-current={item.href === activeNav.value ? 'page' : undefined} data-top={navMode.value === 'top' ? '' : undefined} data-bar={navMode.value === 'bar' ? '' : undefined}><span class="pm-nav-icon" aria-hidden="true" hidden={navMode.value === 'top' || undefined} innerHTML={item.icon} />{' '}
<span class="pm-nav-label">{inBar && navMode.value === 'bar' ? item.short : item.label}</span></a></div></>))}</div></nav></>)
  const modeSwitch = () => (<>{/* Prismora's light / dark / system switch, driving the site's ThemeController (the change grows from the tap). */}
<pm-theme-switch ref={attach((el: HTMLElement & { controller?: ThemeController }) => { const c = controller.value; if (c) customElements.whenDefined('pm-theme-switch').then(() => { el.controller = c; }); })}></pm-theme-switch></>)
  if (props.bare) return null
  return (
    <>{(outdated.value) ? (<><pm-banner class="site-old-version" tone="warning" label="Version notice">
This is the documentation of{' '}<strong>Prismora{' '}{lineOf(VERSION)}</strong>{' '}(v{VERSION}), an earlier version.{' '}
<a class="pm-button" slot="actions" data-variant="soft" data-tone="warning" data-size="sm" href={`${LATEST_SITE}${page.url.pathname}`}>{versions.value.latest ? `See this page for v${versions.value.latest}` : 'See this page for the latest version'}</a></pm-banner></>) : null}
{/* Prismora's app bar (class="pm-app-bar") with its nav (class="pm-nav"): a row on wide screens, a slide-in panel
       on narrow ones on the web, the bottom tab bar in native mode. */}
<header class="pm-app-bar site-header" data-site-chrome><div class="pm-container site-bar"><button class="pm-app-bar-btn site-menu-btn" type="button" aria-haspopup="dialog" aria-label="Menu" onClick={() => openSheet('site-menu')} innerHTML={icon(menu)} />
<div class="site-brand-group"><a class="pm-brand brand" href="/" aria-label="Prismora home"><img src="/mark.svg" alt="" width="30" height="30" />{' '}
<span class="pm-brand-name">prismora</span></a>{' '}
<span class="site-wide-only"><VersionMenu list={versions.value} current={VERSION} archive={props.archive} /></span></div>
{/* The main nav: a row in the bar on wide screens, the bottom tab bar in native mode; on narrow screens on the
           web it is in the drawer below. Both are always in the page and site.css shows one by the width, so the first
           paint is right on every screen before any script runs (the server cannot know the width). */}
<div class="site-nav" id="site-nav">{mainNav(true)}</div>
<span class="pm-app-bar-space"></span>
<div class="site-controls"><SiteSearch />
<a class="pm-button site-icon-btn site-gh-link" data-variant="soft" data-tone="neutral" data-icon href="https://github.com/axxra/prismora" rel="noopener" aria-label="Prismora on GitHub" title="GitHub" innerHTML={icon(github)} />
{/* Opens the drawer below: by its command where the browser has invoker commands, by the click everywhere. */}
<span class="pm-indicator"><button class="pm-button site-icon-btn" type="button" data-variant="soft" data-tone="neutral" data-icon commandfor="site-settings" command="--open" aria-haspopup="dialog" aria-label="Display settings" title="Display settings" onClick={() => settingsPanel.value?.show?.()} innerHTML={icon(settings)} />{(changed.value) ? (<><span class="pm-indicator-badge" data-dot aria-hidden="true"></span></>) : null}</span>
{/* GitHub and Display settings sit together; the colour mode comes last, at the edge. */}
<span class="site-wide-only">{modeSwitch()}</span>
{/* Phones: flip the whole site between native-style (sheets, swipe, tab bar) and plain responsive web. */}
<pm-segmented class="site-phone-only layout-seg" label="Phone layout" value={prefs.value.mobile === 'native' ? 'native' : 'web'} onPm-change={(e: CustomEvent<{ value: string }>) => setOpt('mobile', e.detail.value)}><pm-segment value="native" title="Native style: bottom sheets, swipe, tab bar" aria-label="Native phone layout"><Raw html={icon(phone)} /><span class="site-seg-text">Native</span></pm-segment>{' '}
<pm-segment value="web" title="Web: responsive only" aria-label="Web phone layout"><Raw html={icon(globe)} /><span class="site-seg-text">Web</span></pm-segment></pm-segmented></div></div></header>
{/* Narrow screens on the web: the main nav in Prismora's drawer from the start edge. Narrow screens have no room
         for the version menu in the bar: its footer links to the list of versions. */}
<pm-drawer class="site-menu" id="site-menu" side="start" heading="Prismora" data-site-chrome>{mainNav(false)}{' '}
<a class="pm-nav-link nav-version" slot="footer" href="/docs/versioning#docs"><span class="pm-nav-label">v{VERSION}</span><span class="pm-nav-end pm-muted">Other versions</span></a></pm-drawer>
{/* Display settings: the title and the close button stay at the top, the fields scroll, Reset sits in the footer. */}
<pm-drawer class="site-settings" id="site-settings" data-site-chrome heading="Display settings" description="Changes apply instantly and are saved in this browser." side={settingsSheet.value ? 'bottom' : 'end'} ref={refTo(settingsPanel)}><div class="site-settings-fields">{/* Prismora's display settings (colour mode, theme, surface, corners, density, text size, motion, transition),
           driving the site's ThemeController; the site's own choices follow. Its Reset is the drawer's, below. */}
<pm-theme-settings themes={THEME_NAMES.filter((t) => t !== 'default').join(',')} controller={controller.value} defaultLabels={DEFAULT_LABEL}></pm-theme-settings>
{each(OPTIONS.filter((o) => SITE_ONLY.includes(o.key)), (o) => (<><div class="pm-field"><label class="pm-label" for={`set-${o.key}`}>{o.label}</label>
<select class="pm-select" id={`set-${o.key}`} data-size="sm" value={prefs.value[o.key] ?? ''} onChange={(e) => setOpt(o.key, (e.currentTarget as HTMLInputElement).value)}><option value="">{DEFAULT_LABEL[o.key] ?? 'Theme default'}</option>
{each(o.values, (v) => (<><option value={v}>{'names' in o ? (o.names as Record<string, string>)[v] : v}</option></>))}</select></div></>))}
<details class="pm-details site-fine" open={!!prefs.value.tune}><summary><span class="site-fine-title"><span>Fine-tune</span>{' '}
<small class="pm-muted">Light, shadows, borders{['flat', 'outline'].includes(surface.value) ? '' : `, ${surface.value}`}</small></span></summary>
<StyleControls id="tune" surface={surface.value} get={tuned} set={tune} /></details>
<div class="pm-field"><label class="pm-label" for="set-dir">Direction</label>
<select class="pm-select" id="set-dir" data-size="sm" value={dir.value} onChange={(e) => setDir((e.currentTarget as HTMLInputElement).value)}><option value="">Left to right</option>
<option value="rtl">Right to left (Arabic, Hebrew…)</option></select></div></div>
<button class="pm-button site-reset" slot="footer" type="button" data-variant="soft" data-size="sm" disabled={!changed.value} onClick={() => { setDir(''); void controller.value?.reset(); }}><Raw html={icon(rotateCcw)} />{' '}Reset to defaults
</button></pm-drawer></>
  )
}
