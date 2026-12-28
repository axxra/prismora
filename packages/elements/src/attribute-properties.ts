/**
 * Properties for the attributes of an element that is not built on Lit (the light-DOM ones: `pm-app`, `pm-toolbar`,
 * `pm-tab`…). `el.label = 'x'` writes the attribute and `el.label` reads it, so code and frameworks that set
 * properties (Angular's `[label]`, a ref in React, `.label=` in Lit) work exactly like the attribute does.
 * The attribute stays the one place the value lives. A name the class or the browser already has is left alone.
 *
 * The same map gives the properties their types:
 *   const ATTRS = { label: String, orientation: ['horizontal', 'vertical'] } as const;
 *   export interface PmToolbar extends AttributeProps<typeof ATTRS> {}
 *   attributeProperties(PmToolbar, ATTRS);
 */
import { camelCase } from './utils/names';

/**
 * `mobile`: on when present, and off with `mobile="false"` (also `off` and `web`) where an ancestor switched it on.
 * Not set at all means "as the ancestors say", so the property is `undefined` then.
 */
export const INHERITED = 'inherited';

type AttributeType = typeof String | typeof Boolean | typeof Number | typeof INHERITED | readonly string[];

type Camel<S extends string> = S extends `${infer A}-${infer B}` ? `${A}${Capitalize<Camel<B>>}` : S;

/** The properties a map of attributes gives an element: `'max-tabs': Number` is `maxTabs?: number`. */
export type AttributeProps<M> = {
  -readonly [K in keyof M & string as Camel<K>]:
    M[K] extends typeof Boolean ? boolean
    : M[K] extends typeof INHERITED ? boolean | undefined
    : M[K] extends typeof Number ? number | undefined
    : M[K] extends readonly (infer V)[] ? V | undefined
    : string | undefined;
};

/** A value of an inherited boolean attribute that switches it off. */
export const switchedOff = (value: string | null): boolean => value === 'false' || value === 'off' || value === 'web';

/** The same rule for an element built on Lit: `mobile: { reflect: true, converter: inheritedBoolean }`. */
export const inheritedBoolean = {
  fromAttribute: (value: string | null): boolean | undefined => (value === null ? undefined : !switchedOff(value)),
  toAttribute: (value: unknown): string | null => (value === undefined || value === null ? null : value ? '' : 'false'),
};

/** The converter of a number that may be `Infinity` too: a limit that is none, or the last of what there is. */
export const endless = (value: string | null): number | null => (value === null ? null : Number(value));

/** What is given for a text: a number is written out, `true` is the attribute alone, and `false` is none. */
export const givenText = (value: unknown): string => (value == null || typeof value === 'boolean' ? '' : String(value));

export function attributeProperties(ctor: { prototype: object }, attributes: Readonly<Record<string, AttributeType>>): void {
  for (const [name, type] of Object.entries(attributes)) {
    const property = camelCase(name);
    // A name the class has is a mistake in the map (its own accessor wins, so the entry would do nothing).
    if (Object.hasOwn(ctor.prototype, property)) throw new Error(`attributeProperties: ${property} is already a member of the element`);
    if (property in ctor.prototype) continue;
    Object.defineProperty(ctor.prototype, property, {
      configurable: true,
      enumerable: true,
      get(this: HTMLElement) {
        const value = this.getAttribute(name);
        if (type === Boolean) return value !== null;
        if (type === INHERITED) return inheritedBoolean.fromAttribute(value);
        // A text that is no number is none, as in the elements on Lit (`PmElement.takeAttributes`).
        return value === null || (type === Number && Number.isNaN(+value)) ? undefined : type === Number ? +value : value;
      },
      set(this: HTMLElement, value: unknown) {
        // As in the attribute, the text "false" is off.
        const given = type === INHERITED && typeof value === 'string' ? inheritedBoolean.fromAttribute(value) : value;
        const text = type === INHERITED ? inheritedBoolean.toAttribute(given) : given == null || given === false ? null : given === true ? '' : String(given);
        // An error that is set again counts again, also the same text (field-error.ts).
        if (name !== 'error' && this.getAttribute(name) === text) return;
        if (text === null) this.removeAttribute(name); else this.setAttribute(name, text);
      },
    });
  }
}

/** A list written as JSON in an attribute. `fallback` when there is none: no attribute, no JSON, or JSON that is no list. */
export function jsonList<T, F>(text: string | null, fallback: F): T[] | F {
  try { const read: unknown = JSON.parse(text ?? ''); return Array.isArray(read) ? read : fallback; } catch { return fallback; }
}
