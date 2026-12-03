/** Templates built on the data, chat, form and page-helper components. */
import { shell } from './shell';
import type { Pattern } from './types';

export const analytics: Pattern = {
  id: 'analytics',
  title: 'Traffic analytics',
  category: 'Application',
  app: true,
  description: 'Visitors as line, bar and donut charts, KPI cards with sparklines, and a top pages table.',
  html: shell('analytics', `<div class="pm-cluster">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-1)">
    <h1 class="pm-text-2xl pm-heading">Traffic</h1>
    <p class="pm-text-sm pm-muted">Visits to your site in the last 7 days.</p>
  </div>
  <span class="pm-spacer"></span>
  <pm-segmented label="Period" value="7d" size="sm">
    <pm-segment value="24h">24 hours</pm-segment>
    <pm-segment value="7d">7 days</pm-segment>
    <pm-segment value="30d">30 days</pm-segment>
  </pm-segmented>
</div>
<div class="pm-grid" style="--pm-grid-min: 12rem">
  <pm-card size="sm"><pm-stat label="Visitors" value="24,812" delta="+9.2%" trend="up" icon="users"><pm-sparkline values="31,34,33,38,36,41,44" label="Visitors, last 7 days" tone="success"></pm-sparkline></pm-stat></pm-card>
  <pm-card size="sm"><pm-stat label="Sign-ups" value="1,046" delta="+4.1%" trend="up" icon="user-plus"><pm-sparkline values="12,14,13,13,15,16,17" label="Sign-ups, last 7 days" tone="success"></pm-sparkline></pm-stat></pm-card>
  <pm-card size="sm"><pm-stat label="Bounce rate" value="38.4%" delta="-2.3 pt" trend="down" inverse icon="trending-down"><pm-sparkline values="44,43,41,42,40,39,38" label="Bounce rate, last 7 days" tone="success"></pm-sparkline></pm-stat></pm-card>
  <pm-card size="sm"><pm-stat label="Avg. visit" value="3m 12s" delta="-0.8%" trend="down" icon="clock"><pm-sparkline values="20,21,19,20,19,19,18" label="Average visit, last 7 days" tone="danger"></pm-sparkline></pm-stat></pm-card>
</div>
<div class="pm-split" data-side="end" style="--pm-side: 19rem; --pm-split-align: stretch">
  <pm-card heading="New and returning visitors" description="Per day, this week">
    <pm-chart type="line" label="New and returning visitors per day" labels="Mon,Tue,Wed,Thu,Fri,Sat,Sun"
      series='[{"name":"New visitors","values":[3100,3400,3300,3800,3600,4100,4400]},{"name":"Returning","values":[1900,2100,2050,2300,2250,2400,2700]}]'></pm-chart>
  </pm-card>
  <pm-card heading="Where visits come from">
    <pm-chart type="donut" label="Visits by source" labels="Search,Direct,Social,Referral" values="46,28,16,10" value-suffix="%"></pm-chart>
  </pm-card>
</div>
<div class="pm-split" data-side="end" style="--pm-side: 19rem">
  <pm-card heading="Top pages">
    <pm-table label="Top pages by views" striped
      columns='[{"key":"page","label":"Page"},{"key":"views","label":"Views","type":"number","align":"end"},{"key":"time","label":"Avg. time","align":"end"}]'
      rows='[{"page":"/pricing","views":8421,"time":"2m 40s"},{"page":"/docs/getting-started","views":6130,"time":"4m 05s"},{"page":"/","views":5902,"time":"1m 12s"},{"page":"/blog/one-seed","views":2377,"time":"5m 31s"}]'></pm-table>
  </pm-card>
  <pm-card heading="Visits by device">
    <pm-chart type="bar" label="Visits by device" labels="Phone,Desktop,Tablet" values="13800,9400,1612" height="200"></pm-chart>
  </pm-card>
</div>`, { search: 'Search pages…' }),
};

