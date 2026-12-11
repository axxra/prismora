/**
 * Content of the about page. Replace the texts, the people and the dates with your own: the page renders every list
 * from here, and `behavior.ts` reads `team` and `departments` (for the department switch) and nothing else.
 */

export type Department = 'Product' | 'Engineering' | 'Design' | 'Customers' | 'Research';
export interface Member { name: string; role: string; department: Department; place: string }
export interface Milestone { year: string; title: string; text: string; icon: string; tone: 'accent' | 'success' | 'info' | 'warning' | 'secondary' }
export interface Value { icon: string; title: string; text: string; tone: 'accent' | 'secondary' | 'success' | 'info' | 'warning' }

export const departments: { value: 'all' | Department; label: string }[] = [
  { value: 'all', label: 'Everyone' },
  { value: 'Product', label: 'Product' },
  { value: 'Engineering', label: 'Engineering' },
  { value: 'Design', label: 'Design' },
  { value: 'Customers', label: 'Customers' },
  { value: 'Research', label: 'Research' },
];

export const team: Member[] = [
  { name: 'Ada Lovelace', role: 'Co-founder, CEO', department: 'Product', place: 'London' },
  { name: 'Alan Turing', role: 'Co-founder, CTO', department: 'Engineering', place: 'Manchester' },
  { name: 'Grace Hopper', role: 'Head of Engineering', department: 'Engineering', place: 'New York' },
  { name: 'Katherine Johnson', role: 'Data Engineer', department: 'Engineering', place: 'Remote' },
  { name: 'Hedy Lamarr', role: 'Head of Design', department: 'Design', place: 'Vienna' },
  { name: 'Margaret Hamilton', role: 'Product Manager', department: 'Product', place: 'Boston' },
  { name: 'Linus Torvalds', role: 'Staff Engineer', department: 'Engineering', place: 'Remote' },
  { name: 'Mina Park', role: 'Product Designer', department: 'Design', place: 'Seoul' },
  { name: 'Tim Berners-Lee', role: 'Customer Success Lead', department: 'Customers', place: 'Geneva' },
  { name: 'Radia Perlman', role: 'Support Engineer', department: 'Customers', place: 'Remote' },
];

export const data = {
  figures: [
    { value: 7, suffix: '', label: 'years of shipping every week' },
    { value: 64, suffix: '', label: 'people in the team' },
    { value: 14, suffix: '', label: 'countries we work from' },
    { value: 12000, suffix: '+', label: 'teams plan with Lumen' },
  ],
  history: [
    { year: '2019', title: 'A spreadsheet too many', text: 'Ada and Alan start Lumen after a planning meeting that needed four tools and two hours.', icon: 'sparkles', tone: 'accent' },
    { year: '2020', title: 'The first hundred teams', text: 'Roadmaps and boards in one place, and a waiting list longer than the team could answer.', icon: 'users', tone: 'info' },
    { year: '2022', title: 'Metrics beside the plan', text: 'Goals get the number they should move, and launches get a before and after.', icon: 'bar-chart', tone: 'success' },
    { year: '2024', title: 'On every phone', text: 'The phone app ships with offline drafts, and half of all updates now come from it.', icon: 'smartphone', tone: 'secondary' },
    { year: '2026', title: 'Twelve thousand teams', text: 'From two-person studios to public companies, in 90 countries.', icon: 'globe', tone: 'warning' },
  ] as Milestone[],
  values: [
    { icon: 'eye', tone: 'accent', title: 'Show the work', text: 'Plans, numbers and mistakes are open inside the company by default.' },
    { icon: 'timer', tone: 'secondary', title: 'Small and often', text: 'We ship every week, so no change is big enough to be scary.' },
    { icon: 'heart', tone: 'success', title: 'Care for the reader', text: 'Every screen and every sentence is written for the person who has to use it.' },
    { icon: 'leaf', tone: 'info', title: 'Here for the long run', text: 'Profitable since 2023, so we answer to customers, not to the next round.' },
  ] as Value[],
  departments,
  team,
  teamCount: `${team.length} people`,
  backers: [
    { name: 'Northwind Ventures', icon: 'compass' }, { name: 'Globex Capital', icon: 'globe' },
    { name: 'Initech Fund', icon: 'cpu' }, { name: 'Umbrella Partners', icon: 'umbrella' },
  ],
  press: [
    { text: 'The planning tool that product teams actually keep open.', source: 'The Daily Build' },
    { text: 'Lumen made the weekly status meeting unnecessary.', source: 'Product Weekly' },
  ],
};
export type AboutData = typeof data;
