import './PreviewToolbar.css'
import { computed, untrack } from 'fyrqo'
import { bindable, lens, watch, each, bindTo } from '#lib/reactive.ts'
import type { Snippet } from '#lib/snippet.ts'
import { Segmented } from './Segmented.tsx'
import { PanelSheet, openSheet } from './PanelSheet.tsx'
import { PreviewDialog, openPreview, plainPress } from './PreviewDialog.tsx'
import { icon } from '@prismora/icons'
import { maximize2, monitor, moon, palette, smartphone, sun, tablet } from '#lib/site-icons.ts'
import { DEVICES, PREVIEW_TUNES, type Device, type PreviewOptions } from '#lib/preview.ts'
import { THEME_NAMES } from '#lib/themes.ts'
import { useSiteMode } from '#lib/site-mode.ts'
import { SURFACES } from '@prismora/elements/theme'
import { Raw } from '#lib/components/Raw.tsx'

export function PreviewToolbar(props: {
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
    /** Buttons beside Appearance (a component page's Props), drawn in the wide and in the narrow toolbar. */
    actions?: Snippet<[narrow: boolean]>;
    /** On a narrow screen the page is already a phone: offer the layout choice there without a device. */
    layoutOnNarrow?: boolean;
  }) {
  /**
     * The controls of a live preview: device, phone layout (with the Phone and Tablet previews), colour mode,
     * appearance (theme, surface, corners, density) and full screen. Template and component pages share it.
     */
    
    
    
    
    
    
    
    
    const DEVICE_ICONS = { desktop: monitor, tablet, phone: smartphone };
    
    
    

    const device = bindable(() => props.device);
  const options = bindable(() => props.options);
  const picked = bindable(() => props.picked, false);

    // The preview starts in the site's own mode and follows it until a mode is picked here.
    const site = useSiteMode();
    watch(() => {
      const mode = site.current;
      untrack(() => { if (!picked.value) options.value.mode = mode; });
    });

    const CONTROLS = [
      { key: 'theme', label: 'Theme', opts: THEME_NAMES },
      { key: 'surface', label: 'Surface', opts: ['', ...SURFACES] },
    ] as const;
    /** Corners and density are numbers (the theme's parameters): a slider each, '' until moved. */
    const TUNES = [{ key: 'radius', label: 'Corners' }, { key: 'density', label: 'Density' }] as const;
    /** No surface picked means the one the site is in (Display settings), so a preview matches the page around it. */
    const optionLabel = (v: string, key?: string) => (v ? v[0]!.toUpperCase() + v.slice(1) : key === 'surface' ? 'Same as the site' : 'Theme default');
    const changed = computed(() => [...CONTROLS, ...TUNES].filter((c) => options.value[c.key] !== props.defaults[c.key]).length);
    function reset() { picked.value = false; options.value = { ...props.defaults, mode: site.current, mobile: options.value.mobile, state: options.value.state }; }

    /** Full screen opens over the page; Ctrl/Cmd or the middle button (and the dialog's own link) give a new tab. */
    function full(e: MouseEvent) {
      if (!plainPress(e)) return;
      e.preventDefault();
      openPreview({ src: props.fullScreen, title: (props.title ?? 'Preview') }, 'full-preview');
    }
  // The trigger anchors the popover. An overlaid count keeps its width fixed during a drag.
  const count = () => changed.value ? (
    <span class="pm-indicator-badge" data-size="sm" aria-hidden="true">{changed.value}</span>
  ) : null
  const appearance = (withLayout = false, ids = 'tp') => (<><div class="pm-stack s-preview-toolbar" style="--pm-gap: var(--pm-space-3)">{(withLayout && device.value !== 'desktop') ? (<><div class="pm-field"><span class="pm-label" aria-hidden="true">Layout</span>{layout()}</div></>) : null}
{each(CONTROLS, (c) => (<><div class="pm-field"><label class="pm-label" for={`${ids}-${c.key}`}>{c.label}</label>
<select class="pm-select" id={`${ids}-${c.key}`} data-size="sm" value={options.value[c.key]} onChange={(e) => (options.value[c.key] = (e.currentTarget as HTMLSelectElement).value)}>{each(c.opts, (o) => (<><option value={o}>{optionLabel(o, c.key)}</option></>))}</select></div></>))}
  {each(TUNES, ({ key, label }) => {
    const control = PREVIEW_TUNES[key];
    if (!control) return null;
    const id = `${ids}-${key}`;
    // Read the option in the bindings. Reading it while building the list replaces the
    // native range on its first input event, ending the drag and losing keyboard focus.
    const value = () => options.value[key] === '' ? control.default : Number(options.value[key]);
    return (
      <div class="pm-field">
        <div class="tune-head">
          <label class="pm-label" for={id}>{label}</label>
          <output class="pm-muted" for={id}>{options.value[key] === '' ? 'Theme default' : control.unit === 'px' ? `${value()} px` : `${value()}×`}</output>
        </div>
        <input class="pm-slider" type="range" id={id} min={control.min} max={control.max} step={control.step}
          value={value()} style={`--pm-value: ${((value() - control.min) / (control.max - control.min)) * 100}%`}
          onInput={(e) => (options.value[key] = (e.currentTarget as HTMLInputElement).value)} />
      </div>
    );
  })}
<button class="pm-button" type="button" data-variant="ghost" data-tone="neutral" data-size="sm" onClick={reset} disabled={!changed.value}>Reset</button></div></>)
  const layout = () => (<>{/* Native app layouts are for touch devices: the choice shows with the Phone and Tablet previews. */}
<div class="layout-mode s-preview-toolbar" data-device={device.value} data-narrow={(props.layoutOnNarrow ?? true) ? '' : undefined}><Segmented name="mobile" label="Layout" full value={lens(() => options.value.mobile, (v) => (options.value.mobile = v))} options={[
      { value: 'native', label: 'Native app', title: 'Tab bar or rail, back button, bottom sheets, pinned actions and swipe gestures' },
      { value: 'web', label: 'Responsive web', title: 'Menu drawer or icon sidebar, breadcrumbs and centred dialogs' },
    ]} /></div></>)
  const mode = (icons = false) => (<><Segmented name="mode" label="Colour mode" full={!icons} value={lens(() => options.value.mode, (v) => (options.value.mode = v))} onchange={() => (picked.value = true)} options={[
    { value: 'light', label: 'Light', icon: icons ? icon(sun) : undefined }, { value: 'dark', label: 'Dark', icon: icons ? icon(moon) : undefined }]} /></>)
  return (
    <>


{/* Both toolbars are in the page and CSS shows one by the width (site.css), so the first paint fits the screen. */}
<div class="toolbar-box s-preview-toolbar site-from-52"><div class="pm-toolbar toolbar" data-plain role="toolbar" aria-label="Preview"><div class="devices"><Segmented name="device" label="Device" value={bindTo(device)} options={DEVICES.map((d) => ({ value: d.value, label: d.label, icon: icon(DEVICE_ICONS[d.value]) }))} /></div>
{props.extras?.()}{' '}
<span class="pm-toolbar-spacer"></span>{' '}
{mode(true)}{' '}
<button class="pm-button pm-indicator" type="button" data-variant="soft" data-tone="neutral" data-size="sm" popovertarget="appearance" id="appearance-btn" aria-label={changed.value ? `Appearance, ${changed.value} changed` : 'Appearance'}><Raw html={icon(palette)} /><span class="btn-label">Appearance</span>{count()}</button>{' '}
{props.actions?.(false)}{' '}
<a class="pm-button full" data-variant="soft" data-tone="neutral" data-size="sm" href={props.fullScreen} onClick={full} aria-haspopup="dialog" title="Full screen" aria-label="Full screen"><Raw html={icon(maximize2)} /><span class="btn-label">Full screen</span></a>
{/* With a Tablet or Phone preview, its layout (native app or responsive web) is chosen here too. */}
<pm-popover class="appearance" id="appearance">{appearance(true)}</pm-popover></div></div>
{/* A phone: one row of buttons. Layout, state, colour mode and appearance are one sheet that keeps the preview in
       sight above it; a component's props have their own. */}
<div class="pm-toolbar toolbar narrow s-preview-toolbar site-below-52" data-plain role="toolbar" aria-label="Preview"><button class="pm-button pm-indicator" type="button" data-variant="soft" data-tone="neutral" data-size="sm" onClick={() => openSheet('appearance-sheet')} aria-haspopup="dialog" id="appearance-sheet-btn" aria-label={changed.value ? `Preview, ${changed.value} changed` : 'Preview'}><Raw html={icon(palette)} /><span>Preview</span>{count()}</button>{' '}
{props.actions?.(true)}{' '}
<span class="pm-toolbar-spacer"></span>{' '}
<a class="pm-button" data-variant="soft" data-tone="neutral" data-size="sm" data-icon href={props.fullScreen} onClick={full} aria-haspopup="dialog" aria-label="Full screen" innerHTML={icon(maximize2)} />
<PanelSheet id="appearance-sheet" title="Preview" sheet peek><div class="sheet-group">{((props.layoutOnNarrow ?? true)) ? (<><div class="choice"><span class="pm-label" aria-hidden="true">Layout</span>{layout()}</div></>) : null}
{(props.extras) ? (<><div class="choice">{props.extras()}</div></>) : null}
<div class="choice"><span class="pm-label" aria-hidden="true">Colour mode</span>{mode()}</div></div>
{appearance(false, 'tps')}</PanelSheet></div>
<PreviewDialog id="full-preview" options={options.value} /></>
  )
}