export const customer: Pattern = {
  id: 'customer',
  title: 'Customer detail',
  category: 'Application',
  app: true,
  description: 'One customer record: contact details, subscription and usage, recent orders, notes and an activity timeline.',
  html: shell('customers', `<pm-breadcrumb label="Breadcrumb">
  <pm-breadcrumb-item href="/orders">Customers</pm-breadcrumb-item>
  <pm-breadcrumb-item current>Grace Hopper</pm-breadcrumb-item>
</pm-breadcrumb>
<div class="pm-cluster">
  <pm-avatar name="Grace Hopper" size="lg"></pm-avatar>
  <div class="pm-stack" style="--pm-gap: var(--pm-space-1)">
    <h1 class="pm-text-2xl pm-heading">Grace Hopper</h1>
    <p class="pm-text-sm pm-muted">Customer since March 2024 <pm-badge tone="success">Active</pm-badge></p>
  </div>
  <span class="pm-spacer"></span>
  <pm-button size="sm" variant="outline" tone="neutral" icon-start="mail">Email</pm-button>
  <pm-button size="sm" icon-start="plus">New order</pm-button>
</div>
<div class="pm-split" style="--pm-side: 20rem">
  <div class="pm-stack">
    <pm-card heading="Details">
      <pm-description-list layout="vertical" label="Customer details">
        <pm-description-item label="Email">grace@example.com</pm-description-item>
        <pm-description-item label="Phone">+1 555 010 2030</pm-description-item>
        <pm-description-item label="Company">Compiler Works Ltd</pm-description-item>
        <pm-description-item label="Address">12 Harbour Street, Arlington</pm-description-item>
      </pm-description-list>
    </pm-card>
    <pm-card heading="Plan and usage">
      <div class="pm-stack">
        <pm-description-list label="Subscription">
          <pm-description-item label="Plan">Business, yearly</pm-description-item>
          <pm-description-item label="Renews">1 March 2027</pm-description-item>
        </pm-description-list>
        <pm-meter label="Seats" value="17" max="20" low="14" high="18" optimum="5" value-text="17 of 20 used"></pm-meter>
        <pm-meter label="Storage" value="41" max="100" low="60" high="85" optimum="20" value-text="41 GB of 100 GB"></pm-meter>
      </div>
    </pm-card>
  </div>
  <div class="pm-stack">
    <div class="pm-grid" style="--pm-grid-min: 9rem">
      <pm-card size="sm"><pm-stat size="sm" label="Lifetime value" value="$18,420"></pm-stat></pm-card>
      <pm-card size="sm"><pm-stat size="sm" label="Orders" value="46"></pm-stat></pm-card>
      <pm-card size="sm"><pm-stat size="sm" label="Open tickets" value="1"></pm-stat></pm-card>
    </div>
    <pm-card heading="Recent orders">
      <pm-table label="Recent orders"
        columns='[{"key":"id","label":"Order"},{"key":"date","label":"Date"},{"key":"status","label":"Status"},{"key":"total","label":"Total","type":"currency","align":"end"}]'
        rows='[{"id":"#1042","date":"12 Nov","status":"Shipped","total":428},{"id":"#1017","date":"28 Oct","status":"Delivered","total":1290},{"id":"#0988","date":"3 Oct","status":"Delivered","total":76}]'></pm-table>
      <pm-button slot="footer" variant="link" size="sm" href="/orders" icon-end="arrow-right">All orders</pm-button>
    </pm-card>
    <pm-card heading="Activity">
      <pm-timeline label="Customer activity">
        <pm-timeline-item heading="Order #1042 shipped" time="12 Nov, 14:20" icon="box" tone="success">Tracking number sent by email.</pm-timeline-item>
        <pm-timeline-item heading="Asked about invoices" time="9 Nov, 09:41" icon="message-circle">Wanted invoices sent to the finance team as well.</pm-timeline-item>
        <pm-timeline-item heading="Upgraded to Business" time="1 Mar, 11:02" icon="trending-up" tone="accent">From Team, yearly billing.</pm-timeline-item>
      </pm-timeline>
    </pm-card>
  </div>
</div>`, { search: 'Search customers…' }),
};

export const billing: Pattern = {
  id: 'billing',
  title: 'Billing and invoices',
  category: 'Application',
  app: true,
  description: 'Current plan with usage meters, payment method, billing details and a list of past invoices to download.',
  html: shell('billing', `<pm-banner tone="warning" icon="alert-triangle">Your card ending 4242 expires next month. <a href="/billing">Update payment method</a></pm-banner>
<div class="pm-stack" style="--pm-gap: var(--pm-space-1)">
  <h1 class="pm-text-2xl pm-heading">Billing</h1>
  <p class="pm-text-sm pm-muted">Manage your plan, payment method and invoices.</p>
</div>
<div class="pm-grid" style="--pm-grid-min: 18rem">
  <pm-card heading="Business plan" description="$240 per month, billed yearly">
    <div class="pm-stack">
      <pm-meter label="Seats" value="17" max="20" low="14" high="18" optimum="5" value-text="17 of 20"></pm-meter>
      <pm-meter label="Projects" value="34" max="100" value-text="34 of 100"></pm-meter>
      <pm-meter label="API calls this month" value="912000" max="1000000" low="600000" high="900000" optimum="100000" value-text="912K of 1M"></pm-meter>
    </div>
    <pm-button slot="footer" size="sm" href="/pricing">Change plan</pm-button>
    <pm-button slot="footer" size="sm" variant="ghost" tone="danger">Cancel plan</pm-button>
  </pm-card>
  <pm-card heading="Payment and details">
    <pm-description-list divided label="Billing details">
      <pm-description-item label="Card">Visa ending 4242 <pm-badge tone="warning">Expires 01/27</pm-badge></pm-description-item>
      <pm-description-item label="Billing email">finance@example.com</pm-description-item>
      <pm-description-item label="Company">Compiler Works Ltd</pm-description-item>
      <pm-description-item label="Tax ID">GB 123 4567 89</pm-description-item>
      <pm-description-item label="Next invoice">1 December 2026, $240.00</pm-description-item>
    </pm-description-list>
    <pm-button slot="footer" size="sm" variant="outline" tone="neutral" icon-start="credit-card">Update card</pm-button>
    <pm-button slot="footer" size="sm" variant="outline" tone="neutral" icon-start="edit">Edit details</pm-button>
  </pm-card>
</div>
<pm-card heading="Invoices">
  <pm-table label="Invoices" striped
    columns='[{"key":"id","label":"Invoice"},{"key":"date","label":"Date"},{"key":"status","label":"Status"},{"key":"amount","label":"Amount","type":"currency","align":"end"}]'
    rows='[{"id":"INV-2026-11","date":"1 Nov 2026","status":"Paid","amount":240},{"id":"INV-2026-10","date":"1 Oct 2026","status":"Paid","amount":240},{"id":"INV-2026-09","date":"1 Sep 2026","status":"Paid","amount":240},{"id":"INV-2026-08","date":"1 Aug 2026","status":"Refunded","amount":240}]'></pm-table>
  <pm-button slot="footer" size="sm" variant="outline" tone="neutral" icon-start="download">Download all</pm-button>
</pm-card>`),
};

