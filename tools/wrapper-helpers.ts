/**
 * The modules the generated wrappers share, as text: `codegen-wrappers.ts` writes each beside the components that
 * use it (packages/elements/src/<framework>/).
 */

/** `src/react/create-component.ts`: what every React component is made with. */
export const REACT_HELPERS = `'use client';
import * as React from 'react';
import { afterReset, showGiven } from '../form-reset';
import { kebabCase } from '../utils/names';

const useLayout = typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect;
/** Props React handles itself on any element. */
const OWN = /^(style|className|dangerouslySetInnerHTML|key|ref|on[A-Z].*)$/;
/** A list of texts or numbers, by what is in it: an app often writes one anew with each render (\`values={topics ?? []}\`). */
const listed = (value: unknown): string | undefined => {
  const list: unknown[] | undefined = value instanceof Set ? [...value] : Array.isArray(value) ? value : undefined;
  return list?.every((v) => typeof v === 'string' || typeof v === 'number') ? JSON.stringify(list) : undefined;
};
const same = (was: unknown, now: unknown) => was === now || (listed(was) ?? 0) === listed(now);

/**
 * Wrap a custom element as a React component: forwards refs and maps camelCase \`onPmX\` props to DOM event listeners.
 *
 * The element's module is imported on the client only (\`load\`: SSR-safe, tree-shakable), so the first render
 * happens before the element is defined. React would then write \`iconStart\` as an attribute named "iconstart" and an
 * array as "[object Object]". So the wrapper does not leave that choice to React:
 *   - text, numbers and \`true\` are written as the element's attributes (\`icon-start\`, from \`attrs\`): right in
 *     server HTML, before the element is defined, and after;
 *   - objects, arrays, functions and \`false\` are set as properties once the element is defined; so is any value of
 *     a prop the element has no attribute for (\`properties\`);
 *   - \`false\` is an attribute as well, "false", for a boolean that can say "off" (\`off\`): an inherited one
 *     (\`mobile\`) or one that is on unless switched off (\`columnMenu\`). Left out, as for an ordinary boolean,
 *     it would say "as the ancestors say" or "on" in server HTML and before the element is defined.
 *
 * A prop that was set as a property and is no longer passed goes back to what the element starts with (an empty
 * \`Set\`, \`[]\`, \`false\`): read from a new element, so it is the element's own default, never a copy kept here.
 *
 * An element changes such a property too: a person opens it, ticks it, picks from its list. An app that listens to the
 * element holds the value, and each render shows it again. One that does not cannot know: what it gave is where the
 * element started, and what the person did stays until the app gives something else. (Text and \`true\` are for React to
 * write, and it does that when they change: a text that a handler refuses stays on the screen.)
 *
 * An element that writes into its own children (\`waits\`) does nothing while it has \`defer-hydration\`: React first
 * finds the children as the server wrote them, then the attribute goes.
 *
 * The class an element gives itself (\`own\`) is there from the server's HTML on, so its styles are too.
 */
export function createComponent<E extends HTMLElement, P extends object>(
  tag: string,
  events: Record<string, string>,
  load: () => Promise<unknown>,
  attrs = '',
  properties = '',
  off = '',
  waits = false,
  own = '',
) {
  let loaded = false;
  const propertyOnly = properties ? properties.split(' ') : [];
  const saysOff = off ? off.split(' ') : [];
  const names: Record<string, string> = {};
  for (const a of attrs ? attrs.split(' ') : []) {
    const [prop, attr] = a.split(':') as [string, string?];
    // The same rule that wrote the list (reactAttrs in tools/codegen-wrappers.ts): kebabCase of utils/names.
    names[prop] = attr ?? kebabCase(prop);
  }
  const Component = React.forwardRef<E, P & { children?: React.ReactNode }>(function PrismoraComponent(props, forwarded) {
    const local = React.useRef<E | null>(null);
    const handlers: Record<string, ((e: Event) => void) | undefined> = {};
    const rest: Record<string, unknown> = {};
    const late: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(props)) {
      if (k in events) handlers[events[k] as string] = v as unknown as (e: Event) => void;
      else if (k === 'children') continue;
      else if (OWN.test(k)) rest[k === 'className' ? 'class' : k] = v;
      else if (v === false || (v != null && (typeof v === 'object' || typeof v === 'function' || propertyOnly.includes(k)))) {
        late[k] = v;
        if (v === false && saysOff.includes(k)) rest[names[k] ?? k] = 'false';
      } else rest[names[k] ?? k] = v;
    }
    if (own) rest['class'] = rest['class'] ? \`\${own} \${rest['class'] as string}\` : own;
    if (waits) rest['defer-hydration'] = '';
    const shown = React.useRef({ handlers, late, props: props as Record<string, unknown>, set: {} as Record<string, unknown>, written: {} as Record<string, unknown>, el: null as E | null });
    // What counts is the render on the screen: while a transition waits, React also renders what nobody sees yet, and may
    // drop it. An insertion effect and not a layout effect, because React resets a form after its action between the two.
    React.useInsertionEffect(() => { Object.assign(shown.current, { handlers, late, props }); });
    useLayout(() => {
      const s = shown.current;
      const apply = () => {
        const el = local.current as unknown as (HTMLElement & Record<string, unknown>) | null;
        if (!el) return;
        // A property that was set and is gone from the props goes back to the element's own default (not when it is
        // now an attribute), and so does a form reset later: the attribute of the first render goes too. The browser's
        // own properties (\`title\`) would show \`undefined\` as a word.
        let blank: HTMLElement | undefined;
        for (const k in s.set) {
          if (s.set[k] == null || s.props[k] != null || OWN.test(k) || k in events || k === 'children' || !(k in el)) continue;
          el.removeAttribute(names[k] ?? k);
          el[k] = Reflect.get((blank ??= document.createElement(tag)), k);
        }
        const listens = Object.values(s.handlers).some(Boolean);
        for (const k in s.late) if (el[k] !== s.late[k] && (listens || !same(s.written[k], s.late[k]))) el[k] = s.late[k];
        s.written = s.late;
        s.set = s.props;
      };
      const el = local.current;
      const first = el && s.el !== el;
      // A form reset leaves a value the app gives, as on a native field, and empties what it does not.
      if (first) afterReset(s.el = el, () => showGiven(el, s.props));
      if (customElements.get(tag)) {
        apply();
        // New in the very commit in which React reset the form (the next step of a form), it has just been emptied.
        if (first) showGiven(el, s.props);
      } else {
        // Attribute-only props can also disappear on the first update after definition.
        s.set = s.props;
        // What every element has (\`hidden\`) is there already: what the page changes in it until the definition comes stays.
        for (const k in late) if (el && k in el && !same(s.written[k], late[k])) { Reflect.set(el, k, late[k]); s.written[k] = late[k]; }
        if (Object.keys(late).length) void customElements.whenDefined(tag).then(apply);
      }
      if (waits) local.current?.removeAttribute('defer-hydration');
    });
    React.useEffect(() => {
      if (!loaded) { loaded = true; void load(); }
      const el = local.current;
      if (!el) return;
      const names = Object.values(events);
      const listener = (e: Event) => {
        const handle = shown.current.handlers[e.type];
        if (!handle) return;
        // If the application handles a removal, its renderer owns the DOM change.
        if (e.target === el && ((tag === 'pm-tag' && e.type === 'pm-remove') || (tag === 'pm-tabs' && e.type === 'pm-close'))) e.preventDefault();
        handle(e);
      };
      for (const n of names) el.addEventListener(n, listener);
      return () => { for (const n of names) el.removeEventListener(n, listener); };
    }, []);
    const cleanup = React.useRef<(() => void) | undefined>(undefined);
    const setRef = React.useCallback((el: E | null) => {
      local.current = el;
      if (typeof forwarded === 'function') {
        if (!el && cleanup.current) {
          const release = cleanup.current;
          cleanup.current = undefined;
          release();
        } else {
          const result: unknown = forwarded(el);
          if (el && typeof result === 'function') cleanup.current = () => { result(); };
        }
      }
      else if (forwarded) (forwarded as React.MutableRefObject<E | null>).current = el;
    }, [forwarded]);
    return React.createElement(tag, { ...rest, ref: setRef }, props.children);
  });
  Component.displayName = tag;
  return Component;
}
`;

