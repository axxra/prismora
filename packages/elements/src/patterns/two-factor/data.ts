/**
 * Settings of the two-factor set-up page. Replace `secret`, `codes` and `check` with what your server gives and
 * decides: the page and `behavior.ts` read nothing else.
 */

const secret = 'JBSWY3DPEHPK3PXP';
const account = 'grace.hopper@example.com';
const codes = ['4f7k-29qd', 'h3m8-x6rt', 'p2wc-7nva', 'z9ue-k4bj', 'b6ty-3sgm', 'r8dl-q5hx', 'm1ve-w7zc', 'c5pn-j2ka', 'x4fg-8ruy', 'k7hs-6dtb'];

export const data = {
  account,
  /** The shared secret, in groups of four for reading out and typing. */
  secret,
  secretText: secret.replace(/(.{4})(?!$)/g, '$1 '),
  /** What the authenticator app scans. */
  otpauth: `otpauth://totp/Lumen:${encodeURIComponent(account)}?secret=${secret}&issuer=Lumen`,
  /** Where text messages go, partly hidden. */
  phone: '•••• 0142',
  /** Recovery codes: each works once, when the phone is lost. */
  codes,
  /** The codes as one line, for the copy button (`behavior.ts` copies them one per line). */
  codesText: codes.join(' '),
  /** When two-factor was turned on, for the summary (filled in by `behavior.ts`). */
  since: '9 December 2026',
};
export type TwoFactorData = typeof data;

/** The demo's check of a code, after a short wait: 123456 is right. Your server checks it against the secret. */
export function check(code: string): Promise<boolean> {
  return new Promise((resolve) => setTimeout(() => resolve(code === '123456'), 300));
}
