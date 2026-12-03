/**
 * DOM-free catalog: categories, canonical demo markup and per-framework snippet generation.
 * Shared by the docs site, llms.txt, the MCP server and the CLI so every surface shows the same examples.
 */

import { COMPONENTS, type ApiAttributeType } from './manifest';

const ATTR_TYPES = new Map<string, ApiAttributeType>();
const MODULES = new Map<string, string>();
for (const c of COMPONENTS) {
  MODULES.set(c.tag, c.module);
  for (const a of c.attributes) ATTR_TYPES.set(`${c.tag}|${a.name}`, a.type);
}
/** Import specifier that registers a tag, e.g. pm-tab → "@prismora/elements/tabs". */
export const moduleFor = (tag: string) => MODULES.get(tag);
/** Declared type of an attribute on a Prismora element (undefined for unknown/native attributes). */
export const attrType = (tag: string, attr: string) => ATTR_TYPES.get(`${tag}|${attr}`);

/** "a: b; --x: y" → "{{ a: 'b', '--x': 'y' }}" for JSX. */
function reactStyle(css: string): string {
  const parts = css.split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
    const i = d.indexOf(':');
    const prop = d.slice(0, i).trim();
    const val = d.slice(i + 1).trim().replace(/'/g, "\\'");
    const key = prop.startsWith('--') ? `'${prop}'` : prop.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
    return `${key}: '${val}'`;
  });
  return `{{ ${parts.join(', ')} }}`;
}

export type Framework = 'html' | 'react' | 'vue' | 'svelte' | 'solid';
export const FRAMEWORKS: Framework[] = ['html', 'react', 'vue', 'svelte', 'solid'];

export interface CatalogEntry {
  tag: string;
  category: 'Actions' | 'Forms' | 'Display' | 'Data' | 'Overlays' | 'Navigation';
  /** Child-only element documented with its parent. */
  childOf?: string;
  /** Canonical HTML demo (also valid as the "html" snippet). */
  demo: string;
  /** Props surfaced in the live playground (attribute names). */
  playground?: string[];
  /** Suggested values for free-text playground props (e.g. icon names), shown as a select. */
  choices?: Record<string, readonly string[]>;
}

/** A few registered icon names for icon playground controls (the docs site registers every icon). */
const ICONS = ['plus', 'check', 'arrow-right', 'download', 'trash', 'settings', 'star', 'search'] as const;
const STATUS_ICONS = ['info', 'check-circle', 'alert-triangle', 'bell', 'sparkles'] as const;

