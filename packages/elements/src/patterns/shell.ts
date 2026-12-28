/**
 * App shell shared by the application templates: `pm-app` with a sidebar, `pm-app-bar` and the page. The shell
 * picks the navigation for the screen: sidebar, icon rail or drawer on the web; tab bar and labelled rail in native mode.
 * The sidebar starts with a workspace switcher, and the search field in the bar opens a command palette (⌘K / Ctrl+K)
 * with every page, recent items, actions and the workspaces. Their behaviour is `app-shell/behavior.ts`, which every
 * application template starts; the workspaces and palette entries are `app-shell/data.ts`.
 */
import { data as shellData } from './app-shell/data';
import { messages } from './inbox/data';
import { notifications } from './notifications/data';
import { orders } from './orders/data';
import { displayControls, displayDrawer } from './display-settings';
import { indent } from '../indent';

export type ShellPage = 'dashboard' | 'orders' | 'customers' | 'inbox' | 'tickets' | 'analytics' | 'reports' | 'projects' | 'calendar' | 'files' | 'chat' | 'assistant'
  | 'team' | 'billing' | 'integrations' | 'api-keys' | 'audit-log' | 'settings' | 'profile' | 'notifications';

type NavItem = [page: ShellPage, href: string, label: string, icon: string, count?: [number, string]];
/**
 * The first four are the tabs of the phone tab bar; the rest are under "More". A page below one of these (an order,
 * an invoice, two-factor set-up) passes its parent as `current`, so the parent stays highlighted.
 */
const NAV: [group: string, items: NavItem[]][] = [
  ['Workspace', [
    ['dashboard', '/dashboard', 'Overview', 'home'],
    ['orders', '/orders', 'Orders', 'box', [orders.filter((o) => o.status === 'Pending').length, '{count} pending']],
    ['customers', '/customer', 'Customers', 'users'],
    ['inbox', '/inbox', 'Inbox', 'inbox', [messages.filter((m) => m.folder === 'inbox' && !m.read).length, '{count} unread']],
    ['tickets', '/tickets', 'Tickets', 'life-buoy'],
  ]],
  ['Work', [
    ['analytics', '/analytics', 'Analytics', 'bar-chart'],
    ['reports', '/reports', 'Reports', 'pie-chart'],
    ['projects', '/projects', 'Projects', 'columns'],
    ['calendar', '/calendar', 'Calendar', 'calendar'],
    ['files', '/files', 'Files', 'folder'],
    ['chat', '/chat', 'Chat', 'message-circle'],
    ['assistant', '/assistant', 'Assistant', 'sparkles'],
  ]],
  ['Admin', [
    ['team', '/team', 'Team', 'user-plus'],
    ['billing', '/billing', 'Billing', 'credit-card'],
    ['integrations', '/integrations', 'Integrations', 'blocks'],
    ['api-keys', '/settings/api-keys', 'API keys', 'key'],
    ['audit-log', '/audit-log', 'Audit log', 'scroll-text'],
    ['settings', '/settings', 'Settings', 'settings'],
  ]],
];

/** Pages that are not in the navigation but are in the palette. */
const MORE: [href: string, label: string, keywords: string][] = [
  ['/orders/4862', 'Order #4862', 'order grace hopper shipping refund'],
  ['/invoices/INV-4861', 'Invoice INV-4861', 'invoice alan turing receipt print pay'],
  ['/security/two-factor', 'Two-factor authentication', 'security 2fa mfa authenticator recovery codes'],
  ['/profile', 'Profile', 'account me avatar'],
  ['/notifications', 'Notifications', 'alerts bell'],
];

