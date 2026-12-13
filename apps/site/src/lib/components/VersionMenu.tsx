import './VersionMenu.css'
import { computed } from 'fyrqo'
import { attach, each, on } from '#lib/reactive.ts'
import { goto, overlayLeft } from '#lib/app-state.ts'
import { icon } from '@prismora/icons'
import { check, chevronDown } from '#lib/site-icons.ts'
import { LATEST_SITE, type VersionList } from '#lib/versions.ts'
import { versionLine } from '@prismora/elements/version'
import { Raw } from '#lib/components/Raw.tsx'

export function VersionMenu(props: { list: VersionList; current: string; archive?: boolean; id?: string }) {
  'use island';
  /**
     * The version of the site, and the way to the documentation of every other version. Each release line has its
     * own copy of the site (see `#lib/versions.ts`); this menu links to them.
     */
    
    
    

    
    const line = computed(() => versionLine(props.current));
    /** A frozen copy that has not heard from the latest site yet still offers the way there. */
    const unknownLatest = computed(() => (props.archive ?? false) && !props.list.versions.some((v) => v.version === props.list.latest));
    /**
     * A page of this site chosen in the menu. The open menu has a history entry of its own (Back closes it), and
     * choosing an item closes the menu, which steps back over that entry a moment later. Left to the router, the
     * navigation started at the click, and when the new page arrived between the step being asked for and its
     * arrival, the step walked back out of the page just chosen ("About versions", then "Changelog", and the browser
     * was on About versions again). So the choice is followed once the menu's entry has been left.
     */
    const follow = (menu: HTMLElement) => on<MouseEvent>(menu, 'click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!a || (a.target && a.target !== '_self') || new URL(a.href, location.href).origin !== location.origin) return;
      e.preventDefault();
      void overlayLeft().then(() => goto(a.href));
    });
  return (
    <>{/* The visible text is part of the name ("v0.2.0, choose a version"), so voice control finds the button by what it shows. */}
<button class="pm-button version-btn s-version-menu" type="button" data-variant="soft" data-tone="neutral" data-size="xs" popovertarget={(props.id ?? 'site-versions')} aria-haspopup="menu">
v{props.current}<span class="pm-visually-hidden">, choose a version</span><Raw html={icon(chevronDown)} /></button>{' '}
<pm-menu class="s-version-menu" id={(props.id ?? 'site-versions')} label="Versions" ref={attach(follow)}>{(unknownLatest.value) ? (<><a role="menuitem" href={LATEST_SITE}><span class="v-name">Latest version</span><span class="v-note">www.prismora.design</span></a></>) : null}
{each(props.list.versions, (v) => (<><a role="menuitem" href={v.line === line.value ? '/' : v.url} aria-current={v.line === line.value ? 'true' : undefined}><span class="v-name pm-tabular">v{v.version}</span>{' '}
<span class="v-note">{v.version === props.list.latest && !unknownLatest.value ? 'Latest' : `${v.line} line`}</span>
{(v.line === line.value) ? (<><span class="v-here" aria-hidden="true" innerHTML={icon(check)} /><span class="pm-visually-hidden">(this site)</span></>) : null}</a></>))}
<hr />
<a role="menuitem" href="/docs/changelog">Changelog</a>{' '}
<a role="menuitem" href="/docs/versioning#docs">About versions</a></pm-menu></>
  )
}
