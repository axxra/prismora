/**
 * Sample data of the status page. Replace `components` with the minutes of downtime your monitoring records per
 * component and day (oldest first, 90 days ending `lastDay`), and `incident`, `history` and `maintenance` with
 * your incident log: uptime, the daily bars and the banner are worked out from them. Replace `subscribe` with a request
 * to your server. The page and `behavior.ts` read nothing else.
 */

export type ComponentState = 'operational' | 'degraded' | 'outage';
export interface ServiceComponent { id: string; name: string; description: string; state: ComponentState; downtime: number[] }

/** The last day of the record (fixed, so the page does not depend on the day it is built). */
export const lastDay = Date.UTC(2026, 11, 9);
export const DAYS = 90;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "9 Dec" for each of the last `days` days, oldest first. */
export const dayLabels = (days: number) => Array.from({ length: days }, (_, i) => {
  const d = new Date(lastDay - (days - 1 - i) * 86_400_000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
});

/** Downtime minutes per day: none, except on the days listed (days ago → minutes). */
const record = (bad: Record<number, number>) => Array.from({ length: DAYS }, (_, i) => bad[DAYS - 1 - i] ?? 0);

export const components: ServiceComponent[] = [
  { id: 'app', name: 'Web app', description: 'lumen.example and the desktop apps', state: 'operational', downtime: record({ 41: 12, 63: 3 }) },
  { id: 'api', name: 'API', description: 'REST and webhooks', state: 'operational', downtime: record({ 12: 4, 41: 18, 77: 6 }) },
  { id: 'search', name: 'Search', description: 'Search across projects and docs', state: 'degraded', downtime: record({ 0: 9, 1: 2, 22: 35, 58: 7 }) },
  { id: 'notifications', name: 'Notifications', description: 'Email and push', state: 'operational', downtime: record({ 33: 5 }) },
  { id: 'files', name: 'File storage', description: 'Uploads and exports', state: 'operational', downtime: record({ 86: 48 }) },
];

const STATE = {
  operational: { label: 'Operational', tone: 'success' },
  degraded: { label: 'Degraded', tone: 'warning' as const },
  outage: { label: 'Outage', tone: 'danger' },
} as const;

/** Uptime over the last `days` days, as a percentage with two decimals. */
export function uptime(c: ServiceComponent, days: number): string {
  const down = c.downtime.slice(-days).reduce((sum, m) => sum + m, 0);
  return `${(100 - (down / (days * 1440)) * 100).toFixed(2)}%`;
}
/** The rows of the daily bars: uptime per day for each component. */
export const bars = (days: number) => components.map((c) => ({ name: c.name, values: c.downtime.slice(-days).map((m) => Math.round((100 - (m / 1440) * 100) * 100) / 100) }));

export const incident = {
  state: 'Monitoring',
  title: 'Search is slower than usual',
  impact: 'Searches across large workspaces can take a few seconds. Everything else works.',
  updates: [
    { state: 'Monitoring', time: '9 Dec, 10:42', text: 'The fix is out and search times are coming down. We are watching it.', icon: 'eye', tone: 'info' as const },
    { state: 'Identified', time: '9 Dec, 09:58', text: 'An index rebuild ran at the wrong time. We moved it and are rebuilding the index in parts.', icon: 'search', tone: 'warning' as const },
    { state: 'Investigating', time: '9 Dec, 09:31', text: 'We are looking into slow searches in some workspaces.', icon: 'alert-triangle', tone: 'warning' as const },
  ],
};

export const history = [
  { date: '8 December 2026', incidents: [
    { title: 'Search results missing for new projects', text: 'Projects made between 14:10 and 14:32 did not show in search. Resolved; nothing was lost.', tone: 'warning' as const, state: 'Resolved' },
  ] },
  // Quiet days are one entry, so a calm week takes one line.
  { date: '28 November to 7 December 2026', incidents: [] },
  { date: '27 November 2026', incidents: [
    { title: 'API requests failing in Europe', text: 'About 4% of API requests failed for 4 minutes while a load balancer restarted. Resolved.', tone: 'danger' as const, state: 'Resolved' },
  ] },
].map((day) => ({ ...day, quiet: day.incidents.length === 0 }));

export const maintenance = {
  title: 'Database upgrade',
  when: 'Sunday 13 December, 02:00 to 03:00 UTC',
  text: 'The web app is read-only for up to ten minutes in that hour. The API answers as usual.',
};

/**
 * What "Refresh" and "Try again" wait for, after a moment. In your app load the data of this page again (your framework has a way),
 * and throw when no answer comes: the page says so and offers another try.
 */
export function reload(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 600));
}

const worst = components.some((c) => c.state === 'outage') ? 'outage' : components.some((c) => c.state === 'degraded') ? 'degraded' : 'operational';

/** Adds the address to your list, after a moment. In your app ask your server, and throw when it did not work: the page says so and lets the person try again. */
export function subscribe(_email: string): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 700));
}

export const data = {
  overall: {
    tone: STATE[worst].tone,
    heading: worst === 'operational' ? 'All systems operational' : worst === 'degraded' ? 'Some systems are slower than usual' : 'Some systems are down',
  },
  checked: '9 December 2026, 10:45 UTC',
  components: components.map((c) => ({ ...c, label: STATE[c.state].label, tone: STATE[c.state].tone, uptime: uptime(c, DAYS) })),
  days: DAYS,
  labels: dayLabels(DAYS),
  bars: bars(DAYS),
  average: `${(components.reduce((sum, c) => sum + Number.parseFloat(uptime(c, DAYS)), 0) / components.length).toFixed(2)}%`,
  incident,
  history,
  maintenance,
};
export type StatusData = typeof data;
