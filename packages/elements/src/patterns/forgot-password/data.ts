/**
 * Settings of the forgot-password page. Replace `send` with a request to your server: the page and `behavior.ts`
 * read nothing else.
 */

export const data = {
  /** Seconds before the link can be sent again. */
  wait: 30,
  /** Minutes the link works for. */
  minutes: 30,
};
export type ForgotData = typeof data;

/**
 * The demo's "send the link". It answers the same way for every address, so the page never tells a stranger
 * whether an address has an account. Keep that in your own server, and throw when the request fails: the page then
 * says that the link was not sent.
 */
export function send(_email: string): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 600));
}
