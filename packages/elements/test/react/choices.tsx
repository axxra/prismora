/** An app that holds the value of every control with a list of options (see ../bound-choices.ts). */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Cascader, CheckboxGroup, Choice, Combobox, Radio, RadioGroup, Segment, Segmented, Select, Toggle, ToggleGroup, Transfer, TreeSelect } from '../../src/react';
import { BOUND, type Bound, LIST } from '../bound-choices';

function App() {
  const [values, set] = useState(BOUND);
  const [options, offer] = useState(LIST);
  window.__offer = offer;
  const bind = (tag: Bound) => ({
    name: tag, label: tag, value: values[tag],
    onPmChange: (e: CustomEvent<{ value: string }>) => set((now) => ({ ...now, [tag]: e.detail.value })),
  });
  return (
    <form id="form">
      <Select {...bind('pm-select')}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>
      <RadioGroup {...bind('pm-radio-group')}>{options.map((o) => <Radio key={o.value} value={o.value}>{o.label}</Radio>)}</RadioGroup>
      <CheckboxGroup {...bind('pm-checkbox-group')}>{options.map((o) => <Choice key={o.value} value={o.value}>{o.label}</Choice>)}</CheckboxGroup>
      <Segmented {...bind('pm-segmented')}>{options.map((o) => <Segment key={o.value} value={o.value}>{o.label}</Segment>)}</Segmented>
      <ToggleGroup {...bind('pm-toggle-group')}>{options.map((o) => <Toggle key={o.value} value={o.value}>{o.label}</Toggle>)}</ToggleGroup>
      <Transfer {...bind('pm-transfer')} options={options} />
      <Cascader {...bind('pm-cascader')} options={options} />
      <TreeSelect {...bind('pm-tree-select')} options={options} />
      <Combobox {...bind('pm-combobox')} options={options} />
      <output id="out">{JSON.stringify(values)}</output>
    </form>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