/** `src/vue/prop-defaults.ts`. */
export const VUE_HELPERS = `import { nextTick, type VNode } from 'vue';
import { afterReset, showGiven } from '../form-reset';

/** Vue coerces a removed numeric DOM property to zero. Restore the element's actual default. */
export function restoreDefaults(next: VNode, prior: VNode | null) {
  const el = next.el;
  if (!(el instanceof HTMLElement) || !prior?.props) return;
  let blank: HTMLElement | undefined;
  for (const key of Object.keys(prior.props)) {
    if (prior.props[key] == null || next.props?.[key] != null || /^on[A-Z]|^(?:class|style|ref|key)$/.test(key)) continue;
    const property = key.startsWith('.') ? key.slice(1) : key;
    if (property in el) Reflect.set(el, property, Reflect.get(blank ??= document.createElement(el.localName), property));
  }
}

/**
 * After a form reset. What the app gives as \`:value\` is shown again, as on Vue's own fields. A \`v-model\` follows the field,
 * which is back at its default. (Vue leaves that of its own fields as it was: the old text is back with the next drawing.)
 */
export const followReset = <T>(props: Record<string, unknown>, prop = '', follow?: (value: T) => void) => ({ el }: VNode) => {
  if (el instanceof HTMLElement) afterReset(el, () => {
    showGiven(el, props);
    follow?.(Reflect.get(el, prop));
    // Given in the same step as the reset (\`form.reset(); name.value = data.name\`): Vue may have written that value before.
    void nextTick(() => showGiven(el, { [prop]: props.modelValue }));
  });
};

/** For an element that writes into its own children: it waits until Vue has found them as the server wrote them. */
export const waits = {
  'defer-hydration': '',
  onVnodeMounted: ({ el }: VNode) => { if (el instanceof HTMLElement) el.removeAttribute('defer-hydration'); },
};
`;

