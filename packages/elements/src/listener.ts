/**
 * An event as the listener of one tag hears it: `currentTarget` is the tag that the listener is written on, and has its
 * type. `html`<input @input=${(e: On<HTMLInputElement>) => { this.query = e.currentTarget.value; }}>``.
 * tools/listeners.test.ts compares the type with the tag in every template.
 */
export type On<T extends EventTarget, E extends Event = Event> = E & { readonly currentTarget: T };
