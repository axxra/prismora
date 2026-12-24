/**
 * The templates link to each other, and an app starts from several of them: what one page says of an order, a seat or a
 * price, the others say too, and every sum on a page adds up.
 */
import { describe, expect, test } from 'bun:test';
import { PATTERNS } from '../src/patterns';
import * as about from '../src/patterns/about/data';
import * as analytics from '../src/patterns/analytics/data';
import * as apiKeys from '../src/patterns/api-keys/data';
import { workspaces } from '../src/patterns/app-shell/data';
import * as article from '../src/patterns/article/data';
import * as assistant from '../src/patterns/assistant/data';
import * as auditLog from '../src/patterns/audit-log/data';
import * as billing from '../src/patterns/billing/data';
import * as blog from '../src/patterns/blog/data';
import * as board from '../src/patterns/board/data';
import * as calendar from '../src/patterns/calendar/data';
import * as cart from '../src/patterns/cart/data';
import * as catalogue from '../src/patterns/catalogue/data';
import * as changelog from '../src/patterns/changelog/data';
import * as chat from '../src/patterns/chat/data';
import * as checkout from '../src/patterns/checkout/data';
import * as customer from '../src/patterns/customer/data';
import * as dashboard from '../src/patterns/dashboard/data';
import * as files from '../src/patterns/files/data';
import * as inbox from '../src/patterns/inbox/data';
import * as invitation from '../src/patterns/invitation/data';
import * as invoice from '../src/patterns/invoice/data';
import * as landing from '../src/patterns/landing/data';
import * as notifications from '../src/patterns/notifications/data';
import * as orderDetail from '../src/patterns/order-detail/data';
import * as orders from '../src/patterns/orders/data';
import * as pricing from '../src/patterns/pricing/data';
import * as product from '../src/patterns/product/data';
import * as profile from '../src/patterns/profile/data';
import * as reports from '../src/patterns/reports/data';
import * as settings from '../src/patterns/settings/data';
import * as signIn from '../src/patterns/sign-in/data';
import * as storefront from '../src/patterns/storefront/data';
import * as team from '../src/patterns/team/data';
import * as tickets from '../src/patterns/tickets/data';
import * as tracking from '../src/patterns/tracking/data';
import * as twoFactor from '../src/patterns/two-factor/data';
import * as usage from '../src/patterns/usage/data';
import * as wallet from '../src/patterns/wallet/data';

/** The number in a text: "−$25.00" is -25. */
const number = (text: string) => Number(text.replace(/[^\d.]/g, '')) * (/^[−-]/.test(text) ? -1 : 1);
const sum = (list: number[]) => Math.round(list.reduce((a, b) => a + b, 0) * 100) / 100;
const value = (kpis: { id: string; value: string }[], id: string) => number(kpis.find((k) => k.id === id)?.value ?? '');
/** What a template shows, its markup and its data. */
const shown = PATTERNS.map((p) => ({ id: p.id, text: p.html }));
/** Every place in all pages that matches, as "page: match". */
const found = (what: RegExp) => shown.flatMap(({ id, text }) => [...text.matchAll(what)].map((m) => `${id}: ${m[0].trim()}`));

