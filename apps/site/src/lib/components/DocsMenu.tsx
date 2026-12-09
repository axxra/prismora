import { computed } from 'fyrqo'
import { each, state, watch } from '#lib/reactive.ts'
import { chrome, shownPath } from '#lib/chrome.ts'
import { changelogView } from '#lib/changelog-view.ts'
import { docsView } from '#lib/docs-view.ts'
import { page } from '#lib/app-state.ts'
import { DOC_NAV } from '#lib/docs.ts'
import { SideMenu } from '#lib/components/SideMenu.tsx'
import { icon } from '@prismora/icons'
import { arrowRight, chevronRight } from '#lib/site-icons.ts'
import { Raw } from '#lib/components/Raw.tsx'

/** A release of the changelog, as the docs menu lists it (its areas nested under the one shown). */
export interface Release { id: string; version: string; date: string | undefined; sections: { id: string; text: string }[] }

/**
 * The docs menu (an island beside the page, or a drawer on narrow screens): the docs pages by group with a search,
 * the current page marked, and on the changelog its releases.
 */
export function DocsMenu(props: { releases: Release[] }) {
  'use island';
    

    /** The docs menu's search: pages whose title (or a section of the current one) has the words typed. */
    const query = state('');
    const words = computed(() => query.value.trim().toLowerCase().split(/\s+/).filter(Boolean));
    const matches = (text: string) => words.value.every((w) => text.toLowerCase().includes(w));
    const groups = computed(() => DOC_NAV.map((g) => ({ ...g, items: g.items.filter((it) => !words.value.length || matches(`${g.group} ${it.label}`)) })).filter((g) => g.items.length));
    const onChangelog = computed(() => page.url.pathname.replace(/\/$/, '') === '/docs/changelog');
    /** The release open on the changelog page (the newest until one is chosen). */
    const release = computed(() => onChangelog.value ? (props.releases.find((r) => r.id === changelogView.release) ?? props.releases[0]) : undefined);

    // Beside the page, the menu scrolls on its own: bring the current page into its view (the menu only, not the page).
    watch(() => {
      void page.url.pathname;
      const nav = document.getElementById('doc-menu');
      const item = nav?.querySelector<HTMLElement>('[aria-current="page"]');
      if (!nav || !item || !chrome.sidebar) return;
      const top = item.getBoundingClientRect().top - nav.getBoundingClientRect().top;
      if (top < 0 || top > nav.clientHeight - item.offsetHeight) nav.scrollTop += top - nav.clientHeight / 3;
    });
  const chevron = () => (<><Raw html={icon(chevronRight, { class: 'pm-nav-chevron' })} /></>)
  const sections = (list: { id: string; text: string; level: number }[]) => (<><div class="pm-nav-children" data-guide role="list" aria-label="On this page">{each(list, (h) => (<><div class="pm-nav-item" role="listitem"><a class="pm-nav-link" href={`#${h.id}`} aria-current={docsView.active === h.id ? 'location' : undefined} style={`--_depth: ${h.level - 2}`}><span class="pm-nav-label">{h.text}</span></a></div></>))}</div></>)
  return (
    <SideMenu id="doc-menu" label="Documentation" heading="Documentation" button="Docs menu" head={() => (<><label class="pm-visually-hidden" for="doc-search">Search the docs</label>{' '}
<input class="pm-input site-doc-search" id="doc-search" data-size="sm" type="search" placeholder="Search docs…" autocomplete="off" value={query.value} onInput={(e: Event) => (query.value = (e.currentTarget as HTMLInputElement).value)} /></>)} foot={() => (<><a class="pm-button" href="/components" data-variant="soft" data-tone="neutral" data-size="sm">Components</a>{' '}
<a class="pm-button" href="/docs" data-variant="soft" data-size="sm">Get started{' '}<Raw html={icon(arrowRight)} /></a></>)}>
{each(groups.value, (g, i) => (<><div class="pm-nav-group" data-labelled><h2 class="pm-nav-heading" id={`doc-group-${i}`}>{g.group}</h2>
<div role="list" aria-labelledby={`doc-group-${i}`}>{each(g.items, (it) => { const here = shownPath() === it.href; const open = /* its sections unfold once its page is loaded */ here && page.url.pathname.replace(/(.)\/$/, '$1') === it.href; const nests = it.href === '/docs/changelog'; return (<>{' '}
{' '}

<div class="pm-nav-item" role="listitem"><a class="pm-nav-link" href={it.href} aria-current={here ? 'page' : undefined} aria-expanded={nests ? open : undefined}><span class="pm-nav-label">{it.label}</span>{(nests) ? (<>{chevron()}</>) : null}</a>
{(open && it.href === '/docs/changelog') ? (<>{/* The changelog nests its releases, and under the one shown its areas. */}
<div class="pm-nav-children" data-guide role="list" aria-label="Releases">{each(props.releases, (r) => (<><div class="pm-nav-item" role="listitem"><a class="pm-nav-link" href={`#${r.id}`} aria-current={release.value?.id === r.id ? 'true' : undefined} aria-expanded={r.sections.length && !chrome.toc ? release.value?.id === r.id : undefined}><span class="pm-nav-label">{r.version}</span>{(r.date) ? (<><span class="pm-nav-end pm-text-xs pm-muted">{r.date}</span></>) : null}{(!chrome.toc) ? (<><span class="site-chev-slot" style={{ "visibility": r.sections.length ? undefined : 'hidden' }}>{chevron()}</span></>) : null}</a>
{(release.value?.id === r.id && !chrome.toc) ? (<>{sections(r.sections.map((x) => ({ id: x.id, text: x.text, level: 2 })))}</>) : null}</div></>))}</div></>) : null}</div></>) })}</div></div></>))}
{(!groups.value.length) ? (<><p class="pm-text-sm pm-muted site-doc-none">No page matches.{' '}<button class="pm-button" type="button" data-variant="link" onClick={() => (query.value = '')}>Clear the search</button>{' '}or try the site search (Ctrl K).</p></>) : null}
</SideMenu>
  )
}
