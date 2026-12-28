import { isRecord } from '@prismora/elements/utils/validate';
import { computed, currentScope, type ReadonlySignal, signal } from 'fyrqo';
import { hashId, page, pathOf } from '#lib/app-state.ts';
import { deep } from '#lib/reactive.ts';
import { afterNavigate as afterEveryNavigation } from 'fyrqo/navigation';

/** A release of the changelog, as the docs menu and On this page list it (its areas nested under the one shown). */
export interface Release { id: string; version: string; date: string | undefined; sections: { id: string; text: string }[] }

const browser = typeof document !== 'undefined';
const LIST_KEY = Symbol.for('prismora.site.releases');
const NONE: Release[] = [];
const isRelease = (v: unknown): v is Release => isRecord(v) && typeof v.id === 'string' && typeof v.version === 'string' && Array.isArray(v.sections);
const listOfReleases = (v: unknown): Release[] => (Array.isArray(v) ? v.filter(isRelease) : NONE);
/** Counts client navigations: the page that came in may be the changelog, with its list. */
const read = signal(0);
let parsed: { raw: string; list: Release[] } = { raw: '', list: NONE };
if (browser) afterEveryNavigation(() => { read.value++; });

/** Called by the docs layout while the server renders a page: the releases, on the changelog (none elsewhere). */
export function setServerReleases(list: Release[]): void {
  currentScope()?.data.set(LIST_KEY, list);
}

/**
 * The releases of the changelog, on the changelog page (none on another page). The docs layout writes them once into
 * the page (`data-releases`, see routes/docs/+layout.tsx) and not into the props of the docs menu: with the same
 * props on every docs page the menu is one island for the whole visit, kept by client navigation with its rows, its
 * scroll position and the focus, where a list in its props had it replaced on the way in and out of the changelog.
 */
export function releases(): Release[] {
  if (!browser) return listOfReleases(currentScope()?.data.get(LIST_KEY));
  void read.value;
  const raw = document.querySelector('[data-releases]')?.getAttribute('data-releases') ?? '';
  if (!raw) return NONE;
  // The same list for the same text: its rows in the menu are kept by identity.
  if (raw !== parsed.raw) parsed = { raw, list: listOfReleases(JSON.parse(raw)) };
  return parsed.list;
}

/**
 * A release the browser's find-in-page opened (`beforematch` on its section, which is hidden until found), and the
 * address at which it did: it shows instead of the address's own release until the address changes.
 */
export const changelogView = deep({ found: '', foundAt: '' });

/** The release a #hash belongs to: the release itself, or one of its areas (`v0-2-0-2026-12-04-fixes`). */
export const ownerOf = <T extends { id: string }>(list: readonly T[], hash: string): T | undefined => list.find((r) => hash === r.id || hash.startsWith(`${r.id}-`));

/**
 * The release the changelog shows, one at a time: what the address says (its #hash, a release or an area of one),
 * and without one the newest. A function of the address alone, so the page, the docs menu and On this page agree
 * whichever of them starts first, and Back and Forward show what each entry showed.
 */
export function shownOf<T extends { id: string }>(list: readonly T[]): T | undefined {
  const url = page.url;
  const found = changelogView.found && changelogView.foundAt === url.href ? list.find((r) => r.id === changelogView.found) : undefined;
  return found ?? ownerOf(list, hashId(url)) ?? list[0];
}

/** The changelog's address. */
export const CHANGELOG = '/docs/changelog';

/**
 * `shownOf` as a value for an island of the changelog: it follows the address while the address is the changelog's.
 * Back to another page changes the address first and brings the page later; until then what shows stays as it is,
 * and does not turn to the newest release on the way out.
 */
export function shownRelease<T extends { id: string }>(list: () => readonly T[]): ReadonlySignal<T | undefined> {
  return computed<T | undefined>((last) => {
    const all = list();
    return last && all.includes(last) && pathOf(page.url) !== CHANGELOG ? last : shownOf(all);
  });
}
