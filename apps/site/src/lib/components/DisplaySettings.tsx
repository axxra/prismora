import { computed } from 'fyrqo'
import { capitalized, each, type Value } from '#lib/reactive.ts'
import { SITE_SURFACE, THEME_NAMES } from '#lib/themes.ts'
import { FONT_PAIRINGS } from '@prismora/elements/tokens'
import { SURFACES, THEME_TRANSITIONS, type StyleControl, type ThemeController, type ThemeState } from '@prismora/elements/theme'
import { TuningPanel } from '#lib/components/TuningPanel.tsx'
import { Segmented } from '#lib/components/Segmented.tsx'
import { colour, exportConfig, exportCss, setColour } from '#lib/tuning.ts'
import { icon } from '@prismora/icons'
import { download, rotateCcw } from '#lib/site-icons.ts'
import { Raw } from '#lib/components/Raw.tsx'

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
/** What a value of an option is called: the name it has there, else the value with a capital letter. */
const nameOf = (option: (typeof OPTIONS)[number], value: string): string => {
  const names: Readonly<Record<string, string>> = 'names' in option ? option.names : {};
  return names[value] ?? capitalized(value);
};

/** The discrete choices of Display settings, each a list: the rest of the panel is sliders and colours. */
const PICKS: readonly OptKey[] = ['surface', 'font', 'transition'];
/** What the empty choice of an option means, where "Theme default" does not say enough. */
const DEFAULT_LABEL: Partial<Record<OptKey, string>> = { transition: 'Default (circle after a click, else fade)', font: 'Theme default (Inter)', surface: `Theme default (${SITE_SURFACE})` };
/** The id of each list, as the tests and the labels know it. */
const PICK_ID: Record<string, string> = { surface: 'ts-surface', font: 'set-font', transition: 'ts-transition' };

/** The controls and export tools are only needed by visitors who open the drawer. */
export function DisplaySettings({ prefs, controller, dir, setDir }: {
  prefs: Value<ThemeState>
  controller: Value<ThemeController | undefined>
  dir: Value<'' | 'rtl'>
  setDir: (value: string) => void
}) {
    /** The surface the site is drawn on: the visitor's choice, else the site's default. */
    const surface = computed(() => prefs.value.surface ?? SITE_SURFACE);

    const setOpt = (k: OptKey, v: string) => void controller.value?.set({ [k]: v || null });
    const changed = computed(() => prefs.value.mode !== 'system' || !!prefs.value.theme || !!dir.value || !!prefs.value.tune || OPTIONS.some((o) => !!prefs.value[o.key]) || Object.keys(colour.value).length > 0);
    /** Everything back to the defaults: the theme's choices and tuning, the colours, the direction. */
    const resetAll = () => { setDir(''); setColour({ seed: undefined, neutralChroma: undefined, contrast: undefined, tokens: undefined }); void controller.value?.reset(); };
    /** The look on screen to take into an app: as CSS, and as a theme config with the colours. */
    const css = computed(() => exportCss(prefs.value, colour.value));
    const config = computed(() => exportConfig(prefs.value, colour.value));
    // Fine-tuning: the style controls (light, shadows, borders, the surface's own), saved with the other choices.
    const tuned = (c: StyleControl) => { const v = prefs.value.tune?.[c.token]; return v === undefined ? undefined : parseFloat(v); };
    const tune = (c: StyleControl, value: number | null) => void controller.value?.tune({ [c.token]: value });

  return (
    <><div class="site-settings-fields">{/* One panel: the few choices that are a list (mode, theme, surface,
           font, theme transition, direction, phone layout) first, then every parameter as a slider or a colour field,
           grouped. Reset and Export are the drawer's footer. */}
<fieldset class="site-look"><legend>Look</legend>
<div class="pm-field"><span class="pm-label" id="ts-mode-label">Colour mode</span>
<Segmented name="ts-mode" label="Colour mode" value={prefs.value.mode ?? 'system'} full options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'System' }]} onchange={(v) => void controller.value?.set({ mode: v === 'light' || v === 'dark' ? v : 'system' })} /></div>
<div class="pm-field"><label class="pm-label" for="ts-theme">Theme</label>
<select class="pm-select" id="ts-theme" data-size="sm" value={prefs.value.theme ?? ''} onChange={(e) => void controller.value?.set({ theme: e.currentTarget.value || null })}><option value="">Default</option>
{each(THEME_NAMES.filter((t) => t !== 'default'), (t) => (<><option value={t}>{capitalized(t)}</option></>))}</select></div>
{each(OPTIONS.filter((o) => PICKS.includes(o.key)), (o) => (<><div class="pm-field"><label class="pm-label" for={PICK_ID[o.key]}>{o.label}</label>
<select class="pm-select" id={PICK_ID[o.key]} data-size="sm" value={prefs.value[o.key] ?? ''} onChange={(e) => setOpt(o.key, e.currentTarget.value)}><option value="">{DEFAULT_LABEL[o.key] ?? 'Theme default'}</option>
{each(o.values, (v) => (<><option value={v}>{nameOf(o, v)}</option></>))}</select></div></>))}
<div class="pm-field"><label class="pm-label" for="set-dir">Direction</label>
<select class="pm-select" id="set-dir" data-size="sm" value={dir.value} onChange={(e) => setDir(e.currentTarget.value)}><option value="">Left to right</option>
<option value="rtl">Right to left (Arabic, Hebrew…)</option></select></div>
<div class="pm-field"><span class="pm-label">Phone layout</span>
<Segmented name="set-mobile" label="Phone layout" value={prefs.value.mobile ?? 'auto'} full options={[{ value: 'auto', label: 'Page default' }, { value: 'native', label: 'Native', title: 'Native style: bottom sheets, swipe, tab bar' }, { value: 'web', label: 'Web', title: 'Web: responsive only' }]} onchange={(v) => setOpt('mobile', v === 'auto' ? '' : v)} /></div>
</fieldset>
<TuningPanel surface={surface.value} get={tuned} set={tune} textSize={prefs.value.textSize} setTextSize={(v) => setOpt('textSize', v ?? '')} motion={prefs.value.motion} setMotion={(v) => setOpt('motion', v ?? '')} /></div>
<div class="site-settings-foot" slot="footer"><button class="pm-button site-reset" type="button" data-variant="soft" data-size="sm" disabled={!changed.value} onClick={resetAll}><Raw html={icon(rotateCcw)} />{' '}Reset to defaults</button>{' '}
<button class="pm-button site-export" type="button" data-variant="soft" data-size="sm" popovertarget="site-export"><Raw html={icon(download)} />{' '}Export</button>
<div class="pm-popover site-export-pop" id="site-export" popover="auto" data-transition="slide-up"><div class="site-export-body"><p class="pm-caption">The look of this page for your app: a theme config with the colours, or CSS for your stylesheet.</p>
<div class="pm-cluster"><pm-copy-button value={config.value} label="Copy theme config" variant="soft" size="sm" show-label></pm-copy-button>{' '}
<pm-copy-button value={css.value} label="Copy CSS" variant="soft" size="sm" show-label></pm-copy-button></div>
<pre class="site-export-out" tabindex="0" aria-label="The theme config"><code>{config.value}</code></pre></div></div></div></>
  )
}
