import { html, unsafeStatic } from 'lit/static-html.js';
import { CATALOG } from '@prismora/elements/catalog';

// Only the repository's own static markup goes through unsafeStatic. Real application
// values use normal Lit expressions, as in the escaping test in verify.mts.
export const samples = [
  html`<pm-button data-pm-client>Browser</pm-button>
    <pm-button-group><pm-button>First</pm-button><pm-button>Last</pm-button></pm-button-group>
    <pm-switch>Off</pm-switch><pm-checkbox checked>On</pm-checkbox>
    <pm-number-input label="Count" value="12"></pm-number-input>
    <pm-input label="Search" value="Example"><span slot="start">Find</span></pm-input>
    <pm-card heading="Title">Body<span slot="footer">Footer</span></pm-card>
    <pm-result heading="Done"><pm-button>Continue</pm-button></pm-result>`,
  ...CATALOG.map(({ demo }) => html`${unsafeStatic(demo)}`),
];
