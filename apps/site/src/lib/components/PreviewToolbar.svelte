<script lang="ts">
  /**
   * The controls of a live preview: device, phone layout (with the Phone and Tablet previews), colour mode,
   * appearance (theme, surface, corners, density) and full screen. Template and component pages share it.
   */
  import type { Snippet } from 'svelte';
  import Segmented from './Segmented.svelte';
  import PanelSheet, { openSheet } from './PanelSheet.svelte';
  import PreviewDialog, { plainPress } from './PreviewDialog.svelte';
  import { chrome } from '#lib/chrome.svelte.ts';
  import { icon } from '@prismora/icons';
  import { maximize2, monitor, moon, palette, smartphone, sun, tablet } from '#lib/site-icons.ts';
  import { DEVICES, type Device, type PreviewOptions } from '#lib/preview.ts';
  const DEVICE_ICONS = { desktop: monitor, tablet, phone: smartphone };
  import { THEME_NAMES } from '#lib/themes.ts';
  import { SURFACES } from '@prismora/theme';
  import { DENSITY_PRESETS, RADIUS_PRESETS } from '@prismora/tokens';

  let { device = $bindable(), options = $bindable(), picked = $bindable(false), defaults, fullScreen, title = 'Preview', extras, actions, layoutOnNarrow = true }: {
    device: Device; options: PreviewOptions;
    /** Whether a colour mode was chosen here; until then the preview follows the site's mode. */
    picked?: boolean;
    defaults: PreviewOptions;
    /** Address of the preview alone, with the current options. */
    fullScreen: string;
    /** The preview's name, the full-screen dialog's heading. */
    title?: string;
    /** More controls after the layout choice (the State control of a template). */
    extras?: Snippet;
    /** Buttons beside Appearance (a component page's Props). */
    actions?: Snippet;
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
  const optionLabel = (v: string, key?: string) => (v ? v[0]!.toUpperCase() + v.slice(1) : key === 'surface' ? 'Same as the site' : 'Theme default');
  const changed = $derived(CONTROLS.filter((c) => options[c.key] !== defaults[c.key]).length);
  function reset() { picked = false; options = { ...defaults, mode: siteMode(), mobile: options.mobile, state: options.state }; }

  let viewer = $state<PreviewDialog>();
  /** Full screen opens over the page; Ctrl/Cmd or the middle button (and the dialog's own link) give a new tab. */
  function full(e: MouseEvent) {
    if (!plainPress(e)) return;
    e.preventDefault();
    viewer?.open({ src: fullScreen, title });
  }
</script>

{#snippet appearance(withLayout = false)}
  <div class="pm-stack" style="--pm-gap: var(--pm-space-3)">
    {#if withLayout && device !== 'desktop'}
      <div class="pm-field"><span class="pm-label" aria-hidden="true">Layout</span>{@render layout()}</div>
    {/if}
    {#each CONTROLS as c}
      <div class="pm-field">
        <label class="pm-label" for="tp-{c.key}">{c.label}</label>
        <select id="tp-{c.key}" class="pm-select" data-size="sm" value={options[c.key]} onchange={(e) => ((options as unknown as Record<string, string>)[c.key] = e.currentTarget.value)}>
          {#each c.opts as o}<option value={o}>{optionLabel(o, c.key)}</option>{/each}
        </select>
      </div>
    {/each}
    <button type="button" class="pm-button" data-variant="ghost" data-tone="neutral" data-size="sm" onclick={reset} disabled={!changed}>Reset</button>
  </div>
{/snippet}

{#snippet layout()}
  <!-- Native app layouts are for touch devices: the choice shows with the Phone and Tablet previews. -->
  <div class="layout-mode" data-device={device} data-narrow={layoutOnNarrow ? '' : undefined}>
    <Segmented name="mobile" label="Layout" full bind:value={options.mobile} options={[
      { value: 'native', label: 'Native app', title: 'Tab bar or rail, back button, bottom sheets, pinned actions and swipe gestures' },
      { value: 'web', label: 'Responsive web', title: 'Menu drawer or icon sidebar, breadcrumbs and centred dialogs' },
    ]} />
  </div>
{/snippet}
{#snippet mode(icons = false)}
  <Segmented name="mode" label="Colour mode" full={!icons} bind:value={options.mode} onchange={() => (picked = true)} options={[
    { value: 'light', label: 'Light', icon: icons ? icon(sun) : undefined }, { value: 'dark', label: 'Dark', icon: icons ? icon(moon) : undefined }]} />
{/snippet}

{#if chrome.sidebar}
  <div class="toolbar-box"><div class="pm-toolbar toolbar" data-plain role="toolbar" aria-label="Preview">
    <div class="devices"><Segmented name="device" label="Device" bind:value={device} options={DEVICES.map((d) => ({ value: d.value, label: d.label, icon: icon(DEVICE_ICONS[d.value]) }))} /></div>
    {@render extras?.()}
    <span class="pm-toolbar-spacer"></span>
    {@render mode(true)}
    <button type="button" class="pm-button" data-variant="soft" data-tone="neutral" data-size="sm" popovertarget="appearance" id="appearance-btn" aria-label={changed ? `Appearance, ${changed} changed` : 'Appearance'}>
      {@html icon(palette)}<span class="btn-label">Appearance</span>{#if changed}<span class="pm-badge" data-variant="solid" data-size="md">{changed}</span>{/if}
    </button>
    {@render actions?.()}
    <a class="pm-button full" data-variant="soft" data-tone="neutral" data-size="sm" href={fullScreen} onclick={full} aria-haspopup="dialog" title="Full screen" aria-label="Full screen">
      {@html icon(maximize2)}<span class="btn-label">Full screen</span>
    </a>
    <!-- With a Tablet or Phone preview, its layout (native app or responsive web) is chosen here too. -->
    <pm-popover id="appearance" class="appearance">{@render appearance(true)}</pm-popover>
  </div></div>
{:else}
  <!-- A phone: one row of buttons. Layout, state, colour mode and appearance are one sheet that keeps the preview in
       sight above it; a component's props have their own. -->
  <div class="pm-toolbar toolbar narrow" data-plain role="toolbar" aria-label="Preview">
    <button type="button" class="pm-button" data-variant="soft" data-tone="neutral" data-size="sm" onclick={() => openSheet('appearance')} aria-haspopup="dialog" id="appearance-btn">
      {@html icon(palette)}<span>Preview</span>{#if changed}<span class="pm-badge" data-variant="solid" data-size="md">{changed}</span>{/if}
    </button>
    {@render actions?.()}
    <span class="pm-toolbar-spacer"></span>
    <a class="pm-button" data-variant="soft" data-tone="neutral" data-size="sm" data-icon href={fullScreen} onclick={full} aria-haspopup="dialog" aria-label="Full screen">
      {@html icon(maximize2)}
    </a>
    <PanelSheet id="appearance" title="Preview" sheet peek>
      <div class="sheet-group">
        {#if layoutOnNarrow}<div class="choice"><span class="pm-label" aria-hidden="true">Layout</span>{@render layout()}</div>{/if}
        {#if extras}<div class="choice">{@render extras()}</div>{/if}
        <div class="choice"><span class="pm-label" aria-hidden="true">Colour mode</span>{@render mode()}</div>
      </div>
      {@render appearance()}
    </PanelSheet>
  </div>
{/if}
<PreviewDialog bind:this={viewer} id="full-preview" {options} />

<style>
  .toolbar { gap: var(--pm-space-2); }
  /* One row: the switches are icons and never shrink. */
  .toolbar-box { container-type: inline-size; }
  /* As room runs out, Full screen and then the other buttons show their icon only (their aria-label names them). */
  @container (width < 38rem) { .toolbar .full :global(.btn-label) { display: none; } .toolbar .full { min-inline-size: var(--pm-control-height-sm); justify-content: center; } }
  @container (width < 31rem) {
    .toolbar :global(.btn-label) { display: none; }
    .toolbar :global(.pm-button:has(.btn-label)) { min-inline-size: var(--pm-control-height-sm); justify-content: center; }
  }
  /* A phone: the buttons are their icons, so the row fits one line. */
  @media (width < 40rem) {
    .toolbar :global(.btn-label) { display: none; }
    .toolbar :global(.pm-button:has(.btn-label)) { min-inline-size: var(--pm-control-height-sm); justify-content: center; }
  }
  .appearance { inline-size: min(100vw - 2 * var(--pm-space-4), 17rem); }
  /* In the sheet: each choice on its own line, as wide as the sheet. */
  .sheet-group { display: grid; gap: var(--pm-space-3); padding-block-end: var(--pm-space-3); border-block-end: var(--pm-border-width, 1px) solid var(--pm-sf-border); }
  .choice { display: grid; gap: var(--pm-space-1-5, .375rem); }
  .choice:empty { display: none; }
  .layout-mode[data-device='desktop'] { display: none; }
  /* Narrow screens are already a phone or tablet: no device switch, the preview uses the real width. */
  @media (width < 52rem) {
    .layout-mode[data-device='desktop'][data-narrow] { display: block; }
    .devices { display: none; }
  }
</style>
