/**
 * Content of the sign-in page's brand panel, and the rules of the demo sign-in. Replace `check` and `startSso` with
 * requests to your server: the page and `behavior.ts` read nothing else.
 */

export const data = {
  quote: {
    text: 'We replaced three tools, and the planning meeting got thirty minutes shorter.',
    name: 'Edith Clarke',
    role: 'VP Product, Northwind',
  },
  points: [
    { icon: 'shield-check', text: 'Single sign-on, passkeys and two-step verification' },
    { icon: 'lock', text: 'Your data is encrypted in transit and at rest' },
    { icon: 'globe', text: 'Hosted in the region you choose' },
  ],
  /** Domains that sign in through their company's identity provider (`startSso` reads them: your server knows yours). */
  ssoDomains: ['northwind.example', 'globex.example'],
};
export type SignInData = typeof data;

/**
 * The demo's answer to a sign-in attempt, after a short wait. It gets every field of the form. Any password of eight
 * or more characters is accepted, except the word "password". Your server decides this in a real app; throw when it
 * gives no answer, and the page says that it could not be reached.
 */
export function check(attempt: FormData): Promise<{ ok: boolean; message?: string }> {
  const [email, password] = [String(attempt.get('email')).trim(), String(attempt.get('password'))];
  return new Promise((resolve) => {
    setTimeout(() => {
      const ok = password.length >= 8 && password.toLowerCase() !== 'password';
      resolve(ok ? { ok } : { ok, message: `The email or the password is not right. Check ${email} and try again.` });
    }, 600);
  });
}

/** Where single sign-on goes on: the sign-in page of the company's identity provider, or why it cannot start. */
export type SsoStart = { ok: true; domain: string; url: string } | { ok: false; message: string };

/**
 * Start single sign-on for an address: where the visitor is sent to sign in, or a refusal. The demo knows the
 * domains in `data.ssoDomains` and makes the address up. In a real app ask your server, which knows each company's
 * identity provider, and return the URL it gives (it carries the request your server signed).
 *
 * Nobody is signed in by this, and nothing here may say so: an email address is never proof of who is typing it.
 * The identity provider checks the visitor and sends them back to your server, and the server decides who is signed
 * in when it has verified the provider's answer.
 */
export function startSso(email: string, domains: readonly string[] = data.ssoDomains): Promise<SsoStart> {
  return new Promise((resolve) => {
    setTimeout(() => {
      const domain = email.split('@')[1]?.toLowerCase() ?? '';
      resolve(domains.includes(domain)
        ? { ok: true, domain, url: `https://sso.${domain}/start?login_hint=${encodeURIComponent(email)}` }
        : { ok: false, message: `${domain} is not set up for single sign-on. Use your password, or ask your administrator.` });
    }, 300);
  });
}