/** `src/svelte/props.ts`. */
export const SVELTE_HELPERS = `import { tick } from 'svelte';
import { afterReset, showGiven } from '../form-reset';

const server = typeof window === 'undefined';

/**
 * What a wrapper hands its element. Svelte lowercases the names it spreads on an element, so a prop with more than
 * one word (\`hideLabel\`) would arrive as the attribute \`hidelabel\`, which no element reads. Such a prop goes out
 * under the attribute the element reads when it is text, a number or a boolean (right in server-rendered HTML and
 * before the element is defined), and is set as a property when it is a list, an object or a function.
 * What is \`undefined\` is left out, and so is a boolean that is \`false\`: the server would write \`readonly="false"\`, which is
 * on, and Svelte writes an \`undefined\` again each time another prop changes, which closes what a person has opened.
 * A list or a record is nothing a server can write either, and an attachment goes along.
 * \`attr\`: the element's attribute for each such prop. \`off\`: booleans that say "off" with \`"false"\` (the element is
 * on, or follows its ancestors, when the attribute is missing).
 */
export function split(rest: Record<string, unknown>, attr: Record<string, string>, off: readonly string[] = []): { attrs: Record<string, unknown>; props: Record<string, unknown> } {
  const attrs: Record<string | symbol, unknown> = {};
  const props: Record<string, unknown> = {};
  for (const attachment of Object.getOwnPropertySymbols(rest)) attrs[attachment] = Reflect.get(rest, attachment);
  for (const [k, v] of Object.entries(rest)) {
    const name = attr[k];
    // Svelte takes every name that starts with "on" for an event, also the typewriter's \`once\`.
    if (name && k.startsWith('on')) props[k] = v;
    else if (v === undefined || (name && v === false && !off.includes(k))) continue;
    else if (server && v !== null && typeof v === 'object' && k !== 'class') continue;
    else if (k === k.toLowerCase()) attrs[k] = v;
    else if (name && (v == null || typeof v === 'string' || typeof v === 'number')) attrs[name] = v;
    else if (name && typeof v === 'boolean') attrs[name] = v ? '' : 'false';
    else props[k] = v;
  }
  return { attrs, props };
}

/** Set the properties that are not what was written before. What the element made of the others, as a person used it, stays. */
export function give(element: HTMLElement, props: Record<string, unknown>, written: Record<string, unknown>): Record<string, unknown> {
  for (const k in { ...written, ...props }) if (props[k] !== written[k]) Reflect.set(element, k, props[k]);
  return props;
}

/**
 * After a form reset. A variable bound to the field is empty, as with a native field, on the first page load too (Svelte
 * does not go back to the value in the server's HTML either). What the app gives without binding it is shown again. A field
 * that is given nothing goes back to the element's own default.
 * \`given\`: the prop as the app has it, and \`take\` writes it. Only a bound variable changes with that.
 */
export function followReset<T>(element: HTMLElement | undefined, rest: Record<string, unknown>, prop = '', given: () => T | undefined = () => undefined, take: (value: T | undefined) => void = () => {}): void {
  if (!element) return;
  const own = (el: HTMLElement) => Reflect.get(el, prop);
  const nothing = () => own(document.createElement(element.localName));
  afterReset(element, () => {
    showGiven(element, rest);
    const show = () => { if (given() != null) Reflect.set(element, prop, given()); };
    const empty = given() == null ? own(element) : nothing();
    take(empty);
    // Not bound: only the wrapper's own copy has changed, and gets the app's value back.
    if (given() !== empty) take(given());
    show();
    // Empty can be a choice of the element's own (the first segment): the variable gets that. And a value given in the same
    // step as the reset (\`form.reset(); name = data.name\`) may be the one Svelte has written before.
    void tick().then(() => { if (given() === empty) take(own(element)); else show(); });
  });
}

/** For an element that writes into its own children (\`defer-hydration\`): it starts when Svelte has found them as the server wrote them. */
export const start = (el: HTMLElement): void => el.removeAttribute('defer-hydration');
`;
