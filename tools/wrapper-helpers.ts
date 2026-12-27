/**
 * The modules the generated wrappers share, as text: `codegen-wrappers.ts` writes each beside the components that
 * use it (packages/elements/src/<framework>/).
 */

/** `src/react/create-component.ts`: what every React component is made with. */
export const REACT_HELPERS = `'use client';
import * as React from 'react';
import { ownEvent, ownProperty, same } from '../own';
import { holdElements, startElements } from '../register';
import type { Field } from './field';
import type { Later, Shown } from './later';

// Elements in the page already: a server wrote it. React compares it with what it draws, and they start when it has, or soon
// if it never does. This file comes before an element's in every wrapper, so none has been defined by a wrapper yet.
if (typeof document !== 'undefined' && document.querySelector(':not(:defined)')) { holdElements(); setTimeout(startElements, 1000); }

const useLayout = typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect;
/** Props React handles itself on any element. */
const OWN = /^(style|className|dangerouslySetInnerHTML|key|ref|on[A-Z].*)$/;
/** An element of the package, with whatever properties its props name. */
type Host = HTMLElement & Record<string, unknown>;

/**
 * Wrap a custom element as a React component: forwards refs and maps camelCase \`onPmX\` props to DOM event listeners.
 *
 * The file of a wrapper imports its element, so a page is drawn once, with its elements finished. A heavy one (\`later\`:
 * the editors, the chart, the data table) is loaded when the first of them is on the page, and holds its place until then.
 *
 * On a server, and before such an element is defined, React would write \`iconStart\` as an attribute named "iconstart" and
 * an array as "[object Object]". So the wrapper does not leave that choice to React:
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
 * element holds the value, and each render shows it again; the value of a field also after each \`pm-input\` and
 * \`pm-change\` it handles, as on React's own fields: what it refuses does not stay on the screen. One that does not listen
 * cannot know: what it gave is where the element started, and what the person did stays until the app gives something
 * else. (\`field\`: what only a field needs. A page without one does not load it.)
 *
 * An element that writes into its own children (\`waits\`) does nothing while it has \`defer-hydration\`: React first
 * finds the children as the server wrote them, then the attribute goes.
 *
 * The class an element gives itself (\`own\`) is there from the server's HTML on, so its styles are too.
 */
export function createComponent<E extends HTMLElement, P extends object>(
  tag: string,
  events: Record<string, string>,
  attrs = '', // prop:attribute, for each name that differs
  properties = '',
  off = '',
  waits = false,
  own = '',
  field?: Field,
  later?: Later,
) {
  const propertyOnly = properties ? properties.split(' ') : [];
  const saysOff = off ? off.split(' ') : [];
  const names: Record<string, string> = Object.fromEntries(attrs.split(' ').map((a) => a.split(':')));
  const Component = React.forwardRef<E, P & { children?: React.ReactNode }>(function PrismoraComponent(props, forwarded) {
    const local = React.useRef<(E & Host) | null>(null);
    const [held, hold] = React.useReducer((n: number) => n + 1, 0);
    // Of the first render only: what a person enters is not written over later.
    const [start] = React.useState(() => field?.start(props));
    const handlers: Record<string, unknown> = {};
    // One that has started all the same (in a chunk that ran first) has attributes that are not in the props.
    const rest: Record<string, unknown> = { suppressHydrationWarning: !!globalThis.customElements?.get(tag), ...start };
    const late: Record<string, unknown> = {};
    for (const [k, v] of Object.entries<unknown>(props)) {
      if (k in events) handlers[events[k] ?? k] = v;
      else if (/^(children|default(Value|Checked))$/.test(k)) continue;
      else if (OWN.test(k)) rest[k === 'className' ? 'class' : k] = v;
      // "true" and "false" are words in ARIA. React writes them on its own elements, but "" and nothing on a custom one.
      else if (typeof v === 'boolean' && /^(aria|data)-/.test(k)) rest[k] = String(v);
      else if (v === false || v === Object(v) || (v != null && propertyOnly.includes(k))) {
        late[k] = v;
        if (v === false && saysOff.includes(k)) rest[names[k] ?? k] = 'false';
      } else rest[names[k] ?? k] = v;
    }
    if (own) rest['class'] = rest['class'] ? \`\${own} \${rest['class']}\` : own;
    if (waits) rest['defer-hydration'] = '';
    const shown = React.useRef<Shown>({ handlers, late, props: {}, set: {}, written: {}, held, el: null });
    // What counts is the render on the screen: while a transition waits, React also renders what nobody sees yet, and may
    // drop it. An insertion effect and not a layout effect, because React resets a form after its action between the two.
    React.useInsertionEffect(() => { Object.assign(shown.current, { handlers, late, props }); });
    useLayout(() => {
      startElements();
      const s = shown.current;
      const apply = () => {
        const el: Host | null = local.current;
        if (!el) return;
        // A property that was set and is gone from the props goes back to the element's own default (not when it is
        // now an attribute), and so does a form reset later: the attribute of the first render goes too. That is all for
        // what every element has: React has just written \`undefined\` there, as a word in a \`title\`.
        let blank: HTMLElement | undefined;
        for (const k in s.set) {
          if (s.set[k] == null || s.props[k] != null || OWN.test(k) || k in events || k === 'children') continue;
          el.removeAttribute(names[k] ?? k);
          if (k in el && ownProperty(k)) el[k] = Reflect.get((blank ??= document.createElement(tag)), k);
        }
        const listens = Object.values(s.handlers).some(Boolean);
        // An attribute without a property (the \`form\` of a button) is not there: that is its \`false\`.
        for (const k in s.late) if (el[k] !== s.late[k] && (s.late[k] !== false || k in el) && (listens || !same(s.written[k], s.late[k]))) el[k] = s.late[k];
        s.written = s.late;
        s.set = s.props;
      };
      const el = local.current;
      const first = el && s.el !== el;
      // A form reset leaves a value the app gives, as on a native field, and empties what it does not.
      if (first) field?.reset(s.el = el, () => s.props);
      if (customElements.get(tag)) {
        apply();
        // New in the very commit in which React reset the form (the next step of a form), it has just been emptied.
        if (first) field?.show(el, s.props);
      } else if (el) later?.(el, s, apply);
      if (waits) local.current?.removeAttribute('defer-hydration');
      if (el && s.held !== held) { s.held = held; field?.show(el, s.props); }
    });
    // In the commit, not after it: the element tells of its start as soon as it is on the page (a picture from the cache).
    useLayout(() => {
      const gone = new AbortController();
      for (const name of Object.values(events)) local.current?.addEventListener(name, (e) => {
        const s = shown.current;
        const handle = s.handlers[name];
        if (typeof handle !== 'function' || !ownEvent(e)) return;
        // If the application handles a removal, its renderer owns the DOM change.
        if (/^pm-(tag pm-remove|tabs pm-close)$/.test(\`\${tag} \${name}\`)) e.preventDefault();
        handle(e);
        // With the render that the handler asked for, or in one of its own when it asked for none.
        if (field?.changed(name, s.props)) hold();
      }, gone);
      return () => gone.abort();
    }, []);
    const cleanup = React.useRef<(() => void) | undefined>(undefined);
    const setRef = React.useCallback((el: (E & Host) | null) => {
      local.current = el;
      if (typeof forwarded === 'function') {
        const release = cleanup.current;
        cleanup.current = undefined;
        if (!el && release) release();
        else {
          const result: unknown = forwarded(el);
          if (el && typeof result === 'function') cleanup.current = () => { result(); };
        }
      } else if (forwarded) forwarded.current = el;
    }, [forwarded]);
    return React.createElement(tag, { ...rest, ref: setRef }, props.children);
  });
  Component.displayName = tag;
  return Component;
}
`;

