import './Showcase.css'
import { Raw } from '#lib/components/Raw.tsx'
import { each } from '#lib/reactive.ts'
import { chevronDown } from '#lib/site-icons.ts'
import { icon } from '@prismora/icons'
import { ROLES } from '@prismora/elements/color'

export function Showcase(props: { uid?: string }) {
  const tones = ROLES;
  return (
    <><div class="ex-show s-showcase"><section><h2>Buttons</h2>
<div class="pm-cluster"><pm-button>Solid</pm-button><pm-button variant="soft">Soft</pm-button><pm-button variant="outline">Outline</pm-button>{' '}
<pm-button variant="ghost">Ghost</pm-button><pm-button variant="link">Link</pm-button><pm-button loading>Busy</pm-button></div>
<div class="pm-cluster">{each(tones, (t) => (<><pm-button tone={t} size="sm" variant="soft">{t}</pm-button></>))}</div></section>
<section><h2>Badges &amp; avatars</h2>
<div class="pm-cluster">{each(tones, (t) => (<><pm-badge tone={t}>{t}</pm-badge></>))}</div>
<div class="pm-cluster">
<span role="img" aria-label="Ada Lovelace" class="pm-avatar">AL</span>
<span role="img" aria-label="Grace Hopper" class="pm-avatar" data-tone="secondary">GH</span>
<span role="img" aria-label="Linus T" class="pm-avatar" data-tone="success">LT</span>
<span role="status" aria-label="Loading" class="pm-spinner"></span>
<span class="pm-skeleton" aria-hidden="true"></span></div></section>
<section class="wide"><h2>Form</h2>
<div class="ex-form"><pm-input label="Full name" placeholder="Ada Lovelace"></pm-input>{' '}
<pm-input label="Email" type="email" value="not-an-email" error="Enter a valid email address."></pm-input>{' '}
<pm-select label="Role" value="dev"><option value="dev">Developer</option><option value="des">Designer</option></pm-select>{' '}
<pm-slider label="Budget" data-defer-elements="preview" value="60" show-value></pm-slider>{' '}
<pm-radio-group label="Plan" data-defer-elements="preview" value="pro" orientation="horizontal"><pm-radio value="free">Free</pm-radio><pm-radio value="pro">Pro</pm-radio></pm-radio-group>
<div class="pm-stack ex-tight" data-defer-elements="preview"><pm-checkbox checked>Subscribe</pm-checkbox><pm-switch checked>Dark previews</pm-switch></div></div></section>
<section data-defer-elements="preview"><h2>Feedback</h2>
<pm-alert tone="success" heading="Deployed">Production is live.</pm-alert>{' '}
<pm-alert tone="danger" heading="Build failed" variant="outline">3 type errors.</pm-alert>{' '}
<pm-progress label="Upload" value="64"></pm-progress></section>
<section data-defer-elements="preview"><h2>Navigation</h2>
<pm-tabs label="Demo tabs" variant="pills"><pm-tab>Code</pm-tab><pm-tab>Preview</pm-tab><pm-tab-panel><p class="pm-text-sm pm-muted ex-panel">Code panel</p></pm-tab-panel><pm-tab-panel><p class="pm-text-sm ex-panel">Preview panel</p></pm-tab-panel></pm-tabs>{' '}
<pm-accordion single><pm-accordion-item heading="What is a seed colour?" open>The one colour every scale is generated from.</pm-accordion-item><pm-accordion-item heading="Is it accessible?">Yes — contrast is tested.</pm-accordion-item></pm-accordion></section>
<section data-defer-elements="preview"><h2>Overlays</h2>
<div class="pm-cluster"><pm-button commandfor={`${(props.uid ?? 'sc')}-dlg`} command="--open" variant="soft">Dialog</pm-button>{' '}
<pm-button popovertarget={`${(props.uid ?? 'sc')}-menu`} variant="outline" tone="neutral">Menu<Raw html={icon(chevronDown).replace('<svg', '<svg slot="end"')} /></pm-button>{' '}
<pm-button id={`${(props.uid ?? 'sc')}-tipbtn`} variant="ghost" label="Help">?</pm-button></div>
<pm-tooltip for={`${(props.uid ?? 'sc')}-tipbtn`}>Keyboard shortcuts</pm-tooltip>{' '}
<pm-menu id={`${(props.uid ?? 'sc')}-menu`}><button role="menuitem">Rename</button><button role="menuitem">Duplicate</button><hr /><button role="menuitem" data-tone="danger">Delete</button></pm-menu>{' '}
<pm-dialog id={`${(props.uid ?? 'sc')}-dlg`} heading="Publish theme?" description="Your theme will be visible to the team."><p>You can unpublish it at any time.</p>
<pm-button slot="footer" variant="ghost" tone="neutral" commandfor={`${(props.uid ?? 'sc')}-dlg`} command="--close">Cancel</pm-button>{' '}
<pm-button slot="footer" commandfor={`${(props.uid ?? 'sc')}-dlg`} command="--close">Publish</pm-button></pm-dialog></section></div></>
  )
}