export const team: Pattern = {
  id: 'team',
  title: 'Team and roles',
  category: 'Application',
  app: true,
  description: 'Members with roles and status, an invite form with validation and role cards, and pending invitations.',
  html: shell('team', `<div class="pm-cluster">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-1)">
    <h1 class="pm-text-2xl pm-heading">Team</h1>
    <p class="pm-text-sm pm-muted">17 of 20 seats used.</p>
  </div>
  <span class="pm-spacer"></span>
  <pm-button size="sm" icon-start="user-plus" commandfor="invite" command="--open">Invite people</pm-button>
</div>
<pm-card heading="Members">
  <pm-list label="Team members" divided>
    <pm-list-item heading="Ada Lovelace" description="ada@example.com"><pm-avatar slot="start" name="Ada Lovelace" size="sm" status="online"></pm-avatar><pm-badge slot="end" tone="accent">Owner</pm-badge></pm-list-item>
    <pm-list-item heading="Grace Hopper" description="grace@example.com"><pm-avatar slot="start" name="Grace Hopper" size="sm" status="online"></pm-avatar><pm-badge slot="end" tone="neutral">Admin</pm-badge></pm-list-item>
    <pm-list-item heading="Alan Turing" description="alan@example.com"><pm-avatar slot="start" name="Alan Turing" size="sm"></pm-avatar><pm-badge slot="end" tone="neutral">Editor</pm-badge></pm-list-item>
    <pm-list-item heading="Katherine Johnson" description="katherine@example.com"><pm-avatar slot="start" name="Katherine Johnson" size="sm"></pm-avatar><pm-badge slot="end" tone="neutral">Viewer</pm-badge></pm-list-item>
  </pm-list>
</pm-card>
<pm-card heading="Pending invitations">
  <pm-list label="Pending invitations" divided>
    <pm-list-item heading="hedy@example.com" description="Invited 2 days ago as Editor"><pm-icon slot="start" name="mail"></pm-icon><pm-button slot="end" size="sm" variant="ghost">Resend</pm-button></pm-list-item>
    <pm-list-item heading="linus@example.com" description="Invited 5 days ago as Viewer"><pm-icon slot="start" name="mail"></pm-icon><pm-button slot="end" size="sm" variant="ghost">Resend</pm-button></pm-list-item>
  </pm-list>
</pm-card>
<pm-dialog id="invite" heading="Invite people" description="They get an email with a link to join.">
  <pm-form>
    <form class="pm-stack">
      <pm-input label="Email address" name="email" type="email" required autocomplete="off" placeholder="name@company.com"></pm-input>
      <pm-radio-group label="Role" name="role" value="editor" variant="card" required>
        <pm-radio value="admin" description="Manage members and billing">Admin</pm-radio>
        <pm-radio value="editor" description="Create and edit projects">Editor</pm-radio>
        <pm-radio value="viewer" description="Read and comment only">Viewer</pm-radio>
      </pm-radio-group>
      <pm-textarea label="Message (optional)" name="message" rows="2"></pm-textarea>
      <div class="pm-cluster" style="justify-content: flex-end">
        <pm-button type="button" variant="outline" tone="neutral" commandfor="invite" command="--close">Cancel</pm-button>
        <pm-button type="submit" icon-start="send">Send invite</pm-button>
      </div>
    </form>
  </pm-form>
</pm-dialog>`),
};

