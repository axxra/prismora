/**
 * The page being shown and the one being opened, for islands: `page.url` and `navigating.to`, as the site read
 * them from SvelteKit before. In the browser the address follows client navigations; while the server renders, the
 * root layout puts the page's address in the render's scope (`setServerUrl`), so islands render for that page.
 */
import { isRecord } from '@prismora/elements/utils/validate'
import { currentScope, onMount, signal } from 'fyrqo'
import { SITE_URL } from '@prismora/elements/version'
import { afterNavigate as onAfter, beforeNavigate as onBefore, navigate, navigation } from 'fyrqo/navigation'

const URL_KEY = Symbol.for('prismora.site.url')
const browser = typeof document !== 'undefined'
const current = signal<URL>(browser ? new URL(location.href) : new URL(`${SITE_URL}/`))

/** Takes the address bar's address as the page's (after a navigation, Back or Forward, or a change of #hash). */
export function syncUrl(): void {
  if (current.peek().href !== location.href) current.value = new URL(location.href)
}

if (browser) {
  onAfter(syncUrl)
  addEventListener('popstate', syncUrl)
  // A link to a place on the same page: not every browser tells of it with `popstate` too.
  addEventListener('hashchange', syncUrl)
}

/** Called by the root layout while the server renders a page. */
export function setServerUrl(url: URL): void {
  currentScope()?.data.set(URL_KEY, url)
}

export const page = {
  /**
   * In the browser never older than the address bar: Fyrqo's router changes the address, puts the new page in and
   * only then tells of it (`afterNavigate`), and an island of the new page can start in between (it does under a
   * view transition). It must draw for the page it is on, or its first render is not the markup the server sent.
   */
  get url(): URL {
    if (!browser) {
      const url = currentScope()?.data.get(URL_KEY)
      return url instanceof URL ? url : current.peek()
    }
    const url = current.value
    return url.href === location.href ? url : new URL(location.href)
  },
}

/** A path as the navs compare it: without the slash a folder's address ends with. */
export const pathOf = (url: URL): string => url.pathname.replace(/(.)\/$/, '$1')

/**
 * Whether the address is that of the page at `path`. It is another page's once the reader pressed Back or Forward: the
 * page they leave is still there until the other one has loaded, and it can even start in that time.
 */
export const isOpen = (path: string): boolean => pathOf(new URL(location.href)) === path

/** The page being opened while the next one loads, or null. */
export const navigating = {
  get to(): { url: URL } | null {
    const to = navigation.to.value
    return to ? { url: to } : null
  },
}

/** A client navigation to `href`. */
export const goto = (href: string): Promise<void> => navigate(href)

/** A change of the history. Browsers refuse more than some hundred in ten seconds, and most of them with an error. */
function tryHistory(change: () => void): void {
  try {
    change()
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'SecurityError')) throw error
  }
}

let again: ReturnType<typeof setTimeout> | undefined

/**
 * Changes the address without a navigation, keeping the router's history state. One that the browser refuses is tried
 * again until it takes it, another one was asked for or the reader is on another page.
 */
export function replaceState(url: string): void {
  clearTimeout(again)
  const { pathname } = location
  const asked = new URL(url, location.href).href
  tryHistory(() => history.replaceState(history.state, '', asked))
  if (location.href === asked) return syncUrl()
  again = setTimeout(() => {
    if (location.pathname === pathname) replaceState(asked)
  }, 1000)
}

/** Keeps what the page at `path` shows in the query of its address, without a navigation. */
export function writeQuery(path: string, query: URLSearchParams): void {
  const next = `${location.pathname}${query.size ? `?${query}` : ''}${location.hash}`
  if (isOpen(path) && next !== `${location.pathname}${location.search}${location.hash}`) replaceState(next)
}

/*
 * What Fyrqo's router keeps in the state of a history entry, read and written here and nowhere else in the site
 * (the names are the router's own, not part of its documented API; tests/site.test.ts, "docs navigation", fails
 * when one of them changes): `fyrqoScroll`, where the reader was in the entry (kept as the scrolling rests, and
 * before the router leaves the entry); `fyrqoIndex`, the entry's place in history; `fyrqoLayer`, an open overlay's
 * own entry.
 */
const entryState = (): Record<string, unknown> => {
  const state: unknown = history.state
  return typeof state === 'object' && state !== null ? { ...state } : {}
}

/** Where the reader was in a history entry, from its state (a `popstate` event's, or `history.state`), if it says. */
export function savedPlace(state: unknown): number | undefined {
  if (typeof state !== 'object' || state === null || !('fyrqoScroll' in state)) return undefined
  const at: unknown = state.fyrqoScroll
  if (!Array.isArray(at)) return undefined
  const top: unknown = at[1]
  return typeof top === 'number' ? top : undefined
}

/**
 * The entry on top keeps where the reader is now. The router does this as the scrolling rests and before it leaves
 * for another page; a link to a #hash of the same page is the browser's own, and leaves at once.
 */
export function keepPlace(): void {
  tryHistory(() => history.replaceState({ ...entryState(), fyrqoScroll: [scrollX, scrollY] }, ''))
}

