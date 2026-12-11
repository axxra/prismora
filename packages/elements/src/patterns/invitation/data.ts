/**
 * The invitation the page shows. Replace `invite` with what your server returns for the link's token, and
 * `accept` and `decline` with requests to it: the page and `behavior.ts` read nothing else.
 */

export const data = {
  invite: {
    from: 'Grace Hopper',
    workspace: 'Northwind',
    role: 'Editor',
    roleText: 'Can create and edit projects, but not change billing or members.',
    members: '24 members',
    email: 'ada.lovelace@example.com',
    expires: 'Expires on 16 December 2026',
    message: 'Ada, we would love your eyes on the analytics work. Join us!',
  },
  /** The person who is signed in already, if any (the page then asks for no password). */
  me: { name: 'Ada Lovelace', email: 'ada.lovelace@example.com' },
};
export type InvitationData = typeof data;

/** The demo's answer to accepting or declining, after a short wait. */
export function answer(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 400));
}