export const chat: Pattern = {
  id: 'chat',
  title: 'Team chat',
  category: 'Application',
  app: true,
  description: 'Conversation list beside a message thread with avatars, delivery status, a typing indicator and a composer.',
  html: shell('chat', `<h1 class="pm-visually-hidden">Messages</h1>
<div class="pm-split" style="--pm-side: 18rem; --pm-split-min: 55%; --pm-split-align: stretch">
  <pm-card size="sm" heading="Messages">
    <pm-list label="Conversations" divided>
      <pm-list-item heading="Grace Hopper" description="Great, thank you." interactive selected><pm-avatar slot="start" name="Grace Hopper" size="sm" status="online"></pm-avatar><span slot="end" class="pm-text-xs pm-muted">09:43</span></pm-list-item>
      <pm-list-item heading="Design team" description="Alan: new icons are in" interactive><pm-indicator slot="start" count="3" label="{count} unread"><pm-avatar name="Design team" size="sm"></pm-avatar></pm-indicator><span slot="end" class="pm-text-xs pm-muted">08:12</span></pm-list-item>
      <pm-list-item heading="Katherine Johnson" description="Numbers attached" interactive><pm-avatar slot="start" name="Katherine Johnson" size="sm"></pm-avatar><span slot="end" class="pm-text-xs pm-muted">Mon</span></pm-list-item>
    </pm-list>
  </pm-card>
  <pm-card size="sm">
    <div class="pm-stack" style="--pm-gap: var(--pm-space-3)">
      <div class="pm-cluster">
        <pm-avatar name="Grace Hopper" size="sm" status="online"></pm-avatar>
        <div class="pm-stack" style="--pm-gap: 0"><span class="pm-weight-semibold">Grace Hopper</span><span class="pm-text-xs pm-muted">Online</span></div>
        <span class="pm-spacer"></span>
        <pm-button variant="ghost" tone="neutral" icon icon-start="phone" label="Call Grace"></pm-button>
        <pm-button variant="ghost" tone="neutral" icon icon-start="more-horizontal" label="More"></pm-button>
      </div>
      <pm-chat label="Conversation with Grace Hopper" style="block-size: min(55dvh, 26rem)">
        <span class="pm-chat-day">Today</span>
        <pm-chat-message name="Grace" time="09:41"><pm-avatar slot="avatar" name="Grace Hopper" size="sm"></pm-avatar>Morning! Is the March invoice ready to send?</pm-chat-message>
        <pm-chat-message from="me" time="09:42" status="Read">Almost. I am adding the last two line items now.</pm-chat-message>
        <pm-chat-message name="Grace" time="09:43"><pm-avatar slot="avatar" name="Grace Hopper" size="sm"></pm-avatar>Great, thank you. Could you copy finance as well?</pm-chat-message>
        <pm-chat-message from="me" time="09:44" status="Delivered">Will do. Sending in ten minutes.</pm-chat-message>
        <pm-chat-message name="Grace" typing><pm-avatar slot="avatar" name="Grace Hopper" size="sm"></pm-avatar></pm-chat-message>
      </pm-chat>
      <pm-composer label="Message Grace" placeholder="Write a message">
        <pm-button slot="start" variant="ghost" tone="neutral" size="sm" icon icon-start="paperclip" label="Attach a file"></pm-button>
      </pm-composer>
    </div>
  </pm-card>
</div>`, { search: 'Search messages…' }),
};

export const assistant: Pattern = {
  id: 'assistant',
  title: 'AI assistant',
  category: 'Application',
  app: true,
  description: 'An AI chat screen: suggested prompts, a streaming answer with copy and feedback actions, and a composer with a stop button.',
  html: shell('assistant', `<div class="pm-stack" style="max-inline-size: 46rem; margin-inline: auto; inline-size: 100%">
  <div class="pm-cluster">
    <h1 class="pm-text-xl pm-heading">Assistant</h1>
    <pm-badge tone="accent">Beta</pm-badge>
    <span class="pm-spacer"></span>
    <pm-button size="sm" variant="outline" tone="neutral" icon-start="plus">New chat</pm-button>
  </div>
  <pm-chat label="Conversation with the assistant" style="block-size: min(58dvh, 30rem)">
    <pm-chat-message from="me">Summarise last week's sales and tell me what changed.</pm-chat-message>
    <pm-chat-message name="Assistant" variant="plain">
      <pm-avatar slot="avatar" name="AI" size="sm"></pm-avatar>
      <div class="pm-prose" data-size="sm" data-measure="none">
        <p>Sales were <strong>$48,210</strong> last week, up 12% on the week before.</p>
        <ul>
          <li>Orders rose from 1,188 to 1,284, mostly from search traffic.</li>
          <li>The Business plan made up 61% of revenue.</li>
          <li>Refunds were slightly higher at 1.8%.</li>
        </ul>
      </div>
      <pm-copy-button slot="actions" size="sm" variant="ghost" value="Sales were $48,210 last week, up 12% on the week before."></pm-copy-button>
      <pm-button slot="actions" size="sm" variant="ghost" tone="neutral" icon icon-start="thumbs-up" label="Good answer"></pm-button>
      <pm-button slot="actions" size="sm" variant="ghost" tone="neutral" icon icon-start="refresh" label="Try again"></pm-button>
    </pm-chat-message>
    <pm-chat-message from="me">Which countries drove the growth?</pm-chat-message>
    <pm-chat-message name="Assistant" variant="plain" streaming>
      <pm-avatar slot="avatar" name="AI" size="sm"></pm-avatar>
      Most of the growth came from Germany and Brazil. Germany added
    </pm-chat-message>
  </pm-chat>
  <pm-composer label="Ask the assistant" placeholder="Ask about your data" busy>
    <div slot="top" class="pm-cluster">
      <pm-button size="xs" variant="soft" tone="neutral">Compare with last month</pm-button>
      <pm-button size="xs" variant="soft" tone="neutral">Show top products</pm-button>
      <pm-button size="xs" variant="soft" tone="neutral">Draft a summary email</pm-button>
    </div>
  </pm-composer>
  <p class="pm-caption pm-text-center">Answers can be wrong. Check important numbers against your reports.</p>
</div>`),
};

