import { shell } from './shell';
import type { Pattern } from './types';

export const dashboard: Pattern = {
  id: 'dashboard',
  title: 'Analytics dashboard',
  category: 'Application',
  app: true,
  description: 'App shell with KPI stats, a revenue chart, goals, recent orders and an activity feed; a tab bar on phones.',
  html: shell('dashboard', `<div class="pm-cluster">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-1)">
    <h1 class="pm-text-2xl pm-heading">Good morning, Ada</h1>
    <p class="pm-text-sm pm-muted">Here is what happened in the last 30 days.</p>
  </div>
  <span class="pm-spacer"></span>
  <pm-segmented label="Period" value="30d" size="sm">
    <pm-segment value="7d">7 days</pm-segment>
    <pm-segment value="30d">30 days</pm-segment>
    <pm-segment value="12m">12 months</pm-segment>
  </pm-segmented>
  <pm-button size="sm" icon-start="download" variant="outline" tone="neutral">Export</pm-button>
</div>
<div class="pm-grid" style="--pm-grid-min: 10rem">
  <pm-card size="sm"><pm-stat label="Revenue" value="$48,210" delta="+12.4%" trend="up" icon="wallet" description="vs. previous 30 days"></pm-stat></pm-card>
  <pm-card size="sm"><pm-stat label="Orders" value="1,284" delta="+8.1%" trend="up" icon="box" description="vs. previous 30 days"></pm-stat></pm-card>
  <pm-card size="sm"><pm-stat label="Conversion" value="3.6%" delta="+0.4 pt" trend="up" icon="trending-up" description="visits that bought"></pm-stat></pm-card>
  <pm-card size="sm"><pm-stat label="Refunds" value="1.8%" delta="+0.3 pt" trend="up" inverse icon="rotate-ccw" description="of all orders"></pm-stat></pm-card>
</div>
<div class="pm-split" data-side="end" style="--pm-side: 18rem; --pm-split-align: stretch">
  <pm-card heading="Revenue" description="Monthly recurring revenue, last 12 months">
    <pm-chart type="bar" label="Monthly recurring revenue, last 12 months" value-prefix="$" height="220" labels="Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec" values="21000,24000,22500,28000,30500,29000,33500,36000,35000,40500,44000,48210"></pm-chart>
  </pm-card>
  <pm-card heading="Quarter goals">
    <div class="pm-stack">
      <pm-progress label="Revenue" value="72" show-value></pm-progress>
      <pm-progress label="New customers" value="45" tone="secondary" show-value></pm-progress>
      <pm-progress label="Support replies within 4 h" value="93" tone="success" show-value></pm-progress>
    </div>
    <pm-button slot="footer" variant="link" size="sm" href="/projects" icon-end="arrow-right">All goals</pm-button>
  </pm-card>
</div>
<div class="pm-split" data-side="end" style="--pm-side: 18rem">
  <pm-card heading="Recent orders">
    <pm-data-table label="Recent orders" row-key="id" stack="auto"
      columns='[{"key":"id","label":"Order"},{"key":"customer","label":"Customer"},{"key":"status","label":"Status","type":"badge","tones":{"Paid":"success","Pending":"warning","Refunded":"neutral"}},{"key":"total","label":"Total","type":"currency","align":"end"}]'
      rows='[{"id":"#4821","customer":"Grace Hopper","status":"Paid","total":240},{"id":"#4820","customer":"Alan Turing","status":"Pending","total":89},{"id":"#4819","customer":"Katherine Johnson","status":"Paid","total":1200},{"id":"#4818","customer":"Linus Pauling","status":"Refunded","total":49}]'></pm-data-table>
    <pm-button slot="footer" variant="link" size="sm" href="/orders" icon-end="arrow-right">View all orders</pm-button>
  </pm-card>
  <pm-card heading="Activity">
    <pm-timeline label="Recent activity">
      <pm-timeline-item heading="Payout sent" time="9:41" tone="success" icon="check">$12,400 to the bank account ending 0142.</pm-timeline-item>
      <pm-timeline-item heading="New team member" time="Yesterday" icon="user-plus">Grace joined the Design team.</pm-timeline-item>
      <pm-timeline-item heading="Plan renewed" time="Mon" icon="credit-card">Business plan, billed yearly.</pm-timeline-item>
    </pm-timeline>
  </pm-card>
</div>`),
};

