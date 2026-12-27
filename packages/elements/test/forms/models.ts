/**
 * What a field with a model (`v-model`, `bind:value`, `ngModel`) hands to the app, for the pages of tests/wrappers.test.ts:
 * the property of the element as it is. No wrapper converts it: an emptied number does not become 0, nothing does not
 * become "null", and a list stays the same list. The fields come from the manifest, so a new one is covered as it is made.
 */
import manifest from '../../components.json';
import type { Resettable } from '../../src/form-reset';

export interface Model { tag: string; prop: 'value' | 'checked'; event: string; places: Place[] }
type Place = 'outer' | 'inner';

/** Every field that holds what a person enters under `value` or `checked`, and the event that a model follows. */
export const MODELS: Model[] = manifest.components.flatMap((c) => {
  const events = c.events.map((e) => e.name);
  const prop = (['checked', 'value'] as const).find((name) => c.attributes.some((a) => a.property === name));
  if (!c.formAssociated || !prop || !(events.includes('pm-input') || events.includes('pm-change'))) return [];
  return [{ tag: c.tag, prop, event: prop === 'value' && events.includes('pm-input') ? 'pm-input' : 'pm-change', places: 'writesChildren' in c ? ['outer'] : ['outer', 'inner'] }];
});

/** Each is on the page as `<tag>.outer`, with a second one of its kind inside it, `<tag>.inner`: not in an editor, which writes its own children. */
export const idOf = (model: Model, place: Place) => `${model.tag}.${place}`;

const VALUES: [name: string, value: unknown][] = [
  ['null', null], ['undefined', undefined], ['the empty text', ''], ['NaN', Number.NaN], ['0', 0], ['-0', -0], ['false', false], ['true', true],
  ['text', 'Ada'], ['a list', ['a']], ['an object', { a: 1 }],
];

/** What the app got, in the order it came. The pages hand it on from their models, and keep nothing. */
let got: [id: string, value: unknown][] = [];
export const take = (id: string, value: unknown): void => { got.push([id, value]); };

const told = (list: [string, unknown][]) => list.map(([id, v]) => `${id} = ${Object.is(v, -0) ? '-0' : typeof v === 'object' ? JSON.stringify(v) : `${typeof v} ${String(v)}`}`).join(', ') || 'nothing';

/** `resets`: a form reset reaches the model too. `checks`: the framework asks the field whether its value is valid, so it is given only what it keeps. */
export interface Asked { resets?: boolean; checks?: boolean }

/** Whether a field of this kind holds the value as it is given: a time picker makes "" of `null`, and could not check a number. */
const keeps = ({ tag, prop }: Model, value: unknown): boolean => {
  const el = document.createElement(tag);
  const type = typeof Reflect.get(el, prop);
  Reflect.set(el, prop, value);
  return typeof value === type && Object.is(Reflect.get(el, prop), value);
};

/** What does not reach the app as it is, or reaches the model of another field. */
export async function wrongModels({ resets, checks }: Asked): Promise<string[]> {
  const wrong: string[] = [];
  for (const model of MODELS) for (const place of model.places) {
    const id = idOf(model, place);
    const el: Resettable | null = document.getElementById(id);
    if (!el) { wrong.push(`${id}: not rendered`); continue; }
    await customElements.whenDefined(model.tag);
    const fire = () => el.dispatchEvent(new CustomEvent(model.event, { bubbles: true, composed: true, detail: { [model.prop]: Reflect.get(el, model.prop) } }));
    const check = (name: string, act: () => unknown) => {
      got = [];
      const value: unknown = Reflect.get(el, model.prop);
      act();
      const last = got.at(-1);
      if (!last || got.some(([to, v]) => to !== id || !Object.is(v, value))) wrong.push(`${id}, ${name}: the app got ${told(got)}`);
    };
    // Emptied: what a new element holds.
    Reflect.set(el, model.prop, Reflect.get(document.createElement(model.tag), model.prop));
    check('emptied', fire);
    for (const [name, value] of VALUES) {
      if (checks && !keeps(model, value)) continue;
      // On the element itself, in front of the accessor of its class, which may tidy what it is given.
      Object.defineProperty(el, model.prop, { value, writable: true, configurable: true });
      check(name, fire);
      if (resets) check(`${name}, after a reset`, () => el.__pmReset?.());
      Reflect.deleteProperty(el, model.prop);
    }
  }
  return wrong;
}
declare global {
  interface Window { wrongModels: typeof wrongModels }
}
/** The page is drawn: the test may ask. */
export const ready = (): void => { window.wrongModels = wrongModels; };
