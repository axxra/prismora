/** The element an event came from, or its nearest ancestor that matches `selector`: what a delegated listener acts on. */
export function closestTarget<K extends keyof HTMLElementTagNameMap>(e: Event, selector: K): HTMLElementTagNameMap[K] | null;
export function closestTarget<T extends Element = HTMLElement>(e: Event, selector: string): T | null;
export function closestTarget(e: Event, selector: string): Element | null {
  return e.target instanceof Element ? e.target.closest(selector) : null;
}

/** Whether `at` is in `el`: the target of an event, or the place the focus goes to (none when it leaves the page). */
export const holds = (el: Node, at: EventTarget | null): boolean => at instanceof Node && el.contains(at);

/** The command of an invoker button (`command="--open"`). */
export const commandOf = (e: Event): unknown => Reflect.get(e, 'command');
