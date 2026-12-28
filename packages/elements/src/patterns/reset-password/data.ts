/**
 * Rules of the new-password page. Replace `change` with a request to your server, and `rules` with your own
 * password policy: the page and `behavior.ts` read nothing else.
 */

export interface Rule { id: string; label: string; test: (password: string, email: string) => boolean }

/** Each rule is shown as a line that turns green when the password meets it. */
export const rules: Rule[] = [
  { id: 'length', label: 'At least 12 characters', test: (p) => p.length >= 12 },
  { id: 'mixed', label: 'Letters and at least one digit or space', test: (p) => /[a-z]/i.test(p) && /[\d\s]/.test(p) },
  { id: 'name', label: 'Does not contain your email name', test: (p, email) => p.length > 0 && !p.toLowerCase().includes(email.toLowerCase().replace(/@.*/, '')) },
];

export const data = {
  /** The account the link belongs to. */
  email: 'ada@lumen.example',
  rules: rules.map(({ id, label }) => ({ id, label })),
};
export type ResetData = typeof data;

/**
 * The demo's "save the password". Your server also checks that the link is still valid. Throw when it does not take
 * the password: the page then says that it was not changed.
 */
export function change(_password: string, _signOutOthers: boolean): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 600));
}
