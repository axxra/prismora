/**
 * Settings of the verification page. Replace `check` and `resend` with requests to your server: the page and
 * `behavior.ts` read nothing else.
 */

export const data = {
  /** Tells a visitor of the demo which code works. Leave it empty in your app. */
  demo: 'This is a demo: the code is 123456.',
  /** Where the code was sent, partly hidden. */
  phone: '•••• 0142',
  /** Wrong codes allowed before a new code is needed. */
  tries: 3,
  /** Seconds before another code can be asked for. */
  wait: 30,
};
export type VerifyData = typeof data;

/**
 * The demo's answer to a code, after a short wait: 123456 is right. `trust` is "Do not ask again on this device".
 * Your server decides this in a real app; throw when it gives no answer, and the page says so.
 */
export function check(code: string, _trust: boolean): Promise<boolean> {
  return new Promise((resolve) => setTimeout(() => resolve(code === '123456'), 500));
}

/** The demo's "send a new code". */
export function resend(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 400));
}
