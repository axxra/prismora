import { computed, For } from 'fyrqo'
import { deep, state, watch, tick, bindTo } from '#lib/reactive.ts'
import { shownPath } from '#lib/chrome.ts'
import { SideMenu } from '#lib/components/SideMenu.tsx'
import { icon } from '@prismora/icons'
import { arrowRight, chevronRight } from '#lib/site-icons.ts'
import { pascalName } from '@prismora/elements/catalog'
import { COMPONENT_GROUPS } from '#lib/generated/component-groups.ts'
import { Raw } from '#lib/components/Raw.tsx'

interface Link { href: string; label: string; words: string[] }
interface Group { id: string; label: string; links: Link[] }
const slug = (tag: string) => tag.replace(/^pm-/, '');
/** The foundations pages, then the components by category: the menu's rows, the same on every page. */
const GROUPS: Group[] = [
  { id: 'foundations', label: 'Foundations', links: [{ id: 'typography', label: 'Typography' }, { id: 'utilities', label: 'Layout & utilities' }].map((f) => ({ href: `/components/${f.id}`, label: f.label, words: [f.label.toLowerCase()] })) },
  ...COMPONENT_GROUPS.map(({ category, tags }) => ({
    id: category,
    label: category,
    links: tags.map((tag) => {
      const label = pascalName(tag);
      return { href: `/components/${slug(tag)}`, label, words: [label.toLowerCase(), tag] };
    }),
  })),
].filter((g) => g.links.length);

const total = COMPONENT_GROUPS.reduce((sum, group) => sum + group.tags.length, 0);

export function ComponentNav(props: { current: string }) {
  'use island';
  /**
   * Components sidebar: grouped by category with a filter; a slide-in panel on narrow screens. Shared by every
   * /components page. Its rows are built once (`<For>`): the page marked, a group opened and the filter change
   * attributes of the rows (`aria-current`, `aria-expanded`, `hidden`), and whatever changes is read in an attribute
   * or a child of a row, never in the function that builds it. Choosing a link marks it without the list being
   * drawn again under the pointer.
   */
    /** Marked as soon as a link is chosen, not when its page has loaded. */
    const path = computed(() => shownPath());
    const filter = state('');
    const typed = computed(() => filter.value.trim().toLowerCase());
    const fits = (l: Link) => !filter.value || l.words.some((w) => w.includes(typed.value));
    const none = computed(() => !GROUPS.some((g) => g.links.some(fits)));
    /** Groups opened or closed by hand; the others are open while they hold the current page. */
    const toggled = deep<Record<string, boolean>>({});
    const navEl = state<HTMLElement>();
    // Keep the current item visible in the scrollable sidebar after navigation.
    watch(() => {
      void props.current;
      tick().then(() => navEl.value?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' }));
    });
  const group = (g: Group) => { const has = () => g.links.some((l) => path.value === l.href); const count = () => g.links.filter(fits).length; const shown = () => !!filter.value || (toggled[g.id] ?? has()); return (
<div class="pm-nav-item" role="listitem" hidden={count() === 0}><button class="pm-nav-link" type="button" aria-expanded={shown() ? 'true' : 'false'} data-has-current={has() ? '' : undefined} onClick={() => (toggled[g.id] = !shown())}><span class="pm-nav-label">{g.label}</span>{' '}
<span class="pm-nav-end"><span class="pm-nav-count">{count()}</span></span>{' '}
<Raw html={icon(chevronRight, { class: 'pm-nav-chevron' })} /></button>
<div class="pm-nav-children" data-guide role="list" hidden={!shown()}><For each={g.links}>{(l) => (<div class="pm-nav-item" role="listitem" hidden={!fits(l)}><a class="pm-nav-link" href={l.href} aria-current={path.value === l.href ? 'page' : undefined}><span class="pm-nav-label">{l.label}</span></a></div>)}</For></div></div>) }
  return (
    <>
<SideMenu id="doc-menu" label="Components" heading="Components" button="Components" navEl={bindTo(navEl)} head={() => (<><a class="pm-nav-link" href="/components"><span class="pm-nav-label">All components</span><span class="pm-nav-end"><span class="pm-nav-count">{total}</span></span></a>{' '}
<label class="pm-visually-hidden" for="comp-filter">Filter components</label>{' '}
<input class="pm-input site-doc-search" id="comp-filter" data-size="sm" type="search" placeholder="Filter…" autocomplete="off" value={filter.value} onInput={(e: Event) => (filter.value = (e.currentTarget as HTMLInputElement).value)} /></>)} foot={() => (<><a class="pm-button" href="/examples" data-variant="soft" data-tone="neutral" data-size="sm">Templates</a>{' '}
<a class="pm-button" href="/generator" data-variant="soft" data-size="sm">Theme generator{' '}<Raw html={icon(arrowRight)} /></a></>)}>
<div class="pm-nav-list" role="list"><For each={GROUPS}>{(g) => group(g)}</For></div>
{(none.value) ? (<><p class="pm-text-sm pm-muted site-doc-none">No matches.</p></>) : null}
</SideMenu></>
  )
}
