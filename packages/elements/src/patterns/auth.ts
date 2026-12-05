/**
 * The frame of the account pages (create account, verify, forgot and new password): the form beside a brand panel.
 * The panel is left out on narrow screens. Sign-in uses the same layout with its panel filled from data.
 */
import { displayCorner } from './display-settings';

const pad = (text: string, by: string) => text.split('\n').map((l) => (l ? by + l : l)).join('\n');

const aside = `<aside class="pm-auth-aside" aria-label="About Lumen">
  <a href="/" class="pm-brand"><pm-icon name="zap"></pm-icon><span class="pm-brand-name">Lumen</span></a>
  <figure class="pm-quote">
    <blockquote class="pm-text-2xl pm-weight-medium">“We replaced three tools, and the planning meeting got thirty minutes shorter.”</blockquote>
    <figcaption>
      <pm-avatar name="Grace Hopper"></pm-avatar>
      <span class="pm-stack pm-gap-0"><strong>Grace Hopper</strong><span class="pm-muted">VP Product, Northwind</span></span>
    </figcaption>
  </figure>
  <ul class="pm-stack pm-gap-3 pm-text-sm" role="list">
    <li class="pm-cluster"><pm-icon name="shield-check" class="pm-text-accent"></pm-icon><span class="pm-grow">Single sign-on, passkeys and two-step verification</span></li>
    <li class="pm-cluster"><pm-icon name="lock" class="pm-text-accent"></pm-icon><span class="pm-grow">Your data is encrypted in transit and at rest</span></li>
    <li class="pm-cluster"><pm-icon name="globe" class="pm-text-accent"></pm-icon><span class="pm-grow">Hosted in the region you choose</span></li>
  </ul>
</aside>`;

/** Wrap the form column (markup inside `<main>`) in the account frame. */
export function authPage(content: string): string {
  const brand = '<a href="/" class="pm-brand"><pm-icon name="zap"></pm-icon><span class="pm-brand-name">Lumen</span></a>';
  return `<div class="pm-auth">\n${pad(aside, '  ')}\n  <main class="pm-auth-main">\n    ${brand}\n${pad(content, '    ')}\n  </main>\n</div>\n${displayCorner}`;
}
