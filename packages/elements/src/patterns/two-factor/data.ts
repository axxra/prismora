/**
 * Settings of the two-factor set-up page. Replace `secret`, `codes`, `check` and `newCodes` with what your server gives
 * and decides: the page and `behavior.ts` read nothing else.
 */

const secret = 'JBSWY3DPEHPK3PXP';
const account = 'ada@lumen.example';
const codes = ['4f7k-29qd', 'h3m8-x6rt', 'p2wc-7nva', 'z9ue-k4bj', 'b6ty-3sgm', 'r8dl-q5hx', 'm1ve-w7zc', 'c5pn-j2ka', 'x4fg-8ruy', 'k7hs-6dtb'];

export const data = {
  /** Tells a visitor of the demo which code works. Leave it empty in your app. */
  demo: 'This is a demo: the code is 123456.',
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
  /** When two-factor was turned on, for the summary (`behavior.ts` writes the day it happens). */
  since: '9 December 2026',
  /** How many recovery codes were not used yet. */
  codesLeft: `${codes.length} of ${codes.length} left`,
};
export type TwoFactorData = typeof data;

/**
 * The demo's check of a code, after a short wait: 123456 is right. Your server checks it against the secret; throw when
 * it gives no answer, and the step says so.
 */
export function check(code: string): Promise<boolean> {
  return new Promise((resolve) => setTimeout(() => resolve(code === '123456'), 300));
}

/** Ten new recovery codes like `4f7k-29qd`, after a moment. Your server makes them, since it has to know them; throw when it made none, and the page keeps the old ones. */
export async function newCodes(): Promise<string[]> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: 10 }, () => {
    let s = '';
    // Five bits of each byte choose among the 31 letters; the one value past them is drawn again, so every letter
    // is as likely as any other (a remainder would favour the first ones).
    while (s.length < 8) for (const byte of crypto.getRandomValues(new Uint8Array(8))) s += letters[byte & 31] ?? '';
    return `${s.slice(0, 4)}-${s.slice(4, 8)}`;
  });
}
