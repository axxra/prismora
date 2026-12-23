import './ComponentsPage.css'
import { computed } from 'fyrqo'
import { state, each, bindTo } from '#lib/reactive.ts'
import { PrismField } from '#lib/hero/PrismField.tsx'
import { inlineMd } from '#lib/md.ts'
import { GalleryEmpty } from '#lib/components/GalleryEmpty.tsx'
import { LiveDemo } from '#lib/components/LiveDemo.tsx'
import { COLUMN_VIEW, COLUMN } from '#lib/gallery.ts'
import { GalleryFilter, hasWords, wordsOf } from '#lib/components/GalleryFilter.tsx'
import { keepInAddress } from '#lib/gallery-address.ts'
import { PreviewDialog, openPreview, plainPress } from '#lib/components/PreviewDialog.tsx'
import { icon } from '@prismora/icons'
import { maximize2 } from '#lib/site-icons.ts'

import { CATEGORIES, TOP_LEVEL, catalogEntry, component, pascalName } from '#lib/api.ts';
import { FOUNDATION_DEMOS, stageOf } from '#lib/gallery.ts';
import { spellings } from '#lib/names.ts';
export const loader = () => ({
  categories: [...CATEGORIES] as string[],
  components: TOP_LEVEL.map((e) => ({
    tag: e.tag,
    title: pascalName(e.tag),
    category: e.category as string,
    aka: spellings(e.aka).join(' '),
    about: component(e.tag)?.description.split('\n')[0] ?? '',
    demo: catalogEntry(e.tag)?.demo ?? '',
    stage: stageOf(e.tag),
  })),
  foundations: Object.fromEntries(FOUNDATION_DEMOS.map((f) => [f.name, f.demo])) as Record<string, string>,
});

type PageData = ReturnType<typeof loader>

type Item = PageData['components'][number];
type Stage = Item['stage'];
const FOUNDATION_STAGE: Stage = { ...COLUMN_VIEW, column: COLUMN, firstOnly: false };

export default function ComponentsPage(props: { data: PageData }) {
  // The list comes from the server load: the page shows one line of each component, not its whole API.
    
    
    
    /** The foundations' stand-in demos sit on the default stage. */
    
    // Search and category filter, the same as on the templates page. The server-rendered page shows everything.
    const query = state('');
    const category = state('All');
    keepInAddress('/components', { q: { state: query, none: '' }, cat: { state: category, none: 'All', known: props.data.categories } });
    const words = computed(() => wordsOf(query.value));
    const found = computed(() => props.data.components.filter((e) => hasWords(`${e.tag} ${e.title} ${e.aka} ${e.about} ${e.category}`, words.value)));
    const count = (cat: string) => (cat === 'All' ? found.value : found.value.filter((e) => e.category === cat)).length;
    const shown = computed(() => props.data.categories.filter((c) => category.value === 'All' || category.value === c).map((c) => ({ c, items: found.value.filter((e) => e.category === c) })).filter((g) => g.items.length));
    const total = computed(() => shown.value.reduce((n, g) => n + g.items.length, 0));
    const reset = () => { query.value = ''; category.value = 'All'; };
    /**
     * The two pages of CSS classes. They are not components (the number in the heading and the numbers of the
     * filter count components), so they are a group of their own, shown when no category is chosen.
     */
    const FOUNDATIONS = [
      { name: 'typography', title: 'Typography', code: '.pm-display .pm-heading .pm-prose', about: 'Headings, lead, eyebrow and caption text, the size scale, wrapping and number utilities, and long-form prose.', find: 'typography text heading prose font' },
      { name: 'utilities', title: 'Layout and utilities', code: '.pm-stack .pm-grid .pm-split', about: 'Stacks, rows, responsive grids, sidebars, fixed ratios, scroll areas, choice cards and page helpers.', find: 'layout utilities stack grid' },
    ];
    const foundations = computed(() => category.value === 'All' ? FOUNDATIONS.filter((f) => hasWords(`${f.title} ${f.code} ${f.about} ${f.find}`, words.value)) : []);
    /** A card's full-screen preview opens over the gallery; Ctrl/Cmd or the middle button give a new tab. */
    function preview(e: MouseEvent, src: string, title: string) {
      if (!plainPress(e)) return;
      e.preventDefault();
      openPreview({ src, title });
    }
  const card = (name: string, title: string, code: string, about: string, demo: string, stage: Stage, element = true) => (<><li class="s-components-page"><article class="pm-card card" data-interactive><div class="pm-card-media"><LiveDemo html={demo} stage={stage} />{(element) ? (<><a class="pm-button full" data-variant="soft" data-tone="neutral" data-size="sm" data-icon href={`/components/${name}/preview?full=1`} onClick={(e) => preview(e, `/components/${name}/preview?full=1`, title)} aria-haspopup="dialog" aria-label={`Full screen preview of ${title}`} title="Full screen preview" innerHTML={icon(maximize2)} /></>) : null}</div>
<a class="pm-card-title pm-card-link" href={`/components/${name}`}>{title}</a>{' '}
<span class="pm-text-xs pm-muted"><code>{code}</code></span>{' '}
<span class="pm-text-sm pm-muted pm-line-clamp about" innerHTML={inlineMd(about)} /></article></li></>)
  return (
    <>{/* A card shows the component itself, drawn live when it comes into view (LiveDemo). The card is one link: its
     title's, stretched over the card. */}

<PrismField band intensity={0.8} />
<div class="pm-container pm-stack s-components-page pm-gap-8"><div class="pm-stack pm-gap-2"><span class="pm-eyebrow">Components</span>
<h1>{props.data.components.length}{' '}components, one API</h1>
<p class="pm-muted pm-measure">Every component supports every surface, tone, radius, density and motion level. Each page has a live playground and code for HTML, React, Vue, Svelte and Solid, all generated from{' '}<code>components.json</code>.</p></div>
<GalleryFilter query={bindTo(query)} category={bindTo(category)} categories={props.data.categories} count={count} shown={total.value} noun={['component', 'components']} placeholder="Search: button, date, table, upload…" />
{(foundations.value.length) ? (<><section class="pm-stack pm-gap-3"><h2 class="pm-section-title">Foundations{' '}<span class="pm-text-sm pm-muted">CSS classes</span></h2>
<ul class="pm-grid grid foundations" role="list">{each(foundations.value, (f) => (<>{card(f.name, f.title, f.code, f.about, props.data.foundations[f.name] ?? '', FOUNDATION_STAGE, false)}</>))}</ul></section></>) : null}
{each(shown.value, (g) => (<><section class="pm-stack pm-gap-3"><h2 class="pm-section-title">{g.c}{' '}<span class="pm-text-sm pm-muted">{g.items.length}</span></h2>
<ul class="pm-grid grid" role="list">{each(g.items, (e) => (<>{card(e.tag.replace(/^pm-/, ''), e.title, `<${e.tag}>`, e.about, e.demo, e.stage)}</>))}</ul></section></>))}
{(!total.value && !foundations.value.length) ? (<><GalleryEmpty query={query.value} category={category.value} noun={['component', 'components']} reset={reset}>Try one word, such as “date”, “table” or “menu”. The search in the header (Ctrl K) also finds docs and templates.</GalleryEmpty></>) : null}</div>
<PreviewDialog /></>
  )
}
