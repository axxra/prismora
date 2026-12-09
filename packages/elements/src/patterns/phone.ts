/**
 * Frame shared by the phone-first templates (feed, wallet, food order, grouped settings): `pm-app` in native mode with
 * four top-level tabs, so a phone gets a bottom tab bar and a large title that folds into the bar, a tablet a
 * labelled rail, and a desktop a sidebar beside a page the width of a reading column.
 */
import { displayControls, displayDrawer } from './display-settings';

export type PhonePage = 'feed' | 'wallet' | 'food' | 'account';

const TABS: [page: PhonePage, href: string, label: string, icon: string, count?: [number, string]][] = [
  ['feed', '/feed', 'Feed', 'home', [3, '{count} new posts']],
  ['wallet', '/wallet', 'Wallet', 'wallet'],
  ['food', '/food', 'Food', 'utensils'],
  ['account', '/account', 'Settings', 'settings'],
];

export interface PhoneOptions {
  /** Where the bar's back button goes in native mode. */
  back?: string;
  /** Buttons at the end of the bar (each with `slot="end"`), before the display settings. */
  actions?: string;
  /** Markup after the app: sheets and dialogs the page opens. */
  after?: string;
}

const pad = (text: string, by: string) => text.split('\n').map((l) => (l ? by + l : l)).join('\n');

/** Wrap page content (markup inside `<main>`) in the phone-first app frame, with the tab of `current` marked. */
export function phoneApp(current: PhonePage, content: string, opts: PhoneOptions = {}): string {
  const tab = ([page, href, label, icon, count]: (typeof TABS)[number]) =>
    `<pm-nav-item href="${href}" label="${label}" icon="${icon}"${count ? ` count="${count[0]}" count-label="${count[1]}"` : ''}${page === current ? ' current' : ''}></pm-nav-item>`;
  return `<pm-app mobile>
  <aside class="pm-app-side" aria-label="Juno">
    <a href="/feed" class="pm-brand"><pm-icon name="sparkles"></pm-icon><span class="pm-brand-name">Juno</span></a>
    <pm-nav label="Main">
      ${TABS.map(tab).join('\n      ')}
    </pm-nav>
  </aside>
  <div class="pm-app-main">
    <pm-app-bar${opts.back ? ` back="${opts.back}"` : ''}>
      ${opts.actions ? `${opts.actions}\n      ` : ''}${displayControls('end', 'md')}
    </pm-app-bar>
    <main class="pm-app-content" style="--pm-container: var(--pm-width-prose)">
${pad(content, '      ')}
    </main>
  </div>
</pm-app>
${displayDrawer}${opts.after ? `\n${opts.after}` : ''}`;
}
