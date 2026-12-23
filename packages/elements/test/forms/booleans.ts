/**
 * Every boolean prop of every element, for the pages of tests/wrappers.test.ts and tests/react-wrapper.test.ts: a
 * framework renders each on an element of its own, and `wrongBooleans` compares that with the plain element that a
 * script gave the same value.
 */
import manifest from '../../components.json';

interface Attribute { name: string; property: string; type: string; default?: string; inherited?: boolean }
const components: { tag: string; attributes: Attribute[] }[] = manifest.components;

export const BOOLEANS = components.flatMap((c) => c.attributes.filter((a) => a.type === 'boolean').map((a) => ({
  id: `${c.tag}.${a.property}`, tag: c.tag, prop: a.property, attribute: a.name,
  // Inherited, or on unless switched off: `false` is not the same as saying nothing, and is written as "false".
  saysOff: a.inherited === true || a.default === 'true',
// The consent banner opens itself while no choice is stored: what it says of `open` is not what it was given.
}))).filter((b) => b.id !== 'pm-cookie-consent.open');
type BooleanProp = (typeof BOOLEANS)[number];

/** What the element says of the prop, and an attribute that says "on" to its CSS while the prop is off. */
const says = (el: Element, { prop, attribute, saysOff }: BooleanProp) => {
  const value: unknown = Reflect.get(el, prop);
  return `${String(saysOff ? value : Boolean(value))}${!value && el.hasAttribute(attribute) && el.getAttribute(attribute) !== 'false' ? ', but the attribute is on' : ''}`;
};

/** The props that are not what the plain element has, on the elements a page has rendered with every boolean at `value`. */
export async function wrongBooleans(value: boolean): Promise<string[]> {
  const wrong: string[] = [];
  for (const b of BOOLEANS) {
    const el = document.getElementById(b.id);
    // `once` begins like an event for Angular and Solid, which take it for one: their pages leave it out.
    if (!el) { if (b.prop !== 'once') wrong.push(`${b.id}: not rendered`); continue; }
    const plain = document.createElement(b.tag);
    Reflect.set(plain, b.prop, value);
    el.after(plain);
    for (const drawn of [plain, el]) await Reflect.get(drawn, 'updateComplete');
    if (says(el, b) !== says(plain, b)) wrong.push(`${b.id}: ${says(el, b)}; on the plain element ${says(plain, b)}`);
    plain.remove();
  }
  return wrong;
}

/** The booleans that are on in the HTML of a server that rendered every one of them `false`. */
export const onInHtml = (html: string): string[] => BOOLEANS.filter((b) => {
  const start = html.search(new RegExp(`<${b.tag} [^>]*id="${b.id}"`));
  const attribute = new RegExp(` ${b.attribute}(?:="([^"]*)")?[ >]`).exec(start < 0 ? '' : html.slice(start, html.indexOf('>', start) + 1));
  return start < 0 || (attribute && !(b.saysOff && attribute[1] === 'false'));
}).map((b) => b.id);
