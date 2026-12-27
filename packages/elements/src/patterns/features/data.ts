/**
 * Content of the features page. Replace the texts with your own: the page renders every list from here, and
 * `behavior.ts` reads `features` (for the job switch) and `integrations` (for their search). Replace `signUp` with a
 * request to your server.
 */

export type Job = 'plan' | 'build' | 'measure' | 'admin';
export interface Feature { job: Job; icon: string; title: string; text: string; tone: 'accent' | 'secondary' | 'success' | 'info' | 'warning' }
export interface Integration { name: string; icon: string; text: string; kind: string }
/** A type alias, not an interface: table rows must be assignable to a plain record. */
export type CompareRow = { need: string; lumen: string; sheets: string; tools: string };

export const jobs: { value: 'all' | Job; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'plan', label: 'Plan' },
  { value: 'build', label: 'Build' },
  { value: 'measure', label: 'Measure' },
  { value: 'admin', label: 'Admin' },
];

export const features: Feature[] = [
  { job: 'plan', icon: 'layout', tone: 'accent', title: 'Roadmaps people read', text: 'Quarters on a timeline, every item linked to its work, shared with one address.' },
  { job: 'plan', icon: 'target', tone: 'secondary', title: 'Goals with a number', text: 'Give each goal the metric it should move, and see the work behind it.' },
  { job: 'plan', icon: 'calendar', tone: 'info', title: 'Capacity planning', text: 'Holidays and on-call weeks come off the plan before the sprint starts.' },
  { job: 'build', icon: 'columns', tone: 'secondary', title: 'Boards that keep up', text: 'Drag tasks with mouse, touch or keyboard. Limits show when a stage is full.' },
  { job: 'build', icon: 'git-branch', tone: 'accent', title: 'Linked to your code', text: 'Pull requests move their task along, and a merged one closes it.' },
  { job: 'build', icon: 'workflow', tone: 'info', title: 'Automations', text: 'Move tasks, notify people and close sprints by rule, not by hand.' },
  { job: 'measure', icon: 'bar-chart', tone: 'success', title: 'Metrics beside the plan', text: 'See whether a launch moved the number it was meant to move.' },
  { job: 'measure', icon: 'gauge', tone: 'warning', title: 'Cycle time', text: 'How long work takes from start to shipped, per team and per kind of task.' },
  { job: 'measure', icon: 'file-text', tone: 'accent', title: 'Reports that write themselves', text: 'A weekly summary of what shipped and what slipped, in every inbox on Monday.' },
  { job: 'admin', icon: 'shield-check', tone: 'warning', title: 'Single sign-on', text: 'SAML and SCIM, so people join and leave with your directory.' },
  { job: 'admin', icon: 'key', tone: 'secondary', title: 'Roles and permissions', text: 'Who can see, edit and share, per workspace and per project.' },
  { job: 'admin', icon: 'eye', tone: 'info', title: 'Audit log', text: 'Every change, who made it and when, kept for 90 days and exportable.' },
];

export const integrations: Integration[] = [
  { name: 'Code hosting', icon: 'git-branch', text: 'Branches, pull requests and releases.', kind: 'Engineering' },
  { name: 'Chat', icon: 'message-square', text: 'Updates in the channel each project picks.', kind: 'Communication' },
  { name: 'Calendar', icon: 'calendar', text: 'Milestones and launches as events.', kind: 'Planning' },
  { name: 'Email', icon: 'mail', text: 'Turn a message into a task by forwarding it.', kind: 'Communication' },
  { name: 'Data warehouse', icon: 'database', text: 'Metrics from your own tables, every hour.', kind: 'Data' },
  { name: 'Webhooks', icon: 'webhook', text: 'Send any change to your own service.', kind: 'Engineering' },
];

/** Sends a sign-up link to the address, after a moment. In your app ask your server, and throw when it did not work: the page says so and lets the person try again. */
export function signUp(_email: string): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 700));
}

const compare: CompareRow[] = [
  { need: 'A roadmap people read', lumen: 'Built in, shared by link', sheets: 'By hand, goes stale', tools: 'One more tool' },
  { need: 'Work linked to the plan', lumen: 'Automatic', sheets: 'Copied over', tools: 'Through plug-ins' },
  { need: 'Metrics beside goals', lumen: 'Live, every hour', sheets: 'Pasted in each week', tools: 'In a third tool' },
  { need: 'Phone app', lumen: 'Yes, works offline', sheets: 'Hard to read', tools: 'Some of them' },
  { need: 'Single sign-on and audit log', lumen: 'Business plan', sheets: 'No', tools: 'Each one separately' },
];

export const data = {
  jobs,
  features,
  /** The headline counts of the job switch: "12 features". */
  featureCount: `${features.length} features`,
  spotlight: [
    { icon: 'check-circle', title: 'One plan, three views', text: 'The same items as a roadmap, a board and a list.' },
    { icon: 'check-circle', title: 'Numbers next to the work', text: 'Each goal shows its metric and the tasks behind it.' },
    { icon: 'check-circle', title: 'Nothing to maintain', text: 'Updates arrive every two weeks without anyone installing them.' },
  ],
  integrations,
  compareColumns: [
    { key: 'need', label: 'What you need', stack: 'title' as const },
    { key: 'lumen', label: 'Lumen' },
    { key: 'sheets', label: 'Spreadsheets' },
    { key: 'tools', label: 'Separate tools' },
  ],
  compare,
  faqs: [
    { question: 'Can we bring our current work?', answer: 'Yes. Import from a spreadsheet or from the common trackers; links and owners come along.' },
    { question: 'Does it work for teams outside engineering?', answer: 'Marketing, design and support teams plan in Lumen too: boards and goals are not tied to code.' },
    { question: 'Where is our data kept?', answer: 'In the European Union or the United States, your choice, encrypted at rest and in transit.' },
    { question: 'Is there an API?', answer: 'Every screen is built on the same public API, with webhooks for every change.' },
  ],
};
export type FeaturesData = typeof data;
