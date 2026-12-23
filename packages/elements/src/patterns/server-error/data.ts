/**
 * Settings of the server-error page. Replace `check` with a request to your health endpoint and `services` with
 * what your status page returns: the page and `behavior.ts` read nothing else.
 */

type Tone = 'success' | 'warning' | 'danger';
export const services: { name: string; state: string; tone: Tone }[] = [
  { name: 'Web app', state: 'Not responding', tone: 'danger' },
  { name: 'API', state: 'Slow', tone: 'warning' },
  { name: 'Payments', state: 'Working', tone: 'success' },
  { name: 'Email and notifications', state: 'Working', tone: 'success' },
];

let attempts = 0;
/** The demo's "is it back?": it answers no twice, then yes. A request that fails counts as a no. */
export function check(): Promise<boolean> {
  attempts += 1;
  const back = attempts >= 3;
  if (back) attempts = 0;
  return new Promise((resolve) => setTimeout(() => resolve(back), 800));
}

export const data = {
  services,
  reference: 'ERR-7F3A-2291',
  /** Seconds between automatic attempts. */
  wait: 15,
  details: [
    { label: 'Time', value: '27 November 2026, 10:42 UTC' },
    { label: 'Request', value: 'req_8c41f09b2e' },
    { label: 'Region', value: 'eu-west-2' },
  ],
};
export type ServerErrorData = typeof data;
