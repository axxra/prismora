import { storeFooter, storeHeader } from '../store';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-shell">
${storeHeader('{{items}}')}
<main class="pm-site-section" data-space="sm">
  <div class="pm-stack" data-ref="flow">
    <h1 class="pm-page-title">Checkout</h1>
    <div class="pm-step-header">
      <span class="pm-step-count" data-ref="step-count">Step 1 of 3</span>
      <span class="pm-step-next" data-ref="step-next">Next: Delivery</span>
      <pm-progress label="Checkout progress" hide-label size="sm" value="1" max="3" data-ref="step-progress"></pm-progress>
    </div>
    <pm-steps label="Checkout steps" current="0" clickable data-ref="steps">
      <pm-step label="Details" description="Contact and address"></pm-step>
      <pm-step label="Delivery"></pm-step>
      <pm-step label="Payment"></pm-step>
    </pm-steps>
    <div class="pm-split" data-side="end" style="--pm-side: 22rem; --pm-gap: var(--pm-space-8)">
      <div class="pm-stack">
        <form class="pm-stack" method="post" novalidate data-step="0">
          <h2 class="pm-section-title">Contact and address</h2>
          <pm-input name="email" label="Email" type="email" autocomplete="email" icon-start="mail" required hint="For the receipt and delivery updates." data-field="email"></pm-input>
          <pm-input name="name" label="Full name" autocomplete="shipping name" required data-field="name"></pm-input>
          <pm-input name="address" label="Address" autocomplete="shipping street-address" required data-field="address"></pm-input>
          <div class="pm-field-row">
            <pm-input name="city" label="City" autocomplete="shipping address-level2" required data-field="city"></pm-input>
            <pm-input name="postcode" label="Postcode" autocomplete="shipping postal-code" required data-field="postcode"></pm-input>
          </div>
          <pm-select name="country" label="Country" autocomplete="shipping country" options="{{countries}}" value="{{country}}" data-field="country"></pm-select>
          <div class="pm-action-bar pm-justify-end"><pm-button type="submit" icon-end="arrow-right">Continue to delivery</pm-button></div>
        </form>
        <form class="pm-stack" method="post" novalidate data-step="1" hidden>
          <h2 class="pm-section-title">Delivery</h2>
          <pm-radio-group name="delivery" label="How should it arrive?" variant="card" value="{{choice}}" data-ref="delivery">
            <template each="deliveries" as="option">
              <pm-radio value="{{option.value}}" description="{{option.description}}">{{option.label}}</pm-radio>
            </template>
          </pm-radio-group>
          <pm-checkbox name="neighbour" label="Leave it with a neighbour if I am out" data-ref="neighbour"></pm-checkbox>
          <div class="pm-action-bar pm-justify-between">
            <pm-button variant="ghost" tone="neutral" icon-start="arrow-left" data-action="back">Back</pm-button>
            <pm-button type="submit" icon-end="arrow-right">Continue to payment</pm-button>
          </div>
        </form>
        <form class="pm-stack" method="post" novalidate data-step="2" hidden>
          <h2 class="pm-section-title">Payment</h2>
          <template if="demo">
            <pm-alert tone="info" icon="info">{{demo}}</pm-alert>
          </template>
          <pm-card size="sm">
            <div class="pm-cluster pm-items-start">
              <span class="pm-stack pm-gap-0 pm-grow pm-text-sm"><strong data-ref="to-name"></strong><span class="pm-muted" data-ref="to-address"></span><span class="pm-muted" data-ref="to-delivery"></span></span>
              <pm-button variant="link" size="sm" data-action="edit">Change</pm-button>
            </div>
          </pm-card>
          <pm-input label="Name on the card" autocomplete="cc-name" required data-field="card-name"></pm-input>
          <pm-input label="Card number" inputmode="numeric" autocomplete="cc-number" mask="9999 9999 9999 9999 999" placeholder="1234 1234 1234 1234" icon-start="credit-card" required data-field="card-number"></pm-input>
          <div class="pm-field-row">
            <pm-input label="Expires" inputmode="numeric" autocomplete="cc-exp" mask="99/99" placeholder="MM/YY" required data-field="card-exp"></pm-input>
            <pm-input label="Security code" inputmode="numeric" autocomplete="cc-csc" mask="9999" placeholder="123" required data-field="card-code"></pm-input>
          </div>
          <pm-alert live tone="danger" heading="The payment did not go through" data-ref="failed" hidden>Check the card and your connection, then try again.</pm-alert>
          <div class="pm-action-bar pm-justify-between">
            <pm-button size="lg" variant="ghost" tone="neutral" icon-start="arrow-left" data-action="back">Back</pm-button>
            <pm-button type="submit" size="lg" icon-start="lock" data-ref="pay">Pay <span data-ref="pay-total">{{total}}</span></pm-button>
          </div>
          <p class="pm-text-xs pm-muted">Your payment is encrypted. You can return the order within 30 days.</p>
        </form>
      </div>
      <aside class="pm-sticky-side" aria-label="Order summary" style="--pm-sticky-top: 5rem">
        <pm-card heading="Your order">
          <div class="pm-stack">
            <ul class="pm-stack" role="list" aria-label="Items">
              <template each="lines" as="line">
                <li class="pm-cluster pm-items-start">
                  <div class="pm-art" data-size="sm" data-tone="{{line.tone}}" aria-hidden="true"><pm-icon name="{{line.icon}}"></pm-icon></div>
                  <span class="pm-stack pm-gap-0 pm-grow"><strong>{{line.name}}</strong><span class="pm-text-sm pm-muted">{{line.variant}}</span></span>
                  <span class="pm-tabular pm-shrink-0">{{line.total}}</span>
                </li>
              </template>
            </ul>
            <pm-divider></pm-divider>
            <div class="pm-stack pm-gap-2">
              <div class="pm-cluster pm-justify-between"><span class="pm-muted">Subtotal</span><span class="pm-tabular">{{subtotal}}</span></div>
              <div class="pm-cluster pm-justify-between"><span class="pm-muted">Delivery</span><span class="pm-tabular" data-ref="shipping">{{shipping}}</span></div>
              <div class="pm-cluster pm-justify-between pm-text-lg pm-weight-semibold"><span>Total</span><span class="pm-tabular" data-ref="total">{{total}}</span></div>
            </div>
          </div>
        </pm-card>
      </aside>
    </div>
  </div>
  <pm-result class="pm-measure" status="success" heading="Thank you. Your order is placed." heading-level="1" data-ref="done" hidden>
    <pm-button href="/track" icon-end="arrow-right">Track the order</pm-button>
    <pm-button variant="ghost" tone="neutral" href="/bags">Keep shopping</pm-button>
  </pm-result>
</main>
${storeFooter}
</div>`;

export const checkout = definePattern({
  id: 'checkout',
  title: 'Checkout',
  category: 'Commerce',
  tags: ['store', 'checkout', 'steps', 'form', 'validation', 'payment'],
  description: 'Checkout in three checked steps: contact and address, delivery that changes the total, and a card form, ending in a confirmation with the order number.',
  source: page,
  data,
  behavior: setup,
});
