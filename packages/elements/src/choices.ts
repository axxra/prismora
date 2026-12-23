/**
 * One rule for every control with a list of options (select, radio and checkbox group, segmented control, toggle
 * group, combobox, cascader, tree select, transfer list):
 *
 * 1. The value is held as the app or the person set it. A change of the options never changes it and fires no event.
 * 2. Shown and sent is what is offered now. A held value that is not among the options shows as no choice (the
 *    placeholder, where there is one), is not sent, and counts as missing when `required`. A native select set to a
 *    value it has no option for does the same.
 * 3. When a list arrives that has the held value, it is shown and sent again. So a list that is empty for a moment,
 *    options that come later, the matches of a search, and markup that is still being parsed all keep the choice.
 * 4. A person's next choice replaces what is on screen. In a control with several values, the held ones that are not
 *    offered stay in `values`: they are the app's data.
 * 5. Where a control has an option on show that nobody chose (a select, a segmented control), that option stays while it
 *    is offered.
 * 6. Values are compared as text: the option `1` of a database is the value `"1"` of an attribute.
 */

/** A value as the text it is compared and sent as; no value (`null`, `undefined`) is the empty text. */
export const textOf = (value: unknown): string => String(value ?? '');

/** The least an option has: the elements document more, and `children` for the ones with levels. */
interface Loose<T> { value: string; label?: string | undefined; children?: T[] | undefined }
interface Plain { value: string; label: string }

const isPlain = <T extends Loose<T>>(o: T | string | number): o is T & Plain =>
  typeof o === 'object' && typeof o.value === 'string' && typeof o.label === 'string' && (o.children?.every(isPlain) ?? true);

/**
 * The options of a control in the shape it draws: text for the value and the label. Data often has another one, which
 * the types refuse and a page cannot see: ids that are numbers, plain strings, records without a label. A string or
 * a number is value and label. No list yet is an empty one. A list that is right already is returned as it is.
 */
export function normalizeOptions<T extends Loose<T>>(list: (T | string | number)[] | null | undefined): ((T & Plain) | Plain)[] {
  if (!list || list.every(isPlain)) return list ?? [];
  return list.map((o) => (typeof o === 'object'
    ? { ...o, value: textOf(o.value), label: textOf(o.label ?? o.value), ...(o.children && { children: normalizeOptions(o.children) }) }
    : { value: textOf(o), label: textOf(o) }));
}

/** The held values that are offered now: what is shown, sent and counted. */
export const shownValues = (held: string[], offered: ReadonlySet<string>): string[] => held.filter((v) => offered.has(v));

/** The same as options, of any level: the ones of the held values, in the order they are held. Of two with one value the first. */
export function shownOptions<T extends Loose<T>>(held: string[], options: T[]): T[] {
  // Few of many: a long list is looked through on every draw, so only what is held is put aside.
  const wanted = new Set(held);
  const found = new Map<string, T>();
  const look = (o: T) => {
    if (wanted.delete(o.value)) found.set(o.value, o);
    o.children?.forEach(look);
  };
  options.forEach(look);
  return held.flatMap((v) => found.get(v) ?? []);
}

/** The held values after a person's choice: `chosen` from what is offered, then the ones that were not on screen. */
export const withHidden = (chosen: string[], held: string[], offered: ReadonlySet<string>): string[] => [...chosen, ...held.filter((v) => !offered.has(v))];

/**
 * The value of a control that has an option on show while nobody chose one (a select, a segmented control). `value` has
 * that default too, so it cannot tell. The control passes on every write of `value` it hears of, an equal one as well:
 * an app that sets the option already on show holds it from then on.
 */
export class HeldValue {
  /** What the app or a person set, as text; undefined while nobody did. */
  value: string | undefined;
  /** The default that was on show last. */
  #default: string | undefined;
  #own = false;

  heard(value: unknown): void { if (!this.#own) this.value = value == null ? undefined : String(value); }

  /** Runs `write`, in which the control sets `value` on its own account: nobody holds that one. */
  own(write: () => void): void {
    this.#own = true;
    try { write(); } finally { this.#own = false; }
  }
  /** The control takes the value of its default. Only a new one: every write is told to the form, also an equal one. */
  take<V>(control: { value?: V }, value: V): void { if (control.value !== value) this.own(() => { control.value = value; }); }

  /**
   * The option on show: the one of the held value. While nobody set one (an empty value that no option has is none) it
   * is the default, which the control takes with `pick`. That is given the default from before while it is offered: a
   * list that comes again with another first option must not change a field that a person saw and left as it is. A
   * native select keeps it as well.
   */
  shown<T extends { value: unknown }>(options: T[], pick: (before: T | undefined) => T | undefined): T | undefined {
    const having = (value: string | undefined) => (value === undefined ? undefined : options.find((o) => textOf(o.value) === value));
    const held = having(this.value);
    if (held || this.value) return held;
    const shown = pick(having(this.#default));
    if (shown) this.#default = textOf(shown.value);
    return shown;
  }
}
