/** A page in use: see ../in-use.ts. */
import { type Component, createApp, defineComponent, h, ref, shallowRef } from 'vue';
import * as wrappers from '../../src/vue';
import { BlockEditor, Button, Checkbox, CheckboxGroup, Choice, Collapsible, DataTable, Editor, Input, Menu, NumberInput, Tab, TabPanel, Tabs, Tree, TreeItem } from '../../src/vue';
import { componentName } from '../../src/utils/names';
import { closed, COLUMNS, type Empty, FILES, heard, nothing, offer, ROWS, store } from '../in-use';

const wrapper = (tag: string): Component => Reflect.get(wrappers, componentName(tag));
const topics = ['news'];
const none = new Set<string>();

const App = defineComponent(() => {
  const turn = ref('one');
  const empty = shallowRef<Empty[]>([]);
  const files = shallowRef(FILES);
  const file = ref(2);
  const tab = ref(1);
  const field = ref<InstanceType<typeof Input>>();
  offer({ __turn: (to) => { turn.value = to; }, __nothing: (value) => { empty.value = nothing(value); }, __reach: () => field.value?.$el.focus() });
  return () => {
    const title = turn.value;
    return [
      h(Collapsible, { id: 'open', title, label: 'More', open: false }, () => 'Text'),
      h(Checkbox, { id: 'ticked', title, checked: false }, () => 'News'),
      h(Checkbox, { id: 'unticked', title, checked: true }, () => 'Tips'),
      h(CheckboxGroup, { id: 'chosen', title, label: 'Topics', values: topics }, () => [h(Choice, { value: 'news' }, () => 'News'), h(Choice, { value: 'tips' }, () => 'Tips')]),
      h(NumberInput, { id: 'typed', title, label: 'Seats', valueAsNumber: 2 }),
      h(DataTable, { id: 'picked', title, label: 'People', columns: COLUMNS, rows: ROWS, selectable: true, selected: none }),
      h(Tabs, { id: 'tabs', label: 'Settings', selected: tab.value, onPmChange: (e) => { heard.push(`tabs ${e.detail.index}`); tab.value = e.detail.index; } }, () => [
        h(Tab, null, () => 'Profile'), h(Tab, null, () => 'Billing'),
        h(TabPanel, null, () => 'Ada'), h(TabPanel, null, () => h(Input, { id: 'inside', label: 'VAT number', ref: field })),
      ]),
      h(Tabs, {
        id: 'files', label: 'Files', selected: file.value, onPmChange: (e) => { file.value = e.detail.index; },
        onPmClose: (e) => { e.preventDefault(); const name = e.detail.tab.textContent; files.value = files.value.filter((f) => f !== name); },
      }, () => [files.value.map((f) => h(Tab, { key: `tab-${f}`, closable: true }, () => f)), files.value.map((f) => h(TabPanel, { key: `panel-${f}` }, () => f))]),
      h(Menu, { id: 'menu', onPmSelect: (e) => { heard.push(`menu ${e.detail.item.textContent}`); } }, () => [
        h('button', { type: 'button', role: 'menuitem', popovertarget: 'more' }, 'Move to'),
        h(Menu, { id: 'more' }, () => h('button', { type: 'button', role: 'menuitem' }, 'Archive')),
      ]),
      h(Tree, { id: 'tree', label: 'Files', onPmLoad: (e) => { heard.push(`tree ${e.detail.value}`); } }, () => h(TreeItem, { label: 'src', value: 'src', lazy: true })),
      h(Button, { id: 'closed', ...closed(turn.value) }, () => 'Close'),
      h(Editor, { id: 'note', title, label: 'Note' }, () => h('p', { key: title }, title)),
      h(Editor, { id: 'line', title, label: 'Line' }, () => title),
      h(BlockEditor, { id: 'article', title, label: 'Article', upload: store }, () => h('p', { key: title }, title)),
      h('output', { id: 'turn' }, turn.value),
      empty.value.map((e) => h(wrapper(e.tag), { key: e.id, id: e.id, ...e.props })),
    ];
  };
});

createApp(App).mount('#root');
