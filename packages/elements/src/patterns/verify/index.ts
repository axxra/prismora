import { authPage } from '../auth';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-stack pm-gap-2" data-ref="intro">
  <h1 class="pm-text-3xl pm-heading" data-ref="title">Check your phone</h1>
  <p class="pm-muted" data-ref="lead">Enter the 6-digit code we sent to {{phone}}. It works for 10 minutes.</p>
</div>
<pm-alert live tone="danger" heading="Too many wrong codes" data-ref="locked" hidden>
  Ask for a new code to try again.
  <pm-button slot="actions" size="sm" variant="outline" tone="neutral" data-action="resend" data-ref="unlock">Send a new code</pm-button>
</pm-alert>
<form class="pm-stack" method="post" novalidate data-ref="form">
  <template if="demo">
    <pm-alert tone="info" icon="info">{{demo}}</pm-alert>
  </template>
  <pm-pin-input name="code" label="Verification code" length="6" separator="3" required data-ref="code"></pm-pin-input>
  <pm-checkbox name="trust" label="Do not ask again on this device for 30 days" data-ref="trust"></pm-checkbox>
  <pm-alert live tone="danger" heading="That did not work" data-ref="failed" hidden>Check your connection and try again.</pm-alert>
  <pm-button type="submit" size="lg" data-ref="submit">Verify</pm-button>
  <div class="pm-cluster pm-justify-between">
    <pm-button variant="link" size="sm" data-action="resend" data-ref="resend">Send a new code</pm-button>
    <pm-button variant="link" size="sm" data-action="method" data-ref="method">Use an authenticator app</pm-button>
  </div>
</form>
<pm-result status="success" heading="You are verified" heading-level="1" data-ref="done" hidden>
  <pm-button href="/dashboard" icon-end="arrow-right">Go to the dashboard</pm-button>
</pm-result>
<p class="pm-text-sm pm-muted" data-ref="help">Lost your phone? <a href="/help">Use a recovery code</a></p>`;

export const verify = definePattern({
  id: 'verify',
  title: 'Two-step verification',
  category: 'Account',
  tags: ['auth', 'code', 'validation', 'two-step'],
  description: 'A one-time code that is checked when complete: wrong codes count down, too many lock the form, a new code has a wait, and an app can be used instead.',
  source: authPage(page),
  data,
  behavior: setup,
});