export const notifications: Pattern = {
  id: 'notifications',
  title: 'Notifications',
  category: 'Application',
  app: true,
  description: 'A notification centre grouped by day with unread markers, filters, mark-all-read and per-topic settings.',
  html: shell('notifications', `<div class="pm-cluster">
  <h1 class="pm-text-2xl pm-heading">Notifications</h1>
  <pm-badge tone="accent">3 new</pm-badge>
  <span class="pm-spacer"></span>
  <pm-button size="sm" variant="outline" tone="neutral" icon-start="check">Mark all read</pm-button>
</div>
<pm-segmented label="Show" value="all" size="sm">
  <pm-segment value="all">All</pm-segment>
  <pm-segment value="unread">Unread</pm-segment>
  <pm-segment value="mentions">Mentions</pm-segment>
</pm-segmented>
<div class="pm-split" data-side="end" style="--pm-side: 19rem">
  <div class="pm-stack">
    <h2 class="pm-eyebrow">Today</h2>
    <pm-list label="Today" divided bordered>
      <pm-list-item heading="Grace mentioned you in Roadmap" description="Can you confirm the launch date?" href="/inbox"><pm-indicator slot="start" dot label="Unread"><pm-avatar name="Grace Hopper" size="sm"></pm-avatar></pm-indicator><span slot="end" class="pm-text-xs pm-muted">9:41</span></pm-list-item>
      <pm-list-item heading="Payment received" description="Invoice INV-2026-11, $240.00" href="/billing"><pm-indicator slot="start" dot label="Unread"><pm-icon name="credit-card"></pm-icon></pm-indicator><span slot="end" class="pm-text-xs pm-muted">8:02</span></pm-list-item>
      <pm-list-item heading="Export finished" description="orders-november.csv is ready to download" href="/orders"><pm-indicator slot="start" dot label="Unread"><pm-icon name="download"></pm-icon></pm-indicator><span slot="end" class="pm-text-xs pm-muted">7:30</span></pm-list-item>
    </pm-list>
    <h2 class="pm-eyebrow">Earlier</h2>
    <pm-list label="Earlier" divided bordered>
      <pm-list-item heading="Alan joined the team" description="Added as Editor by Ada" href="/team"><pm-avatar slot="start" name="Alan Turing" size="sm"></pm-avatar><span slot="end" class="pm-text-xs pm-muted">Mon</span></pm-list-item>
      <pm-list-item heading="New sign-in from Chrome on Windows" description="Lisbon, Portugal. Was this you?" href="/settings"><pm-icon slot="start" name="shield"></pm-icon><span slot="end" class="pm-text-xs pm-muted">Sun</span></pm-list-item>
    </pm-list>
  </div>
  <pm-card heading="Notify me about">
    <pm-checkbox-group label="Topics" hide-label name="topics" value="mentions,billing,security">
      <pm-choice value="mentions">Mentions and replies</pm-choice>
      <pm-choice value="billing">Billing and invoices</pm-choice>
      <pm-choice value="security">Security alerts</pm-choice>
      <pm-choice value="product">Product news</pm-choice>
    </pm-checkbox-group>
    <pm-button slot="footer" size="sm">Save</pm-button>
  </pm-card>
</div>`),
};

export const cart: Pattern = {
  id: 'cart',
  title: 'Shopping cart',
  category: 'Commerce',
  description: 'Cart lines with quantity steppers, a promo code, delivery choice cards and an order summary that stays in view.',
  html: `<main class="pm-container pm-stack" style="--pm-gap: var(--pm-space-6); padding-block: var(--pm-space-8)">
  <div class="pm-cluster">
    <h1 class="pm-text-3xl pm-heading">Your cart</h1>
    <pm-badge tone="neutral">3 items</pm-badge>
  </div>
  <div class="pm-split" data-side="end" style="--pm-side: 21rem">
    <div class="pm-stack">
      <pm-card>
        <pm-list label="Cart items" divided>
          <pm-list-item heading="Linen overshirt" description="Sand, size M">
            <pm-image slot="start" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 4 4'%3E%3Crect width='4' height='4' fill='%23d9c7a8'/%3E%3C/svg%3E" alt="" ratio="1/1" style="inline-size: 4rem"></pm-image>
            <div slot="end" class="pm-cluster"><pm-number-input label="Quantity of linen overshirt" hide-label value="1" min="1" max="9" size="sm" style="inline-size: 7rem"></pm-number-input><span class="pm-weight-semibold pm-tabular">$89.00</span></div>
          </pm-list-item>
          <pm-list-item heading="Canvas tote" description="Black">
            <pm-image slot="start" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 4 4'%3E%3Crect width='4' height='4' fill='%232b2b33'/%3E%3C/svg%3E" alt="" ratio="1/1" style="inline-size: 4rem"></pm-image>
            <div slot="end" class="pm-cluster"><pm-number-input label="Quantity of canvas tote" hide-label value="2" min="1" max="9" size="sm" style="inline-size: 7rem"></pm-number-input><span class="pm-weight-semibold pm-tabular">$48.00</span></div>
          </pm-list-item>
        </pm-list>
      </pm-card>
      <pm-radio-group label="Delivery" name="delivery" value="standard" variant="card">
        <pm-radio value="standard" description="3 to 5 working days, free">Standard</pm-radio>
        <pm-radio value="express" description="Next working day, $9.00">Express</pm-radio>
        <pm-radio value="pickup" description="Ready in 2 hours, free">Collect in store</pm-radio>
      </pm-radio-group>
    </div>
    <pm-card heading="Order summary">
      <div class="pm-stack">
        <pm-description-list label="Order summary">
          <pm-description-item label="Subtotal">$137.00</pm-description-item>
          <pm-description-item label="Delivery">Free</pm-description-item>
          <pm-description-item label="Tax">$11.30</pm-description-item>
        </pm-description-list>
        <pm-divider></pm-divider>
        <div class="pm-cluster pm-weight-bold pm-text-lg"><span>Total</span><span class="pm-spacer"></span><span class="pm-tabular">$148.30</span></div>
        <form class="pm-cluster" style="flex-wrap: nowrap; align-items: end">
          <pm-input label="Promo code" name="promo" size="sm" style="flex: 1"></pm-input>
          <pm-button type="submit" size="sm" variant="outline" tone="neutral">Apply</pm-button>
        </form>
      </div>
      <pm-button slot="footer" href="/checkout" icon-end="arrow-right" style="flex: 1">Checkout</pm-button>
    </pm-card>
  </div>
</main>`,
};

