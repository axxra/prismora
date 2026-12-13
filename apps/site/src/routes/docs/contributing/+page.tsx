import { Code } from '#lib/components/Code.tsx'
import { Raw } from '#lib/components/Raw.tsx'
import { ScrollRegion } from '#lib/components/ScrollRegion.tsx'
import { markdownPage } from '#lib/server/markdown.ts'

// CONTRIBUTING.md itself, read at build time: the page and the file cannot say different things.
export const loader = () => ({ blocks: markdownPage('/docs/contributing') })

export default function ContributingPage(props: { data: ReturnType<typeof loader> }) {
  return (
    <>{props.data.blocks.map((b) => (b.kind === 'code' ? <Code code={b.code} lang={b.lang} /> : b.kind === 'table' ? <ScrollRegion label={b.label}><Raw html={b.html} /></ScrollRegion> : <Raw html={b.html} />))}</>
  )
}
