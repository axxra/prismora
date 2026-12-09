/**
 * The page being shown and the one being opened, for islands: `page.url` and `navigating.to`, as the site read
 * them from SvelteKit before. In the browser the address follows client navigations; while the server renders, the
 * root layout puts the page's address in the render's scope (`setServerUrl`), so islands render for that page.
 */
import { currentScope, onMount, signal } from 'fyrqo'
import { afterNavigate as onAfter, beforeNavigate as onBefore, navigate, navigation } from 'fyrqo/navigation'

const URL_KEY = Symbol.for('prismora.site.url')
const browser = typeof document !== 'undefined'
const current = signal<URL>(browser ? new URL(location.href) : new URL('https://www.prismora.design/'))

if (browser) {
  onAfter(() => {
    current.value = new URL(location.href)
  })
  addEventListener('popstate', () => {
    current.value = new URL(location.href)
  })
}

/** Called by the root layout while the server renders a page. */
export function setServerUrl(url: URL): void {
  currentScope()?.data.set(URL_KEY, url)
}

export const page = {
  get url(): URL {
    if (!browser) return (currentScope()?.data.get(URL_KEY) as URL | undefined) ?? current.peek()
    return current.value
  },
}

/** The page being opened while the next one loads, or null. */
export const navigating = {
  get to(): { url: URL } | null {
    const to = navigation.to.value
    return to ? { url: to } : null
  },
}

/** A client navigation to `href`. */
export const goto = (href: string): Promise<void> => navigate(href)

/** Changes the address without a navigation, keeping the router's history state. */
export function replaceState(url: string): void {
  history.replaceState(history.state, '', url)
  current.value = new URL(location.href)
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
