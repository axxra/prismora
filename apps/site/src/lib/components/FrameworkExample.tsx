import type { Framework } from '@prismora/elements/catalog';
import { state, bindTo } from '#lib/reactive.ts';
import { Code } from './Code.tsx';
import { Segmented } from './Segmented.tsx';

const FW_LABEL: Record<Framework, string> = { html: 'HTML', react: 'React', vue: 'Vue', svelte: 'Svelte', solid: 'Solid', angular: 'Angular' };

// Only this example needs the code for each framework. Keep the catalogue and SVGs in the page HTML.
export function FrameworkExample(props: { frameworks: Framework[]; code: Record<Framework, string> }) {
  'use island';
  const fw = state<Framework>('react');
  const options = props.frameworks.map((value) => ({ value, label: FW_LABEL[value] }));
  return (
    <div class="pm-stack fw-copy">
      <Segmented value={bindTo(fw)} options={options} name="home-fw" label="Framework" />
      <Code code={props.code[fw.value]} label={`${FW_LABEL[fw.value]} example`} />
    </div>
  );
}
