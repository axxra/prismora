import { computed, onMount, signal } from 'fyrqo'
import { attach, each, state, watch, refTo } from '#lib/reactive.ts'
import { page, afterNavigate, beforeNavigate } from '#lib/app-state.ts'
import { SITE_SURFACE, THEME_NAMES } from '#lib/themes.ts'
import { SiteSearch } from '#lib/components/SiteSearch.tsx'
import { VersionMenu } from '#lib/components/VersionMenu.tsx'
import { closeSheet, openSheet } from '#lib/components/PanelSheet.tsx'
import { LATEST_SITE, isVersionList, mergeLatest, versionList, type VersionList } from '#lib/versions.ts'
import { FONT_PAIRINGS } from '@prismora/elements/tokens'
import { SURFACES, THEME_TRANSITIONS, type StyleControl, ThemeController, type ThemeState } from '@prismora/elements/theme'
import { TuningPanel, colour, setColour } from '#lib/components/TuningPanel.tsx'
import { Segmented } from '#lib/components/Segmented.tsx'
import { applyColour, exportConfig, exportCss, loadColour } from '#lib/tuning.ts'
import { icon } from '@prismora/icons'
import { download, fileText, github, globe, grid, layout, menu, palette, phone, rotateCcw, settings } from '#lib/site-icons.ts'
import { REPO_URL, VERSION, versionLine } from '@prismora/elements/version'
import { chrome, drawnNative, shownPath } from '#lib/chrome.ts'
import { samePrefs } from '#lib/prefs.ts'
import { registerElements } from '#lib/elements.ts'
import { watchPairingFonts } from '#lib/other-fonts.ts'
import { Raw } from '#lib/components/Raw.tsx'
import { followNavigation } from '@prismora/elements/app-transition'

/** Every user-adjustable option. `''` means "the theme's default". Saved in this browser and restored before first paint. */
  const OPTIONS = [
    { key: 'font', label: 'Font', values: Object.keys(FONT_PAIRINGS), names: Object.fromEntries(Object.entries(FONT_PAIRINGS).map(([k, p]) => [k, p.label])) },
    { key: 'surface', label: 'Surface', values: SURFACES },
    { key: 'textSize', label: 'Text size', values: ['sm', 'md', 'lg', 'xl'], names: { sm: 'Small', md: 'Medium', lg: 'Large', xl: 'Extra large' } },
    { key: 'motion', label: 'Motion', values: ['full'] },
    { key: 'transition', label: 'Theme transition', values: THEME_TRANSITIONS, names: { fade: 'Fade', circle: 'Circle from where you click', wipe: 'Wipe across', prism: 'Prism sweep', blur: 'Blur and focus', none: 'None (instant)' } },
    { key: 'mobile', label: 'Phone layout', values: ['native', 'web'], names: { native: 'Native style (sheets, swipe, tab bar)', web: 'Web (responsive only)' } },
  ] as const;
  type OptKey = (typeof OPTIONS)[number]['key'];

/** The discrete choices of Display settings, each a list: the rest of the panel is sliders and colours. */
const PICKS: readonly OptKey[] = ['surface', 'font', 'transition'];
/** What the empty choice of an option means, where "Theme default" does not say enough. */
const DEFAULT_LABEL: Partial<Record<OptKey, string>> = { transition: 'Default (circle after a click, else fade)', font: 'Theme default (Inter)', surface: `Theme default (${SITE_SURFACE})` };
/** The id of each list, as the tests and the labels know it. */
const PICK_ID: Record<string, string> = { surface: 'ts-surface', font: 'set-font', transition: 'ts-transition' };

/**
 * What `<pm-theme-switch>` draws for each choice, in its order: the stand-in in the header shows the same three until
 * the element is defined (tests/site.test.ts compares them with the element's own).
 */
