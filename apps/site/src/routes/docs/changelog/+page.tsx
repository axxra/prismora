import './ChangelogPage.css'
import { computed } from 'fyrqo'
import { each, onMount, started } from '#lib/reactive.ts'
import { arrivedAt, arrivedBy, hashId, keepPlace, placeChosen, pushEntry, savedPlace, syncUrl } from '#lib/app-state.ts'
import { changelogView, shownRelease } from '#lib/changelog-view.ts'
import { Pager } from '#lib/components/Pager.tsx'
import { Raw } from '#lib/components/Raw.tsx'

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { releases } from '#lib/server/changelog.ts'

// Read at build time, from the site's folder (where builds run).
export const loader = () => ({ releases: releases(readFileSync(join(process.cwd(), '../../CHANGELOG.md'), 'utf8')) })

type PageData = ReturnType<typeof loader>

const browser = typeof document !== 'undefined'
/** Scrolls at once, whatever `scroll-behavior` the page has: these are places a link or Back goes to. */
const jump = (top: number) => scrollTo({ left: scrollX, top, behavior: 'instant' })

export default function ChangelogPage(props: { data: PageData }) {
  'use island';
  // One release at a time. The address says which (#v0-2-0-…, or an area of it); without one, the newest.
  // The others stay in the page, hidden until found, so find-in-page and the browser's search still reach them.
  const on = started();
  const ofAddress = shownRelease(() => props.data.releases);
  const newest = props.data.releases[0];
  if (!newest) throw new Error('CHANGELOG.md has no release');
  const shown = computed(() => ofAddress.value ?? newest);
  // The pager is not the same markup for every release (the newest has no "Newer"): the server's, for the newest,
  // until the page has started. The sections and the picker differ by attributes, which are written at once.
  const index = computed(() => (on() ? props.data.releases.indexOf(shown.value) : 0));
  /** The releases either side of the one shown, for the pager under it. */
  const newer = computed(() => index.value > 0 ? props.data.releases[index.value - 1] : undefined);
  const older = computed(() => index.value < props.data.releases.length - 1 ? props.data.releases[index.value + 1] : undefined);

  /** The element the address names (a release's heading or an area's), if it is on the page. */
  const named = () => { const id = hashId(location); return id ? document.getElementById(id) : null; };
  /** How far down the page an element is. */
  const down = (el: Element) => el.getBoundingClientRect().top + scrollY;
  // Where that element is before this render: the server's markup, with the release the browser opened for the #hash.
  const target = browser ? named() : null;
  const before = target ? down(target) : undefined;

  /*
   * Each way of choosing a release sends the reader to one place:
   * - a link (the docs menu, On this page, the pager, an address with a #hash): its heading, under the header, where
   *   the browser itself puts a link's target (`scroll-margin` in site.css);
   * - the picker: nowhere. The reader is at the picker and the release appears under it;
   * - Back and Forward: where the reader was in that entry (the router keeps it in the entry, see `savedPlace`).
   * The browser scrolls to a #hash with the release it left still on the page (the one it opens is hidden until
   * found, and is revealed beside it), and with the router's `history.scrollRestoration = 'manual'` it restores
   * nothing between the #hashes of one page. So the place is put right here, in the same turn as the address changes
   * (`popstate`: before the next paint in every browser, and in Chromium before its own scroll). Nothing is put off
   * to a later frame, and nothing scrolls the page heading to the top of the window as a second destination.
   */
  /** The #hash the page was last shown for. */
  let shownFor = '';
  onMount(() => {
    const here = location.pathname;
    shownFor = hashId(location);
    const place = (saved: number | undefined) => {
      if (saved !== undefined) jump(saved);
      else named()?.scrollIntoView({ behavior: 'instant' });
      return Math.round(scrollY);
    };
    /** Where the last move put the reader, for the `hashchange` that follows its `popstate`. */
    let settled: number | undefined;
    const moved = (e: PopStateEvent) => {
      // Back to another page: this one is on its way out.
      if (location.pathname !== here) return;
      // The release of the address is the one that shows from here on (the markup is updated before this returns).
      syncUrl();
      const hash = hashId(location);
      // An overlay's own entry was added or left (a menu or a drawer over the page): the page has not moved.
      if (hash === shownFor) return;
      shownFor = hash;
      // An entry that has been here before (Back, Forward) says where the reader was. A new one (a link: the browser
      // has just made it, with no state) goes to the place it names.
      settled = place(savedPlace(e.state));
    };
    const told = () => {
      if (location.pathname !== here) return;
      syncUrl();
      const hash = hashId(location);
      // No `popstate` came before (a browser that tells of a #hash this way only).
      if (hash !== shownFor) { shownFor = hash; place(undefined); }
      // The same move, told a second time: the place it was given, where the browser has moved it since.
      else if (settled !== undefined && Math.round(scrollY) !== settled) jump(settled);
      settled = undefined;
    };
    // A link to another release or area: the entry being left keeps the reader's place, before the browser goes.
    const leaving = (e: MouseEvent) => { if (placeChosen(e)) keepPlace(); };
    // Arriving. By Back or Forward from another page: where the reader was (the router has put them there, but in
    // the server's markup, which shows the newest release: a place further down than that page is long, it could
    // not, and the entry now says where it could; `arrivedAt` is what the entry said before). Otherwise, with a
    // #hash: its place, when this render moved it (a link from another page; a loaded page already shows the
    // release alone, see ChangelogPage.css).
    const how = arrivedBy();
    const saved = arrivedAt();
    const now = named();
    const shifted = !!now && (before === undefined || Math.abs(down(now) - before) > 1);
    if (how === 'pop' ? saved !== undefined || shifted : shifted) place(saved);
    addEventListener('popstate', moved);
    addEventListener('hashchange', told);
    document.addEventListener('click', leaving, true);
    return () => {
      removeEventListener('popstate', moved);
      removeEventListener('hashchange', told);
      document.removeEventListener('click', leaving, true);
      changelogView.found = '';
    };
  });
  /**
   * The picker: the address and a history entry as for a link, and the page stays where it is. Only a release whose
   * heading would not show (the picker was used from further down the page) is scrolled to.
   */
  const pick = (id: string) => {
    if (id === shown.value.id) return;
    pushEntry(`#${id}`);
    shownFor = id;
    const heading = document.getElementById(id);
    const top = heading?.getBoundingClientRect().top ?? 0;
    const header = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0;
    if (top < header || top > innerHeight - 48) heading?.scrollIntoView({ behavior: 'instant' });
  };
  /** Find-in-page opened a release: it is the one that shows, until the address changes. */
  const found = (id: string) => { syncUrl(); changelogView.foundAt = location.href; changelogView.found = id; };
  return (
    <><h1 class="s-changelog-page">Changelog</h1>
<p class="pm-lead s-changelog-page">What changed in each release. All{' '}<code>@prismora/*</code>{' '}packages share one version and are released together.</p>
<p class="s-changelog-page">
A change that needs something from you is marked{' '}<strong>Migration</strong>; the{' '}<a href="/docs/upgrading">upgrade guide</a>{' '}
collects those. How versions work is in the{' '}<a href="/docs/versioning">versioning policy</a>.
</p>
<div class="pm-field pick s-changelog-page" data-demo data-live={on() ? '' : undefined}><label class="pm-label" for="release-pick">Release</label>
<select class="pm-select" id="release-pick" value={shown.value.id} onChange={(e) => pick(e.currentTarget.value)}>{each(props.data.releases, (r) => (<><option value={r.id}>{r.title}</option></>))}</select></div>
{/* Hidden-until-found sections still occupy grid tracks. Keep them in one prose row. */}
<div class="releases s-changelog-page">{each(props.data.releases, (release) => (<><section class="release s-changelog-page" aria-labelledby={release.id} hidden={release.id === shown.value.id ? undefined : 'until-found'} onBeforeMatch={() => found(release.id)}><h2 id={release.id}>{release.title}</h2>
{/* Built from CHANGELOG.md with every character escaped (src/lib/server/changelog.ts). */}
<Raw html={release.html} /></section></>))}</div>
<Pager label="Releases" prevText="Newer" nextText="Older" prev={newer.value && { href: `#${newer.value.id}`, label: newer.value.version }} next={older.value && { href: `#${older.value.id}`, label: older.value.version }} /></>
  )
}
