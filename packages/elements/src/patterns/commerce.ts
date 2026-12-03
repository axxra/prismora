import type { Pattern } from './types';

const storeHeader = `<header class="pm-app-bar">
    <a href="/" class="pm-cluster pm-weight-bold" style="color: inherit; text-decoration: none"><pm-icon name="gift" style="color: var(--pm-color-accent-text)"></pm-icon>Fieldnote</a>
    <span class="pm-spacer"></span>
    <pm-indicator count="2" tone="accent" label="{count} items"><pm-button variant="ghost" tone="neutral" icon icon-start="shopping-cart" label="Cart" href="/checkout"></pm-button></pm-indicator>
  </header>`;

export const product: Pattern = {
  id: 'product',
  title: 'Product page',
  category: 'Commerce',
  description: 'Store product detail with an image carousel, rating, colour and size choice, quantity, add to cart, delivery info and reviews.',
  html: `<div class="pm-stack" style="--pm-gap: 0; min-block-size: 100dvh">
  ${storeHeader}
  <main class="pm-container pm-stack" style="--pm-gap: var(--pm-space-8); padding-block: var(--pm-space-6)">
    <pm-breadcrumb label="Breadcrumb">
      <pm-breadcrumb-item href="/">Shop</pm-breadcrumb-item>
      <pm-breadcrumb-item href="/">Bags</pm-breadcrumb-item>
      <pm-breadcrumb-item current>Field backpack</pm-breadcrumb-item>
    </pm-breadcrumb>
    <div class="pm-split" style="--pm-side: 22rem; --pm-gap: var(--pm-space-8)">
      <pm-carousel label="Product photos">
        <div role="img" aria-label="Backpack, front view" style="aspect-ratio: 4 / 3; border-radius: var(--pm-radius-lg); background: linear-gradient(135deg in oklch, var(--pm-color-accent-solid), var(--pm-color-secondary-solid))"></div>
        <div role="img" aria-label="Backpack, side view" style="aspect-ratio: 4 / 3; border-radius: var(--pm-radius-lg); background: linear-gradient(200deg in oklch, var(--pm-color-secondary-solid), var(--pm-color-info-solid))"></div>
        <div role="img" aria-label="Backpack, inside pockets" style="aspect-ratio: 4 / 3; border-radius: var(--pm-radius-lg); background: linear-gradient(20deg in oklch, var(--pm-color-success-solid), var(--pm-color-accent-solid))"></div>
      </pm-carousel>
      <form class="pm-stack" method="post" action="/cart" style="--pm-gap: var(--pm-space-5)">
        <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
          <pm-badge tone="success">In stock</pm-badge>
          <h1 class="pm-text-3xl pm-heading">Field backpack, 24 L</h1>
          <div class="pm-cluster"><pm-rating label="Average rating" value="4.5" readonly size="sm"></pm-rating><a href="#reviews" class="pm-text-sm">128 reviews</a></div>
          <p class="pm-text-2xl pm-weight-semibold">$129</p>
        </div>
        <p class="pm-muted">Waterproof recycled canvas, a padded laptop sleeve and a lifetime warranty. Fits under an aeroplane seat.</p>
        <pm-segmented label="Colour" name="colour" value="violet">
          <pm-segment value="violet">Violet</pm-segment>
          <pm-segment value="teal">Teal</pm-segment>
          <pm-segment value="sand">Sand</pm-segment>
        </pm-segmented>
        <pm-toggle-group label="Size" name="size" value="m" required>
          <pm-toggle value="s">S</pm-toggle>
          <pm-toggle value="m">M</pm-toggle>
          <pm-toggle value="l">L</pm-toggle>
        </pm-toggle-group>
        <div class="pm-cluster" style="align-items: end">
          <pm-number-input label="Quantity" name="qty" value="1" min="1" max="10" style="inline-size: 9rem"></pm-number-input>
          <pm-button type="submit" size="lg" icon-start="shopping-cart" style="flex: 1">Add to cart</pm-button>
          <pm-button variant="outline" tone="neutral" size="lg" icon icon-start="heart" label="Save for later"></pm-button>
        </div>
        <pm-list bordered divided label="Delivery and returns">
          <pm-list-item icon-start="box" heading="Free delivery" description="Arrives Thu 5 Dec, order within 3 h"></pm-list-item>
          <pm-list-item icon-start="rotate-ccw" heading="Free 30-day returns" description="Drop off at any post office"></pm-list-item>
        </pm-list>
      </form>
    </div>
    <section id="reviews" class="pm-stack" aria-labelledby="reviews-title">
      <div class="pm-cluster"><h2 id="reviews-title" class="pm-text-2xl pm-heading">Reviews</h2><span class="pm-spacer"></span><pm-button variant="outline" tone="neutral" size="sm" icon-start="edit">Write a review</pm-button></div>
      <div class="pm-grid" style="--pm-grid-min: 18rem">
        <pm-card size="sm"><div class="pm-cluster"><pm-avatar name="Grace Hopper" size="sm"></pm-avatar><span class="pm-weight-medium">Grace H.</span><span class="pm-spacer"></span><pm-rating label="Grace's rating" value="5" readonly size="sm"></pm-rating></div><p class="pm-text-sm">Survived a week of rain in the Highlands. Everything inside stayed dry.</p></pm-card>
        <pm-card size="sm"><div class="pm-cluster"><pm-avatar name="Alan Turing" size="sm"></pm-avatar><span class="pm-weight-medium">Alan T.</span><span class="pm-spacer"></span><pm-rating label="Alan's rating" value="4" readonly size="sm"></pm-rating></div><p class="pm-text-sm">Great pockets. The straps take a few days to soften.</p></pm-card>
      </div>
    </section>
  </main>
</div>`,
};

