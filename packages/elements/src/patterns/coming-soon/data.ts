/**
 * Settings of the coming-soon page. Replace `join` with a request to your server and `launch` with your date:
 * the page and `behavior.ts` read nothing else.
 */
import { formatNumber } from '../../utils/format';

export const platforms = [
  { value: 'ios', label: 'iPad' },
  { value: 'android', label: 'Android' },
  { value: 'both', label: 'Both' },
];

/** People on the list before you. */
const WAITING = 1284;
const taken = ['ada@lumen.example'];

/**
 * The demo's "join the list": an address that is already on it is refused, others get their place. It gets every
 * field of the form. Throw when the request fails: the page then says so.
 */
export function join(person: FormData): Promise<{ ok: boolean; place: number }> {
  const email = String(person.get('email')).trim().toLowerCase();
  const ok = !taken.includes(email);
  if (ok) taken.push(email);
  return new Promise((resolve) => setTimeout(() => resolve({ ok, place: WAITING + taken.length - 1 }), 600));
}

export const data = {
  /** The moment the countdown runs to. */
  launch: '2027-03-01T09:00:00Z',
  launchText: 'Launching 1 March 2027',
  platforms,
  platform: 'both',
  waiting: `${formatNumber(WAITING, {}, 'en-US')} people are on the list`,
  points: [
    { icon: 'wifi-off', title: 'Works offline', text: 'Read and edit on a plane. It syncs when you land.' },
    { icon: 'bell', title: 'Only what matters', text: 'Mentions and due dates, not every change.' },
    { icon: 'fingerprint', title: 'Sign in with a passkey', text: 'Your face or finger. No password to type.' },
  ],
};
export type ComingSoonData = typeof data;