export const CATALOG: CatalogEntry[] = [
  { tag: 'pm-button', category: 'Actions', playground: ['variant', 'tone', 'size', 'surface', 'radius', 'icon-start', 'icon-end', 'loading', 'disabled'],
    choices: { 'icon-start': ICONS, 'icon-end': ICONS },
    demo: `<pm-button icon-start="plus">Save changes</pm-button>
<pm-button variant="soft">Soft</pm-button>
<pm-button variant="outline" tone="neutral">Outline</pm-button>
<pm-button variant="ghost">Ghost</pm-button>
<pm-button tone="danger" variant="soft">Delete</pm-button>
<pm-button loading>Saving</pm-button>` },
  { tag: 'pm-button-group', category: 'Actions',
    demo: `<pm-button-group label="Text alignment">
  <pm-button variant="outline" tone="neutral">Left</pm-button>
  <pm-button variant="outline" tone="neutral">Center</pm-button>
  <pm-button variant="outline" tone="neutral">Right</pm-button>
</pm-button-group>` },
  { tag: 'pm-input', category: 'Forms', playground: ['size', 'surface', 'radius', 'icon-start', 'icon-end', 'clearable', 'show-count', 'required', 'disabled'],
    choices: { 'icon-start': ['mail', 'search', 'user', 'lock', 'globe'], 'icon-end': ['check', 'info', 'calendar'] },
    demo: `<pm-input label="Email" type="email" name="email" placeholder="you@example.com" hint="We never share it." icon-start="mail" required></pm-input>
<pm-input label="Password" type="password" password-toggle></pm-input>
<pm-input label="Website" placeholder="example.com" clearable>
  <span slot="start">https://</span>
</pm-input>
<pm-input label="Bio" maxlength="80" show-count></pm-input>` },
  { tag: 'pm-textarea', category: 'Forms', playground: ['size', 'surface', 'disabled'],
    demo: `<pm-textarea label="Message" rows="3" max-rows="8" maxlength="280" show-count placeholder="Say hello… (Ctrl+Enter sends)"></pm-textarea>` },
  { tag: 'pm-select', category: 'Forms', playground: ['size', 'surface', 'disabled'],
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
  { tag: 'pm-checkbox', category: 'Forms', playground: ['tone', 'size', 'disabled'],
    demo: `<pm-checkbox name="terms" required>I accept the terms</pm-checkbox>` },
  { tag: 'pm-switch', category: 'Forms', playground: ['tone', 'size', 'disabled'],
    demo: `<pm-switch checked>Email notifications</pm-switch>` },
  { tag: 'pm-radio-group', category: 'Forms', playground: ['orientation', 'tone', 'disabled'],
    demo: `<pm-radio-group label="Plan" name="plan" value="pro">
  <pm-radio value="free">Free</pm-radio>
  <pm-radio value="pro">Pro</pm-radio>
  <pm-radio value="team">Team</pm-radio>
</pm-radio-group>` },
  { tag: 'pm-radio', category: 'Forms', childOf: 'pm-radio-group', demo: `<pm-radio value="pro">Pro</pm-radio>` },
  { tag: 'pm-slider', category: 'Forms', playground: ['tone', 'size', 'show-value', 'disabled'],
    demo: `<pm-slider label="Volume" min="0" max="100" value="40" unit="%" show-value></pm-slider>
<pm-slider label="T-shirt size" min="0" max="4" value="2" show-value marks='[{"value":0,"label":"XS"},{"value":1,"label":"S"},{"value":2,"label":"M"},{"value":3,"label":"L"},{"value":4,"label":"XL"}]'></pm-slider>` },
  { tag: 'pm-card', category: 'Display', playground: ['surface', 'radius', 'elevation', 'size', 'interactive'],
    demo: `<pm-card heading="Team plan" description="Everything in Pro, for up to 20 people.">
  <p>Shared workspaces, SSO and priority support.</p>
  <pm-button slot="footer">Upgrade</pm-button>
</pm-card>` },
  { tag: 'pm-badge', category: 'Display', playground: ['variant', 'tone', 'size', 'dot'],
    demo: `<pm-badge>New</pm-badge>
<pm-badge tone="success" dot>Online</pm-badge>
<pm-badge tone="warning" variant="solid">Beta</pm-badge>
<pm-badge tone="neutral" variant="outline">v2.1</pm-badge>` },
  { tag: 'pm-indicator', category: 'Display', playground: ['count', 'max', 'dot', 'show-zero', 'placement', 'tone', 'size', 'pulse'],
    choices: { placement: ['top-end', 'top-start', 'bottom-end', 'bottom-start'] },
    demo: `<pm-indicator count="3" label="{count} unread"><pm-button variant="ghost" icon icon-start="bell" label="Notifications"></pm-button></pm-indicator>
<pm-indicator count="120" label="{count} messages"><pm-button variant="ghost" icon icon-start="message-circle" label="Messages"></pm-button></pm-indicator>
<pm-indicator count="2" tone="accent" label="{count} items"><pm-button variant="soft" icon-start="shopping-cart">Cart</pm-button></pm-indicator>
<pm-indicator dot tone="success" placement="bottom-end" label="Online"><pm-avatar name="Ada Lovelace"></pm-avatar></pm-indicator>
<pm-indicator dot pulse label="New updates"><pm-button variant="ghost" icon icon-start="inbox" label="Inbox"></pm-button></pm-indicator>` },
  { tag: 'pm-avatar', category: 'Display', playground: ['size', 'shape', 'tone'],
    demo: `<pm-avatar name="Ada Lovelace" status="online"></pm-avatar>
<pm-avatar name="Grace Hopper" tone="secondary" status="away"></pm-avatar>
<pm-avatar name="Alan Turing" shape="square" tone="success" status="busy"></pm-avatar>
<pm-avatar name="Katherine Johnson" status="offline"></pm-avatar>` },
  { tag: 'pm-alert', category: 'Display', playground: ['variant', 'tone', 'icon', 'dismissible'],
    choices: { icon: STATUS_ICONS },
    demo: `<pm-alert tone="info" heading="Heads up">A new version is available.</pm-alert>
<pm-alert tone="danger" heading="Payment failed" dismissible>Update your card to keep your plan.</pm-alert>` },
  { tag: 'pm-progress', category: 'Display', playground: ['variant', 'tone', 'size'],
    demo: `<pm-progress label="Uploading" value="64" max="100"></pm-progress>` },
  { tag: 'pm-spinner', category: 'Display', playground: ['size', 'tone'],
    demo: `<pm-spinner label="Loading results"></pm-spinner>` },
  { tag: 'pm-skeleton', category: 'Display', playground: ['shape'],
    demo: `<pm-skeleton shape="circle" width="3rem"></pm-skeleton>
<pm-skeleton shape="text" lines="3"></pm-skeleton>` },
  { tag: 'pm-dialog', category: 'Overlays', playground: ['size', 'surface', 'dismiss'],
    demo: `<pm-button commandfor="demo-dialog" command="--open">Open dialog</pm-button>
<pm-dialog id="demo-dialog" heading="Delete project?" description="This cannot be undone.">
  <p>All deployments and environment variables will be removed.</p>
  <pm-button slot="footer" variant="ghost" tone="neutral" commandfor="demo-dialog" command="--close">Cancel</pm-button>
  <pm-button slot="footer" tone="danger">Delete</pm-button>
</pm-dialog>` },
  { tag: 'pm-drawer', category: 'Overlays', playground: ['side', 'size', 'surface'],
    demo: `<pm-button commandfor="demo-drawer" command="--open" variant="soft">Open drawer</pm-button>
<pm-drawer id="demo-drawer" heading="Filters" side="end">
  <pm-checkbox>In stock</pm-checkbox>
  <pm-button slot="footer">Apply</pm-button>
</pm-drawer>` },
  { tag: 'pm-popover', category: 'Overlays',
    demo: `<button class="pm-button" data-variant="soft" popovertarget="demo-pop">Share</button>
<pm-popover id="demo-pop">
  <pm-input label="Link" value="https://prismora.design/s/42" readonly></pm-input>
</pm-popover>` },
  { tag: 'pm-menu', category: 'Overlays',
    demo: `<button class="pm-button" data-variant="outline" data-tone="neutral" popovertarget="demo-menu" aria-haspopup="menu">Actions ▾</button>
<pm-menu id="demo-menu">
  <button role="menuitem">Rename</button>
  <button role="menuitem">Duplicate</button>
  <hr>
  <button role="menuitem" data-tone="danger">Delete</button>
</pm-menu>` },
  { tag: 'pm-toaster', category: 'Overlays', playground: ['position', 'max'],
    demo: `<pm-toaster position="bottom-end"></pm-toaster>
<pm-button tone="success" data-toast='{"title":"Changes saved","description":"Your profile is up to date.","tone":"success"}'>Success</pm-button>
<pm-button tone="danger" variant="soft" data-toast='{"title":"Payment failed","description":"Your card was declined.","tone":"danger"}'>Error</pm-button>
<pm-button tone="warning" variant="soft" data-toast='{"title":"Storage almost full","description":"90% of 10 GB used.","tone":"warning"}'>Warning</pm-button>
<pm-button variant="outline" tone="neutral" data-toast='{"title":"Message archived","tone":"info","duration":6000}'>Info</pm-button>` },
  { tag: 'pm-context-menu', category: 'Overlays',
    demo: `<pm-context-menu menu="demo-ctx">
  <div tabindex="0" style="display:grid;place-items:center;inline-size:min(100%,22rem);block-size:9rem;border:2px dashed var(--pm-color-border-strong);border-radius:var(--pm-radius-lg);color:var(--pm-color-fg-muted)">Right-click, long-press or Shift+F10 here</div>
</pm-context-menu>
<pm-menu id="demo-ctx">
  <button role="menuitem">Open</button>
  <button role="menuitem">Rename</button>
  <button role="menuitem">Copy link</button>
  <hr>
  <button role="menuitem" data-tone="danger">Move to trash</button>
</pm-menu>` },
  { tag: 'pm-tooltip', category: 'Overlays',
    demo: `<button class="pm-button" data-icon data-variant="soft" id="demo-tip" aria-label="Bold">B</button>
<pm-tooltip for="demo-tip">Bold (⌘B)</pm-tooltip>` },
  { tag: 'pm-tabs', category: 'Navigation', playground: ['variant', 'tone', 'orientation', 'activation'],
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
  { tag: 'pm-accordion', category: 'Navigation', playground: ['single'],
    demo: `<pm-accordion single>
  <pm-accordion-item heading="Shipping" open>Ships in 2–3 business days.</pm-accordion-item>
  <pm-accordion-item heading="Returns">Free returns within 30 days.</pm-accordion-item>
  <pm-accordion-item heading="Warranty">Two years, worldwide.</pm-accordion-item>
</pm-accordion>` },
  { tag: 'pm-accordion-item', category: 'Navigation', childOf: 'pm-accordion',
    demo: `<pm-accordion-item heading="Shipping">Ships in 2–3 business days.</pm-accordion-item>` },
  // ---- Actions ----
  { tag: 'pm-copy-button', category: 'Actions', playground: ['variant', 'size', 'show-label', 'disabled'],
    demo: `<pm-copy-button value="npm i @prismora/css" show-label></pm-copy-button>` },
  { tag: 'pm-command', category: 'Actions',
    demo: `<pm-button variant="outline" tone="neutral" commandfor="demo-cmd" command="--toggle">Open command palette <pm-kbd>Ctrl K</pm-kbd></pm-button>
<pm-command id="demo-cmd">
  <pm-command-item value="new" group="Actions" shortcut="Ctrl N">New project</pm-command-item>
  <pm-command-item value="invite" group="Actions" keywords="share team">Invite people</pm-command-item>
  <pm-command-item value="theme" group="Actions" keywords="dark light">Toggle theme</pm-command-item>
  <pm-command-item value="settings" group="Pages">Settings</pm-command-item>
  <pm-command-item value="billing" group="Pages">Billing</pm-command-item>
</pm-command>` },
  { tag: 'pm-command-item', category: 'Actions', childOf: 'pm-command', demo: `<pm-command-item value="new" group="Actions" shortcut="Ctrl N">New project</pm-command-item>` },
  { tag: 'pm-toolbar', category: 'Actions', playground: ['orientation'],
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
  { tag: 'pm-number-input', category: 'Forms', playground: ['size', 'hide-buttons', 'disabled'],
    demo: `<pm-number-input label="Seats" value="3" min="1" max="50" hint="Up to 50 per team."></pm-number-input>` },
  { tag: 'pm-combobox', category: 'Forms', playground: ['size', 'multiple', 'creatable', 'clearable', 'disabled'],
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
</pm-combobox>` },
  { tag: 'pm-date-picker', category: 'Forms', playground: ['size', 'range', 'disabled'],
    demo: `<pm-date-picker label="Due date" hint="Type a date, or click the month title to jump by month and year."></pm-date-picker>
<pm-date-picker label="Report period" range months="2" presets='[{"label":"Today","value":"today/today"},{"label":"Last 7 days","value":"-6d/today"},{"label":"Last 30 days","value":"-29d/today"},{"label":"This month","value":"month-start/month-end"},{"label":"Year to date","value":"year-start/today"}]'></pm-date-picker>` },
  { tag: 'pm-calendar', category: 'Forms', playground: ['range', 'months', 'view'],
    demo: `<pm-calendar></pm-calendar>` },
  { tag: 'pm-pin-input', category: 'Forms', playground: ['length', 'mask', 'size', 'disabled'],
    demo: `<pm-pin-input label="Verification code" length="6" separator="3" hint="We sent it to your phone."></pm-pin-input>` },
  { tag: 'pm-rating', category: 'Forms', playground: ['size', 'max', 'readonly', 'disabled'],
    demo: `<pm-rating label="Rate your stay" value="4"></pm-rating>` },
  { tag: 'pm-segmented', category: 'Forms', playground: ['size', 'full', 'disabled'],
    demo: `<pm-segmented label="View" value="board">
  <pm-segment value="list">List</pm-segment>
  <pm-segment value="board">Board</pm-segment>
  <pm-segment value="calendar">Calendar</pm-segment>
</pm-segmented>` },
  { tag: 'pm-segment', category: 'Forms', childOf: 'pm-segmented', demo: `<pm-segment value="list">List</pm-segment>` },
  { tag: 'pm-file-upload', category: 'Forms', playground: ['multiple', 'disabled'],
    demo: `<pm-file-upload label="Attachments" accept="image/*,.pdf" multiple max-size="5242880" hint="PNG, JPG or PDF. You can also paste a screenshot."></pm-file-upload>` },
  { tag: 'pm-color-picker', category: 'Forms', playground: ['alpha', 'inline', 'size', 'disabled'],
    demo: `<pm-color-picker label="Brand colour" value="#7c5cff" swatches="#7c5cff,#0ea5e9,#10b981,#f59e0b,#ef4444,#ec4899,#64748b,#111827"></pm-color-picker>` },
  { tag: 'pm-time-picker', category: 'Forms', playground: ['size', 'hour-cycle', 'disabled'],
    demo: `<pm-time-picker label="Start time" value="09:30" step="15" hint="Type a time like 2:30 pm, or pick one."></pm-time-picker>` },
  { tag: 'pm-range-slider', category: 'Forms', playground: ['show-value', 'disabled', 'size'],
    demo: `<pm-range-slider label="Price" min="0" max="500" step="10" value="100,350" unit=" €" show-value></pm-range-slider>` },
  { tag: 'pm-toggle-group', category: 'Forms', playground: ['multiple', 'size', 'variant', 'disabled'],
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
  { tag: 'pm-icon', category: 'Display', playground: ['size'],
    demo: `<pm-icon name="check" size="xl"></pm-icon>
<pm-icon name="star" size="xl" label="Favourite"></pm-icon>
<pm-icon name="bell" size="xl"></pm-icon>
<pm-icon name="settings" size="xl"></pm-icon>
<pm-icon name="search" size="xl"></pm-icon>
<pm-icon name="heart" size="xl" style="color: var(--pm-color-danger-text)"></pm-icon>
<pm-icon name="sparkles" size="xl" style="color: var(--pm-color-accent-text)"></pm-icon>` },
  { tag: 'pm-tag', category: 'Display', playground: ['variant', 'tone', 'size', 'icon-start', 'removable', 'selectable'],
    choices: { 'icon-start': ['tag', 'star', 'check', 'flag'] },
    demo: `<pm-tag icon-start="tag">Design</pm-tag>
<pm-tag tone="success" removable>Approved</pm-tag>
<pm-tag variant="outline" selectable selected>Filter</pm-tag>` },
  { tag: 'pm-kbd', category: 'Display', demo: `Press <pm-kbd>Ctrl</pm-kbd> + <pm-kbd>K</pm-kbd> to search` },
  { tag: 'pm-divider', category: 'Display',
    demo: `<div style="display:grid;gap:.75rem;inline-size:min(100%,24rem)">
  <span>Account settings</span>
  <pm-divider></pm-divider>
  <span>Billing</span>
  <pm-divider>or</pm-divider>
  <div style="display:flex;align-items:center;gap:.75rem;block-size:1.5rem">
    <span>Docs</span><pm-divider orientation="vertical"></pm-divider><span>API</span><pm-divider orientation="vertical"></pm-divider><span>Support</span>
  </div>
</div>` },
  { tag: 'pm-avatar-group', category: 'Display', playground: ['max', 'size'],
    demo: `<pm-avatar-group max="3" label="Project members">
  <pm-avatar name="Ada Lovelace"></pm-avatar>
  <pm-avatar name="Grace Hopper"></pm-avatar>
  <pm-avatar name="Alan Turing"></pm-avatar>
  <pm-avatar name="Katherine Johnson"></pm-avatar>
  <pm-avatar name="Linus Torvalds"></pm-avatar>
</pm-avatar-group>` },
  { tag: 'pm-empty-state', category: 'Display', playground: ['icon', 'bordered'],
    choices: { icon: ['folder', 'inbox', 'search', 'file'] },
    demo: `<pm-empty-state heading="No projects yet" description="Create your first project to get started." icon="folder" bordered>
  <pm-button icon-start="plus">New project</pm-button>
</pm-empty-state>` },
  { tag: 'pm-splitter', category: 'Display', playground: ['orientation', 'disabled'],
    demo: `<pm-splitter position="35" label="Resize sidebar" style="block-size: 14rem">
  <div slot="start" style="padding: 1rem">Sidebar</div>
  <div slot="end" style="padding: 1rem">Drag the bar, or focus it and use the arrow keys.</div>
</pm-splitter>` },
  // ---- Data ----
  { tag: 'pm-data-table', category: 'Data', playground: ['selectable', 'striped', 'loading', 'searchable', 'column-picker', 'exportable', 'group-by'],
    demo: `<pm-data-table label="Invoices" page-size="8" page-sizes="[8,25,50]" selectable searchable column-picker exportable max-height="26rem" pinned-rows='["INV-1048"]'
  columns='[{"key": "id", "label": "Invoice", "sortable": true, "pin": "start", "width": "8rem"}, {"key": "region", "label": "Region", "sortable": true, "filter": "select", "merge": true}, {"key": "customer", "label": "Customer", "sortable": true, "filter": "text", "group": "Account", "editable": true}, {"key": "owner", "label": "Owner", "sortable": true, "group": "Account", "hidden": false}, {"key": "status", "label": "Status", "sortable": true, "filter": "select", "options": ["Paid", "Pending", "Overdue"], "editable": true}, {"key": "issued", "label": "Issued", "sortable": true, "type": "date", "group": "Dates"}, {"key": "due", "label": "Due", "sortable": true, "type": "date", "group": "Dates"}, {"key": "amount", "label": "Amount", "sortable": true, "type": "currency", "currency": "USD", "filter": "number", "aggregate": "sum", "pin": "end", "editable": true}]'
  rows='[{"id": "INV-1042", "region": "EMEA", "customer": "Acme Corp", "owner": "Ada", "status": "Paid", "issued": "2026-01-01", "due": "2026-02-01", "amount": 1200}, {"id": "INV-1043", "region": "EMEA", "customer": "Globex", "owner": "Grace", "status": "Pending", "issued": "2026-02-04", "due": "2026-03-04", "amount": 860}, {"id": "INV-1044", "region": "EMEA", "customer": "Initech", "owner": "Linus", "status": "Overdue", "issued": "2026-03-07", "due": "2026-04-07", "amount": 2310}, {"id": "INV-1045", "region": "Americas", "customer": "Umbrella", "owner": "Margaret", "status": "Paid", "issued": "2026-04-10", "due": "2026-05-10", "amount": 475}, {"id": "INV-1046", "region": "Americas", "customer": "Hooli", "owner": "Ada", "status": "Pending", "issued": "2026-05-13", "due": "2026-06-13", "amount": 3900}, {"id": "INV-1047", "region": "Americas", "customer": "Stark Ind.", "owner": "Grace", "status": "Overdue", "issued": "2026-06-16", "due": "2026-07-16", "amount": 150}, {"id": "INV-1048", "region": "Americas", "customer": "Wayne Ent.", "owner": "Linus", "status": "Paid", "issued": "2026-07-19", "due": "2026-08-19", "amount": 7420}, {"id": "INV-1049", "region": "APAC", "customer": "Soylent", "owner": "Margaret", "status": "Pending", "issued": "2026-08-22", "due": "2026-09-22", "amount": 980}, {"id": "INV-1050", "region": "APAC", "customer": "Wonka", "owner": "Ada", "status": "Overdue", "issued": "2026-09-25", "due": "2026-10-25", "amount": 640}, {"id": "INV-1051", "region": "APAC", "customer": "Tyrell", "owner": "Grace", "status": "Paid", "issued": "2026-01-01", "due": "2026-02-01", "amount": 5210}, {"id": "INV-1052", "region": "APAC", "customer": "Cyberdyne", "owner": "Linus", "status": "Pending", "issued": "2026-02-04", "due": "2026-03-04", "amount": 1330}, {"id": "INV-1053", "region": "APAC", "customer": "Aperture", "owner": "Margaret", "status": "Overdue", "issued": "2026-03-07", "due": "2026-04-07", "amount": 2775}]'></pm-data-table>` },
  { tag: 'pm-table', category: 'Data', playground: ['striped', 'loading'],
    demo: `<pm-table label="Plans" striped columns='[{"key": "plan", "label": "Plan", "sortable": true}, {"key": "seats", "label": "Seats", "type": "number", "sortable": true}, {"key": "price", "label": "Price / month", "type": "currency", "sortable": true}, {"key": "renews", "label": "Renews", "type": "date"}]' rows='[{"plan": "Starter", "seats": 3, "price": 0, "renews": "2027-01-15"}, {"plan": "Team", "seats": 25, "price": 240, "renews": "2026-12-31"}, {"plan": "Business", "seats": 120, "price": 1450, "renews": "2027-03-01"}, {"plan": "Enterprise", "seats": 900, "price": 9800, "renews": "2027-06-30"}]'></pm-table>` },
  { tag: 'pm-stat', category: 'Data', playground: ['trend', 'size', 'icon'],
    choices: { icon: ['wallet', 'users', 'activity', 'bar-chart'] },
    demo: `<pm-stat label="Monthly revenue" value="$48,210" delta="+12.5%" trend="up" description="vs. last month" icon="wallet"></pm-stat>
<pm-stat label="Churn" value="2.1%" delta="+0.4%" trend="up" inverse description="vs. last month"></pm-stat>` },
  { tag: 'pm-timeline', category: 'Data',
    demo: `<pm-timeline>
  <pm-timeline-item heading="Order placed" time="9:41" tone="success" icon="check">Payment confirmed.</pm-timeline-item>
  <pm-timeline-item heading="Shipped" time="14:02">Handed to the courier.</pm-timeline-item>
  <pm-timeline-item heading="Delivered" time="Tomorrow">Estimated before noon.</pm-timeline-item>
</pm-timeline>` },
  { tag: 'pm-timeline-item', category: 'Data', childOf: 'pm-timeline', demo: `<pm-timeline-item heading="Shipped" time="14:02">Handed to the courier.</pm-timeline-item>` },
  { tag: 'pm-tree', category: 'Data', playground: ['selection', 'filter'],
    demo: `<pm-tree label="Project files">
  <pm-tree-item label="src" expanded>
    <pm-icon slot="icon" name="folder"></pm-icon>
    <pm-tree-item label="components">
      <pm-icon slot="icon" name="folder"></pm-icon>
      <pm-tree-item label="Button.ts"><pm-icon slot="icon" name="code"></pm-icon></pm-tree-item>
      <pm-tree-item label="Card.ts"><pm-icon slot="icon" name="code"></pm-icon></pm-tree-item>
    </pm-tree-item>
    <pm-tree-item label="index.ts"><pm-icon slot="icon" name="code"></pm-icon></pm-tree-item>
  </pm-tree-item>
  <pm-tree-item label="package.json"><pm-icon slot="icon" name="file"></pm-icon></pm-tree-item>
  <pm-tree-item label="README.md"><pm-icon slot="icon" name="file-text"></pm-icon></pm-tree-item>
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
  { tag: 'pm-carousel', category: 'Data', playground: ['per-view', 'loop', 'hide-dots', 'hide-controls'],
    demo: `<pm-carousel label="Featured" per-view="2">
  <pm-card heading="Glass" description="Frosted, translucent surfaces."></pm-card>
  <pm-card heading="Gradient" description="OKLCH-interpolated fills."></pm-card>
  <pm-card heading="Neumorphic" description="Soft, extruded shapes."></pm-card>
  <pm-card heading="Flat" description="Solid fills, hairline borders."></pm-card>
</pm-carousel>` },
  { tag: 'pm-list', category: 'Data', playground: ['divided', 'bordered'],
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
<pm-list label="Inbox (swipe a row on a phone, or Tab to its actions)" divided style="margin-block-start: 1rem">
  <pm-list-item heading="Weekly report" description="Swipe left to delete, right to archive" icon-start="mail" interactive>
    <pm-button slot="swipe-start" size="sm" tone="success" icon-start="archive">Archive</pm-button>
    <pm-button slot="swipe-end" size="sm" tone="danger" icon-start="trash">Delete</pm-button>
  </pm-list-item>
  <pm-list-item heading="Invoice #2041" description="Paid · 2 days ago" icon-start="mail" interactive>
    <pm-button slot="swipe-end" size="sm" tone="danger" icon-start="trash">Delete</pm-button>
  </pm-list-item>
</pm-list>` },
  { tag: 'pm-list-item', category: 'Data', childOf: 'pm-list', demo: `<pm-list-item heading="Notifications" description="Email and push"></pm-list-item>` },
  { tag: 'pm-sortable', category: 'Data',
    demo: `<pm-sortable label="Priorities">
  <div data-value="design"><pm-icon name="grip-vertical" data-handle></pm-icon>Design review</div>
  <div data-value="api"><pm-icon name="grip-vertical" data-handle></pm-icon>API release</div>
  <div data-value="docs"><pm-icon name="grip-vertical" data-handle></pm-icon>Docs update</div>
  <div data-value="launch"><pm-icon name="grip-vertical" data-handle></pm-icon>Launch post</div>
</pm-sortable>` },
  { tag: 'pm-relative-time', category: 'Data', playground: ['format', 'numeric'],
    demo: `<span>Updated <pm-relative-time datetime="2026-01-01T09:00:00Z"></pm-relative-time></span>` },
  // ---- Navigation ----
  { tag: 'pm-breadcrumb', category: 'Navigation', playground: ['max'],
    demo: `<pm-breadcrumb>
  <pm-breadcrumb-item href="#">Home</pm-breadcrumb-item>
  <pm-breadcrumb-item href="#">Projects</pm-breadcrumb-item>
  <pm-breadcrumb-item href="#">Prismora</pm-breadcrumb-item>
  <pm-breadcrumb-item>Settings</pm-breadcrumb-item>
</pm-breadcrumb>` },
  { tag: 'pm-breadcrumb-item', category: 'Navigation', childOf: 'pm-breadcrumb', demo: `<pm-breadcrumb-item href="#">Projects</pm-breadcrumb-item>` },
  { tag: 'pm-pagination', category: 'Navigation', playground: ['variant', 'siblings', 'size', 'disabled'],
    demo: `<pm-pagination pages="24" page="7"></pm-pagination>` },
  { tag: 'pm-steps', category: 'Navigation', playground: ['orientation', 'clickable'],
    demo: `<pm-steps current="1" label="Checkout">
  <pm-step label="Cart" description="3 items"></pm-step>
  <pm-step label="Shipping" description="Address and method"></pm-step>
  <pm-step label="Payment"></pm-step>
  <pm-step label="Review"></pm-step>
</pm-steps>` },
  { tag: 'pm-step', category: 'Navigation', childOf: 'pm-steps', demo: `<pm-step label="Shipping" description="Address and method"></pm-step>` },
  { tag: 'pm-nav', category: 'Navigation', playground: ['collapsed'],
    demo: `<pm-nav label="Main" style="inline-size: 15rem">
  <pm-nav-group label="Workspace">
    <pm-nav-item href="#home" label="Home" icon="home"></pm-nav-item>
    <pm-nav-item href="#inbox" label="Inbox" icon="inbox" count="4" count-label="{count} unread"></pm-nav-item>
    <pm-nav-item href="#alerts" label="Alerts" icon="bell" count="128" tone="danger" count-label="{count} alerts"></pm-nav-item>
    <pm-nav-item label="Projects"><pm-icon slot="icon" name="folder"></pm-icon>
      <pm-nav-item href="#web" label="Website" current></pm-nav-item>
      <pm-nav-item href="#app" label="Mobile app"></pm-nav-item>
    </pm-nav-item>
    <pm-nav-item href="#reports" label="Reports"><pm-icon slot="icon" name="bar-chart"></pm-icon></pm-nav-item>
  </pm-nav-group>
  <pm-nav-group label="Account">
    <pm-nav-item href="#team" label="Team"><pm-icon slot="icon" name="users"></pm-icon></pm-nav-item>
    <pm-nav-item href="#settings" label="Settings"><pm-icon slot="icon" name="settings"></pm-icon></pm-nav-item>
  </pm-nav-group>
</pm-nav>` },
  { tag: 'pm-pull-refresh', category: 'Navigation', playground: ['threshold', 'disabled', 'refreshing'],
    demo: `<pm-pull-refresh style="block-size: 16rem" id="pr-demo">
  <pm-list divided label="Messages">
    <pm-list-item heading="Ada Lovelace" description="The engine notes are ready" icon-start="mail"></pm-list-item>
    <pm-list-item heading="Grace Hopper" description="Compiler meeting moved to 3pm" icon-start="mail"></pm-list-item>
    <pm-list-item heading="Alan Turing" description="Re: the test" icon-start="mail"></pm-list-item>
    <pm-list-item heading="Katherine Johnson" description="Trajectory figures attached" icon-start="mail"></pm-list-item>
  </pm-list>
</pm-pull-refresh>
<pm-button size="sm" variant="soft" icon-start="refresh" commandfor="pr-demo" command="--refresh">Refresh</pm-button>` },
  { tag: 'pm-nav-group', category: 'Navigation', childOf: 'pm-nav', demo: `<pm-nav-group label="Workspace"></pm-nav-group>` },
  { tag: 'pm-nav-item', category: 'Navigation', childOf: 'pm-nav', demo: `<pm-nav-item href="/inbox" label="Inbox" icon="inbox" count="4" count-label="{count} unread"></pm-nav-item>` },
];

export const catalogEntry = (tag: string) => CATALOG.find((e) => e.tag === tag);

/** pm-button-group → ButtonGroup */
export const pascalName = (tag: string) =>
  tag.replace(/^pm-/, '').split('-').map((p) => p[0]!.toUpperCase() + p.slice(1)).join('');

const camel = (s: string) => s.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

interface Node { tag: string; attrs: [string, string | true][]; children: (Node | string)[] }

/** Minimal parser for the demo subset of HTML (no comments/scripts). */
function parse(html: string): (Node | string)[] {
  const root: Node = { tag: '#root', attrs: [], children: [] };
  const stack = [root];
  const re = /<\/([\w-]+)>|<([\w-]+)((?:\s+[\w:-]+(?:="[^"]*"|='[^']*')?)*)\s*(\/?)>|([^<]+)/g;
  const VOID = new Set(['hr', 'br', 'input', 'img']);
  for (const m of html.matchAll(re)) {
    const top = stack[stack.length - 1]!;
    if (m[1]) { if (stack.length > 1) stack.pop(); continue; }
    if (m[2]) {
      const attrs: [string, string | true][] = [];
      for (const a of (m[3] ?? '').matchAll(/([\w:-]+)(?:="([^"]*)"|='([^']*)')?/g)) attrs.push([a[1]!, a[2] ?? a[3] ?? true]);
      const node: Node = { tag: m[2], attrs, children: [] };
      top.children.push(node);
      if (!m[4] && !VOID.has(m[2])) stack.push(node);
      continue;
    }
    if (m[5]?.trim()) top.children.push(m[5].trim());
  }
  return root.children;
}

function render(nodes: (Node | string)[], fw: Framework, depth = 0): string {
  const pad = '  '.repeat(depth);
  return nodes.map((n) => {
    if (typeof n === 'string') return pad + n;
    const wrap = n.tag.startsWith('pm-') && fw !== 'html' && fw !== 'solid';
    const name = wrap ? pascalName(n.tag) : n.tag;
    const attrs = n.attrs.map(([k, v]) => {
      // JSON-valued attributes (e.g. data-table columns/rows) become real values in frameworks.
      if (typeof v === 'string' && /^\s*[[{]/.test(v) && n.tag.startsWith('pm-')) {
        if (fw === 'react' || (fw === 'svelte' && wrap)) return `${camel(k)}={${v}}`;
        if (fw === 'vue' && wrap) return `:${k}='${v}'`;
        return `${k}='${v}'`;
      }
      if (fw === 'react') {
        const key = k === 'class' ? 'className' : k === 'for' && !wrap ? 'htmlFor' : wrap ? camel(k) : k;
        if (v === true) return wrap ? key : `${key}=""`;
        if (k === 'style') return `style=${reactStyle(v)}`;
        return wrap && attrType(n.tag, k) === 'number' ? `${key}={${v}}` : `${key}="${v}"`;
      }
      if (fw === 'vue' && wrap) {
        const key = k;
        if (v === true) return key;
        return attrType(n.tag, k) === 'number' ? `:${key}="${v}"` : `${key}="${v}"`;
      }
      if (fw === 'svelte' && wrap) {
        const key = camel(k);
        if (v === true) return `${key}`;
        return attrType(n.tag, k) === 'number' ? `${key}={${v}}` : `${key}="${v}"`;
      }
      if (fw === 'solid' && k === 'class') return `class="${v}"`;
      return v === true ? k : `${k}="${v}"`;
    });
    const open = `<${name}${attrs.length ? ` ${attrs.join(' ')}` : ''}`;
    const isVoid = ['hr', 'br', 'input', 'img'].includes(n.tag);
    if (isVoid) return `${pad}${open}${fw === 'html' ? '>' : ' />'}`;
    if (!n.children.length) return `${pad}${open}${fw === 'html' || fw === 'solid' ? `></${name}>` : ' />'}`;
    const inline = n.children.length === 1 && typeof n.children[0] === 'string';
    if (inline) return `${pad}${open}>${n.children[0]}</${name}>`;
    if (fw === 'svelte' && wrap) {
      // Svelte 5 wrappers take named slots as snippet props.
      const slotOf = (c: Node | string) => (typeof c === 'string' ? undefined : (c.attrs.find(([k]) => k === 'slot')?.[1] as string | undefined));
      const plain = n.children.filter((c) => !slotOf(c));
      const named = new Map<string, Node[]>();
      for (const c of n.children) {
        const sl = slotOf(c);
        if (sl) named.set(sl, [...(named.get(sl) ?? []), { ...(c as Node), attrs: (c as Node).attrs.filter(([k]) => k !== 'slot') }]);
      }
      const inner = [
        ...(plain.length ? [render(plain, fw, depth + 1)] : []),
        ...[...named].map(([sl, nodes]) => `${pad}  {#snippet ${camel(sl)}()}\n${render(nodes, fw, depth + 2)}\n${pad}  {/snippet}`),
      ];
      return `${pad}${open}>\n${inner.join('\n')}\n${pad}</${name}>`;
    }
    return `${pad}${open}>\n${render(n.children, fw, depth + 1)}\n${pad}</${name}>`;
  }).join('\n');
}

function usedTags(nodes: (Node | string)[], acc = new Set<string>()) {
  for (const n of nodes) {
    if (typeof n === 'string') continue;
    if (n.tag.startsWith('pm-')) acc.add(n.tag);
    usedTags(n.children, acc);
  }
  return acc;
}

/** Convert canonical HTML markup to an idiomatic snippet for a framework. */
export function snippet(html: string, fw: Framework): string {
  const nodes = parse(html);
  const body = render(nodes, fw);
  const tags = [...usedTags(nodes)];
  const names = [...new Set(tags.map(pascalName))].sort().join(', ');
  // Import only the elements used, so bundles contain nothing else.
  const imports = [...new Set(tags.map((t) => moduleFor(t) ?? '@prismora/elements/define'))].sort().map((m) => `import '${m}';`);
  switch (fw) {
    case 'html':
      return `<link rel="stylesheet" href="@prismora/css">\n<script type="module">\n  ${imports.join('\n  ')}\n</script>\n\n${body}`;
    case 'react':
      return `import { ${names} } from '@prismora/react';\n\nexport function Demo() {\n  return (\n    <>\n${body.split('\n').map((l) => `      ${l}`).join('\n')}\n    </>\n  );\n}`;
    case 'vue':
      return `<script setup lang="ts">\nimport { ${names} } from '@prismora/vue';\n</script>\n\n<template>\n${body.split('\n').map((l) => `  ${l}`).join('\n')}\n</template>`;
    case 'svelte':
      return `<script lang="ts">\n  import { ${names} } from '@prismora/svelte';\n</script>\n\n${body}`;
    case 'solid':
      return `import type {} from '@prismora/solid'; // JSX typings\n${imports.join('\n')}\n\nexport const Demo = () => (\n  <>\n${body.split('\n').map((l) => `    ${l}`).join('\n')}\n  </>\n);`;
  }
}
