import { phoneApp } from '../phone';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-stack pm-gap-6" data-state="ready" data-ref="region">
  <header class="pm-page-header">
    <div>
      <h1 class="pm-page-title">{{restaurant.name}}</h1>
      <p class="pm-text-sm pm-muted">{{restaurant.kind}} · {{restaurant.distance}} · smallest order {{minimum}}</p>
    </div>
    <div class="pm-cluster pm-gap-2"><pm-rating label="Average rating" value="{{restaurant.rating}}" readonly size="sm"></pm-rating><span class="pm-text-sm pm-muted">{{restaurant.ratingText}}</span></div>
  </header>
  <div class="pm-cluster pm-justify-between">
    <pm-segmented label="How you get your order" value="{{mode}}" data-ref="mode">
      <pm-segment value="delivery">Delivery</pm-segment>
      <pm-segment value="pickup">Pick-up</pm-segment>
    </pm-segmented>
    <span class="pm-cluster pm-gap-1 pm-text-sm pm-muted"><pm-icon name="clock"></pm-icon><span data-ref="eta">{{eta}}</span></span>
  </div>
  <pm-input type="search" label="Search the menu" hide-label placeholder="Search the menu" icon-start="search" clearable data-ref="search"></pm-input>
  <pm-segmented data-show="ready" label="Menu sections" value="popular" size="sm" data-ref="jump">
    <template each="menu" as="section">
      <pm-segment value="{{section.id}}">{{section.title}}</pm-segment>
    </template>
  </pm-segmented>
  <div class="pm-stack pm-gap-6">
    <template each="menu" as="section">
      <section class="pm-section" data-show="ready" data-section="{{section.id}}" data-title="{{section.title}}" aria-labelledby="menu-{{section.id}}">
        <h2 class="pm-section-title" id="menu-{{section.id}}">{{section.title}}</h2>
        <pm-list label="{{section.title}}" divided>
          <template each="section.dishes" as="dish">
            <pm-list-item heading="{{dish.name}}" data-dish="{{dish.id}}">
              <div slot="start" class="pm-art" data-size="sm" data-tone="{{dish.tone}}" aria-hidden="true"><pm-icon name="{{dish.icon}}"></pm-icon></div>
              <span class="pm-text-sm pm-muted">{{dish.detail}}</span>
              <div slot="end" class="pm-cluster pm-gap-2">
                <span class="pm-tabular pm-text-sm">{{dish.priceText}}</span>
                <pm-indicator count="0" label="{count} in your order" data-count="{{dish.id}}"><pm-button size="sm" variant="soft" icon icon-start="plus" label="Add {{dish.name}}" data-action="add" data-id="{{dish.id}}"></pm-button></pm-indicator>
              </div>
            </pm-list-item>
          </template>
        </pm-list>
      </section>
    </template>
    <div class="pm-stack" data-show="loading" role="status" aria-label="Loading the menu">
      <pm-skeleton shape="text" lines="1"></pm-skeleton>
      <pm-skeleton height="12rem"></pm-skeleton>
      <pm-skeleton height="8rem"></pm-skeleton>
    </div>
    <pm-empty-state data-show="empty" bordered icon="search" heading="No dish matches" heading-level="2" description="Try another word, such as pizza, vegan or coffee.">
      <pm-button variant="outline" tone="neutral" data-action="clear-search">Clear the search</pm-button>
    </pm-empty-state>
    <pm-alert live data-show="error" tone="danger" heading="The menu could not be loaded">
      Check your connection. Your order is kept.
      <pm-button slot="actions" size="sm" tone="danger" variant="outline" data-action="retry">Try again</pm-button>
    </pm-alert>
  </div>
  <div class="pm-action-bar" data-pinned data-ref="cart-bar" hidden>
    <pm-button class="pm-grow" size="lg" icon-start="shopping-bag" data-action="open-cart"><span data-ref="bar-text">View order</span></pm-button>
  </div>
</div>`;

const actions = `<pm-indicator slot="end" count="0" label="{count} items in your order" data-ref="cart-count"><pm-button variant="ghost" tone="neutral" icon icon-start="shopping-bag" label="Your order" data-action="open-cart"></pm-button></pm-indicator>`;

const sheet = `<pm-drawer mobile heading="Your order" description="{{restaurant.name}}" data-ref="cart">
  <div class="pm-stack" data-ref="cart-full" hidden>
    <pm-list label="Dishes in your order" divided data-ref="lines"></pm-list>
    <pm-textarea label="Note for the kitchen" rows="2" maxlength="140" placeholder="Allergies, no onions, ring the bell twice" data-ref="note"></pm-textarea>
    <pm-divider></pm-divider>
    <div class="pm-stack pm-gap-2">
      <div class="pm-cluster pm-justify-between"><span class="pm-muted">Subtotal</span><span class="pm-tabular" data-ref="subtotal">$0.00</span></div>
      <div class="pm-cluster pm-justify-between"><span class="pm-muted">Delivery</span><span class="pm-tabular" data-ref="delivery">{{deliveryFee}}</span></div>
      <div class="pm-cluster pm-justify-between"><span class="pm-muted">Service</span><span class="pm-tabular" data-ref="service">$0.00</span></div>
      <div class="pm-cluster pm-justify-between pm-text-lg pm-weight-semibold"><span>Total</span><span class="pm-tabular" data-ref="total">$0.00</span></div>
    </div>
    <pm-alert live tone="warning" data-ref="short" hidden><span data-ref="short-text"></span></pm-alert>
  </div>
  <pm-empty-state icon="shopping-bag" heading="Your order is empty" description="Add dishes from the menu with the + buttons." data-ref="cart-empty">
    <pm-button variant="outline" tone="neutral" data-action="close-cart">Back to the menu</pm-button>
  </pm-empty-state>
  <pm-button slot="footer" class="pm-full" size="lg" disabled data-action="checkout" data-ref="checkout">Place order · <span data-ref="sheet-total">$0.00</span></pm-button>
</pm-drawer>`;

export const food = definePattern({
  id: 'food',
  title: 'Food order',
  category: 'Phone',
  app: true,
  tags: ['phone', 'menu', 'cart', 'bottom sheet', 'search', 'states'],
  description: 'A phone-first menu: delivery or pick-up, jump between sections, search, add dishes, and an order sheet with quantities, totals and a smallest order.',
  states: ['loading', 'empty', 'error'],
  source: phoneApp('food', page, { actions, after: sheet }),
  data,
  behavior: setup,
});
