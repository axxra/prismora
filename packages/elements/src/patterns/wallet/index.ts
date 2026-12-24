import { phoneApp } from '../phone';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-page-header">
  <div>
    <h1 class="pm-page-title">Wallet</h1>
    <p class="pm-text-sm pm-muted">Your cards, your money and where it went.</p>
  </div>
</div>
<pm-card>
  <div class="pm-stack">
    <div class="pm-stack pm-gap-1">
      <span class="pm-text-sm pm-muted">Balance</span>
      <strong class="pm-text-4xl pm-tabular"><pm-format-number value="{{balance}}" format="currency" currency="USD" locale="en-US" data-ref="balance"></pm-format-number></strong>
    </div>
    <div class="pm-cluster pm-gap-2">
      <pm-button icon-start="arrow-up-right" data-action="send">Send</pm-button>
      <pm-button variant="soft" icon-start="arrow-down-left" data-action="request">Request</pm-button>
      <pm-button variant="soft" icon-start="plus" data-action="top-up">Top up</pm-button>
      <pm-button variant="soft" tone="neutral" icon-start="download" data-action="statement">Statements</pm-button>
    </div>
  </div>
</pm-card>
<section class="pm-section" aria-labelledby="cards-title">
  <h2 class="pm-section-title" id="cards-title">Cards</h2>
  <pm-carousel label="Your cards" hide-controls data-ref="cards">
    <template each="cards" as="card">
      <pm-card surface="gradient" data-card="{{card.id}}">
        <div class="pm-stack pm-gap-4">
          <div class="pm-cluster">
            <pm-icon name="credit-card"></pm-icon>
            <strong>{{card.name}}</strong>
            <span class="pm-spacer"></span>
            <pm-badge tone="{{card.tone}}" data-status="{{card.id}}">{{card.status}}</pm-badge>
          </div>
          <p class="pm-text-xl pm-font-mono pm-tabular"><span aria-hidden="true">•••• •••• ••••</span> <span class="pm-visually-hidden">Card ending in</span> {{card.last4}}</p>
          <div class="pm-cluster">
            <span class="pm-text-sm pm-muted">{{card.network}} · Expires {{card.expires}}</span>
            <span class="pm-spacer"></span>
            <pm-switch size="sm" label="Freeze" checked="{{card.frozen}}" data-freeze="{{card.id}}"></pm-switch>
          </div>
        </div>
      </pm-card>
    </template>
  </pm-carousel>
</section>
<pm-card heading="Spending in December">
  <div class="pm-stack">
    <pm-meter label="Monthly budget" value="{{spent}}" max="{{budget}}" low="1200" high="1600" optimum="0" value-text="{{spentText}}" data-ref="budget"></pm-meter>
    <pm-chart type="donut" label="Spending by category this month" height="200" labels="{{categories}}" values="{{amounts}}" value-prefix="$" data-ref="chart"></pm-chart>
  </div>
</pm-card>
<section class="pm-section" aria-labelledby="activity-title" data-state="ready" data-ref="region">
  <div class="pm-section-header">
    <h2 class="pm-section-title" id="activity-title">Transactions</h2>
    <span class="pm-text-sm pm-muted" role="status" data-show="ready empty" data-ref="summary">{{summary}}</span>
  </div>
  <pm-filter-bar label="Search transactions" placeholder="Shop, person or category" data-ref="filter">
    <pm-segmented label="Show" value="all" data-ref="kind">
      <pm-segment value="all">All</pm-segment>
      <pm-segment value="in">Money in</pm-segment>
      <pm-segment value="out">Money out</pm-segment>
    </pm-segmented>
  </pm-filter-bar>
  <div class="pm-stack">
    <div class="pm-stack pm-gap-5" data-show="ready" data-ref="days">
      <template each="days" as="day">
        <section class="pm-stack pm-gap-2" data-day="{{day.label}}" aria-label="{{day.label}}">
          <h3 class="pm-text-sm pm-muted">{{day.label}}</h3>
          <pm-list bordered divided label="Transactions, {{day.label}}">
            <template each="day.items" as="t">
              <pm-list-item heading="{{t.title}}" description="{{t.detail}}" interactive value="{{t.id}}" data-id="{{t.id}}">
                <span slot="start" class="pm-feature-icon" data-tone="{{t.tone}}"><pm-icon name="{{t.icon}}"></pm-icon></span>
                <strong slot="end" class="pm-tabular" data-kind="{{t.kind}}">{{t.amountText}}</strong>
              </pm-list-item>
            </template>
          </pm-list>
        </section>
      </template>
    </div>
    <div class="pm-card pm-stack" data-show="loading" role="status" aria-label="Loading transactions">
      <pm-skeleton shape="text" lines="6"></pm-skeleton>
    </div>
    <pm-empty-state data-show="empty" bordered icon="search" heading="No transactions match" heading-level="3" description="Try other words, or show money in and out.">
      <pm-button variant="outline" tone="neutral" data-action="clear">Show all transactions</pm-button>
    </pm-empty-state>
  </div>
