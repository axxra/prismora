/**
 * The invitation the page shows. Replace `invite` and `me` with what your server returns for the link's token and
 * the visitor's session, and `answer` with requests to it: the page and `behavior.ts` read nothing else.
 */

export const data = {
  invite: {
    from: 'Grace Hopper',
    workspace: 'Northwind',
    role: 'Editor',
    roleText: 'Can create and edit projects, but not change billing or members.',
    members: '8 members',
    email: 'ada@lumen.example',
    expires: 'Expires on 16 December 2026',
    message: 'Ada, we would love your eyes on the analytics work. Join us!',
  },
  /** The person who is signed in already, if any (the page then asks for no password). */
  me: { name: 'Ada Lovelace', email: 'ada@lumen.example' },
};
export type InvitationData = typeof data;

/**
 * The demo's answer to accepting, declining or asking for a new invitation, after a short wait. A new account comes
 * with the fields of the form. Your server decides it: it checks the link's token and, for "I have an account", the
 * session, and never takes the page's word for who is signed in. Throw when it gives no answer: the page says so.
 */
export function answer(_choice: 'accept' | 'decline' | 'ask', _account?: FormData): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 400));
}