export const help: Pattern = {
  id: 'help',
  title: 'Help centre',
  category: 'Marketing',
  description: 'Help centre home with search, topic cards, frequently asked questions as disclosures and a contact call to action.',
  html: `<main class="pm-container pm-stack" style="--pm-gap: var(--pm-space-12); padding-block: var(--pm-space-12)">
  <section class="pm-stack" style="align-items: center; text-align: center; --pm-gap: var(--pm-space-4)">
    <span class="pm-eyebrow">Help centre</span>
    <h1 class="pm-text-4xl pm-heading">How can we help?</h1>
    <form class="pm-cluster" role="search" method="get" action="/search" style="justify-content: center; inline-size: min(100%, 32rem)">
      <pm-input type="search" name="q" label="Search help articles" hide-label placeholder="Search articles…" icon-start="search" size="lg" style="flex: 1"></pm-input>
      <pm-button type="submit" size="lg">Search</pm-button>
    </form>
  </section>
  <section class="pm-stack" aria-labelledby="topics-title">
    <h2 id="topics-title" class="pm-text-xl pm-heading">Browse by topic</h2>
    <div class="pm-grid" style="--pm-grid-min: 15rem">
      <pm-card size="sm" heading="Getting started" description="Set up your account and invite your team."><pm-icon name="zap" style="font-size: 1.5rem; color: var(--pm-color-accent-text)"></pm-icon><pm-button slot="footer" variant="link" size="sm" href="/help" icon-end="arrow-right">Getting started articles</pm-button></pm-card>
      <pm-card size="sm" heading="Billing" description="Plans, invoices, refunds and tax."><pm-icon name="credit-card" style="font-size: 1.5rem; color: var(--pm-color-accent-text)"></pm-icon><pm-button slot="footer" variant="link" size="sm" href="/billing" icon-end="arrow-right">Billing articles</pm-button></pm-card>
      <pm-card size="sm" heading="Account and security" description="Passwords, two-step sign-in and sessions."><pm-icon name="shield" style="font-size: 1.5rem; color: var(--pm-color-accent-text)"></pm-icon><pm-button slot="footer" variant="link" size="sm" href="/settings" icon-end="arrow-right">Account and security articles</pm-button></pm-card>
      <pm-card size="sm" heading="Integrations" description="Connect the tools you already use."><pm-icon name="link" style="font-size: 1.5rem; color: var(--pm-color-accent-text)"></pm-icon><pm-button slot="footer" variant="link" size="sm" href="/help" icon-end="arrow-right">Integrations articles</pm-button></pm-card>
    </div>
  </section>
  <section class="pm-stack" aria-labelledby="faq-title" style="max-inline-size: 46rem; margin-inline: auto; inline-size: 100%">
    <h2 id="faq-title" class="pm-text-xl pm-heading">Frequently asked questions</h2>
    <details class="pm-details" open><summary>How do I change my plan?</summary><p>Go to Billing, choose Change plan and pick a new one. Upgrades start straight away; downgrades start at the next renewal.</p></details>
    <details class="pm-details"><summary>Can I get a refund?</summary><p>Yes, within 30 days of a payment. Open the invoice in Billing and choose Request refund.</p></details>
    <details class="pm-details"><summary>How do I add or remove team members?</summary><p>Owners and admins can invite people and change roles on the Team page.</p></details>
    <details class="pm-details"><summary>Where is my data stored?</summary><p>In the region you chose when creating the workspace. You can see it under Settings.</p></details>
  </section>
  <pm-card surface="gradient" style="text-align: center">
    <div class="pm-stack" style="align-items: center">
      <h2 class="pm-text-xl pm-heading">Still need help?</h2>
      <p class="pm-muted">Our team replies within one working day.</p>
      <pm-button href="/contact" icon-start="mail">Contact support</pm-button>
    </div>
  </pm-card>
</main>`,
};

