import { storeFooter, storeHeader } from '../store';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-shell">
${storeHeader('{{cart}}')}
<main class="pm-site-section" data-space="sm">
  <pm-breadcrumb label="Breadcrumb">
    <pm-breadcrumb-item href="/">Shop</pm-breadcrumb-item>
    <pm-breadcrumb-item href="/bags">Bags</pm-breadcrumb-item>
    <pm-breadcrumb-item current>{{name}}</pm-breadcrumb-item>
  </pm-breadcrumb>
  <div class="pm-split" style="--pm-side: 30rem; --pm-split-min: 45%">
    <pm-carousel label="Photos of the {{name}}" data-ref="photos">
      <template each="views" as="view">
        <div class="pm-art" data-tone="accent" role="img" aria-label="{{view.label}}"><pm-icon name="{{view.icon}}"></pm-icon></div>
      </template>
    </pm-carousel>
    <form class="pm-stack pm-gap-5" method="post" novalidate data-ref="form">
      <div class="pm-stack pm-gap-2">
        <div><pm-badge tone="success" data-ref="stock">In stock</pm-badge></div>
        <h1 class="pm-text-3xl pm-heading">{{name}}</h1>
        <div class="pm-cluster"><pm-rating label="Average rating" value="{{average}}" readonly size="sm" data-ref="average"></pm-rating><a href="#reviews" class="pm-text-sm" data-ref="review-text">{{reviewText}}</a></div>
        <p class="pm-text-2xl pm-weight-semibold pm-tabular" data-ref="price">{{price}}</p>
      </div>
      <p class="pm-muted">{{blurb}}</p>
      <div class="pm-stack pm-gap-2">
        <span class="pm-text-sm pm-weight-medium" aria-hidden="true">Colour</span>
        <pm-segmented name="colour" label="Colour" value="{{colour}}" data-ref="colour">
          <template each="colours" as="option">
            <pm-segment value="{{option.value}}">{{option.label}}</pm-segment>
          </template>
        </pm-segmented>
      </div>
      <div class="pm-stack pm-gap-2">
        <span class="pm-text-sm pm-weight-medium" aria-hidden="true">Size</span>
        <pm-segmented name="size" label="Size" value="{{size}}" data-ref="size">
          <template each="sizes" as="option">
            <pm-segment value="{{option.value}}">{{option.label}}</pm-segment>
          </template>
        </pm-segmented>
        <span class="pm-text-sm pm-muted" data-ref="fits">{{fits}}</span>
      </div>
      <div class="pm-cluster pm-items-end">
        <pm-number-input size="lg" name="quantity" label="Quantity" value="1" min="1" max="10" data-ref="quantity"></pm-number-input>
        <div class="pm-action-bar pm-grow">
          <pm-button class="pm-grow" type="submit" size="lg" icon-start="shopping-cart" data-ref="add">Add to cart</pm-button>
          <pm-toggle class="pm-shrink-0" size="lg" label="Save for later" data-ref="save"><pm-icon name="heart"></pm-icon></pm-toggle>
        </div>
      </div>
      <pm-list bordered divided label="Delivery and returns">
        <pm-list-item icon-start="truck" heading="Free delivery from $250" description="Order before 3 pm and it leaves today"></pm-list-item>
        <pm-list-item icon-start="rotate-ccw" heading="Free returns for 30 days" description="Hand it in at any post office"></pm-list-item>
      </pm-list>
    </form>
  </div>
  <pm-tabs label="About the {{name}}" data-ref="tabs">
    <pm-tab>Details</pm-tab>
    <pm-tab id="reviews">Reviews</pm-tab>
    <pm-tab-panel>
      <pm-description-list class="pm-measure" divided label="Details">
        <template each="specs" as="spec">
          <pm-description-item label="{{spec.label}}">{{spec.value}}</pm-description-item>
        </template>
      </pm-description-list>
    </pm-tab-panel>
    <pm-tab-panel>
      <div class="pm-stack">
        <div class="pm-filter-bar">
          <pm-segmented label="Show reviews" value="all" size="sm" data-ref="filter">
            <pm-segment value="all">All</pm-segment>
            <pm-segment value="5">5 stars</pm-segment>
            <pm-segment value="4">4 stars</pm-segment>
            <pm-segment value="low">3 or fewer</pm-segment>
          </pm-segmented>
          <span class="pm-spacer"></span>
          <pm-button variant="outline" tone="neutral" size="sm" icon-start="edit" data-action="write">Write a review</pm-button>
        </div>
        <div class="pm-grid" data-min="lg" data-ref="reviews">
          <template each="reviews" as="review">
            <pm-card size="sm" data-rating="{{review.rating}}">
              <div class="pm-stack pm-gap-2">
                <div class="pm-cluster"><pm-rating label="Rating by {{review.name}}" value="{{review.rating}}" readonly size="sm"></pm-rating><span class="pm-spacer"></span><span class="pm-text-xs pm-muted">{{review.date}}</span></div>
                <strong>{{review.title}}</strong>
                <p class="pm-text-sm pm-muted">{{review.text}}</p>
                <span class="pm-text-sm">{{review.name}}</span>
              </div>
            </pm-card>
          </template>
        </div>
        <pm-empty-state icon="star" heading="No reviews with this rating" bordered data-ref="no-reviews" hidden></pm-empty-state>
      </div>
    </pm-tab-panel>
  </pm-tabs>
</main>
${storeFooter}
</div>
<pm-dialog heading="Write a review" data-ref="review-dialog">
  <form class="pm-stack" method="post" novalidate id="review-form" data-ref="review-form">
    <pm-rating name="rating" label="Your rating" hint="1 star: not for me. 5 stars: I would buy it again." required data-ref="new-rating"></pm-rating>
    <pm-input name="name" label="Your name" autocomplete="name" required data-ref="new-name"></pm-input>
    <pm-input name="title" label="Title" required data-ref="new-title"></pm-input>
    <pm-textarea name="text" label="Review" rows="4" maxlength="500" show-count required data-ref="new-text"></pm-textarea>
  </form>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="cancel-review">Cancel</pm-button>
  <pm-button slot="footer" type="submit" form="review-form">Publish</pm-button>
</pm-dialog>`;

export const product = definePattern({
  id: 'product',
  title: 'Product page',
  category: 'Commerce',
  tags: ['store', 'product', 'gallery', 'reviews', 'cart'],
  description: 'A product whose price and stock follow the colour and size, a quantity that respects stock, add to cart with undo, and reviews to filter and write.',
  source: page,
  data,
  behavior: setup,
});
