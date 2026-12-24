/**
 * Every form control as an app uses it, for the form pages of the framework wrappers (tests/react-wrapper.test.ts and
 * tests/wrappers.test.ts): what a record holds, what a person enters in its place, and what the control needs to offer
 * both. One list for all frameworks, checked against the manifest, so no control is tested in one and forgotten in
 * another.
 */
import manifest from '../../components.json';
import { afterReset } from '../../src/form-reset';

export interface Control {
  /** The field's name in the form, and the element's id. */
  name: string;
  tag: string;
  /** The prop that holds the value. */
  prop: 'value' | 'values' | 'checked' | 'files' | 'strokes';
  saved: unknown;
  entered: unknown;
  props?: Record<string, unknown>;
  /** The children a control reads its choices from. */
  choices?: { tag: string; values: string[] };
}

const options = ['oslo', 'rome', 'lima'].map((value) => ({ value, label: value }));
const file = (name: string) => new File([name], name, { type: 'text/plain' });

export const CONTROLS: Control[] = [
  { name: 'input', tag: 'pm-input', prop: 'value', saved: 'Ada', entered: 'Ada Lovelace' },
  { name: 'textarea', tag: 'pm-textarea', prop: 'value', saved: 'Hi', entered: 'Hi there' },
  { name: 'number', tag: 'pm-number-input', prop: 'value', saved: '2', entered: '5' },
  { name: 'phone', tag: 'pm-phone-input', prop: 'value', saved: '+14155550123', entered: '+442071234567' },
  { name: 'pin', tag: 'pm-pin-input', prop: 'value', saved: '1234', entered: '5678', props: { length: 4 } },
  { name: 'date', tag: 'pm-date-picker', prop: 'value', saved: '2031-03-14', entered: '2031-04-01' },
  { name: 'time', tag: 'pm-time-picker', prop: 'value', saved: '09:30', entered: '10:15' },
  { name: 'color', tag: 'pm-color-picker', prop: 'value', saved: '#ff0000', entered: '#00ff00' },
  { name: 'slider', tag: 'pm-slider', prop: 'value', saved: '20', entered: '40' },
  { name: 'range', tag: 'pm-range-slider', prop: 'value', saved: '20,40', entered: '30,50' },
  { name: 'rating', tag: 'pm-rating', prop: 'value', saved: 2, entered: 4 },
  { name: 'select', tag: 'pm-select', prop: 'value', saved: 'oslo', entered: 'rome', props: { options, placeholder: 'City' } },
  { name: 'combobox', tag: 'pm-combobox', prop: 'value', saved: 'oslo', entered: 'rome', props: { options } },
  { name: 'cities', tag: 'pm-combobox', prop: 'values', saved: ['oslo'], entered: ['oslo', 'lima'], props: { options, multiple: true } },
  { name: 'radio', tag: 'pm-radio-group', prop: 'value', saved: 'solo', entered: 'team', choices: { tag: 'pm-radio', values: ['solo', 'team'] } },
  { name: 'topics', tag: 'pm-checkbox-group', prop: 'values', saved: ['news'], entered: ['news', 'tips'], choices: { tag: 'pm-choice', values: ['news', 'tips'] } },
  { name: 'segmented', tag: 'pm-segmented', prop: 'value', saved: 'list', entered: 'grid', choices: { tag: 'pm-segment', values: ['list', 'grid'] } },
  { name: 'toggle', tag: 'pm-toggle-group', prop: 'value', saved: 'bold', entered: 'italic', choices: { tag: 'pm-toggle', values: ['bold', 'italic'] } },
  { name: 'styles', tag: 'pm-toggle-group', prop: 'values', saved: ['bold'], entered: ['bold', 'italic'], props: { multiple: true }, choices: { tag: 'pm-toggle', values: ['bold', 'italic'] } },
  { name: 'cascader', tag: 'pm-cascader', prop: 'value', saved: 'oslo', entered: 'rome', props: { options } },
  { name: 'tree', tag: 'pm-tree-select', prop: 'value', saved: 'oslo', entered: 'rome', props: { options } },
  { name: 'transfer', tag: 'pm-transfer', prop: 'values', saved: ['oslo'], entered: ['oslo', 'rome'], props: { options } },
  { name: 'agree', tag: 'pm-checkbox', prop: 'checked', saved: false, entered: true },
  { name: 'news', tag: 'pm-checkbox', prop: 'checked', saved: true, entered: false },
  { name: 'alerts', tag: 'pm-switch', prop: 'checked', saved: false, entered: true },
  { name: 'editor', tag: 'pm-editor', prop: 'value', saved: '<p>Hi</p>', entered: '<p>Hi there</p>' },
  { name: 'blocks', tag: 'pm-block-editor', prop: 'value', saved: '<p>Hi</p>', entered: '<p>Hi there</p>' },
  { name: 'files', tag: 'pm-file-upload', prop: 'files', saved: [], entered: [file('notes.txt')] },
  { name: 'signature', tag: 'pm-signature', prop: 'strokes', saved: [], entered: [[{ x: 5, y: 5 }, { x: 40, y: 20 }]] },
];