export const checkout: Pattern = {
  id: 'checkout',
  title: 'Checkout',
  category: 'Commerce',
  description: 'Checkout steps with contact and shipping forms, delivery options, payment method, discount code and a sticky order summary.',
  html: `<div class="pm-stack" style="--pm-gap: 0; min-block-size: 100dvh">
  ${storeHeader}
  <main class="pm-container pm-stack" style="--pm-gap: var(--pm-space-6); padding-block: var(--pm-space-6)">
    <h1 class="pm-text-3xl pm-heading">Checkout</h1>
    <pm-steps label="Checkout progress" current="1">
      <pm-step label="Cart" description="2 items"></pm-step>
      <pm-step label="Details" description="Contact and delivery"></pm-step>
      <pm-step label="Payment"></pm-step>
    </pm-steps>
    <div class="pm-split" data-side="end" style="--pm-side: 20rem; --pm-gap: var(--pm-space-8)">
      <form class="pm-stack" method="post" action="/orders" style="--pm-gap: var(--pm-space-6)">
        <section class="pm-stack" aria-labelledby="contact-title">
          <h2 id="contact-title" class="pm-text-lg pm-heading">Contact</h2>
          <pm-input label="Email" type="email" name="email" autocomplete="email" required hint="For the receipt and delivery updates."></pm-input>
          <pm-input label="Phone" type="tel" name="tel" autocomplete="tel" inputmode="tel"></pm-input>
        </section>
        <section class="pm-stack" aria-labelledby="ship-title">
          <h2 id="ship-title" class="pm-text-lg pm-heading">Delivery address</h2>
          <pm-input label="Full name" name="name" autocomplete="shipping name" required></pm-input>
          <pm-input label="Address" name="address" autocomplete="shipping street-address" required></pm-input>
          <div class="pm-switcher" style="--pm-switch-at: 30rem">
            <pm-input label="City" name="city" autocomplete="shipping address-level2" required></pm-input>
            <pm-input label="Postcode" name="postcode" autocomplete="shipping postal-code" required></pm-input>
            <pm-select label="Country" name="country" autocomplete="shipping country" value="GB"><option value="GB">United Kingdom</option><option value="IN">India</option><option value="US">United States</option><option value="DE">Germany</option></pm-select>
          </div>
          <pm-radio-group label="Delivery" name="delivery" value="standard">
            <pm-radio value="standard">Standard · free · 3–5 days</pm-radio>
            <pm-radio value="express">Express · $9 · next day</pm-radio>
            <pm-radio value="pickup">Pick up in store · free · today</pm-radio>
          </pm-radio-group>
        </section>
        <section class="pm-stack" aria-labelledby="pay-title">
          <h2 id="pay-title" class="pm-text-lg pm-heading">Payment</h2>
          <pm-segmented label="Payment method" name="method" value="card" full>
            <pm-segment value="card">Card</pm-segment>
            <pm-segment value="wallet">Wallet</pm-segment>
            <pm-segment value="bank">Bank transfer</pm-segment>
          </pm-segmented>
          <pm-input label="Card number" name="cc" autocomplete="cc-number" inputmode="numeric" icon-start="credit-card" required></pm-input>
          <div class="pm-switcher" style="--pm-switch-at: 24rem">
            <pm-input label="Expiry (MM/YY)" name="exp" autocomplete="cc-exp" placeholder="MM/YY" required></pm-input>
            <pm-input label="Security code" name="cvc" autocomplete="cc-csc" inputmode="numeric" maxlength="4" required></pm-input>
          </div>
          <pm-checkbox name="billing-same" checked label="Billing address is the same as delivery"></pm-checkbox>
        </section>
        <pm-button type="submit" size="lg" icon-start="lock">Pay $268</pm-button>
        <p class="pm-text-xs pm-muted">Payments are encrypted. You can cancel within 30 days.</p>
      </form>
      <aside class="pm-stack" aria-label="Order summary" style="position: sticky; inset-block-start: 5rem">
        <pm-card heading="Order summary">
          <pm-list divided label="Items">
            <pm-list-item heading="Field backpack, 24 L" description="Violet · M · qty 1"><span slot="end">$129</span></pm-list-item>
            <pm-list-item heading="Travel pouch set" description="Sand · qty 1"><span slot="end">$139</span></pm-list-item>
          </pm-list>
          <div class="pm-cluster" style="align-items: end">
            <pm-input label="Discount code" name="code" size="sm" style="flex: 1"></pm-input>
            <pm-button variant="outline" tone="neutral" size="sm">Apply</pm-button>
          </div>
          <pm-divider></pm-divider>
          <dl class="pm-stack" style="--pm-gap: var(--pm-space-2)">
            <div class="pm-cluster" style="justify-content: space-between"><dt class="pm-muted">Subtotal</dt><dd style="margin: 0">$268</dd></div>
            <div class="pm-cluster" style="justify-content: space-between"><dt class="pm-muted">Delivery</dt><dd style="margin: 0">Free</dd></div>
            <div class="pm-cluster pm-weight-semibold" style="justify-content: space-between"><dt>Total</dt><dd style="margin: 0">$268</dd></div>
          </dl>
        </pm-card>
      </aside>
    </div>
  </main>
</div>`,
};
