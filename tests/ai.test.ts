/**
 * <pm-ai-response> in a real page: Markdown and components are drawn, nothing in an answer becomes markup or script,
 * a streamed answer ends as the same page as a whole one without rebuilding what is finished, and buttons,
 * suggestions and forms report to the app.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { sample, server as chatServer } from '../apps/site/test/ai-sample';
import { ANSWERS, ui } from './fixtures/answers';
import { eventually, launch, serve } from './serve';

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

  test('what a person does in a block that still arrives stays: a field they type in, a section they opened, words they selected', async () => {
    const { page, errors } = await open();
    const write = (id: string, text: string) => page.evaluate(async ([id, text]) => {
      const el = document.getElementById(id!) as Answer;
      el.streaming = true;
      el.write(text!);
      await el.updateComplete;
    }, [id, text]);
    await write('a', '```ui\n[{"type":"form","action":"book","submit":"Book","children":[{"type":"input","name":"city","label":"City"}]},{"type":"accordion","children":[{"type":"section","heading":"Details","children":[{"type":"text","text":"It is');
    const city = page.getByLabel('City');
    await city.focus();
    await page.keyboard.type('Ber');
    await write('a', ' warm');
    await page.keyboard.type('lin');
    expect(await city.inputValue()).toBe('Berlin');
    await page.getByText('Details').click();
    await write('a', ' there');
    await write('a', ' in May."}]}]}]\n```');
    expect(await page.locator('#a pm-accordion-item').evaluate((el) => [(el as HTMLElement & { open: boolean }).open, el.textContent])).toEqual([true, 'It is warm there in May.']);
    expect(await city.inputValue()).toBe('Berlin');

    // Another answer in the same element is a new one: its section is closed, though it stands where the opened one was.
    const other = ui([{ type: 'text', text: 'Hello' }, { type: 'accordion', children: [{ type: 'section', heading: 'Other', children: [{ type: 'text', text: 'More.' }] }] }]);
    expect(await page.evaluate(async (other) => {
      const el = document.getElementById('a') as Answer;
      el.streaming = false;
      await el.updateComplete;
      el.value = other;
      await el.updateComplete;
      const item = el.querySelector<HTMLElement & { open: boolean }>('pm-accordion-item')!;
      return [item.getAttribute('heading'), item.open];
    }, other)).toEqual(['Other', false]);

    // A form that is arriving itself keeps its fields and its button too.
    await page.evaluate(() => { (document.getElementById('a') as Answer).value = ''; });
    await write('a', '```ui\n[{"type":"form","action":"book","submit":"Book","children":[{"type":"input","name":"name","label":"Name"},');
    const name = page.getByLabel('Name');
    await name.focus();
    await page.keyboard.type('Ad');
    await write('a', '{"type":"input","name":"mail","label":"Mail"},');
    await page.keyboard.type('a');
    expect([await name.inputValue(), await page.getByLabel('Mail').inputValue()]).toEqual(['Ada', '']);

    await write('b', 'The first words of an ans');
    await page.evaluate(() => {
      const text = document.querySelector('#b p')!.firstChild!;
      getSelection()!.setBaseAndExtent(text, 4, text, 15);
    });
    await write('b', 'wer, and **more');
    await write('b', '** of it');
    expect(await page.evaluate(() => [getSelection()!.toString(), document.querySelector('#b p')!.innerHTML])).toEqual(['first words', 'The first words of an answer, and <strong>more</strong> of it']);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('each part of an answer comes into the page once, however many pieces it arrives in', async () => {
    const { page, errors } = await open();
    const rows = Array.from({ length: 20 }, (_, i) => `| Row ${i + 1} | ${i} |`).join('\n');
    const answer = `All **of it** is here.\n\n| Name | Count |\n| --- | --- |\n${rows}\n\n- One\n- Two\n\n\`\`\`js\n${'run(a, b);\n'.repeat(20)}\`\`\`\n\n`
      + ui([{ type: 'card', heading: 'Plan', children: [{ type: 'text', text: 'Some words in a card.' }, { type: 'badge', text: 'New' }] }, { type: 'stat', label: 'Orders', value: '12' }]);
    const PARTS = ['strong', 'table', 'tr', 'td', 'li', 'pm-code-block', 'pm-card', 'pm-badge', 'pm-stat'];
    const seen = await page.evaluate(async ([answer, parts]) => {
      const el = document.getElementById('a') as Answer;
      const count = (all: Iterable<Element>) => { const of = Object.fromEntries(parts.map((part) => [part, 0])); for (const { localName } of all) if (localName in of) of[localName]!++; return of; };
      const added: Element[] = [];
      const watch = new MutationObserver((list) => { for (const { addedNodes } of list) for (const node of addedNodes) if (node instanceof Element) added.push(node, ...node.querySelectorAll('*')); });
      watch.observe(el, { childList: true, subtree: true });
      Object.assign(el, { value: '', streaming: true });
      // A word at a time, as a model writes.
      for (const piece of answer.match(/\S+\s*/g) ?? []) { el.write(piece); await el.updateComplete; }
      el.streaming = false;
      await el.updateComplete;
      await new Promise((done) => setTimeout(done));
      watch.disconnect();
      return { added: count(added), there: count(el.querySelectorAll('*')), waiting: new Set(added.filter((one) => one.getAttribute('role') === 'status')).size };
    }, [answer, PARTS] as const);
    expect(seen.there).toMatchObject({ table: 1, tr: 21, td: 40, li: 2, 'pm-code-block': 1, 'pm-card': 1 });
    expect(seen.added).toEqual(seen.there);
    // Said once: a new live region with each piece would be read out again and again.
    expect(seen.waiting).toBe(1);
    expect(errors).toEqual([]);
    await page.context().close();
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

  test('every address that is refused is in `problems` once, however the answer was cut, and not once it has gone', async () => {
    const { page } = await open();
    const bad = (n: number) => `[${n}](javascript:alert(${n}))`;
    const parts = [
      { type: 'card', heading: 'One', children: [{ type: 'text', text: `See ${bad(1)} and ![2](javascript:2)` }, `Kid ${bad(3)}`] },
      { type: 'details', items: [{ label: 'Site', value: bad(4) }] },
      { type: 'markdown', text: `- ${bad(5)}\n- fine` },
      { type: 'tabs', label: 'Tabs', children: [{ type: 'tab', label: 'A', children: [{ type: 'alert', text: bad(6) }] }] },
      { type: 'button', label: 'Go', href: 'javascript:7' },
      { type: 'badge', text: 'Last' },
    ];
    const answer = [`Before ${bad(8)}.`, '', ui(parts), '', `After ${bad(9)}.`].join('\n');
    const seen = await page.evaluate(async ([answer, block]) => {
      const el = document.getElementById('a') as Answer;
      const draw = async (value: string, streaming: boolean) => { Object.assign(el, { value, streaming }); await el.updateComplete; return el.problems; };
      const whole = await draw(answer!, false);
      const cuts = new Set<string>();
      // In two pieces, at every place, and letter by letter.
      for (let at = 1; at < answer!.length; at += 7) {
        await draw('', false);
        await draw(answer!.slice(0, at), true);
        cuts.add(JSON.stringify(await draw(answer!, false)));
      }
      await draw('', false);
      // While it arrives nothing is taken back that was said of a finished part.
      let most = 0, fewer = 0;
      for (let at = 1; at <= answer!.length; at += 3) { const { length } = await draw(answer!.slice(0, at), true); if (length < most) fewer++; most = Math.max(most, length); }
      cuts.add(JSON.stringify(await draw(answer!, false)));
      // The first card goes, the others stay.
      const list = JSON.parse(block!) as unknown[];
      await draw('', false);
      const over = async (ui: unknown) => { el.ui = ui; await el.updateComplete; return el.problems.length; };
      const left = [await over(list), await over([...list, { type: 'divider' }]), await over(list.slice(1)), await over(list.slice(2)), await over([])];
      el.ui = undefined;
      await el.updateComplete;
      return { whole, cuts: [...cuts].map((cut) => JSON.parse(cut) as string[]), fewer, left };
    }, [answer, JSON.stringify(parts)]);
    expect(seen.whole).toHaveLength(9);
    // The order within a block follows its drawing, so only what was said counts here.
    for (const cut of seen.cuts) expect(cut.toSorted()).toEqual(seen.whole.toSorted());
    expect({ fewer: seen.fewer, left: seen.left }).toEqual({ fewer: 0, left: [7, 7, 4, 3, 0] });
    await page.context().close();
  });

  test('a part that fails to draw itself after the answer went on is in `problems`, also in the drawings after that', async () => {
    const { page } = await open();
    const seen = await page.evaluate(async () => {
      let fail = (_: Error): void => {};
      const proto: object = Object.getPrototypeOf(document.createElement('pm-stat'));
      Object.defineProperty(proto, 'updateComplete', { configurable: true, get: () => new Promise((_, no) => { fail = no; }) });
      const el = document.getElementById('a') as Answer;
      const card = { type: 'card', heading: 'Card', children: [{ type: 'stat', label: 'Orders', value: '1' }] };
      const draw = async (ui: unknown) => { el.ui = ui; await el.updateComplete; return el.problems; };
      await draw([card]);
      await new Promise((done) => setTimeout(done));
      const refuse = fail;
      await draw([card, { type: 'divider' }]);
      refuse(new Error('no number today'));
      await new Promise((done) => setTimeout(done));
      return [el.problems, await draw([card]), await draw([{ type: 'divider' }])];
    });
    expect(seen).toEqual([['could not be drawn: no number today'], ['could not be drawn: no number today'], []]);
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

test('the quick start of the guide, copied as it is: every question has its own answer, whatever becomes of the next one', async () => {
  const built = await Bun.build({
    entrypoints: ['./chat.js'], target: 'browser',
    files: { './chat.js': sample('browser'), './demos.js': 'export const bookDemo = (values) => { window.booked = values; };' },
  });
  let half = chatServer();
  const shop = Bun.serve({
    port: 0, development: false,
    routes: {
      '/': new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Shop</title><link rel="icon" href="data:,"><link rel="stylesheet" href="prismora.css"></head><body>${sample('markup')}</body></html>`, { headers: { 'content-type': 'text/html' } }),
      '/chat.js': new Response(await built.outputs[0]!.text(), { headers: { 'content-type': 'text/javascript' } }),
      '/prismora.css': new Response(Bun.file(join(import.meta.dir, '../packages/elements/css/dist/prismora.css'))),
      '/api/chat': async (request) => half.ask(await request.text()),
    },
  });
  const page = await browser.newPage({ viewport: { width: 700, height: 700 } });
  const broken: string[] = [];
  page.on('pageerror', (e) => broken.push(e.message));
  const box = page.getByRole('textbox', { name: 'Ask the assistant' });
  const ask = async (question: string) => { await box.fill(question); await box.press('Enter'); };
  /** Every message as a person reads it, once nothing is written any more. */
  const conversation = async () => {
    await page.getByRole('button', { name: 'Send' }).waitFor();
    return page.locator('pm-chat-message').evaluateAll((all: (Element & { name?: string; status?: string })[]) => all.map((m) => [m.name, m.textContent!.trim(), m.status].join('|')));
  };
  try {
    await page.goto(`http://localhost:${shop.port}/`);
    await ask('How did sales go?');
    const first = ['You|How did sales go?|', 'Assistant|Twelve percent.|'];
    expect((await conversation()).slice(1)).toEqual(first);
    expect(half.sent).toHaveLength(1);

    // The server is switched off, refuses, and stands behind a proxy that shows a page of its own.
    await page.route('**/api/chat', (route) => route.abort());
    await ask('And today?');
    expect((await conversation()).slice(1)).toEqual([...first, 'You|And today?|', 'Assistant||Failed. Ask again.']);
    await page.unroute('**/api/chat');
    half = chatServer({ may: false });
    await ask('Now?');
    expect((await conversation()).at(-1)).toBe('Assistant||Failed: Too many questions. Try again later.');
    await page.route('**/api/chat', (route) => route.fulfill({ status: 502, contentType: 'text/html', body: '<h1>502 Bad Gateway</h1>' }));
    await ask('Now?');
    expect((await conversation()).at(-1)).toBe('Assistant||Failed. Ask again.');
    await page.unroute('**/api/chat');

    // The model fails half way: what came stays, and the reader is told.
    const seen = Promise.withResolvers<void>();
    half = chatServer({ breaks: true, wait: seen.promise });
    await ask('Again?');
    await page.locator('pm-chat-message').last().getByText('Twelve').waitFor();
    seen.resolve();
    expect((await conversation()).at(-1)).toMatch(/^Assistant\|Twelve.*\|Failed\. Ask again\.$/);
    // Stop ends the answer, and the model behind it.
    half = chatServer({ wait: new Promise(() => {}) });
    await ask('Slowly?');
    await page.locator('pm-chat-message').last().getByText('Twelve').waitFor();
    await page.getByRole('button', { name: 'Stop' }).click();
    expect((await conversation()).at(-1)).toBe('Assistant|Twelve|Stopped');
    await eventually(() => { expect(half.aborted()).toBe(1); });

    // A form of an answer does what the app says, and the model hears of it.
    const demo = (text: string) => ({ type: 'content_block_delta', delta: { type: 'text_delta', text } });
    half = chatServer({ events: [demo(ui({ type: 'form', action: 'book_demo', submit: 'Book', children: [{ type: 'input', name: 'name', label: 'Name' }] }))] });
    await ask('A demo?');
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Ada');
    half = chatServer();
    await page.getByRole('button', { name: 'Book' }).click();
    const last = (await conversation()).slice(-2);
    expect(last[0]).toContain('Ada');
    expect(last[1]).toBe('Assistant|Twelve percent.|');
    expect(await page.evaluate(() => (window as unknown as { booked: unknown }).booked)).toEqual({ name: 'Ada' });
    expect(broken).toEqual([]);
  } finally { await page.close(); await shop.stop(true); }
});
