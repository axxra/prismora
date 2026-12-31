/**
 * DOM-free catalog: categories, canonical demo markup and per-framework snippet generation.
 * Shared by the docs site, llms.txt, the MCP server and the CLI so every surface shows the same examples.
 */

import { ATTR_TYPES, MODULES, PROPERTY_NAMES } from './catalog-data';
import { classSheets, sheetPath } from './class-sheets';
import { STROKE_NAMES, iconExportName } from './icon-names';
import { indent } from './indent';
import { SITE_URL } from './version';
import { camelCase, componentName, kebabCase } from './utils/names';

const ownValue = <T>(table: Record<string, T> | undefined, key: string): T | undefined =>
  table && Object.hasOwn(table, key) ? table[key] : undefined;

/** Import specifier that registers a tag, e.g. pm-tab → "@prismora/elements/tabs". */
export const moduleFor = (tag: string) => ownValue(MODULES, tag);
/** Declared type of an attribute on a Prismora element (undefined for unknown/native attributes). */
export const attrType = (tag: string, attr: string) => ownValue(ownValue(ATTR_TYPES, tag), attr);

/** `import { A, B } from '<pkg>';` and a line break, or nothing when the snippet uses no wrapper. */
const importLine = (names: string, pkg: string, by = '') => (names ? `${by}import { ${names} } from '${pkg}';\n` : '');

/** `path` without its trailing slashes (a loop: a regex here is quadratic on many slashes). */
function trimSlashes(path: string): string {
  let end = path.length;
  while (end > 0 && path[end - 1] === '/') end--;
  return path.slice(0, end);
}

/** "a: b; --x: y" → "{{ a: 'b', '--x': 'y' }}" for JSX. */
function reactStyle(css: string): string {
  const parts = css.split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
    const i = d.indexOf(':');
    const prop = d.slice(0, i).trim();
    const val = d.slice(i + 1).trim().replace(/[\\']/g, '\\$&');
    const key = prop.startsWith('--') ? `'${prop}'` : camelCase(prop);
    return `${key}: '${val}'`;
  });
  // React's style type has no custom properties: cast when the style sets --pm-* variables.
  if (parts.some((p) => p.startsWith("'--"))) { usesCssProperties = true; return `{{ ${parts.join(', ')} } as CSSProperties}`; }
  return `{{ ${parts.join(', ')} }}`;
}
/** Set by reactStyle while rendering one snippet (adds `import type { CSSProperties } from 'react'`). */
let usesCssProperties = false;

/** The frameworks code is written for. The type comes from this list. */
export const FRAMEWORKS = ['html', 'react', 'vue', 'svelte', 'solid', 'angular'] as const;
export type Framework = (typeof FRAMEWORKS)[number];

/** The groups components are listed under, in order. */
export const CATALOG_CATEGORIES = ['Actions', 'Forms', 'Display', 'Data', 'Overlays', 'Navigation'] as const;

export interface CatalogEntry {
  tag: string;
  category: (typeof CATALOG_CATEGORIES)[number];
  /** Child-only element documented with its parent. */
  childOf?: string | undefined;
  /** What other libraries and people call it ("snackbar", "modal"): search finds the element by these names. */
  aka?: string[] | undefined;
  /** Canonical HTML demo (also valid as the "html" snippet). */
  demo: string;
  /** Props surfaced in the live playground (attribute names). */
  playground?: string[] | undefined;
  /** Suggested values for free-text playground props (e.g. icon names), shown as a select. */
  choices?: Record<string, readonly string[]> | undefined;
}

/** Self-contained sample picture for image demos (no network request). */
const IMG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 90'%3E%3Cdefs%3E%3ClinearGradient id='g' x2='1' y2='1'%3E%3Cstop stop-color='%237c5cff'/%3E%3Cstop offset='1' stop-color='%23ff7ab6'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='160' height='90' fill='url(%23g)'/%3E%3Ccircle cx='118' cy='30' r='14' fill='%23fff' opacity='.85'/%3E%3Cpath d='M0 90l45-48 30 30 22-18 63 36z' fill='%23fff' opacity='.35'/%3E%3C/svg%3E";

/** A few registered icon names for icon playground controls (the docs site registers every icon). */
const ICONS = ['plus', 'check', 'arrow-right', 'download', 'trash', 'settings', 'star', 'search'] as const;
const STATUS_ICONS = ['info', 'check-circle', 'alert-triangle', 'bell', 'sparkles'] as const;

