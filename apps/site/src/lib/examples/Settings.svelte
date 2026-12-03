<script lang="ts">
  // Accepts `uid` for API parity with examples that need unique ids.
  let {}: { uid?: string } = $props();
</script>

<div class="ex-settings">
  <pm-tabs label="Settings">
    <pm-tab>Profile</pm-tab>
    <pm-tab>Notifications</pm-tab>
    <pm-tab>Billing</pm-tab>
    <pm-tab-panel>
      <div class="pm-stack" style="--pm-gap: var(--pm-space-4); padding-block: var(--pm-space-4)">
        <div class="pm-cluster"><pm-avatar name="Ada Lovelace" size="lg"></pm-avatar><pm-button variant="soft" size="sm">Change photo</pm-button></div>
        <div class="ex-two">
          <pm-input label="First name" value="Ada"></pm-input>
          <pm-input label="Last name" value="Lovelace"></pm-input>
        </div>
        <pm-textarea label="Bio" rows="3" value="Mathematician. First programmer." hint="Shown on your public profile."></pm-textarea>
        <pm-select label="Language" value="en"><option value="en">English</option><option value="fr">Français</option><option value="hi">हिन्दी</option></pm-select>
        <div class="pm-cluster" style="justify-content: end"><pm-button variant="ghost" tone="neutral">Cancel</pm-button><pm-button>Save</pm-button></div>
      </div>
    </pm-tab-panel>
    <pm-tab-panel>
      <div class="pm-stack" style="--pm-gap: var(--pm-space-4); padding-block: var(--pm-space-4)">
        <pm-switch checked>Product updates</pm-switch>
        <pm-switch>Weekly digest</pm-switch>
        <pm-switch checked>Security alerts</pm-switch>
        <pm-radio-group label="Email frequency" value="daily" orientation="horizontal">
          <pm-radio value="instant">Instant</pm-radio><pm-radio value="daily">Daily</pm-radio><pm-radio value="weekly">Weekly</pm-radio>
        </pm-radio-group>
        <pm-slider label="Quiet hours start" min="0" max="23" value="22" show-value></pm-slider>
      </div>
    </pm-tab-panel>
    <pm-tab-panel>
      <div class="pm-stack" style="--pm-gap: var(--pm-space-4); padding-block: var(--pm-space-4)">
        <pm-alert tone="warning" heading="Card expires soon">Your Visa ending 4242 expires next month.</pm-alert>
        <pm-progress label="Seats used (14 of 20)" value="70"></pm-progress>
        <pm-button variant="outline" tone="neutral">Manage subscription</pm-button>
      </div>
    </pm-tab-panel>
  </pm-tabs>
</div>

<style>
  .ex-two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(12rem, 100%), 1fr)); gap: var(--pm-space-4); }
</style>