export interface ShellOptions {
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
    ${workspaceButton('')}
    <pm-nav label="Main">
      ${groups.join('\n      ')}
    </pm-nav>
    <div class="pm-app-side-footer">
      <pm-card class="pm-app-full" size="sm" surface="gradient">
        <span class="pm-weight-semibold">Storage is 86% full</span>
        <p class="pm-text-sm pm-muted">214 of 250 GB are in use.</p>
        <pm-button slot="footer" size="sm" href="/usage">See usage</pm-button>
      </pm-card>
    </div>
  </aside>
  <div class="pm-app-main">
    <pm-app-bar nav-toggle${opts.back ? ` back="${opts.back}"` : ''}>
      ${workspaceButton('start')}
      <pm-button slot="search" class="pm-app-search" variant="outline" tone="neutral" icon-start="search" commandfor="command-palette" command="--open" aria-haspopup="dialog"><span class="pm-app-search-text">Search or jump to…</span><pm-kbd slot="end" data-ref="shortcut">Ctrl+K</pm-kbd></pm-button>
      ${displayControls('end', 'md')}
      <pm-indicator slot="end" count="${notifications.filter((n) => n.unread).length}" label="{count} unread"><pm-button variant="ghost" tone="neutral" icon icon-start="bell" label="Notifications" href="/notifications"></pm-button></pm-indicator>
      <pm-button slot="end" variant="ghost" tone="neutral" icon label="Account menu" popovertarget="account-menu" aria-haspopup="menu"><pm-avatar slot="start" name="Ada Lovelace" size="sm" status="online"></pm-avatar></pm-button>
      <pm-menu slot="end" id="account-menu">
        <a role="menuitem" href="/profile">Profile</a>
        <a role="menuitem" href="/settings">Settings</a>
        <hr>
        <a role="menuitem" href="/sign-in">Sign out</a>
      </pm-menu>
    </pm-app-bar>
    <main class="pm-app-content">
${indent(content, '      ')}
    </main>
  </div>${opts.detail ? `\n  <aside class="pm-app-detail" aria-label="${opts.detail.label}">\n${indent(opts.detail.content, '    ')}\n  </aside>` : ''}
</pm-app>
${displayDrawer}
${palette}${opts.after ? `\n${opts.after}` : ''}`;
}

/**
 * The workspace switcher: in the sidebar a full-width button with the workspace's name (its avatar alone in a rail),
 * in the bar's start an avatar that shows only beside a phone's tab bar, where the sidebar is not drawn.
 */
function workspaceButton(slot: '' | 'start'): string {
  const ws = shellData.workspaces.find((w) => w.id === shellData.current);
  if (!ws) throw new Error(`No workspace ${shellData.current}`);
  // The workspace's name, drawn or only read out, names the button: the avatar beside it would say it twice.
  const avatar = `<pm-avatar slot="start" aria-hidden="true" name="${ws.name}" size="sm" shape="square"></pm-avatar>`;
  // The menu sits in the bar, which every presentation draws (a tab bar hides the rest of the sidebar).
  if (slot) return `<pm-button slot="start" class="pm-workspace pm-tab-bar-only" variant="ghost" tone="neutral" popovertarget="workspace-menu" aria-haspopup="menu" data-ref="workspace">${avatar}<span class="pm-visually-hidden" data-ref="workspace-name">${ws.name}</span></pm-button>
      ${workspaceMenu}`;
  return `<pm-button class="pm-workspace" variant="ghost" tone="neutral" popovertarget="workspace-menu" aria-haspopup="menu" data-ref="workspace">${avatar}<span class="pm-workspace-name" data-ref="workspace-name">${ws.name}</span><pm-icon slot="end" class="pm-workspace-chevron" name="chevrons-up-down"></pm-icon></pm-button>`;
}

/** The workspaces, with a tick on the open one, and "Create workspace". */
const workspaceMenu = (() => {
  const item = (w: (typeof shellData.workspaces)[number]) => `<button role="menuitemradio" aria-checked="${w.id === shellData.current}" data-workspace="${w.id}"><pm-avatar name="${w.name}" size="xs" shape="square"></pm-avatar><span class="pm-stack pm-gap-0 pm-grow"><span>${w.name}</span><span class="pm-text-xs pm-muted">${w.plan} · ${w.members} ${w.members === 1 ? 'member' : 'members'}</span></span></button>`;
  return `<pm-menu slot="start" id="workspace-menu" class="pm-workspace-menu" data-tick="end" data-ref="workspace-menu">
        <div role="group" aria-labelledby="workspace-menu-label">
          <span class="pm-menu-label" id="workspace-menu-label">Workspaces</span>
          ${shellData.workspaces.map(item).join('\n          ')}
        </div>
        <hr>
        <a role="menuitem" href="/onboarding"><pm-icon name="plus"></pm-icon>Create workspace</a>
      </pm-menu>`;
})();

/** The command palette: every page of the navigation and more, recent items, actions and the other workspaces. */
const palette = ((): string => {
  const entry = (group: string, value: string, label: string, keywords?: string, href?: string, extra = '') =>
    `<pm-command-item value="${value}" group="${group}"${keywords ? ` keywords="${keywords}"` : ''}${href ? ` href="${href}"` : ''}${extra}>${label}</pm-command-item>`;
  const pages = [...NAV.flatMap(([, items]) => items.map(([, href, label]) => [href, label, ''] as const)), ...MORE];
  const items = [
    ...shellData.recent.map((r) => entry('Recent', r.value, r.label, r.keywords, r.href)),
    ...pages.map(([href, label, keywords]) => entry('Pages', `page:${href.slice(1)}`, label, keywords || undefined, href)),
    ...shellData.actions.map((a) => entry('Actions', a.value, a.label, a.keywords, a.href)),
    ...shellData.workspaces.map((w) => entry('Workspaces', `workspace:${w.id}`, `Switch to ${w.name}`, 'workspace team organisation', undefined, ` data-workspace="${w.id}"${w.id === shellData.current ? ' disabled' : ''}`)),
    entry('Workspaces', 'create-workspace', 'Create workspace', 'new workspace organisation', '/onboarding'),
  ];
  return `<pm-command id="command-palette" label="Search and commands" placeholder="Pages, actions, workspaces…" data-ref="palette">
  ${items.join('\n  ')}
</pm-command>`;
})();
