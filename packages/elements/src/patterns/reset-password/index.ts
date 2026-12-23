import { authPage } from '../auth';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-stack" data-state="ready" data-ref="region">
  <div class="pm-stack pm-gap-6" data-show="ready">
    <div class="pm-stack pm-gap-2" data-ref="intro">
      <h1 class="pm-text-3xl pm-heading">Choose a new password</h1>
      <p class="pm-muted">For {{email}}. This link works once.</p>
    </div>
    <form class="pm-stack" method="post" novalidate data-ref="form">
      <input type="email" name="email" autocomplete="username" value="{{email}}" readonly hidden>
      <pm-input label="New password" type="password" name="password" autocomplete="new-password" password-toggle strength required data-ref="password"></pm-input>
      <ul class="pm-stack pm-gap-1 pm-text-sm" role="list" aria-label="Password rules" data-ref="rules">
        <template each="rules" as="rule">
          <li class="pm-cluster pm-gap-2 pm-muted" data-rule="{{rule.id}}"><pm-icon name="circle"></pm-icon><span>{{rule.label}}</span></li>
        </template>
      </ul>
      <pm-input label="Repeat the new password" type="password" name="repeat" autocomplete="new-password" password-toggle required data-ref="repeat"></pm-input>
      <pm-checkbox name="others" label="Sign out of all other devices" checked data-ref="others"></pm-checkbox>
      <pm-alert live tone="danger" heading="The password was not changed" data-ref="failed" hidden>Check your connection and try again.</pm-alert>
      <pm-button type="submit" size="lg" data-ref="submit">Save the password</pm-button>
    </form>
    <pm-result status="success" heading="Your password is changed" heading-level="1" data-ref="done" hidden>
      <pm-button href="/sign-in" icon-end="arrow-right">Sign in</pm-button>
    </pm-result>
  </div>
  <pm-result data-show="error" status="warning" heading="This link has expired" heading-level="1" description="Reset links work once, for 30 minutes. Ask for a new one.">
    <pm-button href="/forgot-password">Send a new link</pm-button>
    <pm-button variant="ghost" tone="neutral" href="/sign-in">Back to sign in</pm-button>
  </pm-result>
</div>`;

export const resetPassword = definePattern({
  id: 'reset-password',
  title: 'Choose a new password',
  category: 'Account',
  tags: ['auth', 'form', 'validation', 'password'],
  description: 'A new password from a reset link: rules that turn green as you type, a strength meter, a matching repeat, and the state for an expired link.',
  states: ['error'],
  source: authPage(page),
  data,
  behavior: setup,
});