describe('orders', () => {
  const newest = orders.orders[0];

  test('what a customer spent leaves out what is still to be paid, in the number and on the chart', () => {
    const spent = customer.orders.filter((o) => ['Paid', 'Shipped'].includes(o.status)).reduce((n, o) => n + o.total, 0);
    expect(number(customer.data.stats.find((s) => s.id === 'value')!.value)).toBe(spent);
    expect(customer.data.spend.reduce((n, month) => n + month, 0)).toBe(spent);
  });

  test('the dashboard and the customer show the orders of the list', () => {
    const pick = (o: { id: string; status: string; total: number }) => ({ id: o.id, status: o.status, total: o.total });
    expect(dashboard.recentOrders.map((o) => ({ ...pick(o), customer: o.customer }))).toEqual(orders.orders.slice(0, dashboard.recentOrders.length).map((o) => ({ ...pick(o), customer: o.customer })));
    const theirs = orders.orders.filter((o) => o.customer === customer.customer.name);
    expect(theirs.length).toBeGreaterThan(0);
    for (const o of theirs) expect(customer.orders.find((x) => x.id === o.id)).toMatchObject({ date: o.date, status: o.status, items: o.items, total: o.total });
  });

  test('the order page is the newest of them, and its amounts add up', () => {
    const { order, items, totals, total, itemCount } = orderDetail.data;
    expect(newest).toMatchObject({ id: order.id, customer: orderDetail.data.customer.name, total: number(total), items: number(itemCount) });
    expect(items.map((i) => i.quantity * i.price)).toEqual(items.map((i) => i.total));
    expect(number(totals[0]?.value ?? '')).toBe(sum(items.map((i) => i.total)));
    expect(sum(totals.map((t) => number(t.value)))).toBe(number(total));
    expect(sum(items.map((i) => i.quantity))).toBe(number(itemCount));
    expect(orderDetail.data.customer.orders).toStartWith(`${customer.orders.length} orders`);
  });

  test('the invoice is for one of them, and its amounts add up', () => {
    const { lines, totals, total } = invoice.data;
    expect(orders.orders.find((o) => o.id === invoice.data.invoice.order)).toMatchObject({ total: number(total) });
    expect(lines.map((l) => l.quantity * l.unit)).toEqual(lines.map((l) => l.amount));
    expect(number(totals[0]?.value ?? '')).toBe(sum(lines.map((l) => l.amount)));
    expect(sum(totals.map((t) => number(t.value)))).toBe(number(total));
  });

  test('every order, ticket and invoice that a page names is on the page that lists them', () => {
    const known = new Set([...orders.orders.map((o) => o.id), ...customer.orders.map((o) => o.id), ...tickets.tickets.map((t) => t.id), ...billing.invoices.map((i) => i.id), ...orders.orders.map((o) => `INV-${o.id.slice(1)}`)]);
    const unknown = shown.flatMap(({ id, text }) => [...text.matchAll(/(?<![\w&])#\d{4}\b|\bINV-\d+\b/g)].map((m) => m[0]).filter((name) => !known.has(name)).map((name) => `${id}: ${name}`));
    expect([...new Set(unknown)]).toEqual([]);
  });
});

describe('numbers over time', () => {
  test('the charts of the dashboard and of the reports add up to the numbers above them', () => {
    for (const p of Object.values(dashboard.periods)) {
      expect([sum(p.revenue), sum(p.channels.values)], p.label).toEqual([value(p.kpis, 'revenue'), value(p.kpis, 'revenue')]);
      expect(sum(p.orders), p.label).toBe(value(p.kpis, 'orders'));
    }
    for (const p of Object.values(reports.periods)) {
      expect([sum(p.revenue), sum(p.channels)], p.label).toEqual([value(p.kpis, 'revenue'), value(p.kpis, 'revenue')]);
      expect(p.funnel.at(-1), p.label).toBe(value(p.kpis, 'orders'));
      // The heat map rounds each hour, so its sum is only near the orders.
      expect(Math.abs(sum(p.heat.flat()) / value(p.kpis, 'orders') - 1), p.label).toBeLessThan(0.02);
    }
  });

  test('both pages say the same of the same period', () => {
    for (const id of ['30d', '12m'] as const) {
      for (const kpi of ['revenue', 'orders']) expect(value(reports.periods[id].kpis, kpi), `${id} ${kpi}`).toBe(value(dashboard.periods[id].kpis, kpi));
      expect(reports.periods[id].channels, id).toEqual(dashboard.periods[id].channels.values);
    }
  });

  test('the changes above the list of orders are those of the last 30 days on the dashboard', () => {
    const change = (list: { id: string; delta: string; trend: string }[], id: string) => { const one = list.find((k) => k.id === id); return [id, one?.delta, one?.trend]; };
    const ids = ['orders', 'revenue', 'refunds'];
    expect(ids.map((id) => change(orders.stats(orders.orders), id))).toEqual(ids.map((id) => change(dashboard.periods['30d'].kpis, id)));
  });

  test('the margin of a month is that of its halves, and theirs is that of their weeks', () => {
    const { '30d': weeks, '90d': halves, '12m': months } = reports.periods;
    /** The margin of these parts of a period together, by what each sold. */
    const margin = (p: typeof weeks, from: number, to: number) => {
      const sold = p.revenue.slice(from, to);
      return sold.reduce((n, revenue, i) => n + revenue * (p.margin[from + i] ?? 0), 0) / sum(sold);
    };
    for (const [i, month] of ['Sep', 'Oct', 'Nov'].entries()) expect(Math.abs(margin(halves, 2 * i, 2 * i + 2) - (months.margin[months.labels.indexOf(month)] ?? 0)), month).toBeLessThan(0.1);
    for (const i of [0, 1]) expect(Math.abs(margin(weeks, 2 * i, 2 * i + 2) - (halves.margin.at(i - 2) ?? 0)), halves.labels.at(i - 2)).toBeLessThan(0.1);
    expect(weeks.summary).toEndWith(`a margin of about ${Math.round(margin(weeks, 0, weeks.revenue.length))}%.`);
  });

  test('the bars of the funnel show the numbers under them', () => {
    for (const p of Object.values(analytics.periods)) {
      expect(p.funnel.map((step) => step.share), p.label).toEqual([100, ...p.funnel.slice(1).map((step) => Number.parseFloat(step.note))]);
    }
  });

  test('the goals and the tasks of the dashboard follow from its charts', () => {
    const { '30d': month, '12m': year } = dashboard.periods;
    const goal = dashboard.goals.find((g) => g.label === 'Revenue');
    const [made = 0, of = 0] = (goal?.target ?? '').split(' of ').map(number);
    expect(made).toBeCloseTo((sum(year.revenue.slice(year.labels.indexOf('Oct'))) + (month.revenue.at(-1) ?? 0)) / 1000, 1);
    expect(goal?.value).toBe(Math.round((made / of) * 100));
    const left = number(dashboard.tasks.find((t) => t.id === 'stock')?.note.match(/\d+ left: about two days/)?.[0] ?? '');
    expect(Math.round((left * 30) / number(month.products.find((p) => p.name === 'Aurora desk lamp')?.sold ?? ''))).toBe(2);
  });
});

describe('answers and charts', () => {
  test('the assistant answers with the numbers of the overview', () => {
    const { kpis, products } = dashboard.periods['30d'];
    const summary = assistant.answerFor('Summarise the sales');
    for (const { value: now, delta } of kpis.filter((k) => k.id !== 'conversion')) expect(summary).toContain(JSON.stringify({ value: now, delta }).slice(1, -1));
    const top = products.slice(0, 3).map((p) => ({ product: p.name, sold: number(p.sold), share: p.share / 100 }));
    expect(assistant.answerFor('Top products')).toContain(JSON.stringify(top));
  });

  test('the wallet: the chart shows what the budget counts, also after a payment', () => {
    const { data, spending, transactions } = wallet;
    expect(data.spentText).toStartWith(wallet.money(data.spent));
    // The chart rounds each category to whole dollars.
    expect(Math.abs(sum(data.amounts) - data.spent)).toBeLessThan(data.amounts.length / 2);
    const paid = spending([...transactions, { id: 'new', title: 'Grace Hopper', category: 'Transfer', day: 'Today', time: '10:00', amount: -20.55, card: 'everyday', icon: 'arrow-up-right', tone: 'accent' }]);
    expect(paid.total).toBe(sum([data.spent, 20.55]));
    expect(paid.values[paid.labels.indexOf('Transfer')]).toBe(21);
  });
});

describe('the plan', () => {
  test('seats: the members and the invitations are what billing and usage count', () => {
    const used = team.members.length + team.invitations.length;
    expect([billing.subscription.used, usage.periods.month.used.seats]).toEqual([used, used]);
    expect([billing.subscription.seats, usage.quotas.seats.limit]).toEqual([team.SEATS, team.SEATS]);
  });

  test('prices and limits are those of the pricing page', () => {
    for (const plan of billing.plans) expect(pricing.plans.find((p) => p.id === plan.value)?.price, plan.label).toEqual({ monthly: plan.monthly, yearly: plan.yearly });
    const limit = (feature: string) => number(String(pricing.compare.find((row) => row.feature === feature)?.business));
    expect([usage.quotas.storage.limit, usage.quotas.runs.limit]).toEqual([limit('Storage'), limit('Automations')]);
  });

  test('the last seat was left when the last person joined', () => {
    const at = (title: string) => notifications.notifications.findIndex((n) => n.title === title);
    expect(notifications.notifications[at('One seat is left')]?.text).toStartWith(team.data.seatsText.replace(' used', ''));
    expect(at('One seat is left')).toBeLessThan(at('Barbara joined the team'));
  });

  test('when a plan ends the workspace moves to Starter, and nothing is deleted', () => {
    const says = shown.filter(({ text }) => text.includes('workspace moves to Starter'));
    expect(says.map(({ id }) => id).sort()).toEqual(['billing', 'help', 'pricing']);
    expect(says.filter(({ text }) => !text.includes('Nothing is deleted'))).toEqual([]);
    // A plan can be changed at any time, on the day.
    expect(found(/[Tt]he change applies [^.;,]*/g).map((f) => f.toLowerCase()).sort()).toEqual(['billing: the change applies at once', 'pricing: the change applies at once']);
  });

  test('the mail about an invoice gives its amount, and a day of payment that is still to come', () => {
    const due = billing.invoices.find((i) => i.status === 'Due');
    const mail = inbox.messages.map((m) => m.body.join(' ')).find((text) => text.startsWith(`Invoice ${due?.id} `)) ?? '';
    expect(mail).toContain(`for ${billing.money(due?.amount ?? 0, 2)}`);
    // The samples are of 9 December.
    expect(Number(/on December (\d+)/.exec(mail)?.[1])).toBeGreaterThan(9);
  });

  test('billing shows what the usage page shows for this month', () => {
    const { used } = usage.periods.month;
    const inBilling = (id: string) => billing.data.usage.find((u) => u.id === id)?.text;
    expect(inBilling('seats')).toBe(`${used.seats} of ${usage.quotas.seats.limit}`);
    expect(inBilling('storage')).toBe(`${used.storage} of ${usage.quotas.storage.limit} GB`);
    expect(inBilling('runs')).toBe(`${used.runs.toLocaleString('en-US')} of ${usage.quotas.runs.limit.toLocaleString('en-US')}`);
    expect(inBilling('requests')).toBe(usage.data.meters.find((m) => m.key === 'requests')?.text);
    for (const p of Object.values(usage.periods)) {
      expect(sum(p.requests), `${p.label}: the chart`).toBe(p.used.requests);
      expect({ requests: sum(p.projects.map((x) => x.requests)), runs: sum(p.projects.map((x) => x.runs)), storage: sum(p.projects.map((x) => x.storage)) }, p.label).toEqual({ requests: p.used.requests, runs: p.used.runs, storage: p.used.storage });
    }
  });
});

describe('the product and its workspace', () => {
  test('what a plan includes is the same on every page', () => {
    const plans = pricing.plans.map((p) => p.name);
    expect(workspaces.filter((w) => !plans.includes(w.plan))).toEqual([]);
    expect(plans).toContain(/From (\w+),/.exec(customer.activity.find((a) => a.heading.startsWith('Upgraded'))?.text ?? '')?.[1] ?? '');
    const fast = found(/[^.>"]*within four hours/g);
    expect(fast.length).toBeGreaterThan(2);
    expect(fast.filter((promise) => !promise.includes('on the Business plan'))).toEqual([]);
    expect(found(/kept for (?:\d+ days|a year)/g)).toEqual(['features', 'audit-log'].map((id) => `${id}: kept for ${auditLog.data.retention} days`));
    // What a plan has is on no invoice.
    const features = pricing.compare.map((row) => row.feature.toLowerCase());
    expect(billing.invoices.filter((i) => features.some((feature) => i.period.toLowerCase().includes(feature)))).toEqual([]);
  });

  test('a new password needs the same length wherever one is chosen', () => {
    const lengths = found(/at least \d+ characters/gi);
    expect(lengths.length).toBeGreaterThan(3);
    expect(lengths.filter((l) => !l.endsWith('least 12 characters'))).toEqual([]);
  });

  test('the person, the workspace, its keys and its storage', () => {
    expect([settings.profile.bio, settings.profile.email, twoFactor.data.account]).toEqual([profile.person.bio, profile.person.email, profile.person.email]);
    const { workspace, members } = invitation.data.invite;
    expect(members).toBe(`${workspaces.find((w) => w.name.startsWith(workspace))?.members} members`);
    const named = notifications.notifications.flatMap((n) => /^Key "(.+)" was created/.exec(n.text)?.[1] ?? []);
    expect(apiKeys.keys.map((k) => k.name)).toEqual(expect.arrayContaining(named));
    expect(files.data.storage.text).toBe(`${usage.periods.month.used.storage} GB of ${usage.quotas.storage.limit} GB`);
  });

  test('a person has the same work on every page, and who is quoted as a customer has another name', () => {
    const work = new Map(about.team.map((m) => [m.name, m.role.toLowerCase()]));
    const said = [profile.person, ...profile.team, article.post, blog.featured, ...chat.conversations.map((c) => ({ name: c.name, role: c.about.split(' · ')[0] ?? '' }))]
      .map((one) => ({ name: 'author' in one ? one.author : one.name, role: one.role.toLowerCase() }));
    const known = said.filter(({ name }) => work.has(name));
    expect(known.length).toBeGreaterThan(6);
    expect(known.filter(({ name, role }) => work.get(name) !== role)).toEqual([]);
    const staff = new Set([...about.team, ...team.members].map((m) => m.name));
    expect([...landing.data.quotes, signIn.data.quote].filter(({ name }) => staff.has(name))).toEqual([]);
    const company = billing.details.company.replace(/ Ltd$/, '');
    expect([...new Set(found(/© 2026 Lumen[\w ]*/g).map((f) => f.split('2026 ')[1]))]).toEqual([company]);
    expect(wallet.transactions.find((t) => t.title.startsWith('Salary'))?.title).toBe(`Salary, ${company}`);
  });

  test('a person has one address on every page, and a customer one of its own', () => {
    const addresses = new Map<string, Set<string>>();
    const mails = inbox.messages.map((m) => ({ name: m.from, email: m.email, customer: m.label === 'Customer' }));
    const staff = [...team.members, ...auditLog.entries.map((e) => ({ name: e.actor, email: e.email })), ...mails.filter((m) => !m.customer), inbox.data.me, { ...profile.person }, { ...settings.profile }];
    for (const { name, email } of staff) addresses.set(name, (addresses.get(name) ?? new Set()).add(email));
    expect([...addresses].filter(([, list]) => list.size > 1).map(([name, list]) => [name, ...list])).toEqual([]);
    expect(mails.filter((m) => m.customer && m.email.endsWith('@lumen.example'))).toEqual([]);
    // Nobody writes to themselves.
    expect(mails.filter((m) => m.name === inbox.data.me.name)).toEqual([]);
  });

  test('roles: a ticket and the choice of a role say what the table of the team page says', () => {
    const [asked, answer] = tickets.threads['#1046'] ?? [];
    const names = new Set<string>(team.roles.map((r) => r.value));
    expect(/only see (\w+) and (\w+)/.exec(asked?.text ?? '')?.slice(1).filter((role) => !names.has(role))).toEqual([]);
    expect(found(/The owner is changed in \w+/g)).toEqual(['team: The owner is changed in Billing']);
    expect(answer?.text).toContain('one owner, who can hand it over in Billing');
    const pays = team.permissions.find((p) => p.permission.includes('pay'));
    expect([pays?.admin, team.roles.find((r) => r.value === 'Admin')?.description.includes('billing')]).toEqual([false, false]);
  });

  test('a project has as many tasks on the profile as on its board', () => {
    const done = board.tasks.filter((t) => t.column === 'done').length;
    const last = new Date(board.tasks.map((t) => t.due).sort().at(-1) ?? '').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
    expect(profile.projects.find((p) => p.name === 'Website relaunch')).toMatchObject({ text: `${done} of ${board.tasks.length} tasks · due ${last}`, progress: Math.round((done / board.tasks.length) * 100) });
  });

  test('the posts that an article names are in the blog, which starts with the article', () => {
    const { lead, title, author, role, date, minutes, category } = article.post;
    expect(blog.featured).toMatchObject({ title, author, role, date, minutes, category, excerpt: lead });
    const pick = (post: { title: string; category: string; minutes: string }) => ({ title: post.title, category: post.category, minutes: post.minutes });
    expect(blog.posts.map(pick)).toEqual(expect.arrayContaining(article.related.map(pick)));
  });

  test('the next version in the calendar is the one after the latest release', () => {
    const [major, minor] = (changelog.releases[0]?.version ?? '').split('.');
    expect(calendar.events.map((e) => e.title)).toContain(`Version ${major}.${Number(minor) + 1} release`);
  });

  test('every field of a form has a name, so the form holds all that was typed; the fields of a card have none', () => {
    const FIELD = /<pm-(?:input|textarea|select|combobox|checkbox|checkbox-group|switch|radio-group|segmented|number-input|phone-input|pin-input|date-picker|time-picker|file-upload|rating)\s[^>]*>/g;
    const fields = PATTERNS.flatMap((p) => [...p.html.matchAll(/<form[\s\S]*?<\/form>/g)].flatMap(([form]) => [...form.matchAll(FIELD)].map(([tag]) => ({ id: p.id, tag }))));
    expect(fields.length).toBeGreaterThan(100);
    // The numbers of a card go to the payment provider: a form that is sent as it stands leaves them out.
    const card = ({ tag }: { tag: string }) => tag.includes('autocomplete="cc-');
    const named = ({ tag }: { tag: string }) => / name="[^"]+"/.test(tag);
    expect(fields.filter((field) => !card(field) && !named(field) && !field.tag.includes(' readonly'))).toEqual([]);
    expect(fields.filter((field) => card(field) && named(field))).toEqual([]);
  });

  test('a form that takes a new password says whose it is, so a password manager keeps it under the right name', () => {
    const forms = PATTERNS.flatMap((p) => [...p.html.matchAll(/<form[\s\S]*?<\/form>/g)].map(([form]) => ({ id: p.id, form })));
    const taking = forms.filter(({ form }) => form.includes('autocomplete="new-password"'));
    expect(taking.length).toBeGreaterThan(3);
    expect(taking.filter(({ form }) => !/type="email"[^>]*autocomplete="(username|email)"/.test(form)).map(({ id }) => id)).toEqual([]);
  });

  test('the limit of an upload is written once, by the field itself', () => {
    const fields = PATTERNS.flatMap((p) => (p.html.match(/<pm-file-upload[^>]*>/g) ?? []).map((field) => `${p.id}: ${field}`));
    expect(fields.length).toBeGreaterThan(1);
    // "up to 5 MB" comes from max-size, so that is a whole number of megabytes and the hint names no size.
    expect(fields.filter((field) => /hint="[^"]*\d ?[KMG]B/.test(field) || Number(/max-size="(\d+)"/.exec(field)?.[1]) % 1_000_000 !== 0)).toEqual([]);
  });

  test('an address belongs to nobody', () => {
    const own = /example\.com|company\.com/;
    expect([...new Set(found(/[\w.-]*\b[\w-]+\.(?:com|net|org|io|app|dev|shop|co)\b/g))].filter((address) => !own.test(address))).toEqual([]);
  });
});

describe('the store', () => {
  const [bag] = cart.lines;

  test('the bag costs the same on every page', () => {
    const large = product.sizes.find((s) => s.value === product.data.size);
    const inStore = storefront.products.find((p) => p.name === bag?.name);
    const inList = catalogue.products.find((p) => p.name === bag?.name && p.colour === product.data.colour);
    expect([product.data.name, large?.price, inStore?.price, inList?.price]).toEqual([bag?.name, bag?.price, bag?.price, bag?.price]);
    expect([inStore?.rating, inList?.rating]).toEqual([product.data.average, product.data.average]);
    expect(storefront.departments.find((d) => d.id === 'bags')?.count).toBe(`${catalogue.products.length} styles`);
  });

  test('the checkout and the parcel hold what was in the cart', () => {
    const what = (list: { name: string; price: number; quantity: number }[]) => list.map((l) => [l.name, l.price, l.quantity]);
    expect(what(checkout.lines)).toEqual(what(cart.lines));
    expect(tracking.items.map((i) => [i.name, number(i.price)])).toEqual(cart.lines.map((l) => [l.name, l.price * l.quantity]));
    expect([checkout.data.total, tracking.data.total]).toEqual([cart.data.total, cart.data.total]);
    expect([checkout.data.shipping, tracking.data.shipping]).toEqual([cart.data.delivery, cart.data.delivery]);
    const items = sum(cart.lines.map((l) => l.quantity));
    expect([storefront.data.cart, catalogue.data.cart, product.data.cart]).toEqual([items, items, items]);
  });

  test('offers that a page makes are what the cart gives', () => {
    expect(cart.codes[storefront.data.promoCode]).toBeGreaterThan(0);
    const from = shown.flatMap(({ id, text }) => [...text.matchAll(/[Ff]ree delivery (?:from|over) \$(\d+)/g)].map((m) => [id, Number(m[1])]));
    expect(from.length).toBeGreaterThan(0);
    expect(from.filter(([, amount]) => amount !== cart.FREE_FROM)).toEqual([]);
  });

  test('the number the checkout gives is the parcel that can be tracked', async () => {
    const text = '';
    const { order } = await checkout.pay({ email: text, name: text, address: text, city: text, postcode: text, country: text, delivery: text, neighbour: false });
    expect(order).toBe(tracking.data.order);
  });
});
