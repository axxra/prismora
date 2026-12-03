/**
 * Choices and rules of the create-account page. Replace `register` with a request to your server: the page and
 * `behavior.ts` read nothing else.
 */

export const data = {
  sizes: [
    { value: 'solo', label: 'Just me' },
    { value: 'small', label: '2 to 10' },
    { value: 'medium', label: '11 to 50' },
    { value: 'large', label: 'Over 50' },
  ],
  size: 'small',
  benefits: ['Free for teams of up to five', 'No card needed', 'Set up in two minutes'],
};
export type SignUpData = typeof data;

/** Addresses that already have an account, to show that answer. Your server decides this in a real app. */
const taken = ['ada@lumen.example'];

/** The demo's answer to a new account, after a short wait. */
export function register(email: string): Promise<{ ok: boolean; taken?: boolean }> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(taken.includes(email.toLowerCase()) ? { ok: false, taken: true } : { ok: true }), 600);
  });
}
