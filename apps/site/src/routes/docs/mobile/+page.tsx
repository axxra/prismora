import { Code } from '#lib/components/Code.tsx'

export default function MobilePage() {
  return (
    <><h1>Mobile and native apps</h1>
<p class="pm-lead">One markup for desktops, tablets and phones. Everything is responsive by default; turn on{' '}<code>mobile</code>{' '}and phones and tablets get the patterns of a native app instead: a tab bar or rail, a back button, a large title, bottom sheets and pinned actions. It is all web: no native code and no second set of components.</p>
<h2 id="matrix">What changes where</h2>
<p>Native mode is a mode for touch devices. Desktops look the same in both modes, so one build serves your website, your installed app and your app-store shell.</p>
<table class="pm-table"><thead><tr><th>Screen</th><th>Responsive web (default)</th><th>Native app (<code>mobile</code>)</th></tr></thead>
<tbody><tr><td><strong>Desktop</strong><br />64rem and wider</td><td colspan={2}>Sidebar, foldable to icons and remembered; or a labelled rail; or a navigation row above the page. Detail pane as a third column.</td></tr>
<tr><td><strong>Tablet</strong><br />40 to 64rem</td><td>Icon sidebar; the menu button opens the full sidebar over the page. Detail pane is a drawer from the end edge.</td><td>Labelled rail (icon over label). Back button instead of breadcrumbs. Detail pane beside the page.</td></tr>
<tr><td><strong>Phone</strong><br />under 40rem</td><td>Drawer opened by the menu button. Breadcrumbs. Centred dialogs and anchored dropdowns.</td><td>Bottom tab bar with “More” when there are over five items. Back button, and the page title moves into the bar as you scroll. Search on its own row. Main actions pinned above the tab bar. Detail pane fills the screen. Bottom sheets.</td></tr></tbody></table>
<p>Sizes follow the width of the window, so a phone turned sideways or a narrow desktop window gets the layout that fits it.</p>
<h2 id="app-shell">App shell</h2>
<p><code>&lt;pm-app&gt;</code>{' '}lays out the navigation, the bar, the page and an optional detail pane, and picks the right navigation for the screen. It never moves or wraps your elements, so it is safe in every framework.</p>
<Code code={`import '@prismora/elements/app';
import '@prismora/elements/nav';
import '@prismora/elements/input';
import '@prismora/elements/button';
// The pm-app-… classes (prismora.css and core.css have them):
import '@prismora/elements/css/components/app.css';
import { registerIcons } from '@prismora/elements/icon';
import { bell, box, home, users, zap } from '@prismora/icons';

registerIcons([bell, box, home, users, zap]);`} />
<Code code={`<pm-app mobile collapsible persist="my-app">
  <aside class="pm-app-side" aria-label="Workspace">
    <a class="pm-brand" href="/"><pm-icon name="zap"></pm-icon><span class="pm-brand-name">Lumen</span></a>
    <pm-nav label="Main">
      <pm-nav-item href="/" label="Overview" icon="home" current></pm-nav-item>
      <pm-nav-item href="/orders" label="Orders" icon="box" count="12"></pm-nav-item>
      <pm-nav-item href="/customers" label="Customers" icon="users"></pm-nav-item>
    </pm-nav>
    <div class="pm-app-side-footer">…</div>
  </aside>

  <div class="pm-app-main">
    <pm-app-bar nav-toggle back="/orders">
      <pm-input slot="search" type="search" label="Search" hide-label></pm-input>
      <pm-button slot="end" variant="ghost" icon icon-start="bell" label="Notifications"></pm-button>
    </pm-app-bar>
    <main class="pm-app-content">
      <h1>Order 1042</h1>
      …
      <div class="pm-action-bar">
        <pm-button variant="outline">Refund</pm-button>
        <pm-button>Fulfil order</pm-button>
      </div>
    </main>
  </div>

  <aside class="pm-app-detail" aria-label="Customer">…</aside>
</pm-app>`} />
<table class="pm-table"><thead><tr><th>You write</th><th>What it does</th></tr></thead>
<tbody><tr><td><code>layout="sidebar | rail | top"</code></td><td>Navigation on desktops.</td></tr>
<tr><td><code>collapsible</code>,{' '}<code>persist="name"</code></td><td>The bar's menu button folds the sidebar to icons; the choice is remembered under that name.</td></tr>
<tr><td><code>tablet-nav="rail | sidebar | drawer"</code></td><td>Navigation on tablets.</td></tr>
<tr><td><code>mobile-nav="bar | drawer | none"</code>,{' '}<code>max-tabs="5"</code></td><td>Navigation on native phones, and how many tabs fit before “More”.</td></tr>
<tr><td><code>app.showDetail()</code>,{' '}<code>hideDetail()</code></td><td>Open and close the detail pane. Where it covers the page it takes focus, and Esc closes it and returns focus. The page behind a pane that fills the screen, or behind the open drawer, is <code>inert</code> meanwhile.</td></tr>
<tr><td><code>&lt;pm-app-bar back="/orders"&gt;</code></td><td>A back button in native mode (a link, or history back when empty). Cancel{' '}<code>pm-back</code>{' '}to handle it yourself.{' '}<code>show-back="always"</code>{' '}shows it on the web too.</td></tr>
<tr><td><code>&lt;pm-app-bar nav-toggle&gt;</code></td><td>The menu button. It shows only where there is something to open or fold.</td></tr>
<tr><td><code>.pm-action-bar</code></td><td>The page's main actions: in the flow on the web, pinned above the tab bar on native phones. Works without the shell too.</td></tr></tbody></table>
<p>The shell reports what it chose:{' '}<code>pm-layout-change</code>{' '}carries{' '}<code>{`{ size, native, nav }`}</code>, and the element has{' '}<code>data-size</code>,{' '}<code>data-native</code>{' '}and{' '}<code>data-nav</code>{' '}attributes to style against. What a link leads to and what gets the focus stops below the bar and above the tabs: the page has their room as its{' '}<code>scroll-padding</code>{' '}(<code>--pm-app-bar-height</code>,{' '}<code>--pm-bottom-inset</code>). The class names alone (<code>class="pm-app"</code>{' '}on a{' '}<code>div</code>) still give the responsive web layout without JavaScript.</p>
<h2 id="components">Components in the two modes</h2>
<table class="pm-table"><thead><tr><th></th><th>Responsive web</th><th>Native app, on phones</th></tr></thead>
<tbody><tr><td>Dialog</td><td>Centred, fits the width</td><td>Bottom sheet, swipe down to close (<code>mobile-variant="center"</code>{' '}or{' '}<code>"fullscreen"</code>{' '}to change)</td></tr>
<tr><td>Date, time and colour pickers, select, combobox</td><td>Dropdown kept inside the screen</td><td>Bottom sheet</td></tr>
<tr><td>Menu, context menu</td><td>Anchored popover</td><td>Action sheet with large rows; a long press opens context menus</td></tr>
<tr><td>Nav on its own</td><td>Sidebar</td><td>Bottom tab bar; parents open a sheet (<code>mobile-variant="sidebar" | "none"</code>)</td></tr>
<tr><td>Data table</td><td colspan={2}>Rows become labelled cards in narrow containers (<code>stack="never"</code>{' '}keeps scrolling)</td></tr>
<tr><td>Sortable list, kanban</td><td colspan={2}>A swipe scrolls. Holding a row or a card for a moment picks it up; a{' '}<code>[data-handle]</code>{' '}in a row drags at once. Without a drag: a tap on the handle, or on the button of a card, and one on the place</td></tr>
<tr><td>List rows with actions</td><td colspan={2}>A swipe shows what is in{' '}<code>swipe-start</code>{' '}and{' '}<code>swipe-end</code>, and so does the … button at the end of the row</td></tr>
<tr><td>Splitter</td><td colspan={2}>Its bar is dragged. A tap on it goes to{' '}<code>min</code>, the next to{' '}<code>max</code>, and one more back to where it was</td></tr>
<tr><td>Scroll area, virtual list, chat</td><td colspan={2}>The page scrolls on when there is nothing (more) to scroll inside. Only what opens over the page keeps it still</td></tr>
<tr><td>Pagination</td><td colspan={2}>Collapses to ‹ 5 / 20 ›</td></tr>
<tr><td>Command palette</td><td colspan={2}>Full-width top sheet, so the keyboard never covers results</td></tr>
<tr><td>Toasts</td><td colspan={2}>Full width, swipe sideways to dismiss, sit above the tab bar</td></tr>
<tr><td>Controls</td><td colspan={2}>Touch targets of at least 44 px each way on touch screens, small sizes too: a link that is not in a line of text (a row or column of links, a breadcrumb) is as tall as a finger, a chip you press grows its hit area past itself and a row of chips leaves a finger's height between rows; 16 px input text (no zoom on focus); safe-area insets respected</td></tr>
<tr><td>Wide content</td><td colspan={2}>Nothing makes the page scroll sideways: a table, code or a row of tabs scrolls in its own box, a toolbar is one row that is swiped with its edges fading (or wraps, with <code>wrap</code>), button groups wrap, and the docs layout and site patterns never grow past the screen</td></tr></tbody></table>
<h2 id="turn-on">Turn it on</h2>
<p>The nearest{' '}<code>mobile</code>{' '}attribute wins, through shadow roots.{' '}<code>mobile="false"</code>{' '}opts one area or component out.</p>
<Code code={`<!-- whole app -->
<html mobile>

<!-- one area -->
<section mobile> … </section>

<!-- one component -->
<pm-date-picker mobile label="Date"></pm-date-picker>
<pm-dialog mobile="false" heading="Always centred"></pm-dialog>`} />
<p>Or decide at run time.{' '}<code>autoNative()</code>{' '}turns native layouts on when the page runs as an installed app or inside a native shell, and leaves the website responsive:</p>
<Code code={`import { autoNative } from '@prismora/elements/native';
import { setMobile } from '@prismora/elements/sheet';

autoNative();            // native when installed (home screen, Capacitor, Trusted Web Activity)
autoNative('touch');     // native on every touch device
setMobile(true);         // always: the same as <html mobile>`} />
<p>Add{' '}<code>viewport-fit=cover</code>{' '}to the viewport meta tag, so the page is drawn to the edges of the screen and the safe-area insets are available:{' '}<code>--pm-safe-top</code>,{' '}<code>--pm-safe-bottom</code>{' '}and, for the two sides of a phone held sideways,{' '}<code>--pm-safe-x</code>. The app shell, the bars, the page and site classes, drawers, dialogs, toasts, floating buttons and what opens over a page draw their ground to the edge and keep text and controls out of the insets. In a full-width part of your own, write{' '}<code>padding-inline: max(var(--pm-gutter), var(--pm-safe-x))</code>. A part that does not reach the edges, such as a shell inside a frame, needs none of it: set{' '}<code>--pm-safe-x: 0px</code>{' '}there. A tab bar publishes its height as{' '}<code>--pm-bottom-inset</code>{' '}on the root for your own floating elements.</p>
<h2 id="helpers">Helpers for app-like pages</h2>
<p>Small functions in{' '}<code>@prismora/elements/native</code>{' '}(also exported from the package root). Each does nothing where the browser lacks the feature, and all are safe during server rendering.</p>
<Code code={`import { isStandalone, syncThemeColor, trackKeyboard, onBack, haptic } from '@prismora/elements/native';

isStandalone();          // true when installed or in a native shell
syncThemeColor();        // the browser or system bar follows the theme, in light and dark
trackKeyboard();         // --pm-keyboard-inset: pinned bars rise above the on-screen keyboard
onBack(() => close());   // Android back button or gesture, and Esc, for your own full-screen views
haptic('success');       // a short vibration where the device has one`} />
<p>Page changes can move like an app. Wrap your router's navigation in{' '}<code>viewTransition</code>: a new page slides in, going back slides it away, tabs cross-fade. Without view transitions, or with reduced motion, the update simply runs.</p>
<Code code={`import { viewTransition } from '@prismora/elements/app-transition';

viewTransition(() => router.push('/orders/1042'), 'push');
viewTransition(() => router.back(), 'pop');
viewTransition(() => router.push('/inbox'), 'tab');`} />
<h2 id="ship">Ship it as an app</h2>
<table class="pm-table"><thead><tr><th>Route</th><th>What you add</th></tr></thead>
<tbody><tr><td><strong>Installable web app</strong></td><td>A web app manifest with{' '}<code>"display": "standalone"</code>{' '}and icons, served over HTTPS.{' '}<code>autoNative()</code>{' '}then switches layouts once the app is installed.</td></tr>
<tr><td><strong>Capacitor</strong>{' '}(App Store and Google Play)</td><td>Build your site as static files and point Capacitor's{' '}<code>webDir</code>{' '}at them.{' '}<code>isStandalone()</code>{' '}is true inside the shell. Keep{' '}<code>viewport-fit=cover</code>.</td></tr>
<tr><td><strong>Trusted Web Activity</strong>{' '}(Google Play)</td><td>The installable web app plus a Digital Asset Links file; Bubblewrap generates the Android project.</td></tr></tbody></table>
<h2 id="cost">Cost</h2>
<p>Native mode adds no second set of components. The sheet helper (swipe and positioning) is about 1 KB gzip, shared by the overlays that use it. The app shell, the app bar and the helpers on this page are separate modules: a page that does not import them does not pay for them.</p></>
  )
}