export const orders: Pattern = {
  id: 'orders',
  title: 'Orders table',
  category: 'Application',
  app: true,
  description: 'Records management: status tabs with counts, search, filters, sortable and selectable table, bulk actions, paging and CSV export.',
  html: shell('orders', `<div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
  <pm-breadcrumb label="Breadcrumb">
    <pm-breadcrumb-item href="/dashboard">Overview</pm-breadcrumb-item>
    <pm-breadcrumb-item current>Orders</pm-breadcrumb-item>
  </pm-breadcrumb>
  <div class="pm-cluster">
    <h1 class="pm-text-2xl pm-heading">Orders</h1>
    <span class="pm-spacer"></span>
    <pm-button variant="outline" tone="neutral" size="sm" icon-start="upload">Import</pm-button>
    <pm-button size="sm" icon-start="plus">New order</pm-button>
  </div>
</div>
<pm-tabs label="Order status" variant="pills">
  <pm-tab count="1284">All</pm-tab>
  <pm-tab count="12" count-label="{count} need action">Pending</pm-tab>
  <pm-tab>Paid</pm-tab>
  <pm-tab>Refunded</pm-tab>
  <pm-tab-panel>
    <pm-data-table label="Orders" row-key="id" selectable searchable column-picker exportable page-size="8" page-sizes="[8,25,50]" stack="auto"
      columns='[{"key":"id","label":"Order","sortable":true},{"key":"customer","label":"Customer","sortable":true},{"key":"date","label":"Date","type":"date","sortable":true},{"key":"channel","label":"Channel","filter":"select"},{"key":"status","label":"Status","type":"badge","filter":"select","tones":{"Paid":"success","Pending":"warning","Refunded":"neutral","Failed":"danger"}},{"key":"total","label":"Total","type":"currency","align":"end","sortable":true,"aggregate":"sum"}]'
      rows='[{"id":"#4821","customer":"Grace Hopper","date":"2026-11-30","channel":"Web","status":"Paid","total":240},{"id":"#4820","customer":"Alan Turing","date":"2026-11-30","channel":"App","status":"Pending","total":89},{"id":"#4819","customer":"Katherine Johnson","date":"2026-11-29","channel":"Web","status":"Paid","total":1200},{"id":"#4818","customer":"Linus Pauling","date":"2026-11-29","channel":"Store","status":"Refunded","total":49},{"id":"#4817","customer":"Ada Lovelace","date":"2026-11-28","channel":"App","status":"Paid","total":310},{"id":"#4816","customer":"Margaret Hamilton","date":"2026-11-28","channel":"Web","status":"Failed","total":72},{"id":"#4815","customer":"Tim Berners-Lee","date":"2026-11-27","channel":"Web","status":"Paid","total":560},{"id":"#4814","customer":"Barbara Liskov","date":"2026-11-27","channel":"Store","status":"Pending","total":145},{"id":"#4813","customer":"Donald Knuth","date":"2026-11-26","channel":"App","status":"Paid","total":95},{"id":"#4812","customer":"Frances Allen","date":"2026-11-26","channel":"Web","status":"Paid","total":780},{"id":"#4811","customer":"Edsger Dijkstra","date":"2026-11-25","channel":"Store","status":"Refunded","total":64},{"id":"#4810","customer":"Radia Perlman","date":"2026-11-25","channel":"Web","status":"Paid","total":430}]'></pm-data-table>
  </pm-tab-panel>
  <pm-tab-panel><pm-empty-state icon="clock" heading="12 orders need action" heading-level="2" description="Pending orders appear here until they are paid or cancelled."></pm-empty-state></pm-tab-panel>
  <pm-tab-panel><pm-empty-state icon="check-circle" heading="Paid orders" heading-level="2" description="Filter the full list by status to see paid orders."></pm-empty-state></pm-tab-panel>
  <pm-tab-panel><pm-empty-state icon="rotate-ccw" heading="No refunds this week" heading-level="2" description="Refunded orders will be listed here."></pm-empty-state></pm-tab-panel>
</pm-tabs>`, { search: 'Search orders…' }),
};

