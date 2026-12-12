import { computed, For, Show } from 'fyrqo'
import { each, state, tick, watch } from '#lib/reactive.ts'
import { chrome, fitted, pathOf, shownPath } from '#lib/chrome.ts'
import { CHANGELOG, releases, shownRelease, type Release } from '#lib/changelog-view.ts'
import { docsView } from '#lib/docs-view.ts'
import { page } from '#lib/app-state.ts'
import { DOC_NAV } from '#lib/docs.ts'
import { SideMenu, revealRow } from '#lib/components/SideMenu.tsx'
import { sheetOpen } from '#lib/components/PanelSheet.tsx'
import { icon } from '@prismora/icons'
import { arrowRight, chevronRight } from '#lib/site-icons.ts'
import { Raw } from '#lib/components/Raw.tsx'

const NO_RELEASES: Release[] = []
type Group = (typeof DOC_NAV)[number]
type Item = Group['items'][number]

/**
 * The docs menu (an island beside the page, or a drawer on narrow screens): the docs pages by group with a search,
 * the current page marked, and on the changelog its releases.
 *
 * It takes no props and its rows are built once (`<For>`), so it is the same island with the same elements on every
 * docs page: a navigation changes what the rows are marked with (`aria-current`, `aria-expanded`, `hidden` for the
 * search) and the lists nested under the changelog, and nothing else. The menu keeps its scroll position and the
 * focus stays on the link that was followed. Whatever changes is read in an attribute or a child of a row, never in
 * the function that builds the row.
 */
export function DocsMenu() {
  'use island';
  const fit = fitted();

  /** The docs menu's search: pages whose title (or group) has the words typed. The others are hidden, not removed. */
  const query = state('');
  const words = computed(() => query.value.trim().toLowerCase().split(/\s+/).filter(Boolean));
  const matches = (g: Group, it: Item) => words.value.every((w) => `${g.group} ${it.label}`.toLowerCase().includes(w));
  const none = computed(() => !DOC_NAV.some((g) => g.items.some((it) => matches(g, it))));
  /** The page the menu marks: the one being opened as soon as its link is chosen. */
  const path = computed(() => shownPath());
  const onChangelog = computed(() => pathOf(page.url) === CHANGELOG);
  const list = computed(() => (onChangelog.value ? releases() : NO_RELEASES));
  /** The changelog's releases unfold once its page is loaded, and fold as soon as another page is chosen. */
  const open = computed(() => path.value === CHANGELOG && list.value.length > 0);
  /** The release open on the changelog page (the newest until one is chosen). */
  const release = shownRelease(() => list.value);

  // Beside the page, the menu scrolls on its own: bring the deepest row that is marked (the page, on the changelog
  // the release shown, under 80rem the area being read) into its view. The menu only, never the page; and not at
  // all when the row already shows, so a link that was in view stays where the pointer is.
  const reveal = (mark?: string, inDrawer = false) => {
    if (!chrome.sidebar && !(inDrawer && sheetOpen('doc-menu-sheet'))) return;
    // Once the lists nested under the changelog have been drawn for this state.
    void tick().then(() => { const nav = document.getElementById('doc-menu'); if (nav) revealRow(nav, mark); });
  };
  watch(() => { void path.value; void release.value?.id; void fit.toc; reveal(); });
  // The search hid the current page's row (its own words, or a link followed to a page it hides): when the row shows
  // again, it is brought into view, beside the page or in the open drawer. Only then: while the reader types, the
  // menu stays where it is, and the page and the focus (in the search) are not touched.
  const currentHidden = computed(() => DOC_NAV.every((g) => g.items.every((it) => it.href !== path.value || !matches(g, it))))
  let hidden = false
  // The rows' `hidden` attributes are written after this runs: the row is measured in the next frame, once it shows.
  watch(() => { const now = currentHidden.value; if (hidden && !now) requestAnimationFrame(() => reveal(undefined, true)); hidden = now; });
  // The area being read changes as the page is scrolled: its row is followed where the menu lists areas. On a
  // page without them the menu is left where the reader scrolled it.
  watch(() => { void docsView.active; reveal('location'); });
  const chevron = () => (<><Raw html={icon(chevronRight, { class: 'pm-nav-chevron' })} /></>)
  const sections = (areas: { id: string; text: string }[]) => (<div class="pm-nav-children" data-guide role="list" aria-label="On this page">{each(areas, (h) => (<div class="pm-nav-item" role="listitem"><a class="pm-nav-link" href={`#${h.id}`} aria-current={docsView.active === h.id ? 'location' : undefined} style="--_depth: 0"><span class="pm-nav-label">{h.text}</span></a></div>))}</div>)
  /** The changelog nests its releases, and under the one shown (below 80rem, where On this page has no column) its areas. */
  const releaseRows = () => (<div class="pm-nav-children" data-guide role="list" aria-label="Releases"><For each={list.value}>{(r) => (<div class="pm-nav-item" role="listitem"><a class="pm-nav-link" href={`#${r.id}`} aria-current={release.value?.id === r.id ? 'true' : undefined} aria-expanded={r.sections.length && !fit.toc ? release.value?.id === r.id : undefined}><span class="pm-nav-label">{r.version}</span>{(r.date) ? (<span class="pm-nav-end pm-text-xs pm-muted">{r.date}</span>) : null}<Show when={!fit.toc}><span class="site-chev-slot" style={{ "visibility": r.sections.length ? undefined : 'hidden' }}>{chevron()}</span></Show></a>
<Show when={release.value?.id === r.id && !fit.toc}>{sections(r.sections)}</Show></div>)}</For></div>)
  const row = (g: Group, it: Item) => { const nests = it.href === CHANGELOG; return (<div class="pm-nav-item" role="listitem" hidden={!matches(g, it)}><a class="pm-nav-link" href={it.href} aria-current={path.value === it.href ? 'page' : undefined} aria-expanded={nests ? open.value : undefined}><span class="pm-nav-label">{it.label}</span>{(nests) ? chevron() : null}</a>
{(nests) ? (<Show when={open.value}>{releaseRows()}</Show>) : null}</div>) }
  return (
    <SideMenu id="doc-menu" label="Documentation" heading="Documentation" button="Docs menu" head={() => (<><label class="pm-visually-hidden" for="doc-search">Search the docs</label>{' '}
<input class="pm-input site-doc-search" id="doc-search" data-size="sm" type="search" placeholder="Search docs…" autocomplete="off" value={query.value} onInput={(e: Event) => (query.value = (e.currentTarget as HTMLInputElement).value)} /></>)} foot={() => (<><a class="pm-button" href="/components" data-variant="soft" data-tone="neutral" data-size="sm">Components</a>{' '}
<a class="pm-button" href="/docs" data-variant="soft" data-size="sm">Get started{' '}<Raw html={icon(arrowRight)} /></a></>)}>
<For each={DOC_NAV}>{(g, i) => (<div class="pm-nav-group" data-labelled hidden={!g.items.some((it) => matches(g, it))}><h2 class="pm-nav-heading" id={`doc-group-${i}`}>{g.group}</h2>
<div role="list" aria-labelledby={`doc-group-${i}`}><For each={g.items}>{(it) => row(g, it)}</For></div></div>)}</For>
{(none.value) ? (<><p class="pm-text-sm pm-muted site-doc-none">No page matches.{' '}<button class="pm-button" type="button" data-variant="link" onClick={() => (query.value = '')}>Clear the search</button>{' '}or try the site search (Ctrl K).</p></>) : null}
</SideMenu>
  )
}