const MODE_DRAWINGS = [
  ['light', 'M12 3v2M12 19v2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M3 12h2M19 12h2M5.6 18.4L7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'],
  ['dark', 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z'],
  ['system', 'M4 5h16v11H4zM9 20h6M12 16v4'],
] as const;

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
    const outdated = computed(() => props.archive && (!versions.value.latest || versionLine(versions.value.latest) !== versionLine(VERSION)));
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
    /**
     * The native-style phone layout is on. Until the saved choices are read (the theme code loads after the page has
     * started) it is what the page was drawn with: the no-flash script put the choice on `<html>` before the first
     * paint, so nothing that follows it is drawn one way and then the other. Read in the browser only.
     */
    const native = () => controller.value ? prefs.value.mobile === 'native' : drawnNative();
    /** The surface the site is drawn on: the visitor's choice, else the site's default. */
    const surface = computed(() => prefs.value.surface ?? SITE_SURFACE);

    /** Display settings: Prismora's drawer. At the end edge on wide screens, a bottom sheet (swipe down to close) on phones. */
    const settingsPanel = state<(HTMLElement & { show?: () => void }) | undefined>();
    // Saved colours apply to the whole page, including visits that never open the drawer.
    onMount(() => { colour.value = loadColour(); });
    watch(() => { applyColour(colour.value); });
    const settingsReady = state(false);
    watch(() => {
      const panel = settingsPanel.value;
      if (!panel) return;
      const mount = () => { settingsReady.value = true; };
      if (panel.hasAttribute('open')) mount();
      else panel.addEventListener('pm-open', mount, { once: true });
      return () => panel.removeEventListener('pm-open', mount);
    });
    const settingsSheet = state(false);
    // Every phone, and every phone-sized screen (tablets held upright included) in native mode.
    watch(() => {
      const sheets = native();
      const phone = matchMedia('(width < 40rem)');
      const narrow = matchMedia('(width < 52rem)');

      const fit = () => {
        settingsSheet.value = phone.matches || narrow.matches && sheets;
      };

      fit();
      phone.addEventListener('change', fit);
      narrow.addEventListener('change', fit);
      return () => { phone.removeEventListener('change', fit); narrow.removeEventListener('change', fit); };
    });



    /** Text direction for trying right-to-left layouts. A site setting (apps set `dir` on <html> from the user's language). */
    const dir = state<'' | 'rtl'>('');
    const setDir = (v: string) => {
      dir.value = v === 'rtl' ? 'rtl' : '';
      document.documentElement.dir = dir.value || 'ltr';
      try { if (dir.value) localStorage.setItem('pm-site-dir', dir.value); else localStorage.removeItem('pm-site-dir'); } catch { /* storage blocked: applies for this visit */ }
    };

    beforeNavigate((navigation) => {
      if (navigation.to.pathname !== navigation.from.pathname) {
        // A link followed from the menus closes them at the tap, as an app does, not once the next page has loaded.
        for (const id of ['site-menu', 'doc-menu-sheet']) closeSheet(id);
      }
    });

    // The router cross-fades between pages (view transitions): Prismora's page-change animation (the page moves, the
    // header and the page list stay) and its busy bar follow the router's own start and end events.
    onMount(() => followNavigation({
      start: 'fyrqo:navigate-start',
      end: ['fyrqo:navigate-end', 'fyrqo:navigate-cancel', 'fyrqo:navigate-error'],
      isPageChange: (e) => {
        const detail: unknown = e instanceof CustomEvent ? e.detail : undefined;
        const path = (k: string) => (detail && typeof detail === 'object' && k in detail ? Reflect.get(detail, k) : undefined);
        const from = path('from'); const to = path('to');
        return !props.bare && from instanceof URL && to instanceof URL && from.pathname !== to.pathname;
      },
    }));

    /**
     * Start-up: the elements this page shows (and the icons they name), the saved theme and the sheets. The page
     * answers to input once it is through.
     */
    // Which step of the start-up is under way: a test that waits for `data-hydrated` names it when it never comes.
    const step = (name: string) => { document.documentElement.dataset.startup = name; };
    let stopped = false;
    let saved: ThemeController | undefined;
    async function start() {
      step('elements');
      await registerElements();
      if (stopped) return;
      step('theme');
      try { if (!props.bare && localStorage.getItem('pm-site-dir') === 'rtl') setDir('rtl'); } catch { /* storage blocked */ }
      if (props.bare) return;
      saved = new ThemeController();
      // One-time move of the old separate surface key into the saved preferences.
      try {
        const legacy = localStorage.getItem('pm-surface');
        if (legacy) {
          if (!saved.state.surface && legacy !== SITE_SURFACE) await saved.set({ surface: legacy });
          localStorage.removeItem('pm-surface');
        }
      } catch { /* storage blocked: the controller still applies changes for this visit */ }
      if (stopped) return;
      // The first call hands over what was saved. For a visitor who saved nothing that is what the page already
      // shows, and it is not written again: everything that reads the choices would be drawn a second time.
      saved.subscribe((s) => { if (!samePrefs(prefs.peek(), s)) prefs.value = s; });
      // The choices first, then the controller: what waits for it (`native()`, the switches) reads them at once.
      controller.value = saved;
    }
    // `data-hydrated` tells the tests the page is ready: a slow browser needs longer than any fixed pause. Ready
    // includes the fonts of the pairings the page uses, which are asked for at once and held up by nothing else.
    onMount(() => {
      const fonts = watchPairingFonts();
      void start().then(() => { if (!stopped) step('fonts'); return fonts; }).then(() => {
        if (stopped) return;
        step('done');
        document.documentElement.dataset.hydrated = '';
      });
      return () => { stopped = true; saved?.dispose(); };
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
    const changed = computed(() => prefs.value.mode !== 'system' || !!prefs.value.theme || !!dir.value || !!prefs.value.tune || OPTIONS.some((o) => !!prefs.value[o.key]) || Object.keys(colour.value).length > 0);
    /** Everything back to the defaults: the theme's choices and tuning, the colours, the direction. */
    const resetAll = () => { setDir(''); setColour({ seed: undefined, neutralChroma: undefined, contrast: undefined, tokens: undefined }); void controller.value?.reset(); };
    /** The panel's values to take into an app: as CSS, and as a theme config with the colours. */
    const css = computed(() => exportCss(prefs.value.tune, colour.value));
    const config = computed(() => exportConfig(prefs.value.tune, colour.value));
    // Fine-tuning: the style controls (light, shadows, borders, the surface's own), saved with the other choices.
    const tuned = (c: StyleControl) => { const v = prefs.value.tune?.[c.token]; return v === undefined ? undefined : parseFloat(v); };
    const tune = (c: StyleControl, value: number | null) => void controller.value?.tune({ [c.token]: value });

    const nav = [
      { href: '/docs', label: 'Docs', short: 'Docs', icon: icon(fileText) },
      { href: '/components', label: 'Components', short: 'Components', icon: icon(grid) },
      { href: '/generator', label: 'Theme generator', short: 'Generator', icon: icon(palette) },
      { href: '/examples', label: 'Templates', short: 'Templates', icon: icon(layout) },
    ];
    // The widths the sidebars and menus of the pages lay themselves out by (the header's own layout is site.css's).
    watch(() => {
      const wide = matchMedia('(width >= 60rem)');
      const side = matchMedia('(width >= 52rem)');
      const toc = matchMedia('(width >= 80rem)');
      const fit = () => { chrome.wide = wide.matches; chrome.sidebar = side.matches; chrome.toc = toc.matches; };
      fit();
      for (const mq of [wide, side, toc]) mq.addEventListener('change', fit);
      return () => { for (const mq of [wide, side, toc]) mq.removeEventListener('change', fit); };
    });
    watch(() => { chrome.native = native(); });
    /** Most specific nav link containing the page shown (or being opened). */
    const activeNav = computed(() => { const path = shownPath(); return nav.map((n) => n.href).filter((h) => path === h || path.startsWith(`${h}/`)).sort((a, b) => b.length - a.length)[0]; });
  /**
   * The main nav, drawn one way: `top` is the row in the bar, `bar` the bottom tab bar of the native phone layout
   * (an icon over a short label), `list` the list in the menu drawer. Which one shows depends on the width and on a
   * saved choice, and neither is known where the page is rendered: the page holds all three and site.css shows one
   * (the others are `display: none`, so assistive technology meets one main nav too). Nothing here is picked by a
   * script: markup that was, was drawn once as served and again when the page started.
   */
  const mainNav = (as: 'top' | 'bar' | 'list') => (<><nav class="pm-nav" aria-label="Main" data-top={as === 'top' ? '' : undefined} data-bar={as === 'bar' ? '' : undefined}><div class="pm-nav-list" role="list">{each(nav, (item) => (<><div class="pm-nav-item" role="listitem"><a class="pm-nav-link" href={item.href} aria-current={item.href === activeNav.value ? 'page' : undefined} data-top={as === 'top' ? '' : undefined} data-bar={as === 'bar' ? '' : undefined}>{/* The row is words alone. */}{as === 'top' ? null : (<><span class="pm-nav-icon" aria-hidden="true" innerHTML={item.icon} />{' '}</>)}
<span class="pm-nav-label">{as === 'bar' ? item.short : item.label}</span></a></div></>))}</div></nav></>)
  /**
   * Prismora's light / dark / system switch, driving the site's ThemeController (the change grows from the tap).
   * The element draws in its shadow root, so the served page has an empty box where it will be: inside it is the same
   * control as plain markup (Prismora's segmented classes, the element's own three drawings), which shows until the
   * element is defined and is not drawn after (a shadow root without a slot hides the element's children). Which
   * choice is the checked one is site.css's, from `data-mode` on `<html>`, as the element reads it when it starts.
   * Handing it the controller redraws nothing: the controller holds the mode the page was drawn with.
   */
  const modeSwitch = () => (<><pm-theme-switch ref={attach((el: HTMLElement & { controller?: ThemeController }) => { const c = controller.value; if (c) el.controller = c; })}><span class="pm-segmented site-mode-standin" data-size="md" aria-hidden="true">{each(MODE_DRAWINGS, ([mode, path]) => (<><span class="pm-segment" data-choice={mode}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={path}></path></svg></span></>))}</span></pm-theme-switch></>)
  if (props.bare) return null
  return (
    <>{(outdated.value) ? (<><pm-banner class="site-old-version" tone="warning" label="Version notice">
This is the documentation of{' '}<strong>Prismora{' '}{versionLine(VERSION)}</strong>{' '}(v{VERSION}), an earlier version.{' '}
<a class="pm-button" slot="actions" data-variant="soft" data-tone="warning" data-size="sm" href={`${LATEST_SITE}${page.url.pathname}`}>{versions.value.latest ? `See this page for v${versions.value.latest}` : 'See this page for the latest version'}</a></pm-banner></>) : null}
{/* Prismora's app bar (class="pm-app-bar") with its nav (class="pm-nav"): a row on wide screens, a slide-in panel
       on narrow ones on the web, the bottom tab bar in native mode. */}
<header class="pm-app-bar site-header" data-site-chrome><div class="pm-container site-bar"><button class="pm-app-bar-btn site-menu-btn" type="button" aria-haspopup="dialog" aria-label="Menu" onClick={() => openSheet('site-menu')} innerHTML={icon(menu)} />
<div class="site-brand-group"><a class="pm-brand brand" href="/" aria-label="Prismora home"><img src="/mark.svg" alt="" width="30" height="30" />{' '}
<span class="pm-brand-name">prismora</span></a>{' '}
<span class="site-wide-only"><VersionMenu list={versions.value} current={VERSION} archive={props.archive} /></span></div>
{/* The main nav: a row in the bar on wide screens, the bottom tab bar in native mode; on narrow screens on the
           web it is in the drawer below. All three are always in the page and site.css shows one, by the width and by
           the phone layout saved on <html>, so the first paint is the final one on every screen (the server knows
           neither). */}
<div class="site-nav" id="site-nav">{mainNav('top')}{mainNav('bar')}</div>
<span class="pm-app-bar-space"></span>
<div class="site-controls"><SiteSearch />
<a class="pm-button site-icon-btn site-gh-link" data-variant="soft" data-tone="neutral" data-icon href={REPO_URL} rel="noopener" aria-label="Prismora on GitHub" title="GitHub" innerHTML={icon(github)} />
{/* Opens the drawer below: by its command where the browser has invoker commands, by the click everywhere. */}
<span class="pm-indicator"><button class="pm-button site-icon-btn" type="button" data-variant="soft" data-tone="neutral" data-icon commandfor="site-settings" command="--open" aria-haspopup="dialog" aria-label="Display settings" title="Display settings" onClick={() => settingsPanel.value?.show?.()} innerHTML={icon(settings)} />{/* A choice is saved: always in the page, shown by site.css from the attributes the choices are on <html>. */}<span class="pm-indicator-badge site-changed-dot" data-dot aria-hidden="true"></span></span>
{/* GitHub and Display settings sit together; the colour mode comes last, at the edge. */}
<span class="site-wide-only">{modeSwitch()}</span>
{/* Phones: flip the whole site between native-style (sheets, swipe, tab bar) and plain responsive web. The choice
           is handed over as a property once the page has started, not written in the markup: the server does not know
           it. Until the element is defined, site.css draws the checked choice from `mobile` on <html>. */}
<pm-segmented class="site-phone-only site-layout-seg" label="Phone layout" ref={attach((el: HTMLElement & { value?: string }) => { el.value = native() ? 'native' : 'web'; })} onPm-change={(e: CustomEvent<{ value: string }>) => setOpt('mobile', e.detail.value)}><pm-segment value="native" title="Native style: bottom sheets, swipe, tab bar" aria-label="Native phone layout"><Raw html={icon(phone)} /><span class="site-seg-text">Native</span></pm-segment>{' '}
<pm-segment value="web" title="Web: responsive only" aria-label="Web phone layout"><Raw html={icon(globe)} /><span class="site-seg-text">Web</span></pm-segment></pm-segmented></div></div></header>
{/* Narrow screens on the web: the main nav in Prismora's drawer from the start edge. Narrow screens have no room
         for the version menu in the bar: its footer links to the list of versions. */}
<pm-drawer class="site-menu" id="site-menu" side="start" heading="Prismora" data-site-chrome>{mainNav('list')}{' '}
<a class="pm-nav-link nav-version" slot="footer" href="/docs/versioning#docs"><span class="pm-nav-label">v{VERSION}</span><span class="pm-nav-end pm-muted">Other versions</span></a></pm-drawer>
{/* Display settings: the title and the close button stay at the top, the fields scroll, Reset sits in the footer. */}
<pm-drawer class="site-settings" id="site-settings" data-site-chrome heading="Display settings" description="Changes apply instantly and are saved in this browser." side={settingsSheet.value ? 'bottom' : 'end'} ref={refTo(settingsPanel)}>{settingsReady.value ? (<><div class="site-settings-fields">{/* One panel: the few choices that are a list (mode, theme, surface,
           font, theme transition, direction, phone layout) first, then every parameter as a slider or a colour field,
           grouped. Reset and Export are the drawer's footer. */}
<fieldset class="site-look"><legend>Look</legend>
<div class="pm-field"><span class="pm-label" id="ts-mode-label">Colour mode</span>
<Segmented name="ts-mode" label="Colour mode" value={prefs.value.mode ?? 'system'} full options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'System' }]} onchange={(v) => void controller.value?.set({ mode: v === 'light' || v === 'dark' ? v : 'system' })} /></div>
<div class="pm-field"><label class="pm-label" for="ts-theme">Theme</label>
<select class="pm-select" id="ts-theme" data-size="sm" value={prefs.value.theme ?? ''} onChange={(e) => void controller.value?.set({ theme: (e.currentTarget as HTMLSelectElement).value || null })}><option value="">Default</option>
{each(THEME_NAMES.filter((t) => t !== 'default'), (t) => (<><option value={t}>{t[0]!.toUpperCase() + t.slice(1)}</option></>))}</select></div>
{each(OPTIONS.filter((o) => PICKS.includes(o.key)), (o) => (<><div class="pm-field"><label class="pm-label" for={PICK_ID[o.key]}>{o.label}</label>
<select class="pm-select" id={PICK_ID[o.key]} data-size="sm" value={prefs.value[o.key] ?? ''} onChange={(e) => setOpt(o.key, (e.currentTarget as HTMLSelectElement).value)}><option value="">{DEFAULT_LABEL[o.key] ?? 'Theme default'}</option>
{each(o.values, (v) => (<><option value={v}>{'names' in o ? (o.names as Record<string, string>)[v] : v[0]!.toUpperCase() + v.slice(1)}</option></>))}</select></div></>))}
<div class="pm-field"><label class="pm-label" for="set-dir">Direction</label>
<select class="pm-select" id="set-dir" data-size="sm" value={dir.value} onChange={(e) => setDir((e.currentTarget as HTMLSelectElement).value)}><option value="">Left to right</option>
<option value="rtl">Right to left (Arabic, Hebrew…)</option></select></div>
<div class="pm-field"><span class="pm-label">Phone layout</span>
<Segmented name="set-mobile" label="Phone layout" value={prefs.value.mobile ?? 'auto'} full options={[{ value: 'auto', label: 'Page default' }, { value: 'native', label: 'Native', title: 'Native style: bottom sheets, swipe, tab bar' }, { value: 'web', label: 'Web', title: 'Web: responsive only' }]} onchange={(v) => setOpt('mobile', v === 'auto' ? '' : v)} /></div>
</fieldset>
<TuningPanel surface={surface.value} get={tuned} set={tune} textSize={prefs.value.textSize} setTextSize={(v) => setOpt('textSize', v ?? '')} motion={prefs.value.motion} setMotion={(v) => setOpt('motion', v ?? '')} /></div>
<div class="site-settings-foot" slot="footer"><button class="pm-button site-reset" type="button" data-variant="soft" data-size="sm" disabled={!changed.value} onClick={resetAll}><Raw html={icon(rotateCcw)} />{' '}Reset to defaults</button>{' '}
<button class="pm-button site-export" type="button" data-variant="soft" data-size="sm" popovertarget="site-export"><Raw html={icon(download)} />{' '}Export</button>
<div class="pm-popover site-export-pop" id="site-export" popover="auto" data-transition="slide-up"><div class="site-export-body"><p class="pm-caption">The values of this panel as CSS for your stylesheet, or as a theme config with the colours.</p>
<div class="pm-cluster"><pm-copy-button value={css.value} label="Copy CSS" variant="soft" size="sm" show-label></pm-copy-button>{' '}
<pm-copy-button value={config.value} label="Copy theme config" variant="soft" size="sm" show-label></pm-copy-button></div>
<pre class="site-export-out" tabindex="0" aria-label="The values as CSS"><code>{css.value}</code></pre></div></div></div></>) : null}</pm-drawer></>
  )
}
