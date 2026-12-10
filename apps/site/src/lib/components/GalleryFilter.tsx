import './GalleryFilter.css'
import { bindable, each } from '#lib/reactive.ts'
import { PanelSheet, openSheet, closeSheet } from './PanelSheet.tsx'
import { icon } from '@prismora/icons'
import { check, listFilter, x } from '#lib/site-icons.ts'
import { Raw } from '#lib/components/Raw.tsx'

/** The words of a search, and whether a text has all of them. One rule for every gallery. */
  export const wordsOf = (query: string): string[] => query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  export const hasWords = (text: string, words: readonly string[]): boolean => { const t = text.toLowerCase(); return words.every((w) => t.includes(w)); };

export function GalleryFilter(props: {
    query: string;
    /** The chosen category, or `all`. */
    category: string;
    categories: readonly string[];
    /** How many items of a category (or of all of them) match the search. */
    count: (category: string) => number;
    /** How many items the page shows now. */
    shown: number;
    /** What an item is: `['component', 'components']`. */
    noun: readonly [one: string, many: string];
    placeholder: string;
    all?: string;
  }) {
  'use island';
  /**
     * The search and category filter of a gallery: the components page and the templates page use this one, so the
     * two cannot look or behave differently. The page keeps the list; this shows the field, the categories with how
     * many items of each match the search, and tells screen readers how many are shown. On a phone the categories
     * are behind a filter button beside the search (a sheet), and the one chosen shows as a tag that clears it.
     */
    const query = bindable(() => props.query);
  const category = bindable(() => props.category);
  const field = () => (<><label class="find s-gallery-filter"><span class="pm-visually-hidden">Search{' '}{props.noun[1]}</span>{' '}
<input class="pm-input" type="search" placeholder={props.placeholder} value={query.value} onInput={(e: Event) => (query.value = (e.currentTarget as HTMLInputElement).value)} autocomplete="off" spellcheck="false" /></label></>)
  return (
    <>

{/* Both layouts are in the page and CSS shows one by the width (site.css), so the first paint fits the screen. */}
<search class="pm-cluster gallery-filter s-gallery-filter site-from-52">{field()}
{/* Prismora's toggle group: one category at a time. */}
<div class="pm-toggle-group cats" role="group" aria-label="Category">{each([(props.all ?? 'All'), ...props.categories], (cat) => { const n = props.count(cat); return (<>{' '}
<button class="pm-toggle" type="button" aria-pressed={category.value === cat} disabled={n === 0 && category.value !== cat} onClick={() => (category.value = cat)}>{cat}{' '}<span class="n pm-tabular">{n}</span></button></>) })}</div></search>
<search class="gallery-filter narrow s-gallery-filter site-below-52"><div class="row">{field()}{' '}
<button class="pm-button filter-btn" type="button" data-variant={category.value === (props.all ?? 'All') ? 'soft' : 'solid'} data-tone={category.value === (props.all ?? 'All') ? 'neutral' : 'accent'} data-icon onClick={() => openSheet('gallery-cats')} aria-haspopup="dialog" aria-label={`Category: ${category.value}`} innerHTML={icon(listFilter)} /></div>
{(category.value !== (props.all ?? 'All')) ? (<><span class="pm-tag chosen" data-size="sm">{category.value}{' '}<span class="n pm-tabular">{props.count(category.value)}</span>{' '}
<button class="pm-tag-remove" type="button" aria-label={`Show all ${props.noun[1]}`} onClick={() => (category.value = (props.all ?? 'All'))} innerHTML={icon(x)} /></span></>) : null}</search>
<PanelSheet id="gallery-cats" title="Category" sheet><div class="pm-nav cat-list" role="group" aria-label="Category">{each([(props.all ?? 'All'), ...props.categories], (cat) => { const n = props.count(cat); return (<>{' '}
<button class="pm-nav-link" type="button" aria-pressed={category.value === cat} aria-current={category.value === cat ? 'true' : undefined} disabled={n === 0 && category.value !== cat} onClick={(e) => { category.value = cat; closeSheet('gallery-cats'); }}><span class="pm-nav-label">{cat}</span><span class="pm-nav-end"><span class="pm-nav-count">{n}</span>{(category.value === cat) ? (<><Raw html={icon(check, { class: 'tick' })} /></>) : null}</span></button></>) })}</div></PanelSheet>
<p class="pm-visually-hidden s-gallery-filter" role="status">{props.shown}{' '}{props.shown === 1 ? props.noun[0] : props.noun[1]}{' '}shown</p></>
  )
}
