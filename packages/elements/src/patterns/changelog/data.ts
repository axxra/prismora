/**
 * Sample releases of the changelog page. Replace `releases` with your own (newest first), and `subscribe` with a
 * request to your server: the page and `behavior.ts` read nothing else.
 */

type Kind = 'new' | 'improved' | 'fixed';
type Tone = 'accent' | 'info' | 'success';
const KIND: Record<Kind, [label: string, tone: Tone]> = { new: ['New', 'accent'], improved: ['Improved', 'info'], fixed: ['Fixed', 'success'] };

/** version, date, title, then the changes as [kind, text] */
const rows: [string, string, string, [Kind, string][]][] = [
  ['4.8', '2 December 2026', 'Audit log', [
    ['new', 'Audit log: who changed what, with filters by person, action and date.'],
    ['new', 'Export the audit log as CSV.'],
    ['improved', 'The order list opens ten times faster in large workspaces.'],
    ['fixed', 'Invoices for annual plans showed the monthly price.'],
  ]],
  ['4.7', '18 November 2026', 'Passkeys', [
    ['new', 'Sign in with a passkey: no password, no code.'],
    ['improved', 'Two-step verification can use more than one authenticator app.'],
    ['fixed', 'The session list showed the wrong city for some mobile networks.'],
  ]],
  ['4.6', '4 November 2026', 'Server-side search', [
    ['new', 'Search runs on the server: results from every project, as you type.'],
    ['improved', 'Search understands typing mistakes.'],
    ['improved', 'Keyboard: press / to search from any page.'],
    ['fixed', 'Archived projects appeared in search results.'],
  ]],
  ['4.5', '21 October 2026', 'Roadmap sharing', [
    ['new', 'Share a read-only roadmap with a link.'],
    ['improved', 'Roadmap bars can be dragged by either end.'],
    ['fixed', 'A task moved twice quickly could land in the wrong column.'],
  ]],
  ['4.4', '7 October 2026', 'Webhooks', [
    ['new', 'Webhooks for orders, customers and invoices.'],
    ['new', 'Failed deliveries are retried for 24 hours.'],
    ['fixed', 'CSV import skipped the last row of some files.'],
  ]],
  ['4.3', '23 September 2026', 'Calendar sync', [
    ['new', 'Due dates appear in Google and Outlook calendars.'],
    ['improved', 'Notifications are grouped by day.'],
    ['fixed', 'The weekly report was sent twice to some people.'],
  ]],
  ['4.2', '9 September 2026', 'Seat billing', [
    ['improved', 'Seats are billed from the day they are added, not for the whole month.'],
    ['fixed', 'A removed member kept access for up to an hour.'],
  ]],
  ['4.1', '26 August 2026', 'Dark mode', [
    ['new', 'Dark mode, following your system or chosen by hand.'],
    ['improved', 'Charts are easier to read for people with colour blindness.'],
  ]],
];

export const releases = rows.map(([version, date, title, changes], i) => ({
  version, date, title, older: i >= 4,
  changes: changes.map(([kind, text]) => ({ kind, text, label: KIND[kind][0], tone: KIND[kind][1] })),
}));

/** Adds the address to your list, after a moment. In your app ask your server, and throw when it did not work: the page says so and lets the person try again. */
export function subscribe(_email: string): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 700));
}

export const data = {
  releases,
  latest: releases[0]?.version ?? '',
};
export type ChangelogData = typeof data;
