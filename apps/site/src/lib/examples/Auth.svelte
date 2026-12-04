<script lang="ts">
  let { uid = 'auth' }: { uid?: string } = $props();
</script>

<div class="ex-auth">
  <pm-card elevation="3">
    <div class="pm-stack" style="--pm-gap: var(--pm-space-5)">
      <div class="pm-stack" style="--pm-gap: var(--pm-space-1); text-align: center">
        <h3 class="pm-text-2xl">Welcome back</h3>
        <p class="pm-muted pm-text-sm">Sign in to continue to your workspace</p>
      </div>
      <form class="pm-stack" style="--pm-gap: var(--pm-space-4)" onsubmit={(e) => e.preventDefault()}>
        <pm-input label="Email" type="email" name="email" autocomplete="username webauthn" placeholder="you@company.com" required></pm-input>
        <pm-input label="Password" type="password" name="password" autocomplete="current-password" required></pm-input>
        <div class="pm-cluster" style="justify-content: space-between">
          <pm-checkbox name="remember">Remember me</pm-checkbox>
          <a href="#{uid}" class="pm-text-sm">Forgot password?</a>
        </div>
        <pm-button type="submit" size="lg">Sign in</pm-button>
      </form>
      <div class="ex-or pm-text-xs pm-muted">or</div>
      <pm-button variant="outline" tone="neutral" size="lg">Continue with a passkey</pm-button>
      <p class="pm-text-sm pm-muted" style="text-align: center">New here? <a href="#{uid}">Create an account</a></p>
    </div>
  </pm-card>
</div>

<style>
  .ex-auth { display: grid; place-items: center; padding-block: var(--pm-space-6); }
  .ex-auth > :global(pm-card) { inline-size: min(100%, 24rem); }
  .ex-or { display: flex; align-items: center; gap: .75rem; }
  .ex-or::before, .ex-or::after { content: ''; flex: 1; border-block-start: var(--pm-border-width, 1px) solid var(--pm-sf-border); }
</style>
