import '@lit-labs/ssr-client/lit-element-hydrate-support.js';
import { hydrate } from '@lit-labs/ssr-client';
import { samples } from './samples.mts';

// Nested elements wait until their parent template supplies its properties. Hydrate that
// template before native light DOM components can reparent its children.
for (const [i, template] of samples.entries()) {
  const container = document.getElementById(`sample-${i}`);
  if (!container) throw new Error(`Missing sample ${i}`);
  hydrate(template, container);
}
await import('@prismora/elements/define');
document.documentElement.dataset['ready'] = '';
