import { storeFooter, storeHeader } from '../store';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-shell">
${storeHeader('{{items}}')}
<main class="pm-site-section" data-space="sm">
  <div class="pm-page-header">
    <div>
      <h1 class="pm-page-title">Your cart</h1>
      <p class="pm-muted" data-ref="count">{{itemsText}}</p>
    </div>
    <pm-button variant="link" icon-start="arrow-left" href="/bags">Keep shopping</pm-button>
  </div>
  <div class="pm-split" data-side="end" style="--pm-side: 22rem" data-ref="content">
    <div class="pm-stack">
      <pm-card>
        <div class="pm-stack">
          <pm-list label="Items in the cart" divided data-ref="lines">
            <template each="lines" as="line">
              <pm-list-item heading="{{line.name}}" description="{{line.variant}} · {{line.each}}" data-id="{{line.id}}">
                <div slot="start" class="pm-art" data-size="sm" data-tone="{{line.tone}}" aria-hidden="true"><pm-icon name="{{line.icon}}"></pm-icon></div>
                <div slot="end" class="pm-stack pm-gap-1 pm-items-end">
                  <div class="pm-cluster pm-gap-1">
                    <pm-number-input label="Quantity of {{line.name}}" hide-label size="sm" min="1" max="{{line.max}}" value="{{line.value}}" data-quantity></pm-number-input>
                    <pm-button variant="ghost" tone="neutral" size="sm" icon icon-start="bookmark" label="Save {{line.name}} for later" data-action="save"></pm-button>
                    <pm-button variant="ghost" tone="neutral" size="sm" icon icon-start="trash" label="Remove {{line.name}}" data-action="remove"></pm-button>
                  </div>
                  <strong class="pm-tabular" data-total>{{line.total}}</strong>
                </div>
              </pm-list-item>
            </template>
          </pm-list>
          <div class="pm-stack pm-gap-2">
            <pm-progress label="Progress to free delivery" hide-label value="{{progress}}" max="100" data-ref="progress"></pm-progress>
            <p class="pm-text-sm pm-muted" data-ref="missing">{{missing}}</p>
          </div>
        </div>
      </pm-card>
      <pm-card heading="Saved for later" data-ref="saved-card" hidden>
        <pm-list label="Saved for later" divided data-ref="saved"></pm-list>
      </pm-card>
    </div>
    <aside class="pm-sticky-side" aria-label="Order summary" style="--pm-sticky-top: 5rem">
      <pm-card heading="Summary">
        <div class="pm-stack">
          <pm-radio-group label="Delivery" value="{{choice}}" data-ref="delivery">
            <template each="deliveries" as="option">
              <pm-radio value="{{option.value}}" description="{{option.description}}">{{option.label}}</pm-radio>
            </template>
          </pm-radio-group>
          <form class="pm-cluster pm-items-start" method="post" novalidate data-ref="code-form">
            <pm-input class="pm-grow" name="code" label="Discount code" hide-label placeholder="Discount code" size="sm" autocomplete="off" data-ref="code"></pm-input>
            <pm-button type="submit" variant="outline" tone="neutral" size="sm">Apply</pm-button>
          </form>
          <div data-ref="applied" hidden><pm-tag tone="success" icon-start="tag" removable data-ref="applied-tag"></pm-tag></div>
          <pm-divider></pm-divider>
          <div class="pm-stack pm-gap-2">
            <div class="pm-cluster pm-justify-between"><span class="pm-muted">Subtotal</span><span class="pm-tabular" data-ref="subtotal">{{subtotal}}</span></div>
            <div class="pm-cluster pm-justify-between" data-ref="discount-row" hidden><span class="pm-muted">Discount</span><span class="pm-tabular pm-text-success" data-ref="discount"></span></div>
            <div class="pm-cluster pm-justify-between"><span class="pm-muted">Delivery</span><span class="pm-tabular" data-ref="shipping">{{delivery}}</span></div>
            <div class="pm-cluster pm-justify-between pm-text-lg pm-weight-semibold"><span>Total</span><span class="pm-tabular" data-ref="total">{{total}}</span></div>
          </div>
          <div class="pm-action-bar"><pm-button class="pm-full" size="lg" icon-start="lock" href="/checkout" data-ref="checkout">Check out</pm-button></div>
          <p class="pm-text-xs pm-muted">Taxes are included. Free returns for 30 days.</p>
        </div>
      </pm-card>
    </aside>
  </div>
  <pm-empty-state icon="shopping-cart" heading="Your cart is empty" description="Things you add appear here." bordered data-ref="empty" hidden>
    <pm-button href="/bags">Browse bags</pm-button>
  </pm-empty-state>
</main>
${storeFooter}
</div>`;

export const cart = definePattern({
  id: 'cart',
  title: 'Shopping cart',
  category: 'Commerce',
  tags: ['store', 'cart', 'totals', 'discount'],
  description: 'A cart whose totals follow quantities, delivery and a discount code: remove with undo, save for later, progress to free delivery, an empty state.',
  source: page,
  data,
  behavior: setup,
});
