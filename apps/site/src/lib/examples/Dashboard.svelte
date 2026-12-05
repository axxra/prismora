<script lang="ts">
  import ScrollRegion from '#lib/components/ScrollRegion.svelte';
  // Accepts `uid` for API parity with examples that need unique ids.
  let {}: { uid?: string } = $props();
  const stats = [
    { label: 'Revenue', value: '$48.2k', delta: '+12.4%', tone: 'success' },
    { label: 'Active users', value: '3,912', delta: '+4.1%', tone: 'success' },
    { label: 'Churn', value: '1.8%', delta: '+0.3%', tone: 'danger' },
    { label: 'NPS', value: '62', delta: '±0', tone: 'neutral' },
  ];
  const bars = [42, 58, 51, 66, 72, 61, 80, 77, 90, 84, 95, 88];
  const rows = [
    { name: 'Ada Lovelace', plan: 'Team', status: 'Active', tone: 'success', amount: '$240' },
    { name: 'Grace Hopper', plan: 'Pro', status: 'Trial', tone: 'info', amount: '$0' },
    { name: 'Alan Turing', plan: 'Pro', status: 'Past due', tone: 'warning', amount: '$49' },
    { name: 'Katherine Johnson', plan: 'Enterprise', status: 'Active', tone: 'success', amount: '$1,200' },
  ];
</script>

<div class="ex-dash">
  <div class="pm-cluster ex-head">
    <div>
      <h3 class="pm-text-xl">Overview</h3>
      <p class="pm-muted pm-text-sm">Last 30 days · updated 2 min ago</p>
    </div>
    <span class="pm-spacer"></span>
    <pm-button variant="outline" tone="neutral" size="sm">Export</pm-button>
    <pm-button size="sm">New report</pm-button>
  </div>
  <div class="ex-stats">
    {#each stats as s}
      <pm-card size="sm">
        <span class="pm-text-xs pm-muted">{s.label}</span>
        <div class="ex-metric">{s.value}</div>
        <pm-badge tone={s.tone}>{s.delta}</pm-badge>
      </pm-card>
    {/each}
  </div>
  <div class="ex-split">
    <pm-card heading="Monthly revenue" description="Recurring revenue by month">
      <div class="ex-chart" role="img" aria-label="Revenue rising from 42k to 95k over 12 months">
        {#each bars as b, i}<span style="block-size: {b}%; --i: {i}"></span>{/each}
      </div>
    </pm-card>
    <pm-card heading="Goals">
      <div class="pm-stack" style="--pm-gap: var(--pm-space-4)">
        <pm-progress label="Q3 revenue" value="72"></pm-progress>
        <pm-progress label="New customers" value="45" tone="secondary"></pm-progress>
        <pm-progress label="Support SLA" value="93" tone="success"></pm-progress>
      </div>
    </pm-card>
  </div>
  <pm-card heading="Recent customers">
    <ScrollRegion class="ex-scroll" label="Recent customers"><table class="ex-table">
      <thead><tr><th>Customer</th><th>Plan</th><th>Status</th><th style="text-align: end">MRR</th></tr></thead>
      <tbody>
        {#each rows as r}
          <tr>
            <td><span class="pm-cluster" style="flex-wrap: nowrap"><pm-avatar name={r.name} size="sm"></pm-avatar>{r.name}</span></td>
            <td>{r.plan}</td>
            <td><pm-badge tone={r.tone} dot>{r.status}</pm-badge></td>
            <td style="text-align: end; font-variant-numeric: tabular-nums">{r.amount}</td>
          </tr>
        {/each}
      </tbody>
    </table></ScrollRegion>
  </pm-card>
</div>

<style>
  .ex-dash { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--pm-space-4); }
  .ex-head { align-items: end; }
  .ex-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(9.5rem, 100%), 1fr)); gap: var(--pm-space-3); }
  .ex-metric { font-size: var(--pm-font-size-2xl); font-weight: 700; letter-spacing: -0.02em; }
  .ex-split { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr)); gap: var(--pm-space-4); }
  .ex-chart { display: flex; align-items: end; gap: 6px; block-size: 9rem; }
  .ex-chart span {
    flex: 1; border-radius: var(--pm-radius-xs) var(--pm-radius-xs) 0 0;
    background: linear-gradient(to top, var(--pm-color-accent-solid), var(--pm-color-secondary-solid));
    opacity: calc(0.55 + var(--i) * 0.04);
  }
  /* Narrow screens: the table scrolls inside the card instead of widening the page. */
  .ex-dash :global(.ex-scroll) { overflow-x: auto; }
  .ex-table { inline-size: 100%; min-inline-size: 22rem; border-collapse: collapse; font-size: var(--pm-font-size-sm); }
  .ex-table :is(th, td) { padding: .55rem .4rem; border-block-end: var(--pm-border-width, 1px) solid var(--pm-sf-border); text-align: start; }
  .ex-table th { color: var(--pm-color-fg-muted); font-weight: 600; font-size: var(--pm-font-size-xs); }
  .ex-table tr:last-child td { border-block-end: 0; }
</style>
