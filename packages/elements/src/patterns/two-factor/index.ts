import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<header class="pm-page-header">
  <div>
    <pm-breadcrumb label="Breadcrumb">
      <pm-breadcrumb-item href="/settings">Settings</pm-breadcrumb-item>
      <pm-breadcrumb-item current>Two-factor authentication</pm-breadcrumb-item>
    </pm-breadcrumb>
    <h1 class="pm-page-title">Two-factor authentication</h1>
    <p class="pm-text-sm pm-muted">A code from your phone, as well as your password, every time you sign in on a new device.</p>
  </div>
</header>
<pm-card data-ref="setup">
  <form method="post" novalidate data-ref="form">
    <pm-wizard label="Turn on two-factor authentication" data-ref="wizard">
      <pm-wizard-step label="Method" description="App or text message">
        <pm-radio-group label="How do you want to get codes?" name="method" variant="card" value="app" required data-ref="method">
          <pm-radio value="app" description="Google Authenticator, 1Password, Authy or any app that shows codes. Works without signal.">Authenticator app (recommended)</pm-radio>
          <pm-radio value="sms" description="We text a code to your phone each time.">Text message</pm-radio>
        </pm-radio-group>
        <pm-phone-input name="phone" label="Phone number" hint="We text a code to this number when you sign in." required disabled hidden data-ref="phone"></pm-phone-input>
      </pm-wizard-step>
      <pm-wizard-step label="Connect" description="Scan or receive">
        <div class="pm-split" data-ref="scan">
          <pm-qr-code value="{{otpauth}}" label="Code to scan with your authenticator app" size="176"></pm-qr-code>
          <div class="pm-stack pm-gap-3">
            <p>Open your authenticator app, add an account and scan this code.</p>
            <p class="pm-text-sm pm-muted">Cannot scan it? Type this key into the app instead:</p>
            <p class="pm-cluster pm-gap-1"><code class="pm-font-mono pm-text-lg" data-ref="secret">{{secretText}}</code><pm-copy-button value="{{secret}}" label="Copy key"></pm-copy-button></p>
            <p class="pm-text-sm pm-muted">Account: {{account}}</p>
          </div>
        </div>
        <pm-alert live tone="info" icon="smartphone" heading="We sent a code" data-ref="texted" hidden>A 6-digit code is on its way to <span data-ref="texted-to">your phone</span>. It works for 10 minutes.</pm-alert>
      </pm-wizard-step>
      <pm-wizard-step label="Verify" description="Enter a code">
        <template if="demo">
          <pm-alert tone="info" icon="info">{{demo}}</pm-alert>
        </template>
        <pm-alert live tone="danger" heading="We could not check the code" data-ref="failed" hidden>Check your connection and try again.</pm-alert>
        <pm-pin-input name="code" label="6-digit code" length="6" separator="3" required data-ref="code"></pm-pin-input>
      </pm-wizard-step>
      <pm-wizard-step label="Recovery codes" description="For a lost phone">
        <p>Each code signs you in once if you lose your phone. Keep them somewhere safe, away from your password.</p>
        <ol class="pm-grid pm-font-mono" style="--pm-grid-min: 8rem" aria-label="Recovery codes" data-ref="codes">
          <template each="codes" as="code">
            <li>{{code}}</li>
          </template>
        </ol>
        <div class="pm-cluster">
          <pm-copy-button value="{{codesText}}" label="Copy codes" show-label variant="outline" data-ref="copy-codes"></pm-copy-button>
          <pm-button variant="outline" tone="neutral" icon-start="download" data-action="download">Download</pm-button>
        </div>
        <pm-checkbox name="saved" label="I have saved my recovery codes" required data-ref="saved"></pm-checkbox>
      </pm-wizard-step>
    </pm-wizard>
  </form>
</pm-card>
<div class="pm-stack" data-ref="enabled" hidden>
  <pm-result status="success" heading="Two-factor authentication is on" heading-level="2" description="You are asked for a code when you sign in on a new device." data-ref="done"></pm-result>
  <pm-card heading="Your settings">
    <pm-description-list divided label="Two-factor settings">
      <pm-description-item label="Method"><span data-ref="summary-method">Authenticator app</span></pm-description-item>
      <pm-description-item label="Turned on"><span data-ref="since">{{since}}</span></pm-description-item>
      <pm-description-item label="Recovery codes"><span data-ref="summary-codes">{{codesLeft}}</span></pm-description-item>
    </pm-description-list>
    <pm-alert live tone="danger" heading="You still have your old codes" data-ref="codes-failed" hidden>We could not make new ones. Try again in a moment.</pm-alert>
    <pm-button slot="footer" variant="outline" tone="neutral" icon-start="refresh" data-action="new-codes" data-ref="new-codes">New recovery codes</pm-button>
    <pm-button slot="footer" variant="outline" tone="danger" icon-start="shield-off" data-action="turn-off">Turn off</pm-button>
  </pm-card>
</div>`;

export const twoFactor = definePattern({
  id: 'two-factor',
  title: 'Two-factor set-up',
  category: 'Account',
  app: true,
  tags: ['security', 'wizard', 'QR code', 'code', 'form'],
  description: 'Turning on two-factor sign-in in steps: app or text message, a QR code with a typed key, a checked code, recovery codes to save, and turning it off.',
  source: shell('settings', page, { back: '/settings' }),
  data,
  behavior: setup,
});
