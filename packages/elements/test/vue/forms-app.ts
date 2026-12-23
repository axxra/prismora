/** The form page of tests/wrappers.test.ts in Vue: rendered to HTML by the test, and hydrated from the same module. */
import { type Component, defineComponent, h, onMounted, reactive, ref, shallowRef } from 'vue';
import * as wrappers from '../../src/vue';
import { componentName } from '../../src/utils/names';
import { BOOLEANS } from '../forms/booleans';
import { type Control, CONTROLS, HYDRATED, saved, type Values } from '../forms/controls';
import { offer } from '../forms/page';

const wrapper = (tag: string) => Reflect.get(wrappers, componentName(tag)) as Component;
const field = ({ name, tag, props, choices }: Control, value: Record<string, unknown>) =>
  h(wrapper(tag), { key: name, name, label: name, ...props, ...value }, () => choices?.values.map((v) => h(choices.tag, { key: v, value: v }, v)));

export const Booleans = ({ on }: { on: boolean }) => BOOLEANS.map((b) => h(wrapper(b.tag), { key: b.id, id: b.id, [b.prop]: on }));

export const Forms = defineComponent(() => {
  const on = ref<boolean>();
  const visit = ref(0);
  const locked = ref(false);
  const record = shallowRef(saved());
  const state = reactive<Values>(saved());
  const set = (values: Values) => { Object.assign(state, values); };
  /** `v-model` where a wrapper has one, else the prop and the event. */
  const shared = ({ name, prop }: Control) => (prop === 'value' || prop === 'checked'
    ? { modelValue: state[name], 'onUpdate:modelValue': (v: unknown) => set({ [name]: v }) }
    : { [prop]: state[name], onPmChange: (e: Event) => set({ [name]: Reflect.get(e.target as Element, prop) }) });
  onMounted(() => offer({ booleans: (v) => { on.value = v; }, give: (r) => { record.value = r; }, lock: (v) => { locked.value = v; }, state: () => state, change: set }));
  const buttons = () => h('button', { type: 'reset' }, 'Undo');
  const controls = () => (visit.value ? CONTROLS : HYDRATED);
  return () => [
    h('button', { id: 'again', onClick: () => { visit.value++; } }, 'Open again'),
    h('div', { key: visit.value }, [
      h('form', { id: 'record' }, [controls().map((c) => field(c, { [c.prop]: record.value[c.name] })), buttons()]),
      h('form', { id: 'state' }, [controls().map((c) => field(c, shared(c))), buttons()]),
      h('form', { id: 'free' }, controls().map((c) => field(c, { readonly: locked.value }))),
    ]),
    on.value === undefined ? null : h('div', [h(Booleans, { on: on.value })]),
  ];
});
