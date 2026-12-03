<script lang="ts">
  import '@prismora/css';
  // Every pairing is offered in Display settings; browsers download only the faces a page actually uses.
  import '@prismora/fonts/all.css';
  import '../site.css';
  import { page } from '$app/state';
  import { afterNavigate } from '$app/navigation';
  import { onMount } from 'svelte';
  import { THEME_NAMES } from '$lib/themes';
  import { FONT_PAIRINGS } from '@prismora/tokens';
  import type { ThemeController, ThemeState } from '@prismora/theme';
  import { fileText, grid, icon, layout, menu, monitor, moon, palette, rotateCcw, settings, sparkles, sun, x } from '@prismora/icons';

  let { data, children } = $props();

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

  onMount(async () => {
    await import('@prismora/elements/define');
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
  });

  /** Native-style phone layout is on (the `mobile` attribute, unless set to false/off/web). */
  const nativeMobile = () => { const m = document.documentElement.getAttribute('mobile'); return m !== null && !['false', 'off', 'web'].includes(m); };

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
  const changed = $derived(prefs.mode !== 'system' || !!prefs.theme || OPTIONS.some((o) => !!prefs[o.key]));

  const nav = [
    { href: '/docs', label: 'Docs', short: 'Docs', icon: icon(fileText) },
    { href: '/components', label: 'Components', short: 'Components', icon: icon(grid) },
    { href: '/generator', label: 'Theme generator', short: 'Generator', icon: icon(palette) },
    { href: '/docs/icons', label: 'Icons', short: 'Icons', icon: icon(sparkles) },
    { href: '/examples', label: 'Examples', short: 'Examples', icon: icon(layout) },
  ];
  /** Most specific nav link containing the current path (/docs/icons → Icons, not Docs). */
  const activeNav = $derived(nav.map((n) => n.href).filter((h) => page.url.pathname === h || page.url.pathname.startsWith(`${h}/`)).sort((a, b) => b.length - a.length)[0]);
</script>

<svelte:head>
  {@html `<style id="pm-site-themes">${data.themeCss}</style>`}
</svelte:head>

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

<a class="skip pm-button" href="#main">Skip to content</a>
<header class="site-header" data-surface={prefs.surface ? undefined : 'glass'}>
  <div class="pm-container bar">
    <button type="button" class="icon-btn menu-btn" popovertarget="site-menu" aria-label="Menu">{@html icon(menu)}</button>
    <a class="brand" href="/" aria-label="Prismora home">
      <img src="/mark.svg" alt="" width="30" height="30" />
      <span>prismora</span>
    </a>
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
    </nav>
    <span class="pm-spacer"></span>
    <div class="site-controls">
      <span class="wide-only">{@render modeSwitch('site-mode')}</span>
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
  <button type="button" class="pm-button reset" data-variant="soft" data-size="sm" disabled={!changed} onclick={() => controller?.reset()}>
    {@html icon(rotateCcw)} Reset to defaults
  </button>
</section>

<main id="main">
  {@render children()}
</main>

<footer class="site-footer">
  <div class="pm-container pm-cluster" style="justify-content: space-between">
    <span class="pm-muted pm-text-sm">Prismora — one seed, every theme. Built with Prismora on SvelteKit.</span>
    <span class="pm-cluster pm-text-sm">
      <a href="/llms.txt">llms.txt</a><a href="/docs/ai">AI &amp; MCP</a><a href="/generator">Generator</a>
    </span>
  </div>
</footer>
