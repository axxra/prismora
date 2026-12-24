import { siteFooter, siteHeader } from '../site';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-shell">
${siteHeader()}
<main class="pm-site-section" data-space="sm" data-state="ready" data-ref="region">
  <div class="pm-page-header">
    <div>
      <span class="pm-eyebrow">Status</span>
      <h1 class="pm-page-title">Lumen system status</h1>
      <p class="pm-text-sm pm-muted" role="status" data-show="ready" data-ref="checked">Checked {{checked}}</p>
    </div>
    <div class="pm-page-actions">
      <pm-button variant="outline" tone="neutral" icon-start="refresh" data-action="refresh">Refresh</pm-button>
      <pm-button icon-start="bell" href="#subscribe-title">Get updates</pm-button>
    </div>
  </div>
  <div class="pm-stack">
    <pm-alert data-show="ready" tone="{{overall.tone}}" heading="{{overall.heading}}">{{incident.title}}. {{incident.impact}}</pm-alert>
    <pm-card data-show="ready">
      <div class="pm-stack">
        <div class="pm-section-header">
          <div class="pm-stack pm-gap-0">
            <h2 class="pm-section-title">Components</h2>
            <span class="pm-text-sm pm-muted"><strong class="pm-tabular" data-ref="average">{{average}}</strong> <span data-ref="average-label">Average uptime, last 90 days</span></span>
          </div>
          <pm-segmented label="Period" value="90" size="sm" data-ref="period">
            <pm-segment value="30">30 days</pm-segment>
            <pm-segment value="90">90 days</pm-segment>
          </pm-segmented>
        </div>
        <pm-list divided label="Components">
          <template each="components" as="c">
            <pm-list-item heading="{{c.name}}" description="{{c.description}}">
              <div slot="end" class="pm-cluster pm-gap-3">
                <span class="pm-text-sm pm-muted pm-tabular" data-uptime="{{c.id}}">{{c.uptime}}</span>
                <pm-status tone="{{c.tone}}">{{c.label}}</pm-status>
              </div>
            </pm-list-item>
          </template>
        </pm-list>
        <pm-chart type="heatmap" tone="success" label="Uptime per day of each component, last 90 days" min="99" max="100" value-suffix="%" height="200" labels="{{labels}}" series="{{bars}}" data-ref="bars"></pm-chart>
        <p class="pm-text-xs pm-muted">Each square is a day. A paler square had downtime: hover or focus it for the uptime of that day.</p>
      </div>
    </pm-card>
    <div class="pm-card pm-stack" data-show="loading" role="status" aria-label="Checking the status">
      <pm-skeleton height="3.5rem"></pm-skeleton>
      <pm-skeleton shape="text" lines="5"></pm-skeleton>
      <pm-skeleton height="12rem"></pm-skeleton>
    </div>
    <pm-alert live data-show="error" tone="danger" heading="The status could not be loaded">
      This page could not reach the monitoring service. That does not mean Lumen is down.
      <pm-button slot="actions" size="sm" tone="danger" variant="outline" data-action="refresh">Try again</pm-button>
    </pm-alert>
  </div>
  <div class="pm-split" data-side="end" style="--pm-side: 20rem; --pm-sticky-top: 5rem">
    <div class="pm-stack pm-gap-8">
      <section class="pm-stack" aria-labelledby="incident-title">
        <div class="pm-section-header">
          <h2 id="incident-title" class="pm-section-title">{{incident.title}}</h2>
          <pm-badge tone="info">{{incident.state}}</pm-badge>
        </div>
        <pm-timeline label="Updates on {{incident.title}}">
          <template each="incident.updates" as="update">
            <pm-timeline-item heading="{{update.state}}" time="{{update.time}}" icon="{{update.icon}}" tone="{{update.tone}}">{{update.text}}</pm-timeline-item>
          </template>
        </pm-timeline>
      </section>
      <section class="pm-stack" aria-labelledby="history-title">
        <h2 id="history-title" class="pm-section-title">Past incidents</h2>
        <div class="pm-stack pm-gap-5">
          <template each="history" as="day">
            <div class="pm-stack pm-gap-2">
              <h3 class="pm-text-md pm-weight-semibold">{{day.date}}</h3>
              <template if="day.quiet">
                <p class="pm-text-sm pm-muted">No incidents reported.</p>
              </template>
              <template each="day.incidents" as="item">
                <pm-card size="sm">
                  <div class="pm-stack pm-gap-1">
                    <div class="pm-cluster"><strong class="pm-grow">{{item.title}}</strong><pm-badge tone="{{item.tone}}">{{item.state}}</pm-badge></div>
                    <p class="pm-text-sm pm-muted">{{item.text}}</p>
                  </div>
                </pm-card>
              </template>
            </div>
          </template>
        </div>
      </section>
    </div>
    <aside class="pm-stack pm-sticky-side" aria-label="Maintenance and updates">
      <pm-card heading="Scheduled maintenance" size="sm">
        <div class="pm-stack pm-gap-2">
          <div class="pm-cluster pm-gap-2"><pm-icon name="wrench"></pm-icon><strong>{{maintenance.title}}</strong></div>
          <span class="pm-text-sm">{{maintenance.when}}</span>
          <p class="pm-text-sm pm-muted">{{maintenance.text}}</p>
        </div>
      </pm-card>
      <pm-card size="sm">
        <div class="pm-stack pm-gap-3">
          <h2 id="subscribe-title" class="pm-section-title">Get updates</h2>
          <form class="pm-stack" method="post" novalidate data-ref="form">
            <pm-input label="Email" type="email" name="email" autocomplete="email" icon-start="mail" required hint="An email when an incident starts, changes or ends." data-ref="email"></pm-input>
            <pm-alert live tone="danger" heading="You are not subscribed yet" data-ref="failed" hidden>Check your connection and try again.</pm-alert>
            <pm-button type="submit" data-ref="submit">Subscribe</pm-button>
          </form>
          <pm-alert live tone="success" heading="You are subscribed" data-ref="subscribed" hidden>
            <span data-ref="subscribed-text"></span>
            <pm-button slot="actions" size="sm" variant="outline" tone="neutral" data-action="unsubscribe">Undo</pm-button>
          </pm-alert>
          <a class="pm-cluster pm-gap-1 pm-text-sm" href="/status.xml"><pm-icon name="rss"></pm-icon>RSS feed</a>
        </div>
      </pm-card>
    </aside>
  </div>
</main>
${siteFooter}
</div>`;

export const status = definePattern({
  id: 'status',
  title: 'Status page',
  category: 'Marketing',
  tags: ['status', 'uptime', 'incidents', 'chart', 'timeline', 'subscribe', 'states'],
  description: 'A status page: components with uptime and daily bars over 30 or 90 days, the open incident with its updates, past incidents, maintenance and updates by email.',
  states: ['loading', 'error'],
  source: page,
  data,
  behavior: setup,
});
