/** Checks of what a person typed, before it goes to a server, and of data read from outside (JSON, messages). */

/** Whether a value is an object with keys (not null, not a list): parsed JSON, a message, saved settings. */
export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Whether a card number can be one: 13 to 19 digits (spaces and dashes between them are allowed) whose last digit
 * is the Luhn check digit of the others. It catches a mistyped digit; only the payment provider knows whether the
 * card exists.
 */
export function isCardNumber(value: string): boolean {
  if (!/^[\d\s-]*$/.test(value)) return false;
  const digits = value.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  [...digits].reverse().forEach((d, i) => {
    const n = Number(d) * (i % 2 ? 2 : 1);
    sum += n > 9 ? n - 9 : n;
  });
  return sum % 10 === 0;
}