</section>`;

const after = `<pm-dialog mobile heading="Send money" description="It arrives in seconds, at no cost." data-ref="send">
  <form class="pm-stack" method="post" novalidate id="send-form" data-ref="send-form">
    <pm-alert live tone="danger" heading="The money was not sent" data-ref="send-failed" hidden>Your balance is as it was. Check your connection and try again.</pm-alert>
    <pm-select name="to" label="To" placeholder="Choose a person" options="{{contacts}}" required data-ref="to"></pm-select>
    <pm-number-input name="amount" label="Amount (USD)" min="0.01" step="0.01" required data-ref="amount"></pm-number-input>
    <pm-input name="note" label="Note" placeholder="What is it for?" maxlength="60" data-ref="note"></pm-input>
  </form>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="cancel-send">Cancel</pm-button>
  <pm-button slot="footer" icon-start="send" type="submit" form="send-form" data-ref="pay">Send</pm-button>
</pm-dialog>
<pm-dialog mobile heading="Top up" description="From {{bank}}. It is there at once." data-ref="top-up">
  <form class="pm-stack" method="post" novalidate data-ref="top-up-form">
    <pm-alert live tone="danger" heading="The money was not added" data-ref="top-up-failed" hidden>Your balance is as it was. Check your connection and try again.</pm-alert>
    <pm-number-input name="amount" label="Amount (USD)" value="100" min="1" step="1" required data-ref="top-up-amount"></pm-number-input>
  </form>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="cancel-top-up">Cancel</pm-button>
  <pm-button slot="footer" icon-start="plus" data-action="add" data-ref="add">Top up</pm-button>
</pm-dialog>
<pm-dialog mobile heading="Transaction" data-ref="detail">
  <div class="pm-stack">
    <strong class="pm-text-3xl pm-tabular" data-ref="detail-amount"></strong>
    <pm-description-list divided label="Transaction details">
      <pm-description-item label="Type"><span data-ref="detail-kind"></span></pm-description-item>
      <pm-description-item label="Category"><span data-ref="detail-category"></span></pm-description-item>
      <pm-description-item label="When"><span data-ref="detail-when"></span></pm-description-item>
      <pm-description-item label="Paid with"><span data-ref="detail-card"></span></pm-description-item>
    </pm-description-list>
  </div>
  <pm-button slot="footer" variant="outline" tone="neutral" icon-start="receipt" data-action="receipt">Save receipt</pm-button>
  <pm-button slot="footer" data-action="close-detail">Done</pm-button>
</pm-dialog>`;

export const wallet = definePattern({
  id: 'wallet',
  title: 'Wallet',
  category: 'Phone',
  app: true,
  tags: ['phone', 'wallet', 'finance', 'cards', 'transactions', 'sheet', 'chart'],
  description: 'A phone-first wallet: cards to freeze, a balance, send money checked in a sheet, top up, a statement, a budget and transactions to filter by day.',
  states: ['loading', 'empty'],
  source: phoneApp('wallet', page, { after }),
  data,
  behavior: setup,
});
