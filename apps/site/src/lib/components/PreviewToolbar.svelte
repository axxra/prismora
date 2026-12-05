<script lang="ts">
  /**
   * The controls of a live preview: device, phone layout (with the Phone and Tablet previews), colour mode,
   * appearance (theme, surface, corners, density) and full screen. Template and component pages share it.
   */
  import type { Snippet } from 'svelte';
  import Segmented from './Segmented.svelte';
  import { DEVICES, type Device, type PreviewOptions } from '#lib/preview.ts';
  import { THEME_NAMES } from '#lib/themes.ts';
  import { SURFACES } from '@prismora/theme';
  import { DENSITY_PRESETS, RADIUS_PRESETS } from '@prismora/tokens';

  let { device = $bindable(), options = $bindable(), picked = $bindable(false), defaults, fullScreen, extras, layoutOnNarrow = true }: {
    device: Device; options: PreviewOptions;
    /** Whether a colour mode was chosen here; until then the preview follows the site's mode. */
    picked?: boolean;
    defaults: PreviewOptions;
    /** Address of the preview alone, with the current options. */
    fullScreen: string;
    /** More controls after the layout choice (the State control of a template). */
    extras?: Snippet;
    /** On a narrow screen the page is already a phone: offer the layout choice there without a device. */
    layoutOnNarrow?: boolean;
  } = $props();

  // The preview starts in the site's own mode and follows it until a mode is picked here.
  const siteMode = () => (document.documentElement.dataset.mode as 'light' | 'dark' | undefined) ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  $effect(() => {
    const follow = () => { if (!picked) options.mode = siteMode(); };
    follow();
    const seen = new MutationObserver(follow);
    seen.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });
    const mq = matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', follow);
    return () => { seen.disconnect(); mq.removeEventListener('change', follow); };
  });

  const CONTROLS = [
    { key: 'theme', label: 'Theme', opts: THEME_NAMES },
    { key: 'surface', label: 'Surface', opts: ['', ...SURFACES] },
    { key: 'radius', label: 'Corners', opts: ['', ...Object.keys(RADIUS_PRESETS)] },
    { key: 'density', label: 'Density', opts: ['', ...Object.keys(DENSITY_PRESETS)] },
  ] as const;
  /** No surface picked means the one the site is in (Display settings), so a preview matches the page around it. */
  const title = (v: string, key?: string) => (v ? v[0]!.toUpperCase() + v.slice(1) : key === 'surface' ? 'Same as the site' : 'Theme default');
  const changed = $derived(CONTROLS.filter((c) => options[c.key] !== defaults[c.key]).length);
  function reset() { picked = false; options = { ...defaults, mode: siteMode(), mobile: options.mobile, state: options.state }; }
</script>

<div class="toolbar">
  <div class="devices"><Segmented name="device" label="Device" bind:value={device} options={DEVICES} /></div>
  <!-- Native app layouts are for touch devices: the choice shows with the Phone and Tablet previews. -->
  <div class="layout-mode" data-device={device} data-narrow={layoutOnNarrow ? '' : undefined}>
    <Segmented name="mobile" label="Layout" bind:value={options.mobile} options={[
      { value: 'native', label: 'Native app', title: 'Tab bar or rail, back button, bottom sheets, pinned actions and swipe gestures' },
      { value: 'web', label: 'Responsive web', title: 'Menu drawer or icon sidebar, breadcrumbs and centred dialogs' },
    ]} />
  </div>
  {@render extras?.()}
  <span class="pm-spacer"></span>
  <Segmented name="mode" label="Colour mode" bind:value={options.mode} onchange={() => (picked = true)} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
  <button type="button" class="pm-button" data-variant="soft" data-tone="neutral" data-size="sm" popovertarget="appearance" id="appearance-btn">
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h10M18 18h2"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="18" r="2"/></svg>
    Appearance{#if changed}<span class="pm-badge" data-variant="solid" data-size="md">{changed}</span>{/if}
  </button>
  <pm-popover id="appearance" class="appearance">
    <div class="pm-stack" style="--pm-gap: var(--pm-space-3)">
      {#each CONTROLS as c}
        <div class="pm-field">
          <label class="pm-label" for="tp-{c.key}">{c.label}</label>
          <select id="tp-{c.key}" class="pm-select" data-size="sm" value={options[c.key]} onchange={(e) => ((options as unknown as Record<string, string>)[c.key] = e.currentTarget.value)}>
            {#each c.opts as o}<option value={o}>{title(o, c.key)}</option>{/each}
          </select>
        </div>
      {/each}
      <button type="button" class="pm-button" data-variant="ghost" data-tone="neutral" data-size="sm" onclick={reset} disabled={!changed}>Reset</button>
    </div>
  </pm-popover>
  <a class="pm-button" data-variant="soft" data-tone="neutral" data-size="sm" href={fullScreen} target="_blank" rel="noopener">
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>
    Full screen
  </a>
</div>

<style>
  .toolbar { display: flex; flex-wrap: wrap; gap: var(--pm-space-2) var(--pm-space-3); align-items: center; }
  .toolbar .pm-button { gap: .45em; }
  .appearance { inline-size: min(100vw - 2rem, 16rem); padding: var(--pm-space-4); }
  .layout-mode[data-device='desktop'] { display: none; }
  /* Narrow screens are already a phone or tablet: no device switch, the preview uses the real width. */
  @media (width < 52rem) {
    .layout-mode[data-device='desktop'][data-narrow] { display: block; }
    .devices { display: none; }
  }
</style>
