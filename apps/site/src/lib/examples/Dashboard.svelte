<script lang="ts">
  import ScrollRegion from '#lib/components/ScrollRegion.svelte';
  // Accepts `uid` for API parity with examples that need unique ids.
  let {}: { uid?: string } = $props();
  const stats = [
    { label: 'Revenue', value: '$48.2k', delta: '+12.4%', trend: 'up', inverse: false },
    { label: 'Active users', value: '3,912', delta: '+4.1%', trend: 'up', inverse: false },
    { label: 'Churn', value: '1.8%', delta: '+0.3%', trend: 'up', inverse: true },
    { label: 'NPS', value: '62', delta: '±0', trend: 'flat', inverse: false },
  ];
  /** Monthly recurring revenue, in thousands of dollars. */
  const revenue = [42, 58, 51, 66, 72, 61, 80, 77, 90, 84, 95, 88];
  const months = 'Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec';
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
    {#each stats as s (s.label)}
      <pm-stat label={s.label} value={s.value} delta={s.delta} trend={s.trend} inverse={s.inverse || undefined} size="sm"></pm-stat>
    {/each}
  </div>
  <div class="ex-split">
    <pm-card heading="Monthly revenue" description="Recurring revenue by month">
      <pm-chart type="bar" label="Monthly recurring revenue, rising from $42k to $95k over the year" labels={months} values={revenue.join(',')} value-prefix="$" value-suffix="k" hide-legend></pm-chart>
    </pm-card>
    <pm-card heading="Goals">
      <div class="pm-stack">
        <pm-progress label="Q3 revenue" value="72"></pm-progress>
        <pm-progress label="New customers" value="45" tone="secondary"></pm-progress>
        <pm-progress label="Support SLA" value="93" tone="success"></pm-progress>
      </div>
    </pm-card>
  </div>
  <pm-card heading="Recent customers">
    <ScrollRegion class="ex-scroll" label="Recent customers"><table class="pm-table ex-table">
      <thead><tr><th>Customer</th><th>Plan</th><th>Status</th><th class="pm-text-end">MRR</th></tr></thead>
      <tbody>
        {#each rows as r (r.name)}
          <tr>
            <td><span class="pm-cluster ex-who"><pm-avatar name={r.name} size="sm"></pm-avatar>{r.name}</span></td>
            <td>{r.plan}</td>
            <td><pm-badge tone={r.tone} dot>{r.status}</pm-badge></td>
            <td class="pm-text-end pm-tabular">{r.amount}</td>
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
  .ex-split { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr)); gap: var(--pm-space-4); }
  .ex-who { flex-wrap: nowrap; }
  /* Narrow screens: the table scrolls inside the card instead of widening the page. */
  .ex-dash :global(.ex-scroll) { overflow-x: auto; }
  .ex-table { min-inline-size: 22rem; }
</style>
