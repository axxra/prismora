import { LitElementRenderer, render } from '@lit-labs/ssr';
import { collectResult } from '@lit-labs/ssr/lib/render-result.js';
import type { TemplateResult } from 'lit';
import { shadowRenderer } from '@prismora/elements/ssr';
import '@prismora/elements/alert';
import '@prismora/elements/button';
import '@prismora/elements/progress';

/** Render a trusted Lit template. Pass application text through Lit's escaped bindings, and the nonce of the response's policy. */
export function renderFragment(template: TemplateResult, nonce?: string): Promise<string> {
  const renderer = shadowRenderer(LitElementRenderer, ['pm-alert', 'pm-button', 'pm-progress'], { nonce });
  return collectResult(render(template, { elementRenderers: [renderer] }));
}