/**
 * A new history entry for another state of this page (the changelog's release picker), without a navigation or a
 * scroll: the entry being left keeps the reader's place, and the new one is marked as the router marks its own.
 */
export function pushEntry(url: string): void {
  keepPlace()
  const { fyrqoIndex } = entryState()
  const entry = { fyrqo: 1, ...(typeof fyrqoIndex === 'number' ? { fyrqoIndex: fyrqoIndex + 1 } : {}) }
  tryHistory(() => history.pushState(entry, '', url))
  syncUrl()
}

/**
 * The last client navigation that started, if any did in this document, and for Back or Forward where the reader was
 * in the entry it goes to. That place is read as the navigation starts (the router has just moved to the entry): the
 * router then puts the reader there in the server's markup, which can be shorter than the page the place was kept in
 * (the changelog shows its newest release until it has started), and as that scrolling rests it keeps the place the
 * browser could give in the entry, over the one the entry had.
 */
let started: { by: 'pop' | 'link'; place: number | undefined } | undefined
if (browser) {
  document.addEventListener('fyrqo:navigate-start', (e) => {
    const pop = e instanceof CustomEvent && isRecord(e.detail) && e.detail.type === 'pop'
    started = pop ? { by: 'pop', place: savedPlace(history.state) } : { by: 'link', place: undefined }
  })
}

/**
 * How the page on screen was reached, for an island as it starts: `load` (the document was loaded, or loaded again),
 * `pop` (Back or Forward from another page) or `link` (any other client navigation).
 */
export const arrivedBy = (): 'load' | 'pop' | 'link' => started?.by ?? 'load'

/**
 * Where the reader was in the history entry the page on screen was reached by, for an island as it starts: after Back
 * or Forward, as the entry said when the navigation started (not `history.state` by then, see `started`); after a
 * load, as the entry says; after a link, nowhere (a new entry).
 */
export const arrivedAt = (): number | undefined => (started ? started.place : savedPlace(history.state))

/**
 * A click on a link to a place on this page (`#id`, same path and query): the place's id. Undefined for any other
 * click: another page, a new tab or window, a download, a click something has already handled.
 */
export function placeChosen(e: MouseEvent): string | undefined {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return undefined
  const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null
  if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return undefined
  const url = new URL(a.href, location.href)
  if (url.origin !== location.origin || url.pathname !== location.pathname || url.search !== location.search) return undefined
  return hashId(url) || undefined
}

/** Whether the history entry on top belongs to an open overlay (see `overlayLeft`). */
export function onOverlayEntry(): boolean {
  return !!entryState().fyrqoLayer
}

/**
 * Resolves once the history entry on top is not an open overlay's own. Fyrqo's router gives an open menu, dialog or
 * drawer a history entry (so Back closes it) and steps back over that entry when the overlay is closed another way;
 * the step arrives a moment after the close. A navigation started in that moment takes the entry for its own and the
 * step, arriving late, walks back out of the page that was just chosen. So what was chosen inside an overlay is
 * followed after this: close the overlay, wait, then navigate. Resolves at once when no overlay has an entry, and
 * after a second in any case (an overlay that never steps back must not hold the reader).
 */
export function overlayLeft(): Promise<void> {
  if (!onOverlayEntry()) return Promise.resolve()
  return new Promise((done) => {
    const end = () => {
      removeEventListener('popstate', arrived)
      clearTimeout(limit)
      done()
    }
    const arrived = () => {
      if (!onOverlayEntry()) end()
    }
    const limit = setTimeout(end, 1000)
    addEventListener('popstate', arrived)
  })
}

/** The id a #hash names (of a URL, or of the address bar), decoded; as written where it is not well-formed. */
export function hashId(url: { hash: string }): string {
  const hash = url.hash.slice(1)
  try {
    return decodeURIComponent(hash)
  } catch {
    return hash
  }
}

/**
 * Goes to a place on this page as a link to it does: the address gets the #hash (one history entry) and the browser
 * scrolls there. A place that is the address already is scrolled to again.
 */
export function openHash(id: string): void {
  if (hashId(location) === id) document.getElementById(id)?.scrollIntoView({ behavior: 'instant' })
  else location.hash = id
}

/** What `afterNavigate` callbacks are told, as SvelteKit told them: `enter` is the island's first render. */
export interface AfterNavigate {
  type: 'enter' | 'link' | 'form' | 'pop' | 'code' | 'goto';
  /** Always false: the site changes the address without a navigation through `replaceState`, which runs no hooks. */
  shallow: false;
  from: { url: URL } | null;
  to: { url: URL } | null;
}

/** Runs once the island is on the page, and after every client navigation (removed with the island). */
export function afterNavigate(fn: (nav: AfterNavigate) => void): void {
  onMount(() => {
    fn({ type: 'enter', shallow: false, from: null, to: { url: new URL(location.href) } });
    return onAfter((nav) => fn({ type: nav.type, shallow: false, from: { url: nav.from }, to: { url: nav.to } }));
  });
}

export { onBefore as beforeNavigate }
