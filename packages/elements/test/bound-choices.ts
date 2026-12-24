/**
 * What the app of tests/wrappers.test.ts holds: a value for every control with a list of options, and the list. The app
 * is written three times, as people write it in each framework: react/choices.tsx, vue/choices.ts and
 * svelte/Choices.svelte. `window.__offer` gives all its controls another list.
 */
export const BOUND = {
  'pm-select': 'b', 'pm-radio-group': 'b', 'pm-checkbox-group': 'b', 'pm-segmented': 'b', 'pm-toggle-group': 'b',
  'pm-transfer': 'b', 'pm-cascader': 'b', 'pm-tree-select': 'b', 'pm-combobox': 'b',
};
export type Bound = keyof typeof BOUND;
export interface Item { value: string; label: string }
export const LIST: Item[] = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }, { value: 'c', label: 'Gamma' }];

declare global { interface Window { __offer: (list: Item[]) => void } }