export const contact: Pattern = {
  id: 'contact',
  title: 'Contact form',
  category: 'Marketing',
  description: 'A contact page with a validated form (error summary, topic cards, masked phone field) beside other ways to reach the team.',
  html: `<main class="pm-container pm-stack" style="--pm-gap: var(--pm-space-8); padding-block: var(--pm-space-12)">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="pm-eyebrow">Contact</span>
    <h1 class="pm-text-4xl pm-heading">Talk to us</h1>
    <p class="pm-lead">Tell us what you need and the right person will reply within one working day.</p>
  </div>
  <div class="pm-split" data-side="end" style="--pm-side: 19rem">
    <pm-card>
      <pm-form>
        <form class="pm-stack">
          <div class="pm-grid" style="--pm-grid-min: 14rem">
            <pm-input label="Full name" name="name" autocomplete="name" required></pm-input>
            <pm-input label="Work email" name="email" type="email" autocomplete="email" required></pm-input>
          </div>
          <pm-input label="Phone (optional)" name="phone" type="tel" autocomplete="tel" mask="(999) 999-9999" inputmode="numeric" placeholder="(555) 010-2030"></pm-input>
          <pm-radio-group label="What is this about?" name="topic" value="sales" variant="card" required>
            <pm-radio value="sales" description="Plans, pricing, demos">Sales</pm-radio>
            <pm-radio value="support" description="Help with your account">Support</pm-radio>
            <pm-radio value="other" description="Press, partnerships">Something else</pm-radio>
          </pm-radio-group>
          <pm-textarea label="Message" name="message" rows="5" required maxlength="2000" show-count></pm-textarea>
          <pm-checkbox name="consent" required>I agree to be contacted about this request</pm-checkbox>
          <pm-button type="submit" icon-start="send">Send message</pm-button>
        </form>
      </pm-form>
    </pm-card>
    <div class="pm-stack">
      <pm-card size="sm" heading="Other ways to reach us">
        <pm-description-list layout="vertical" label="Contact details">
          <pm-description-item label="Email"><a href="mailto:hello@example.com">hello@example.com</a></pm-description-item>
          <pm-description-item label="Phone"><a href="tel:+15550102030">+1 555 010 2030</a></pm-description-item>
          <pm-description-item label="Hours">Monday to Friday, 9:00 to 18:00 UTC</pm-description-item>
        </pm-description-list>
      </pm-card>
      <pm-card size="sm" heading="Looking for answers?" description="Most questions are covered in the help centre.">
        <pm-button slot="footer" size="sm" variant="outline" tone="neutral" href="/help" icon-end="arrow-right">Help centre</pm-button>
      </pm-card>
    </div>
  </div>
</main>`,
};

export const comingSoon: Pattern = {
  id: 'coming-soon',
  title: 'Coming soon',
  category: 'Marketing',
  description: 'A launch page with a live countdown, an email sign-up with validation and a short list of what is coming.',
  html: `<main class="pm-container pm-stack" style="--pm-gap: var(--pm-space-10); padding-block: var(--pm-space-16); align-items: center; text-align: center; min-block-size: 100dvh; justify-content: center">
  <div class="pm-stack" style="align-items: center; --pm-gap: var(--pm-space-4)">
    <pm-badge tone="accent" size="lg">Launching soon</pm-badge>
    <h1 class="pm-display">Something <span class="pm-gradient-text">new</span> is on the way</h1>
    <p class="pm-lead" style="max-inline-size: 34rem">A faster way to plan, build and ship together. Be the first to try it.</p>
  </div>
  <pm-countdown to="2030-01-01T00:00:00Z" label="Launch in"></pm-countdown>
  <pm-form style="inline-size: min(100%, 28rem)">
    <form class="pm-cluster" style="align-items: start">
      <pm-input type="email" name="email" label="Email address" hide-label placeholder="you@example.com" autocomplete="email" required style="flex: 1 1 14rem"></pm-input>
      <pm-button type="submit">Notify me</pm-button>
    </form>
  </pm-form>
  <div class="pm-grid" style="--pm-grid-min: 13rem; inline-size: 100%; text-align: start">
    <pm-card size="sm" heading="Plan" description="Roadmaps that update themselves."><pm-icon name="calendar" style="font-size: 1.5rem; color: var(--pm-color-accent-text)"></pm-icon></pm-card>
    <pm-card size="sm" heading="Build" description="Boards, docs and reviews in one place."><pm-icon name="columns" style="font-size: 1.5rem; color: var(--pm-color-accent-text)"></pm-icon></pm-card>
    <pm-card size="sm" heading="Ship" description="Release notes written for you."><pm-icon name="send" style="font-size: 1.5rem; color: var(--pm-color-accent-text)"></pm-icon></pm-card>
  </div>
</main>`,
};

export const serverError: Pattern = {
  id: 'server-error',
  title: 'Server error',
  category: 'Marketing',
  description: 'A calm 500 page: what happened, a retry button, a status link and an error reference to copy for support.',
  html: `<main class="pm-container pm-stack" style="--pm-gap: var(--pm-space-5); padding-block: var(--pm-space-16); align-items: center; text-align: center; min-block-size: 100dvh; justify-content: center">
  <p class="pm-display pm-gradient-text" aria-hidden="true">500</p>
  <h1 class="pm-text-3xl pm-heading">Something went wrong on our side</h1>
  <p class="pm-muted" style="max-inline-size: 32rem">Your work is safe. We have been told about the problem and are looking into it. Please try again in a moment.</p>
  <div class="pm-cluster" style="justify-content: center">
    <pm-button icon-start="refresh" href="/dashboard">Try again</pm-button>
    <pm-button variant="outline" tone="neutral" href="/" icon-start="home">Go home</pm-button>
    <pm-button variant="ghost" href="/help" icon-start="activity">System status</pm-button>
  </div>
  <pm-alert tone="neutral" heading="Error reference" style="text-align: start; inline-size: min(100%, 28rem)">
    Quote this code if you contact support: <code>REQ-7F3A-91C2</code>
    <pm-copy-button slot="actions" size="sm" variant="ghost" value="REQ-7F3A-91C2"></pm-copy-button>
  </pm-alert>
</main>`,
};

