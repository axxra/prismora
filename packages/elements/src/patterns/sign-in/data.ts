/**
 * Content of the sign-in page's brand panel, and the rules of the demo sign-in. Replace `check` with a request to
 * your server: the page and `behavior.ts` read nothing else.
 */

export const data = {
  quote: {
    text: 'We replaced three tools, and the planning meeting got thirty minutes shorter.',
    name: 'Grace Hopper',
    role: 'VP Product, Northwind',
  },
  points: [
    { icon: 'shield-check', text: 'Single sign-on, passkeys and two-step verification' },
    { icon: 'lock', text: 'Your data is encrypted in transit and at rest' },
    { icon: 'globe', text: 'Hosted in the region you choose' },
  ],
  /** Domains that sign in through their company's identity provider. */
  ssoDomains: ['northwind.example', 'globex.example'],
};
export type SignInData = typeof data;

/**
 * The demo's answer to a sign-in attempt, after a short wait. Any password of eight or more characters is accepted,
 * except the word "password". Your server decides this in a real app.
 */
export function check(email: string, password: string): Promise<{ ok: boolean; message?: string }> {
  return new Promise((resolve) => {
    setTimeout(() => {
      const ok = password.length >= 8 && password.toLowerCase() !== 'password';
      resolve(ok ? { ok } : { ok, message: `The email or the password is not right. Check ${email} and try again.` });
    }, 600);
  });
}
