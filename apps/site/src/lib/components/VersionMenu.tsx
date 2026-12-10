import './VersionMenu.css'
import { computed } from 'fyrqo'
import { each } from '#lib/reactive.ts'
import { icon } from '@prismora/icons'
import { check, chevronDown } from '#lib/site-icons.ts'
import { LATEST_SITE, lineOf, type VersionList } from '#lib/versions.ts'
import { Raw } from '#lib/components/Raw.tsx'

export function VersionMenu(props: { list: VersionList; current: string; archive?: boolean; id?: string }) {
  'use island';
  /**
     * The version of the site, and the way to the documentation of every other version. Each release line has its
     * own copy of the site (see `#lib/versions.ts`); this menu links to them.
     */
    
    
    

    
    const line = computed(() => lineOf(props.current));
    /** A frozen copy that has not heard from the latest site yet still offers the way there. */
    const unknownLatest = computed(() => (props.archive ?? false) && !props.list.versions.some((v) => v.version === props.list.latest));
  return (
    <>{/* The visible text is part of the name ("v0.2.0, choose a version"), so voice control finds the button by what it shows. */}
<button class="pm-button version-btn s-version-menu" type="button" data-variant="soft" data-tone="neutral" data-size="xs" popovertarget={(props.id ?? 'site-versions')} aria-haspopup="menu">
v{props.current}<span class="pm-visually-hidden">, choose a version</span><Raw html={icon(chevronDown)} /></button>{' '}
<pm-menu class="s-version-menu" id={(props.id ?? 'site-versions')} label="Versions">{(unknownLatest.value) ? (<><a role="menuitem" href={LATEST_SITE}><span class="v-name">Latest version</span><span class="v-note">www.prismora.design</span></a></>) : null}
{each(props.list.versions, (v) => (<><a role="menuitem" href={v.line === line.value ? '/' : v.url} aria-current={v.line === line.value ? 'true' : undefined}><span class="v-name pm-tabular">v{v.version}</span>{' '}
<span class="v-note">{v.version === props.list.latest && !unknownLatest.value ? 'Latest' : `${v.line} line`}</span>
{(v.line === line.value) ? (<><span class="v-here" aria-hidden="true" innerHTML={icon(check)} /><span class="pm-visually-hidden">(this site)</span></>) : null}</a></>))}
<hr />
<a role="menuitem" href="/docs/changelog">Changelog</a>{' '}
<a role="menuitem" href="/docs/versioning#docs">About versions</a></pm-menu></>
  )
}
