import type { ErrorProps } from 'fyrqo'
import { PrismField } from '#lib/hero/PrismField.tsx'

/** The head of a page that shows an error. */
export const errorHead = ({ data }: { data: ErrorProps }) => ({
  title: `${data.status === 404 ? 'Page not found' : 'Something went wrong'} | Prismora`,
  meta: [{ name: 'robots', content: 'noindex' }],
})

/** A page that is not there, and one that failed. */
export function ErrorPage(props: Pick<ErrorProps, 'status' | 'message'>) {
  return (
    <>
      <PrismField band origin="center" />
      <div class="pm-container pm-stack pm-text-center oops s-root-error">
        <p class="pm-display pm-gradient-text" aria-hidden="true">{props.status}</p>
        <h1>{props.status === 404 ? "We can't find that page" : 'Something went wrong'}</h1>
        <p class="pm-muted pm-measure">{props.status === 404 ? 'It may have moved, or the link has a typo. These are good places to start:' : props.message || 'Please try again.'}</p>
        <div class="pm-cluster pm-justify-center">
          <a class="pm-button" href="/docs">Docs</a>
          <a class="pm-button" data-variant="soft" href="/components">Components</a>
          <a class="pm-button" data-variant="soft" href="/examples">Templates</a>
          <a class="pm-button" data-variant="ghost" href="/">Home</a>
        </div>
      </div>
    </>
  )
}
