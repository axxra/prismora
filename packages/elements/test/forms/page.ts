/**
 * What the form page of every framework offers tests/wrappers.test.ts. Each page has a form `record`, whose fields are
 * given a record and report to nobody, and a form `state`, whose fields share their value with the app's state. Those
 * of Vue and Svelte also have a form `free`, whose fields are given no value.
 */
import { wrongBooleans } from './booleans';
import { forms, type Values } from './controls';

export interface App {
  /** Every element is rendered once for each boolean prop it has, with this value. */
  booleans: (value: boolean) => void;
  /** The form `record` gets another record: one that was saved, or the next one. */
  give: (record: Values) => void;
  /** The app's state behind the form `state`, and how the app changes it. */
  state: () => Values;
  change: (values: Values) => void;
  /** Another prop of the fields in the form `free`, in Svelte those of `record` too: `readonly`. */
  lock: (locked: boolean) => void;
}
declare global {
  interface Window { app: App; wrongBooleans: typeof wrongBooleans }
}
export const offer = (app: App): void => { Object.assign(window, { app, forms, wrongBooleans }); };
