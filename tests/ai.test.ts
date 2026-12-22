/**
 * <pm-ai-response> in a real page: Markdown and components are drawn, nothing in an answer becomes markup or script,
 * a streamed answer ends as the same page as a whole one without rebuilding what is finished, and buttons,
 * suggestions and forms report to the app.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { launch, serve } from './serve';

setDefaultTimeout(30_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
let page: Page;
const errors: string[] = [];

type Answer = HTMLElement & { value?: string; ui?: unknown; streaming?: boolean; images?: string; problems: string[]; updateComplete: Promise<unknown>; write(text: string): void };
/** Set an answer and wait until it is drawn. */
const show = (value: string, id = 'a') => page.evaluate(async ([id, value]) => {
  const el = document.getElementById(id!) as Answer;
  Object.assign(el, { value, ui: undefined, streaming: false, images: 'on' });
  await el.updateComplete;
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
}, [id, value] as const);
const ui = (json: unknown) => `\`\`\`ui\n${JSON.stringify(json)}\n\`\`\``;

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
  page = await (await browser.newContext({ viewport: { width: 1000, height: 900 } })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.port}/tests/fixtures/ai.html`);
  await page.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready);
  await page.evaluate(() => {
    const w = window as unknown as { __actions: unknown[] };
    w.__actions = [];
    document.getElementById('a')!.addEventListener('pm-action', (e) => w.__actions.push((e as CustomEvent).detail));
  });
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });
beforeEach(() => { errors.length = 0; });

describe('pm-ai-response', () => {
  test('Markdown: headings under the page heading, emphasis, links, lists, notes, tables and code', async () => {
    await show(['# Result', '', 'Revenue is **up** and `stable`. See [the report](/docs) or [the source](https://example.com/data).', '', '- [x] Checked', '- [ ] Open', '',
      '> [!WARNING]', '> Numbers are preliminary.', '', '| Month | Sales |', '| :-- | --: |', '| Jan | 12 |', '', '```ts', 'const a = 1;', '```', '', '```python', 'print(1)', '```'].join('\n'));
    const seen = await page.evaluate(() => {
      const el = document.getElementById('a')!;
      const link = (text: string) => [...el.querySelectorAll('a')].find((a) => a.textContent === text)!;
      return {
        sections: [...el.children].map((c) => c.className),
        heading: el.querySelector('h3')?.textContent, h1: el.querySelectorAll('h1, h2').length,
        strong: el.querySelector('strong')?.textContent, code: el.querySelector('p code')?.textContent,
        inside: [link('the report').getAttribute('href'), link('the report').target, link('the report').rel],
        outside: [link('the source').getAttribute('href'), link('the source').target, link('the source').rel],
        tasks: [...el.querySelectorAll<HTMLInputElement>('.pm-ai-tasks input')].map((i) => [i.checked, i.disabled, i.getAttribute('aria-label')]),
        note: [el.querySelector('pm-alert')?.getAttribute('tone'), el.querySelector('pm-alert')?.getAttribute('heading'), el.querySelector('pm-alert')?.textContent?.trim()],
        table: [el.querySelector('.pm-scroll-x')?.getAttribute('tabindex'), el.querySelector('.pm-scroll-x')?.getAttribute('aria-label'), el.querySelector('th')?.textContent, el.querySelector('td.pm-text-end')?.textContent],
        block: [(el.querySelector('pm-code-block') as HTMLElement & { code: string }).code, el.querySelector('pm-code-block')?.getAttribute('language')],
        // A language the highlighter does not know is shown as text, under its own name.
        other: [...el.querySelectorAll('pm-code-block')].map((b) => [b.getAttribute('language'), b.getAttribute('label')])[1],
        problems: (el as Answer).problems,
      };
    });
    expect(seen).toEqual({
      sections: ['pm-prose'], heading: 'Result', h1: 0, strong: 'up', code: 'stable',
      inside: ['/docs', '', ''], outside: ['https://example.com/data', '_blank', 'noopener noreferrer'],
      tasks: [[true, true, 'Done'], [false, true, 'To do']],
      note: ['warning', 'Warning', 'Numbers are preliminary.'],
      table: ['0', 'Table: Month, Sales', 'Month', '12'],
      block: ['const a = 1;', 'js'], other: ['text', 'python'], problems: [],
    });
    expect(errors).toEqual([]);
  });

  test('components: a ui block becomes Prismora elements, between the text sections', async () => {
    await show(['Here are the numbers.', '', ui({ type: 'grid', children: [
      { type: 'stat', label: 'Revenue', value: '$48,200', delta: '+12%', trend: 'up' },
      { type: 'card', heading: 'Plan', children: ['Costs **fell**.', { type: 'badge', text: 'New', tone: 'success' }] },
    ] }), '', ui([
      { type: 'chart', kind: 'bar', label: 'Sales by month', labels: ['Jan', 'Feb'], values: [3, 5] },
      { type: 'table', label: 'Orders', columns: [{ key: 'id', label: 'Order' }, { key: 'total', label: 'Total', type: 'currency', currency: 'USD', align: 'end' }], rows: [{ id: 'A-1', total: 20 }, { id: 'A-2', total: 35.5 }] },
      { type: 'tabs', label: 'Views', children: [{ type: 'tab', label: 'One', children: ['First view'] }, { type: 'tab', label: 'Two', children: ['Second view'] }] },
      { type: 'steps', current: 1, items: [{ label: 'Order' }, { label: 'Pay' }, { label: 'Ship' }] },
      { type: 'details', items: [{ label: 'Status', value: '**Paid**' }] },
    ]), '', 'That is all.'].join('\n'));
    await page.waitForTimeout(300);
    const seen = await page.evaluate(() => {
      const el = document.getElementById('a')!;
      const q = <T extends HTMLElement = HTMLElement>(s: string) => el.querySelector<T>(s)!;
      return {
        sections: [...el.children].map((c) => c.className),
        grid: q('.pm-grid').getAttribute('data-ui'),
        stat: ['label', 'value', 'delta', 'trend'].map((a) => q('pm-stat').getAttribute(a)),
        card: [q('pm-card').getAttribute('heading'), q('pm-card strong').textContent, q('pm-card pm-badge').getAttribute('tone'), q('pm-card pm-badge').textContent],
        chart: [q('pm-chart').getAttribute('type'), (q('pm-chart') as HTMLElement & { labels: string[]; values: number[] }).labels, (q('pm-chart') as HTMLElement & { values: number[] }).values, !!q('pm-chart').shadowRoot?.querySelector('svg')],
        table: [(q('pm-table') as HTMLElement & { rows: unknown[] }).rows.length, /A-2/.test(q('pm-table').shadowRoot?.textContent ?? ''), /\$35\.50/.test(q('pm-table').shadowRoot?.textContent ?? '')],
        tabs: [el.querySelectorAll('pm-tab').length, el.querySelectorAll('pm-tab-panel').length, q('pm-tab').textContent],
        steps: [q('pm-steps').getAttribute('current'), el.querySelectorAll('pm-step').length],
        details: [q('pm-description-item').getAttribute('label'), q('pm-description-item strong').textContent],
        problems: (el as Answer).problems,
      };
    });
    expect(seen).toEqual({
      sections: ['pm-prose', 'pm-ai-ui', 'pm-ai-ui', 'pm-prose'], grid: 'grid',
      stat: ['Revenue', '$48,200', '+12%', 'up'], card: ['Plan', 'fell', 'success', 'New'],
      chart: ['bar', ['Jan', 'Feb'], [3, 5], true], table: [2, true, true], tabs: [2, 2, 'One'], steps: ['1', 3], details: ['Status', 'Paid'], problems: [],
    });
    // Nothing is wider than the answer.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(errors).toEqual([]);
  });

  test('an answer is not trusted: markup stays text, scripts never run, unsafe addresses and unknown components are left out', async () => {
    await show(['<img src=x onerror="window.__xss=1"> <script>window.__xss=2</script> <b>bold?</b>', '',
      '[click](javascript:window.__xss=3) and [data](data:text/html,<script>window.__xss=4</script>) ![pic](javascript:window.__xss=5)', '',
      ui([
        { type: 'script', text: 'window.__xss=6' },
        { type: 'text', text: '<img src=x onerror="window.__xss=7">', onclick: 'window.__xss=8', style: 'position:fixed;inset:0' },
        { type: 'button', label: 'Go', href: 'javascript:window.__xss=9' },
        { type: 'button', label: 'Tabbed', href: 'java\tscript:window.__xss=10' },
        { type: 'image', src: 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9IndpbmRvdy5fX3hzcz0xMSI+', alt: 'svg' },
        { type: 'markdown', text: '<iframe src="javascript:window.__xss=12"></iframe>' },
        { type: 'table', label: '<script>window.__xss=13</script>', columns: [{ key: 'a', label: '<img src=x onerror="window.__xss=14">' }], rows: [{ a: '<img src=x onerror="window.__xss=15">' }] },
      ])].join('\n'));
    await page.waitForTimeout(400);
    for (const button of await page.locator('#a pm-button').all()) await button.click();
    const seen = await page.evaluate(() => {
      const el = document.getElementById('a')!;
      const all = [el, ...el.querySelectorAll('*')];
      return {
        xss: (window as unknown as { __xss?: number }).__xss,
        forbidden: all.filter((n) => ['script', 'img', 'iframe', 'b', 'object', 'embed', 'style', 'link'].includes(n.localName)).map((n) => n.localName),
        handlers: all.flatMap((n) => [...n.attributes]).filter((a) => /^on/i.test(a.name) || a.name === 'style' || /javascript:|data:text/i.test(a.value)).map((a) => `${a.name}=${a.value}`),
        links: [...el.querySelectorAll('a')].length,
        text: el.textContent,
        hrefs: [...el.querySelectorAll('pm-button')].map((b) => b.getAttribute('href')),
        problems: (el as Answer).problems.length,
      };
    });
    expect(seen.xss).toBeUndefined();
    expect(seen.forbidden).toEqual([]);
    expect(seen.handlers).toEqual([]);
    expect(seen.links).toBe(0);
    expect(seen.text).toContain('<img src=x onerror="window.__xss=1">');
    expect(seen.text).toContain('<b>bold?</b>');
    expect(seen.text).toContain('click');
    expect(seen.hrefs).toEqual([null, null]);
    expect(seen.problems).toBeGreaterThanOrEqual(5);
    expect(errors).toEqual([]);
  });

  test('images: off leaves pictures out; allowUrl decides about every address', async () => {
    // Inline pictures: nothing is fetched, so no late "failed to load" lands in a later test.
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
    const answer = `![A chart](${png}) [docs](https://example.com/x)\n\n${ui({ type: 'avatar', name: 'Ada Lovelace', src: png })}`;
    const count = () => page.evaluate(() => { const el = document.getElementById('b')!; return [el.querySelectorAll('img').length, el.querySelector('pm-avatar')?.getAttribute('src') ?? null, el.querySelectorAll('a').length]; });
    await page.evaluate(async (answer) => { const el = document.getElementById('b') as Answer; el.images = 'off'; el.value = answer; await el.updateComplete; }, answer);
    expect(await count()).toEqual([0, null, 1]);
    await page.evaluate(async () => { const el = document.getElementById('b') as Answer & { allowUrl?: (url: string, kind: string) => boolean }; el.images = 'on'; el.allowUrl = (url, kind) => kind === 'image'; await el.updateComplete; });
    expect(await count()).toEqual([1, png, 0]);
    await page.evaluate(async () => { const el = document.getElementById('b') as Answer & { allowUrl?: unknown }; el.allowUrl = undefined; el.value = ''; await el.updateComplete; });
    expect(errors).toEqual([]);
  });

  test('streaming: what is finished is kept, unfinished components wait, and the end equals the whole answer', async () => {
    const answer = ['## Sales', '', 'Sales **rose** in every month.', '', ui([
      { type: 'chart', kind: 'line', label: 'Sales', labels: ['Jan', 'Feb', 'Mar'], values: [3, 5, 8] },
      { type: 'card', heading: 'Summary', children: [{ type: 'text', text: 'Best month: **March**.' }, { type: 'stat', label: 'Total', value: '16' }] },
    ]), '', '1. Keep the price', '2. Add stock', '', 'Done.'].join('\n');
    const streamed = await page.evaluate(async (answer) => {
      const el = document.getElementById('a') as Answer;
      el.value = '';
      el.streaming = true;
      await el.updateComplete;
      const seen = { busy: el.getAttribute('aria-busy'), pending: false, cardEarly: false, statEarly: false, chartRebuilt: 0, firstParagraphRebuilt: 0, halfChart: false };
      let chart: Element | null = null;
      let first: Element | null = null;
      for (let at = 0; at < answer.length; at += 5) {
        el.write(answer.slice(at, at + 5));
        await el.updateComplete;
        const now = el.querySelector('pm-chart');
        if (chart && now !== chart) seen.chartRebuilt++;
        chart ??= now;
        // A chart is drawn only once all of it has arrived.
        if (now && (now as HTMLElement & { labels?: string[] }).labels?.length !== 3) seen.halfChart = true;
        const p = el.querySelector('p');
        if (first && p !== first) seen.firstParagraphRebuilt++;
        if (p?.textContent === 'Sales rose in every month.' && el.querySelector('.pm-ai-ui')) first ??= p;
        seen.pending ||= !!el.querySelector('.pm-ai-pending');
        // A card shows while its content still arrives; the stat inside it only when it is whole.
        if (el.querySelector('pm-card') && !el.querySelector('pm-stat')) seen.cardEarly = true;
        if (el.querySelector('pm-stat') && el.querySelector('pm-stat')!.getAttribute('value') !== '16') seen.statEarly = true;
      }
      el.streaming = false;
      await el.updateComplete;
      const shape = (root: Element) => [...root.querySelectorAll('*')].map((n) => `${n.localName}${n.getAttribute('data-ui') ? `:${n.getAttribute('data-ui')}` : ''}`).join(' ');
      return { ...seen, after: [el.getAttribute('aria-busy'), !!el.querySelector('.pm-ai-pending')], shape: shape(el), text: el.textContent, problems: el.problems };
    }, answer);
    await show(answer, 'b');
    const whole = await page.evaluate(() => {
      const el = document.getElementById('b')!;
      return { shape: [...el.querySelectorAll('*')].map((n) => `${n.localName}${n.getAttribute('data-ui') ? `:${n.getAttribute('data-ui')}` : ''}`).join(' '), text: el.textContent };
    });
    expect(streamed).toMatchObject({ busy: 'true', pending: true, cardEarly: true, statEarly: false, chartRebuilt: 0, firstParagraphRebuilt: 0, halfChart: false, after: [null, false], problems: [] });
    expect(streamed.shape).toBe(whole.shape);
    expect(streamed.text).toBe(whole.text);
    expect(whole.shape).toContain('pm-chart:chart');
    expect(errors).toEqual([]);
  });

  test('duplicate fields retain separate edits through an unchanged card and a changed card', async () => {
    const kept = await page.evaluate(async () => {
      const el = document.querySelector<Answer>('#b')!;
      const form = { type: 'form', action: 'save', children: [{ type: 'input', name: 'note', label: 'Note' }] };
      const card = { type: 'card', heading: 'Notes', children: [form, form] };
      Object.assign(el, { value: '', ui: [card] });
      await el.updateComplete;
      const fields = () => [...el.querySelectorAll<HTMLElement & { value: string }>('pm-input')];
      const initial = fields();
      initial.forEach((input, i) => { input.value = String(i + 1); });
      el.ui = [card, { type: 'divider' }];
      await el.updateComplete;
      el.ui = [{ ...card, heading: 'Notes updated' }];
      await el.updateComplete;
      const result = fields().map((field, i) => [field === initial[i], field.value]);
      el.ui = undefined;
      await el.updateComplete;
      return result;
    });
    expect(kept).toEqual([[true, '1'], [true, '2']]);
    expect(errors).toEqual([]);
  });

  test('a block that never closed is drawn as far as it is valid when the stream ends', async () => {
    await page.evaluate(async () => {
      const el = document.getElementById('a') as Answer;
      Object.assign(el, { streaming: true, value: 'Cut off:\n\n```ui\n[{"type":"badge","text":"Kept"},{"type":"stat","label":"Lost"' });
      await el.updateComplete;
      el.streaming = false;
      await el.updateComplete;
    });
    expect(await page.evaluate(() => { const el = document.getElementById('a') as Answer; return [el.querySelector('pm-badge')?.textContent, el.querySelectorAll('pm-stat').length, el.problems.length > 0, !!el.querySelector('.pm-ai-pending')]; })).toEqual(['Kept', 0, true, false]);
  });

  test('the ui property takes a tool input, a list, or JSON that is still arriving', async () => {
    const tags = () => page.evaluate(() => [...document.querySelectorAll('#a .pm-ai-ui > *')].map((n) => n.localName));
    await page.evaluate(async () => { const el = document.getElementById('a') as Answer; Object.assign(el, { value: 'From a tool:', ui: { ui: [{ type: 'badge', text: 'One' }, { type: 'divider' }] } }); await el.updateComplete; });
    expect(await tags()).toEqual(['pm-badge', 'pm-divider']);
    await page.evaluate(async () => { const el = document.getElementById('a') as Answer; el.ui = [{ type: 'status', text: 'Live', tone: 'success' }]; await el.updateComplete; });
    expect(await tags()).toEqual(['pm-status']);
    await page.evaluate(async () => { const el = document.getElementById('a') as Answer; Object.assign(el, { streaming: true, ui: '{"ui":[{"type":"badge","text":"A"},{"type":"stat","label":"B","va' }); await el.updateComplete; });
    expect(await tags()).toEqual(['pm-badge', 'div']);
    await page.evaluate(async () => { const el = document.getElementById('a') as Answer; Object.assign(el, { streaming: false, ui: undefined }); await el.updateComplete; });
    expect(await tags()).toEqual([]);
  });

  test('buttons, list items and suggestions report an action; links stay links', async () => {
    await show(ui([
      { type: 'row', children: [{ type: 'button', label: 'Book it', action: 'book', params: { flight: 'LH 400' } }, { type: 'button', label: 'Details', href: 'https://example.com/flight', variant: 'outline' }] },
      { type: 'list', label: 'Flights', items: [{ heading: 'LH 400', description: '08:15', action: 'pick', params: { id: 400 } }] },
      { type: 'suggestions', items: ['Show cheaper flights', 'Only direct'] },
    ]));
    await page.evaluate(() => { (window as unknown as { __actions: unknown[] }).__actions.length = 0; });
    await page.locator('#a pm-button', { hasText: 'Book it' }).click();
    await page.locator('#a pm-list-item').click();
    await page.locator('#a pm-button', { hasText: 'Only direct' }).click();
    expect(await page.evaluate(() => (window as unknown as { __actions: unknown[] }).__actions)).toEqual([
      { action: 'book', params: { flight: 'LH 400' }, label: 'Book it', text: 'Book it' },
      { action: 'pick', params: { id: 400 }, label: 'LH 400', text: 'LH 400' },
      { action: 'reply', label: 'Only direct', text: 'Only direct' },
    ]);
    expect(await page.evaluate(() => { const link = [...document.querySelectorAll('#a pm-button')].find((b) => b.textContent === 'Details')!; return [link.getAttribute('href'), link.getAttribute('target')]; })).toEqual(['https://example.com/flight', '_blank']);
    expect(await page.getByRole('group', { name: 'Suggested replies' }).count()).toBe(1);
    expect(errors).toEqual([]);
  });

  test('a form checks what is required, reports its values by name, and is locked once sent', async () => {
    await show(ui({ type: 'form', action: 'book', params: { flight: 'LH 400' }, submit: 'Book', children: [
      { type: 'input', name: 'name', label: 'Name', required: true },
      { type: 'select', name: 'seat', label: 'Seat', options: [{ value: 'window', label: 'Window' }, { value: 'aisle', label: 'Aisle' }], value: 'aisle' },
      { type: 'choice', name: 'meal', label: 'Meal', options: [{ value: 'veg', label: 'Vegetarian' }, { value: 'std', label: 'Standard' }], value: 'std' },
      { type: 'slider', name: 'bags', label: 'Bags', min: 0, max: 4, value: 1 },
      { type: 'checkbox', name: 'insurance', label: 'Add insurance' },
      { type: 'switch', name: 'updates', label: 'Send updates', checked: true },
    ] }));
    await page.waitForTimeout(300);
    await page.evaluate(() => { (window as unknown as { __actions: unknown[] }).__actions.length = 0; });
    const actions = () => page.evaluate(() => (window as unknown as { __actions: Record<string, unknown>[] }).__actions);
    const send = page.locator('#a form pm-button', { hasText: 'Book' });
    await send.click();
    await page.waitForTimeout(200);
    expect(await actions()).toEqual([]); // the name is required
    await page.locator('#a pm-input').locator('input').fill('Ada Lovelace');
    await send.click();
    await page.waitForTimeout(200);
    expect(await actions()).toEqual([{
      action: 'book', params: { flight: 'LH 400' }, label: 'Book',
      values: { name: 'Ada Lovelace', seat: 'aisle', meal: 'std', bags: 1, insurance: false, updates: true },
      text: 'Book\nname: Ada Lovelace\nseat: aisle\nmeal: std\nbags: 1\ninsurance: false\nupdates: true',
    }]);
    expect(await page.evaluate(() => { const form = document.querySelector('#a form')!; return [form.hasAttribute('data-sent'), [...form.querySelectorAll('[name], pm-button')].every((f) => f.hasAttribute('disabled'))]; })).toEqual([true, true]);
    await send.click({ force: true });
    expect(await actions()).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test('text written inside the element is the answer until value is set; the indentation of the page is taken off', async () => {
    expect(await page.evaluate(() => { const el = document.getElementById('inline') as Answer; return [el.value, el.querySelector('strong')?.textContent, el.querySelector('.pm-prose p')?.textContent, el.querySelectorAll('li').length, el.querySelectorAll('pm-code-block').length]; }))
      .toEqual(['Written **inside** the element.\n\n- One\n- Two', 'inside', 'Written inside the element.', 2, 0]);
    // Text that arrives later (a page that is still loading) is added; once `value` is set, the property wins.
    expect(await page.evaluate(async () => {
      const el = document.getElementById('inline') as Answer;
      // As the page's parser would hand it over: with the indentation of the markup around it.
      el.append('\n    - Three');
      await new Promise((done) => setTimeout(done, 50));
      await el.updateComplete;
      const added = el.querySelectorAll('li').length;
      el.value = 'Set **directly**.';
      await el.updateComplete;
      return [added, el.textContent];
    })).toEqual([3, 'Set directly.']);
  });
});