export const inbox: Pattern = {
  id: 'inbox',
  title: 'Inbox',
  category: 'Application',
  app: true,
  description: 'Messages with unread counts, filters, swipe to archive or delete, pull to refresh on phones, and a reading pane on wide screens.',
  html: shell('inbox', `<div class="pm-cluster">
  <h1 class="pm-text-2xl pm-heading">Inbox</h1>
  <pm-badge tone="accent">4 unread</pm-badge>
  <span class="pm-spacer"></span>
  <pm-button size="sm" icon-start="edit">Compose</pm-button>
</div>
<pm-segmented label="Show" value="all" size="sm">
  <pm-segment value="all">All</pm-segment>
  <pm-segment value="unread">Unread</pm-segment>
  <pm-segment value="mentions">Mentions</pm-segment>
</pm-segmented>
<div class="pm-split" style="--pm-side: 22rem; --pm-split-min: 50%">
  <pm-pull-refresh style="block-size: min(70dvh, 36rem)" label="Checking for new mail…">
    <pm-list label="Messages" divided bordered>
      <pm-list-item heading="Grace Hopper" description="Compiler review moved to Thursday 3 pm" interactive selected>
        <pm-indicator slot="start" dot label="Unread"><pm-avatar name="Grace Hopper" size="sm"></pm-avatar></pm-indicator>
        <span slot="end" class="pm-text-xs pm-muted">9:41</span>
        <pm-button slot="swipe-start" size="sm" tone="success" icon-start="archive">Archive</pm-button>
        <pm-button slot="swipe-end" size="sm" tone="danger" icon-start="trash">Delete</pm-button>
      </pm-list-item>
      <pm-list-item heading="Alan Turing" description="Re: the test results look promising" interactive>
        <pm-indicator slot="start" dot label="Unread"><pm-avatar name="Alan Turing" size="sm"></pm-avatar></pm-indicator>
        <span slot="end" class="pm-text-xs pm-muted">8:12</span>
        <pm-button slot="swipe-start" size="sm" tone="success" icon-start="archive">Archive</pm-button>
        <pm-button slot="swipe-end" size="sm" tone="danger" icon-start="trash">Delete</pm-button>
      </pm-list-item>
      <pm-list-item heading="Katherine Johnson" description="Trajectory figures attached (3 files)" interactive>
        <pm-avatar slot="start" name="Katherine Johnson" size="sm"></pm-avatar>
        <span slot="end" class="pm-text-xs pm-muted">Mon</span>
        <pm-button slot="swipe-start" size="sm" tone="success" icon-start="archive">Archive</pm-button>
        <pm-button slot="swipe-end" size="sm" tone="danger" icon-start="trash">Delete</pm-button>
      </pm-list-item>
      <pm-list-item heading="Billing" description="Your invoice for November is ready" interactive>
        <pm-avatar slot="start" name="Billing" size="sm" tone="neutral"></pm-avatar>
        <span slot="end" class="pm-text-xs pm-muted">Sun</span>
        <pm-button slot="swipe-start" size="sm" tone="success" icon-start="archive">Archive</pm-button>
        <pm-button slot="swipe-end" size="sm" tone="danger" icon-start="trash">Delete</pm-button>
      </pm-list-item>
      <pm-list-item heading="Margaret Hamilton" description="Launch checklist, final version" interactive>
        <pm-avatar slot="start" name="Margaret Hamilton" size="sm"></pm-avatar>
        <span slot="end" class="pm-text-xs pm-muted">Sat</span>
        <pm-button slot="swipe-start" size="sm" tone="success" icon-start="archive">Archive</pm-button>
        <pm-button slot="swipe-end" size="sm" tone="danger" icon-start="trash">Delete</pm-button>
      </pm-list-item>
    </pm-list>
  </pm-pull-refresh>
  <pm-card>
    <div class="pm-cluster" slot="header">
      <pm-avatar name="Grace Hopper"></pm-avatar>
      <div class="pm-stack" style="--pm-gap: 0">
        <h2 class="pm-text-lg pm-heading">Compiler review moved to Thursday 3 pm</h2>
        <span class="pm-text-sm pm-muted">Grace Hopper · to Design team · 9:41</span>
      </div>
    </div>
    <div class="pm-prose" data-size="sm">
      <p>Hi all, the compiler review is now on Thursday at 3 pm in the main room. Please read the draft notes before then; the open questions are at the end.</p>
      <p>Bring anything that blocked you this sprint. We will keep it to 45 minutes.</p>
    </div>
    <div slot="footer" class="pm-cluster">
      <pm-button size="sm" icon-start="send">Reply</pm-button>
      <pm-button size="sm" variant="outline" tone="neutral" icon-start="share">Forward</pm-button>
      <span class="pm-spacer"></span>
      <pm-button size="sm" variant="ghost" tone="neutral" icon icon-start="archive" label="Archive"></pm-button>
    </div>
  </pm-card>
</div>`, { search: 'Search mail…' }),
};

