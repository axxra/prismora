/**
 * Sample integrations of the Integrations page. Replace `integrations` with the apps your product connects to and
 * whether this workspace has connected each one: the counts and filters are worked out from it, and the page and
 * `behavior.ts` read nothing else. The cards show each name's initials: put a product's own logo in the avatar's
 * `src` when you have one.
 */

export type Category = 'Communication' | 'Developer' | 'Payments' | 'Storage' | 'Analytics';

export interface Integration {
  id: string;
  name: string;
  category: Category;
  description: string;
  /** What Lumen may do in the other app, as asked when connecting. */
  permissions: { value: string; label: string }[];
  connected: boolean;
  /** For the card's markup: the opposite of `connected`. */
  available: boolean;
  /** The account it is connected to, shown on the card. */
  account: string;
}

const I = (id: string, name: string, category: Category, description: string, permissions: [string, string][], account = ''): Integration =>
  ({ id, name, category, description, permissions: permissions.map(([value, label]) => ({ value, label })), connected: !!account, available: !account, account });

export const integrations: Integration[] = [
  I('slack', 'Slack', 'Communication', 'Post new orders and replies to tickets in a channel.', [['post', 'Post messages'], ['read', 'Read channel names']], 'lumen-works.slack.com'),
  I('teams', 'Microsoft Teams', 'Communication', 'Send alerts and daily summaries to a team.', [['post', 'Post messages']]),
  I('mail', 'Mailgun', 'Communication', 'Send receipts and notifications from your own domain.', [['send', 'Send email'], ['events', 'Read delivery events']]),
  I('github', 'GitHub', 'Developer', 'Link issues to tickets and see deploys on the timeline.', [['issues', 'Read and create issues'], ['deploys', 'Read deployments']], 'lumen-works'),
  I('sentry', 'Sentry', 'Developer', 'Attach errors to the customer who saw them.', [['events', 'Read error events']]),
  I('webhooks', 'Webhooks', 'Developer', 'Send any event to a URL you choose, signed.', [['send', 'Send events']]),
  I('stripe', 'Stripe', 'Payments', 'Take card payments and sync refunds and payouts.', [['charges', 'Create charges'], ['refunds', 'Issue refunds']], 'acct_1Lumen'),
  I('paypal', 'PayPal', 'Payments', 'Let customers pay with their PayPal balance.', [['charges', 'Create payments']]),
  I('drive', 'Google Drive', 'Storage', 'Save exports and invoices to a shared folder.', [['write', 'Create files'], ['read', 'Read the chosen folder']]),
  I('dropbox', 'Dropbox', 'Storage', 'Back up attachments every night.', [['write', 'Create files']]),
  I('ga', 'Google Analytics', 'Analytics', 'Send sign-ups and purchases as conversions.', [['events', 'Send events']], 'G-4LUMEN'),
  I('segment', 'Segment', 'Analytics', 'Forward every event to the tools you already use.', [['events', 'Send events']]),
];

export const CATEGORIES: Category[] = ['Communication', 'Developer', 'Payments', 'Storage', 'Analytics'];

export const data = {
  integrations,
  /** The category filter: every category, and all. */
  categories: [{ value: 'all', label: 'All categories' }, ...CATEGORIES.map((c) => ({ value: c as string, label: c as string }))],
  /** Line under the title; the page updates it as apps are connected. */
  summary: `${integrations.filter((i) => i.connected).length} of ${integrations.length} connected`,
  /** Settings of a connected app, in the configure drawer. */
  channels: [{ value: 'general', label: '#general' }, { value: 'orders', label: '#orders' }, { value: 'support', label: '#support' }],
};

export type IntegrationsData = typeof data;
