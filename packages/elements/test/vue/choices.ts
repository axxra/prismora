/** An app that holds the value of every control with a list of options (see ../bound-choices.ts). */
import { type Component, createApp, defineComponent, h, ref } from 'vue';
import { Cascader, CheckboxGroup, Choice, Combobox, Radio, RadioGroup, Segment, Segmented, Select, Toggle, ToggleGroup, Transfer, TreeSelect } from '../../src/vue';
import { BOUND, type Bound, LIST } from '../bound-choices';

const App = defineComponent({
  setup() {
    const values = ref({ ...BOUND });
    const options = ref(LIST);
    window.__offer = (list) => { options.value = list; };
    const model = (tag: Bound) => ({ name: tag, label: tag, modelValue: values.value[tag], 'onUpdate:modelValue': (v: string) => { values.value[tag] = v; } });
    const items = (item: Component) => () => options.value.map((o) => h(item, { key: o.value, value: o.value }, () => o.label));
    return () => h('form', { id: 'form' }, [
      h(Select, model('pm-select'), () => options.value.map((o) => h('option', { key: o.value, value: o.value }, o.label))),
      h(RadioGroup, model('pm-radio-group'), items(Radio)),
      h(CheckboxGroup, model('pm-checkbox-group'), items(Choice)),
      h(Segmented, model('pm-segmented'), items(Segment)),
      h(ToggleGroup, model('pm-toggle-group'), items(Toggle)),
      h(Transfer, { ...model('pm-transfer'), options: options.value }),
      h(Cascader, { ...model('pm-cascader'), options: options.value }),
      h(TreeSelect, { ...model('pm-tree-select'), options: options.value }),
      h(Combobox, { ...model('pm-combobox'), options: options.value }),
      h('output', { id: 'out' }, JSON.stringify(values.value)),
    ]);
  },
});

createApp(App).mount('#root');