export const board: Pattern = {
  id: 'board',
  title: 'Project board',
  category: 'Application',
  app: true,
  description: 'Kanban board with columns, drag-to-reorder cards, assignees, labels and due dates; columns scroll sideways on phones.',
  html: shell('projects', `<div class="pm-cluster">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-1)">
    <h1 class="pm-text-2xl pm-heading">Website relaunch</h1>
    <p class="pm-text-sm pm-muted">Sprint 14 · ends Friday</p>
  </div>
  <span class="pm-spacer"></span>
  <pm-avatar-group label="Team" max="3" size="sm">
    <pm-avatar name="Ada Lovelace"></pm-avatar>
    <pm-avatar name="Grace Hopper"></pm-avatar>
    <pm-avatar name="Alan Turing"></pm-avatar>
    <pm-avatar name="Katherine Johnson"></pm-avatar>
  </pm-avatar-group>
  <pm-segmented label="View" value="board" size="sm">
    <pm-segment value="list">List</pm-segment>
    <pm-segment value="board">Board</pm-segment>
    <pm-segment value="timeline">Timeline</pm-segment>
  </pm-segmented>
  <pm-button size="sm" icon-start="plus">Add task</pm-button>
</div>
<div class="pm-scroll-x" tabindex="0" role="region" aria-label="Board columns" style="--pm-col: min(85%, 19rem)">
  <section class="pm-stack" aria-label="To do" style="--pm-gap: var(--pm-space-3)">
    <div class="pm-cluster"><h2 class="pm-text-sm pm-weight-semibold">To do</h2><pm-badge tone="neutral">3</pm-badge></div>
    <pm-sortable label="To do tasks" class="pm-stack" style="--pm-gap: var(--pm-space-3)">
      <div data-value="hero"><pm-icon name="grip-vertical" data-handle></pm-icon><div class="pm-stack" style="--pm-gap: var(--pm-space-2); flex: 1"><p class="pm-weight-medium">Hero illustration</p><div class="pm-cluster"><pm-tag size="sm" tone="secondary">Design</pm-tag><span class="pm-spacer"></span><pm-avatar name="Grace Hopper" size="xs"></pm-avatar></div></div></div>
      <div data-value="pricing"><pm-icon name="grip-vertical" data-handle></pm-icon><div class="pm-stack" style="--pm-gap: var(--pm-space-2); flex: 1"><p class="pm-weight-medium">Pricing page copy</p><div class="pm-cluster"><pm-tag size="sm">Content</pm-tag><span class="pm-text-xs pm-muted">Due Wed</span><span class="pm-spacer"></span><pm-avatar name="Ada Lovelace" size="xs"></pm-avatar></div></div></div>
      <div data-value="og"><pm-icon name="grip-vertical" data-handle></pm-icon><div class="pm-stack" style="--pm-gap: var(--pm-space-2); flex: 1"><p class="pm-weight-medium">Social preview images</p><div class="pm-cluster"><pm-tag size="sm" tone="secondary">Design</pm-tag></div></div></div>
    </pm-sortable>
  </section>
  <section class="pm-stack" aria-label="In progress" style="--pm-gap: var(--pm-space-3)">
    <div class="pm-cluster"><h2 class="pm-text-sm pm-weight-semibold">In progress</h2><pm-badge tone="accent">2</pm-badge></div>
    <pm-sortable label="In progress tasks" class="pm-stack" style="--pm-gap: var(--pm-space-3)">
      <div data-value="nav"><pm-icon name="grip-vertical" data-handle></pm-icon><div class="pm-stack" style="--pm-gap: var(--pm-space-2); flex: 1"><p class="pm-weight-medium">Navigation and tab bar</p><pm-progress label="Subtasks" value="60" size="sm" show-value></pm-progress><div class="pm-cluster"><pm-tag size="sm" tone="info">Frontend</pm-tag><span class="pm-spacer"></span><pm-avatar name="Alan Turing" size="xs"></pm-avatar></div></div></div>
      <div data-value="search"><pm-icon name="grip-vertical" data-handle></pm-icon><div class="pm-stack" style="--pm-gap: var(--pm-space-2); flex: 1"><p class="pm-weight-medium">Server-side search</p><div class="pm-cluster"><pm-tag size="sm" tone="info">Frontend</pm-tag><pm-tag size="sm" tone="warning">Blocked</pm-tag></div></div></div>
    </pm-sortable>
  </section>
  <section class="pm-stack" aria-label="Review" style="--pm-gap: var(--pm-space-3)">
    <div class="pm-cluster"><h2 class="pm-text-sm pm-weight-semibold">Review</h2><pm-badge tone="warning">1</pm-badge></div>
    <pm-sortable label="Review tasks" class="pm-stack" style="--pm-gap: var(--pm-space-3)">
      <div data-value="a11y"><pm-icon name="grip-vertical" data-handle></pm-icon><div class="pm-stack" style="--pm-gap: var(--pm-space-2); flex: 1"><p class="pm-weight-medium">Accessibility audit</p><div class="pm-cluster"><pm-tag size="sm" tone="success">QA</pm-tag><span class="pm-text-xs pm-muted">Due today</span><span class="pm-spacer"></span><pm-avatar name="Katherine Johnson" size="xs"></pm-avatar></div></div></div>
    </pm-sortable>
  </section>
  <section class="pm-stack" aria-label="Done" style="--pm-gap: var(--pm-space-3)">
    <div class="pm-cluster"><h2 class="pm-text-sm pm-weight-semibold">Done</h2><pm-badge tone="success">2</pm-badge></div>
    <pm-sortable label="Done tasks" class="pm-stack" style="--pm-gap: var(--pm-space-3)">
      <div data-value="tokens"><pm-icon name="grip-vertical" data-handle></pm-icon><div class="pm-stack" style="--pm-gap: var(--pm-space-2); flex: 1"><p class="pm-weight-medium">Design tokens</p><div class="pm-cluster"><pm-tag size="sm" tone="secondary">Design</pm-tag></div></div></div>
      <div data-value="cdn"><pm-icon name="grip-vertical" data-handle></pm-icon><div class="pm-stack" style="--pm-gap: var(--pm-space-2); flex: 1"><p class="pm-weight-medium">CDN and caching</p><div class="pm-cluster"><pm-tag size="sm" tone="neutral">Infra</pm-tag></div></div></div>
    </pm-sortable>
  </section>
</div>`, { search: 'Search tasks…' }),
};

