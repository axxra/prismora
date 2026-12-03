import type { Pattern } from './types';

export const signIn: Pattern = {
  id: 'sign-in',
  title: 'Sign in',
  category: 'Account',
  description: 'Sign-in card with email and password, show-password, remember me, passkey and single sign-on options.',
  html: `<main class="pm-center" style="min-block-size: 100dvh; padding: var(--pm-space-6) var(--pm-space-4)">
  <div class="pm-stack" style="inline-size: min(100%, 26rem); --pm-gap: var(--pm-space-6)">
    <div class="pm-stack" style="--pm-gap: var(--pm-space-2); text-align: center">
      <h1 class="pm-text-3xl pm-heading">Welcome back</h1>
      <p class="pm-muted">Sign in to your workspace.</p>
    </div>
    <pm-card elevation="3">
      <form class="pm-stack" method="post" action="/session">
        <pm-input label="Email" type="email" name="email" autocomplete="username webauthn" icon-start="mail" required></pm-input>
        <pm-input label="Password" type="password" name="password" autocomplete="current-password" password-toggle required></pm-input>
        <div class="pm-cluster" style="justify-content: space-between">
          <pm-checkbox name="remember" label="Remember me"></pm-checkbox>
          <a href="/forgot-password" class="pm-text-sm">Forgot password?</a>
        </div>
        <pm-button type="submit" size="lg">Sign in</pm-button>
      </form>
      <pm-divider>or</pm-divider>
      <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
        <pm-button variant="outline" tone="neutral" icon-start="key">Sign in with a passkey</pm-button>
        <pm-button variant="outline" tone="neutral" icon-start="briefcase">Single sign-on (SSO)</pm-button>
      </div>
    </pm-card>
    <p class="pm-text-sm pm-muted" style="text-align: center">New here? <a href="/sign-up">Create an account</a></p>
  </div>
</main>`,
};

export const signUp: Pattern = {
  id: 'sign-up',
  title: 'Create account',
  category: 'Account',
  description: 'Two-column sign-up with benefits, name, work email, password rules, plan choice and terms consent.',
  html: `<main class="pm-container" style="padding-block: var(--pm-space-10)">
  <div class="pm-split" style="--pm-side: 20rem; --pm-gap: var(--pm-space-10); align-items: center">
    <div class="pm-stack" style="--pm-gap: var(--pm-space-5)">
      <span class="pm-eyebrow">Free for 14 days</span>
      <h1 class="pm-text-4xl pm-heading">Create your account</h1>
      <p class="pm-lead">Everything your team needs to plan, ship and measure. No card required.</p>
      <pm-list label="What you get">
        <pm-list-item icon-start="check-circle" heading="Unlimited projects" description="Boards, lists and timelines"></pm-list-item>
        <pm-list-item icon-start="users" heading="Up to 10 teammates" description="Invite people by email or link"></pm-list-item>
        <pm-list-item icon-start="shield-check" heading="SSO and audit log" description="On the Business plan"></pm-list-item>
      </pm-list>
    </div>
    <pm-card elevation="2">
      <form class="pm-stack" method="post" action="/account">
        <div class="pm-switcher" style="--pm-switch-at: 26rem">
          <pm-input label="First name" name="given-name" autocomplete="given-name" required></pm-input>
          <pm-input label="Last name" name="family-name" autocomplete="family-name" required></pm-input>
        </div>
        <pm-input label="Work email" type="email" name="email" autocomplete="email" icon-start="mail" required></pm-input>
        <pm-input label="Password" type="password" name="password" autocomplete="new-password" minlength="12" password-toggle required hint="At least 12 characters. A passphrase is easiest to remember."></pm-input>
        <pm-segmented label="Team size" name="size" value="small" full>
          <pm-segment value="solo">Just me</pm-segment>
          <pm-segment value="small">2–10</pm-segment>
          <pm-segment value="large">11+</pm-segment>
        </pm-segmented>
        <pm-checkbox name="terms" required label="I agree to the terms and the privacy policy"></pm-checkbox>
        <pm-checkbox name="news" label="Send me product updates (about once a month)"></pm-checkbox>
        <pm-button type="submit" size="lg" icon-end="arrow-right">Create account</pm-button>
        <p class="pm-text-sm pm-muted" style="text-align: center">Already have an account? <a href="/sign-in">Sign in</a></p>
      </form>
    </pm-card>
  </div>
</main>`,
};

