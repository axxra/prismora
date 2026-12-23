import { storeFooter, storeHeader } from '../store';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-shell">
${storeHeader('{{cart}}')}
<main>
  <section class="pm-hero" aria-labelledby="shop-title">
    <pm-tag icon-start="leaf" tone="success">New: the winter range in recycled canvas</pm-tag>
    <h1 id="shop-title" class="pm-display">Bags made to be carried for decades</h1>
    <p class="pm-lead">Waterproof, repairable and made in Portugal. Every bag comes with free repairs for life.</p>
    <div class="pm-cluster pm-justify-center">
      <pm-button size="lg" href="/bags" icon-end="arrow-right">Shop bags</pm-button>
      <pm-button size="lg" variant="outline" tone="neutral" href="/sale">See the sale</pm-button>
    </div>
  </section>
  <section class="pm-site-section" data-space="sm" aria-labelledby="departments-title">
    <h2 id="departments-title" class="pm-section-title">Shop by department</h2>
    <div class="pm-grid" data-min="sm" data-fit>
      <template each="departments" as="d">
        <pm-card size="sm">
          <div class="pm-feature">
            <span class="pm-feature-icon" data-tone="{{d.tone}}"><pm-icon name="{{d.icon}}"></pm-icon></span>
            <h3><a href="{{d.href}}">{{d.title}}</a></h3>
            <p>{{d.text}}</p>
            <span class="pm-text-xs pm-muted">{{d.count}}</span>
          </div>
        </pm-card>
      </template>
    </div>
  </section>
  <section class="pm-site-section" data-space="sm" aria-labelledby="featured-title">
    <div class="pm-section-header">
      <h2 id="featured-title" class="pm-section-title">Popular this week</h2>
      <pm-segmented label="Department" value="all" size="sm" data-ref="filter">
        <template each="filters" as="f">
          <pm-segment value="{{f.value}}">{{f.label}}</pm-segment>
        </template>
      </pm-segmented>
    </div>
    <div class="pm-grid" style="--pm-grid-min: max(10rem, 15%)" data-ref="featured">
      <template each="products" as="p">
        <pm-card size="sm" data-department="{{p.department}}">
          <div class="pm-stack pm-gap-3">
            <div class="pm-art" data-tone="{{p.tone}}" role="img" aria-label="{{p.name}}, {{p.variant}}"><pm-icon name="{{p.icon}}"></pm-icon></div>
            <div class="pm-stack pm-gap-1">
              <div class="pm-cluster pm-justify-between">
                <h3 class="pm-section-title"><a href="/bags/{{p.id}}">{{p.name}}</a></h3>
                <template if="p.badge">
                  <pm-badge tone="{{p.badgeTone}}">{{p.badge}}</pm-badge>
                </template>
              </div>
              <span class="pm-text-sm pm-muted">{{p.variant}}</span>
              <pm-rating label="Rated {{p.rating}} of 5" value="{{p.rating}}" readonly size="sm"></pm-rating>
              <strong class="pm-text-lg pm-tabular">{{p.priceText}}</strong>
            </div>
          </div>
          <div slot="footer" class="pm-cluster pm-full">
            <pm-button class="pm-grow" size="sm" icon-start="shopping-cart" data-action="add" data-id="{{p.id}}">Add</pm-button>
            <pm-toggle size="sm" label="Save {{p.name}}" data-save="{{p.id}}"><pm-icon name="heart"></pm-icon></pm-toggle>
          </div>
        </pm-card>
      </template>
    </div>
  </section>
  <section class="pm-site-section" data-space="sm" aria-labelledby="arrivals-title">
    <div class="pm-section-header">
      <h2 id="arrivals-title" class="pm-section-title">Just in</h2>
      <pm-button variant="link" icon-end="arrow-right" href="/bags">See everything new</pm-button>
    </div>
    <pm-scroll-area label="New arrivals" orientation="horizontal" edges="shadow">
      <ul class="pm-scroll-x" role="list">
        <template each="arrivals" as="a">
          <li>
            <pm-card size="sm">
              <div class="pm-stack pm-gap-2">
                <div class="pm-art" data-tone="{{a.tone}}" role="img" aria-label="{{a.name}}"><pm-icon name="{{a.icon}}"></pm-icon></div>
                <a href="/bags/{{a.id}}" class="pm-weight-medium">{{a.name}}</a>
                <span class="pm-text-sm pm-muted pm-tabular">{{a.priceText}}</span>
              </div>
            </pm-card>
          </li>
        </template>
      </ul>
    </pm-scroll-area>
  </section>
  <section class="pm-site-section" data-space="sm" aria-label="Why Fieldnote">
    <pm-card surface="gradient">
      <div class="pm-stack pm-gap-6">
        <div class="pm-cluster pm-justify-between">
          <div class="pm-stack pm-gap-1">
            <h2 class="pm-section-title">Winter sale: 20% off everything</h2>
            <p class="pm-muted">Until Sunday. Enter the code in your cart.</p>
          </div>
          <div class="pm-cluster pm-gap-2">
            <code class="pm-text-lg pm-weight-semibold">{{promoCode}}</code>
            <pm-copy-button value="{{promoCode}}" label="Copy the code" show-label size="sm" variant="outline"></pm-copy-button>
          </div>
        </div>
        <ul class="pm-grid" data-min="sm" data-fit role="list">
          <template each="perks" as="perk">
            <li class="pm-feature">
              <span class="pm-feature-icon"><pm-icon name="{{perk.icon}}"></pm-icon></span>
              <h3>{{perk.title}}</h3>
              <p>{{perk.text}}</p>
            </li>
          </template>
        </ul>
      </div>
    </pm-card>
  </section>
  <section class="pm-site-section" aria-labelledby="news-title">
    <div class="pm-cta">
      <h2 id="news-title">10% off your first order</h2>
      <p class="pm-lead">New colours, repairs and stories from the workshop, once a month.</p>
      <form class="pm-cluster pm-justify-center pm-items-start" method="post" data-ref="signup" novalidate>
        <pm-input type="email" name="email" label="Email" hide-label placeholder="you@example.com" autocomplete="email" required data-ref="email"></pm-input>
        <pm-button type="submit" data-ref="submit">Subscribe</pm-button>
      </form>
      <pm-alert live tone="danger" heading="You are not subscribed yet" data-ref="failed" hidden>Check your connection and try again.</pm-alert>
      <pm-result status="success" heading="Check your inbox" heading-level="3" data-ref="done" hidden>
        <pm-button variant="link" data-action="again">Use another address</pm-button>
      </pm-result>
    </div>
  </section>
</main>
${storeFooter}
</div>`;

export const storefront = definePattern({
  id: 'storefront',
  title: 'Store home',
  category: 'Commerce',
  tags: ['store', 'shop', 'home', 'products', 'newsletter'],
  description: 'A shop front: hero, departments, popular products to filter, save and add to the cart with undo, new arrivals to scroll, a promo code and a newsletter.',
  source: page,
  data,
  behavior: setup,
});
