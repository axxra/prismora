/**
 * App shell shared by the application templates: `pm-app` with a sidebar, `pm-app-bar` and the page. The shell
 * picks the navigation for the screen: sidebar, icon rail or drawer on the web; tab bar and labelled rail in native mode.
 */
import { displayControls, displayDrawer } from './display-settings';

export type ShellPage = 'dashboard' | 'orders' | 'customers' | 'inbox' | 'analytics' | 'projects' | 'chat' | 'assistant' | 'team' | 'billing' | 'settings' | 'profile' | 'notifications';

type NavItem = [page: ShellPage, href: string, label: string, icon: string, count?: [number, string]];
/** The first four are the tabs of the phone tab bar; the rest are under "More". */
const NAV: [group: string, items: NavItem[]][] = [
  ['Workspace', [
    ['dashboard', '/dashboard', 'Overview', 'home'],
    ['orders', '/orders', 'Orders', 'box', [12, '{count} new']],
    ['customers', '/customer', 'Customers', 'users'],
    ['inbox', '/inbox', 'Inbox', 'inbox', [4, '{count} unread']],
  ]],
  ['Work', [
    ['analytics', '/analytics', 'Analytics', 'bar-chart'],
    ['projects', '/projects', 'Projects', 'columns'],
    ['chat', '/chat', 'Chat', 'message-circle'],
    ['assistant', '/assistant', 'Assistant', 'sparkles'],
  ]],
  ['Admin', [
    ['team', '/team', 'Team', 'user-plus'],
    ['billing', '/billing', 'Billing', 'credit-card'],
    ['settings', '/settings', 'Settings', 'settings'],
  ]],
];

const pad = (text: string, by: string) => text.split('\n').map((l) => (l ? by + l : l)).join('\n');

export interface ShellOptions {
  /** Placeholder of the search field in the bar. */
  search?: string;
  /** Where the bar's back button goes in native mode (a parent page). */
  back?: string;
  /** Markup of the detail pane (`<aside class="pm-app-detail">`), with its accessible name. */
  detail?: { label: string; content: string };
  /** Markup after the shell: dialogs and drawers the page opens. */
  after?: string;
}

/**
 * The shell as a layout for an app: the same markup around `content` (pass the layout's children marker), with the
 * navigation highlighting the item of the page that is open (`auto-current`) instead of a fixed one.
 */
export function shellLayout(content: string): string {
  return shell(undefined, content).replace('<pm-nav label="Main">', '<pm-nav label="Main" auto-current>');
}

/** Wrap page content (markup inside `<main>`) in the app shell. */
export function shell(current: ShellPage | undefined, content: string, opts: ShellOptions = {}): string {
  const item = ([page, href, label, icon, count]: NavItem) =>
    `<pm-nav-item href="${href}" label="${label}" icon="${icon}"${count ? ` count="${count[0]}" count-label="${count[1]}"` : ''}${page === current ? ' current' : ''}></pm-nav-item>`;
  const groups = NAV.map(([group, items]) => `<pm-nav-group label="${group}">\n        ${items.map(item).join('\n        ')}\n      </pm-nav-group>`);
  return `<pm-app mobile collapsible persist="lumen">
  <aside class="pm-app-side" aria-label="Workspace">
    <a href="/dashboard" class="pm-brand"><pm-icon name="zap"></pm-icon><span class="pm-brand-name">Lumen</span></a>
    <pm-nav label="Main">
      ${groups.join('\n      ')}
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
    <pm-app-bar nav-toggle${opts.back ? ` back="${opts.back}"` : ''}>
      <pm-input slot="search" type="search" label="Search" hide-label placeholder="${opts.search ?? 'Search…'}" icon-start="search"></pm-input>
      ${displayControls('end', 'md')}
      <pm-indicator slot="end" count="3" label="{count} unread"><pm-button variant="ghost" tone="neutral" icon icon-start="bell" label="Notifications" href="/notifications"></pm-button></pm-indicator>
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
  </div>${opts.detail ? `\n  <aside class="pm-app-detail" aria-label="${opts.detail.label}">\n${pad(opts.detail.content, '    ')}\n  </aside>` : ''}
</pm-app>
${displayDrawer}${opts.after ? `\n${opts.after}` : ''}`;
}
