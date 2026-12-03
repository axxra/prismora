<script lang="ts">
  // Accepts `uid` for API parity with examples that need unique ids.
  let {}: { uid?: string } = $props();
  let yearly = $state(true);
  const plans = [
    { name: 'Starter', price: 0, desc: 'For side projects', features: ['3 projects', 'Community support', '1 GB storage'] },
    { name: 'Pro', price: 24, desc: 'For growing teams', features: ['Unlimited projects', 'Priority support', '100 GB storage', 'Custom domains'], featured: true },
    { name: 'Enterprise', price: 99, desc: 'For organisations', features: ['SSO & SCIM', 'Audit logs', 'Dedicated success manager', '99.99% SLA'] },
  ];
</script>

<div class="pm-stack ex-pricing" style="--pm-gap: var(--pm-space-6)">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2); text-align: center; justify-items: center">
    <h3 class="pm-text-3xl">Simple, fair pricing</h3>
    <p class="pm-muted">Start free. Upgrade when you are ready.</p>
    <label class="pm-check-label pm-text-sm">
      Monthly <input type="checkbox" switch role="switch" class="pm-switch" checked={yearly} onchange={(e) => (yearly = e.currentTarget.checked)} /> Yearly
      <span class="pm-badge" data-tone="success">−20%</span>
    </label>
  </div>
  <div class="ex-plans">
    {#each plans as p}
      <pm-card elevation={p.featured ? '4' : undefined} surface={p.featured ? 'gradient' : undefined} class:featured={p.featured}>
        <div class="pm-stack" style="--pm-gap: var(--pm-space-4)">
          <div class="pm-cluster"><b class="pm-text-lg">{p.name}</b>{#if p.featured}<pm-badge variant="solid" tone="secondary">Popular</pm-badge>{/if}</div>
          <p class="pm-muted pm-text-sm">{p.desc}</p>
          <div><span class="ex-price">${yearly ? Math.round(p.price * 0.8) : p.price}</span><span class="pm-muted pm-text-sm"> / user / month</span></div>
          <pm-button variant={p.featured ? 'solid' : 'soft'}>{p.price ? 'Start trial' : 'Get started'}</pm-button>
          <ul class="ex-feat pm-text-sm">{#each p.features as f}<li>{f}</li>{/each}</ul>
        </div>
      </pm-card>
    {/each}
  </div>
</div>

<style>
  .ex-plans { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr)); gap: var(--pm-space-4); align-items: start; }
  .ex-price { font-size: var(--pm-font-size-4xl); font-weight: 800; letter-spacing: -0.03em; }
  .ex-feat { list-style: none; padding: 0; margin: 0; display: grid; gap: .5rem; }
  .ex-feat li::before { content: '✓'; color: var(--pm-color-success-text); font-weight: 700; margin-inline-end: .5rem; }
</style>
