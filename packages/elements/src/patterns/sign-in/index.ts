import { definePattern } from '../types';
import { displayCorner } from '../display-settings';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-auth">
  <aside class="pm-auth-aside" aria-label="About Lumen">
    <a href="/" class="pm-brand"><pm-icon name="zap"></pm-icon><span class="pm-brand-name">Lumen</span></a>
    <figure class="pm-quote">
      <blockquote class="pm-text-2xl pm-weight-medium">“{{quote.text}}”</blockquote>
      <figcaption>
        <pm-avatar name="{{quote.name}}"></pm-avatar>
        <span class="pm-stack pm-gap-0"><strong>{{quote.name}}</strong><span class="pm-muted">{{quote.role}}</span></span>
      </figcaption>
    </figure>
    <ul class="pm-stack pm-gap-3 pm-text-sm" role="list">
      <template each="points" as="point">
        <li class="pm-cluster"><pm-icon name="{{point.icon}}" class="pm-text-accent"></pm-icon><span class="pm-grow">{{point.text}}</span></li>
      </template>
    </ul>
  </aside>
  <main class="pm-auth-main">
    <a href="/" class="pm-brand"><pm-icon name="zap"></pm-icon><span class="pm-brand-name">Lumen</span></a>
    <div class="pm-stack pm-gap-2" data-ref="intro">
      <h1 class="pm-text-3xl pm-heading">Welcome back</h1>
      <p class="pm-muted">Sign in to your workspace. New here? <a href="/sign-up">Create an account</a></p>
    </div>
    <pm-alert live tone="danger" heading="Sign-in failed" data-ref="error" hidden><span data-ref="error-text"></span></pm-alert>
    <pm-alert live tone="info" data-ref="notice" hidden><span data-ref="notice-text"></span></pm-alert>
    <form class="pm-stack" method="post" novalidate data-ref="form">
      <pm-input label="Email" type="email" name="email" autocomplete="username webauthn" icon-start="mail" required data-ref="email"></pm-input>
      <div class="pm-stack pm-gap-4" data-ref="password-part">
        <pm-input label="Password" type="password" name="password" autocomplete="current-password" password-toggle required data-ref="password"></pm-input>
        <div class="pm-cluster pm-justify-between">
          <pm-checkbox name="remember" label="Keep me signed in"></pm-checkbox>
          <a href="/forgot-password" class="pm-text-sm">Forgot password?</a>
        </div>
      </div>
      <pm-button type="submit" size="lg" data-ref="submit">Sign in</pm-button>
    </form>
    <div class="pm-stack pm-gap-3" data-ref="other">
      <pm-divider>or</pm-divider>
      <pm-button variant="outline" tone="neutral" icon-start="fingerprint" data-action="passkey" data-ref="passkey">Sign in with a passkey</pm-button>
      <pm-button variant="outline" tone="neutral" icon-start="building" data-action="sso" data-ref="sso">Use single sign-on</pm-button>
    </div>
    <pm-result status="success" heading="You are signed in" heading-level="1" data-ref="done" hidden>
      <pm-button href="/dashboard" icon-end="arrow-right">Go to the dashboard</pm-button>
    </pm-result>
    <p class="pm-text-xs pm-muted">By signing in you accept the <a href="/terms">terms</a> and the <a href="/privacy">privacy policy</a></p>
  </main>
</div>
${displayCorner}`;

export const signIn = definePattern({
  id: 'sign-in',
  title: 'Sign in',
  category: 'Account',
  tags: ['auth', 'form', 'validation', 'sso', 'passkey'],
  description: 'Sign-in beside a brand panel: checked fields, a failed and a successful attempt, single sign-on handed over to the company’s sign-in page, and a passkey check.',
  source: page,
  data,
  behavior: setup,
});
