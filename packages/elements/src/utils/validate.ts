/** Checks of what a person typed, before it goes to a server, and of data read from outside (JSON, messages). */

/** Whether a value is an object with keys (not null, not a list): parsed JSON, a message, saved settings. */
export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether `key` is one of the record's own keys, typed as one: the value a select or a segmented control reports. */
export const isKey = <K extends string>(record: Readonly<Record<K, unknown>>, key: unknown): key is K => typeof key === 'string' && Object.hasOwn(record, key);

/** Whether `value` is one of `values`, typed as one: `isOneOf(['day', 'week'] as const, select.value)`. */
export const isOneOf = <T extends string>(values: readonly T[], value: unknown): value is T => values.some((v) => v === value);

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

/** A quick form check for one address with a dotted domain. Confirmation belongs to the mail service. */
export function isEmailAddress(value: string): boolean {
  const at = value.indexOf('@');
  if (at <= 0 || value.lastIndexOf('@') !== at || /\s/.test(value)) return false;
  const domain = value.slice(at + 1);
  return domain.includes('.') && domain.split('.').every(Boolean);
}
