import { storeFooter, storeHeader } from '../store';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

/** The filters: once in the side column (wide screens), once in the sheet the Filters button opens (phones). */
const facets = (ref: string) => `<div class="pm-stack pm-gap-6" data-ref="${ref}">
  <pm-checkbox-group label="Type" data-facet="type">
    <template each="types" as="t">
      <pm-choice value="{{t.value}}">{{t.label}}</pm-choice>
    </template>
  </pm-checkbox-group>
  <pm-checkbox-group label="Colour" data-facet="colour">
    <template each="colours" as="c">
      <pm-choice value="{{c.value}}">{{c.label}}</pm-choice>
    </template>
  </pm-checkbox-group>
  <pm-range-slider label="Price in dollars" min="{{priceMin}}" max="{{priceMax}}" step="10" value="{{priceValue}}" show-value data-facet="price"></pm-range-slider>
  <pm-switch data-facet="stock">In stock only</pm-switch>
</div>`;

const page = `<div class="pm-stack pm-gap-0">
${storeHeader('{{cart}}')}
<main class="pm-site-section" data-space="sm">
  <div class="pm-page-header">
    <div>
      <pm-breadcrumb label="Breadcrumb">
        <pm-breadcrumb-item href="/shop">Shop</pm-breadcrumb-item>
        <pm-breadcrumb-item current>Bags</pm-breadcrumb-item>
      </pm-breadcrumb>
      <h1 class="pm-page-title">Bags</h1>
      <p class="pm-muted" role="status" data-ref="count">{{countText}}</p>
    </div>
  </div>
  <pm-filter-bar label="Search bags" placeholder="Search bags" data-ref="bar">
    <pm-button class="pm-site-menu" variant="outline" tone="neutral" size="sm" icon-start="filter" commandfor="filters" command="--open" data-ref="open-filters">Filters</pm-button>
    <pm-select slot="end" label="Sort by" hide-label size="sm" value="popular" options="{{sorts}}" data-ref="sort"></pm-select>
  </pm-filter-bar>
  <div class="pm-cluster pm-gap-2" aria-label="Filters in use" role="group" data-ref="chips" hidden></div>
  <div class="pm-split" style="--pm-side: 15rem">
    <aside class="pm-site-wide" aria-label="Filters">
      ${facets('facets')}
    </aside>
    <div class="pm-stack" data-state="ready" data-ref="region">
      <div class="pm-grid" style="--pm-grid-min: max(10rem, 22%)" data-show="ready" data-ref="grid">
        <template each="items" as="p">
          <pm-card size="sm" data-id="{{p.id}}">
            <div class="pm-stack pm-gap-2">
              <div class="pm-art" data-tone="{{p.tone}}" role="img" aria-label="{{p.name}}, {{p.variant}}"><pm-icon name="{{p.icon}}"></pm-icon></div>
              <h2 class="pm-section-title"><a href="/bags/{{p.id}}">{{p.name}}</a></h2>
              <span class="pm-text-sm pm-muted">{{p.variant}}</span>
              <pm-rating label="Rated {{p.rating}} of 5" value="{{p.rating}}" readonly size="sm"></pm-rating>
              <div class="pm-cluster pm-justify-between">
                <strong class="pm-tabular">{{p.price}}</strong>
                <pm-badge tone="{{p.stockTone}}">{{p.stock}}</pm-badge>
              </div>
            </div>
          </pm-card>
        </template>
      </div>
      <div class="pm-cluster pm-justify-center" data-show="ready">
        <pm-pagination label="Pages of bags" total="{{total}}" page-size="{{pageSize}}" page="1" data-ref="pages"></pm-pagination>
      </div>
      <div class="pm-grid" data-min="sm" data-show="loading" role="status" aria-label="Loading bags">
        <pm-skeleton height="16rem"></pm-skeleton>
        <pm-skeleton height="16rem"></pm-skeleton>
        <pm-skeleton height="16rem"></pm-skeleton>
      </div>
      <pm-empty-state data-show="empty" bordered icon="search" heading="No bags match" heading-level="2" description="Try fewer filters, a wider price range or other words.">
        <pm-button variant="outline" tone="neutral" data-action="clear">Clear filters</pm-button>
      </pm-empty-state>
      <pm-alert data-show="error" tone="danger" heading="The bags could not be loaded">
        The shop did not answer. Your filters are kept.
        <pm-button slot="actions" size="sm" tone="danger" variant="outline" data-action="retry">Try again</pm-button>
      </pm-alert>
    </div>
  </div>
</main>
${storeFooter}
</div>
<pm-drawer id="filters" heading="Filters" side="end" data-ref="sheet">
  ${facets('sheet-facets')}
  <pm-button slot="footer" variant="ghost" tone="neutral" data-action="clear">Clear all</pm-button>
  <pm-button slot="footer" data-action="apply" data-ref="apply">Show {{total}} bags</pm-button>
</pm-drawer>`;

export const catalogue = definePattern({
  id: 'catalogue',
  title: 'Catalogue with filters',
  category: 'Commerce',
  tags: ['store', 'catalogue', 'filters', 'facets', 'sort', 'pagination', 'states'],
  description: 'A product listing: search, facets in a side column or a sheet on phones, removable filter tags, sort, pages, and loading, empty and error states.',
  states: ['loading', 'empty', 'error'],
  source: page,
  data,
  behavior: setup,
});
