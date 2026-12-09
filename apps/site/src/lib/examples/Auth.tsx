import './Auth.css'

export function Auth(props: { uid?: string }) {
  'use island';

  return (
    <><div class="ex-auth s-auth"><pm-card elevation="3"><div class="pm-stack" style="--pm-gap: var(--pm-space-5)"><div class="pm-stack" style="--pm-gap: var(--pm-space-1); text-align: center"><h3 class="pm-text-2xl">Welcome back</h3>
<p class="pm-muted pm-text-sm">Sign in to continue to your workspace</p></div>
<form class="pm-stack" onSubmit={(e) => e.preventDefault()}><pm-input label="Email" type="email" name="email" autocomplete="username webauthn" placeholder="you@company.com" required></pm-input>{' '}
<pm-input label="Password" type="password" name="password" autocomplete="current-password" required></pm-input>
<div class="pm-cluster pm-justify-between"><pm-checkbox name="remember">Remember me</pm-checkbox>{' '}
<a class="pm-text-sm" href={`#${(props.uid ?? 'auth')}`}>Forgot password?</a></div>
<pm-button type="submit" size="lg">Sign in</pm-button></form>
<pm-divider>or</pm-divider>{' '}
<pm-button variant="outline" tone="neutral" size="lg">Continue with a passkey</pm-button>
<p class="pm-text-sm pm-muted pm-text-center">New here?{' '}<a href={`#${(props.uid ?? 'auth')}`}>Create an account</a></p></div></pm-card></div></>
  )
}
