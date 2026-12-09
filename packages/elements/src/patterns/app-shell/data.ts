/**
 * Sample data of the app shell: the workspaces of the switcher in the sidebar, and the recent items and actions of
 * the command palette (⌘K / Ctrl+K). The shell's markup lists the same entries; `behavior.ts` reads a workspace's
 * name and plan from here when one is picked. Replace them with what your API returns for the signed-in person.
 */

export interface Workspace {
  id: string;
  name: string;
  /** The plan it is on, shown under its name in the switcher. */
  plan: string;
  members: number;
}

/** An entry of the command palette. With `href` choosing it opens the page; without, `behavior.ts` runs it. */
export interface PaletteItem {
  value: string;
  label: string;
  /** More words it is found by. */
  keywords?: string;
  href?: string;
}

export const workspaces: Workspace[] = [
  { id: 'analytical', name: 'Analytical Engines', plan: 'Business', members: 24 },
  { id: 'northwind', name: 'Northwind Traders', plan: 'Pro', members: 8 },
  { id: 'sandbox', name: 'Ada’s sandbox', plan: 'Free', members: 1 },
];

/** Things opened lately, newest first. */
export const recent: PaletteItem[] = [
  { value: 'recent-order', label: 'Order #1042, Grace Hopper', keywords: 'order 1042', href: '/orders' },
  { value: 'recent-customer', label: 'Margaret Hamilton, customer', keywords: 'customer', href: '/customer' },
  { value: 'recent-board', label: 'Spring launch board', keywords: 'project sprint', href: '/projects' },
];

/** What the palette can do besides opening pages. */
export const actions: PaletteItem[] = [
  { value: 'new-project', label: 'New project', keywords: 'create add board', href: '/projects' },
  { value: 'invite', label: 'Invite people', keywords: 'team member add', href: '/team' },
  { value: 'copy-link', label: 'Copy the link to this page', keywords: 'share url' },
  { value: 'display', label: 'Display settings', keywords: 'dark light mode theme surface density text size motion' },
  { value: 'sign-out', label: 'Sign out', keywords: 'log out leave', href: '/sign-in' },
];

export const data = {
  workspaces,
  /** The workspace that is open. */
  current: 'analytical',
  recent,
  actions,
};

export type ShellData = typeof data;
