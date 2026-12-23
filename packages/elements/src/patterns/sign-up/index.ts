import { authPage } from '../auth';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-stack pm-gap-2" data-ref="intro">
  <h1 class="pm-text-3xl pm-heading">Create your account</h1>
  <p class="pm-muted">Already have one? <a href="/sign-in">Sign in</a></p>
  <ul class="pm-cluster pm-gap-2" role="list">
    <template each="benefits" as="benefit">
      <li><pm-tag icon-start="check">{{benefit}}</pm-tag></li>
    </template>
  </ul>
</div>
<pm-alert live tone="danger" heading="This address has an account" data-ref="taken" hidden>
  Sign in instead, or ask for a new password.
  <pm-button slot="actions" size="sm" variant="outline" tone="neutral" href="/sign-in">Sign in</pm-button>
</pm-alert>
<form class="pm-stack" method="post" novalidate data-ref="form">
  <pm-input label="Full name" name="name" autocomplete="name" required data-ref="name"></pm-input>
  <pm-input label="Work email" type="email" name="email" autocomplete="email" icon-start="mail" required data-ref="email"></pm-input>
  <pm-input label="Password" type="password" name="password" autocomplete="new-password" password-toggle strength required hint="At least 12 characters. A sentence is easiest to remember." data-ref="password"></pm-input>
  <div class="pm-stack pm-gap-2">
    <span class="pm-text-sm pm-weight-medium" aria-hidden="true">Team size</span>
    <pm-segmented label="Team size" name="size" value="{{size}}" data-ref="size">
      <template each="sizes" as="option">
        <pm-segment value="{{option.value}}">{{option.label}}</pm-segment>
      </template>
    </pm-segmented>
  </div>
  <pm-checkbox name="terms" required data-ref="terms">I agree to the <a href="/terms">terms</a> and the <a href="/privacy">privacy policy</a></pm-checkbox>
  <pm-checkbox name="news" label="Send me product news, about once a month"></pm-checkbox>
  <pm-alert live tone="danger" heading="The account was not created" data-ref="failed" hidden>Nothing you typed is lost. Check your connection and try again.</pm-alert>
  <pm-button type="submit" size="lg" icon-end="arrow-right" data-ref="submit">Create account</pm-button>
</form>
<pm-result status="success" heading="Check your inbox" heading-level="1" data-ref="done" hidden>
  <pm-button href="/verify" icon-end="arrow-right">Enter the code</pm-button>
  <pm-button variant="ghost" tone="neutral" data-action="again">Use another address</pm-button>
</pm-result>`;

export const signUp = definePattern({
  id: 'sign-up',
  title: 'Create account',
  category: 'Account',
  tags: ['auth', 'form', 'validation', 'password'],
  description: 'Create an account beside a brand panel: checked fields with a password meter, an address that is already taken, terms consent and a confirmation.',
  source: authPage(page),
  data,
  behavior: setup,
});
