/**
 * Settings of the verification page. Replace `check` and `resend` with requests to your server: the page and
 * `behavior.ts` read nothing else.
 */

export const data = {
  /** Where the code was sent, partly hidden. */
  phone: '•••• 0142',
  /** Wrong codes allowed before a new code is needed. */
  tries: 3,
  /** Seconds before another code can be asked for. */
  wait: 30,
};
export type VerifyData = typeof data;

/** The demo's answer to a code, after a short wait: 123456 is right. Your server decides this in a real app. */
export function check(code: string): Promise<boolean> {
  return new Promise((resolve) => setTimeout(() => resolve(code === '123456'), 500));
}

/** The demo's "send a new code". */
export function resend(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 400));
}
