/**
 * Pages in use, for tests/wrappers.test.ts: a person changes what some elements were given, and then the app changes
 * another prop of the same elements (`window.__turn`). `window.__nothing` renders every element there is, each with all
 * its props and nothing in them. The page is written three times, as people write it in each framework:
 * react/in-use.tsx, vue/in-use.ts and svelte/InUse.svelte.
 *
 * The two editors are given a paragraph, or a text, that is another one at each turn, and the function that stores a picture.
 *
 * Some elements have others in them that fire the same events: the tabs a field, the menu a submenu, the tree its branches.
 * Their handlers write what they hear to `window.heard`. `window.__reach` calls a method of the element behind a wrapper.
 */
import manifest from '../components.json';

interface Attribute { name: string; property: string; type: string; inherited?: boolean }
const components: { tag: string; attributes: Attribute[]; properties: { name: string }[] }[] = manifest.components;

/** What an app writes where it has nothing: `max={limit}`, or `max={limited && 5}`. */
type Nothing = null | false;
const names = (c: (typeof components)[number], value: Nothing) => [
  // `false` says something to a boolean, and `popover` is the browser's own: to that it is a word.
  ...c.attributes.filter((a) => value === null || !(a.inherited || a.type === 'boolean' || a.name === 'popover')).map((a) => a.property),
  ...c.properties.map((p) => p.name),
];
export interface Empty { id: string; tag: string; props: Record<string, Nothing> }
export const nothing = (value: Nothing): Empty[] => components.map((c) => ({
  id: `${String(value)}-${c.tag}`, tag: c.tag, props: Object.fromEntries(names(c, value).map((name) => [name, value])),
}));

const says = (el: Element, name: string) => {
  const value: unknown = Reflect.get(el, name);
  return typeof value === 'function' ? 'a function' : JSON.stringify(value instanceof Set ? [...value] : value) ?? 'undefined';
};
/** The props that are not what a new element has, on the elements that `__nothing` rendered. */
async function wrongDefaults(value: Nothing): Promise<string[]> {
  const wrong: string[] = [];
  for (const c of components) {
    const el = document.getElementById(`${String(value)}-${c.tag}`);
    if (!el) { wrong.push(`${c.tag}: not rendered`); continue; }
    const plain = document.createElement(c.tag);
    el.after(plain);
    for (const drawn of [plain, el]) await Reflect.get(drawn, 'updateComplete');
    for (const name of names(c, value)) if (says(el, name) !== says(plain, name)) wrong.push(`${c.tag}.${name}: ${says(el, name)}; a new one has ${says(plain, name)}`);
    plain.remove();
  }
  return wrong;
}

export const COLUMNS = [{ key: 'name', label: 'Name' }];
export const ROWS = [{ id: 'ada', name: 'Ada' }, { id: 'bea', name: 'Bea' }];
/** Tabs that the app keeps in a list of its own, and closes itself. */
export const FILES = ['plan', 'budget', 'notes', 'team'];

/** The app keeps the pictures of an article and gives their address, whatever the file is. */
export const STORED = 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=';
export const store = (): Promise<string> => Promise.resolve(STORED);

/** What every element has, given to a button until the turn is "open". */
export const closed = (turn: string) => (turn === 'open' ? {} : { tabIndex: -1, title: turn, lang: 'de' });
export const heard: string[] = [];

interface Page { __turn: (turn: string) => void; __nothing: (value: Nothing) => void; __reach: () => void }
declare global { interface Window extends Page { wrongDefaults: typeof wrongDefaults; heard: string[] } }
export const offer = (page: Page): void => { Object.assign(window, page, { wrongDefaults, heard }); };
