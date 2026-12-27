/**
 * Sample content of the help centre. Replace `categories`, `articles` and `questions` with your own: the counts
 * are worked out from them, and the page and `behavior.ts` read nothing else.
 */

export const categories = [
  { id: 'start', title: 'Getting started', text: 'Create a workspace, invite people, import data.', icon: 'rocket', tone: 'accent' },
  { id: 'billing', title: 'Billing and plans', text: 'Invoices, seats, cards and refunds.', icon: 'credit-card', tone: 'success' },
  { id: 'account', title: 'Account and security', text: 'Passwords, two-step verification, sessions.', icon: 'shield', tone: 'warning' },
  { id: 'team', title: 'Team and roles', text: 'Roles, permissions and single sign-on.', icon: 'users', tone: 'info' },
  { id: 'data', title: 'Import and export', text: 'CSV files, backups and the API.', icon: 'download', tone: 'secondary' },
  { id: 'apps', title: 'Integrations', text: 'Slack, GitHub, calendars and webhooks.', icon: 'plug', tone: 'accent' },
];

/** category, title, minutes to read */
const rows: [string, string, number][] = [
  ['start', 'Create your first workspace', 3],
  ['start', 'Invite your team', 2],
  ['start', 'Import tasks from a spreadsheet', 5],
  ['start', 'Set up your first roadmap', 6],
  ['billing', 'Change your plan', 2],
  ['billing', 'Add or remove seats', 3],
  ['billing', 'Download an invoice', 1],
  ['billing', 'Update the card on file', 2],
  ['billing', 'Ask for a refund', 3],
  ['account', 'Reset your password', 2],
  ['account', 'Turn on two-step verification', 4],
  ['account', 'Sign in with a passkey', 3],
  ['account', 'Sign out of other devices', 1],
  ['team', 'What each role can do', 4],
  ['team', 'Set up single sign-on', 8],
  ['team', 'Transfer ownership of a workspace', 3],
  ['data', 'Export orders as CSV', 2],
  ['data', 'Schedule a weekly backup', 4],
  ['data', 'Create an API key', 3],
  ['data', 'Delete your data', 3],
  ['apps', 'Connect Slack', 3],
  ['apps', 'Link GitHub pull requests', 5],
  ['apps', 'Sync with your calendar', 4],
  ['apps', 'Send events to a webhook', 6],
];
export const articles = rows.map(([category, title, minutes], i) => ({
  id: `h${i + 1}`, category, title, text: `${categories.find((c) => c.id === category)?.title ?? ''} · ${minutes} min read`,
}));

export const questions = [
  { id: 'q1', title: 'Can I try a paid plan before paying?', text: 'Yes. Every paid plan starts with 14 days free, and you are not asked for a card until the trial ends.' },
  { id: 'q2', title: 'What happens to my data if I cancel?', text: 'You keep your plan until the end of the time you paid for. After that the workspace moves to Starter. Nothing is deleted, and you can export everything at any time.' },
  { id: 'q3', title: 'Do you offer a discount for charities and schools?', text: 'Yes, 50% on every plan. Write to us from your organisation’s address and we set it up within a day.' },
  { id: 'q4', title: 'Where is my data stored?', text: 'In the region you choose when you create the workspace: the European Union or the United States. It never leaves that region.' },
  { id: 'q5', title: 'How do I reach a person?', text: 'Write to help@lumen.example or use the chat in the app, Monday to Friday, 08:00 to 18:00 UTC. We answer within one working day, on the Business plan within four hours.' },
];

export const data = {
  categories: categories.map((c) => ({ ...c, count: `${articles.filter((a) => a.category === c.id).length} articles` })),
  articles,
  questions,
  total: `${articles.length} articles`,
};
export type HelpData = typeof data;