/** `src/react/field.ts`. */
export const REACT_FIELD = `import { afterReset, ENTERED } from '../form-reset';
import { same } from '../own';

type Props = Record<string, unknown>;
/**
 * What a field starts with, by the attribute that a form reset goes back to. In capitals: React sets a property where
 * the element has one of that name, and HTML reads an attribute's name in any case.
 */
const STARTS: Record<string, string> = { defaultValue: 'VALUE', defaultChecked: 'CHECKED' };

/**
 * Whether a field holds what is given. "5." is 5 for an app that keeps a number: whoever writes 5.2 is not done. So it
 * is in a field for numbers when the app gives the number back as text.
 */
const holds = (el: Element, now: unknown, given: unknown) =>
  same(now, given) || (now != null && now !== '' && (typeof given === 'number' ? Number(now) === given : 'valueAsNumber' in el && String(Number(now)) === given));
/** Show what the app gives, where the field now holds something else. What the app does not give is the field's own. */
const show = (el: Element, given: Props): void => {
  for (const name of ENTERED) if (given[name] != null && !holds(el, Reflect.get(el, name), given[name])) Reflect.set(el, name, given[name]);
};

/** What createComponent does for a field, and for no other element. */
export const field = {
  show,
  /** The attributes of \`defaultValue\` and \`defaultChecked\`. */
  start: (props: Props): Props => Object.fromEntries(Object.entries(props).flatMap(([k, v]) => (STARTS[k] && v != null && v !== false ? [[STARTS[k], v === true ? '' : String(v)]] : []))),
  /** A form reset leaves a value the app gives, as on a native field, and empties what it does not. */
  reset: (el: Element, given: () => Props): void => afterReset(el, () => show(el, given())),
  /** Whether a person has changed what the app holds. */
  changed: (event: string, given: Props): boolean => /^pm-(input|change)$/.test(event) && ENTERED.some((k) => given[k] != null),
};
export type Field = typeof field;
`;

