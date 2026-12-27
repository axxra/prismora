/**
 * Sample person of the profile page. Replace `person`, `activity`, `projects` and `team` with what your server
 * returns: the page and `behavior.ts` read nothing else.
 */

type Presence = 'online' | 'busy' | 'away' | 'offline';
type Tone = 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export const statuses: { value: Presence; label: string; tone: Tone }[] = [
  { value: 'online', label: 'Available', tone: 'success' },
  { value: 'busy', label: 'In a meeting', tone: 'danger' },
  { value: 'away', label: 'Away', tone: 'warning' },
  { value: 'offline', label: 'Offline', tone: 'neutral' },
];

export interface Person {
  name: string; role: string; team: string; location: string; bio: string; email: string; phone: string; zone: string; joined: string;
  status: Presence;
  followers: number;
  skills: string[];
}
export const person: Person = {
  name: 'Ada Lovelace',
  role: 'Lead engineer',
  team: 'Platform',
  location: 'London',
  bio: 'I work on the data layer and the search service. Ask me about indexing, slow queries and good coffee near King’s Cross.',
  email: 'ada@lumen.example',
  phone: '+44 20 7946 0142',
  zone: 'GMT (UTC+0)',
  joined: 'March 2022',
  status: 'online',
  followers: 128,
  skills: ['TypeScript', 'PostgreSQL', 'Search', 'API design', 'Mentoring'],
};

export type Kind = 'merge' | 'comment' | 'review';
const ICON: Record<Kind, [icon: string, tone: Tone]> = { merge: ['git-pull-request', 'success'], comment: ['message-square', 'accent'], review: ['eye', 'info'] };
/** kind, time, heading, text */
const rows: [Kind, string, string, string][] = [
  ['merge', '2 hours ago', 'Merged “Server-side search”', 'The combobox and the data table now load from the API.'],
  ['comment', '5 hours ago', 'Commented on “Tab bar counts”', 'Counts should move onto the icon on phones.'],
  ['review', 'Yesterday', 'Reviewed “Invoice export”', 'Approved with two small notes on the date format.'],
  ['merge', 'Yesterday', 'Merged “Faster order list”', 'The list query uses the new index: 480 ms down to 35 ms.'],
  ['comment', '2 days ago', 'Commented on “Q1 planning”', 'Search can ship in February if the index work lands first.'],
  ['review', '3 days ago', 'Reviewed “Passkey sign-in”', 'Asked for a test of the cancelled prompt.'],
  ['merge', '4 days ago', 'Merged “Audit log filters”', 'Filter by person, action and date range.'],
  ['comment', '5 days ago', 'Commented on “Release notes”', 'Fixed a typo in the upgrade steps.'],
  ['review', 'Last week', 'Reviewed “Seat billing”', 'Approved.'],
  ['merge', 'Last week', 'Merged “Retry failed webhooks”', 'Failed deliveries are retried for 24 hours.'],
  ['comment', 'Last week', 'Commented on “Mobile app scope”', 'Offline mode should wait for version 2.'],
  ['merge', '2 weeks ago', 'Merged “Customer import”', 'CSV import with a preview and row errors.'],
];
export const activity = rows.map(([kind, time, heading, text], i) => ({ id: `a${i + 1}`, kind, time, heading, text, icon: ICON[kind][0], tone: ICON[kind][1], older: i >= 6 }));

export const projects: { name: string; text: string; progress: number; status: string; tone: Tone }[] = [
  { name: 'Search service', text: '14 of 18 tasks · due 12 December', progress: 78, status: 'On track', tone: 'success' },
  { name: 'Website relaunch', text: '6 of 18 tasks · due 18 December', progress: 33, status: 'At risk', tone: 'warning' },
  { name: 'Mobile app', text: '3 of 34 tasks · due in February', progress: 9, status: 'Planned', tone: 'neutral' },
  { name: 'Audit log', text: '11 of 11 tasks · shipped 2 December', progress: 100, status: 'Done', tone: 'accent' },
];
export const team: { name: string; role: string; status: Presence }[] = [
  { name: 'Grace Hopper', role: 'Design lead', status: 'online' },
  { name: 'Alan Turing', role: 'Frontend engineer', status: 'busy' },
  { name: 'Katherine Johnson', role: 'Data analyst', status: 'online' },
  { name: 'Tim Berners-Lee', role: 'Backend engineer', status: 'away' },
  { name: 'Margaret Hamilton', role: 'Engineering manager', status: 'offline' },
];

export const data = {
  person,
  skills: person.skills.map((label) => ({ label })),
  statuses,
  statusLabel: statuses.find((s) => s.value === person.status)?.label ?? '',
  followersText: `${person.followers} followers`,
  activity,
  projects,
  projectCount: projects.length,
  team,
  stats: [
    { label: 'Projects', value: `${projects.length}`, icon: 'folder' },
    { label: 'Merged this month', value: '23', icon: 'git-pull-request' },
    { label: 'Reviews', value: '41', icon: 'eye' },
    { label: 'Joined', value: person.joined, icon: 'calendar' },
  ],
};
export type ProfileData = typeof data;
