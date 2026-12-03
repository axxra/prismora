/**
 * App shell shared by the application templates: sidebar, top bar, content. On phones the sidebar becomes the
 * bottom tab bar (native mobile) or a drawer opened from the menu button (responsive web).
 */

export type ShellPage = 'dashboard' | 'orders' | 'inbox' | 'projects' | 'settings' | 'profile';

const NAV: [page: ShellPage, href: string, label: string, icon: string, count?: [number, string]][] = [
  ['dashboard', '/dashboard', 'Overview', 'home'],
  ['orders', '/orders', 'Orders', 'box', [12, '{count} new']],
  ['inbox', '/inbox', 'Inbox', 'inbox', [4, '{count} unread']],
  ['projects', '/projects', 'Projects', 'columns'],
  ['settings', '/settings', 'Settings', 'settings'],
];

const pad = (text: string, by: string) => text.split('\n').map((l) => (l ? by + l : l)).join('\n');

/** Wrap page content (markup inside `<main>`) in the app shell. */
export function shell(current: ShellPage, content: string, opts: { search?: string } = {}): string {
  const items = NAV.map(([page, href, label, icon, count]) =>
    `<pm-nav-item href="${href}" label="${label}" icon="${icon}"${count ? ` count="${count[0]}" count-label="${count[1]}"` : ''}${page === current ? ' current' : ''}></pm-nav-item>`);
  return `<div class="pm-app" mobile>
  <aside class="pm-app-side" id="app-side" popover aria-label="Workspace">
    <a href="/dashboard" class="pm-cluster pm-weight-bold" style="padding-inline: var(--pm-space-2); color: inherit; text-decoration: none; font-size: var(--pm-font-size-lg)"><pm-icon name="zap" style="color: var(--pm-color-accent-text)"></pm-icon>Lumen</a>
    <pm-nav label="Main">
      ${items.join('\n      ')}
    </pm-nav>
    <span class="pm-spacer"></span>
    <pm-card size="sm" surface="gradient">
      <span class="pm-weight-semibold">Upgrade to Business</span>
      <p class="pm-text-sm pm-muted">SSO, audit log and priority support.</p>
      <pm-button slot="footer" size="sm" href="/pricing">See plans</pm-button>
    </pm-card>
  </aside>
  <div class="pm-app-main">
    <header class="pm-app-bar">
      <pm-button class="pm-app-menu" variant="ghost" tone="neutral" icon icon-start="menu" label="Open menu" popovertarget="app-side"></pm-button>
      <pm-input type="search" label="Search" hide-label placeholder="${opts.search ?? 'Search…'}" icon-start="search" size="sm" style="inline-size: min(100%, 22rem)"></pm-input>
      <span class="pm-spacer"></span>
      <pm-indicator count="3" label="{count} unread"><pm-button variant="ghost" tone="neutral" icon icon-start="bell" label="Notifications" href="/inbox"></pm-button></pm-indicator>
      <pm-button variant="ghost" tone="neutral" icon label="Account menu" popovertarget="account-menu" aria-haspopup="menu"><pm-avatar slot="start" name="Ada Lovelace" size="sm" status="online"></pm-avatar></pm-button>
      <pm-menu id="account-menu">
        <a role="menuitem" href="/profile">Profile</a>
        <a role="menuitem" href="/settings">Settings</a>
        <hr>
        <a role="menuitem" href="/sign-in">Sign out</a>
      </pm-menu>
    </header>
    <main class="pm-app-content">
${pad(content, '      ')}
    </main>
  </div>
</div>`;
}
