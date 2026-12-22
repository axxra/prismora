import { LitElementRenderer, render } from '@lit-labs/ssr';
import { collectResult } from '@lit-labs/ssr/lib/render-result.js';
import { type TemplateResult } from 'lit';
import { PmAlert } from '@prismora/elements/alert';
import { PmButton } from '@prismora/elements/button';
import { PmProgress } from '@prismora/elements/progress';

// Registration is process-wide. An unrelated route importing another element must not cause
// this route to instantiate it on the server. Unknown controls keep their light DOM.
const supported = new Set<typeof HTMLElement>([PmAlert, PmButton, PmProgress]);
class ShadowRenderer extends LitElementRenderer {
  static override matchesClass(ctor: typeof HTMLElement): boolean {
    return supported.has(ctor) && super.matchesClass(ctor);
  }
  constructor(tag: string) {
    super(tag);
    this.setAttribute('data-pm-ssr', '');
  }
}

/** Render a trusted Lit template. Pass application text through Lit's escaped bindings. */
export function renderFragment(template: TemplateResult): Promise<string> {
  return collectResult(render(template, { elementRenderers: [ShadowRenderer] }));
}