// Snippet-only imports should never ship the catalog's demo markup.
export const CATALOG: CatalogEntry[] = /* @__PURE__ */ ((): CatalogEntry[] => [
  { tag: 'pm-button', category: 'Actions', aka: ['call to action', 'loading button'], playground: ['variant', 'tone', 'size', 'surface', 'radius', 'icon-start', 'icon-end', 'loading', 'disabled'],
    choices: { 'icon-start': ICONS, 'icon-end': ICONS },
    demo: `<pm-button icon-start="plus">Save changes</pm-button>
<pm-button variant="soft">Soft</pm-button>
<pm-button variant="outline" tone="neutral">Outline</pm-button>
<pm-button variant="ghost">Ghost</pm-button>
<pm-button tone="danger" variant="soft">Delete</pm-button>
<pm-button loading>Saving</pm-button>
<pm-button variant="outline" tone="neutral">
  <pm-avatar slot="start" name="Ada Lovelace" size="xs"></pm-avatar>
  Assign to Ada
  <pm-kbd slot="end">A</pm-kbd>
</pm-button>` },
  { tag: 'pm-button-group', category: 'Actions', aka: ['joined buttons', 'split button'],
    demo: `<pm-button-group label="Text alignment">
  <pm-button variant="outline" tone="neutral">Left</pm-button>
  <pm-button variant="outline" tone="neutral">Center</pm-button>
  <pm-button variant="outline" tone="neutral">Right</pm-button>
</pm-button-group>` },
  { tag: 'pm-input', category: 'Forms', aka: ['text field', 'text box', 'password field', 'search field'], playground: ['size', 'surface', 'radius', 'icon-start', 'icon-end', 'clearable', 'show-count', 'required', 'disabled'],
    choices: { 'icon-start': ['mail', 'search', 'user', 'lock', 'globe'], 'icon-end': ['check', 'info', 'calendar'] },
    demo: `<pm-input label="Email" type="email" name="email" placeholder="you@example.com" hint="We never share it." icon-start="mail" required></pm-input>
<pm-input label="Password" type="password" password-toggle strength></pm-input>
<pm-input label="Phone" type="tel" mask="(999) 999-9999" placeholder="(555) 010-2030" inputmode="numeric"></pm-input>
<pm-input label="Website" placeholder="example" clearable>
  <span slot="start">https://</span>
  <span slot="end">.com</span>
</pm-input>
<pm-input label="Bio" maxlength="80" show-count></pm-input>` },
  { tag: 'pm-textarea', category: 'Forms', aka: ['text area', 'multi-line input'], playground: ['size', 'surface', 'disabled'],
    demo: `<pm-textarea label="Message" rows="3" max-rows="8" maxlength="280" show-count placeholder="Say hello… (Ctrl+Enter sends)"></pm-textarea>` },
  { tag: 'pm-select', category: 'Forms', aka: ['dropdown', 'picker'], playground: ['size', 'surface', 'disabled', 'transition'],
    demo: `<pm-select label="Country" name="country" placeholder="Choose a country" required>
  <optgroup label="Europe">
    <option value="de">Germany</option>
    <option value="se">Sweden</option>
  </optgroup>
  <optgroup label="Asia">
    <option value="in">India</option>
    <option value="jp">Japan</option>
  </optgroup>
</pm-select>` },
  { tag: 'pm-checkbox', category: 'Forms', aka: ['tick box'], playground: ['tone', 'size', 'disabled'],
    demo: `<div class="pm-stack" style="gap: var(--pm-space-2)">
  <pm-checkbox name="terms" required>I accept the terms</pm-checkbox>
  <pm-checkbox checked>Email me product updates</pm-checkbox>
  <pm-checkbox indeterminate>Select all files</pm-checkbox>
  <pm-checkbox disabled>Managed by your admin</pm-checkbox>
</div>` },
  { tag: 'pm-switch', category: 'Forms', aka: ['toggle'], playground: ['tone', 'size', 'disabled'],
    demo: `<pm-switch checked>Email notifications</pm-switch>` },
  { tag: 'pm-radio-group', category: 'Forms', aka: ['radio buttons', 'option buttons'], playground: ['orientation', 'tone', 'disabled'],
    demo: `<pm-radio-group label="Plan" name="plan" value="pro">
  <pm-radio value="free">Free</pm-radio>
  <pm-radio value="pro">Pro</pm-radio>
  <pm-radio value="team">Team</pm-radio>
</pm-radio-group>` },
  { tag: 'pm-checkbox-group', category: 'Forms', playground: ['variant', 'orientation', 'required', 'disabled', 'readonly'],
    demo: `<pm-checkbox-group label="Notify me about" name="topics" value="mentions,billing" hint="Choose any that apply." style="inline-size: min(100%, 22rem)">
  <pm-choice value="mentions">Mentions</pm-choice>
  <pm-choice value="replies">Replies to my posts</pm-choice>
  <pm-choice value="billing">Billing and invoices</pm-choice>
</pm-checkbox-group>
<pm-radio-group label="Plan" name="plan" value="team" variant="card" style="inline-size: min(100%, 22rem)">
  <pm-radio value="solo" description="1 seat, 3 projects">Solo</pm-radio>
  <pm-radio value="team" description="10 seats, unlimited projects">Team</pm-radio>
</pm-radio-group>` },
  { tag: 'pm-choice', category: 'Forms', childOf: 'pm-checkbox-group', demo: `<pm-choice value="a">Option A</pm-choice>` },
  { tag: 'pm-form', category: 'Forms', aka: ['form validation', 'error summary'],
    demo: `<pm-form style="inline-size: min(100%, 24rem)">
  <form class="pm-stack">
    <pm-input label="Work email" name="email" type="email" required></pm-input>
    <pm-input label="Password" name="password" type="password" required minlength="8" hint="At least 8 characters."></pm-input>
    <pm-checkbox name="terms" required>I agree to the terms</pm-checkbox>
    <pm-button type="submit">Create account</pm-button>
  </form>
</pm-form>` },
  { tag: 'pm-radio', category: 'Forms', childOf: 'pm-radio-group', demo: `<pm-radio value="pro">Pro</pm-radio>` },
  { tag: 'pm-slider', category: 'Forms', aka: ['range input'], playground: ['tone', 'size', 'show-value', 'disabled'],
    demo: `<pm-slider label="Volume" min="0" max="100" value="40" unit="%" show-value></pm-slider>
<pm-slider label="T-shirt size" min="0" max="4" value="2" show-value marks='[{"value":0,"label":"XS"},{"value":1,"label":"S"},{"value":2,"label":"M"},{"value":3,"label":"L"},{"value":4,"label":"XL"}]'></pm-slider>` },
  { tag: 'pm-card', category: 'Display', aka: ['panel', 'tile'], playground: ['surface', 'radius', 'elevation', 'size', 'interactive'],
    demo: `<pm-card heading="Alpine weekend" description="3 days in Chamonix, guide included." style="inline-size: min(100%, 20rem)">
  <img slot="media" src="${IMG}" alt="Mountains at sunset">
  <p>Two nights in a mountain hut and a glacier walk.</p>
  <strong slot="footer" style="margin-inline-end: auto">€ 420</strong>
  <pm-button slot="footer" variant="ghost" tone="neutral" size="sm">Details</pm-button>
  <pm-button slot="footer" size="sm">Book</pm-button>
</pm-card>
<pm-card style="inline-size: min(100%, 20rem)">
  <div slot="header" class="pm-cluster" style="flex-wrap: nowrap">
    <pm-avatar name="Ada Lovelace"></pm-avatar>
    <div class="pm-stack pm-grow" style="--pm-gap: 0"><strong>Ada Lovelace</strong><span class="pm-muted pm-text-sm">Design lead</span></div>
    <pm-button variant="ghost" tone="neutral" size="sm" icon icon-start="more-horizontal" label="More actions"></pm-button>
  </div>
  <p>Leads the token pipeline and reviews every new component before it ships.</p>
  <pm-button slot="footer" variant="outline" tone="neutral" size="sm">Message</pm-button>
  <pm-button slot="footer" size="sm" icon-start="user-plus">Follow</pm-button>
</pm-card>
<pm-card interactive heading="Team plan" description="Everything in Pro, for up to 20 people." style="inline-size: min(100%, 20rem)">
  <p>Shared workspaces, SSO and priority support. <a href="/docs">Compare plans</a></p>
</pm-card>
<article class="pm-card" data-tone="info" style="inline-size: min(100%, 20rem)">
  <div class="pm-card-media"><svg viewBox="0 0 200 88" aria-hidden="true"><rect x="40" y="14" width="120" height="60" rx="8" fill="var(--pm-sf-bg)" stroke="var(--pm-sf-border)"/><rect x="54" y="28" width="52" height="8" rx="4" fill="var(--pm-tone-solid)"/><rect x="54" y="44" width="90" height="6" rx="3" fill="var(--pm-color-border)"/><rect x="54" y="56" width="70" height="6" rx="3" fill="var(--pm-color-border)"/></svg></div>
  <h3 class="pm-card-title">An illustrated card</h3>
  <p class="pm-muted">The drawing sits flush on a step of the card, lit in its tone: one frame.</p>
</article>
<article class="pm-card" style="inline-size: min(100%, 20rem)">
  <div class="pm-card-media" data-fit="contain"><img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 48'%3E%3Crect width='48' height='48' rx='12' fill='%236d5dfc'/%3E%3Crect x='60' y='14' width='100' height='20' rx='6' fill='%23a8a3c7'/%3E%3C/svg%3E" alt="A wide logo" width="160" height="48"></div>
  <h3 class="pm-card-title">A logo, shown whole</h3>
  <p class="pm-muted">data-fit="contain" keeps the file's proportions: centred, never cropped.</p>
</article>` },
  { tag: 'pm-badge', category: 'Display', aka: ['label', 'pill', 'counter'], playground: ['variant', 'tone', 'size', 'dot'],
    demo: `<pm-badge>New</pm-badge>
<pm-badge tone="success" dot>Online</pm-badge>
<pm-badge tone="warning" variant="solid">Beta</pm-badge>
<pm-badge tone="neutral" variant="outline">v2.1</pm-badge>` },
  { tag: 'pm-indicator', category: 'Display', aka: ['unread dot', 'count on an icon'], playground: ['count', 'max', 'dot', 'show-zero', 'placement', 'tone', 'size', 'pulse'],
    choices: { placement: ['top-end', 'top-start', 'bottom-end', 'bottom-start'] },
    demo: `<pm-indicator count="3" label="{count} unread"><pm-button variant="ghost" icon icon-start="bell" label="Notifications"></pm-button></pm-indicator>
<pm-indicator count="120" label="{count} messages"><pm-button variant="ghost" icon icon-start="message-circle" label="Messages"></pm-button></pm-indicator>
<pm-indicator count="2" tone="accent" label="{count} items"><pm-button variant="soft" icon-start="shopping-cart">Cart</pm-button></pm-indicator>
<pm-indicator dot tone="success" placement="bottom-end" label="Online"><pm-avatar name="Ada Lovelace"></pm-avatar></pm-indicator>
<pm-indicator dot pulse label="New updates"><pm-button variant="ghost" icon icon-start="inbox" label="Inbox"></pm-button></pm-indicator>` },
  { tag: 'pm-avatar', category: 'Display', aka: ['profile picture', 'initials'], playground: ['size', 'shape', 'tone'],
    demo: `<pm-avatar name="Ada Lovelace" status="online"></pm-avatar>
<pm-avatar name="Grace Hopper" tone="secondary" status="away"></pm-avatar>
<pm-avatar name="Alan Turing" shape="square" tone="success" status="busy"></pm-avatar>
<pm-avatar name="Katherine Johnson" status="offline"></pm-avatar>` },
  { tag: 'pm-alert', category: 'Display', aka: ['callout', 'notice', 'inline message'], playground: ['variant', 'tone', 'icon', 'dismissible'],
    choices: { icon: STATUS_ICONS },
    demo: `<pm-alert tone="info" heading="Heads up">A new version is available.<pm-button slot="actions" size="xs" variant="outline">Update</pm-button></pm-alert>
<pm-alert tone="danger" heading="Payment failed" dismissible>Update your card to keep your plan.</pm-alert>
<pm-alert tone="success" heading="Backup complete"><pm-icon slot="icon" name="check-circle"></pm-icon>All 248 files are safe.</pm-alert>` },
  { tag: 'pm-banner', category: 'Display', aka: ['announcement bar'], playground: ['tone', 'variant', 'dismissible', 'icon', 'transition'],
    choices: { icon: STATUS_ICONS },
    demo: `<pm-banner tone="info" icon="sparkles" dismissible>Version 2 is here. <a href="/docs">See what changed</a></pm-banner>
<pm-banner tone="warning" variant="solid"><pm-icon slot="icon" name="alert-triangle"></pm-icon>Scheduled maintenance on Sunday, 02:00 to 03:00 UTC.<pm-button slot="actions" size="xs" variant="soft" tone="neutral">Details</pm-button></pm-banner>` },
  { tag: 'pm-scroll-area', category: 'Display', aka: ['custom scrollbar'], playground: ['orientation', 'edges', 'arrows'],
    demo: `<div class="pm-stack" style="--pm-gap: var(--pm-space-6); inline-size: min(100%, 40rem)">
  <pm-scroll-area label="Activity" style="--pm-scroll-height: 12rem; inline-size: min(100%, 22rem)">
    <ul class="pm-stack" role="list" style="--pm-gap: var(--pm-space-3); margin: 0; padding: var(--pm-space-1) 0; list-style: none">
      <li><strong>Ada</strong> signed in<br><span class="pm-muted pm-text-sm">09:41</span></li>
      <li><strong>Invoice 1042</strong> was paid<br><span class="pm-muted pm-text-sm">09:38</span></li>
      <li><strong>Grace</strong> joined the team<br><span class="pm-muted pm-text-sm">09:12</span></li>
      <li><strong>Plan</strong> changed to Pro<br><span class="pm-muted pm-text-sm">08:55</span></li>
      <li><strong>Export</strong> finished<br><span class="pm-muted pm-text-sm">08:30</span></li>
      <li><strong>Linus</strong> updated their password<br><span class="pm-muted pm-text-sm">08:02</span></li>
      <li><strong>Backup</strong> completed<br><span class="pm-muted pm-text-sm">07:45</span></li>
    </ul>
  </pm-scroll-area>
  <pm-scroll-area label="Topics" orientation="horizontal" edges="shadow" style="inline-size: min(100%, 22rem)">
    <div class="pm-cluster" style="padding-block: var(--pm-space-2)"><span class="pm-tag">Billing</span><span class="pm-tag">Design</span><span class="pm-tag">Engineering</span><span class="pm-tag">Marketing</span><span class="pm-tag">Operations</span><span class="pm-tag">Research</span><span class="pm-tag">Sales</span><span class="pm-tag">Support</span></div>
  </pm-scroll-area>
  <pm-scroll-area label="Filters" orientation="horizontal" arrows when="(width < 40rem)" style="inline-size: 100%">
    <div class="pm-cluster"><pm-button size="sm" variant="soft">All</pm-button><pm-button size="sm" variant="soft" tone="neutral">Open</pm-button><pm-button size="sm" variant="soft" tone="neutral">Closed</pm-button><pm-button size="sm" variant="soft" tone="neutral">Assigned to me</pm-button><pm-button size="sm" variant="soft" tone="neutral">Waiting for review</pm-button></div>
  </pm-scroll-area>
</div>` },
  { tag: 'pm-filter-bar', category: 'Data', aka: ['filters', 'facets'], playground: ['active', 'disabled'],
    demo: `<pm-filter-bar label="Search orders" placeholder="Search orders" active="1" style="inline-size: 100%">
  <pm-select label="Status" hide-label placeholder="Any status" value="paid"><option value="paid">Paid</option><option value="pending">Pending</option><option value="refunded">Refunded</option></pm-select>
  <pm-segmented label="Period" value="30"><pm-segment value="7">7 days</pm-segment><pm-segment value="30">30 days</pm-segment><pm-segment value="all">All</pm-segment></pm-segmented>
  <pm-button slot="end" variant="outline" tone="neutral" icon-start="download">Export</pm-button>
</pm-filter-bar>` },
  { tag: 'pm-bulk-bar', category: 'Data', aka: ['bulk actions', 'selection bar'], playground: ['count', 'sticky'],
    demo: `<pm-bulk-bar count="3" style="inline-size: min(100%, 34rem)">
  <pm-button size="sm" variant="soft" tone="neutral" icon-start="download">Export</pm-button>
  <pm-button size="sm" variant="soft" tone="neutral" icon-start="archive">Archive</pm-button>
  <pm-button size="sm" variant="soft" tone="danger" icon-start="trash">Delete</pm-button>
</pm-bulk-bar>` },
  { tag: 'pm-marquee', category: 'Display', aka: ['ticker', 'logo strip'], playground: ['reverse', 'fade', 'paused', 'speed'],
    demo: `<pm-marquee label="Customers" fade><span class="pm-tag" data-size="lg">Northwind</span><span class="pm-tag" data-size="lg">Contoso</span><span class="pm-tag" data-size="lg">Fabrikam</span><span class="pm-tag" data-size="lg">Tailspin</span><span class="pm-tag" data-size="lg">Adatum</span><span class="pm-tag" data-size="lg">Litware</span></pm-marquee>
<pm-marquee label="What customers say" vertical speed="24" fade style="--pm-marquee-size: 14rem; --pm-marquee-gap: var(--pm-space-3); inline-size: min(100%, 22rem)"><div class="pm-card" data-size="sm"><p>“We shipped the redesign in a week.”</p><p class="pm-muted pm-text-sm">Ada, Northwind</p></div><div class="pm-card" data-size="sm"><p>“The first theme our designers did not fight.”</p><p class="pm-muted pm-text-sm">Grace, Contoso</p></div><div class="pm-card" data-size="sm"><p>“Dark mode was one line.”</p><p class="pm-muted pm-text-sm">Linus, Fabrikam</p></div><div class="pm-card" data-size="sm"><p>“Our forms pass every audit now.”</p><p class="pm-muted pm-text-sm">Mina, Tailspin</p></div></pm-marquee>` },
  { tag: 'pm-compare', category: 'Display', aka: ['before and after', 'image comparison'], playground: ['value'],
    demo: `<pm-compare label="Light and dark theme" before-label="Light" after-label="Dark" style="inline-size: min(100%, 32rem)">
  <img slot="before" src="${IMG}" alt="The dashboard in the light theme">
  <img slot="after" src="${IMG}" alt="The dashboard in the dark theme" style="filter: invert(1) hue-rotate(180deg)">
</pm-compare>` },
  { tag: 'pm-typewriter', category: 'Display', aka: ['typing animation'], playground: ['speed', 'once', 'paused'],
    demo: `<p class="pm-text-2xl">Build apps that are <pm-typewriter words="fast|accessible|themeable|yours"></pm-typewriter></p>` },
  { tag: 'pm-status', category: 'Display', aka: ['status dot', 'presence'], playground: ['tone', 'size', 'pulse'],
    demo: `<pm-status tone="success" pulse>Operational</pm-status>
<pm-status tone="warning">Degraded</pm-status>
<pm-status tone="danger">Outage</pm-status>
<pm-status tone="neutral">Offline</pm-status>` },
  { tag: 'pm-result', category: 'Display', aka: ['success page', 'error page'], playground: ['status'],
    demo: `<pm-result status="success" heading="Payment received" description="We emailed your receipt. Your order ships within two working days.">
  <pm-button>View order</pm-button>
  <pm-button variant="outline" tone="neutral">Back to the shop</pm-button>
</pm-result>
<pm-result status="error" code="Error 500" heading="The import failed" description="Row 214 has no email address. Nothing was imported.">
  <pm-icon slot="icon" name="file-x"></pm-icon>
  <pm-button>Try again</pm-button>
  <pm-alert slot="extra" tone="neutral" heading="contacts.csv, row 214">Ada Lovelace, (no email), London</pm-alert>
</pm-result>` },
  { tag: 'pm-collapsible', category: 'Display', aka: ['disclosure', 'show more', 'expander'], playground: ['open', 'disabled', 'transition'],
    demo: `<pm-collapsible heading="Advanced options" style="inline-size: min(100%, 28rem)">
  <div class="pm-stack"><pm-switch label="Use a proxy"></pm-switch><pm-switch label="Send usage data" checked></pm-switch></div>
</pm-collapsible>
<pm-collapsible preview-size="4.5rem" style="inline-size: min(100%, 28rem)">
  <p>Orders ship within two working days from our warehouse in Rotterdam. You get a tracking link by email as soon as the parcel leaves. Delivery inside the EU takes two to four days, and five to nine days elsewhere. Returns are free for 30 days: print the label from your account and hand the parcel to any pickup point. Refunds reach your card within five working days after we receive the parcel.</p>
</pm-collapsible>
<pm-collapsible open style="inline-size: min(100%, 28rem)">
  <span slot="trigger" class="pm-cluster"><pm-icon name="filter"></pm-icon>Filters<pm-badge>2</pm-badge></span>
  <div class="pm-cluster"><pm-tag removable>In stock</pm-tag><pm-tag removable>Under € 50</pm-tag></div>
</pm-collapsible>` },
  { tag: 'pm-cookie-consent', category: 'Display', aka: ['cookie banner', 'GDPR'],
    demo: `<pm-cookie-consent inline storage-key="docs-demo" heading="We use cookies">We use cookies to keep you signed in and, if you agree, to see which pages help. <a href="/docs">Read the privacy policy</a>.</pm-cookie-consent>` },
  { tag: 'pm-zoom', category: 'Display', aka: ['lightbox', 'magnifier'], playground: ['wheel', 'max', 'hide-controls'],
    choices: { wheel: ['pan', 'zoom'], max: ['2', '4', '6', '8'] },
    demo: `<pm-zoom label="Office floor plan" max="6" style="inline-size: min(100%, 34rem)">
  <svg viewBox="0 0 400 240" role="img" aria-label="Floor plan: four rooms around a corridor" style="inline-size: 100%; block-size: auto; color: var(--pm-color-fg)">
    <g fill="none" stroke="currentColor" stroke-width="2"><rect x="10" y="10" width="380" height="220" rx="4"/><path d="M10 120h150M240 120h150M160 10v80M240 10v80M160 150v80M240 150v80"/></g>
    <g fill="currentColor" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle"><text x="85" y="65">Studio</text><text x="315" y="65">Meeting room</text><text x="85" y="180">Kitchen</text><text x="315" y="180">Library</text><text x="200" y="125" font-size="9">Corridor</text><text x="85" y="82" font-size="5">Shelf 3B: design books</text></g>
  </svg>
</pm-zoom>` },
  { tag: 'pm-image', category: 'Display', aka: ['picture', 'photo', 'lazy image'], playground: ['ratio', 'fit', 'zoomable'],
    choices: { ratio: ['16/9', '4/3', '1/1', '3/4'] },
    demo: `<pm-image src="IMG" alt="Abstract mountains at sunset" ratio="16/9" zoomable></pm-image>
<pm-image src="data:image/png;base64,AAAA" alt="Photo unavailable" ratio="16/9"><span slot="fallback" class="pm-cluster"><pm-icon name="image-off"></pm-icon>Photo unavailable</span></pm-image>`.replaceAll('IMG', IMG) },
  { tag: 'pm-progress', category: 'Display', aka: ['progress bar', 'loading bar'], playground: ['variant', 'tone', 'size'],
    demo: `<pm-progress label="Uploading" value="64" max="100"></pm-progress>` },
  { tag: 'pm-spinner', category: 'Display', aka: ['loader', 'loading indicator'], playground: ['size', 'tone'],
    demo: `<pm-spinner size="sm" label="Loading"></pm-spinner>
<pm-spinner label="Loading results"></pm-spinner>
<pm-spinner size="lg" label="Loading the report"></pm-spinner>
<pm-button loading>Saving</pm-button>` },
  { tag: 'pm-skeleton', category: 'Display', aka: ['placeholder', 'shimmer'], playground: ['shape'],
    demo: `<div class="pm-card pm-stack" role="status" aria-busy="true" aria-label="Loading post" style="inline-size: min(100%, 24rem); padding: var(--pm-space-4)">
  <div class="pm-cluster" style="flex-wrap: nowrap">
    <pm-skeleton shape="circle" width="2.75rem"></pm-skeleton>
    <pm-skeleton shape="text" lines="2"></pm-skeleton>
  </div>
  <pm-skeleton height="9rem"></pm-skeleton>
  <pm-skeleton shape="text" lines="3"></pm-skeleton>
</div>` },
  { tag: 'pm-dialog', category: 'Overlays', aka: ['modal', 'popup', 'alert dialog', 'confirm'], playground: ['size', 'surface', 'dismiss', 'transition'],
    demo: `<pm-button commandfor="demo-dialog" command="--open">Open dialog</pm-button>
<pm-dialog id="demo-dialog" heading="Delete project?" description="This cannot be undone.">
  <p>All deployments and environment variables will be removed.</p>
  <pm-button slot="footer" variant="ghost" tone="neutral" commandfor="demo-dialog" command="--close">Cancel</pm-button>
  <pm-button slot="footer" tone="danger">Delete</pm-button>
</pm-dialog>` },
  { tag: 'pm-drawer', category: 'Overlays', aka: ['side panel', 'sheet', 'bottom sheet', 'off-canvas', 'slide-over'], playground: ['side', 'size', 'surface', 'transition'],
    demo: `<pm-button commandfor="demo-drawer" command="--open" variant="soft">Open drawer</pm-button>
<pm-drawer id="demo-drawer" heading="Filters" description="Narrow the product list." side="end">
  <div class="pm-stack">
    <pm-checkbox checked>In stock</pm-checkbox>
    <pm-checkbox>On sale</pm-checkbox>
    <pm-range-slider label="Price" min="0" max="500" step="10" value="50,300" unit=" €" show-value></pm-range-slider>
  </div>
  <pm-button slot="footer" variant="ghost" tone="neutral" commandfor="demo-drawer" command="--close">Cancel</pm-button>
  <pm-button slot="footer">Apply</pm-button>
</pm-drawer>` },
  { tag: 'pm-notification-center', category: 'Overlays', aka: ['notification bell', 'notification list'], playground: ['transition'],
    demo: `<pm-notification-center notifications='[{"id":"n1","title":"Ada commented on Roadmap","body":"Can we move the launch to Thursday? The store listing is not ready yet.","time":"2026-12-09T09:41:00","icon":"message-circle"},{"id":"n2","title":"Invoice 1042 was paid","body":"Northwind paid $1,240.00 by card.","time":"2026-12-09T08:15:00","icon":"credit-card","tone":"success"},{"id":"n3","title":"Grace joined the Design team","time":"2026-12-08T16:20:00","icon":"user-plus","read":true},{"id":"n4","title":"Your export is ready","body":"orders-november.csv, 2.4 MB","time":"2026-12-05T11:02:00","icon":"download","read":true}]'>
  <pm-button slot="footer" variant="ghost" size="sm" icon-start="settings">Notification settings</pm-button>
</pm-notification-center>` },
  { tag: 'pm-popover', category: 'Overlays', aka: ['popup', 'flyout', 'hover card'], playground: ['placement', 'transition'],
    demo: `<button class="pm-button" data-variant="soft" popovertarget="demo-pop">Share</button>
<pm-popover id="demo-pop" aria-label="Share">
  <header><strong>Share this page</strong><p class="pm-muted pm-text-sm">Anyone with the link can view it.</p></header>
  <div class="pm-popover-body"><pm-input label="Link" value="${SITE_URL}/s/42" readonly></pm-input></div>
  <footer><button class="pm-button" data-variant="ghost" data-tone="neutral" data-size="sm" popovertarget="demo-pop" popovertargetaction="hide">Close</button><pm-copy-button value="${SITE_URL}/s/42" size="sm" show-label></pm-copy-button></footer>
</pm-popover>
<a id="demo-hc" href="/docs">Hover card: @ada</a>
<pm-popover id="demo-hc-card" trigger="hover" for="demo-hc" aria-label="Ada Lovelace">
  <div class="pm-cluster">
    <pm-avatar name="Ada Lovelace"></pm-avatar>
    <div class="pm-stack" style="--pm-gap: 0"><span class="pm-weight-semibold">Ada Lovelace</span><span class="pm-text-xs pm-muted">Design systems, London</span></div>
  </div>
</pm-popover>
<button class="pm-button" data-variant="outline" data-tone="neutral" popovertarget="demo-mega">Products (mega menu)</button>
<pm-popover id="demo-mega" class="pm-mega" aria-label="Products">
  <div class="pm-mega-group">
    <p class="pm-mega-title">Build</p>
    <a href="/components">Components<small>Buttons, forms, tables</small></a>
    <a href="/examples">Templates<small>Whole pages to copy</small></a>
  </div>
  <div class="pm-mega-group">
    <p class="pm-mega-title">Theme</p>
    <a href="/generator">Generator<small>One colour to a full theme</small></a>
    <a href="/docs/tokens">Tokens<small>Every design decision as a variable</small></a>
  </div>
</pm-popover>` },
  { tag: 'pm-menu', category: 'Overlays', aka: ['dropdown menu', 'action menu', 'overflow menu'], playground: ['transition'],
    demo: `<button class="pm-button" data-variant="outline" data-tone="neutral" popovertarget="demo-menu" aria-haspopup="menu">Actions <pm-icon name="chevron-down"></pm-icon></button>
<pm-menu id="demo-menu">
  <button role="menuitem">Rename</button>
  <button role="menuitem">Duplicate</button>
  <button role="menuitem" popovertarget="demo-menu-move" aria-haspopup="menu">Move to</button>
  <pm-menu id="demo-menu-move">
    <button role="menuitem">Inbox</button>
    <button role="menuitem">Archive</button>
    <button role="menuitem">Projects</button>
  </pm-menu>
  <hr>
  <button role="menuitemcheckbox" aria-checked="true">Show details</button>
  <div role="group" aria-label="Sort by">
    <button role="menuitemradio" aria-checked="true">Sort by name</button>
    <button role="menuitemradio" aria-checked="false">Sort by date</button>
  </div>
  <hr>
  <button role="menuitem" data-tone="danger">Delete</button>
</pm-menu>` },
  { tag: 'pm-menubar', category: 'Navigation', aka: ['menu bar', 'application menu'],
    demo: `<pm-menubar label="Document">
  <button popovertarget="demo-mb-file">File</button>
  <pm-menu id="demo-mb-file">
    <button role="menuitem">New <kbd>⌘N</kbd></button>
    <button role="menuitem">Open… <kbd>⌘O</kbd></button>
    <hr>
    <button role="menuitem">Save <kbd>⌘S</kbd></button>
  </pm-menu>
  <button popovertarget="demo-mb-edit">Edit</button>
  <pm-menu id="demo-mb-edit">
    <button role="menuitem">Undo <kbd>⌘Z</kbd></button>
    <button role="menuitem">Redo <kbd>⇧⌘Z</kbd></button>
    <hr>
    <button role="menuitem">Find…</button>
  </pm-menu>
  <button popovertarget="demo-mb-view">View</button>
  <pm-menu id="demo-mb-view">
    <button role="menuitemcheckbox" aria-checked="true">Sidebar</button>
    <button role="menuitemcheckbox" aria-checked="false">Minimap</button>
  </pm-menu>
</pm-menubar>` },
  { tag: 'pm-toaster', category: 'Overlays', aka: ['toast', 'snackbar', 'flash message', 'notification'], playground: ['position', 'max', 'transition'],
    demo: `<pm-toaster position="bottom-end"></pm-toaster>
<pm-button tone="success" variant="soft" data-toast='{"title":"Changes saved","description":"Your profile is up to date.","tone":"success"}'>Success</pm-button>
<pm-button tone="danger" variant="soft" data-toast='{"title":"Payment failed","description":"Your card was declined.","tone":"danger"}'>Error</pm-button>
<pm-button tone="warning" variant="soft" data-toast='{"title":"Storage almost full","description":"90% of 10 GB used.","tone":"warning"}'>Warning</pm-button>
<pm-button variant="outline" tone="neutral" data-toast='{"title":"Message archived","tone":"info","duration":6000}'>Info</pm-button>` },
  { tag: 'pm-context-menu', category: 'Overlays', aka: ['right-click menu'],
    demo: `<pm-context-menu menu="demo-ctx">
  <div tabindex="0" style="box-sizing:border-box;display:grid;place-items:center;inline-size:min(100%,22rem);block-size:9rem;border:2px dashed var(--pm-color-border-strong);border-radius:var(--pm-radius-surface);padding:var(--pm-space-4);text-align:center;color:var(--pm-color-fg-muted)">Right-click, long-press or Shift+F10 here</div>
</pm-context-menu>
<pm-menu id="demo-ctx">
  <button role="menuitem">Open</button>
  <button role="menuitem">Rename</button>
  <button role="menuitem">Copy link</button>
  <hr>
  <button role="menuitem" data-tone="danger">Move to trash</button>
</pm-menu>` },
  { tag: 'pm-tooltip', category: 'Overlays', aka: ['hint', 'infotip'], playground: ['transition'],
    demo: `<pm-toolbar label="Formatting">
  <button class="pm-button" data-icon data-variant="ghost" data-tone="neutral" id="tip-bold" aria-label="Bold"><pm-icon name="bold"></pm-icon></button>
  <button class="pm-button" data-icon data-variant="ghost" data-tone="neutral" id="tip-italic" aria-label="Italic"><pm-icon name="italic"></pm-icon></button>
  <button class="pm-button" data-icon data-variant="ghost" data-tone="neutral" id="tip-link" aria-label="Insert link"><pm-icon name="link"></pm-icon></button>
</pm-toolbar>
<pm-tooltip for="tip-bold">Bold <kbd>Ctrl B</kbd></pm-tooltip>
<pm-tooltip for="tip-italic">Italic <kbd>Ctrl I</kbd></pm-tooltip>
<pm-tooltip for="tip-link">Insert link <kbd>Ctrl K</kbd></pm-tooltip>` },
  { tag: 'pm-tabs', category: 'Navigation', aka: ['tab bar', 'tab list'], playground: ['variant', 'align', 'tone', 'orientation', 'activation'],
    demo: `<pm-tabs label="Account">
  <pm-tab>Profile</pm-tab>
  <pm-tab count="3" count-label="{count} unpaid invoices">Billing</pm-tab>
  <pm-tab>Security</pm-tab>
  <pm-tab disabled>Audit log</pm-tab>
  <pm-tab closable>Draft: Q3 plan</pm-tab>
  <pm-tab-panel>Your public profile.</pm-tab-panel>
  <pm-tab-panel>Invoices and payment methods.</pm-tab-panel>
  <pm-tab-panel>Passkeys and sessions.</pm-tab-panel>
  <pm-tab-panel>Available on the Business plan.</pm-tab-panel>
  <pm-tab-panel>Close this tab with its ✕ or the Delete key.</pm-tab-panel>
</pm-tabs>` },
  { tag: 'pm-tab', category: 'Navigation', childOf: 'pm-tabs', demo: `<pm-tab count="2">Inbox</pm-tab>` },
  { tag: 'pm-tab-panel', category: 'Navigation', childOf: 'pm-tabs', demo: `<pm-tab-panel>Your public profile.</pm-tab-panel>` },
  { tag: 'pm-accordion', category: 'Navigation', aka: ['FAQ', 'expansion panel'], playground: ['single', 'transition'],
    demo: `<pm-accordion single>
  <pm-accordion-item heading="Shipping" open>Ships in 2–3 business days.</pm-accordion-item>
  <pm-accordion-item heading="Returns">Free returns within 30 days.</pm-accordion-item>
  <pm-accordion-item><span slot="heading" class="pm-cluster">Warranty<pm-badge tone="success">2 years</pm-badge></span>Two years, worldwide.</pm-accordion-item>
</pm-accordion>` },
  { tag: 'pm-accordion-item', category: 'Navigation', childOf: 'pm-accordion',
    demo: `<pm-accordion-item heading="Shipping">Ships in 2–3 business days.</pm-accordion-item>` },
  // ---- Actions ----
  { tag: 'pm-copy-button', category: 'Actions', aka: ['copy to clipboard'], playground: ['variant', 'size', 'show-label', 'disabled'],
    demo: `<pm-copy-button value="npm i @prismora/elements" show-label></pm-copy-button>` },
  { tag: 'pm-command', category: 'Actions', aka: ['command palette', 'command menu', 'search box', 'spotlight search'], playground: ['transition'],
    demo: `<pm-button variant="outline" tone="neutral" commandfor="demo-cmd" command="--toggle">Open command palette <pm-kbd>Ctrl K</pm-kbd></pm-button>
<pm-command id="demo-cmd">
  <pm-command-item value="new" group="Actions" shortcut="Ctrl N" icon="plus">New project</pm-command-item>
  <pm-command-item value="invite" group="Actions" keywords="share team" icon="users" badge="New">Invite people</pm-command-item>
  <pm-command-item value="theme" group="Actions" keywords="dark light"><svg slot="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>Toggle theme</pm-command-item>
  <pm-command-item value="settings" group="Pages" description="Profile, notifications and the devices you are signed in on" icon="settings" meta="/settings" icon-end="arrow-right">Settings</pm-command-item>
  <pm-command-item value="billing" group="Pages" description="Plan, invoices and payment method" icon="credit-card" meta="/billing" icon-end="arrow-right">Billing</pm-command-item>
  <pm-command-item value="ada" group="People" image="${IMG}" description="Owner · ada@example.com">Ada Lovelace</pm-command-item>
  <pm-command-item value="status" group="People" label="Grace Hopper, away"><span style="inline-size: 0.6rem; block-size: 0.6rem; border-radius: 50%; background: var(--pm-color-warning-solid)"></span><span>Grace Hopper</span><span class="pm-badge" data-tone="warning">Away</span></pm-command-item>
</pm-command>` },
  { tag: 'pm-command-item', category: 'Actions', childOf: 'pm-command', demo: `<pm-command-item value="new" group="Actions" shortcut="Ctrl N">New project</pm-command-item>` },
  { tag: 'pm-toolbar', category: 'Actions', aka: ['button bar'], playground: ['orientation'],
    demo: `<pm-toolbar label="Formatting">
  <pm-toggle-group label="Style" multiple variant="ghost">
    <pm-toggle value="bold" label="Bold"><pm-icon name="bold"></pm-icon></pm-toggle>
    <pm-toggle value="italic" label="Italic"><pm-icon name="italic"></pm-icon></pm-toggle>
    <pm-toggle value="underline" label="Underline"><pm-icon name="underline"></pm-icon></pm-toggle>
  </pm-toggle-group>
  <pm-divider orientation="vertical"></pm-divider>
  <pm-button variant="ghost" size="sm"><pm-icon name="link"></pm-icon>Link</pm-button>
  <pm-button variant="ghost" size="sm"><pm-icon name="image"></pm-icon>Image</pm-button>
  <pm-divider orientation="vertical"></pm-divider>
  <pm-button size="sm">Publish</pm-button>
</pm-toolbar>` },
  // ---- Forms ----
  { tag: 'pm-phone-input', category: 'Forms', aka: ['telephone field', 'country code'], playground: ['size', 'disabled', 'required'],
    demo: `<pm-phone-input label="Mobile number" name="phone" country="GB" hint="We only use it to confirm deliveries." style="inline-size: min(100%, 22rem)"></pm-phone-input>
<pm-phone-input label="Office line" value="+14155550123" countries="US,CA,MX" hint="Only the US, Canada and Mexico." style="inline-size: min(100%, 22rem)"></pm-phone-input>` },
  { tag: 'pm-number-input', category: 'Forms', aka: ['stepper', 'spin button', 'quantity', 'numeric field'], playground: ['size', 'hide-buttons', 'disabled'],
    demo: `<pm-number-input label="Seats" value="3" min="1" max="50" hint="Up to 50 per team."></pm-number-input>` },
  { tag: 'pm-combobox', category: 'Forms', aka: ['autocomplete', 'typeahead', 'searchable select', 'multi select', 'tag input'], playground: ['size', 'multiple', 'creatable', 'clearable', 'disabled', 'transition'],
    demo: `<pm-combobox label="Country" placeholder="Search countries…" clearable>
  <optgroup label="Europe">
    <option value="de">Germany</option>
    <option value="fr">France</option>
    <option value="es">Spain</option>
  </optgroup>
  <optgroup label="Asia">
    <option value="in">India</option>
    <option value="jp">Japan</option>
  </optgroup>
</pm-combobox>
<pm-combobox label="Labels" multiple creatable value="bug,ui" placeholder="Add label…">
  <option value="bug">Bug</option>
  <option value="ui">UI</option>
  <option value="perf">Performance</option>
  <option value="docs">Docs</option>
</pm-combobox>
<pm-combobox label="Go to a guide" placeholder="Type a guide's name…">
  <a href="/docs/upgrading" data-description="Each release" data-group="Releases">Upgrading</a>
  <a href="/docs/versioning" data-description="What versions promise" data-group="Releases">Versioning</a>
  <a href="/docs/browser-support" data-description="Baseline" data-group="Platform">Browser support</a>
</pm-combobox>` },
  { tag: 'pm-date-picker', category: 'Forms', aka: ['date field', 'date range picker'], playground: ['size', 'range', 'disabled'],
    demo: `<pm-date-picker label="Due date" hint="Type a date, or click the month title to jump by month and year."></pm-date-picker>
<pm-date-picker label="Report period" range months="2" presets='[{"label":"Today","value":"today/today"},{"label":"Last 7 days","value":"-6d/today"},{"label":"Last 30 days","value":"-29d/today"},{"label":"This month","value":"month-start/month-end"},{"label":"Year to date","value":"year-start/today"}]'></pm-date-picker>` },
  { tag: 'pm-calendar', category: 'Forms', aka: ['month view', 'date grid'], playground: ['range', 'months', 'view'],
    demo: `<pm-calendar></pm-calendar>` },
  { tag: 'pm-pin-input', category: 'Forms', aka: ['OTP', 'one-time code', 'verification code'], playground: ['length', 'separator', 'separator-text', 'mask', 'size', 'disabled'],
    demo: `<pm-pin-input label="Verification code" length="6" separator="3" hint="We sent it to your phone."></pm-pin-input>` },
  { tag: 'pm-rating', category: 'Forms', aka: ['star rating', 'stars'], playground: ['size', 'max', 'readonly', 'disabled'],
    demo: `<pm-rating label="Rate your stay" value="4"></pm-rating>` },
  { tag: 'pm-segmented', category: 'Forms', aka: ['segmented control', 'view switcher'], playground: ['size', 'full', 'disabled', 'readonly'],
    demo: `<pm-segmented label="View" value="board">
  <pm-segment value="list">List</pm-segment>
  <pm-segment value="board">Board</pm-segment>
  <pm-segment value="calendar">Calendar</pm-segment>
</pm-segmented>` },
  { tag: 'pm-segment', category: 'Forms', childOf: 'pm-segmented', demo: `<pm-segment value="list">List</pm-segment>` },
  { tag: 'pm-file-upload', category: 'Forms', aka: ['dropzone', 'file picker', 'uploader', 'attachments', 'image cropper'], playground: ['multiple', 'disabled', 'readonly', 'hide-label'],
    demo: `<pm-file-upload label="Attachments" accept="image/*,.pdf" multiple max-size="5242880" hint="PNG, JPG or PDF. You can also paste a screenshot."></pm-file-upload>
<pm-file-upload label="Profile picture" accept="image/*" crop="1" hint="A square picture: you can crop it before it is added."></pm-file-upload>` },
  { tag: 'pm-color-picker', category: 'Forms', aka: ['colour picker', 'colour field'], playground: ['alpha', 'inline', 'size', 'disabled'],
    demo: `<pm-color-picker label="Brand colour" value="#7c5cff" swatches="#7c5cff,#0ea5e9,#10b981,#f59e0b,#ef4444,#ec4899,#64748b,#111827"></pm-color-picker>` },
  { tag: 'pm-time-picker', category: 'Forms', aka: ['time field', 'clock'], playground: ['size', 'hour-cycle', 'disabled'],
    demo: `<pm-time-picker label="Start time" value="09:30" step="15" hint="Type a time like 2:30 pm, or pick one."></pm-time-picker>` },
  { tag: 'pm-range-slider', category: 'Forms', aka: ['price range', 'dual slider', 'from and to'], playground: ['show-value', 'disabled', 'size', 'readonly', 'hide-label'],
    demo: `<pm-range-slider label="Price" min="0" max="500" step="10" value="100,350" unit=" €" show-value></pm-range-slider>` },
  { tag: 'pm-toggle-group', category: 'Forms', aka: ['toggle buttons', 'button toggle'], playground: ['multiple', 'size', 'variant', 'disabled', 'readonly'],
    demo: `<pm-toggle-group label="Text style" multiple value="bold">
  <pm-toggle value="bold" label="Bold"><pm-icon name="bold"></pm-icon></pm-toggle>
  <pm-toggle value="italic" label="Italic"><pm-icon name="italic"></pm-icon></pm-toggle>
  <pm-toggle value="underline" label="Underline"><pm-icon name="underline"></pm-icon></pm-toggle>
</pm-toggle-group>
<pm-toggle-group label="Alignment" value="left" required>
  <pm-toggle value="left" label="Align left"><pm-icon name="align-left"></pm-icon></pm-toggle>
  <pm-toggle value="center" label="Align centre"><pm-icon name="align-center"></pm-icon></pm-toggle>
  <pm-toggle value="right" label="Align right"><pm-icon name="align-right"></pm-icon></pm-toggle>
</pm-toggle-group>` },
  { tag: 'pm-toggle', category: 'Forms', childOf: 'pm-toggle-group', demo: `<pm-toggle label="Bold"><pm-icon name="bold"></pm-icon></pm-toggle>` },
  // ---- Display ----
  { tag: 'pm-icon', category: 'Display', aka: ['SVG icon', 'glyph'], playground: ['size'],
    demo: `<pm-icon name="check" size="xl"></pm-icon>
<pm-icon name="star" size="xl" label="Favourite"></pm-icon>
<pm-icon name="bell" size="xl"></pm-icon>
<pm-icon name="settings" size="xl"></pm-icon>
<pm-icon name="search" size="xl"></pm-icon>
<pm-icon name="heart" size="xl" style="color: var(--pm-color-danger-text)"></pm-icon>
<pm-icon name="sparkles" size="xl" style="color: color-mix(in oklab, var(--pm-color-accent-text) 78%, var(--pm-color-fg))"></pm-icon>` },
  { tag: 'pm-tag', category: 'Display', aka: ['chip', 'pill', 'token'], playground: ['variant', 'tone', 'size', 'icon-start', 'removable', 'selectable'],
    choices: { 'icon-start': ['tag', 'star', 'check', 'flag'] },
    demo: `<pm-tag icon-start="tag">Design</pm-tag>
<pm-tag tone="success" removable>Approved</pm-tag>
<pm-tag variant="outline" selectable selected>Filter</pm-tag>
<pm-tag tone="neutral"><pm-avatar slot="start" name="Ada Lovelace" size="xs"></pm-avatar>Ada Lovelace</pm-tag>` },
  { tag: 'pm-kbd', category: 'Display', aka: ['keyboard shortcut', 'hotkey'], demo: `Press <pm-kbd>Ctrl</pm-kbd> + <pm-kbd>K</pm-kbd> to search` },
  { tag: 'pm-divider', category: 'Display', aka: ['separator', 'rule'],
    demo: `<div style="display:grid;gap:.75rem;inline-size:min(100%,24rem)">
  <span>Account settings</span>
  <pm-divider></pm-divider>
  <span>Billing</span>
  <pm-divider>or</pm-divider>
  <div style="display:flex;align-items:center;gap:.75rem;block-size:1.5rem">
    <span>Docs</span><pm-divider orientation="vertical"></pm-divider><span>API</span><pm-divider orientation="vertical"></pm-divider><span>Support</span>
  </div>
</div>` },
  { tag: 'pm-avatar-group', category: 'Display', aka: ['facepile', 'stacked avatars'], playground: ['max', 'size'],
    demo: `<pm-avatar-group max="3" label="Project members">
  <pm-avatar name="Ada Lovelace"></pm-avatar>
  <pm-avatar name="Grace Hopper"></pm-avatar>
  <pm-avatar name="Alan Turing"></pm-avatar>
  <pm-avatar name="Katherine Johnson"></pm-avatar>
  <pm-avatar name="Linus Torvalds"></pm-avatar>
</pm-avatar-group>` },
  { tag: 'pm-empty-state', category: 'Display', aka: ['no data', 'no results', 'blank slate'], playground: ['icon', 'bordered'],
    choices: { icon: ['folder', 'inbox', 'search', 'file'] },
    demo: `<pm-empty-state heading="No projects yet" description="Create your first project to get started." icon="folder" bordered>
  <pm-button icon-start="plus">New project</pm-button>
</pm-empty-state>
<pm-empty-state heading="No results" description="Nothing matches “quartz”. Try another word.">
  <pm-icon slot="icon" name="search"></pm-icon>
  <pm-button variant="outline" tone="neutral">Clear search</pm-button>
</pm-empty-state>` },
  { tag: 'pm-splitter', category: 'Display', aka: ['resizable panels', 'split pane'], playground: ['orientation', 'disabled', 'collapse', 'flush'],
    demo: `<pm-splitter position="35" label="Resize sidebar" style="block-size: 14rem">
  <div slot="start" style="padding: 1rem">Sidebar</div>
  <div slot="end" style="padding: 1rem">Drag the bar, or focus it and use the arrow keys.</div>
</pm-splitter>` },
  // ---- Data ----
  { tag: 'pm-data-table', category: 'Data', aka: ['data grid', 'sortable table', 'filterable table'], playground: ['selectable', 'striped', 'loading', 'searchable', 'column-picker', 'exportable', 'group-by'],
    demo: `<pm-data-table label="Invoices" page-size="8" page-sizes="[8,25,50]" selectable searchable column-picker exportable max-height="20rem" pinned-rows='["INV-1048"]'
  columns='[{"key": "id", "label": "Invoice", "sortable": true, "pin": "start", "width": "8rem"}, {"key": "region", "label": "Region", "sortable": true, "filter": "select", "merge": true}, {"key": "customer", "label": "Customer", "sortable": true, "filter": "text", "group": "Account", "editable": true}, {"key": "owner", "label": "Owner", "sortable": true, "group": "Account", "hidden": false}, {"key": "status", "label": "Status", "sortable": true, "filter": "select", "options": ["Paid", "Pending", "Overdue"], "editable": true}, {"key": "issued", "label": "Issued", "sortable": true, "type": "date", "group": "Dates"}, {"key": "due", "label": "Due", "sortable": true, "type": "date", "group": "Dates"}, {"key": "amount", "label": "Amount", "sortable": true, "type": "currency", "currency": "USD", "filter": "number", "aggregate": "sum", "pin": "end", "editable": true}]'
  rows='[{"id": "INV-1042", "region": "EMEA", "customer": "Acme Corp", "owner": "Ada", "status": "Paid", "issued": "2026-01-01", "due": "2026-02-01", "amount": 1200}, {"id": "INV-1043", "region": "EMEA", "customer": "Globex", "owner": "Grace", "status": "Pending", "issued": "2026-02-04", "due": "2026-03-04", "amount": 860}, {"id": "INV-1044", "region": "EMEA", "customer": "Initech", "owner": "Linus", "status": "Overdue", "issued": "2026-03-07", "due": "2026-04-07", "amount": 2310}, {"id": "INV-1045", "region": "Americas", "customer": "Umbrella", "owner": "Margaret", "status": "Paid", "issued": "2026-04-10", "due": "2026-05-10", "amount": 475}, {"id": "INV-1046", "region": "Americas", "customer": "Hooli", "owner": "Ada", "status": "Pending", "issued": "2026-05-13", "due": "2026-06-13", "amount": 3900}, {"id": "INV-1047", "region": "Americas", "customer": "Stark Ind.", "owner": "Grace", "status": "Overdue", "issued": "2026-06-16", "due": "2026-07-16", "amount": 150}, {"id": "INV-1048", "region": "Americas", "customer": "Wayne Ent.", "owner": "Linus", "status": "Paid", "issued": "2026-07-19", "due": "2026-08-19", "amount": 7420}, {"id": "INV-1049", "region": "APAC", "customer": "Soylent", "owner": "Margaret", "status": "Pending", "issued": "2026-08-22", "due": "2026-09-22", "amount": 980}, {"id": "INV-1050", "region": "APAC", "customer": "Wonka", "owner": "Ada", "status": "Overdue", "issued": "2026-09-25", "due": "2026-10-25", "amount": 640}, {"id": "INV-1051", "region": "APAC", "customer": "Tyrell", "owner": "Grace", "status": "Paid", "issued": "2026-01-01", "due": "2026-02-01", "amount": 5210}, {"id": "INV-1052", "region": "APAC", "customer": "Cyberdyne", "owner": "Linus", "status": "Pending", "issued": "2026-02-04", "due": "2026-03-04", "amount": 1330}, {"id": "INV-1053", "region": "APAC", "customer": "Aperture", "owner": "Margaret", "status": "Overdue", "issued": "2026-03-07", "due": "2026-04-07", "amount": 2775}]'>
  <pm-button slot="toolbar" size="sm" variant="outline" tone="neutral" icon-start="plus">New invoice</pm-button>
</pm-data-table>` },
  { tag: 'pm-table', category: 'Data', aka: ['simple table', 'sort table'], playground: ['striped', 'loading'],
    demo: `<pm-table label="Plans" striped columns='[{"key": "plan", "label": "Plan", "sortable": true}, {"key": "seats", "label": "Seats", "type": "number", "sortable": true}, {"key": "price", "label": "Price / month", "type": "currency", "sortable": true}, {"key": "renews", "label": "Renews", "type": "date"}]' rows='[{"plan": "Starter", "seats": 3, "price": 0, "renews": "2027-01-15"}, {"plan": "Team", "seats": 25, "price": 240, "renews": "2026-12-31"}, {"plan": "Business", "seats": 120, "price": 1450, "renews": "2027-03-01"}, {"plan": "Enterprise", "seats": 900, "price": 9800, "renews": "2027-06-30"}]'></pm-table>
<pm-table label="Archived plans" columns='[{"key": "plan", "label": "Plan"}, {"key": "seats", "label": "Seats", "type": "number"}, {"key": "price", "label": "Price / month", "type": "currency"}]' rows='[]'>
  <span slot="empty" class="pm-cluster" style="justify-content: center"><pm-icon name="archive"></pm-icon>No archived plans. Plans you retire are listed here.</span>
</pm-table>` },
  { tag: 'pm-stat', category: 'Data', aka: ['KPI', 'metric', 'statistic'], playground: ['trend', 'size', 'icon'],
    choices: { icon: ['wallet', 'users', 'activity', 'bar-chart'] },
    demo: `<pm-stat label="Monthly revenue" value="$48,210" delta="+12.5%" trend="up" description="vs. last month" icon="wallet"></pm-stat>
<pm-stat label="Churn" value="2.1%" delta="+0.4%" trend="up" inverse description="vs. last month">
  <pm-icon slot="icon" name="users"></pm-icon>
  <pm-sparkline type="area" values="1.4,1.5,1.5,1.7,1.8,2.0,2.1" label="Churn, last 7 months" tone="danger"></pm-sparkline>
</pm-stat>` },
  { tag: 'pm-timeline', category: 'Data', aka: ['history', 'activity log'],
    demo: `<pm-timeline>
  <pm-timeline-item heading="Order placed" time="9:41" tone="success" icon="check">Payment confirmed.</pm-timeline-item>
  <pm-timeline-item heading="Shipped" time="14:02" tone="info"><pm-icon slot="icon" name="truck"></pm-icon>Handed to the courier.</pm-timeline-item>
  <pm-timeline-item heading="Delivered" time="Tomorrow">Estimated before noon.</pm-timeline-item>
</pm-timeline>` },
  { tag: 'pm-timeline-item', category: 'Data', childOf: 'pm-timeline', demo: `<pm-timeline-item heading="Shipped" time="14:02">Handed to the courier.</pm-timeline-item>` },
  { tag: 'pm-chart', category: 'Data', aka: ['graph', 'plot', 'diagram'], playground: ['type', 'stacked', 'min', 'max', 'hide-legend', 'loading', 'height'],
    demo: `<pm-chart type="bar" label="Revenue and costs by month" value-prefix="$" labels="Jan,Feb,Mar,Apr,May,Jun"
  series='[{"name":"Revenue","values":[4200,5100,4800,6300,7200,8100]},{"name":"Costs","values":[2800,3000,3100,3300,3600,3900]}]'></pm-chart>
<pm-chart type="donut" label="Traffic by source" labels="Search,Direct,Social,Referral" values="46,28,16,10" value-suffix="%"></pm-chart>
<pm-chart type="area" stacked label="Sessions by device" labels="Mon,Tue,Wed,Thu,Fri,Sat,Sun"
  series='[{"name":"Desktop","values":[820,910,880,940,860,420,380]},{"name":"Phone","values":[540,580,610,590,640,780,820]},{"name":"Tablet","values":[120,110,130,125,140,210,230]}]'></pm-chart>
<pm-chart type="combo" label="Orders and conversion rate by month" labels="Jan,Feb,Mar,Apr,May,Jun"
  series='[{"name":"Orders","values":[310,342,298,401,455,502]},{"name":"Conversion","values":[2.1,2.4,2.2,2.9,3.1,3.4],"suffix":"%"}]'></pm-chart>
<pm-chart type="scatter" label="Price, rating and reviews of products" labels="Price,Rating,Reviews"
  series='[{"name":"Headphones","points":[{"x":59,"y":4.1,"size":320,"label":"Pulse"},{"x":129,"y":4.5,"size":890,"label":"Studio"},{"x":249,"y":4.7,"size":410,"label":"Pro"}]},{"name":"Speakers","points":[{"x":39,"y":3.8,"size":150,"label":"Mini"},{"x":99,"y":4.3,"size":620,"label":"Home"},{"x":189,"y":4.0,"size":240,"label":"Party"}]}]'></pm-chart>
<pm-chart type="radar" label="Plans compared" labels="Speed,Storage,Support,Security,Price"
  series='[{"name":"Starter","values":[3,2,2,3,5]},{"name":"Business","values":[4,4,5,5,3]}]'></pm-chart>
<pm-chart type="funnel" label="Checkout funnel" labels="Visited,Added to cart,Checkout,Paid" values="12400,3720,1580,1210"></pm-chart>
<pm-chart type="heatmap" label="Deploys per day, last 10 weeks" labels="W1,W2,W3,W4,W5,W6,W7,W8,W9,W10"
  series='[{"name":"Mon","values":[4,6,3,7,5,8,6,9,7,10]},{"name":"Tue","values":[5,7,6,8,9,7,10,11,9,12]},{"name":"Wed","values":[3,4,5,6,4,7,8,6,9,8]},{"name":"Thu","values":[6,5,7,9,8,10,9,12,11,13]},{"name":"Fri","values":[2,3,2,4,3,5,4,3,5,4]},{"name":"Sat","values":[0,1,0,0,1,0,2,1,0,1]},{"name":"Sun","values":[0,0,1,0,0,1,0,0,1,0]}]'></pm-chart>
<pm-chart type="gauge" label="Storage used" labels="of 2 TB plan" values="72" value-suffix="%"></pm-chart>` },
  { tag: 'pm-sparkline', category: 'Data', aka: ['mini chart', 'trend line'], playground: ['type', 'tone'],
    demo: `<pm-sparkline values="4,6,5,8,7,11,12" label="Revenue, last 7 days" tone="success"></pm-sparkline>
<pm-sparkline type="area" values="9,8,8,6,7,5,4" label="Errors, last 7 days" tone="danger"></pm-sparkline>
<pm-sparkline type="bar" values="3,5,4,7,6,8,5" label="Sign-ups, last 7 days"></pm-sparkline>` },
  { tag: 'pm-meter', category: 'Data', aka: ['gauge', 'usage bar'], playground: ['size', 'segments', 'hide-value', 'value'],
    demo: `<pm-meter label="Storage" value="72" low="60" high="85" optimum="20" value-text="72 GB of 100 GB"></pm-meter>
<pm-meter label="Password strength" value="3" max="4" segments="4" low="1.5" high="2.5" optimum="4" value-text="Strong"></pm-meter>` },
  { tag: 'pm-format-number', category: 'Data', aka: ['currency', 'percent', 'number format'], playground: ['format', 'count-up'],
    demo: `<dl class="pm-cluster" style="gap: var(--pm-space-8); margin: 0">
  <div class="pm-stack" style="gap: 2px"><dt class="pm-text-xs pm-muted">Currency, counting up</dt><dd class="pm-text-2xl" style="margin: 0; font-weight: 600"><pm-format-number value="48210" format="currency" currency="USD" count-up></pm-format-number></dd></div>
  <div class="pm-stack" style="gap: 2px"><dt class="pm-text-xs pm-muted">Compact</dt><dd class="pm-text-2xl" style="margin: 0; font-weight: 600"><pm-format-number value="1284000" format="compact"></pm-format-number></dd></div>
  <div class="pm-stack" style="gap: 2px"><dt class="pm-text-xs pm-muted">Percent</dt><dd class="pm-text-2xl" style="margin: 0; font-weight: 600"><pm-format-number value="0.427" format="percent" digits="1"></pm-format-number></dd></div>
</dl>` },
  { tag: 'pm-scheduler', category: 'Data', aka: ['event calendar', 'agenda', 'week view'], playground: ['view', 'hide-weekends', 'start-hour', 'end-hour'],
    demo: `<pm-scheduler label="Team calendar" date="2026-12-14" start-hour="8" end-hour="18" height="24rem" style="inline-size: 100%" events='[{"id":"1","title":"Stand-up","start":"2026-12-14T09:30","end":"2026-12-14T10:00"},{"id":"2","title":"Design review","start":"2026-12-14T10:00","end":"2026-12-14T11:30","tone":"secondary"},{"id":"3","title":"Customer call","start":"2026-12-14T10:30","end":"2026-12-14T11:00","tone":"success"},{"id":"4","title":"Lunch","start":"2026-12-15T12:00","end":"2026-12-15T13:00","tone":"neutral"},{"id":"5","title":"Sprint planning","start":"2026-12-16T14:00","end":"2026-12-16T16:00"},{"id":"6","title":"Release","start":"2026-12-17T00:00","end":"2026-12-17T23:59","allDay":true,"tone":"warning"},{"id":"7","title":"1:1 with Grace","start":"2026-12-18T15:00","end":"2026-12-18T15:45","tone":"info"}]'></pm-scheduler>` },
  { tag: 'pm-inline-edit', category: 'Forms', aka: ['edit in place', 'click to edit'], playground: ['required', 'disabled'],
    demo: `<div class="pm-stack" style="gap: var(--pm-space-3)">
  <h3 class="pm-text-xl" style="margin: 0"><pm-inline-edit label="Project name" value="Website redesign" required></pm-inline-edit></h3>
  <p class="pm-muted" style="margin: 0">Owner: <pm-inline-edit label="Owner" placeholder="Unassigned"></pm-inline-edit></p>
</div>` },
  { tag: 'pm-share-button', category: 'Actions', aka: ['share sheet', 'social share'], playground: ['variant', 'icon-only', 'disabled'],
    demo: `<pm-share-button share-title="Prismora" text="One seed, every theme." url="${SITE_URL}"></pm-share-button>
<pm-share-button icon-only variant="ghost" label="Share this page"></pm-share-button>` },
  { tag: 'pm-code-block', category: 'Display', aka: ['syntax highlighting', 'code snippet'], playground: ['line-numbers', 'wrap', 'hide-copy', 'hide-wrap', 'compact'],
    demo: `<pm-code-block label="theme.ts" line-numbers style="inline-size: min(100%, 34rem)">import { defineTheme } from '@prismora/elements/theme';

// One seed colour makes the whole palette.
export default defineTheme({
  seed: '#7c5cff',
  surface: 'glass',
  radius: 12,
});</pm-code-block>
<pm-code-block label="Install" sync="package-manager" hide-wrap style="inline-size: min(100%, 34rem)"><pre data-variant="npm">npm install @prismora/elements</pre><pre data-variant="pnpm">pnpm add @prismora/elements</pre><pre data-variant="bun">bun add @prismora/elements</pre><button slot="actions" type="button" class="pm-button" data-variant="ghost" data-tone="neutral" data-size="xs">Run</button></pm-code-block>
<pm-code-block compact prompt="$" language="shell" style="inline-size: min(100%, 34rem)">npm create acme@latest</pm-code-block>
<pm-code-block label="Highlighted at build time" style="inline-size: min(100%, 34rem)"><pre><code><span style="color: color-mix(in oklab, var(--pm-color-accent-text) 78%, var(--pm-color-fg))">import</span> { defineTheme } <span style="color: color-mix(in oklab, var(--pm-color-accent-text) 78%, var(--pm-color-fg))">from</span> <span style="color: color-mix(in oklab, var(--pm-color-success-text) 78%, var(--pm-color-fg))">'@prismora/elements/theme'</span>;</code></pre></pm-code-block>` },
  { tag: 'pm-qr-code', category: 'Display', aka: ['QR'], playground: ['size', 'error-correction'],
    demo: `<pm-qr-code value="${SITE_URL}" label="Open ${new URL(SITE_URL).host}">${new URL(SITE_URL).host}</pm-qr-code>` },
  { tag: 'pm-virtual-list', category: 'Display', aka: ['infinite scroll', 'virtual scroll', 'windowing', 'long list'], playground: ['item-height'],
    demo: `<pm-virtual-list label="Log lines" item-height="36" height="16rem" style="inline-size: min(100%, 24rem)" items='${JSON.stringify(Array.from({ length: 300 }, (_x, i) => `Line ${i + 1}: request served in ${20 + ((i * 37) % 180)} ms`))}'></pm-virtual-list>` },
  { tag: 'pm-cascader', category: 'Forms', aka: ['nested select', 'dependent select'], playground: ['any-level', 'size', 'required', 'disabled', 'readonly', 'hide-label'],
    demo: `<pm-cascader label="Location" name="city" value="munich" style="inline-size: min(100%, 20rem)" options='[{"value":"de","label":"Germany","children":[{"value":"de-be","label":"Berlin","children":[{"value":"mitte","label":"Mitte"},{"value":"kreuzberg","label":"Kreuzberg"}]},{"value":"de-by","label":"Bavaria","children":[{"value":"munich","label":"Munich"},{"value":"nuremberg","label":"Nuremberg"}]}]},{"value":"jp","label":"Japan","children":[{"value":"jp-13","label":"Tokyo","children":[{"value":"shibuya","label":"Shibuya"},{"value":"shinjuku","label":"Shinjuku"}]}]},{"value":"is","label":"Iceland","disabled":true}]'></pm-cascader>` },
  { tag: 'pm-tree-select', category: 'Forms', aka: ['hierarchical select'], playground: ['multiple', 'searchable', 'expand-all', 'size', 'required', 'disabled', 'readonly', 'hide-label'],
    demo: `<pm-tree-select label="Folders" name="folders" multiple searchable value="invoices,q1" style="inline-size: min(100%, 20rem)" options='[{"value":"docs","label":"Documents","children":[{"value":"invoices","label":"Invoices"},{"value":"contracts","label":"Contracts"},{"value":"reports","label":"Reports","children":[{"value":"q1","label":"Q1 report"},{"value":"q2","label":"Q2 report"}]}]},{"value":"media","label":"Media","children":[{"value":"photos","label":"Photos"},{"value":"video","label":"Video"}]},{"value":"archive","label":"Archive"}]'></pm-tree-select>` },
  { tag: 'pm-transfer', category: 'Forms', aka: ['dual list', 'pick list'], playground: ['searchable', 'required', 'disabled', 'readonly', 'hide-label'],
    demo: `<pm-transfer label="Table columns" name="columns" source-label="Hidden" target-label="Shown" value='["name","email"]' style="inline-size: min(100%, 34rem)" options='[{"value":"name","label":"Name"},{"value":"email","label":"Email"},{"value":"role","label":"Role"},{"value":"team","label":"Team"},{"value":"status","label":"Status"},{"value":"created","label":"Created"},{"value":"last","label":"Last active"}]'></pm-transfer>` },
  { tag: 'pm-editor', category: 'Forms', aka: ['WYSIWYG', 'rich text editor'], playground: ['required', 'disabled', 'readonly'],
    demo: `<pm-editor label="Description" name="description" placeholder="Describe the change…" hint="Select text to format it. Ctrl+K adds a link." value="<p>Ship the <strong>new charts</strong> on Monday.</p><ul><li>Update the docs</li><li>Tell support</li></ul>" style="inline-size: min(100%, 34rem)"></pm-editor>` },
  { tag: 'pm-block-editor', category: 'Forms', aka: ['content editor', 'slash commands'], playground: ['stats', 'toolbar', 'required', 'disabled', 'readonly'],
    choices: { toolbar: ['full', 'minimal'] },
    demo: `<pm-block-editor label="Article" name="body" stats hint="Type / for blocks, select text to format it, drag the handle to move a block." value="<h2>Release notes</h2><p>This week we shipped <strong>faster search</strong> and a <mark>new dashboard</mark>.</p><ul data-checklist><li data-checked='true'>Update the docs</li><li>Tell support</li></ul><aside data-tone='info'>Tip: press / on an empty line for every kind of block.</aside><pre data-lang='ts'><code>const results = await search(query);</code></pre>" style="inline-size: min(100%, 46rem)"></pm-block-editor>` },
  { tag: 'pm-signature', category: 'Forms', aka: ['signature pad', 'sign'], playground: ['required', 'disabled', 'readonly', 'hide-label'],
    demo: `<pm-signature label="Signature" name="signature" hint="Use your finger, a pen or the mouse." style="inline-size: min(100%, 26rem)"></pm-signature>` },
  { tag: 'pm-tour', category: 'Overlays', aka: ['product tour', 'walkthrough', 'coach marks'],
    demo: `<pm-button id="demo-tour-a" commandfor="demo-tour" command="--start">Start the tour</pm-button>
<pm-button id="demo-tour-b" variant="outline" tone="neutral" icon-start="settings">Settings</pm-button>
<pm-tour id="demo-tour" label="Product tour" steps='[{"target":"#demo-tour-a","title":"Start here","text":"This button starts the tour again at any time."},{"target":"#demo-tour-b","title":"Settings","text":"Change your theme and notifications here."},{"title":"That is it","text":"A step without a target is shown in the middle of the screen."}]'></pm-tour>` },
  { tag: 'pm-countdown', category: 'Display', aka: ['timer'], playground: ['variant', 'size'],
    demo: `<pm-countdown to="1036800" label="Launch in"></pm-countdown>
<p>Offer ends in <pm-countdown to="5400" variant="inline" units="h,m,s" label="Offer ends in"></pm-countdown></p>` },
  { tag: 'pm-chat', category: 'Display', aka: ['chat bubble', 'messages', 'conversation'],
    demo: `<div class="pm-stack" style="inline-size: min(100%, 28rem)">
<pm-chat label="Conversation with Ada" style="block-size: 20rem">
  <span class="pm-chat-day">Today</span>
  <pm-chat-message name="Ada" time="09:41"><pm-avatar slot="avatar" name="Ada Lovelace" size="sm"></pm-avatar>Hi! Is the March invoice ready?<pm-button slot="actions" size="xs" variant="ghost" tone="neutral" icon icon-start="thumbs-up" label="Like"></pm-button><pm-button slot="actions" size="xs" variant="ghost" tone="neutral" icon icon-start="reply" label="Reply"></pm-button></pm-chat-message>
  <pm-chat-message from="me" time="09:42" status="Read">Almost. I am adding the last two line items now.</pm-chat-message>
  <pm-chat-message name="Ada" typing><pm-avatar slot="avatar" name="Ada Lovelace" size="sm"></pm-avatar></pm-chat-message>
</pm-chat>
<pm-composer label="Message Ada" placeholder="Write a message, @ to mention someone" mentions-label="People in this chat" mentions='[{"id":"u1","label":"Ada Lovelace","description":"Engineering"},{"id":"u2","label":"Grace Hopper","description":"Design"},{"id":"u3","label":"Alan Turing","description":"Research"},{"id":"u4","label":"Katherine Johnson","description":"Finance"}]'>
  <pm-tag slot="top" icon-start="paperclip" removable>invoice-march.pdf</pm-tag>
  <pm-button slot="start" size="sm" variant="ghost" tone="neutral" icon icon-start="paperclip" label="Attach a file"></pm-button>
</pm-composer>
</div>` },
  { tag: 'pm-chat-message', category: 'Display', childOf: 'pm-chat', aka: ['chat bubble'], demo: `<pm-chat-message name="Ada" time="09:41">Hello</pm-chat-message>` },
  { tag: 'pm-ai-response', category: 'Display', aka: ['streamed answer', 'Markdown'], playground: ['streaming', 'images'],
    demo: `<pm-ai-response value="Revenue grew **12%** this quarter, mostly from renewals.&#10;&#10;\`\`\`ui&#10;&#123;&quot;type&quot;:&quot;grid&quot;,&quot;children&quot;:[&#10;  &#123;&quot;type&quot;:&quot;stat&quot;,&quot;label&quot;:&quot;Revenue&quot;,&quot;value&quot;:&quot;$48,200&quot;,&quot;delta&quot;:&quot;+12%&quot;,&quot;trend&quot;:&quot;up&quot;&#125;,&#10;  &#123;&quot;type&quot;:&quot;stat&quot;,&quot;label&quot;:&quot;Renewals&quot;,&quot;value&quot;:&quot;312&quot;,&quot;delta&quot;:&quot;+9%&quot;,&quot;trend&quot;:&quot;up&quot;&#125;&#10;]&#125;&#10;\`\`\`&#10;&#10;- Churn is down to **1.8%**&#10;- [Open the report](/docs)"></pm-ai-response>` },
  { tag: 'pm-composer', category: 'Display', childOf: 'pm-chat', aka: ['message box', 'prompt field'], demo: `<pm-composer label="Message" placeholder="Write a message, @ to mention someone" mentions='[{"id":"u1","label":"Ada Lovelace"},{"id":"u2","label":"Grace Hopper"}]'></pm-composer>` },
  { tag: 'pm-description-list', category: 'Data', aka: ['key-value list', 'definition list', 'properties'], playground: ['layout', 'divided', 'columns'],
    demo: `<pm-description-list divided label="Subscription">
  <pm-description-item label="Plan">Pro <pm-badge tone="success">Active</pm-badge></pm-description-item>
  <pm-description-item label="Billing email">ada@example.com</pm-description-item>
  <pm-description-item label="Renews">1 March 2027</pm-description-item>
  <pm-description-item><span slot="label" class="pm-cluster" style="--pm-gap: var(--pm-space-1)"><pm-icon name="users"></pm-icon>Seats</span>12 of 20 used</pm-description-item>
</pm-description-list>` },
  { tag: 'pm-description-item', category: 'Data', childOf: 'pm-description-list', demo: `<pm-description-item label="Plan">Pro</pm-description-item>` },
  { tag: 'pm-tree', category: 'Data', aka: ['tree view', 'file tree', 'outline'], playground: ['selection', 'filter'],
    demo: `<pm-tree label="Project files">
  <pm-tree-item label="src" expanded>
    <pm-icon slot="icon" name="folder"></pm-icon>
    <pm-tree-item label="components">
      <pm-icon slot="icon" name="folder"></pm-icon>
      <pm-badge slot="end" tone="neutral">2</pm-badge>
      <pm-tree-item label="Button.ts"><pm-icon slot="icon" name="code"></pm-icon></pm-tree-item>
      <pm-tree-item label="Card.ts"><pm-icon slot="icon" name="code"></pm-icon></pm-tree-item>
    </pm-tree-item>
    <pm-tree-item label="index.ts">
      <pm-icon slot="icon" name="code"></pm-icon>
      <button slot="end" data-reveal class="pm-button" data-variant="ghost" data-size="sm" data-icon aria-label="More for index.ts">…</button>
    </pm-tree-item>
  </pm-tree-item>
  <pm-tree-item label="package.json"><pm-icon slot="icon" name="file"></pm-icon></pm-tree-item>
  <pm-tree-item label="README.md"><pm-icon slot="icon" name="file-text"></pm-icon></pm-tree-item>
  <pm-tree-item label="CHANGELOG.md" value="CHANGELOG.md"><pm-icon slot="icon" name="file-text"></pm-icon><span slot="label">CHANGELOG.md <pm-badge tone="accent">new</pm-badge></span></pm-tree-item>
</pm-tree>
<pm-tree label="Permissions" selection="checkbox">
  <pm-tree-item label="Billing" expanded>
    <pm-tree-item label="View invoices" value="billing.view" checked></pm-tree-item>
    <pm-tree-item label="Pay invoices" value="billing.pay"></pm-tree-item>
  </pm-tree-item>
  <pm-tree-item label="Members" expanded>
    <pm-tree-item label="Invite" value="members.invite"></pm-tree-item>
    <pm-tree-item label="Remove" value="members.remove"></pm-tree-item>
  </pm-tree-item>
</pm-tree>` },
  { tag: 'pm-tree-item', category: 'Data', childOf: 'pm-tree', demo: `<pm-tree-item label="index.ts"></pm-tree-item>` },
  { tag: 'pm-carousel', category: 'Data', aka: ['image gallery', 'slideshow', 'slider'], playground: ['per-view', 'autoplay', 'paused', 'loop', 'hide-dots', 'hide-controls'],
    demo: `<pm-carousel label="Surface styles" per-view="2">
  <pm-card heading="Glass" description="Frosted, translucent surfaces."><div slot="media" style="aspect-ratio: 16 / 9; background: linear-gradient(135deg, var(--pm-color-accent-solid), var(--pm-color-info-solid))"></div></pm-card>
  <pm-card heading="Gradient" description="OKLCH-interpolated fills."><div slot="media" style="aspect-ratio: 16 / 9; background: linear-gradient(135deg, var(--pm-color-secondary-solid), var(--pm-color-warning-solid))"></div></pm-card>
  <pm-card heading="Neumorphic" description="Soft, extruded shapes."><div slot="media" style="aspect-ratio: 16 / 9; background: linear-gradient(135deg, var(--pm-color-neutral-solid), var(--pm-color-border-strong))"></div></pm-card>
  <pm-card heading="Flat" description="Solid fills, hairline borders."><div slot="media" style="aspect-ratio: 16 / 9; background: linear-gradient(135deg, var(--pm-color-success-solid), var(--pm-color-info-solid))"></div></pm-card>
  <pm-card heading="Outline" description="Lines only, no fills."><div slot="media" style="aspect-ratio: 16 / 9; background: linear-gradient(135deg, var(--pm-color-danger-solid), var(--pm-color-warning-solid))"></div></pm-card>
</pm-carousel>` },
  { tag: 'pm-list', category: 'Data', aka: ['list view', 'list group'], playground: ['divided', 'bordered'],
    demo: `<pm-list label="Team" bordered divided>
  <pm-list-item heading="Ada Lovelace" description="ada@example.com" href="#ada">
    <pm-avatar slot="start" name="Ada Lovelace"></pm-avatar>
    <pm-badge slot="end" tone="success">Owner</pm-badge>
  </pm-list-item>
  <pm-list-item heading="Grace Hopper" description="grace@example.com" href="#grace">
    <pm-avatar slot="start" name="Grace Hopper"></pm-avatar>
    <span slot="end">Editor</span>
  </pm-list-item>
  <pm-list-item heading="Alan Turing" description="Invited 2 days ago">
    <pm-avatar slot="start" name="Alan Turing"></pm-avatar>
    <pm-button slot="end" size="sm" variant="ghost">Resend</pm-button>
  </pm-list-item>
</pm-list>
<pm-list label="Inbox (swipe a row, or press the button at its end)" divided style="margin-block-start: 1rem">
  <pm-list-item heading="Weekly report" description="Swipe left to delete, right to archive" icon-start="mail" interactive>
    <pm-button slot="swipe-start" size="sm" tone="success" icon-start="archive">Archive</pm-button>
    <pm-button slot="swipe-end" size="sm" tone="danger" icon-start="trash">Delete</pm-button>
  </pm-list-item>
  <pm-list-item heading="Invoice #2041" description="Paid · 2 days ago" icon-start="mail" interactive>
    <pm-button slot="swipe-end" size="sm" tone="danger" icon-start="trash">Delete</pm-button>
  </pm-list-item>
</pm-list>` },
  { tag: 'pm-list-item', category: 'Data', childOf: 'pm-list', demo: `<pm-list-item heading="Notifications" description="Email and push"></pm-list-item>` },
  { tag: 'pm-kanban', category: 'Data', aka: ['task board', 'columns of cards'], playground: ['addable', 'disabled'],
    demo: `<pm-kanban label="Sales pipeline" addable columns='[{"id":"lead","title":"Lead"},{"id":"qualified","title":"Qualified","tone":"info"},{"id":"proposal","title":"Proposal","tone":"warning","limit":2},{"id":"won","title":"Won","tone":"success"}]' items='[{"id":"1","column":"lead","title":"Northwind Traders","text":"Asked for a demo of the reporting add-on.","tags":["Inbound"],"meta":"$4,800","assignee":"Ada Lovelace"},{"id":"2","column":"lead","title":"Tailspin Toys","tags":[{"label":"Referral","tone":"accent"}],"meta":"$12,000","assignee":"Grace Hopper"},{"id":"3","column":"qualified","title":"Contoso","text":"Security review booked for Thursday.","tags":["Enterprise"],"meta":"$38,500","assignee":"Linus Torvalds"},{"id":"4","column":"proposal","title":"Fabrikam","text":"Waiting for legal to sign the order form.","tags":[{"label":"Blocked","tone":"danger"}],"meta":"$21,000","assignee":"Ada Lovelace","tone":"danger"},{"id":"5","column":"proposal","title":"Adatum","meta":"$9,200","assignee":"Mina Park"},{"id":"6","column":"won","title":"Litware","tags":[{"label":"Annual","tone":"success"}],"meta":"$16,400","assignee":"Grace Hopper"}]'></pm-kanban>` },
  { tag: 'pm-sortable', category: 'Data', aka: ['drag and drop', 'reorder'],
    demo: `<pm-sortable label="Priorities">
  <div data-value="design"><pm-icon name="grip-vertical" data-handle></pm-icon>Design review</div>
  <div data-value="api"><pm-icon name="grip-vertical" data-handle></pm-icon>API release</div>
  <div data-value="docs"><pm-icon name="grip-vertical" data-handle></pm-icon>Docs update</div>
  <div data-value="launch"><pm-icon name="grip-vertical" data-handle></pm-icon>Launch post</div>
</pm-sortable>` },
  { tag: 'pm-relative-time', category: 'Data', aka: ['time ago', 'timestamp'], playground: ['format', 'numeric'],
    demo: `<span>Updated <pm-relative-time datetime="2026-01-01T09:00:00Z"></pm-relative-time></span>` },
  // ---- Navigation ----
  { tag: 'pm-breadcrumb', category: 'Navigation', aka: ['breadcrumbs', 'path'], playground: ['max'],
    demo: `<pm-breadcrumb>
  <pm-breadcrumb-item href="#">Home</pm-breadcrumb-item>
  <pm-breadcrumb-item href="#">Projects</pm-breadcrumb-item>
  <pm-breadcrumb-item href="#">Prismora</pm-breadcrumb-item>
  <pm-breadcrumb-item>Settings</pm-breadcrumb-item>
</pm-breadcrumb>` },
  { tag: 'pm-breadcrumb-item', category: 'Navigation', childOf: 'pm-breadcrumb', demo: `<pm-breadcrumb-item href="#">Projects</pm-breadcrumb-item>` },
  { tag: 'pm-pagination', category: 'Navigation', aka: ['pager', 'page numbers'], playground: ['variant', 'siblings', 'size', 'disabled'],
    demo: `<pm-pagination pages="24" page="7"></pm-pagination>` },
  { tag: 'pm-wizard', category: 'Forms', aka: ['multi-step form'], playground: ['current'],
    demo: `<pm-wizard label="New project" style="inline-size: min(100%, 36rem)">
  <pm-wizard-step label="Project" description="Name and address">
    <pm-input label="Project name" name="name" required></pm-input>
    <pm-input label="Address" name="url" type="url" placeholder="https://"></pm-input>
  </pm-wizard-step>
  <pm-wizard-step label="Team" description="Who works on it">
    <pm-input label="Invite by email" name="invite" type="email" hint="We send them a link."></pm-input>
    <pm-radio-group label="Visibility" name="visibility" value="team"><pm-radio value="team">Team only</pm-radio><pm-radio value="public">Anyone with the link</pm-radio></pm-radio-group>
  </pm-wizard-step>
  <pm-wizard-step label="Review">
    <p>Check the details, then create the project. You can change them later in its settings.</p>
  </pm-wizard-step>
</pm-wizard>` },
  { tag: 'pm-wizard-step', category: 'Forms', childOf: 'pm-wizard', demo: `<pm-wizard-step label="Team" description="Who works on it"><pm-input label="Invite by email" type="email"></pm-input></pm-wizard-step>` },
  { tag: 'pm-steps', category: 'Navigation', aka: ['stepper', 'progress steps'], playground: ['orientation', 'clickable'],
    demo: `<pm-steps current="1" label="Checkout">
  <pm-step label="Cart" description="3 items"></pm-step>
  <pm-step label="Shipping" description="Address and method"></pm-step>
  <pm-step label="Payment"><pm-icon slot="icon" name="credit-card"></pm-icon></pm-step>
  <pm-step label="Review"></pm-step>
</pm-steps>` },
  { tag: 'pm-step', category: 'Navigation', childOf: 'pm-steps', demo: `<pm-step label="Shipping" description="Address and method"></pm-step>` },
  { tag: 'pm-toc', category: 'Navigation', aka: ['table of contents', 'on this page', 'scrollspy'], playground: ['collapse', 'open'],
    demo: `<pm-toc style="inline-size: min(100%, 14rem)">
  <nav class="pm-toc" aria-label="On this page">
    <a href="/components/toc#overview">Overview</a>
    <a href="/components/toc#attributes">Attributes</a>
    <a href="/components/toc#events" data-level="3">Events</a>
    <a href="/components/toc#slots" data-level="3">Slots</a>
    <a href="/components/toc#css-parts" data-level="3">CSS parts</a>
  </nav>
</pm-toc>
<pm-toc label="On this page" collapse style="inline-size: min(100%, 22rem)">
  <nav class="pm-toc" aria-label="On this page">
    <a href="/components/toc#overview">Overview</a>
    <a href="/components/toc#attributes">Attributes</a>
    <a href="/components/toc#events" data-level="3">Events</a>
    <a href="/components/toc#slots" data-level="3">Slots</a>
    <a href="/components/toc#css-parts" data-level="3">CSS parts</a>
  </nav>
</pm-toc>` },
  { tag: 'pm-nav-filter', category: 'Navigation', aka: ['search in a menu'], playground: ['shortcut'],
    demo: `<pm-nav-filter label="Filter guides" shortcut="/" count-label="{count} of {total} guides" empty-label="No guide matches" style="inline-size: min(100%, 18rem)">
  <nav class="pm-nav" aria-label="Guides">
    <div class="pm-nav-group" data-labelled>
      <p class="pm-nav-heading">Start</p>
      <a class="pm-nav-link" href="/docs"><span class="pm-nav-label">Getting started</span></a>
      <a class="pm-nav-link" href="/docs/frameworks"><span class="pm-nav-label">Frameworks</span></a>
    </div>
    <div class="pm-nav-group" data-labelled>
      <p class="pm-nav-heading">Guides</p>
      <a class="pm-nav-link" href="/docs/theming"><span class="pm-nav-label">Theming</span></a>
      <a class="pm-nav-link" href="/docs/accessibility"><span class="pm-nav-label">Accessibility</span></a>
      <a class="pm-nav-link" href="/docs/ssr"><span class="pm-nav-label">Server rendering</span></a>
    </div>
  </nav>
</pm-nav-filter>` },
  { tag: 'pm-nav', category: 'Navigation', aka: ['sidebar', 'side navigation', 'navigation menu'], playground: ['collapsed'],
    demo: `<pm-nav label="Main" style="inline-size: min(100%, 20rem)">
  <pm-nav-group label="Workspace">
    <pm-nav-item href="#home" label="Home" icon="home"></pm-nav-item>
    <pm-nav-item href="#inbox" label="Inbox" icon="inbox" count="4" count-label="{count} unread"></pm-nav-item>
    <pm-nav-item href="#alerts" label="Alerts" icon="bell" count="128" tone="danger" count-label="{count} alerts"></pm-nav-item>
    <pm-nav-item label="Projects"><pm-icon slot="icon" name="folder"></pm-icon>
      <pm-nav-item href="#web" label="Website" current></pm-nav-item>
      <pm-nav-item href="#app" label="Mobile app"></pm-nav-item>
    </pm-nav-item>
    <pm-nav-item href="#reports" label="Reports"><pm-icon slot="icon" name="bar-chart"></pm-icon><pm-badge slot="end" tone="success">New</pm-badge></pm-nav-item>
  </pm-nav-group>
  <pm-nav-group label="Account">
    <pm-nav-item href="#team" label="Team"><pm-icon slot="icon" name="users"></pm-icon></pm-nav-item>
    <pm-nav-item href="#settings" label="Settings"><pm-icon slot="icon" name="settings"></pm-icon></pm-nav-item>
  </pm-nav-group>
</pm-nav>` },
  { tag: 'pm-app', category: 'Navigation', aka: ['app shell', 'layout', 'dashboard layout'], playground: ['layout', 'collapsible', 'collapsed', 'tablet-nav', 'mobile-nav'],
    demo: `<pm-app collapsible style="min-block-size: 26rem; --pm-app-side: 13rem; border: 1px solid var(--pm-sf-border); box-shadow: var(--pm-sf-shadow); border-radius: var(--pm-radius-surface); overflow: clip">
  <aside class="pm-app-side" aria-label="Workspace" style="block-size: 26rem">
    <span class="pm-brand"><pm-icon name="zap"></pm-icon><span class="pm-brand-name">Lumen</span></span>
    <pm-nav label="Main">
      <pm-nav-item href="#home" label="Overview" icon="home" current></pm-nav-item>
      <pm-nav-item href="#orders" label="Orders" icon="box" count="12" count-label="{count} new"></pm-nav-item>
      <pm-nav-item href="#customers" label="Customers" icon="users"></pm-nav-item>
      <pm-nav-item href="#reports" label="Reports" icon="bar-chart"></pm-nav-item>
      <pm-nav-item href="#settings" label="Settings" icon="settings"></pm-nav-item>
    </pm-nav>
  </aside>
  <div class="pm-app-main">
    <pm-app-bar nav-toggle data-static>
      <pm-input slot="search" type="search" label="Search" hide-label placeholder="Search" icon-start="search"></pm-input>
      <pm-button slot="end" variant="ghost" tone="neutral" icon icon-start="bell" label="Notifications"></pm-button>
    </pm-app-bar>
    <main class="pm-app-content">
      <h2 class="pm-heading">Overview</h2>
      <p class="pm-muted">The menu button folds the sidebar here. On a tablet it opens the sidebar over the page, and on a phone the sidebar is a drawer, or a tab bar in native mode.</p>
    </main>
  </div>
</pm-app>` },
  { tag: 'pm-app-bar', category: 'Navigation', aka: ['navbar', 'header', 'top bar', 'hamburger menu'], playground: ['heading', 'title-mode', 'show-back', 'nav-toggle'],
    demo: `<pm-app-bar heading="Order 1042" back="#orders" show-back="always" data-static style="inline-size: min(100%, 36rem); border: 1px solid var(--pm-sf-border); box-shadow: var(--pm-sf-shadow); border-radius: var(--pm-radius-surface); overflow: clip">
  <pm-badge tone="success" variant="soft">Paid</pm-badge>
  <pm-button slot="end" variant="ghost" tone="neutral" icon icon-start="share" label="Share"></pm-button>
  <pm-button slot="end" variant="ghost" tone="neutral" icon icon-start="more-horizontal" label="More actions"></pm-button>
</pm-app-bar>
<pm-app-bar data-static style="inline-size: min(100%, 36rem); border: 1px solid var(--pm-sf-border); box-shadow: var(--pm-sf-shadow); border-radius: var(--pm-radius-surface); overflow: clip">
  <span slot="start" class="pm-brand"><pm-icon name="zap"></pm-icon><span class="pm-brand-name">Lumen</span></span>
  <pm-input slot="search" type="search" label="Search orders" hide-label placeholder="Search orders" icon-start="search"></pm-input>
  <pm-avatar slot="end" name="Ada Lovelace" size="sm"></pm-avatar>
</pm-app-bar>` },
  { tag: 'pm-pull-refresh', category: 'Navigation', aka: ['pull to refresh'], playground: ['threshold', 'disabled', 'refreshing'],
    demo: `<div class="pm-card" style="inline-size: min(100%, 26rem); padding: 0; overflow: hidden; border-radius: min(var(--pm-radius-surface), var(--pm-space-6))">
<div class="pm-cluster" style="justify-content: space-between; padding: var(--pm-space-3) var(--pm-space-4); border-block-end: 1px solid var(--pm-color-border)">
  <strong>Inbox</strong>
  <pm-button size="sm" variant="ghost" icon-start="refresh" commandfor="pr-demo" command="--refresh">Refresh</pm-button>
</div>
<pm-pull-refresh style="block-size: 16rem" id="pr-demo">
  <pm-list divided label="Messages">
    <pm-list-item heading="Ada Lovelace" description="The engine notes are ready" icon-start="mail"></pm-list-item>
    <pm-list-item heading="Grace Hopper" description="Compiler meeting moved to 3pm" icon-start="mail"></pm-list-item>
    <pm-list-item heading="Alan Turing" description="Re: the test" icon-start="mail"></pm-list-item>
    <pm-list-item heading="Katherine Johnson" description="Trajectory figures attached" icon-start="mail"></pm-list-item>
  </pm-list>
</pm-pull-refresh>
</div>` },
  { tag: 'pm-theme-switch', category: 'Actions', aka: ['dark mode toggle', 'light and dark'], playground: ['variant', 'size', 'show-labels'],
    demo: `<pm-theme-switch></pm-theme-switch>
<pm-theme-switch variant="toggle"></pm-theme-switch>` },
  { tag: 'pm-theme-settings', category: 'Actions', aka: ['appearance', 'theme picker'],
    demo: `<pm-theme-settings themes="ocean, forest" style="inline-size: min(100%, 22rem)"></pm-theme-settings>` },
  { tag: 'pm-fab', category: 'Actions', aka: ['floating action button'], playground: ['extended', 'size', 'variant'],
    demo: `<div class="pm-cluster" style="--pm-gap: var(--pm-space-8); align-items: end; min-block-size: 12rem">
  <pm-fab inline label="Create" icon="plus">
    <pm-button icon-start="file-text">Document</pm-button>
    <pm-button icon-start="folder">Folder</pm-button>
    <pm-button icon-start="upload">Upload</pm-button>
  </pm-fab>
  <pm-fab inline extended label="New order"><pm-icon slot="icon" name="shopping-cart"></pm-icon></pm-fab>
</div>` },
  { tag: 'pm-back-to-top', category: 'Navigation', aka: ['scroll to top'], playground: ['position'],
    demo: `<div class="pm-scroll-area pm-card" id="btt-demo" tabindex="0" role="region" aria-label="Release notes" style="--pm-scroll-height: 15rem; inline-size: min(100%, 28rem); padding: var(--pm-space-4)">
  <h3 class="pm-text-lg">Release notes</h3>
  <p class="pm-muted">Scroll this box. The button appears after 120 px and brings you back up.</p>
  <h4>2.4</h4><p>Charts, scheduler and the rich-text editor.</p>
  <h4>2.3</h4><p>Tree select, cascader and transfer list.</p>
  <h4>2.2</h4><p>Menubar, submenus and hover cards.</p>
  <h4>2.1</h4><p>Tour, QR code, virtual list and signature pad.</p>
  <h4>2.0</h4><p>Five surface styles and the OKLCH colour engine.</p>
  <h4>1.9</h4><p>Native phone patterns: sheets, tab bar and swipe actions.</p>
  <pm-back-to-top target="btt-demo" threshold="120"></pm-back-to-top>
</div>` },
  { tag: 'pm-nav-group', category: 'Navigation', childOf: 'pm-nav', demo: `<pm-nav-group label="Workspace"></pm-nav-group>` },
  { tag: 'pm-nav-item', category: 'Navigation', childOf: 'pm-nav', demo: `<pm-nav-item href="/inbox" label="Inbox" icon="inbox" count="4" count-label="{count} unread"></pm-nav-item>` },
])();

