import { REPO_URL } from '@prismora/elements/version'
import './ExamplesPage.css'
import { computed } from 'fyrqo'
import { state, each, bindTo } from '#lib/reactive.ts'
import { PrismField } from '#lib/hero/PrismField.tsx'
import { GalleryEmpty } from '#lib/components/GalleryEmpty.tsx'
import { LiveTemplate } from '#lib/components/LiveTemplate.tsx'
import { GalleryFilter, hasWords, wordsOf } from '#lib/components/GalleryFilter.tsx'
import { keepInAddress } from '#lib/gallery-address.ts'
import { PreviewDialog, openPreview, plainPress } from '#lib/components/PreviewDialog.tsx'
import { icon } from '@prismora/icons'
import { maximize2 } from '#lib/site-icons.ts'

import { PATTERNS, PATTERN_CATEGORIES } from '@prismora/elements/patterns';
import { TEMPLATE_NAMES } from '#lib/names.ts';
export const loader = () => ({
  categories: [...PATTERN_CATEGORIES],
  tags: [...new Set(PATTERNS.flatMap((p) => p.tags ?? []))].sort(),
  patterns: PATTERNS.map((p) => ({ id: p.id, title: p.title, description: p.description, category: p.category, tags: [...(p.tags ?? [])], aka: TEMPLATE_NAMES[p.id]?.join(' ') ?? '', app: !!p.app })),
});

type PageData = ReturnType<typeof loader>

type Item = PageData['patterns'][number];

export default function ExamplesPage(props: { data: PageData }) {
  // The list comes from the server load: the page shows a title and a line of each template, not the templates.
    
    

    // Search and category filter. The server-rendered page shows everything; filtering starts when the script runs.
    const query = state('');
    const tag = state('');
    const category = state('All');
    keepInAddress('/examples', { q: { state: query, none: '' }, tag: { state: tag, none: '', known: props.data.tags }, cat: { state: category, none: 'All', known: props.data.categories } });
    const words = computed(() => wordsOf(query.value));
    const text = (p: Item) => `${p.title} ${p.aka} ${p.description} ${p.category} ${p.tags.join(' ')}`;
    const found = computed(() => props.data.patterns.filter((p) => (!tag.value || p.tags.some((t) => t === tag.value)) && hasWords(text(p), words.value)));
    const shown = computed(() => found.value.filter((p) => category.value === 'All' || p.category === category.value));
    const count = (cat: string) => (cat === 'All' ? found.value : found.value.filter((p) => p.category === cat)).length;
    const reset = () => { query.value = ''; tag.value = ''; category.value = 'All'; };
    /** A card's full-screen preview opens over the gallery; Ctrl/Cmd or the middle button give a new tab. */
    function preview(e: MouseEvent, src: string, title: string) {
      if (!plainPress(e)) return;
      e.preventDefault();
      openPreview({ src, title });
    }
  return (
    <><PrismField band intensity={0.8} />
<div class="pm-container pm-stack page s-examples-page pm-gap-8"><header class="pm-stack pm-gap-3"><span class="pm-eyebrow">Templates</span>
<h1>Templates for real screens</h1>
<p class="pm-lead">{props.data.patterns.length}{' '}complete pages, from dashboards and inboxes to sign-in, checkout and landing pages. Every control works: each template comes with typed sample data and one behaviour file that runs in React, Vue, Svelte, Solid, Angular and plain HTML. Preview it on desktop, tablet or phone, switch theme and surface, then copy it or add it with the CLI.</p></header>
<GalleryFilter query={bindTo(query)} category={bindTo(category)} categories={props.data.categories} count={count} shown={shown.value.length} noun={['template', 'templates']} placeholder="Search: table, wizard, chat, pricing…" />
<label class="pm-cluster tags"><span class="pm-label">Filter by tag</span>
<select class="pm-select" name="tag" value={tag.value} onChange={(e) => { if (e.currentTarget instanceof HTMLSelectElement) tag.value = e.currentTarget.value }}>
<option value="">All tags</option>
{each(props.data.tags, (t) => <option value={t}>{t}</option>)}
</select></label>
{each(props.data.categories, (cat) => { const list = shown.value.filter((p) => p.category === cat); return (<>
{(list.length) ? (<><section class="pm-stack pm-gap-4" aria-labelledby={`cat-${cat}`}><h2 class="pm-section-title" id={`cat-${cat}`}>{cat}{' '}<span class="pm-text-sm pm-muted">{list.length}</span></h2>
<ul class="pm-grid grid" role="list">{each(list, (p) => (<><li>{/* The template itself, drawn live when the card comes into view (LiveTemplate); the title's link covers the card. */}
<article class="pm-card card" data-interactive><div class="pm-card-media"><LiveTemplate id={p.id} title={p.title} /><a class="pm-button full" data-variant="soft" data-tone="neutral" data-size="sm" data-icon href={`/examples/${p.id}/preview`} onClick={(e) => preview(e, `/examples/${p.id}/preview`, p.title)} aria-haspopup="dialog" aria-label={`Full screen preview of ${p.title}`} title="Full screen preview" innerHTML={icon(maximize2)} /></div>
<span class="name"><a class="pm-card-title pm-card-link" href={`/examples/${p.id}`}>{p.title}</a>{(p.app) ? (<><span class="pm-badge" data-tone="accent" data-size="md">App + tab bar</span></>) : null}</span>{' '}
<span class="pm-text-sm pm-muted">{p.description}</span></article></li></>))}</ul></section></>) : null}</>) })}
{(shown.value.length === 0) ? (<><GalleryEmpty query={query.value} category={category.value} noun={['template', 'templates']} reset={reset}>Try one word, such as “table”, “form” or “chat”. Missing something?{' '}<a href={`${REPO_URL}/discussions/categories/ideas`}>Suggest a template</a>.</GalleryEmpty></>) : null}
<section class="pm-stack help" aria-labelledby="use-title"><h2 id="use-title">Using a template</h2>
<ol class="pm-stack pm-gap-2"><li>Set up Prismora once:{' '}<code>npx @prismora/cli init</code>{' '}(or follow{' '}<a href="/docs/frameworks">framework setup</a>).</li>
<li>Add a template:{' '}<code>npx @prismora/cli add orders --write</code>{' '}writes the page, its{' '}<code>data.ts</code>{' '}and its{' '}<code>behavior.ts</code>{' '}into your project (or copy the three from the template's page).</li>
<li>Replace the sample data in{' '}<code>data.ts</code>{' '}with rows from your API, and the functions there that give a promise with your requests. The page and the behaviour read nothing else, and every component follows your theme. A request that throws leaves the page working: the button is ready for another try, and the page says that nothing was sent.</li></ol></section></div>
<PreviewDialog /></>
  )
}
