/**
 * Settings of the onboarding wizard. Replace `available` and `create` with requests to your server and the option
 * lists with your own: the page and `behavior.ts` read nothing else.
 */

export const sizes = [
  { value: '1', label: '1' },
  { value: '2-10', label: '2–10' },
  { value: '11-50', label: '11–50' },
  { value: '51+', label: '51+' },
];
export const roles = [
  { value: 'member', label: 'Member' },
  { value: 'admin', label: 'Admin' },
  { value: 'viewer', label: 'Viewer' },
];
export const uses = [
  { value: 'roadmap', label: 'Roadmaps', description: 'Plan quarters and share them' },
  { value: 'tasks', label: 'Tasks', description: 'Boards, sprints and due dates' },
  { value: 'reports', label: 'Reports', description: 'Numbers for the weekly review' },
  { value: 'clients', label: 'Client work', description: 'Projects you share with customers' },
];
export const themes = [
  { value: 'system', label: 'Same as my device', description: 'Light by day, dark by night' },
  { value: 'light', label: 'Light', description: 'Always light' },
  { value: 'dark', label: 'Dark', description: 'Always dark' },
];

const taken = ['lumen', 'acme', 'admin', 'www'];
/** The address a name would get: lower case, digits and hyphens. */
export const slugOf = (name: string) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
/** The demo's "is this address free?". */
export function available(slug: string): Promise<boolean> {
  return new Promise((resolve) => setTimeout(() => resolve(!taken.includes(slug)), 400));
}
/** What the four steps ask. */
export interface Workspace { name: string; slug: string; size: string; invites: { email: string; role: string }[]; uses: string[]; theme: string; summary: boolean }
/** The demo's "create the workspace". Throw when your server does not take it: the last step then says so. */
export function create(_workspace: Workspace): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 900));
}

export const data = {
  sizes,
  size: '2-10',
  roles,
  role: 'member',
  uses,
  use: 'roadmap,tasks',
  themes,
  theme: 'system',
  /** Invitations a workspace can send during set-up. */
  maxInvites: 5,
};
export type OnboardingData = typeof data;