export const changelog: Pattern = {
  id: 'changelog',
  title: 'Changelog',
  category: 'Marketing',
  description: 'Release notes as a timeline with version badges, New / Improved / Fixed labels and an announcement banner.',
  html: `<pm-banner tone="accent" icon="sparkles" dismissible>Version 2.4 is out with charts and a chat kit. <a href="/changelog">Read the notes</a></pm-banner>
<main class="pm-container pm-stack" style="--pm-gap: var(--pm-space-8); padding-block: var(--pm-space-12); max-inline-size: 46rem">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="pm-eyebrow">Changelog</span>
    <h1 class="pm-text-4xl pm-heading">What's new</h1>
    <p class="pm-lead">Every release, newest first.</p>
  </div>
  <pm-timeline label="Releases">
    <pm-timeline-item heading="2.4: Charts and chat" time="18 November 2026" tone="accent" icon="sparkles">
      <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
        <p><pm-badge tone="success">New</pm-badge> Bar, line, area and donut charts that follow your theme.</p>
        <p><pm-badge tone="success">New</pm-badge> Chat messages, typing indicator and a composer.</p>
        <p><pm-badge tone="info">Improved</pm-badge> Forms list every problem in one summary.</p>
      </div>
    </pm-timeline-item>
    <pm-timeline-item heading="2.3: Faster tables" time="2 October 2026" icon="zap">
      <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
        <p><pm-badge tone="info">Improved</pm-badge> Data tables render large lists twice as fast.</p>
        <p><pm-badge tone="warning">Fixed</pm-badge> Column widths no longer jump while loading.</p>
      </div>
    </pm-timeline-item>
    <pm-timeline-item heading="2.2: Phone layouts" time="21 August 2026" icon="phone">
      <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
        <p><pm-badge tone="success">New</pm-badge> Native-style sheets, tab bars and swipe actions on phones.</p>
        <p><pm-badge tone="warning">Fixed</pm-badge> Date picker keyboard order in right-to-left languages.</p>
      </div>
    </pm-timeline-item>
  </pm-timeline>
  <pm-button variant="outline" tone="neutral" icon-start="clock" style="align-self: start">Older releases</pm-button>
</main>
<pm-back-to-top></pm-back-to-top>`,
};

export const survey: Pattern = {
  id: 'survey',
  title: 'Feedback survey',
  category: 'Flows',
  description: 'A short survey in one validated form: rating, choice cards, a checkbox group with a limit, a comment box and consent.',
  html: `<main class="pm-container pm-stack" style="--pm-gap: var(--pm-space-6); padding-block: var(--pm-space-10); max-inline-size: 40rem">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="pm-eyebrow">2 minutes</span>
    <h1 class="pm-text-3xl pm-heading">How are we doing?</h1>
    <p class="pm-muted">Your answers help us decide what to build next.</p>
  </div>
  <pm-steps current="0" label="Survey progress">
    <pm-step label="Your experience"></pm-step>
    <pm-step label="Review"></pm-step>
    <pm-step label="Done"></pm-step>
  </pm-steps>
  <pm-card>
    <pm-form>
      <form class="pm-stack" style="--pm-gap: var(--pm-space-6)">
        <pm-rating label="Overall, how satisfied are you?" name="rating" value="4" required></pm-rating>
        <pm-radio-group label="How often do you use the product?" name="frequency" variant="card" required>
          <pm-radio value="daily" description="Most working days">Daily</pm-radio>
          <pm-radio value="weekly" description="A few times a week">Weekly</pm-radio>
          <pm-radio value="rarely" description="Now and then">Rarely</pm-radio>
        </pm-radio-group>
        <pm-checkbox-group label="What matters most to you?" name="priorities" max="2" required hint="Choose up to two.">
          <pm-choice value="speed">Speed</pm-choice>
          <pm-choice value="design">Design</pm-choice>
          <pm-choice value="integrations">Integrations</pm-choice>
          <pm-choice value="support">Support</pm-choice>
          <pm-choice value="price">Price</pm-choice>
        </pm-checkbox-group>
        <pm-slider label="How likely are you to recommend us?" name="nps" min="0" max="10" value="8" show-value></pm-slider>
        <pm-textarea label="Anything else?" name="comment" rows="4" maxlength="500" show-count></pm-textarea>
        <pm-checkbox name="contact">You may contact me about my answers</pm-checkbox>
        <div class="pm-cluster" style="justify-content: space-between">
          <pm-button type="reset" variant="ghost" tone="neutral">Clear</pm-button>
          <pm-button type="submit" icon-end="arrow-right">Review answers</pm-button>
        </div>
      </form>
    </pm-form>
  </pm-card>
</main>`,
};
