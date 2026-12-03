/**
 * Pages the 404 page can suggest. Replace `pages` with your own site map, or the filter in `behavior.ts` with a
 * request to your search: the page reads nothing else.
 */

export const pages = [
  { title: 'Product overview', text: 'What Lumen does', href: '/', icon: 'home' },
  { title: 'Pricing', text: 'Plans, seats and what each includes', href: '/pricing', icon: 'credit-card' },
  { title: 'Sign in', text: 'Open your workspace', href: '/sign-in', icon: 'user' },
  { title: 'Help centre', text: 'Guides and answers', href: '/help', icon: 'life-buoy' },
  { title: 'Contact', text: 'Talk to a person', href: '/contact', icon: 'mail' },
  { title: 'Changelog', text: 'What is new', href: '/changelog', icon: 'sparkles' },
  { title: 'Blog', text: 'Notes from the team', href: '/blog', icon: 'file-text' },
  { title: 'System status', text: 'Is everything working?', href: '/status', icon: 'activity' },
  { title: 'Billing and invoices', text: 'Download an invoice, change your plan', href: '/billing', icon: 'credit-card' },
  { title: 'Account settings', text: 'Password, two-step verification, sessions', href: '/settings', icon: 'settings' },
];

export const data = {
  pages: pages.map((page, i) => ({ ...page, extra: i >= 4 })),
};
export type NotFoundData = typeof data;
