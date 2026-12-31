// The fonts of the default pairing. Every other pairing is offered in Display settings: their fonts are a stylesheet
// of their own (#lib/other-fonts), which no page waits for unless it draws with them. Prismora's own stylesheet is
// linked as it ships (src/hooks.ts).
import '@prismora/fonts/pairing-inter.css'
import '../site.css'
import type { LayoutProps, RequestContext } from 'fyrqo'
import { setServerUrl } from '#lib/app-state.ts'
import { BrandIcon } from '#lib/components/BrandIcon.tsx'
import { SiteChrome } from '#lib/components/SiteChrome.tsx'
import { NavLoading } from '#lib/components/NavLoading.tsx'
import { VersionMenu } from '#lib/components/VersionMenu.tsx'
import { SITE, absolute, fullTitle, ogImage, type PageMeta } from '#lib/seo-page.ts'
import { DOCS, metaFor } from '#lib/seo.ts'
import { isArchiveBuild, versionList } from '#lib/versions.ts'
import { VERSION } from '@prismora/elements/version'
import '#lib/server/icon-copies.ts'

export const prerender = true

/** Previews (/examples/<id>/preview, /components/<tag>/preview) render alone, without the site chrome, inside a frame or full screen. */
const isBare = (path: string) => /^\/(examples|components)\/[^/]+\/preview\/?$/.test(path)

export const loader = ({ url }: RequestContext) => {
  const meta = metaFor(url.pathname)
  // A build from a release-line branch is the frozen site of an earlier version: it says so on every page, and stays
  // out of search results (its canonical address is the latest site).
  const archive = isArchiveBuild(process.env)
  return { archive, bare: isBare(url.pathname), meta: meta && archive ? { ...meta, noindex: true } : meta }
}

/** Search and social metadata for one page (the structured data is written by src/hooks.ts). */
export const head = ({ data }: { data: ReturnType<typeof loader> }) => {
  const meta: PageMeta | undefined = data.meta
  if (!meta) return {}
  const url = absolute(meta.canonical ?? meta.path)
  const image = ogImage(meta.path)
  const alt = `${meta.heading ?? meta.title}: ${meta.section}`
  const website = meta.kind === 'home' || meta.kind === 'components' || meta.kind === 'examples' || meta.kind === 'generator'
  return {
    title: fullTitle(meta),
    description: meta.description,
    links: [{ rel: 'canonical', href: url }, ...(meta.path in DOCS ? [{ rel: 'alternate', type: 'text/markdown', href: absolute(`${meta.path}.md`) }] : [])],
    meta: [
      { name: 'robots', content: meta.noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1' },
      { property: 'og:site_name', content: SITE.name },
      { property: 'og:type', content: website ? 'website' : 'article' },
      { property: 'og:locale', content: SITE.locale },
      { property: 'og:url', content: url },
      { property: 'og:title', content: meta.title },
      { property: 'og:description', content: meta.description },
      { property: 'og:image', content: image },
      { property: 'og:image:type', content: 'image/png' },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:image:alt', content: alt },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: meta.title },
      { name: 'twitter:description', content: meta.description },
      { name: 'twitter:image', content: image },
      { name: 'twitter:image:alt', content: alt },
    ],
  }
}

const FOOTER = [
  { title: 'Product', links: [{ href: '/components', label: 'Components' }, { href: '/examples', label: 'Templates' }, { href: '/generator', label: 'Theme generator' }, { href: '/docs/icons', label: 'Icons' }] },
  { title: 'Learn', links: [{ href: '/docs', label: 'Getting started' }, { href: '/docs/frameworks', label: 'Frameworks' }, { href: '/docs/theming#stylesheets', label: 'Stylesheets & themes' }, { href: '/docs/mobile', label: 'Mobile' }, { href: '/docs/localization', label: 'Component languages' }, { href: '/docs/cli', label: 'CLI & diagnostics' }, { href: '/docs/troubleshooting', label: 'Troubleshooting' }, { href: '/docs/ai', label: 'AI & MCP' }] },
  { title: 'Project', links: [{ href: SITE.repo, label: 'GitHub' }, { href: `${SITE.repo}/discussions`, label: 'Discussions' }, { href: `${SITE.repo}/issues/new/choose`, label: 'Report an issue' }, { href: '/docs/changelog', label: 'Changelog' }, { href: '/docs/contributing', label: 'Contributing' }, { href: '/brand', label: 'Brand' }, { href: '/llms.txt', label: 'llms.txt' }, { href: 'https://www.fyrqo.com', label: 'Fyrqo, our web framework' }] },
];

export default function RootLayout(props: LayoutProps<ReturnType<typeof loader>>) {
  // Islands render for this page while the server renders it.
  setServerUrl(props.url)
  if (props.data.bare) {
    return (
      <>
        <SiteChrome archive={props.data.archive} bare client:load />
        {props.children}
      </>
    )
  }
  return (
    <>
      <a class="site-skip pm-button pm-visually-hidden" href="#main">Skip to content</a>
      {/* The menu of versions is an island of its own: phones don't show it, and a frozen site draws it in the header,
          since its list can change. */}
      <SiteChrome archive={props.data.archive} bare={false} client:load>
        {props.data.archive ? null : <VersionMenu list={versionList(VERSION)} current={VERSION} client:interaction />}
      </SiteChrome>
      <main id="main">{props.children}</main>
      <NavLoading />
      <footer class="site-footer">
        <div class="pm-container site-foot">
          <div class="site-foot-brand">
            <a class="pm-brand" href="/" aria-label="Prismora home"><BrandIcon id="brand-footer" size={26} /><span class="pm-brand-name">prismora</span></a>
            <p class="pm-muted pm-text-sm">One seed, every theme. An open-source design system for every framework. This site is built with it.</p>
            <p class="pm-text-sm"><a href="/docs/changelog">Version {VERSION}</a> <span class="pm-muted">·</span> <a href="/docs/versioning#docs">Other versions</a> <span class="pm-muted">· MIT licence</span></p>
          </div>
          {FOOTER.map((col) => (
            <nav aria-label={col.title}>
              <h2>{col.title}</h2>
              {col.links.map((l) => <a href={l.href} rel={l.href.startsWith('http') ? 'noopener' : undefined}>{l.label}</a>)}
            </nav>
          ))}
        </div>
      </footer>
    </>
  )
}
