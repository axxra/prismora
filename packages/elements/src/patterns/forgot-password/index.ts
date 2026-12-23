import { authPage } from '../auth';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-stack pm-gap-2" data-ref="intro">
  <h1 class="pm-text-3xl pm-heading">Forgot your password?</h1>
  <p class="pm-muted">Enter the email you signed up with. We send you a link to choose a new password.</p>
</div>
<pm-alert live tone="danger" heading="The link was not sent" data-ref="failed" hidden>Check your connection and try again.</pm-alert>
<form class="pm-stack" method="post" novalidate data-ref="form">
  <pm-input label="Email" type="email" name="email" autocomplete="username" icon-start="mail" required data-ref="email"></pm-input>
  <pm-button type="submit" size="lg" data-ref="submit">Send the link</pm-button>
</form>
<pm-result status="info" icon="mail" heading="Check your inbox" heading-level="1" data-ref="done" hidden>
  <pm-button variant="outline" tone="neutral" data-action="again" data-ref="again">Send it again</pm-button>
  <pm-button variant="ghost" tone="neutral" data-action="other">Use another address</pm-button>
</pm-result>
<p class="pm-text-sm"><a href="/sign-in" class="pm-cluster pm-gap-1"><pm-icon name="arrow-left"></pm-icon>Back to sign in</a></p>`;

export const forgotPassword = definePattern({
  id: 'forgot-password',
  title: 'Forgot password',
  category: 'Account',
  tags: ['auth', 'form', 'validation', 'password'],
  description: 'Ask for a reset link: a checked address, a waiting state, the same answer for every address, and a link that can be sent again after a wait.',
  source: authPage(page),
  data,
  behavior: setup,
});
