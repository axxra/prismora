/**
 * Header and footer shared by the store pages (product, cart, checkout): brand, departments, and the cart button
 * with its count. The pages find the count by `data-ref="cart-count"`.
 */
import { displayControls, displayDrawer } from './display-settings';

const LINKS: [href: string, label: string][] = [
  ['/bags', 'Bags'],
  ['/travel', 'Travel'],
  ['/accessories', 'Accessories'],
  ['/sale', 'Sale'],
];

/** The store header. `count` is the number of items in the cart at the start. */
export function storeHeader(count: string | number = 2): string {
  return `<header class="pm-site-header">
  <a href="/" class="pm-brand"><pm-icon name="shopping-bag"></pm-icon><span class="pm-brand-name">Fieldnote</span></a>
  <nav class="pm-site-nav" aria-label="Departments">
    ${LINKS.map(([href, label]) => `<a href="${href}">${label}</a>`).join('\n    ')}
  </nav>
  <div class="pm-site-actions">
    ${displayControls()}
    <pm-button class="pm-site-wide" variant="ghost" tone="neutral" size="sm" icon icon-start="user" label="Account" href="/sign-in"></pm-button>
    <pm-indicator count="${count}" label="{count} items in the cart" data-ref="cart-count"><pm-button variant="ghost" tone="neutral" size="sm" icon icon-start="shopping-cart" label="Cart" href="/cart"></pm-button></pm-indicator>
    <pm-button class="pm-site-menu" variant="ghost" tone="neutral" size="sm" icon icon-start="menu" label="Menu" popovertarget="store-menu" aria-haspopup="menu"></pm-button>
    <pm-menu id="store-menu">
      ${LINKS.map(([href, label]) => `<a role="menuitem" href="${href}">${label}</a>`).join('\n      ')}
      <hr>
      <a role="menuitem" href="/sign-in">Account</a>
    </pm-menu>
  </div>
</header>
${displayDrawer}`;
}

export const storeFooter = `<footer class="pm-site-footer">
  <div class="pm-site-footer-bottom">
    <span>© 2026 Fieldnote Goods Ltd</span>
    <span class="pm-cluster pm-gap-4"><a href="/delivery">Delivery</a><a href="/returns">Returns</a><a href="/help">Help</a></span>
  </div>
</footer>`;
