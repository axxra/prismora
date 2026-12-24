<!-- An app that holds the value of every control with a list of options (see ../bound-choices.ts). -->
<script lang="ts">
  import { Cascader, CheckboxGroup, Choice, Combobox, Radio, RadioGroup, Segment, Segmented, Select, Toggle, ToggleGroup, Transfer, TreeSelect } from '../../src/svelte';
  import { BOUND, LIST } from '../bound-choices';

  let values = $state({ ...BOUND });
  let options = $state(LIST);
  window.__offer = (list) => { options = list; };
</script>

<form id="form">
  <Select name="pm-select" label="Select" bind:value={values['pm-select']}>{#each options as o (o.value)}<option value={o.value}>{o.label}</option>{/each}</Select>
  <RadioGroup name="pm-radio-group" label="Radio" bind:value={values['pm-radio-group']}>{#each options as o (o.value)}<Radio value={o.value}>{o.label}</Radio>{/each}</RadioGroup>
  <CheckboxGroup name="pm-checkbox-group" label="Checkbox" bind:value={values['pm-checkbox-group']}>{#each options as o (o.value)}<Choice value={o.value}>{o.label}</Choice>{/each}</CheckboxGroup>
  <Segmented name="pm-segmented" label="Segmented" bind:value={values['pm-segmented']}>{#each options as o (o.value)}<Segment value={o.value}>{o.label}</Segment>{/each}</Segmented>
  <ToggleGroup name="pm-toggle-group" label="Toggle" bind:value={values['pm-toggle-group']}>{#each options as o (o.value)}<Toggle value={o.value}>{o.label}</Toggle>{/each}</ToggleGroup>
  <Transfer name="pm-transfer" label="Transfer" bind:value={values['pm-transfer']} {options} />
  <Cascader name="pm-cascader" label="Cascader" bind:value={values['pm-cascader']} {options} />
  <TreeSelect name="pm-tree-select" label="Tree" bind:value={values['pm-tree-select']} {options} />
  <Combobox name="pm-combobox" label="Combobox" bind:value={values['pm-combobox']} {options} />
  <output id="out">{JSON.stringify(values)}</output>
</form>