export const verify: Pattern = {
  id: 'verify',
  title: 'Two-step verification',
  category: 'Account',
  description: 'One-time code entry for sign-in or email verification, with resend, alternative methods and help.',
  html: `<main class="pm-center" style="min-block-size: 100dvh; padding: var(--pm-space-6) var(--pm-space-4)">
  <pm-card elevation="3" style="inline-size: min(100%, 28rem)">
    <form class="pm-stack" method="post" action="/verify" style="--pm-gap: var(--pm-space-5); text-align: center">
      <pm-icon name="shield-check" style="font-size: 2.5rem; color: var(--pm-color-accent-text); justify-self: center; margin-inline: auto"></pm-icon>
      <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
        <h1 class="pm-text-2xl pm-heading">Check your phone</h1>
        <p class="pm-muted">Enter the 6-digit code we sent to •••• 0142. It expires in 10 minutes.</p>
      </div>
      <pm-pin-input label="Verification code" hide-label name="code" length="6" separator="3" required></pm-pin-input>
      <pm-checkbox name="trust" label="Don't ask again on this device for 30 days"></pm-checkbox>
      <pm-button type="submit" size="lg">Verify</pm-button>
      <div class="pm-cluster" style="justify-content: center">
        <pm-button variant="link" size="sm">Resend code</pm-button>
        <span class="pm-muted" aria-hidden="true">·</span>
        <pm-button variant="link" size="sm">Use an authenticator app</pm-button>
      </div>
    </form>
  </pm-card>
</main>`,
};

export const forgotPassword: Pattern = {
  id: 'forgot-password',
  title: 'Forgot password',
  category: 'Account',
  description: 'Request a password reset link by email, with a neutral confirmation message and a way back to sign-in.',
  html: `<main class="pm-center" style="min-block-size: 100dvh; padding: var(--pm-space-6) var(--pm-space-4)">
  <pm-card elevation="3" style="inline-size: min(100%, 26rem)">
    <form class="pm-stack" method="post" action="/password/reset-link" style="--pm-gap: var(--pm-space-5)">
      <pm-icon name="lock" style="font-size: 2.25rem; color: var(--pm-color-accent-text)"></pm-icon>
      <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
        <h1 class="pm-text-2xl pm-heading">Reset your password</h1>
        <p class="pm-muted">Enter the email you signed up with and we will send you a link to choose a new password.</p>
      </div>
      <pm-input label="Email" type="email" name="email" autocomplete="username" icon-start="mail" required></pm-input>
      <pm-button type="submit" size="lg">Send reset link</pm-button>
      <pm-alert tone="info" heading="Check your inbox next">If an account exists for that address, the link arrives within a few minutes and works for 30 minutes.</pm-alert>
      <pm-button variant="link" size="sm" href="/sign-in" icon-start="arrow-left">Back to sign in</pm-button>
    </form>
  </pm-card>
</main>`,
};

export const resetPassword: Pattern = {
  id: 'reset-password',
  title: 'Choose a new password',
  category: 'Account',
  description: 'Set a new password from a reset link: requirements listed up front, confirm field, and sign-out of other devices.',
  html: `<main class="pm-center" style="min-block-size: 100dvh; padding: var(--pm-space-6) var(--pm-space-4)">
  <pm-card elevation="3" style="inline-size: min(100%, 26rem)">
    <form class="pm-stack" method="post" action="/password" style="--pm-gap: var(--pm-space-5)">
      <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
        <h1 class="pm-text-2xl pm-heading">Choose a new password</h1>
        <p class="pm-muted">For ada@example.com. This link works once.</p>
      </div>
      <pm-input label="New password" type="password" name="password" autocomplete="new-password" password-toggle minlength="12" hint="At least 12 characters. A passphrase of several words works well." required></pm-input>
      <pm-input label="Repeat new password" type="password" name="confirm" autocomplete="new-password" password-toggle required></pm-input>
      <pm-checkbox name="signout" label="Sign out of all other devices" checked></pm-checkbox>
      <pm-button type="submit" size="lg">Save password and sign in</pm-button>
      <p class="pm-text-sm pm-muted" style="text-align: center">Link expired? <a href="/forgot-password">Send a new one</a></p>
    </form>
  </pm-card>
</main>`,
};