/** `src/react/later.ts`. */
export const REACT_LATER = `import { same } from '../own';

/** What a wrapper keeps of the render on the screen: \`set\` and \`written\` are the props and the properties its element has. */
export interface Shown {
  handlers: Record<string, unknown>;
  late: Record<string, unknown>;
  props: Record<string, unknown>;
  set: Record<string, unknown>;
  written: Record<string, unknown>;
  held: number;
  el: Element | null;
}
export type Later = (el: Element, shown: Shown, apply: () => void) => void;

/** For an element that is loaded when the first of its kind is on the page. Its properties are set once it is defined. */
export function whenLoaded(load: () => Promise<unknown>): Later {
  let loading: Promise<unknown> | undefined;
  return (el, s, apply) => {
    loading ??= load();
    // Attribute-only props can also disappear on the first update after definition.
    s.set = s.props;
    // What every element has (\`hidden\`) is there already: what the page changes in it until the definition comes stays.
    for (const k in s.late) if (k in el && !same(s.written[k], s.late[k])) { Reflect.set(el, k, s.late[k]); s.written[k] = s.late[k]; }
    if (Object.keys(s.late).length) void customElements.whenDefined(el.localName).then(apply);
  };
}
`;

/** `src/vue/prop-defaults.ts`. */
export const VUE_HELPERS = `import { nextTick, type PropType, type VNode } from 'vue';
import { afterReset, showGiven } from '../form-reset';
import { ownProperty } from '../own';
export { checkedIn, numberIn, ownEvent, textIn } from '../own';

/** A boolean. The default says that one not given is not given: Vue's own is \`false\` then. */
export const flag = { type: Boolean, default: undefined };
type Checked = StringConstructor | NumberConstructor | typeof flag | (ArrayConstructor | ObjectConstructor | StringConstructor | NumberConstructor)[] | null;
/** The props of a wrapper, with their types. These say more than Vue can check: \`'sm' | 'md'\` is text to Vue, and a list of columns a list. */
export const typed = <P extends object>(props: Record<keyof P, Checked>) => props as { [K in keyof P]: { type: PropType<P[K]>; default: undefined } };
/** An event for \`emits\`, with what its handlers get. There is nothing to check. */
export const emitted = <T>(_event: T): true => true;

/**
 * The props of a wrapper as Vue sets them on its element: \`names\` has each one that is not called as the prop is. Text,
 * numbers and booleans go out as the element's attributes (\`icon-start\`): right in server-rendered HTML and before the element
 * is defined. A prop without an attribute has nowhere else to go: under \`.name\` Vue sets the property.
 * One that is on goes out without a value, as the element writes it itself: Vue compares the two when it takes over a
 * server's page. Not \`once\`: a text under a name with \`on\` is an event attribute to Vue.
 * What is not given is left out: Vue would write the empty text, or a zero, over what the element starts with. So is a
 * \`false\` that says nothing. It says "off" for the names in \`off\`: an inherited one (\`mobile\`), and one that is on unless
 * switched off (\`columnMenu\`).
 */
export const handed = (props: Record<string, unknown>, names: Record<string, string> = {}, off: readonly string[] = []): Record<string, unknown> =>
  Object.fromEntries(Object.entries(props).filter(([k, v]) => v != null && k !== 'modelValue' && (v !== false || off.includes(k))).map(([k, v]) => {
    const name = names[k] ?? k;
    return [v === Object(v) && name[0] !== '.' ? k : name, v === true && !/^(\\.|on[a-z])/.test(name) ? '' : v === false && name !== k ? 'false' : v];
  }));

/** Vue coerces a removed numeric DOM property to zero. Restore the element's actual default. */
export function restoreDefaults(next: VNode, prior: VNode | null) {
  const el = next.el;
  if (!(el instanceof HTMLElement) || !prior?.props) return;
  let blank: HTMLElement | undefined;
  for (const key of Object.keys(prior.props)) {
    if (prior.props[key] == null || next.props?.[key] != null || /^(on[A-Z].*|class|style|ref|key)$/.test(key)) continue;
    const property = key.replace(/^\\./, '');
    if (property in el && ownProperty(property)) Reflect.set(el, property, Reflect.get(blank ??= document.createElement(el.localName), property));
  }
}

/**
 * After a form reset. What the app gives as \`:value\` is shown again, as on Vue's own fields. A \`v-model\` follows the field,
 * which is back at its default. (Vue leaves that of its own fields as it was: the old text is back with the next drawing.)
 */
export const followReset = (props: Record<string, unknown>, prop = '', follow?: (field: HTMLElement) => void) => ({ el }: VNode) => {
  if (el instanceof HTMLElement) afterReset(el, () => {
    showGiven(el, props);
    follow?.(el);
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
import { ownProperty } from '../own';
export { ownEvent } from '../own';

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

/** What an app gives an element: \`props\` are those to set as properties (see \`split\`). */
export interface Given { props: Record<string, unknown>; all: Record<string, unknown> }
/**
 * After a drawing: set the properties that are not what was given before. What the element made of the others, as a person
 * used it, stays. And take back what every element has (\`title\`, \`lang\`) when the app gives it no longer: Svelte writes
 * "null" there, on a custom element.
 */
export function give(element: HTMLElement, now: Given, before: Given): Given {
  for (const k in { ...before.props, ...now.props }) if (now.props[k] !== before.props[k]) Reflect.set(element, k, now.props[k]);
  for (const k in before.all) if (before.all[k] != null && now.all[k] == null && !ownProperty(k)) element.removeAttribute(k);
  return now;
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
