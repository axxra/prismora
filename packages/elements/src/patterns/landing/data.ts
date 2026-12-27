/**
 * Content of the landing page. Replace the texts with your own: the page renders every list from here, and
 * `behavior.ts` only handles the sign-up form, which calls `signUp`: replace it with a request to your server.
 */

export interface Feature { icon: string; title: string; text: string; tone: 'accent' | 'secondary' | 'success' | 'info' | 'warning' }
export interface Step { number: string; title: string; text: string }
export interface Figure { value: number; suffix: string; label: string }
export interface Quote { text: string; name: string; role: string }
export interface Faq { question: string; answer: string }

/** Sends a sign-up link to the address, after a moment. In your app ask your server, and throw when it did not work: the page says so and lets the person try again. */
export function signUp(_email: string): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 700));
}

const features: Feature[] = [
  { icon: 'layout', tone: 'accent', title: 'Roadmaps people read', text: 'Plan quarters on a timeline, link every item to its work, and share it with one address.' },
  { icon: 'columns', tone: 'secondary', title: 'Boards that keep up', text: 'Drag tasks across stages with mouse, touch or keyboard. Limits show when a stage is full.' },
  { icon: 'bar-chart', tone: 'success', title: 'Metrics beside the plan', text: 'Connect your data and see whether a launch moved the number it was meant to move.' },
  { icon: 'workflow', tone: 'info', title: 'Automations', text: 'Move tasks, notify people and close sprints by rule, not by hand.' },
  { icon: 'shield-check', tone: 'warning', title: 'Ready for audits', text: 'Single sign-on, roles and a full audit log on the Business plan.' },
  { icon: 'smartphone', tone: 'accent', title: 'At home on a phone', text: 'A tab bar, sheets and swipe actions, with drafts that survive a tunnel.' },
];

const steps: Step[] = [
  { number: '1', title: 'Bring your work', text: 'Import from a spreadsheet or your current tracker in a few minutes.' },
  { number: '2', title: 'Plan the quarter', text: 'Group work into goals and give each one a number to move.' },
  { number: '3', title: 'Ship and measure', text: 'Close the sprint and watch the goal move, in the same view.' },
];

const figures: Figure[] = [
  { value: 12000, suffix: '+', label: 'teams plan with Lumen' },
  { value: 38, suffix: 'M', label: 'tasks shipped' },
  { value: 2.4, suffix: '×', label: 'faster releases, on average' },
  { value: 99.99, suffix: '%', label: 'uptime over the last year' },
];

const quotes: Quote[] = [
  { text: 'We replaced three tools, and the planning meeting got thirty minutes shorter.', name: 'Edith Clarke', role: 'VP Product, Northwind' },
  { text: 'The phone app is the first one my team opens without being asked.', name: 'Kurt Gödel', role: 'Engineering Lead, Globex' },
  { text: 'Metrics next to the roadmap changed how we decide what to build.', name: 'Gertrude Cox', role: 'Head of Data, Initech' },
];

const faqs: Faq[] = [
  { question: 'Is there a free plan?', answer: 'Yes. Teams of up to five people use every core feature for free, for as long as they like.' },
  { question: 'Can we import from our current tool?', answer: 'Importers for spreadsheets and the common trackers are built in. Most teams are moved within an afternoon.' },
  { question: 'Where is our data stored?', answer: 'In the region you choose when you create the workspace: the European Union or the United States.' },
  { question: 'Do you offer single sign-on?', answer: 'SAML and OIDC single sign-on, roles and the audit log are part of the Business plan.' },
];

export const data = {
  /** Words the headline types one after another. */
  words: ['roadmaps', 'sprints', 'launches', 'metrics'],
  logos: [
    { name: 'Northwind', icon: 'compass' }, { name: 'Globex', icon: 'globe' }, { name: 'Initech', icon: 'cpu' }, { name: 'Umbrella', icon: 'umbrella' },
    { name: 'Hooli', icon: 'cloud' }, { name: 'Stark', icon: 'zap' }, { name: 'Wayne', icon: 'shield' }, { name: 'Acme', icon: 'box' },
  ],
  features,
  steps,
  figures,
  quotes,
  faqs,
};
export type LandingData = typeof data;
