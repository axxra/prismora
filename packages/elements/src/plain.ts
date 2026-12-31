/**
 * Elements that a page can also have without JavaScript: native HTML with Prismora's classes, for the page of the
 * component, `components.json` (`plainHtml`) and the AI tools. `adds` says what the element does over it.
 */
export interface PlainHtml {
  html: string;
  /** What only the element does. */
  adds: string;
}

export const PLAIN_HTML: Readonly<Record<string, PlainHtml>> = {
  'pm-accordion': {
    html: `<div class="pm-accordion">
  <details class="pm-accordion-item" name="faq" open><summary>Can I change plans?</summary><p>Yes, at any time.</p></details>
  <details class="pm-accordion-item" name="faq"><summary>Is there a trial?</summary><p>14 days, without a card.</p></details>
</div>`,
    adds: 'several open sections at once by one attribute, headings of a chosen level and events',
  },
  'pm-alert': {
    html: `<div class="pm-alert" data-tone="success" role="status">
  <strong class="pm-alert-title">Payment received</strong>
  <div class="pm-alert-body">We sent the invoice to your address.</div>
</div>`,
    adds: 'the icon of its tone and a close button',
  },
  'pm-avatar': { html: `<span class="pm-avatar" role="img" aria-label="Ada Lovelace">AL</span>`, adds: 'initials from the name, and the picture with a fallback when it does not load' },
  'pm-badge': { html: `<span class="pm-badge" data-tone="success">Active</span>\n<span class="pm-badge" data-variant="outline">Draft</span>`, adds: 'icons and a dot' },
  'pm-breadcrumb': {
    html: `<nav aria-label="Breadcrumb">
  <ol class="pm-breadcrumb">
    <li><a class="pm-breadcrumb-link" href="/">Home</a></li>
    <li><a class="pm-breadcrumb-link" href="/docs">Docs</a></li>
    <li><span class="pm-breadcrumb-link" aria-current="page">Installation</span></li>
  </ol>
</nav>`,
    adds: 'a menu for the middle of a long path',
  },
  'pm-button': {
    html: `<button class="pm-button">Save</button>
<button class="pm-button" data-variant="soft" data-tone="danger">Delete</button>
<a class="pm-button" data-variant="outline" href="/docs">Read the docs</a>`,
    adds: 'icons by name and the loading state',
  },
  'pm-card': {
    html: `<article class="pm-card">
  <h3 class="pm-card-title">Team plan</h3>
  <p class="pm-card-description">For up to 20 people.</p>
</article>`,
    adds: 'slots for media, header and footer, and a link over the whole card',
  },
  'pm-checkbox': { html: `<label class="pm-check-label"><input type="checkbox" class="pm-checkbox" name="terms" checked> I accept the terms</label>`, adds: 'a hint, an error text and the mixed state as an attribute' },
  'pm-description-list': { html: `<dl class="pm-dl"><div><dt>Plan</dt><dd>Team</dd></div><div><dt>Seats</dt><dd>12</dd></div></dl>`, adds: 'columns and a copy button for a value' },
  'pm-divider': { html: `<div class="pm-separator" role="separator">or</div>`, adds: 'the vertical line by one attribute' },
  'pm-empty-state': {
    html: `<div class="pm-empty-state"><h3>No invoices yet</h3><p>They appear here after your first payment.</p><button class="pm-button">Add a card</button></div>`,
    adds: 'an icon by name',
  },
  'pm-input': {
    html: `<div class="pm-field">
  <label for="email">Email</label>
  <input class="pm-input" id="email" type="email" name="email" autocomplete="email" aria-describedby="email-hint">
  <span class="pm-hint" id="email-hint">We only write about your account.</span>
</div>`,
    adds: 'label, hint and error as attributes, prefix and suffix, a clear button and the password switch',
  },
  'pm-kbd': { html: `<kbd><kbd class="pm-kbd">Ctrl</kbd> <kbd class="pm-kbd">K</kbd></kbd>`, adds: 'the keys of the visitor\'s own system' },
  'pm-pagination': {
    html: `<nav class="pm-pagination" aria-label="Pages"><a class="pm-page-btn" href="?page=1">1</a><a class="pm-page-btn" href="?page=2" aria-current="page">2</a><a class="pm-page-btn" href="?page=3">3</a></nav>`,
    adds: 'the pages worked out from a count, and events',
  },
  'pm-progress': { html: `<progress class="pm-progress" value="64" max="100" aria-label="Upload"></progress>`, adds: 'a label with the value beside it, and the circle' },
  'pm-radio-group': {
    html: `<fieldset class="pm-field">
  <legend class="pm-label">Delivery</legend>
  <label class="pm-check-label"><input type="radio" class="pm-radio" name="delivery" value="standard" checked> Standard</label>
  <label class="pm-check-label"><input type="radio" class="pm-radio" name="delivery" value="express"> Express</label>
</fieldset>`,
    adds: 'a hint, an error text and one value for the group',
  },
  'pm-segmented': {
    html: `<div class="pm-segmented" role="radiogroup" aria-label="View">
  <label class="pm-segment"><input type="radio" name="view" value="list" checked> List</label>
  <label class="pm-segment"><input type="radio" name="view" value="board"> Board</label>
  <label class="pm-segment"><input type="radio" name="view" value="calendar"> Calendar</label>
</div>`,
    adds: 'the mark that slides, and arrows for a row that is too long',
  },
  'pm-select': {
    html: `<div class="pm-field">
  <label for="country">Country</label>
  <select class="pm-select" id="country" name="country"><option>India</option><option>Japan</option><option>Norway</option></select>
</div>`,
    adds: 'label, hint and error as attributes, options from data and icons in them',
  },
  'pm-skeleton': { html: `<div class="pm-skeleton" data-shape="heading"></div>\n<div class="pm-skeleton" data-shape="text"></div>\n<div class="pm-skeleton" data-shape="text" data-width="long"></div>`, adds: 'several lines by a number' },
  'pm-slider': {
    html: `<div class="pm-field">
  <label for="volume">Volume</label>
  <input type="range" class="pm-slider" id="volume" name="volume" min="0" max="100" value="40">
</div>`,
    adds: 'the filled part of the track (without it only Firefox draws one, or your script sets `--pm-value: 40%`), the value beside it and marks',
  },
  'pm-spinner': { html: `<span class="pm-spinner" role="status" aria-label="Loading"></span>`, adds: 'sizes and a translated label' },
  'pm-stat': {
    html: `<div class="pm-stat">
  <span class="pm-stat-label">Revenue</span>
  <span class="pm-stat-value">$48,200</span>
  <span class="pm-stat-footer"><span class="pm-stat-delta" data-trend="up">+12%</span></span>
</div>`,
    adds: 'numbers written for the language of the page, and a small chart',
  },
  'pm-steps': {
    html: `<ol class="pm-steps">
  <li class="pm-step" data-status="complete"><span class="pm-step-marker">1</span><span class="pm-step-text"><span class="pm-step-label">Cart</span></span></li>
  <li class="pm-step" data-status="current" aria-current="step"><span class="pm-step-marker">2</span><span class="pm-step-text"><span class="pm-step-label">Payment</span></span></li>
  <li class="pm-step" data-status="upcoming"><span class="pm-step-marker">3</span><span class="pm-step-text"><span class="pm-step-label">Done</span></span></li>
</ol>`,
    adds: 'the state of every step from one number',
  },
  'pm-switch': { html: `<label class="pm-check-label"><input type="checkbox" switch role="switch" class="pm-switch" name="alerts" checked> Email alerts</label>`, adds: 'a hint, an error text and icons in the thumb' },
  'pm-table': {
    html: `<table class="pm-table">
  <thead><tr><th>Invoice</th><th>Amount</th></tr></thead>
  <tbody><tr><td>INV-204</td><td>$120.00</td></tr><tr><td>INV-203</td><td>$80.00</td></tr></tbody>
</table>`,
    adds: 'a frame that scrolls on a small screen, and a header that stays',
  },
  'pm-tag': { html: `<span class="pm-tag">Design</span>\n<button class="pm-tag" aria-pressed="true">Open</button>`, adds: 'the button that removes it and the chosen state' },
  'pm-textarea': { html: `<div class="pm-field">\n  <label for="note">Note</label>\n  <textarea class="pm-input" id="note" name="note" rows="3"></textarea>\n</div>`, adds: 'a height that grows with the text and a counter' },
  'pm-timeline': {
    html: `<ol class="pm-timeline">
  <li class="pm-timeline-item" data-tone="success"><span class="pm-timeline-dot"></span><div class="pm-timeline-body"><div class="pm-timeline-head"><span>Delivered</span><time datetime="2026-12-30">30 Dec</time></div></div></li>
  <li class="pm-timeline-item"><span class="pm-timeline-dot"></span><div class="pm-timeline-body"><div class="pm-timeline-head"><span>Shipped</span><time datetime="2026-12-28">28 Dec</time></div></div></li>
</ol>`,
    adds: 'an icon by name for each entry',
  },
};
