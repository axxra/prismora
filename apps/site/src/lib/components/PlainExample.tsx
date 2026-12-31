import { snippetSheets } from '@prismora/elements/catalog'
import type { ApiComponent } from '@prismora/elements/manifest'
import { inlineMd } from '#lib/api.ts'
import { Code } from '#lib/components/Code.tsx'

type Props = NonNullable<ApiComponent['plainHtml']> & {
  tag: string
  /** The look that is chosen for the demo of the page. */
  stage: { 'data-theme': string | undefined; 'data-surface': string | undefined; 'data-mode': string | undefined }
}

/** The part as native HTML with classes: drawn, its code, and what only the element does. */
export function PlainExample(props: Props) {
  const sheets = snippetSheets(props.html)
  return (
    <><h2 id="without-javascript">Without JavaScript</h2>
<p class="pm-muted">Native HTML with Prismora's classes looks the same and works before, or without, any script. Only <code>&lt;{props.tag}&gt;</code> has{' '}<span innerHTML={inlineMd(props.adds)} />.</p>
<div class="site-demo-box pm-p-6" {...props.stage}><div class="site-demo-content" innerHTML={props.html} /></div>
<Code code={`<!-- With @prismora/elements/css, or the foundation and:\n${sheets.map((sheet) => `     ${sheet}`).join('\n')} -->\n${props.html}`} label="HTML" /></>
  )
}
