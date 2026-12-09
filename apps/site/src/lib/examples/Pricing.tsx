import './Pricing.css'
import { each, state } from '#lib/reactive.ts'
import { icon } from '@prismora/icons'
import { check } from '#lib/site-icons.ts'

export function Pricing(props: { uid?: string }) {
  'use island';
  // Accepts `uid` for API parity with examples that need unique ids.
    
    const yearly = state(true);
    const plans = [
      { name: 'Starter', price: 0, desc: 'For side projects', features: ['3 projects', 'Community support', '1 GB storage'] },
      { name: 'Pro', price: 24, desc: 'For growing teams', features: ['Unlimited projects', 'Priority support', '100 GB storage', 'Custom domains'], featured: true },
      { name: 'Enterprise', price: 99, desc: 'For organisations', features: ['SSO & SCIM', 'Audit logs', 'Dedicated success manager', '99.99% SLA'] },
    ];
  return (
    <><div class="pm-stack ex-pricing s-pricing"><div class="pm-stack pm-text-center ex-intro"><h3 class="pm-text-3xl">Simple, fair pricing</h3>
<p class="pm-muted">Start free. Upgrade when you are ready.</p>
<div class="pm-cluster pm-justify-center"><pm-segmented label="Billing period" size="sm" value={yearly.value ? 'yearly' : 'monthly'} onPm-change={(e: CustomEvent<{ value: string }>) => (yearly.value = e.detail.value === 'yearly')}><pm-segment value="monthly">Monthly</pm-segment><pm-segment value="yearly">Yearly</pm-segment></pm-segmented>{' '}
<span class="pm-badge" data-tone="success">−20% yearly</span></div></div>
<div class="ex-plans">{each(plans, (p) => (<><pm-card class={`${p.featured ? ' featured' : ''}`.trim()} elevation={p.featured ? '4' : undefined} surface={p.featured ? 'gradient' : undefined}><div class="pm-stack"><div class="pm-cluster"><b class="pm-text-lg">{p.name}</b>{(p.featured) ? (<><pm-badge variant="solid" tone="secondary">Popular</pm-badge></>) : null}</div>
<p class="pm-muted pm-text-sm">{p.desc}</p>
<div><span class="ex-price">${yearly.value ? Math.round(p.price * 0.8) : p.price}</span><span class="pm-muted pm-text-sm">/ user / month</span></div>
<pm-button variant={p.featured ? 'solid' : 'soft'}>{p.price ? 'Start trial' : 'Get started'}</pm-button>
<ul class="pm-list ex-feat pm-text-sm">{each(p.features, (f) => (<><li class="pm-list-item"><span class="pm-list-start ex-tick" innerHTML={icon(check)} /><span class="pm-list-body">{f}</span></li></>))}</ul></div></pm-card></>))}</div></div></>
  )
}
