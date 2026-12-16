import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { LayoutProps, RequestContext } from 'fyrqo'
import { DOC_NAV } from '#lib/docs.ts'
import { pageHeadings } from '#lib/headings.ts'
import { releases } from '#lib/server/changelog.ts'
import { MARKDOWN_PAGES, markdownPage } from '#lib/server/markdown.ts'
import { PrismField } from '#lib/hero/PrismField.tsx'
import { DocsMenu } from '#lib/components/DocsMenu.tsx'
import { DocsToc } from '#lib/components/DocsToc.tsx'
import { Pager } from '#lib/components/Pager.tsx'
import { setServerUrl } from '#lib/app-state.ts'
import { setServerReleases } from '#lib/changelog-view.ts'

// The site's folder: builds run from it (the bundled server code is elsewhere).
const ROOT = process.cwd()
const RELEASES = releases(readFileSync(join(ROOT, '../../CHANGELOG.md'), 'utf8')).map(({ id, version, date, sections }) => ({ id, version, date, sections: sections.map(({ id, text }) => ({ id, text })) }))
const PAGES = DOC_NAV.flatMap((g) => g.items)

/**
 * On the server (the pages are prerendered): the source of the docs page is read here for its headings, and the
 * browser gets the list for one page, not the text of all of them.
 */
export const loader = ({ url }: RequestContext) => {
  const path = url.pathname.replace(/\/$/, '') || '/docs'
  const i = PAGES.findIndex((p) => p.href === path)
  let headings: ReturnType<typeof pageHeadings> = []
  try {
    // A page that is a file of the repository has the headings of that file.
    const markup = path in MARKDOWN_PAGES ? markdownPage(path).map((b) => (b.kind === 'html' ? b.html : '')).join('\n') : readFileSync(join(ROOT, 'src/routes', path, '+page.tsx'), 'utf8')
    headings = pageHeadings(markup)
  } catch {
    /* a docs path without a page of its own */
  }
  return {
    headings,
    prev: i > 0 ? PAGES[i - 1] : undefined,
    next: i >= 0 && i < PAGES.length - 1 ? PAGES[i + 1] : undefined,
    // Only the changelog lists its releases (in the menu and On this page).
    releases: path === '/docs/changelog' ? RELEASES : [],
  }
}

export default function DocsLayout(props: LayoutProps<ReturnType<typeof loader>>) {
  // Before anything inside renders: the root layout's own call comes after its children are built, too late for the sidebars.
  setServerUrl(props.url)
  setServerReleases(props.data.releases)
  return (
    <>
      <PrismField band intensity={0.5} pulses={false} />
      {/*
        The changelog's releases, once, for the docs menu and On this page (`releases()` in #lib/changelog-view.ts),
        and not in their props: the menu then has the same props on every docs page and stays the island it is.
      */}
      <div class="pm-container site-doc-shell" data-releases={props.data.releases.length ? JSON.stringify(props.data.releases) : undefined}>
        {/* At load, not when seen: on a phone the menu is hidden until this island puts its button in. */}
        <DocsMenu client:load />
        <div class="site-doc-main">
          <article class="site-prose">{props.children}</article>
          <Pager label="Docs pages" prev={props.data.prev} next={props.data.next} />
        </div>
        <DocsToc headings={props.data.headings} client:load />
      </div>
    </>
  )
}
