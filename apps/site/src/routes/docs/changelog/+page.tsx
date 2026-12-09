import './ChangelogPage.css'
import { computed } from 'fyrqo'
import { each, watch } from '#lib/reactive.ts'
import { changelogView } from '#lib/changelog-view.ts'
import { Pager } from '#lib/components/Pager.tsx'
import { Raw } from '#lib/components/Raw.tsx'

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { releases } from '#lib/server/changelog.ts'

// Read at build time, from the site's folder (where builds run).
export const loader = () => ({ releases: releases(readFileSync(join(process.cwd(), '../../CHANGELOG.md'), 'utf8')) })

type PageData = ReturnType<typeof loader>

export default function ChangelogPage(props: { data: PageData }) {
  'use island';
  // One release at a time. The address says which (#v0-2-0-…, or an area of it); without one, the newest.
    // The others stay in the page, hidden until found, so find-in-page and the browser's search still reach them.
    const owner = (hash: string) => props.data.releases.find((r) => hash === r.id || hash.startsWith(`${r.id}-`))?.id;
    const shown = computed(() => props.data.releases.find((r) => r.id === changelogView.release) ?? props.data.releases[0]!);
    const index = computed(() => props.data.releases.indexOf(shown.value));
    /** The releases either side of the one shown, for the pager under it. */
    const newer = computed(() => index.value > 0 ? props.data.releases[index.value - 1] : undefined);
    const older = computed(() => index.value < props.data.releases.length - 1 ? props.data.releases[index.value + 1] : undefined);
    watch(() => {
      const sync = () => {
        const hash = decodeURIComponent(location.hash.slice(1));
        changelogView.release = owner(hash) ?? props.data.releases[0]!.id;
        // A link to a release opens it at the top; a link to an area scrolls to it once it is shown.
        requestAnimationFrame(() => {
          const el = hash ? document.getElementById(hash) : null;
          if (el && hash !== changelogView.release) el.scrollIntoView();
          else if (el) document.querySelector('h1')?.scrollIntoView();
        });
      };
      sync();
      addEventListener('hashchange', sync);
      return () => { removeEventListener('hashchange', sync); changelogView.release = ''; };
    });
    const go = (id: string) => { location.hash = id; };
  return (
    <><h1 class="s-changelog-page">Changelog</h1>
<p class="pm-lead s-changelog-page">What changed in each release. All{' '}<code>@prismora/*</code>{' '}packages share one version and are released together.</p>
<p class="s-changelog-page">
A change that needs something from you is marked{' '}<strong>Migration</strong>; the{' '}<a href="/docs/upgrading">upgrade guide</a>{' '}
collects those. How versions work is in the{' '}<a href="/docs/versioning">versioning policy</a>.
</p>
<div class="pm-field pick s-changelog-page"><label class="pm-label" for="release-pick">Release</label>
<select class="pm-select" id="release-pick" value={shown.value.id} onChange={(e) => go((e.currentTarget as HTMLInputElement).value)}>{each(props.data.releases, (r) => (<><option value={r.id}>{r.title}</option></>))}</select></div>
{each(props.data.releases, (release) => (<><section class="release s-changelog-page" aria-labelledby={release.id} hidden={release.id === shown.value.id ? undefined : 'until-found'} onBeforeMatch={() => (changelogView.release = release.id)}><h2 id={release.id}>{release.title}</h2>
{/* Built from CHANGELOG.md with every character escaped (src/lib/server/changelog.ts). */}
<Raw html={release.html} /></section></>))}
<Pager label="Releases" prevText="Newer" nextText="Older" prev={newer.value && { href: `#${newer.value.id}`, label: newer.value.version }} next={older.value && { href: `#${older.value.id}`, label: older.value.version }} /></>
  )
}
