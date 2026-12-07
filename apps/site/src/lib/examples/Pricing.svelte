<script lang="ts">
  import { icon } from '@prismora/icons';
  import { check } from '#lib/site-icons.ts';
  // Accepts `uid` for API parity with examples that need unique ids.
  let {}: { uid?: string } = $props();
  let yearly = $state(true);
  const plans = [
    { name: 'Starter', price: 0, desc: 'For side projects', features: ['3 projects', 'Community support', '1 GB storage'] },
    { name: 'Pro', price: 24, desc: 'For growing teams', features: ['Unlimited projects', 'Priority support', '100 GB storage', 'Custom domains'], featured: true },
    { name: 'Enterprise', price: 99, desc: 'For organisations', features: ['SSO & SCIM', 'Audit logs', 'Dedicated success manager', '99.99% SLA'] },
  ];
</script>

<div class="pm-stack ex-pricing">
  <div class="pm-stack pm-text-center ex-intro">
    <h3 class="pm-text-3xl">Simple, fair pricing</h3>
    <p class="pm-muted">Start free. Upgrade when you are ready.</p>
    <div class="pm-cluster pm-justify-center">
      <pm-segmented label="Billing period" size="sm" value={yearly ? 'yearly' : 'monthly'} onpm-change={(e: CustomEvent<{ value: string }>) => (yearly = e.detail.value === 'yearly')}>
        <pm-segment value="monthly">Monthly</pm-segment><pm-segment value="yearly">Yearly</pm-segment>
      </pm-segmented>
      <span class="pm-badge" data-tone="success">−20% yearly</span>
    </div>
  </div>
  <div class="ex-plans">
    {#each plans as p (p.name)}
      <pm-card elevation={p.featured ? '4' : undefined} surface={p.featured ? 'gradient' : undefined} class:featured={p.featured}>
        <div class="pm-stack">
          <div class="pm-cluster"><b class="pm-text-lg">{p.name}</b>{#if p.featured}<pm-badge variant="solid" tone="secondary">Popular</pm-badge>{/if}</div>
          <p class="pm-muted pm-text-sm">{p.desc}</p>
          <div><span class="ex-price">${yearly ? Math.round(p.price * 0.8) : p.price}</span><span class="pm-muted pm-text-sm"> / user / month</span></div>
          <pm-button variant={p.featured ? 'solid' : 'soft'}>{p.price ? 'Start trial' : 'Get started'}</pm-button>
          <ul class="pm-list ex-feat pm-text-sm">{#each p.features as f (f)}<li class="pm-list-item"><span class="pm-list-start ex-tick">{@html icon(check)}</span><span class="pm-list-body">{f}</span></li>{/each}</ul>
        </div>
      </pm-card>
    {/each}
  </div>
</div>

<style>
  .ex-plans { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr)); gap: var(--pm-space-4); align-items: start; }
  .ex-pricing { --pm-gap: var(--pm-space-6); }
  .ex-intro { --pm-gap: var(--pm-space-2); justify-items: center; }
  .ex-price { font-size: var(--pm-font-size-4xl); font-weight: var(--pm-font-weight-bold); letter-spacing: var(--pm-tracking-tighter); }
  .ex-tick { color: var(--pm-color-success-text); }
</style>