/**
 * The controls for the HTML of a server, where the elements are defined before the framework takes the page over (Vue
 * and Svelte): without the editors, which write into their own children by then.
 */
export const HYDRATED = CONTROLS.filter((c) => c.tag !== 'pm-editor' && c.tag !== 'pm-block-editor');

export type Values = Record<string, unknown>;
export const saved = (): Values => Object.fromEntries(CONTROLS.map((c) => [c.name, c.saved]));
export const entered = (): Values => Object.fromEntries(CONTROLS.map((c) => [c.name, c.entered]));

type Field = Record<string, unknown> & HTMLElement;
/** The controls a form of the page has, with their elements. */
const fields = (form: string) => CONTROLS.flatMap((c) => {
  const el = document.querySelector(`#${form} [name="${c.name}"]`);
  return el ? [[c, el as Field] as const] : [];
});
/** A value as text: files by their name, a drawing or a list as it is written. */
const text = (value: unknown): string => JSON.stringify(value, (_, v: unknown) => (v instanceof File ? v.name : v)) ?? 'undefined';

/** What a page offers its test, by the id of the form: `window.forms`. */
export const forms = {
  /** How often a form of the page was reset. */
  resets: 0,
  saved,
  entered,
  /** Nothing in the state of every field, or of those that hold a value or a tick. */
  nothing: (all: boolean): Values => Object.fromEntries(CONTROLS.filter((c) => all || c.prop === 'value' || c.prop === 'checked').map((c) => [c.name, null])),
  /** A person fills in every control: it takes the value and says so, as it does after a key or a click. */
  enter(form: string, values: Values = entered()) {
    for (const [c, el] of fields(form)) {
      el[c.prop] = values[c.name];
      for (const type of ['pm-input', 'pm-change']) el.dispatchEvent(new CustomEvent(type, { bubbles: true, composed: true, detail: { [c.prop]: el[c.prop] } }));
    }
    const native = document.querySelector<HTMLInputElement>(`#${form} [name="native"]`);
    if (!native) return;
    native.value = 'Ada Lovelace';
    native.dispatchEvent(new Event('input', { bubbles: true }));
  },
  /** What each control shows. */
  screen: (form: string) => Object.fromEntries(fields(form).map(([c, el]) => [c.name, text(el[c.prop])])),
  /** What the form sends. A drawing is a picture: that there is one is enough. */
  sent: (form: string) => forms.entries(new FormData(document.getElementById(form) as HTMLFormElement)),
  entries: (data: FormData) => [...data].map(([name, value]) => `${name}=${value instanceof File ? value.name : value.replace(/^data:image.*/, 'image')}`),
  /** The props that a reset changes on the elements themselves, of all the props in the manifest. */
  async resetChanges() {
    const form = document.body.appendChild(document.createElement('form'));
    for (const c of CONTROLS) {
      const el = form.appendChild(document.createElement(c.tag));
      Object.assign(el, c.props, { [c.prop]: c.entered });
      for (const value of c.choices?.values ?? []) Object.assign(el.appendChild(document.createElement(c.choices!.tag)), { value });
    }
    const drawn = () => Promise.all([...form.children].map((el) => Reflect.get(el, 'updateComplete')));
    const props = () => [...form.children].flatMap((el) => manifest.components.filter((c) => c.tag === el.localName)
      .flatMap((c) => [...c.attributes.map((a) => a.property), ...c.properties.map((p) => p.name)].map((name) => [name, text(Reflect.get(el, name))] as const)));
    await drawn();
    const before = props();
    form.reset();
    await drawn();
    const after = props();
    form.remove();
    return [...new Set(before.filter(([, value], i) => value !== after[i]?.[1]).map(([name]) => name))].sort();
  },
  /** The controls that do not tell their wrapper of a reset exactly once. */
  notToldOnce(): { tag: string; times: number }[] {
    const form = document.body.appendChild(document.createElement('form'));
    const told = [...new Set(CONTROLS.map((c) => c.tag))].map((tag) => {
      const control = { tag, times: 0 };
      afterReset(form.appendChild(document.createElement(tag)), () => { control.times++; });
      return control;
    });
    form.reset();
    form.remove();
    return told.filter((control) => control.times !== 1);
  },
  /** `values` as `screen()` writes them. */
  written: (values: Values) => Object.fromEntries(CONTROLS.filter((c) => c.name in values).map((c) => [c.name, text(values[c.name])])),
};
declare global {
  interface Window { forms: typeof forms }
}
globalThis.document?.addEventListener('reset', () => { forms.resets++; });
