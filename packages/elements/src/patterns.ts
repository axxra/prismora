/**
 * Page patterns: canonical HTML (convertible to any framework with `snippet()` from ./catalog).
 * Constraints for the converter: double-quoted attributes, no comments, no inline scripts.
 */
export interface Pattern { id: string; title: string; description: string; html: string }

export const PATTERNS: Pattern[] = [
  {
    id: 'auth',
    title: 'Sign in',
    description: 'Centered sign-in card with email/password, remember-me and passkey option.',
    html: `<main class="pm-container" style="display: grid; place-items: center; min-block-size: 100dvh">
  <pm-card heading="Welcome back" description="Sign in to continue" elevation="3" style="inline-size: min(100%, 24rem)">
    <form class="pm-stack" method="post">
      <pm-input label="Email" type="email" name="email" autocomplete="username webauthn" required></pm-input>
      <pm-input label="Password" type="password" name="password" autocomplete="current-password" required></pm-input>
      <div class="pm-cluster" style="justify-content: space-between">
        <pm-checkbox name="remember">Remember me</pm-checkbox>
        <a href="/forgot" class="pm-text-sm">Forgot password?</a>
      </div>
      <pm-button type="submit" size="lg">Sign in</pm-button>
    </form>
    <pm-button slot="footer" variant="outline" tone="neutral">Continue with a passkey</pm-button>
  </pm-card>
</main>`,
  },
  {
    id: 'dashboard',
    title: 'Dashboard',
    description: 'KPI cards, goal progress and a recent-activity table.',
    html: `<main class="pm-container pm-stack" style="padding-block: var(--pm-space-8)">
  <div class="pm-cluster">
    <h1 class="pm-text-2xl">Overview</h1>
    <span class="pm-spacer"></span>
    <pm-button variant="outline" tone="neutral" size="sm">Export</pm-button>
    <pm-button size="sm">New report</pm-button>
  </div>
  <div class="pm-grid" style="--pm-grid-min: 12rem">
    <pm-card size="sm"><span class="pm-muted pm-text-sm">Revenue</span><p class="pm-text-2xl">$48.2k</p><pm-badge tone="success">+12.4%</pm-badge></pm-card>
    <pm-card size="sm"><span class="pm-muted pm-text-sm">Active users</span><p class="pm-text-2xl">3,912</p><pm-badge tone="success">+4.1%</pm-badge></pm-card>
    <pm-card size="sm"><span class="pm-muted pm-text-sm">Churn</span><p class="pm-text-2xl">1.8%</p><pm-badge tone="danger">+0.3%</pm-badge></pm-card>
  </div>
  <pm-card heading="Goals">
    <div class="pm-stack">
      <pm-progress label="Q3 revenue" value="72" show-value></pm-progress>
      <pm-progress label="New customers" value="45" tone="secondary" show-value></pm-progress>
    </div>
  </pm-card>
  <pm-card heading="Recent customers">
    <table class="pm-table">
      <thead><tr><th>Customer</th><th>Plan</th><th>Status</th></tr></thead>
      <tbody>
        <tr><td>Ada Lovelace</td><td>Team</td><td><pm-badge tone="success" dot>Active</pm-badge></td></tr>
        <tr><td>Alan Turing</td><td>Pro</td><td><pm-badge tone="warning" dot>Past due</pm-badge></td></tr>
      </tbody>
    </table>
  </pm-card>
</main>`,
  },
  {
    id: 'settings',
    title: 'Settings',
    description: 'Tabbed settings: profile form, notification switches and billing.',
    html: `<main class="pm-container" style="padding-block: var(--pm-space-8); max-inline-size: 48rem">
  <h1 class="pm-text-2xl">Settings</h1>
  <pm-tabs label="Settings">
    <pm-tab>Profile</pm-tab>
    <pm-tab>Notifications</pm-tab>
    <pm-tab>Billing</pm-tab>
    <pm-tab-panel>
      <form class="pm-stack" style="padding-block: var(--pm-space-4)">
        <pm-input label="Display name" name="name"></pm-input>
        <pm-textarea label="Bio" name="bio" rows="3" hint="Shown on your public profile."></pm-textarea>
        <pm-select label="Language" name="lang" value="en"><option value="en">English</option><option value="fr">Français</option></pm-select>
        <pm-button type="submit">Save</pm-button>
      </form>
    </pm-tab-panel>
    <pm-tab-panel>
      <div class="pm-stack" style="padding-block: var(--pm-space-4)">
        <pm-switch name="updates" checked>Product updates</pm-switch>
        <pm-switch name="digest">Weekly digest</pm-switch>
        <pm-radio-group label="Email frequency" name="freq" value="daily" orientation="horizontal">
          <pm-radio value="instant">Instant</pm-radio>
          <pm-radio value="daily">Daily</pm-radio>
        </pm-radio-group>
      </div>
    </pm-tab-panel>
    <pm-tab-panel>
      <div class="pm-stack" style="padding-block: var(--pm-space-4)">
        <pm-alert tone="warning" heading="Card expires soon">Update your payment method.</pm-alert>
        <pm-button variant="outline" tone="neutral">Manage subscription</pm-button>
      </div>
    </pm-tab-panel>
  </pm-tabs>
</main>`,
  },
  {
    id: 'pricing',
    title: 'Pricing',
    description: 'Three-tier pricing with a highlighted plan.',
    html: `<main class="pm-container pm-stack" style="padding-block: var(--pm-space-12); text-align: center">
  <h1 class="pm-text-4xl">Simple, fair pricing</h1>
  <p class="pm-muted">Start free. Upgrade when you are ready.</p>
  <div class="pm-grid" style="--pm-grid-min: 16rem; text-align: start">
    <pm-card heading="Starter" description="For side projects"><p class="pm-text-3xl">$0</p><pm-button slot="footer" variant="soft">Get started</pm-button></pm-card>
    <pm-card heading="Pro" description="For growing teams" surface="gradient" elevation="4"><p class="pm-text-3xl">$24</p><pm-button slot="footer">Start trial</pm-button></pm-card>
    <pm-card heading="Enterprise" description="For organisations"><p class="pm-text-3xl">$99</p><pm-button slot="footer" variant="soft">Contact sales</pm-button></pm-card>
  </div>
</main>`,
  },
];