export const profile: Pattern = {
  id: 'profile',
  title: 'User profile',
  category: 'Application',
  app: true,
  description: 'Profile header with avatar, role and stats, tabs for activity, projects and team, and contact details.',
  html: shell('profile', `<pm-card surface="gradient">
  <div class="pm-cluster" style="--pm-gap: var(--pm-space-5)">
    <pm-avatar name="Ada Lovelace" size="xl" status="online"></pm-avatar>
    <div class="pm-stack" style="--pm-gap: var(--pm-space-1)">
      <h1 class="pm-text-2xl pm-heading">Ada Lovelace</h1>
      <p class="pm-muted">Lead engineer · Analytical Engines · London</p>
      <div class="pm-cluster"><pm-tag size="sm" icon-start="star">Admin</pm-tag><pm-tag size="sm" tone="success">Available</pm-tag></div>
    </div>
    <span class="pm-spacer"></span>
    <pm-button variant="outline" tone="neutral" icon-start="message-circle">Message</pm-button>
    <pm-button icon-start="edit" href="/settings">Edit profile</pm-button>
  </div>
</pm-card>
<div class="pm-grid" style="--pm-grid-min: 10rem">
  <pm-stat label="Projects" value="18" icon="folder"></pm-stat>
  <pm-stat label="Tasks done" value="342" delta="+28" trend="up" icon="check-circle"></pm-stat>
  <pm-stat label="Reviews" value="96" icon="eye"></pm-stat>
  <pm-stat label="Rating" value="4.9" icon="star"></pm-stat>
</div>
<div class="pm-split" data-side="end" style="--pm-side: 17rem">
  <pm-tabs label="Profile sections">
    <pm-tab>Activity</pm-tab>
    <pm-tab count="18">Projects</pm-tab>
    <pm-tab>Team</pm-tab>
    <pm-tab-panel>
      <pm-timeline label="Activity">
        <pm-timeline-item heading="Merged “Server-side search”" time="2 h ago" tone="success" icon="check">Combobox and data table now load from the API.</pm-timeline-item>
        <pm-timeline-item heading="Commented on “Tab bar”" time="Yesterday" icon="message-square">Counts should move onto the icon on phones.</pm-timeline-item>
        <pm-timeline-item heading="Created “Website relaunch”" time="Mon" icon="folder">Sprint 14 started with 8 tasks.</pm-timeline-item>
      </pm-timeline>
    </pm-tab-panel>
    <pm-tab-panel>
      <pm-list divided label="Projects">
        <pm-list-item icon-start="folder" heading="Website relaunch" description="8 tasks · due Friday" href="/projects"><pm-badge slot="end" tone="accent">Active</pm-badge></pm-list-item>
        <pm-list-item icon-start="folder" heading="Mobile app" description="21 tasks · next month" href="/projects"><pm-badge slot="end" tone="neutral">Planned</pm-badge></pm-list-item>
      </pm-list>
    </pm-tab-panel>
    <pm-tab-panel>
      <pm-list divided label="Team">
        <pm-list-item heading="Grace Hopper" description="Design"><pm-avatar slot="start" name="Grace Hopper" size="sm"></pm-avatar></pm-list-item>
        <pm-list-item heading="Alan Turing" description="Frontend"><pm-avatar slot="start" name="Alan Turing" size="sm"></pm-avatar></pm-list-item>
      </pm-list>
    </pm-tab-panel>
  </pm-tabs>
  <pm-card heading="About">
    <p class="pm-text-sm">Writes the first algorithms for new machines. Likes clear notes and long walks.</p>
    <pm-list label="Contact">
      <pm-list-item icon-start="mail" heading="ada@example.com"></pm-list-item>
      <pm-list-item icon-start="map-pin" heading="London, UK"></pm-list-item>
      <pm-list-item icon-start="clock" heading="9:41 local time"></pm-list-item>
    </pm-list>
  </pm-card>
</div>`),
};

