/**
 * App shell shared by the application templates: `pm-app` with a sidebar, `pm-app-bar` and the page. The shell
 * picks the navigation for the screen: sidebar, icon rail or drawer on the web; tab bar and labelled rail in native mode.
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
  return `<pm-app mobile collapsible persist="lumen">
  <aside class="pm-app-side" aria-label="Workspace">
    <a href="/dashboard" class="pm-brand"><pm-icon name="zap"></pm-icon><span class="pm-brand-name">Lumen</span></a>
    <pm-nav label="Main">
      ${items.join('\n      ')}
    </pm-nav>
    <div class="pm-app-side-footer">
      <pm-card class="pm-app-full" size="sm" surface="gradient">
        <span class="pm-weight-semibold">Upgrade to Business</span>
        <p class="pm-text-sm pm-muted">SSO, audit log and priority support.</p>
        <pm-button slot="footer" size="sm" href="/pricing">See plans</pm-button>
      </pm-card>
    </div>
  </aside>
  <div class="pm-app-main">
    <pm-app-bar nav-toggle>
      <pm-input slot="search" type="search" label="Search" hide-label placeholder="${opts.search ?? 'Search…'}" icon-start="search" size="sm"></pm-input>
      <pm-indicator slot="end" count="3" label="{count} unread"><pm-button variant="ghost" tone="neutral" icon icon-start="bell" label="Notifications" href="/inbox"></pm-button></pm-indicator>
      <pm-button slot="end" variant="ghost" tone="neutral" icon label="Account menu" popovertarget="account-menu" aria-haspopup="menu"><pm-avatar slot="start" name="Ada Lovelace" size="sm" status="online"></pm-avatar></pm-button>
      <pm-menu slot="end" id="account-menu">
        <a role="menuitem" href="/profile">Profile</a>
        <a role="menuitem" href="/settings">Settings</a>
        <hr>
        <a role="menuitem" href="/sign-in">Sign out</a>
      </pm-menu>
    </pm-app-bar>
    <main class="pm-app-content">
${pad(content, '      ')}
    </main>
  </div>
</pm-app>`;
}
