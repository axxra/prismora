<script lang="ts">
  import { ROLES } from '@prismora/color';
  let { uid = 'sc' }: { uid?: string } = $props();
  const tones = ROLES;
</script>

<div class="ex-show">
  <section>
    <h4>Buttons</h4>
    <div class="pm-cluster">
      <pm-button>Solid</pm-button><pm-button variant="soft">Soft</pm-button><pm-button variant="outline">Outline</pm-button>
      <pm-button variant="ghost">Ghost</pm-button><pm-button variant="link">Link</pm-button><pm-button loading>Busy</pm-button>
    </div>
    <div class="pm-cluster">{#each tones as t}<pm-button tone={t} size="sm" variant="soft">{t}</pm-button>{/each}</div>
  </section>
  <section>
    <h4>Badges &amp; avatars</h4>
    <div class="pm-cluster">{#each tones as t}<pm-badge tone={t}>{t}</pm-badge>{/each}</div>
    <div class="pm-cluster"><pm-avatar name="Ada Lovelace"></pm-avatar><pm-avatar name="Grace Hopper" tone="secondary"></pm-avatar><pm-avatar name="Linus T" tone="success"></pm-avatar><pm-spinner label="Loading"></pm-spinner><pm-skeleton width="8rem"></pm-skeleton></div>
  </section>
  <section class="wide">
    <h4>Form</h4>
    <div class="ex-form">
      <pm-input label="Full name" placeholder="Ada Lovelace"></pm-input>
      <pm-input label="Email" type="email" value="not-an-email" error="Enter a valid email address."></pm-input>
      <pm-select label="Role" value="dev"><option value="dev">Developer</option><option value="des">Designer</option></pm-select>
      <pm-slider label="Budget" value="60" show-value></pm-slider>
      <pm-radio-group label="Plan" value="pro" orientation="horizontal"><pm-radio value="free">Free</pm-radio><pm-radio value="pro">Pro</pm-radio></pm-radio-group>
      <div class="pm-stack ex-tight"><pm-checkbox checked>Subscribe</pm-checkbox><pm-switch checked>Dark previews</pm-switch></div>
    </div>
  </section>
  <section>
    <h4>Feedback</h4>
    <pm-alert tone="success" heading="Deployed">Production is live.</pm-alert>
    <pm-alert tone="danger" heading="Build failed" variant="outline">3 type errors.</pm-alert>
    <pm-progress label="Upload" value="64"></pm-progress>
  </section>
  <section>
    <h4>Navigation</h4>
    <pm-tabs label="Demo tabs" variant="pills"><pm-tab>Code</pm-tab><pm-tab>Preview</pm-tab><pm-tab-panel><p class="pm-text-sm pm-muted ex-panel">Code panel</p></pm-tab-panel><pm-tab-panel><p class="pm-text-sm ex-panel">Preview panel</p></pm-tab-panel></pm-tabs>
    <pm-accordion single><pm-accordion-item heading="What is a seed colour?" open>The one colour every scale is generated from.</pm-accordion-item><pm-accordion-item heading="Is it accessible?">Yes — contrast is tested.</pm-accordion-item></pm-accordion>
  </section>
  <section>
    <h4>Overlays</h4>
    <div class="pm-cluster">
      <pm-button commandfor="{uid}-dlg" command="--open" variant="soft">Dialog</pm-button>
      <pm-button popovertarget="{uid}-menu" variant="outline" tone="neutral">Menu ▾</pm-button>
      <pm-button id="{uid}-tipbtn" variant="ghost" label="Help">?</pm-button>
    </div>
    <pm-tooltip for="{uid}-tipbtn">Keyboard shortcuts</pm-tooltip>
    <pm-menu id="{uid}-menu"><button role="menuitem">Rename</button><button role="menuitem">Duplicate</button><hr /><button role="menuitem" data-tone="danger">Delete</button></pm-menu>
    <pm-dialog id="{uid}-dlg" heading="Publish theme?" description="Your theme will be visible to the team.">
      <p>You can unpublish it at any time.</p>
      <pm-button slot="footer" variant="ghost" tone="neutral" commandfor="{uid}-dlg" command="--close">Cancel</pm-button>
      <pm-button slot="footer" commandfor="{uid}-dlg" command="--close">Publish</pm-button>
    </pm-dialog>
  </section>
</div>

<style>
  .ex-show { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(18rem, 100%), 1fr)); gap: var(--pm-space-6) var(--pm-space-8); }
  .ex-show section { display: grid; gap: var(--pm-space-3); align-content: start; }
  .ex-show .wide { grid-column: 1 / -1; }
  .ex-show h4 { font-size: var(--pm-font-size-xs); text-transform: uppercase; letter-spacing: var(--pm-tracking-wider); color: var(--pm-color-fg-muted); }
  .ex-tight { --pm-gap: var(--pm-space-2-5); }
  .ex-panel { padding-block: var(--pm-space-2); }
  .ex-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr)); gap: var(--pm-space-4); align-items: start; }
</style>