export const catalogEntry = (tag: string) => CATALOG.find((e) => e.tag === tag);

/** pm-button-group → ButtonGroup */
export const pascalName = componentName;

/** The `@prismora/icons` export of an icon name (elements do not depend on that package; its test compares the two). */
export const iconExport = iconExportName;
/**
 * The wrapper's prop for an attribute: the element's property (`icon-start` → `iconStart`). `data-*` and `aria-*`
 * stay attributes (React and Svelte pass them through unchanged); an attribute the manifest does not list is camel-cased.
 */
const propName = (k: string, tag: string) => (/^(data|aria)-/.test(k) ? k : ownValue(PROPERTY_NAMES, `${tag}|${k}`) ?? camelCase(k));
/** A JSON object or array (data-table columns, rows…), not text that merely starts with a brace ("{count} new"). */
const isJson = (v: string) => { if (!/^\s*[[{]/.test(v)) return false; try { return typeof JSON.parse(v) === 'object'; } catch { return false; } };
/** Svelte reads {…} inside quoted attributes as an expression: pass such text as a string literal. */
const svelteText = (key: string, v: string) => (v.includes('{') ? `${key}={${JSON.stringify(v)}}` : `${key}="${v}"`);

interface Node {
  tag: string;
  attrs: [string, string | true][];
  children: (Node | string)[];
  /** Its text and elements are read as one line: a space between two of them shows, and one that is not there does too. */
  line?: boolean;
}

/*
 * Bindings in template sources. The language is three things and nothing else (no expressions):
 *   {{path}}                                  in text and attribute values (a.b.c; a whole-value attribute keeps its type)
 *   <template each="path" as="name">…</template>   one root element per item
 *   <template if="path">…</template>           also if="!path"
 * expand() fills them in from sample data; snippet() turns them into each framework's own syntax.
 */
const PATH = String.raw`[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*`;
const BIND = new RegExp(String.raw`\{\{\s*(${PATH})\s*\}\}`, 'g');
const WHOLE = new RegExp(String.raw`^\{\{\s*(${PATH})\s*\}\}$`);
const CONDITION = new RegExp(`^!?${PATH}$`);
type Scope = Record<string, unknown>;
const lookup = (path: string, scope: Scope): unknown => path.split('.').reduce<unknown>((v, k) => (v == null ? undefined : Reflect.get(Object(v), k)), scope);
/** A value that is shown: a path the data does not have is a mistake in the template, not an empty string. */
const need = (path: string, scope: Scope): unknown => {
  const v = lookup(path, scope);
  if (v === undefined) throw new Error(`{{${path}}}: the data has no "${path}"`);
  return v;
};
const attrOf = (n: Node, key: string) => { const v = n.attrs.find(([k]) => k === key)?.[1]; return typeof v === 'string' ? v : undefined; };
const escapeText = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
/** The lines of a text stay lines: JSX makes one space of a line break between quotes. */
const escapeAttr = (v: unknown) => escapeText(v).replace(/"/g, '&quot;').replace(/\n/g, '&#10;');

/** Fill a template's bindings from data: the result is plain nodes. */
function resolve(nodes: (Node | string)[], scope: Scope): (Node | string)[] {
  const out: (Node | string)[] = [];
  for (const n of nodes) {
    if (typeof n === 'string') { out.push(n.replace(BIND, (_, p: string) => escapeText(need(p, scope)))); continue; }
    const each = n.tag === 'template' ? attrOf(n, 'each') : undefined;
    const cond = n.tag === 'template' ? attrOf(n, 'if') : undefined;
    // Any other <template> (a data-table cell template) keeps its own {{field}} placeholders.
    if (n.tag === 'template' && !each && !cond) { out.push(n); continue; }
    if (each) {
      const list = lookup(each, scope);
      if (!Array.isArray(list)) throw new Error(`<template each="${each}">: "${each}" is not a list in the data`);
      const as = attrOf(n, 'as') ?? 'item';
      for (const item of list) out.push(...resolve(n.children, { ...scope, [as]: item }));
      continue;
    }
    if (cond) {
      if (!CONDITION.test(cond)) throw new Error(`<template if="${cond}">: only a path or !path is allowed`);
      const value = lookup(cond.replace(/^!/, ''), scope);
      if (cond.startsWith('!') ? !value : !!value) out.push(...resolve(n.children, scope));
      continue;
    }
    const attrs: Node['attrs'] = [];
    for (const [k, v] of n.attrs) {
      if (typeof v !== 'string' || !v.includes('{{')) { attrs.push([k, v]); continue; }
      const whole = WHOLE.exec(v)?.[1];
      if (!whole) { attrs.push([k, v.replace(BIND, (_, p: string) => escapeAttr(need(p, scope)))]); continue; }
      const value = need(whole, scope);
      if (value === true) attrs.push([k, true]);
      else if (value === false || value == null) continue;
      else if (typeof value === 'object') attrs.push([k, JSON.stringify(value).replace(/&/g, '&amp;').replace(/'/g, '&#39;')]);
      else attrs.push([k, escapeAttr(value)]);
    }
    out.push({ ...n, attrs, children: resolve(n.children, scope) });
  }
  return out;
}

/** A template source with its bindings filled in from `data`: plain HTML. */
export function expand(source: string, data: Record<string, unknown>): string {
  return render(resolve(parse(source), data), 'html');
}

/** Markup of the examples and templates as JSX with HTML's own names (`class`, `<pm-button>`), for frameworks that take these. */
export const htmlToJsx = (html: string, by = ''): string => indent(render(parse(html), 'solid'), by);

/** What the renderer knows inside a bound template: sample values (to tell objects from text) and loop variables. */
interface BindCtx { scope: Scope; vars: string[]; used: Set<string> }
/** Remember which top-level names of the data the page reads. */
const note = (path: string, ctx: BindCtx) => { const [root = ''] = path.replace(/^!/, '').split('.'); if (!ctx.vars.includes(root)) ctx.used.add(root); };

/** Text as a framework's template reads it: braces (and `@` in Angular) start code there. */
function literal(t: string, fw: Framework): string {
  switch (fw) {
    case 'react': case 'solid': case 'svelte': return t.replace(/[{}]/g, "{'$&'}");
    // Angular leaves out a text that is only a space.
    case 'angular': return t === ' ' ? '&ngsp;' : t.replace(/[@{}]/g, (c) => `&#${c.charCodeAt(0)};`);
    default: return t;
  }
}

function boundText(t: string, fw: Framework, ctx: BindCtx): string {
  let out = '';
  let last = 0;
  for (const m of t.matchAll(BIND)) {
    note(m[1] ?? '', ctx);
    out += literal(t.slice(last, m.index), fw) + (fw === 'vue' || fw === 'angular' ? `{{ ${m[1]} }}` : `{${m[1]}}`);
    last = m.index + m[0].length;
  }
  return out + literal(t.slice(last), fw);
}

function boundAttr(n: Node, k: string, v: string, fw: Framework, wrap: boolean, ctx: BindCtx): string {
  for (const [, path = ''] of v.matchAll(BIND)) note(path, ctx);
  const whole = WHOLE.exec(v)?.[1];
  const sample = whole ? lookup(whole, ctx.scope) : '';
  // Objects, arrays and booleans are set as properties; text and numbers as attributes.
  const rich = typeof sample === 'object' || typeof sample === 'boolean';
  const pm = n.tag.startsWith('pm-');
  const template = `\`${v.replace(/[\`\\]/g, '\\$&').replace(/\$\{/g, '\\${').replace(BIND, (_, p: string) => `\${${p}}`)}\``;
  const expr = whole ?? template;
  switch (fw) {
    case 'react': return `${reactName(k, n.tag)}={${expr}}`;
    case 'solid': {
      // Solid assigns dynamic values to properties on custom elements. Selectors and
      // assistive technology read data-* and aria-* from the actual attributes.
      if (pm && /^(data|aria)-/.test(k)) return `attr:${k}={${expr}}`;
      return `${pm && rich && k !== 'hidden' && k !== 'inert' ? `prop:${camelCase(k)}` : k}={${expr}}`;
    }
    case 'vue': return `:${k}="${expr}"`;
    case 'svelte': { const key = wrap ? propName(k, n.tag) : k; return whole ? `${key}={${whole}}` : `${key}="${v.replace(BIND, (_, p: string) => `{${p}}`)}"`; }
    case 'angular': {
      // Interpolation sets a property of the same name, which a dashed attribute does not have: bind the camel-case
      // property of an element, and the attribute itself for data-*, aria-* and `for`.
      const target = /^(data|aria)-/.test(k) || (!pm && k === 'for') ? `attr.${k}` : pm ? camelCase(k) : rich ? k : undefined;
      if (!target) return `${k}="${v.replace(BIND, (_, p: string) => `{{ ${p} }}`)}"`;
      const parts: string[] = [];
      let last = 0;
      for (const m of v.matchAll(BIND)) {
        if (m.index > last) parts.push(`'${v.slice(last, m.index).replace(/[\\']/g, '\\$&')}'`);
        parts.push(m[1] ?? '');
        last = m.index + m[0].length;
      }
      if (last < v.length) parts.push(`'${v.slice(last).replace(/[\\']/g, '\\$&')}'`);
      return `[${target}]="${parts.join(' + ')}"`;
    }
    default: return `${k}="${v}"`;
  }
}

/** <template each> and <template if> in a framework's own syntax. */
function boundBlock(n: Node, fw: Framework, depth: number, ctx: BindCtx): string | undefined {
  const pad = '  '.repeat(depth);
  const each = attrOf(n, 'each');
  const cond = attrOf(n, 'if');
  if (each) {
    note(each, ctx);
    const as = attrOf(n, 'as') ?? 'item';
    const elements = n.children.filter((c) => typeof c !== 'string');
    if (elements.length !== 1 || n.children.length !== 1) throw new Error(`<template each="${each}"> needs exactly one root element`);
    const list = lookup(each, ctx.scope);
    const inner: BindCtx = { ...ctx, vars: [...ctx.vars, as], scope: { ...ctx.scope, [as]: Array.isArray(list) ? list[0] : undefined } };
    const index = ['i', 'j', 'k'][ctx.vars.length] ?? `i${ctx.vars.length}`;
    const body = render(n.children, fw, depth + 1, inner);
    switch (fw) {
      case 'react': return `${pad}{${each}.map((${as}, ${index}) => (\n${body.replace(/^(\s*<[\w.-]+)/, `$1 key={${index}}`)}\n${pad}))}`;
      case 'solid': return `${pad}{${each}.map((${as}) => (\n${body}\n${pad}))}`;
      case 'vue': return `${pad}<template v-for="(${as}, ${index}) in ${each}" :key="${index}">\n${body}\n${pad}</template>`;
      case 'svelte': return `${pad}{#each ${each} as ${as}}\n${body}\n${pad}{/each}`;
      case 'angular': return `${pad}@for (${as} of ${each}; track $index) {\n${body}\n${pad}}`;
      default: return undefined;
    }
  }
  if (cond) {
    if (!CONDITION.test(cond)) throw new Error(`<template if="${cond}">: only a path or !path is allowed`);
    note(cond, ctx);
    const many = n.children.length > 1;
    const body = render(n.children, fw, depth + (many && (fw === 'react' || fw === 'solid') ? 2 : 1), ctx);
    switch (fw) {
      case 'react': case 'solid': return many ? `${pad}{${cond} && (\n${pad}  <>\n${body}\n${pad}  </>\n${pad})}` : `${pad}{${cond} && (\n${body}\n${pad})}`;
      case 'vue': return `${pad}<template v-if="${cond}">\n${body}\n${pad}</template>`;
      case 'svelte': return `${pad}{#if ${cond}}\n${body}\n${pad}{/if}`;
      case 'angular': return `${pad}@if (${cond}) {\n${body}\n${pad}}`;
      default: return undefined;
    }
  }
  return undefined;
}

/** Elements whose text and elements are read as one line, also when there is only a space between two of them. */
const LINES = new Set(['a', 'button', 'code', 'em', 'h1', 'h2', 'h3', 'h4', 'label', 'p', 'small', 'span', 'strong']);
/** Elements that start a line of their own. */
const BLOCKS = new Set(['article', 'aside', 'blockquote', 'div', 'dl', 'figure', 'footer', 'form', 'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'template', 'ul']);
/** Not part of the line around it: a space beside it shows nothing. */
const apart = (c: Node | string | undefined) => c === undefined || (typeof c !== 'string' && (BLOCKS.has(c.tag) || attrOf(c, 'slot') !== undefined));

/** A source is written with line breaks and indents. Of these, only the spaces that show are kept. */
function settle(n: Node, preformatted: boolean) {
  if (preformatted) { n.line = true; return; }
  if (n.tag === 'pm-code-block' && n.children.every((c) => typeof c === 'string')) return;
  const all = n.children.map((c) => (typeof c === 'string' ? c.replace(/\s+/g, ' ') : c));
  n.line = all.some((c) => typeof c === 'string' && c !== ' ') || (LINES.has(n.tag) && all.every((c) => typeof c === 'string' || !apart(c)));
  n.children = all.flatMap((c, i) => {
    if (typeof c !== 'string') return c;
    const start = apart(all[i - 1]) ? c.trimStart() : c;
    const text = apart(all[i + 1]) ? start.trimEnd() : start;
    return n.line && text ? text : [];
  });
}

/** Minimal parser for the demo subset of HTML (no comments, scripts or `<pre>` of several lines). */
function parse(html: string): (Node | string)[] {
  const root: Node = { tag: '#root', attrs: [], children: [] };
  const stack = [root];
  const close = () => { const node = stack.pop(); if (node) settle(node, node.tag === 'pre' || stack.some((n) => n.tag === 'pre')); };
  const re = /<\/([\w-]+)>|<([\w-]+)((?:\s+[\w:-]+(?:="[^"]*"|='[^']*')?)*)\s*(\/?)>|([^<]+)/g;
  const VOID = new Set(['hr', 'br', 'input', 'img']);
  for (const m of html.matchAll(re)) {
    const top = stack.at(-1) ?? root;
    if (m[1]) { if (stack.length > 1) close(); continue; }
    if (m[2]) {
      const attrs: [string, string | true][] = [];
      for (const [, name = '', double, single] of (m[3] ?? '').matchAll(/([\w:-]+)(?:="([^"]*)"|='([^']*)')?/g)) attrs.push([name, double ?? single ?? true]);
      const node: Node = { tag: m[2], attrs, children: [] };
      top.children.push(node);
      if (!m[4] && !VOID.has(m[2])) stack.push(node);
      continue;
    }
    if (m[5]) top.children.push(m[5]);
  }
  while (stack.length) close();
  return root.children;
}

/** Text of several lines (code), with the indent of the page around it: `<pm-code-block>` takes that off again. */
function linesOfText(t: string, fw: Framework, pad: string): string {
  const text = `\n${indent(t, `${pad}  `)}\n${pad}`;
  if (fw === 'html') return text;
  if (fw === 'angular') return literal(text, fw);
  // JSX, Vue and Svelte join the lines of a text. They leave a string as it is.
  const code = `\`${text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/[\`\\]|\$\{/g, '\\$&')}\``;
  return fw === 'vue' ? `{{ ${code.replaceAll('}}', '}\\u007d')} }}` : `{${code}}`;
}

/** Nodes one below the other. A text and the elements in it stay in one line. */
function render(nodes: (Node | string)[], fw: Framework, depth = 0, ctx?: BindCtx, line = nodes.some((n) => typeof n === 'string')): string {
  const rows: (Node | string)[][] = [];
  let last: (Node | string)[] | undefined;
  for (const n of nodes) {
    if (last && line && !apart(n)) last.push(n);
    else rows.push(last = [n]);
    if (apart(n)) last = undefined;
  }
  return rows.map((row) => (row.length > 1 ? '  '.repeat(depth) + inLine(row, fw, ctx) : renderNode(row[0] ?? '', fw, depth, ctx))).join('\n');
}
const inLine = (nodes: (Node | string)[], fw: Framework, ctx?: BindCtx): string => nodes.map((n) => renderNode(n, fw, 0, ctx, true)).join('');

/** One node on a line of its own, or (`inline`) as a part of one. */
function renderNode(n: Node | string, fw: Framework, depth: number, ctx?: BindCtx, inline = false): string {
  const pad = inline ? '' : '  '.repeat(depth);
  if (typeof n === 'string') return pad + (ctx && n.includes('{{') ? boundText(n, fw, ctx) : literal(n, fw));
  if (ctx && n.tag === 'template') {
    const block = boundBlock(n, fw, depth, ctx);
    if (block !== undefined) return block;
    // Not each or if: the element's own template, rendered as written.
    return renderNode(n, fw, depth);
  }
  const wrap = n.tag.startsWith('pm-') && fw !== 'html' && fw !== 'solid' && fw !== 'angular';
  const name = wrap ? pascalName(n.tag) : n.tag;
  const attrs = n.attrs.map(([k, v]) => {
    if (ctx && typeof v === 'string' && v.includes('{{')) return boundAttr(n, k, v, fw, wrap, ctx);
    const type = attrType(n.tag, k);
    // Lists written as text (labels="Jan,Feb", words="fast|yours") are typed arrays on the wrappers.
    if (typeof v === 'string' && wrap && !isJson(v) && type === 'json') {
      const items = v.split(v.includes('|') ? '|' : ',').map((x) => x.trim());
      v = JSON.stringify(items.every((x) => x !== '' && !Number.isNaN(Number(x))) ? items.map(Number) : items);
    }
    if (typeof v === 'string' && isJson(v)) {
      // JSON-valued attributes (e.g. data-table columns/rows) become real values in frameworks.
      if (wrap && type === 'json') return fw === 'vue' ? `:${k}='${v}'` : `${propName(k, n.tag)}={${v}}`;
      return fw === 'svelte' ? `${k}={${JSON.stringify(v)}}` : `${k}='${v}'`;
    }
    // Without a value: true for a yes or no, and an empty text for the rest.
    if (v === true && (type ? type !== 'boolean' : wrap && k.startsWith('data-'))) v = '';
    // popover="" means auto; JSX typings (Preact's in particular) only accept the keyword.
    if ((fw === 'react' || fw === 'solid') && k === 'popover' && (v === true || v === '')) v = 'auto';
    if (fw === 'react') {
      const key = reactName(k, n.tag);
      // On an HTML element React types these as booleans: `hidden`, not `hidden=""`.
      if (v === true) return wrap || (!n.tag.includes('-') && HTML_BOOLEANS.has(k)) ? key : `${key}=""`;
      if (k === 'style') return `style=${reactStyle(v)}`;
      return type === 'number' || (!wrap && HTML_NUMBERS.has(k)) ? `${key}={${v}}` : `${key}="${v}"`;
    }
    if (fw === 'vue' && wrap) {
      const key = k;
      if (v === true) return key;
      return type === 'number' ? `:${key}="${v}"` : `${key}="${v}"`;
    }
    if (fw === 'svelte' && wrap) {
      const key = propName(k, n.tag);
      if (v === true) return `${key}`;
      return type === 'number' ? `${key}={${v}}` : svelteText(key, v);
    }
    if (fw === 'svelte' && typeof v === 'string') return svelteText(k, v);
    if (fw === 'solid' && k === 'class') return `class="${v}"`;
    return v === true ? k : `${k}="${v}"`;
  });
  const open = `<${name}${attrs.length ? ` ${attrs.join(' ')}` : ''}`;
  const isVoid = ['hr', 'br', 'input', 'img'].includes(n.tag);
  if (isVoid) return `${pad}${open}${fw === 'html' || fw === 'angular' ? '>' : ' />'}`;
  // React, Vue and every wrapper take ` />`. HTML has no such ending, and Svelte warns of it on a tag of its own.
  if (!n.children.length) return `${pad}${open}${fw === 'react' || fw === 'vue' || wrap ? ' />' : `></${name}>`}`;
  const [only] = n.children;
  if (typeof only === 'string' && n.children.length === 1) {
    if (only.includes('\n')) return `${pad}${open}${fw === 'angular' ? ' ngPreserveWhitespaces' : ''}>${linesOfText(only, fw, pad)}</${name}>`;
    return `${pad}${open}>${inLine(n.children, fw, ctx)}</${name}>`;
  }
  const within = (children: Node['children'], by: number) => (inline ? inLine(children, fw, ctx) : render(children, fw, by, ctx, n.line));
  const br = inline ? '' : '\n';
  if (fw === 'svelte' && wrap) {
    // The generated Svelte wrapper reserves the property name for the
    // attribute, e.g. icon="..." and {#snippet iconSlot()}.
    const slotProp = (slot: string) => attrType(n.tag, slot) ? `${camelCase(slot)}Slot` : camelCase(slot);
    const slotOf = (c: Node | string) => { const name = typeof c === 'string' ? undefined : c.attrs.find(([k]) => k === 'slot')?.[1]; return name === true ? undefined : name; };
    const plain = n.children.filter((c) => !slotOf(c));
    const named = new Map<string, Node[]>();
    for (const c of n.children) {
      const sl = slotOf(c);
      if (sl && typeof c !== 'string') named.set(sl, [...(named.get(sl) ?? []), { ...c, attrs: c.attrs.filter(([k]) => k !== 'slot') }]);
    }
    const by = inline ? '' : `${pad}  `;
    const inner = [
      ...(plain.length ? [within(plain, depth + 1)] : []),
      ...[...named].map(([sl, nodes]) => `${by}{#snippet ${slotProp(sl)}()}${br}${within(nodes, depth + 2)}${br}${by}{/snippet}`),
    ];
    return `${pad}${open}>${br}${inner.join(br)}${br}${pad}</${name}>`;
  }
  if (n.line && !n.children.some(apart)) return `${pad}${open}>${inLine(n.children, fw, ctx)}</${name}>`;
  return `${pad}${open}>${br}${within(n.children, depth + 1)}${br}${pad}</${name}>`;
}

/** Icon names the markup uses (pm-icon name, icon / icon-start / icon-end on any element): they must be registered. */
function usedIcons(nodes: (Node | string)[], acc = new Set<string>()) {
  for (const n of nodes) {
    if (typeof n === 'string') continue;
    for (const [k, v] of n.attrs) {
      if (typeof v !== 'string' || !/^[a-z0-9-]+$/.test(v)) continue;
      if ((n.tag === 'pm-icon' && k === 'name') || (n.tag.startsWith('pm-') && ['icon', 'icon-start', 'icon-end'].includes(k))) acc.add(v);
    }
    usedIcons(n.children, acc);
  }
  return acc;
}

// Brand marks and stroke icons live in separate modules. A data field can shadow either.
function snippetIcons(nodes: (Node | string)[], taken = new Set<string>(), extra?: readonly string[]) {
  const stroke: string[] = [];
  const brands: string[] = [];
  const names: string[] = [];
  for (const name of [...usedIcons(nodes, new Set(extra))].sort()) {
    const id = iconExport(name);
    let local = id;
    while (taken.has(local)) local += 'Icon';
    taken.add(local);
    names.push(local);
    const group = STROKE_NAMES.has(name) ? stroke : brands;
    group.push(local === id ? id : `${id} as ${local}`);
  }
  const imports = names.length ? ["import { registerIcons } from '@prismora/elements/icon';"] : [];
  if (stroke.length) imports.push(`import { ${stroke.join(', ')} } from '@prismora/icons';`);
  if (brands.length) imports.push(`import { ${brands.join(', ')} } from '@prismora/icons/brands';`);
  return { names, imports };
}

function usedTags(nodes: (Node | string)[], acc = new Set<string>()) {
  for (const n of nodes) {
    if (typeof n === 'string') continue;
    if (n.tag.startsWith('pm-')) acc.add(n.tag);
    usedTags(n.children, acc);
  }
  return acc;
}

function usedClasses(nodes: (Node | string)[], acc: Set<string>) {
  for (const n of nodes) {
    if (typeof n === 'string') continue;
    for (const c of attrOf(n, 'class')?.split(/\s+/) ?? []) acc.add(c);
    usedClasses(n.children, acc);
  }
  return acc;
}

/**
 * The style sheets for the classes of a snippet, beside the foundation. `snippet()` imports them, except in an HTML
 * page, which loads every sheet, and in Angular, which takes them in its global stylesheet. An element needs none.
 */
export function snippetSheets(html: string, opts: SnippetOptions = {}): string[] {
  const nodes = parse(html);
  // A part the sample data hides is only in the source, a class that comes from the data only in the result.
  const classes = usedClasses(opts.data ? [...nodes, ...resolve(nodes, opts.data)] : nodes, new Set(opts.registrations?.classes));
  return classSheets(classes).map(sheetPath);
}

/** What an Angular snippet starts with when it needs sheets: Angular does not import CSS from code. */
const angularSheets = (sheets: readonly string[]) => (sheets.length ? `// Add to src/styles.css, after the other Prismora styles:\n${sheets.map((s) => `//   @import '${s}';`).join('\n')}\n` : '');

/** Convert canonical HTML markup to an idiomatic snippet for a framework. */
/**
 * Convert canonical HTML to a framework's syntax. React and Solid output is a default-exported component named
 * `name` (default `Demo`), so it works as an imported component and as a route file (Next.js page.tsx).
 */
export interface SnippetOptions {
  /** Sample data of a template whose markup has bindings: the page imports it and renders from it. */
  data?: Record<string, unknown> | undefined;
  /** The template has a behaviour module: the page runs it once mounted and cleans up when it leaves. */
  behavior?: boolean | undefined;
  /** Controls, icons and classes added by the behaviour module, including later states. */
  registrations?: { tags: readonly string[]; icons: readonly string[]; classes?: readonly string[] } | undefined;
  /** Folder of the template's `data` and `behavior` modules as the page imports them (default `./`). */
  from?: string | undefined;
}

export function snippet(html: string, fw: Framework, name = 'Demo', opts: SnippetOptions = {}): string {
  if (opts.data || opts.behavior) return boundSnippet(html, fw, name, opts);
  const nodes = parse(html);
  usesCssProperties = false;
  const body = render(nodes, fw);
  const { names: iconNames, imports: iconImports } = snippetIcons(nodes);
  const iconCall = iconNames.length ? `registerIcons([${iconNames.join(', ')}]);` : '';
  const iconBlock = (by = '') => (iconNames.length ? `${indent([...iconImports, '', iconCall].join('\n'), by)}\n` : '');
  const tags = [...usedTags(nodes)];
  const names = [...new Set(tags.map(pascalName))].sort().join(', ');
  // Import only the elements used, so bundles contain nothing else, and the styles of the classes used.
  const imports = [...new Set(tags.map((t) => moduleFor(t) ?? '@prismora/elements/define'))].sort().map((m) => `import '${m}';`);
  const sheets = snippetSheets(html);
  const styles = (by = '') => sheets.map((s) => `${by}import '${s}';\n`).join('');
  switch (fw) {
    case 'html':
      // Imported through the module script so any bundler (Vite, Parcel, …) resolves the package; a <link href> cannot.
      return `<script type="module">\n  import '@prismora/elements/css';\n  ${imports.join('\n  ')}\n${iconBlock('  ')}</script>\n\n${body}`;
    case 'react':
      return `${usesCssProperties ? "import type { CSSProperties } from 'react';\n" : ''}${importLine(names, '@prismora/elements/react')}${styles()}${iconBlock()}\nexport default function ${name}() {\n  return (\n    <>\n${indent(body, '      ')}\n    </>\n  );\n}`;
    case 'vue':
      return `<script setup lang="ts">\n${importLine(names, '@prismora/elements/vue')}${styles()}${iconBlock()}</script>\n\n<template>\n${indent(body, '  ')}\n</template>`;
    case 'svelte':
      return `<script lang="ts">\n${importLine(names, '@prismora/elements/svelte', '  ')}${styles('  ')}${iconBlock('  ')}</script>\n\n${body}`;
    case 'angular': {
      // Raw <pm-*> tags in a standalone component; CUSTOM_ELEMENTS_SCHEMA lets the compiler accept them.
      const selector = kebabCase(name.replace(/Page$/, ''));
      const template = indent(body.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${'), '    ');
      return `${angularSheets(sheets)}import { CUSTOM_ELEMENTS_SCHEMA, Component } from '@angular/core';\n${imports.join('\n')}\n${iconBlock()}\n@Component({\n  selector: 'app-${selector}',\n  schemas: [CUSTOM_ELEMENTS_SCHEMA],\n  template: \`\n${template}\n  \`,\n})\nexport class ${name}Component {}`;
    }
    case 'solid':
      return `import type {} from '@prismora/elements/solid'; // JSX typings\n${imports.join('\n')}\n${styles()}${iconBlock()}\nexport default function ${name}() {\n  return (\n    <>\n${indent(body, '      ')}\n    </>\n  );\n}`;
  }
}

/** Attributes of HTML elements that React types as booleans, and as numbers. */
const HTML_BOOLEANS = new Set([
  'hidden', 'disabled', 'checked', 'required', 'readonly', 'multiple', 'selected', 'open', 'inert', 'autofocus', 'controls', 'loop', 'muted', 'autoplay',
  'playsinline', 'novalidate', 'reversed', 'download',
]);
const HTML_NUMBERS = new Set(['tabindex', 'colspan', 'rowspan', 'maxlength', 'minlength', 'rows', 'cols']);
/** The names React gives attributes of HTML elements, where they differ. Those with a dash (SVG) are camel-cased. */
const REACT_NAMES: Record<string, string> = {
  class: 'className', for: 'htmlFor', checked: 'defaultChecked', readonly: 'readOnly', autofocus: 'autoFocus', autoplay: 'autoPlay', playsinline: 'playsInline',
  novalidate: 'noValidate', tabindex: 'tabIndex', colspan: 'colSpan', rowspan: 'rowSpan', maxlength: 'maxLength', minlength: 'minLength', datetime: 'dateTime',
  autocomplete: 'autoComplete', inputmode: 'inputMode', srcset: 'srcSet', popovertarget: 'popoverTarget', popovertargetaction: 'popoverTargetAction',
};
/** React's name for an attribute: the wrapper's property, or the one React has for an HTML element. Other custom elements keep it. */
const reactName = (k: string, tag: string) => (k === 'class' ? 'className' : tag.startsWith('pm-') ? propName(k, tag)
  : tag.includes('-') || /^(data|aria)-/.test(k) ? k : ownValue(REACT_NAMES, k) ?? (k.includes('-') ? camelCase(k) : k));

/** Where a layout's page goes: write this text in the markup given to `layoutSnippet`. */
export const CHILDREN = '%%children%%';

/**
 * A layout component: the markup wraps whatever page is put inside it. `CHILDREN` in the markup becomes the
 * framework's own way to render children ({children}, <slot />, {@render children()}, <ng-content />). With
 * `behavior` in the options it starts `setup(root)` from the behaviour module once it is in the document.
 */
export function layoutSnippet(html: string, fw: Framework, name = 'AppShell', opts: SnippetOptions = {}): string {
  const code = snippet(html, fw, name, opts);
  if (!code.includes(CHILDREN)) throw new Error(`layoutSnippet: the markup has no ${CHILDREN}`);
  switch (fw) {
    case 'html': return code.replace(CHILDREN, '<!-- Your page goes here -->');
    case 'react': {
      // A layout with behaviour is a client component: its directive stays the first line.
      const client = code.startsWith(`'use client';\n`) ? `'use client';\n` : '';
      return `${client}import type { ReactNode } from 'react';\n${code.slice(client.length).replace(`function ${name}()`, `function ${name}({ children }: { children: ReactNode })`).replace(CHILDREN, '{children}')}`;
    }
    case 'solid':
      return `import type { JSX } from 'solid-js';\n${code.replace(`function ${name}()`, `function ${name}(props: { children?: JSX.Element })`).replace(CHILDREN, '{props.children}')}`;
    case 'vue': return code.replace(CHILDREN, '<slot />');
    case 'svelte':
      return code.replace('<script lang="ts">\n', `<script lang="ts">\n  import type { Snippet } from 'svelte';\n`).replace('</script>', `\n  let { children }: { children?: Snippet } = $props();\n</script>`).replace(CHILDREN, '{@render children?.()}');
    case 'angular': return code.replace(CHILDREN, '<ng-content />');
  }
}

/**
 * A page with data and behaviour. The markup renders from `data` in the framework's own syntax (loops, conditions,
 * property bindings), and `setup(root, data)` from the behaviour module runs once the page is in the document.
 * The page's root is a `display: contents` wrapper, so the layout is the same as without it.
 */
function boundSnippet(source: string, fw: Framework, name: string, opts: SnippetOptions): string {
  const nodes = parse(source);
  const data = opts.data ?? {};
  usesCssProperties = false;
  const ctx: BindCtx = { scope: data, vars: [], used: new Set() };
  const plain = resolve(nodes, data);
  const body = fw === 'html' ? render(plain, 'html') : render(nodes, fw, 0, ctx);
  // Icon names can come from the data, so they are read from the filled-in markup.
  // An icon whose export has the name of a data field (`user`) is imported under another name.
  const taken = new Set(Object.keys(data));
  const { names: iconNames, imports: iconImports } = snippetIcons(plain, taken, opts.registrations?.icons);
  const tags = [...usedTags(nodes)];
  const names = [...new Set(tags.map(pascalName))].sort().join(', ');
  const elementImports = [...new Set(tags.map((t) => moduleFor(t) ?? '@prismora/elements/define'))].sort().map((m) => `import '${m}';`);
  const from = `${trimSlashes(opts.from ?? './')}/`;
  // Wrappers cover only the tags in the markup. A control made by setup needs a direct import.
  const extra = new Set<string>();
  for (const tag of opts.registrations?.tags ?? []) {
    const module = moduleFor(tag);
    if (module && !elementImports.includes(`import '${module}';`)) extra.add(`import '${module}';`);
  }
  const sheets = snippetSheets(source, opts);
  const imports = [
    ...extra,
    ...(fw === 'html' || fw === 'angular' ? [] : sheets.map((s) => `import '${s}';`)),
    ...iconImports,
    ...(opts.data ? [`import { data } from '${from}data';`] : []),
    ...(opts.behavior ? [`import { setup } from '${from}behavior';`] : []),
  ];
  const used = [...ctx.used].sort();
  const statements = [
    ...(iconNames.length ? [`registerIcons([${iconNames.join(', ')}]);`] : []),
    ...(used.length ? [`const { ${used.join(', ')} } = data;`] : []),
  ];
  const args = (root: string) => (opts.data ? `${root}, data` : root);
  const lines = (...parts: (string | false | undefined)[]) => parts.filter((p): p is string => typeof p === 'string').join('\n');
  switch (fw) {
    case 'html':
      return lines(`<script type="module">`, `  import '@prismora/elements/css';`, indent([...elementImports, ...imports].join('\n'), '  '), iconNames.length ? `\n  registerIcons([${iconNames.join(', ')}]);` : false,
        opts.behavior ? `  setup(${args('document.body')});` : false, `</script>`, '', body);
    case 'react':
      return lines(opts.behavior && `'use client';`, opts.behavior && `import { useEffect, useRef } from 'react';`, usesCssProperties && `import type { CSSProperties } from 'react';`,
        !!names && `import { ${names} } from '@prismora/elements/react';`, ...imports, '', ...statements, statements.length ? '' : false,
        `export default function ${name}() {`,
        opts.behavior && `  const root = useRef<HTMLDivElement>(null);`,
        opts.behavior && `  useEffect(() => setup(${args('root.current!')}), []);`,
        `  return (`, opts.behavior ? `    <div ref={root} className="pm-contents">` : `    <>`, indent(body, '      '), opts.behavior ? `    </div>` : `    </>`, `  );`, `}`);
    case 'vue':
      return lines(`<script setup lang="ts">`, opts.behavior && `import { onBeforeUnmount, onMounted, ref } from 'vue';`, !!names && `import { ${names} } from '@prismora/elements/vue';`, ...imports, '', ...statements,
        opts.behavior && `const root = ref<HTMLElement>();`, opts.behavior && `let stop: (() => void) | undefined;`,
        opts.behavior && `onMounted(() => { stop = setup(${args('root.value!')}); });`, opts.behavior && `onBeforeUnmount(() => stop?.());`,
        `</script>`, '', `<template>`, opts.behavior ? `  <div ref="root" class="pm-contents">` : false, indent(body, opts.behavior ? '    ' : '  '), opts.behavior ? `  </div>` : false, `</template>`);
    case 'svelte':
      return lines(`<script lang="ts">`, !!names && `  import { ${names} } from '@prismora/elements/svelte';`, indent(imports.join('\n'), '  '), '', indent(statements.join('\n'), '  '),
        opts.behavior && `  let root = $state<HTMLElement>();`, opts.behavior && `  $effect(() => (root ? setup(${args('root')}) : undefined));`,
        `</script>`, '', opts.behavior ? `<div bind:this={root} class="pm-contents">` : false, opts.behavior ? indent(body, '  ') : body, opts.behavior ? `</div>` : false);
    case 'solid':
      // Solid 1 calls its mount hook onMount and Solid 2 onSettled: starting from the element's ref works in both.
      return lines(opts.behavior && `import { onCleanup } from 'solid-js';`, `import type {} from '@prismora/elements/solid'; // JSX typings`, ...elementImports, ...imports, '', ...statements, statements.length ? '' : false,
        `export default function ${name}() {`,
        opts.behavior && `  let stop: (() => void) | undefined;`,
        opts.behavior && `  let gone = false;`,
        opts.behavior && `  // Starts once the page is in the document (the same in Solid 1 and Solid 2).`,
        opts.behavior && `  const start = (root: HTMLDivElement) => queueMicrotask(() => { if (!gone) stop = setup(${args('root')}); });`,
        opts.behavior && `  onCleanup(() => { gone = true; stop?.(); });`,
        `  return (`, opts.behavior ? `    <div ref={start} class="pm-contents">` : `    <>`, indent(body, '      '), opts.behavior ? `    </div>` : `    </>`, `  );`, `}`);
    case 'angular': {
      const selector = kebabCase(name.replace(/Page$/, ''));
      const template = indent(body.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${'), '    ');
      return angularSheets(sheets) + lines(`import { CUSTOM_ELEMENTS_SCHEMA, Component${opts.behavior ? ', ElementRef, afterNextRender, inject, type OnDestroy' : ''} } from '@angular/core';`, ...elementImports, ...imports, '',
        ...(iconNames.length ? [`registerIcons([${iconNames.join(', ')}]);`, ''] : []),
        `@Component({`, `  selector: 'app-${selector}',`, `  schemas: [CUSTOM_ELEMENTS_SCHEMA],`, `  host: { class: 'pm-contents' },`, `  template: \``, template, `  \`,`, `})`,
        `export class ${name}Component${opts.behavior ? ' implements OnDestroy' : ''} {`,
        ...used.map((u) => `  readonly ${u} = data.${u};`),
        opts.behavior && `  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);`,
        opts.behavior && `  private stop?: () => void;`,
        opts.behavior && `  constructor() { afterNextRender(() => { this.stop = setup(${args('this.host.nativeElement')}); }); }`,
        opts.behavior && `  ngOnDestroy() { this.stop?.(); }`,
        `}`);
    }
  }
}
