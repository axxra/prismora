/**
 * <pm-ai-response> in a real page: Markdown and components are drawn, nothing in an answer becomes markup or script,
 * a streamed answer ends as the same page as a whole one without rebuilding what is finished, and buttons,
 * suggestions and forms report to the app.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { ANSWERS, ui } from './fixtures/answers';
import { launch, serve } from './serve';

setDefaultTimeout(30_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
let page: Page;
let errors: string[];

type Answer = HTMLElement & { value?: string; ui?: unknown; streaming?: boolean; images?: string; problems: string[]; updateComplete: Promise<unknown>; write(text: string): void };
/** Set an answer and wait until it is drawn. */
const show = (value: string, id = 'a') => page.evaluate(async ([id, value]) => {
  const el = document.getElementById(id!) as Answer;
  Object.assign(el, { value, ui: undefined, streaming: false, images: 'on' });
  await el.updateComplete;
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
}, [id, value] as const);

/** The fixture in a page of its own, with what went wrong in it. */
async function open(): Promise<{ page: Page; errors: string[] }> {
  const page = await (await browser.newContext({ viewport: { width: 1000, height: 900 } })).newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.port}/tests/fixtures/ai.html`);
  await page.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready);
  return { page, errors };
}
/** What the page answers. A page that is stuck in a loop never does: that fails after `ms`, with the name of what was tried. */
const within = <T>(ms: number, what: string, answer: Promise<T>): Promise<T> =>
  Promise.race([answer, new Promise<never>((_, fail) => { setTimeout(() => fail(new Error(`${what}: the page did not answer within ${ms} ms`)), ms); })]);

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
  ({ page, errors } = await open());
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
    await show(ANSWERS.markdown);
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
    await show(ANSWERS.components);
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
    await show(ANSWERS.untrusted);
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
    const answer = ANSWERS.streamed;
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

  test('every answer of these tests, written one character at a time, never fails and ends as the whole answer', async () => {
    const { page, errors } = await open();
    for (const [name, answer] of Object.entries(ANSWERS)) {
      const [streamed, whole] = await within(25_000, name, page.evaluate(async (answer) => {
        const text = (el: Answer) => [el.textContent, ...[...el.querySelectorAll('*')].map((n) => n.localName)].join(' ');
        const [a, b] = ['a', 'b'].map((id) => document.getElementById(id) as Answer) as [Answer, Answer];
        Object.assign(a, { value: '', streaming: true });
        for (const ch of answer) { a.write(ch); await a.updateComplete; }
        a.streaming = false;
        b.value = answer;
        await Promise.all([a.updateComplete, b.updateComplete]);
        return [text(a), text(b)] as const;
      }, answer));
      expect(streamed).toBe(whole);
      expect({ name, errors }).toEqual({ name, errors: [] });
    }
    await page.context().close();
  }, 120_000);

  test('the start of an address with nothing behind it is text, and what follows it is shown', async () => {
    await show(ANSWERS.addresses);
    expect(await page.evaluate(() => {
      const el = document.getElementById('a')!;
      return { heading: el.querySelector('h4')?.textContent, text: el.querySelector('p')?.textContent, item: el.querySelector('li')?.textContent, cells: [...el.querySelectorAll('td')].map((td) => td.textContent),
        links: [...el.querySelectorAll('a')].map((a) => a.getAttribute('href')), last: el.querySelector('.pm-prose')?.lastElementChild?.textContent };
    })).toEqual({
      heading: 'Is https:// enough?',
      text: 'Always check that the address starts with https:// before you type a password. Open http://<your-server>:8080, "https://", (http://) or https://.',
      item: 'https://', cells: ['http://', 'https://example.com'], links: ['https://example.com/a_(b)', 'https://example.com/c', 'https://example.com'], last: 'https://',
    });
    expect(errors).toEqual([]);
  });

  test('a part that cannot be drawn is shown as it was written, and everything around it stays', async () => {
    const { page, errors } = await open();
    const table = { type: 'table', label: 'Orders', columns: [{ key: 'id', label: 'Order' }], rows: [{ id: 'A-1' }] };
    const chart = { type: 'chart', kind: 'bar', label: 'Sales', labels: ['Jan'], values: [3] };
    const seen = await page.evaluate(async (answer) => {
      // The two ways an element fails: when it is given its data, and when it draws itself.
      const fail = (tag: string, key: string, how: PropertyDescriptor) => Object.defineProperty(Object.getPrototypeOf(document.createElement(tag)), key, { configurable: true, ...how });
      fail('pm-table', 'columns', { set(columns: unknown[]) { if (columns.length) throw new Error('no columns today'); } });
      fail('pm-chart', 'render', { value() { throw new Error('no chart today'); } });
      const el = document.getElementById('a') as Answer;
      const texts = () => [...el.querySelectorAll('.pm-ai-plain')].map((p) => p.textContent);
      Object.assign(el, { value: answer, streaming: true });
      await el.updateComplete;
      await new Promise((done) => setTimeout(done, 50));
      const first = texts();
      el.write('\n\nThe end.');
      el.streaming = false;
      await el.updateComplete;
      return { first, last: texts(), drawn: [...el.querySelectorAll('pm-stat, pm-table, pm-chart')].map((x) => x.localName), text: [...el.querySelectorAll('.pm-prose')].map((p) => p.textContent), problems: el.problems };
    }, ['Before.', '', ui([{ type: 'stat', label: 'Orders', value: '1' }, { type: 'card', heading: 'Card', children: [table] }, chart]), '', 'After.'].join('\n'));
    const plain = [JSON.stringify({ label: table.label, columns: table.columns, rows: table.rows, type: 'table' }), JSON.stringify({ kind: 'bar', label: 'Sales', labels: ['Jan'], values: [3], type: 'chart' })];
    expect(seen).toEqual({ first: plain, last: plain, drawn: ['pm-stat'], text: ['Before.', 'After.The end.'], problems: ['could not be drawn: no columns today', 'could not be drawn: no chart today'] });
    // It is still an error: what listens for errors in the page hears of it.
    expect(errors).toEqual(['no columns today', 'no chart today']);
    await page.context().close();
  });

  test('the caret and the place of what is still arriving stand still when motion is reduced', async () => {
    const running = () => page.evaluate(async () => {
      const el = document.getElementById('a') as Answer;
      const read = async (value: string, selector: string, pseudo?: string) => {
        Object.assign(el, { value, streaming: true });
        await el.updateComplete;
        const style = getComputedStyle(el.querySelector(selector)!, pseudo);
        return [style.animationName, style.inlineSize !== 'auto'];
      };
      const seen = [await read('Text', '.pm-prose > p', '::after'), await read('```ui\n{"type":', '.pm-ai-pending')];
      Object.assign(el, { value: '', streaming: false });
      return seen;
    });
    expect(await running()).toEqual([['pm-ai-caret', true], ['pm-ai-pending', true]]);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await running()).toEqual([['none', true], ['none', true]]);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  });

  test('a word longer than the answer is wide is broken, in text and in components', async () => {
    const word = 'https://example.com/'.padEnd(400, 'a');
    await show([word, '', ui([{ type: 'text', text: word }, { type: 'card', children: [word] }, { type: 'heading', text: word }, { type: 'image', src: '/none.png', alt: 'None', caption: word }])].join('\n'));
    expect(await page.evaluate(() => { const el = document.getElementById('a')!; return el.scrollWidth - el.clientWidth; })).toBe(0);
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
    await show(ANSWERS.form);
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

  test('a field may have any name: none takes the place of what the form itself has, and the values come back under it', async () => {
    const { page, errors } = await open();
    // Everything a form has (a field called `submit` would hide `form.submit`), without its event handlers and constants.
    const names = await page.evaluate(() => {
      const found = new Set<string>();
      for (let proto: object | null = HTMLFormElement.prototype; proto; proto = Object.getPrototypeOf(proto) as object | null) for (const name of Object.getOwnPropertyNames(proto)) found.add(name);
      return [...found].filter((name) => !/^on[a-z]+$|^[A-Z_]+$/.test(name));
    });
    expect(names).toContain('parentElement');
    expect(names).toContain('__proto__');
    const options = [{ value: 'a', label: 'A' }];
    const fields: [Record<string, unknown>, unknown][] = [
      [{ type: 'input', value: 'Oslo' }, 'Oslo'], [{ type: 'input', kind: 'number', value: '3' }, 3], [{ type: 'textarea', value: 'Two' }, 'Two'],
      [{ type: 'select', options, value: 'a' }, 'a'], [{ type: 'choice', options, value: 'a' }, 'a'], [{ type: 'checkbox', checked: true }, true],
      [{ type: 'switch' }, false], [{ type: 'slider', min: 0, max: 9, value: 4 }, 4], [{ type: 'date', value: '2026-05-04' }, '2026-05-04'], [{ type: 'rating', value: 3 }, 3],
    ];
    await page.evaluate(() => {
      const w = window as unknown as { __sent: unknown[] };
      w.__sent = [];
      document.getElementById('a')!.addEventListener('pm-action', (e) => { const { values, text } = (e as CustomEvent<{ values: object; text: string }>).detail; w.__sent.push([Object.entries(values), text]); });
    });
    for (const [n, name] of names.entries()) {
      const [field, value] = fields[n % fields.length]!;
      const sent = await within(5_000, `a field called ${name}`, page.evaluate(async (form) => {
        const el = document.getElementById('a') as Answer;
        el.ui = form;
        await el.updateComplete;
        const drawn = [...el.querySelectorAll('*')] as (Element & { updateComplete?: Promise<unknown> })[];
        await Promise.all(drawn.map((one) => one.updateComplete));
        el.querySelector('pm-button')!.shadowRoot!.querySelector('button')!.click();
        return (window as unknown as { __sent: unknown[] }).__sent.splice(0);
      }, { type: 'form', action: 'save', submit: 'Send', children: [{ ...field, name, label: 'City' }] }));
      expect(sent).toEqual([[[[name, value]], `Send\n${name}: ${value}`]]);
    }
    expect(errors).toEqual([]);
    await page.context().close();
  }, 120_000);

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