export const settings: Pattern = {
  id: 'settings',
  title: 'Account settings',
  category: 'Application',
  app: true,
  description: 'Vertical settings sections: profile with photo upload, notifications, security with two-step sign-in, billing and a danger zone.',
  html: shell('settings', `<div class="pm-stack" style="--pm-gap: var(--pm-space-1)">
  <h1 class="pm-text-2xl pm-heading">Settings</h1>
  <p class="pm-text-sm pm-muted">Manage your profile, notifications, security and billing.</p>
</div>
<pm-tabs label="Settings" orientation="vertical">
  <pm-tab>Profile</pm-tab>
  <pm-tab>Notifications</pm-tab>
  <pm-tab>Security</pm-tab>
  <pm-tab count="1" count-label="{count} action needed">Billing</pm-tab>
  <pm-tab>Danger zone</pm-tab>
  <pm-tab-panel>
    <form class="pm-stack" method="post" action="/settings/profile" style="max-inline-size: 36rem">
      <div class="pm-cluster" style="--pm-gap: var(--pm-space-4)">
        <pm-avatar name="Ada Lovelace" size="lg"></pm-avatar>
        <pm-file-upload label="Photo" name="photo" accept="image/*" hint="Square, at least 256 × 256 px."></pm-file-upload>
      </div>
      <div class="pm-switcher" style="--pm-switch-at: 28rem">
        <pm-input label="Display name" name="name" value="Ada Lovelace" autocomplete="name" required></pm-input>
        <pm-input label="Username" name="username" value="ada" icon-start="user" autocomplete="username"></pm-input>
      </div>
      <pm-textarea label="Bio" name="bio" rows="3" maxlength="160" show-count hint="Shown on your public profile."></pm-textarea>
      <div class="pm-switcher" style="--pm-switch-at: 28rem">
        <pm-select label="Language" name="language" value="en"><option value="en">English</option><option value="fr">Français</option><option value="de">Deutsch</option><option value="hi">हिन्दी</option></pm-select>
        <pm-select label="Time zone" name="tz" value="Europe/London"><option value="Europe/London">London (GMT)</option><option value="America/New_York">New York (ET)</option><option value="Asia/Kolkata">India (IST)</option></pm-select>
      </div>
      <div class="pm-cluster"><pm-button type="submit">Save changes</pm-button><pm-button type="reset" variant="ghost" tone="neutral">Cancel</pm-button></div>
    </form>
  </pm-tab-panel>
  <pm-tab-panel>
    <div class="pm-stack" style="max-inline-size: 36rem">
      <pm-list divided bordered label="Email notifications">
        <pm-list-item heading="Mentions and replies" description="When someone mentions you or replies to you"><pm-switch slot="end" name="n-mentions" label="Mentions and replies" hide-label checked></pm-switch></pm-list-item>
        <pm-list-item heading="Weekly digest" description="A summary of your projects every Monday"><pm-switch slot="end" name="n-digest" label="Weekly digest" hide-label></pm-switch></pm-list-item>
        <pm-list-item heading="Product news" description="New features, about once a month"><pm-switch slot="end" name="n-news" label="Product news" hide-label></pm-switch></pm-list-item>
      </pm-list>
      <pm-radio-group label="Push notifications on your phone" name="push" value="mentions">
        <pm-radio value="all">Everything</pm-radio>
        <pm-radio value="mentions">Mentions and direct messages</pm-radio>
        <pm-radio value="none">Nothing</pm-radio>
      </pm-radio-group>
    </div>
  </pm-tab-panel>
  <pm-tab-panel>
    <div class="pm-stack" style="max-inline-size: 36rem">
      <pm-alert tone="success" icon="shield-check" heading="Two-step sign-in is on">Codes come from your authenticator app.</pm-alert>
      <pm-list divided bordered label="Sign-in methods">
        <pm-list-item icon-start="key" heading="Passkey" description="MacBook Pro · added 12 Oct"><pm-button slot="end" size="sm" variant="ghost" tone="neutral">Remove</pm-button></pm-list-item>
        <pm-list-item icon-start="lock" heading="Password" description="Changed 3 months ago"><pm-button slot="end" size="sm" variant="ghost" tone="neutral">Change</pm-button></pm-list-item>
      </pm-list>
      <pm-button variant="outline" tone="neutral" icon-start="plus">Add a passkey</pm-button>
    </div>
  </pm-tab-panel>
  <pm-tab-panel>
    <div class="pm-stack" style="max-inline-size: 36rem">
      <pm-alert tone="warning" heading="Your card expires this month">Update it to keep the Business plan after 31 December.</pm-alert>
      <pm-card heading="Business plan" description="$24 per seat per month, billed yearly">
        <pm-progress label="Seats used" value="8" max="10" show-value></pm-progress>
        <div slot="footer" class="pm-cluster"><pm-button size="sm" href="/pricing">Change plan</pm-button><pm-button size="sm" variant="outline" tone="neutral" icon-start="credit-card">Update card</pm-button></div>
      </pm-card>
    </div>
  </pm-tab-panel>
  <pm-tab-panel>
    <pm-card tone="danger" heading="Delete workspace" description="This removes all projects, files and members. It cannot be undone." style="max-inline-size: 36rem">
      <pm-button slot="footer" tone="danger" variant="outline" icon-start="trash">Delete workspace</pm-button>
    </pm-card>
  </pm-tab-panel>
</pm-tabs>`),
};
