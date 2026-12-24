/** A page in use: see ../in-use.ts. */
import { type Component, createApp, defineComponent, h, ref, shallowRef } from 'vue';
import * as wrappers from '../../src/vue';
import { Checkbox, CheckboxGroup, Choice, Collapsible, DataTable, NumberInput } from '../../src/vue';
import { componentName } from '../../src/utils/names';
import { COLUMNS, type Empty, nothing, offer, ROWS } from '../in-use';

const wrapper = (tag: string): Component => Reflect.get(wrappers, componentName(tag));
const topics = ['news'];
const none = new Set<string>();

const App = defineComponent(() => {
  const turn = ref('one');
  const empty = shallowRef<Empty[]>([]);
  offer({ __turn: (to) => { turn.value = to; }, __nothing: (value) => { empty.value = nothing(value); } });
  return () => {
    const title = turn.value;
    return [
      h(Collapsible, { id: 'open', title, label: 'More', open: false }, () => 'Text'),
      h(Checkbox, { id: 'ticked', title, checked: false }, () => 'News'),
      h(Checkbox, { id: 'unticked', title, checked: true }, () => 'Tips'),
      h(CheckboxGroup, { id: 'chosen', title, label: 'Topics', values: topics }, () => [h(Choice, { value: 'news' }, () => 'News'), h(Choice, { value: 'tips' }, () => 'Tips')]),
      h(NumberInput, { id: 'typed', title, label: 'Seats', valueAsNumber: 2 }),
      h(DataTable, { id: 'picked', title, label: 'People', columns: COLUMNS, rows: ROWS, selectable: true, selected: none }),
      h('output', { id: 'turn' }, turn.value),
      empty.value.map((e) => h(wrapper(e.tag), { key: e.id, id: e.id, ...e.props })),
    ];
  };
});

createApp(App).mount('#root');
