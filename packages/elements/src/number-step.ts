/**
 * Stepping a number field, as `input.stepUp(n)` and `stepDown(n)` do (HTML's algorithm), in exact decimal arithmetic.
 *
 * In floating point, 0.5 + 1 is 1.5, but rounding the sum to the step's decimals turned it into 2, a value the field
 * then refused (its step counts from `min`), and a step written `1e-7` has no decimals after a dot, so 1e-7 + 1e-7 was
 * rounded to 0. Here every number is turned into an integer of the smallest unit any of them is written in, the
 * steps are counted from the step base (`min`, else 0, as the field's own check counts them), and the result is
 * written back as a plain decimal.
 */

/** A number as an integer and the power of ten it is divided by: 0.25 is 25n / 10². */
interface Decimal { units: bigint; scale: number }

function decimal(x: number): Decimal {
  // The shortest text that reads back as the same number ("0.1", "1e-7", "1.5e+21"), split into its parts.
  const [mantissa = '0', exponent = '0'] = String(x).toLowerCase().split('e');
  const [whole = '0', fraction = ''] = mantissa.split('.');
  const scale = fraction.length - Number(exponent);
  const units = BigInt(whole + fraction);
  return scale < 0 ? { units: units * 10n ** BigInt(-scale), scale: 0 } : { units, scale };
}

const at = (d: Decimal, scale: number) => d.units * 10n ** BigInt(scale - d.scale);
/** `a` modulo `b` (b > 0), from 0 to b − 1 whatever the sign of `a`. */
const mod = (a: bigint, b: bigint) => ((a % b) + b) % b;

function text(units: bigint, scale: number): string {
  const sign = units < 0n ? '-' : '';
  const digits = (units < 0n ? -units : units).toString().padStart(scale + 1, '0');
  const whole = digits.slice(0, digits.length - scale);
  const fraction = digits.slice(digits.length - scale).replace(/0+$/, '');
  return `${sign}${whole}${fraction ? `.${fraction}` : ''}`;
}

export interface StepLimits {
  /** The allowed step (`step`); anything that is not a positive number means 1, as in HTML. */
  step?: number | undefined;
  min?: number | undefined;
  max?: number | undefined;
}

/**
 * The value after `n` steps (negative: down) from `value` (empty: 0), as `stepUp(n)` / `stepDown(-n)` of a native number
 * field give it in Chrome, Firefox and Safari, or undefined when the field would not change (min above max, or the
 * nearest value on a step is the wrong way). Two points where the browsers go their own way from HTML's text, and
 * this follows them: a value that is off the steps moves to the next one in that direction, which counts as the first
 * step (HTML: that move alone); an empty field below `min` comes to `min` either way (Chrome and Firefox; Safari, as
 * HTML says, leaves it empty when stepping down).
 */
export function stepValue(value: string, n: number, limits: StepLimits = {}): string | undefined {
  const finite = (x: number | undefined) => (x !== undefined && Number.isFinite(x) ? x : undefined);
  const min = finite(limits.min);
  const max = finite(limits.max);
  const given = finite(limits.step);
  const step = given !== undefined && given > 0 ? given : 1;
  if (!n || (min !== undefined && max !== undefined && min > max)) return undefined;
  const current = value.trim() === '' || !Number.isFinite(Number(value)) ? 0 : Number(value);
  // Every number in one unit: the smallest that any of them is written in.
  const parts = { current: decimal(current), step: decimal(step), base: decimal(min ?? 0), min: min === undefined ? undefined : decimal(min), max: max === undefined ? undefined : decimal(max) };
  const scale = Math.max(...Object.values(parts).map((p) => p?.scale ?? 0));
  const s = at(parts.step, scale);
  const base = at(parts.base, scale);
  const before = at(parts.current, scale);
  const lo = parts.min && at(parts.min, scale);
  const hi = parts.max && at(parts.max, scale);
  // The lowest and highest values on a step inside the bounds.
  const first = lo === undefined ? undefined : lo + mod(base - lo, s);
  const last = hi === undefined ? undefined : hi - mod(hi - base, s);
  if (first !== undefined && last !== undefined && first > last) return undefined;
  const off = mod(before - base, s);
  const steps = BigInt(n);
  let next = off ? (n > 0 ? before - off + steps * s : before - off + (steps + 1n) * s) : before + steps * s;
  if (first !== undefined && next < first) next = first;
  if (last !== undefined && next > last) next = last;
  const empty = value.trim() === '';
  if ((!empty && next === before) || (!empty && n > 0 && next < before) || (!empty && n < 0 && next > before)) return undefined;
  return text(next, scale);
}
