/**
 * Sample data of the careers page. Replace `roles` with the open positions from your applicant tracking system: the
 * list, its filters and the job detail are all worked out from it, and the page and `behavior.ts` read nothing else
 * (besides the texts of `benefits`). Replace `apply` with a request to your server.
 */

export type Department = 'Engineering' | 'Design' | 'Product' | 'Customers' | 'Marketing';
export interface Role {
  id: string;
  title: string;
  department: Department;
  location: string;
  remote: boolean;
  /** Full time, part time, contract. */
  kind: string;
  salary: string;
  summary: string;
  duties: string[];
  needs: string[];
}

export const roles: Role[] = [
  {
    id: 'senior-frontend', title: 'Senior Frontend Engineer', department: 'Engineering', location: 'London', remote: true, kind: 'Full time', salary: '£85,000–£105,000',
    summary: 'Build the roadmap and board views that twelve thousand teams open every morning.',
    duties: ['Own a part of the web app from the first sketch to the release', 'Keep pages fast: every view has a budget and a test', 'Review code and pair with the designers on interactions'],
    needs: ['Five years building web apps in TypeScript', 'A feel for accessible, keyboard-friendly interfaces', 'Clear writing: most of our decisions are made in documents'],
  },
  {
    id: 'mobile-engineer', title: 'Mobile Engineer', department: 'Engineering', location: 'Berlin', remote: true, kind: 'Full time', salary: '€80,000–€98,000',
    summary: 'Make the phone app the fastest way to update a plan, even in a tunnel.',
    duties: ['Build offline drafts and sync that never lose a change', 'Shape the tab bar, sheets and gestures with design', 'Measure start-up time and keep it under a second'],
    needs: ['Experience shipping an app with offline data', 'Comfort with web technology on phones', 'Care for the small details of touch'],
  },
  {
    id: 'platform-engineer', title: 'Platform Engineer', department: 'Engineering', location: 'New York', remote: false, kind: 'Full time', salary: '$160,000–$190,000',
    summary: 'Keep Lumen up, fast and cheap to run across two regions.',
    duties: ['Run the databases and queues behind every workspace', 'Automate deploys, backups and recovery drills', 'Be on call one week in six, with a day off after'],
    needs: ['Production experience with PostgreSQL', 'Infrastructure written as code', 'Calm under pressure, and good notes afterwards'],
  },
  {
    id: 'product-designer', title: 'Product Designer', department: 'Design', location: 'London', remote: true, kind: 'Full time', salary: '£70,000–£88,000',
    summary: 'Design the screens where teams plan their quarter.',
    duties: ['Turn research into flows, prototypes and finished screens', 'Grow our design system with the engineers', 'Test with customers every two weeks'],
    needs: ['A portfolio of shipped product work', 'Fluency in a design tool and in prototypes', 'An eye for type, spacing and states'],
  },
  {
    id: 'product-manager', title: 'Product Manager, Metrics', department: 'Product', location: 'Berlin', remote: false, kind: 'Full time', salary: '€85,000–€105,000',
    summary: 'Lead the team that puts numbers beside the plan.',
    duties: ['Decide what the metrics team builds, and why', 'Talk to customers each week and share what you learn', 'Write clear plans and measure what shipped'],
    needs: ['Three years managing a software product', 'Comfort with SQL and dashboards', 'Good judgement about what to leave out'],
  },
  {
    id: 'support-engineer', title: 'Support Engineer', department: 'Customers', location: 'Lisbon', remote: true, kind: 'Part time', salary: '€38,000–€46,000 (pro rata)',
    summary: 'Answer the hard questions, and fix the cause so they are not asked again.',
    duties: ['Answer customers by email and chat within a working day', 'Reproduce bugs and write them up for the engineers', 'Improve the help centre from what people ask'],
    needs: ['Two years in a technical support role', 'Patience and clear writing', 'Enough code to read a stack trace'],
  },
  {
    id: 'content-marketer', title: 'Content Marketer', department: 'Marketing', location: 'London', remote: true, kind: 'Contract', salary: '£450–£550 a day',
    summary: 'Write the guides and stories that bring product teams to Lumen.',
    duties: ['Plan and write a guide a week', 'Interview customers for their stories', 'Measure what readers do next'],
    needs: ['Published writing about software or product work', 'An editor’s eye for short sentences', 'Basic web analytics'],
  },
];

/**
 * What "Try again" waits for, after a moment. In your app load the data of this page again (your framework has a way),
 * and throw when no answer comes: the page says so and offers another try.
 */
export function reload(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 600));
}

const options = (values: string[], all: string) => [{ value: 'all', label: all }, ...[...new Set(values)].sort().map((v) => ({ value: v, label: v }))];

/**
 * Sends an application, after a moment. It gets every field of the form, the CV as a file, and the `role`. In your app ask
 * your server, and throw when it did not work: the page says so and lets the person try again.
 */
export function apply(_application: FormData): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 900));
}

export const data = {
  roles: roles.map((r) => ({ ...r, meta: `${r.department} · ${r.location}${r.remote ? ' or remote' : ''}` })),
  departments: options(roles.map((r) => r.department), 'All departments'),
  locations: options(roles.map((r) => r.location), 'All locations'),
  roleCount: `${roles.length} open roles`,
  benefits: [
    { icon: 'home', tone: 'accent', title: 'Work from where you work best', text: 'Offices in London, Berlin, New York and Lisbon, or from home in 14 countries.' },
    { icon: 'clock', tone: 'secondary', title: 'Four-day weeks in August', text: 'The whole company slows down for a month, every year.' },
    { icon: 'graduation-cap', tone: 'success', title: 'Learning budget', text: '£1,500 a year for books, courses and conferences.' },
    { icon: 'stethoscope', tone: 'info', title: 'Health, covered', text: 'Private health and dental cover for you and your family.' },
    { icon: 'baby', tone: 'warning', title: 'Paid parental leave', text: 'Twenty weeks at full pay, for every parent.' },
    { icon: 'piggy-bank', tone: 'accent', title: 'A share of what we build', text: 'Stock options for everyone, with ten years to use them.' },
  ],
};
export type CareersData = typeof data;
export type RoleRow = CareersData['roles'][number];
