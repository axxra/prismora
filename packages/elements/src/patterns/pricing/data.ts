/**
 * Plans and prices of the pricing page. Replace `plans` with your own: the cards, the totals for a team size and
 * the comparison table are worked out from it, and the page and `behavior.ts` read nothing else.
 */
import { formatCurrency } from '../../utils/format';
/** How often a plan is billed. */
export const PERIODS = ['monthly', 'yearly'] as const;
export type Period = (typeof PERIODS)[number];

export interface Plan {
  id: 'starter' | 'pro' | 'business';
  name: string;
  tagline: string;
  /** Price per seat and month, in US dollars, for each billing period. 0 is free. */
  price: Record<Period, number>;
  /** Most seats the plan allows (the free plan is for small teams). */
  maxSeats?: number;
  popular: boolean;
  features: string[];
  cta: string;
  href: string;
  variant: 'solid' | 'outline';
  tone: 'accent' | 'neutral';
  elevation: '1' | '4';
}

export const plans: Plan[] = [
  {
    id: 'starter', name: 'Starter', tagline: 'For small teams and side projects', price: { monthly: 0, yearly: 0 }, maxSeats: 5, popular: false,
    features: ['Up to 5 people', '3 projects', 'Boards and roadmaps', 'Community support'],
    cta: 'Start free', href: '/sign-up', variant: 'outline', tone: 'neutral', elevation: '1',
  },
  {
    id: 'pro', name: 'Pro', tagline: 'For teams that ship every week', price: { monthly: 19, yearly: 15 }, popular: true,
    features: ['Unlimited projects', 'Metrics and goals', 'Automations and integrations', 'Guests and client access', 'Email support within a business day'],
    cta: 'Start a 14-day trial', href: '/sign-up', variant: 'solid', tone: 'accent', elevation: '4',
  },
  {
    id: 'business', name: 'Business', tagline: 'For organisations with security needs', price: { monthly: 39, yearly: 31 }, popular: false,
    features: ['Everything in Pro', 'Single sign-on and SCIM', 'Roles and audit log', 'Data residency', '99.9% uptime agreement'],
    cta: 'Talk to sales', href: '/contact', variant: 'outline', tone: 'neutral', elevation: '1',
  },
];

const money = (n: number) => formatCurrency(n, 'USD', 'en-US', { maximumFractionDigits: 0 });

/** What a plan card shows for a billing period and a team size. */
export function quote(plan: Plan, period: Period, seats: number): { price: string; unit: string; total: string } {
  const each = plan.price[period];
  if (!each) return { price: money(0), unit: 'free for ever', total: plan.maxSeats && seats > plan.maxSeats ? `For up to ${plan.maxSeats} people` : `${seats} ${seats === 1 ? 'person' : 'people'}, no cost` };
  const month = each * seats;
  return {
    price: money(each),
    unit: period === 'yearly' ? 'per person each month, billed yearly' : 'per person each month',
    total: period === 'yearly' ? `${money(month * 12)} a year for ${seats} people` : `${money(month)} a month for ${seats} people`,
  };
}

/** What each plan has: text, or true and false for "included" and "not included". */
export type CompareRow = { feature: string; starter: string | boolean; pro: string | boolean; business: string | boolean };
export const compare: CompareRow[] = [
  { feature: 'People', starter: 'Up to 5', pro: 'Unlimited', business: 'Unlimited' },
  { feature: 'Projects', starter: '3', pro: 'Unlimited', business: 'Unlimited' },
  { feature: 'Storage', starter: '1 GB', pro: '100 GB', business: '250 GB' },
  { feature: 'Boards and roadmaps', starter: true, pro: true, business: true },
  { feature: 'Metrics and goals', starter: false, pro: true, business: true },
  { feature: 'Automations', starter: false, pro: '1,000 runs a month', business: '20,000 runs a month' },
  { feature: 'Guests', starter: false, pro: true, business: true },
  { feature: 'Single sign-on', starter: false, pro: false, business: true },
  { feature: 'Audit log', starter: false, pro: false, business: true },
  { feature: 'Support', starter: 'Community', pro: 'Email, 1 business day', business: 'Priority, 4 hours' },
];
const yesNo = (v: unknown) => (v === true ? 'Included' : v === false ? 'Not included' : String(v));
const SEATS = 12;

/** The choice the page opens with. */
const opening: { period: Period } = { period: 'yearly' };

export const data = {
  ...opening,
  /** Where the team-size slider starts (a form value, so text). */
  seats: `${SEATS}`,
  plans: plans.map((plan) => ({ ...plan, ...quote(plan, 'yearly', SEATS) })),
  compare: compare.map((row) => ({ feature: row.feature, starter: yesNo(row.starter), pro: yesNo(row.pro), business: yesNo(row.business) })),
  compareColumns: [
    { key: 'feature', label: 'Feature', stack: 'title' as const },
    { key: 'starter', label: 'Starter', align: 'center' as const },
    { key: 'pro', label: 'Pro', align: 'center' as const },
    { key: 'business', label: 'Business', align: 'center' as const },
  ],
  faqs: [
    { question: 'Can we change plans later?', answer: 'Yes, at any time. The change applies at once, and what you paid for the days that are left counts towards the new plan.' },
    { question: 'What counts as a person?', answer: 'Anyone who can edit. Guests who only read and comment are free on every paid plan.' },
    { question: 'What happens when the trial ends?', answer: 'The workspace moves to Starter unless you add a card. Nothing is deleted.' },
    { question: 'Do you offer discounts?', answer: 'Non-profits and schools get 50% off any paid plan. Write to us with proof of status.' },
  ],
};
export type PricingData = typeof data;
