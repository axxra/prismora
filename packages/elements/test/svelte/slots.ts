/** Every named slot of every element, filled through its wrapper with a picture, a field and an action: tests/wrappers.test.ts. */
import '../../src/define';
import { mount } from 'svelte';
import manifest from '../../components.json';
import { camelCase } from '../../src/utils/names';
import Slots from './Slots.svelte';

/** The snippet has the name of the slot, or `iconSlot` where an attribute has that name. */
const slots = manifest.components.flatMap(({ tag, attributes, slots: own }) => own.filter(({ name }) => name).map(({ name }) => {
  const prop = camelCase(name);
  return { tag, slot: name, prop: attributes.some((a) => a.property === prop) ? `${prop}Slot` : prop };
}));

/** What stands in the slots looks other than it does in the tag itself: `pm-card media: 436 x 581, 1 (436 x 245, 1)`. */
async function unfitted(): Promise<string[]> {
  const places = [...document.querySelectorAll('[data-slot]')].map((place) => {
    const content = place.querySelector('[slot] > *');
    const plain = place.cloneNode();
    const tag = place.firstElementChild?.cloneNode();
    const own = content?.cloneNode(true);
    if (!(plain instanceof HTMLElement && tag instanceof HTMLElement && own instanceof HTMLElement && content)) throw new Error(`${place.getAttribute('data-slot')}: nothing in it`);
    own.slot = content.parentElement?.slot ?? '';
    tag.append(own);
    plain.append(tag);
    place.after(plain);
    return { name: place.getAttribute('data-slot'), content, own };
  });
  await Promise.all([...document.querySelectorAll('*')].map((el) => Reflect.get(el, 'updateComplete')));
  await new Promise((resolve) => { requestAnimationFrame(() => { requestAnimationFrame(resolve); }); });
  const look = (el: Element) => { const { width, height } = el.getBoundingClientRect(); return `${Math.round(width)} x ${Math.round(height)}, ${getComputedStyle(el).opacity}`; };
  return places.filter(({ content, own }) => look(content) !== look(own)).map(({ name, content, own }) => `${name}: ${look(content)} (${look(own)})`);
}
declare global { interface Window { unfitted: typeof unfitted } }
window.unfitted = unfitted;

mount(Slots, { target: document.getElementById('root') ?? document.body, props: { slots } });
