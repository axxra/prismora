/**
 * Header and footer shared by the public pages (landing, pricing, article, help…): brand, links and actions in a
 * sticky header whose links move into a menu on narrow screens, and a footer with columns of links.
 */
import { displayControls, displayDrawer } from './display-settings';

export type SitePage = 'product' | 'pricing' | 'customers' | 'blog' | 'help';

const LINKS: [page: SitePage, href: string, label: string][] = [
  ['product', '/', 'Product'],
  ['pricing', '/pricing', 'Pricing'],
  ['customers', '/customers', 'Customers'],
  ['blog', '/blog', 'Blog'],
  ['help', '/help', 'Help'],
];

/** The site header, with the link of the open page marked. */
export function siteHeader(current?: SitePage): string {
  const link = ([page, href, label]: (typeof LINKS)[number]) => `<a href="${href}"${page === current ? ' aria-current="page"' : ''}>${label}</a>`;
  const item = ([, href, label]: (typeof LINKS)[number]) => `<a role="menuitem" href="${href}">${label}</a>`;
  return `<header class="pm-site-header">
  <a href="/" class="pm-brand"><pm-icon name="zap"></pm-icon><span class="pm-brand-name">Lumen</span></a>
  <nav class="pm-site-nav" aria-label="Main">
    ${LINKS.map(link).join('\n    ')}
  </nav>
  <div class="pm-site-actions">
    ${displayControls()}
    <pm-button class="pm-site-wide" variant="ghost" tone="neutral" size="sm" href="/sign-in">Sign in</pm-button>
    <pm-button size="sm" href="/sign-up">Start free</pm-button>
    <pm-button class="pm-site-menu" variant="ghost" tone="neutral" size="sm" icon icon-start="menu" label="Menu" popovertarget="site-menu" aria-haspopup="menu"></pm-button>
    <pm-menu id="site-menu">
      ${LINKS.map(item).join('\n      ')}
      <hr>
      <a role="menuitem" href="/sign-in">Sign in</a>
    </pm-menu>
  </div>
</header>
${displayDrawer}`;
}

export const siteFooter = `<footer class="pm-site-footer">
  <div class="pm-site-footer-cols">
    <div>
      <a href="/" class="pm-brand"><pm-icon name="zap"></pm-icon><span class="pm-brand-name">Lumen</span></a>
      <p class="pm-muted">Roadmaps, tasks and metrics in one place, for teams that ship every week.</p>
    </div>
    <nav aria-label="Product">
      <h2>Product</h2>
      <a href="/">Overview</a>
      <a href="/pricing">Pricing</a>
      <a href="/changelog">Changelog</a>
      <a href="/integrations">Integrations</a>
    </nav>
    <nav aria-label="Company">
      <h2>Company</h2>
      <a href="/about">About</a>
      <a href="/customers">Customers</a>
      <a href="/blog">Blog</a>
      <a href="/careers">Careers</a>
    </nav>
    <nav aria-label="Support">
      <h2>Support</h2>
      <a href="/help">Help centre</a>
      <a href="/contact">Contact</a>
      <a href="/status">Status</a>
    </nav>
  </div>
  <div class="pm-site-footer-bottom">
    <span>© 2026 Lumen Works</span>
    <nav aria-label="Legal" class="pm-cluster pm-gap-4">
      <a href="/privacy">Privacy</a>
      <a href="/terms">Terms</a>
      <a href="/security">Security</a>
    </nav>
  </div>
</footer>`;
