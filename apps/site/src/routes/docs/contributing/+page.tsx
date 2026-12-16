import { Code } from '#lib/components/Code.tsx'
import { Raw } from '#lib/components/Raw.tsx'
import { markdownPage } from '#lib/server/markdown.ts'

// CONTRIBUTING.md itself, read at build time: the page and the file cannot say different things. A table is a region
// that scrolls on a phone, in the tab order from the first paint so a keyboard can scroll it (no island to wait for).
export const loader = () => ({ blocks: markdownPage('/docs/contributing') })

export default function ContributingPage(props: { data: ReturnType<typeof loader> }) {
  return (
    <>{props.data.blocks.map((b) => (b.kind === 'code' ? <Code code={b.code} lang={b.lang} /> : b.kind === 'table' ? <div class="pm-table-scroll" role="region" aria-label={b.label} tabindex={0}><Raw html={b.html} /></div> : <Raw html={b.html} />))}</>
  )
}
