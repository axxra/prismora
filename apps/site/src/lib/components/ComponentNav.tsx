import { computed } from 'fyrqo'
import { deep, each, lens, state, watch } from '#lib/reactive.ts'
import { shownPath } from '#lib/chrome.ts'
import { SideMenu } from '#lib/components/SideMenu.tsx'
import { icon } from '@prismora/icons'
import { arrowRight, chevronRight } from '#lib/site-icons.ts'
import { CATEGORIES, TOP_LEVEL, pascalName } from '#lib/api.ts'
import { tick } from '#lib/reactive.ts'
import { Raw } from '#lib/components/Raw.tsx'

export function ComponentNav(props: { current: string }) {
  'use island';
  /** Components sidebar: grouped by category with a filter; a slide-in panel on narrow screens. Shared by every /components page. */
    
    

    /** The current page: a tag (`pm-button`) or a foundations page id (`typography`, `utilities`). */
    
    const slug = (tag: string) => tag.replace(/^pm-/, '');
    /** Marked as soon as a link is chosen, not when its page has loaded. */
    const path = computed(() => shownPath());
    const filter = state('');
    const groups = computed(() => CATEGORIES.map((cat) => ({
      cat,
      items: TOP_LEVEL.filter((e) => e.category === cat && (!filter.value || pascalName(e.tag).toLowerCase().includes(filter.value.trim().toLowerCase()) || e.tag.includes(filter.value.trim().toLowerCase()))),
    })).filter((g) => g.items.length));
    const FOUNDATIONS = [{ id: 'typography', label: 'Typography' }, { id: 'utilities', label: 'Layout & utilities' }];
    const foundations = computed(() => FOUNDATIONS.filter((f) => !filter.value || f.label.toLowerCase().includes(filter.value.trim().toLowerCase())));
    /** Groups opened or closed by hand; the others are open while they hold the current page. */
    const toggled = deep<Record<string, boolean>>({});
    const navEl = state<HTMLElement>();
    // Keep the current item visible in the scrollable sidebar after navigation.
    watch(() => {
      void props.current;
      tick().then(() => navEl.value?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' }));
    });
  const group = (id: string, label: string, links: { href: string; label: string; current: boolean }[]) => { const has = links.some((l) => l.current); const shown = !!filter.value || (toggled[id] ?? has); return (<>{' '}

<div class="pm-nav-item" role="listitem"><button class="pm-nav-link" type="button" aria-expanded={shown ? 'true' : 'false'} data-has-current={has ? '' : undefined} onClick={() => (toggled[id] = !shown)}><span class="pm-nav-label">{label}</span>{' '}
<span class="pm-nav-end"><span class="pm-nav-count">{links.length}</span></span>{' '}
<Raw html={icon(chevronRight, { class: 'pm-nav-chevron' })} /></button>
<div class="pm-nav-children" data-guide role="list" hidden={!shown}>{each(links, (l) => (<><div class="pm-nav-item" role="listitem"><a class="pm-nav-link" href={l.href} aria-current={l.current ? 'page' : undefined}><span class="pm-nav-label">{l.label}</span></a></div></>))}</div></div></>) }
  return (
    <>
<SideMenu id="doc-menu" label="Components" heading="Components" button="Components" navEl={lens(() => navEl.value, (v) => (navEl.value = v as never))} head={() => (<><a class="pm-nav-link" href="/components"><span class="pm-nav-label">All components</span><span class="pm-nav-end"><span class="pm-nav-count">{TOP_LEVEL.length}</span></span></a>{' '}
<label class="pm-visually-hidden" for="comp-filter">Filter components</label>{' '}
<input class="pm-input site-doc-search" id="comp-filter" data-size="sm" type="search" placeholder="Filter…" autocomplete="off" value={filter.value} onInput={(e: Event) => (filter.value = (e.currentTarget as HTMLInputElement).value)} /></>)} foot={() => (<><a class="pm-button" href="/examples" data-variant="soft" data-tone="neutral" data-size="sm">Templates</a>{' '}
<a class="pm-button" href="/generator" data-variant="soft" data-size="sm">Theme generator{' '}<Raw html={icon(arrowRight)} /></a></>)}>
<div class="pm-nav-list" role="list">{(foundations.value.length) ? (<>{group('foundations', 'Foundations', foundations.value.map((f) => ({ href: `/components/${f.id}`, label: f.label, current: path.value === `/components/${f.id}` })))}</>) : null}
{each(groups.value, (g) => (<>{group(g.cat, g.cat, g.items.map((e) => ({ href: `/components/${slug(e.tag)}`, label: pascalName(e.tag), current: path.value === `/components/${slug(e.tag)}` })))}</>))}</div>
{(!groups.value.length && !foundations.value.length) ? (<><p class="pm-text-sm pm-muted site-doc-none">No matches.</p></>) : null}
</SideMenu></>
  )
}
