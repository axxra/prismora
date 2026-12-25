/**
 * What happens to an element after its first draw: a setting that changes or goes, content whose size changes, another
 * place in the page, another theme, a copy. It is then what it would have been from the start.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import type { Browser, Page } from 'playwright-core';
import manifest from '../packages/elements/components.json';
import { openLooks } from './looks';
import { eventually, launch, serve, updated } from './serve';
import { join } from 'node:path';

setDefaultTimeout(20_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
beforeAll(async () => { server = serve(join(import.meta.dir, '..')); browser = await launch(); }, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

/** A page with `html`; nothing may go wrong in it. */
const on = (html: string, check: (page: Page) => Promise<void>) => async () => {
  const { page, errors } = await openLooks(browser, server.port, html);
  try { await check(page); expect(errors).toEqual([]); } finally { await page.context().close(); }
};
const attribute = (page: Page, selector: string, name: string) => page.locator(selector).first().getAttribute(name);

describe('a number that no page means', () => {
  for (const [html, parts, drawn] of [
    ['<pm-skeleton lines="1000000"></pm-skeleton>', '.pm-skeleton', 100],
    ['<pm-skeleton lines="many"></pm-skeleton>', '.pm-skeleton', 1],
    ['<pm-pin-input label="Code" length="1000000"></pm-pin-input>', '.pm-pin-cell', 100],
    ['<pm-pin-input label="Code" length="0"></pm-pin-input>', '.pm-pin-cell', 6],
    ['<pm-rating label="Stars" max="1000000"></pm-rating>', '.pm-rating-star', 100],
    ['<pm-pagination pages="1e21" page="5"></pm-pagination>', '[part="page"]', 7],
    ['<pm-pagination pages="many" page="last"></pm-pagination>', '[part="page"]', 3],
    ['<pm-pagination pages="1000000" page="500000" siblings="1000000" boundaries="1000000"></pm-pagination>', '[part="page"]', 403],
  ] as const) {
    test(html, on('', async (page) => {
      const count = await page.evaluate(async ([html, parts]) => {
        const stage = document.getElementById('stage')!;
        stage.innerHTML = html;
        const el = stage.firstElementChild as Element & { updateComplete: Promise<unknown> };
        await el.updateComplete;
        return el.shadowRoot!.querySelectorAll(parts).length;
      }, [html, parts] as const);
      expect(count).toBe(drawn);
      expect(await page.locator('nav').allTextContents()).not.toContainEqual(expect.stringContaining('NaN'));
    }));
  }
  test('is no word on the page, and no 0 either', on('<pm-format-number value="n/a"></pm-format-number>', async (page) => {
    const text = () => page.locator('.pm-format-number').textContent();
    expect((await text())?.trim()).toBe('');
    for (const [value, shown] of [[12, '12'], [Infinity, '∞'], ['7', '7'], [Number.NaN, ''], [null, '0']] as const) {
      await page.evaluate((value) => { Object.assign(document.querySelector('pm-format-number')!, { value }); }, value);
      await updated(page);
      // Once to see and once to hear.
      expect((await text())?.trim()).toBe(shown + shown);
    }
    // A number that is taken away is the one it starts with.
    await page.evaluate(() => { const el = document.querySelector('pm-format-number')!; el.setAttribute('value', '5'); el.removeAttribute('value'); });
    await updated(page);
    expect((await text())?.trim()).toBe('00');
  }));
  test('is no limit of a slider: its track is drawn between 0 and 100', on('<pm-slider label="Volume" value="40" min="low" max="high" step="fine"></pm-slider>', async (page) => {
    const track = page.locator('input');
    expect(await track.evaluate((el: HTMLInputElement) => [el.min, el.max, el.step, el.style.getPropertyValue('--pm-value')])).toEqual(['0', '100', '1', '40%']);
  }));
  test('a place outside the limits of a splitter is drawn at the limit', on('<pm-splitter position="2" min="20" max="80"></pm-splitter>', async (page) => {
    expect(await attribute(page, '[role="separator"]', 'aria-valuenow')).toBe('20');
  }));
  test('is no place of a splitter: it stands in the middle', on('<pm-splitter position="half" min="low"></pm-splitter>', async (page) => {
    expect(await attribute(page, '[role="separator"]', 'aria-valuenow')).toBe('50');
  }));
  test('is no page of a table: it shows its first one', on('<pm-data-table label="People" page="first" page-size="2"></pm-data-table>', async (page) => {
    await page.locator('pm-data-table').evaluate((el) => { Object.assign(el, { columns: [{ key: 'name', label: 'Name' }], rows: [{ name: 'Ada' }, { name: 'Alan' }, { name: 'Grace' }] }); });
    await page.getByText('Ada', { exact: true }).waitFor();
    expect(await page.getByText('Grace', { exact: true }).count()).toBe(0);
  }));
});

describe('where a number belongs', () => {
  const nav = (html: string) => `${html}${Array.from({ length: 8 }, (_, i) => `<pm-nav-item href="#${i}" icon="home" label="Page ${i}" count="120"></pm-nav-item>`).join('')}</pm-nav>`;
  const tabs = (html: string) => `<pm-tabs label="Box">${html}<pm-tab>Sent</pm-tab><pm-tab-panel>1</pm-tab-panel><pm-tab-panel>2</pm-tab-panel></pm-tabs>`;
  const steps = '<pm-step label="Cart"></pm-step><pm-step label="Pay"></pm-step>';
  /** No limit, or the last there is: the element, its number, where that shows, and what is there without and with it. */
  const ENDLESS: readonly (readonly [html: string, tag: string, name: string, where: string, from: string | null, unset: string | number, endless: string | number])[] = [
    ['<pm-indicator count="120">Mail</pm-indicator>', 'pm-indicator', 'max', '.pm-indicator-badge', '', '99+', '120'],
    [nav('<pm-nav label="Main">'), 'pm-nav-item', 'max', '.pm-nav-count', '', '99+', '120'],
    [nav('<pm-nav label="Main" presentation="bar">'), 'pm-nav', 'max-tabs', '.pm-nav-more-item', null, 1, 0],
    [tabs('<pm-tab count="120">Mail</pm-tab>'), 'pm-tab', 'max', '.pm-tab-count', '', '99+', '120'],
    ['<pm-pagination pages="24"></pm-pagination>', 'pm-pagination', 'page', '[aria-current="page"]', '', '1', '24'],
    ['<pm-pagination pages="24" page="12"></pm-pagination>', 'pm-pagination', 'siblings', '.pm-page-gap', null, 2, 0],
    ['<pm-pagination pages="24" page="12"></pm-pagination>', 'pm-pagination', 'boundaries', '.pm-page-gap', null, 2, 0],
    ['<pm-pagination total="240"></pm-pagination>', 'pm-pagination', 'page-size', '[aria-current="page"] ~ [aria-label^="Page"]', null, 2, 0],
    ['<pm-meter label="Disk"></pm-meter>', 'pm-meter', 'value', '[role="meter"]', 'aria-valuenow', '0', '100'],
    ['<pm-meter label="Score" value="50" low="20" high="80"></pm-meter>', 'pm-meter', 'optimum', '.pm-meter', 'data-level', 'good', 'ok'],
    [`<pm-steps label="Order">${steps}</pm-steps>`, 'pm-steps', 'current', '[data-status="complete"]', null, 0, 2],
    ['<pm-wizard label="Order"><pm-wizard-step label="Cart">1</pm-wizard-step><pm-wizard-step label="Pay">2</pm-wizard-step></pm-wizard>', 'pm-wizard', 'current', 'pm-steps', 'current', '0', '1'],
    ['<pm-compare label="Before and after"></pm-compare>', 'pm-compare', 'value', '.pm-compare', 'style', '--_pos:50', '--_pos:100'],
    ['<pm-calendar></pm-calendar>', 'pm-calendar', 'months', 'table', null, 1, 3],
  ];
  for (const [html, tag, name, where, from, unset, endless] of ENDLESS) {
    test(`Infinity is every one there is, or no limit: ${name} of ${tag}`, on(html, async (page) => {
      const property = NUMBERS.find((n) => n.tag === tag && n.name === name)!.property;
      const shown = () => {
        const all = page.locator(`#stage ${where}`);
        return from === null ? all.count() : from ? all.first().getAttribute(from) : all.first().textContent().then((text) => text?.trim());
      };
      expect(await shown()).toBe(unset);
      for (const give of ['attribute', 'none', 'property'] as const) {
        await page.locator(tag).first().evaluate((el, [name, property, give]) => {
          if (give === 'attribute') el.setAttribute(name, 'Infinity'); else if (give === 'none') el.removeAttribute(name); else Object.assign(el, { [property]: Infinity });
        }, [name, property, give] as const);
        await updated(page);
        // The page of a list that is taken away is its first, and so is the step.
        if (give !== 'none') expect(await shown(), give).toBe(endless); else if (!html.includes(` ${name}=`)) expect(await shown(), give).toBe(unset);
      }
    }));
  }
  test('Infinity is no limit also where only a gesture or a long list shows it', on('<pm-zoom label="Plan"><p>Plan</p></pm-zoom><pm-virtual-list label="Lines" height="100px"></pm-virtual-list><pm-back-to-top></pm-back-to-top>', async (page) => {
    expect(await page.evaluate(async () => {
      const zoom = document.querySelector('pm-zoom')!; const list = document.querySelector('pm-virtual-list')!; const top = document.querySelector('pm-back-to-top')!;
      zoom.max = Infinity; list.overscan = Infinity; top.threshold = Infinity;
      list.items = Array.from({ length: 300 }, (_, i) => `Line ${i}`);
      zoom.zoomTo(50);
      await Promise.all([zoom.updateComplete, list.updateComplete, top.updateComplete]);
      return [zoom.scale, list.shadowRoot!.querySelectorAll('.pm-vlist-row').length, top.threshold];
    })).toEqual([50, 300, Infinity]);
  }));

  const NUMBERS = manifest.components.flatMap(({ tag, attributes }) => attributes.flatMap((a) => (a.type === 'number' && tag !== 'pm-format-number' ? [{ tag, name: a.name, property: a.property }] : [])));

  /** The numbers of which `Infinity` is a value: the rest start again with their own. */
  const TAKES_INFINITY = ['pm-app.maxTabs', 'pm-back-to-top.threshold', 'pm-calendar.months', 'pm-compare.value', 'pm-data-table.page', 'pm-date-picker.months', 'pm-editor.maxlength', 'pm-indicator.max',
    'pm-meter.optimum', 'pm-meter.value', 'pm-nav-item.max', 'pm-nav.maxTabs', 'pm-pagination.boundaries', 'pm-pagination.page', 'pm-pagination.pageSize', 'pm-pagination.siblings', 'pm-steps.current',
    'pm-tab.count', 'pm-tab.max', 'pm-toaster.max', 'pm-virtual-list.overscan', 'pm-wizard.current', 'pm-zoom.max', 'pm-zoom.step'];
  test('every element takes what is none as nothing: it starts again with its own value, and shows no NaN', on('', async (page) => {
    expect(NUMBERS.length).toBeGreaterThan(90);
    const wrong = await page.evaluate(async ({ all, endless }) => {
      const wrong: string[] = [];
      for (const { tag, name, property } of all) {
        const el = document.createElement(tag) as HTMLElement & Record<string, unknown> & { updateComplete?: Promise<unknown> };
        document.getElementById('stage')!.replaceChildren(el);
        await el.updateComplete;
        const start = el[property];
        const last = endless.includes(`${tag}.${property}`);
        for (const [how, give] of Object.entries({ text: () => el.setAttribute(name, 'many'), NaN: () => { el[property] = NaN; }, Infinity: () => { el[property] = Infinity; } })) {
          give();
          await el.updateComplete;
          const drawn = [...(el.shadowRoot?.querySelectorAll('*') ?? [])].flatMap((e) => [...e.attributes].map((a) => a.value)).join(' ') + el.shadowRoot?.textContent;
          if ((el[property] !== start && !(last && how === 'Infinity')) || /NaN|Infinity/.test(drawn)) wrong.push(`${tag}.${property}, ${how}: ${String(el[property])}, not ${String(start)}`);
        }
      }
      return wrong;
    }, { all: NUMBERS, endless: TAKES_INFINITY });
    expect(wrong).toEqual([]);
  }));

  test('nothing to pull is no progress', on('<pm-pull-refresh threshold="0">List</pm-pull-refresh>', async (page) => {
    expect(await attribute(page, '.pm-pull', 'style')).toContain('--_progress: 0');
  }));
  test('the handle of two pictures is where it was after a step that is far too large', on('<pm-compare label="Before and after" value="50" step="5"></pm-compare>', async (page) => {
    for (const step of ['1000000', '5']) {
      await page.evaluate((step) => { document.querySelector('pm-compare')!.setAttribute('step', step); }, step);
      await updated(page);
    }
    expect(await page.locator('input').inputValue()).toBe('50');
  }));
});

describe('a label that goes', () => {
  for (const html of ['<pm-toolbar label="Tools"><button>Cut</button></pm-toolbar>', '<pm-menubar label="Main"></pm-menubar>', '<pm-tree label="Files"></pm-tree>', '<pm-timeline label="Steps"></pm-timeline>',
    '<pm-tree><pm-tree-item label="Readme"></pm-tree-item></pm-tree>', '<pm-toggle-group label="Style"><pm-toggle value="b" label="Bold"></pm-toggle></pm-toggle-group>', '<pm-segmented label="View"><pm-segment value="a" label="List"></pm-segment></pm-segmented>']) {
    test(html, on(html, async (page) => {
      const names = await page.evaluate(async () => {
        const el = [...document.querySelectorAll('#stage [label]')].at(-1) as HTMLElement & { updateComplete?: Promise<unknown> };
        const read = async () => { await el.updateComplete; return el.getAttribute('aria-label'); };
        const all = [await read()];
        el.removeAttribute('label');
        all.push(await read());
        el.setAttribute('aria-label', 'Of the page');
        el.toggleAttribute('hidden');
        all.push(await read());
        return all;
      });
      expect(names).toEqual([expect.any(String), null, 'Of the page']);
    }));
  }
});

describe('content that changes its size', () => {
  test('a longer unit in a field keeps the text beside it', on('<pm-input label="Price"><span slot="start">$</span></pm-input>', async (page) => {
    await page.evaluate(() => { document.querySelector('#stage span')!.textContent = 'Swiss francs'; });
    await eventually(async () => {
      const [pad, unit] = await page.locator('pm-input').evaluate((el) => [parseFloat(getComputedStyle(el.shadowRoot!.querySelector('input')!).paddingInlineStart), el.shadowRoot!.querySelector<HTMLElement>('[data-slot="start"]')!.offsetWidth]);
      expect(unit).toBeGreaterThan(60);
      expect(pad).toBeGreaterThanOrEqual(unit!);
    });
  }));
  test('a tab that came later and gets a longer name brings the arrows of the row', on('<pm-tabs label="Files" style="inline-size: 300px"><pm-tab>One</pm-tab><pm-tab-panel>1</pm-tab-panel></pm-tabs>', async (page) => {
    await page.evaluate(() => { const tab = document.createElement('pm-tab'); tab.textContent = 'Two'; document.querySelector('pm-tabs')!.append(tab, document.createElement('pm-tab-panel')); });
    await updated(page);
    await page.evaluate(() => { document.querySelectorAll('pm-tab')[1]!.textContent = 'Two, with a name that is far too long for the row'; });
    await eventually(async () => { expect(await page.locator('.pm-tab-scroll:not([hidden])').count()).toBe(1); });
  }));
});

describe('the trigger of a tooltip and of a hover card', () => {
  for (const tip of ['<pm-tooltip for="t">Deletes the file</pm-tooltip>', '<pm-popover trigger="hover" for="t">Ada Lovelace</pm-popover>']) {
    const tag = tip.slice(1, tip.indexOf(' '));
    const open = (page: Page) => page.locator(tag).evaluate((el) => el.matches(':popover-open'));
    test(`${tag}: comes later, and is replaced by another`, on(tip, async (page) => {
      for (const name of ['First', 'Second']) {
        await page.evaluate((name) => {
          document.getElementById('t')?.remove();
          const button = Object.assign(document.createElement('button'), { id: 't', textContent: name });
          document.getElementById('stage')!.append(button);
        }, name);
        await updated(page);
        expect(await open(page)).toBe(false);
        await page.locator('#t').focus();
        await eventually(async () => { expect(await open(page)).toBe(true); });
        if (tag === 'pm-tooltip') expect(await attribute(page, '#t', 'aria-describedby')).toBe(await attribute(page, tag, 'id'));
      }
    }));
    test(`${tag}: closes when its trigger is taken away under the mouse`, on(`<button id="t">Delete</button>${tip}`, async (page) => {
      await page.locator('#t').hover();
      await eventually(async () => { expect(await open(page)).toBe(true); });
      await page.evaluate(() => { document.getElementById('t')!.remove(); });
      await eventually(async () => { expect(await open(page)).toBe(false); });
    }));
  }
  test('a tooltip with other words than before describes its button when it shows', on('<button id="t" aria-label="Save">S</button><pm-tooltip for="t">Save</pm-tooltip>', async (page) => {
    expect(await attribute(page, '#t', 'aria-describedby')).toBeNull();
    await page.evaluate(() => { document.querySelector('pm-tooltip')!.firstChild!.nodeValue = 'Nothing to save'; });
    await page.locator('#t').focus();
    await eventually(async () => { expect(await attribute(page, '#t', 'aria-describedby')).toBe(await attribute(page, 'pm-tooltip', 'id')); });
  }));
});

describe('moved, copied and in another theme', () => {
  test('a list that opens without the transition it had moves in its own way again', on('<pm-time-picker label="At" transition="slide-up"></pm-time-picker>', async (page) => {
    const popup = page.locator('pm-time-picker [popover]');
    const moves: (string | null)[] = [];
    for (const how of ['slide-up', null]) {
      await page.evaluate((how) => { if (!how) document.querySelector('pm-time-picker')!.removeAttribute('transition'); }, how);
      await page.locator('pm-time-picker').evaluate((el) => { el.shadowRoot!.querySelector<HTMLElement>('button')!.click(); });
      await popup.waitFor();
      moves.push(await popup.getAttribute('data-transition'));
      await page.keyboard.press('Escape');
      await popup.waitFor({ state: 'hidden' });
    }
    expect(moves).toEqual(['slide-up', null]);
  }));
  test('a carousel stays on its slide when it is moved in the page', on(`<pm-carousel label="Pictures">${'<div style="block-size: 50px">Slide</div>'.repeat(5)}</pm-carousel><div id="there"></div>`, async (page) => {
    const place = () => page.locator('pm-carousel').evaluate((el) => {
      const track = el.shadowRoot!.querySelector('.pm-carousel-track')!;
      return { slide: Math.round(track.scrollLeft / track.clientWidth), dot: [...el.shadowRoot!.querySelectorAll('.pm-carousel-dot')].findIndex((dot) => dot.getAttribute('aria-current') === 'true') };
    });
    await page.getByRole('button', { name: 'Slide 3 of 5' }).click();
    await eventually(async () => { expect(await place()).toEqual({ slide: 2, dot: 2 }); });
    await page.evaluate(() => { document.getElementById('there')!.append(document.querySelector('pm-carousel')!); });
    await eventually(async () => { expect(await place()).toEqual({ slide: 2, dot: 2 }); });
  }));
  test('a carousel that is moved while it scrolls stays on its slide, and says nothing of it', on(`<pm-carousel label="Pictures">${'<div style="block-size: 50px">Slide</div>'.repeat(5)}</pm-carousel><div id="there"></div>`, async (page) => {
    const slide = () => page.locator('pm-carousel').evaluate((el) => { const track = el.shadowRoot!.querySelector('.pm-carousel-track')!; return Math.round(track.scrollLeft / track.clientWidth); });
    await page.getByRole('button', { name: 'Slide 3 of 5' }).click();
    await eventually(async () => { expect(await slide()).toBe(2); });
    const heard = await page.evaluate(async () => {
      const el = document.querySelector('pm-carousel')!;
      const out: unknown[] = [];
      el.addEventListener('pm-change', (e) => { out.push((e as CustomEvent).detail); });
      // What the row says of its last step is read in the next frame, when it stands somewhere else.
      el.shadowRoot!.querySelector('.pm-carousel-track')!.dispatchEvent(new Event('scroll'));
      document.getElementById('there')!.append(el);
      for (let i = 0; i < 4; i++) await new Promise((done) => requestAnimationFrame(done));
      return out;
    });
    expect(heard).toEqual([]);
    expect(await slide()).toBe(2);
  }));
  test('a copy of an answer that is drawn shows it once', on('<pm-ai-response value="Hello **you**"></pm-ai-response>', async (page) => {
    await page.evaluate(() => { const answer = document.querySelector('pm-ai-response')!; answer.after(answer.cloneNode(true)); });
    await updated(page);
    expect(await page.locator('pm-ai-response').allTextContents()).toEqual(['Hello you', 'Hello you']);
  }));
  test('the ink of a signature has the text colour of the theme, and its width follows', on('<pm-signature label="Sign"></pm-signature>', async (page) => {
    const ink = () => page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
      let [red, count] = [0, 0];
      for (let i = 0; i < data.length; i += 4) if (data[i + 3]! > 200) { red += data[i]!; count++; }
      return { light: red / count > 128, count };
    });
    await page.locator('pm-signature').evaluate((el) => { Object.assign(el, { strokes: [[{ x: 10, y: 10 }, { x: 120, y: 60 }]] }); });
    const thin = await ink();
    expect(thin.light).toBe(false);
    await page.evaluate(() => { document.documentElement.dataset['mode'] = 'dark'; });
    await eventually(async () => { expect((await ink()).light).toBe(true); });
    await page.locator('pm-signature').evaluate((el) => { el.setAttribute('line-width', '8'); });
    await eventually(async () => { expect((await ink()).count).toBeGreaterThan(thin.count * 2); });
  }));
  test('a zoomed view starts around its centre, as when the scale is set later', on(['<pm-zoom label="A" scale="3">', '<pm-zoom label="B">'].map((tag) => `${tag}<div style="block-size: 200px"></div></pm-zoom>`).join(''), async (page) => {
    await page.evaluate(() => { document.querySelectorAll('pm-zoom')[1]!.setAttribute('scale', '3'); });
    await eventually(async () => {
      const [first, later] = await page.locator('pm-zoom').evaluateAll((all) => all.map((el) => el.shadowRoot!.querySelector<HTMLElement>('.pm-zoom-content')!.style.transform));
      expect(later).toContain('scale(3)');
      expect(later).not.toContain('translate(0px');
      expect(first).toBe(later!);
    });
  }));
  test('a cookie notice that is put into the page later shows its categories, and none when it is a bar again', on('<pm-cookie-consent storage-key="later-test"></pm-cookie-consent>', async (page) => {
    const list = page.locator('.pm-consent-list');
    expect(await list.count()).toBe(0);
    await page.evaluate(() => { document.querySelector('pm-cookie-consent')!.toggleAttribute('inline', true); });
    await list.waitFor();
    await page.evaluate(() => { document.querySelector('pm-cookie-consent')!.toggleAttribute('inline', false); });
    await list.waitFor({ state: 'detached' });
  }));
});

describe('an app that takes a change back in its event', () => {
  test('the box, the choice and the handle show what the app has', on(`<pm-checkbox checked>News</pm-checkbox>
    <pm-radio-group label="Plan" value="a"><pm-radio value="a">A</pm-radio><pm-radio value="b">B</pm-radio></pm-radio-group>`, async (page) => {
    await page.evaluate(() => {
      const box = document.querySelector('pm-checkbox')!, plan = document.querySelector('pm-radio-group')!;
      box.addEventListener('pm-change', () => { box.checked = true; });
      plan.addEventListener('pm-change', () => { plan.value = 'a'; });
    });
    for (const name of ['checkbox', 'radio'] as const) await page.getByRole(name).last().evaluate((el: HTMLInputElement) => { el.click(); });
    await updated(page);
    expect(await page.getByRole('checkbox').isChecked()).toBe(true);
    expect(await page.getByRole('radio', { name: 'A' }).isChecked()).toBe(true);
    expect(await page.getByRole('radio', { name: 'B' }).isChecked()).toBe(false);
  }));
});

describe('open, closed and open again before it is gone', () => {
  for (const tag of ['pm-dialog', 'pm-drawer']) test(`${tag}: the last word counts`, on(`<${tag} heading="Filters">Text</${tag}>`, async (page) => {
    const open = await page.locator(tag).evaluate(async (el: HTMLElement & { open: boolean; updateComplete: Promise<unknown> }) => {
      document.documentElement.dataset['motion'] = 'full';
      for (const open of [true, false]) { el.open = open; await el.updateComplete; await new Promise((frame) => { requestAnimationFrame(frame); }); }
      const settled = new Promise((done) => { for (const name of ['pm-open-end', 'pm-close']) el.addEventListener(name, done); });
      el.open = true;
      await settled;
      return [el.open, el.shadowRoot!.querySelector('dialog')!.open];
    });
    expect(open).toEqual([true, true]);
  }));
});

describe('pressed twice, or opened and closed at once', () => {
  test('a double click on the close button of a banner is one dismissal', on('<pm-banner dismissible>Version 2 is here.</pm-banner>', async (page) => {
    await page.locator('pm-banner').evaluate((el) => { el.addEventListener('pm-dismiss', () => { el.dataset['told'] = `${el.dataset['told'] ?? ''}x`; }); });
    await page.locator('pm-banner button').dblclick();
    await page.locator('pm-banner').waitFor({ state: 'hidden' });
    expect(await attribute(page, 'pm-banner', 'data-told')).toBe('x');
    // Shown again, it can be dismissed again.
    await page.locator('pm-banner').evaluate((el: HTMLElement & { show(): Promise<void> }) => el.show());
    await page.locator('pm-banner button').click();
    await page.locator('pm-banner').waitFor({ state: 'hidden' });
    expect(await attribute(page, 'pm-banner', 'data-told')).toBe('xx');
  }));
  test('a double click on a day of the next month chooses that day, not the one that comes under the mouse', on('<pm-calendar value="2026-12-10"></pm-calendar>', async (page) => {
    const days = page.locator('pm-calendar .pm-day');
    const value = () => page.evaluate(() => document.querySelector('pm-calendar')!.value);
    await days.filter({ hasText: /^2$/ }).last().dblclick();
    await updated(page);
    expect(await value()).toBe('2027-01-02');
    // Two presses on one day are a range of that day.
    await page.evaluate(() => { Object.assign(document.querySelector('pm-calendar')!, { range: true, value: '' }); });
    await updated(page);
    await days.filter({ hasText: /^14$/ }).dblclick();
    expect(await value()).toBe('2027-01-14/2027-01-14');
  }));
  /** Counts an event of an element, for `counted`. */
  const count = (page: Page, tag: string, name: string) => page.locator(tag).evaluate((el, name) => { el.addEventListener(name, () => { el.dataset['count'] = String(Number(el.dataset['count'] ?? 0) + 1); }); }, name);
  const counted = (page: Page, tag: string) => attribute(page, tag, 'data-count');

  test('a double click on a command chooses it once', on('<pm-command></pm-command>', async (page) => {
    await count(page, 'pm-command', 'pm-select');
    for (const times of ['1', '2']) {
      await page.evaluate(() => { Object.assign(document.querySelector('pm-command')!, { items: [{ value: 'new', label: 'New project' }], open: true }); });
      await page.locator('pm-command [role="option"]').dblclick();
      await page.locator('pm-command dialog').waitFor({ state: 'hidden' });
      expect(await counted(page, 'pm-command')).toBe(times);
    }
  }));

  for (const tag of ['pm-dialog', 'pm-drawer'] as const) {
    test(`a double click on the button that opens a ${tag} leaves it open, and a click beside it closes it`, on(`<button id="open" style="position: fixed; inset: 8px auto auto 8px">Open</button><${tag} heading="Filters" dismiss="any">Text</${tag}>`, async (page) => {
      await page.evaluate((tag) => { document.getElementById('open')!.addEventListener('click', () => { document.querySelector(tag)!.open = true; }); }, tag);
      await count(page, tag, 'pm-request-close');
      await page.locator('#open').dblclick();
      await page.locator(`${tag} dialog`).waitFor();
      expect([await counted(page, tag), await page.evaluate((tag) => document.querySelector(tag)!.open, tag)]).toEqual([null, true]);
      await page.mouse.click(300, 20);
      await page.locator(`${tag} dialog`).waitFor({ state: 'hidden' });
      expect(await counted(page, tag)).toBe('1');
    }));
  }

  for (const tag of ['pm-date-picker range', 'pm-date-picker', 'pm-time-picker', 'pm-color-picker']) {
    test(`Escape in the field closes the popup of ${tag}, and not the dialog around it`, on(`<pm-dialog heading="Filters" open><${tag} label="Pick"></${tag.split(' ')[0]}></pm-dialog>`, async (page) => {
      const [name] = tag.split(' ');
      const popup = page.locator(`${name} [part="popup"]`);
      await page.locator(`${name} [aria-haspopup]`).first().waitFor();
      await page.locator(`${name} input`).evaluate((el) => { const host = el.getRootNode(); if (host instanceof ShadowRoot) Object.assign(host.host, { open: true }); });
      await popup.waitFor();
      await page.locator(`${name} input[part="control"]`).dblclick();
      expect(await popup.isVisible()).toBe(true);
      await page.keyboard.press('Escape');
      await popup.waitFor({ state: 'hidden' });
      expect(await page.evaluate(() => document.querySelector('pm-dialog')!.open)).toBe(true);
      await page.keyboard.press('Escape');
      await page.locator('pm-dialog dialog').waitFor({ state: 'hidden' });
    }));
  }

  test('a double click on Next is one step of a tour', on('<button id="new">New</button><pm-tour label="Tour"></pm-tour>', async (page) => {
    await page.evaluate(() => {
      const tour = document.querySelector('pm-tour')!;
      tour.steps = [{ target: '#new', title: 'One' }, { target: '#new', title: 'Two' }];
      tour.start();
    });
    const next = page.locator('.pm-tour-card [data-act="next"]');
    await next.dblclick();
    expect(await page.locator('.pm-tour-card').isVisible()).toBe(true);
    expect(await page.locator('.pm-tour-card').textContent()).toContain('Two');
    await next.click();
    await page.locator('.pm-tour-card').waitFor({ state: 'hidden' });
  }));

  for (const position of ['bottom-end', 'top-end']) for (const [button, both, one] of [['action', ['undo Second'], ['undo Second', 'undo First']], ['close', [], []]] as const) {
    test(`a double click on the ${button} of a toast (${position}) is not for the next one, which takes its place`, on(`<pm-toaster position="${position}"></pm-toaster>`, async (page) => {
      await page.evaluate(() => {
        const toaster = document.querySelector('pm-toaster')!;
        for (const title of ['First', 'Second']) {
          toaster.show({ title, duration: 0, action: { label: 'Undo', onClick: () => { document.body.dataset['undone'] = `${document.body.dataset['undone'] ?? ''}undo ${title},`; } } });
        }
      });
      const undone = async () => ((await attribute(page, 'body', 'data-undone')) ?? '').split(',').filter(Boolean);
      const first = page.locator('.pm-toast', { hasText: 'First' }), second = page.locator('.pm-toast', { hasText: 'Second' });
      await eventually(async () => { expect(await first.evaluate((el) => el.getAnimations().length)).toBe(0); expect(await second.evaluate((el) => el.getAnimations().length)).toBe(0); });
      const box = await second.locator(`.pm-toast-${button}`).boundingBox();
      const [x, y] = [box!.x + box!.width / 2, box!.y + box!.height / 2];
      await page.mouse.click(x, y);
      // The other one makes haste to stand there: the second press comes to it.
      await page.waitForFunction(([x, y, button]) => document.elementFromPoint(x, y)?.closest(`.pm-toast-${button}`)?.closest('.pm-toast')?.textContent?.includes('First'), [x, y, button] as const);
      await page.mouse.down({ clickCount: 2 });
      await page.mouse.up({ clickCount: 2 });
      await second.waitFor({ state: 'detached' });
      await updated(page);
      expect(await undone()).toEqual([...both]);
      expect(await first.evaluateAll((all) => all.map((el) => el.hasAttribute('data-closing')))).toEqual([false]);
      // A press of its own is for it.
      await first.locator(`.pm-toast-${button}`).click();
      await first.waitFor({ state: 'detached' });
      expect(await undone()).toEqual([...one]);
    }));
  }

  test('a double click on Next is one step of a wizard, and does not finish it', on('<form><pm-wizard label="Order"><pm-wizard-step label="Cart">1</pm-wizard-step><pm-wizard-step label="Pay">2</pm-wizard-step></pm-wizard></form>', async (page) => {
    await count(page, 'pm-wizard', 'pm-finish');
    await page.evaluate(() => { document.addEventListener('submit', (e) => { e.preventDefault(); }); });
    const next = page.locator('pm-wizard .pm-wizard-next');
    await next.dblclick();
    await updated(page);
    expect([await counted(page, 'pm-wizard'), await page.evaluate(() => document.querySelector('pm-wizard')!.current)]).toEqual([null, 1]);
    await next.click();
    expect(await counted(page, 'pm-wizard')).toBe('1');
  }));

  for (const [tag, html] of [['pm-collapsible', '<pm-collapsible label="More">Text</pm-collapsible>'], ['pm-fab', '<pm-fab label="Add"><pm-fab-action label="Note"></pm-fab-action></pm-fab>']] as const) {
    test(`${tag} that did not open does not say that it closed`, on(html, async (page) => {
      expect(await page.locator(tag).evaluate(async (el: HTMLElement & { open: boolean; updateComplete: Promise<unknown> }) => {
        const said: string[] = [];
        for (const name of ['pm-open', 'pm-close']) el.addEventListener(name, () => said.push(name));
        for (const states of [[true, false], [true], [false, true], [false]]) {
          for (const open of states) el.open = open;
          await el.updateComplete;
          said.push(String(el.open));
        }
        return said;
      })).toEqual(['false', 'pm-open', 'true', 'true', 'pm-close', 'false']);
    }));
  }
});

describe('the app has the last word, also in the event of the change', () => {
  for (const tag of ['pm-dialog', 'pm-drawer'] as const) for (const when of ['pm-open', 'pm-open-start']) {
    test(`${tag} that is closed again in ${when} is closed`, on(`<${tag} heading="Filters">Text</${tag}>`, async (page) => {
      await page.evaluate(([tag, when]) => {
        const el = document.querySelector(tag)!;
        el.addEventListener(when, () => { el.open = false; }, { once: true });
        el.addEventListener('pm-open-end', () => { el.dataset['ended'] = 'open'; });
        el.addEventListener('pm-close', () => { el.dataset['ended'] = 'closed'; });
        el.open = true;
      }, [tag, when] as const);
      await page.waitForFunction((tag) => document.querySelector(tag)!.dataset['ended'], tag);
      expect(await attribute(page, tag, 'data-ended')).toBe('closed');
      expect(await page.evaluate((tag) => document.querySelector(tag)!.open, tag)).toBe(false);
      // And opens as ever.
      await page.evaluate((tag) => { document.querySelector(tag)!.open = true; }, tag);
      await page.waitForFunction((tag) => document.querySelector(tag)!.dataset['ended'] === 'open', tag);
      expect(await page.locator(`${tag} dialog`).isVisible()).toBe(true);
    }));
  }

  test('pm-command that is opened again as soon as it has closed is open', on('<pm-command open></pm-command>', async (page) => {
    await page.locator('pm-command dialog').waitFor();
    await page.evaluate(async () => {
      const el = document.querySelector('pm-command')!;
      el.addEventListener('pm-close-end', () => {
        el.open = true;
        // The close event of the browser comes in a task of its own.
        el.shadowRoot!.querySelector('dialog')!.addEventListener('close', () => { queueMicrotask(() => { el.dataset['heard'] = ''; }); }, { once: true });
      }, { once: true });
      el.open = false;
    });
    await page.locator('pm-command[data-heard]').waitFor({ state: 'attached' });
    await updated(page);
    expect([await page.evaluate(() => document.querySelector('pm-command')!.open), await page.locator('pm-command dialog').isVisible()]).toEqual([true, true]);
  }));

  /** A table of two bills on two pages, whose app says no to every change. */
  const refused = (check: (page: Page) => Promise<void>) => on('<pm-data-table label="Bills" searchable selectable page-size="1"></pm-data-table>', async (page) => {
    await page.evaluate(async () => {
      const table = document.querySelector('pm-data-table')!;
      table.columns = [{ key: 'id', label: 'Bill' }];
      table.rows = [{ id: 'A' }, { id: 'B' }];
      await table.updateComplete;
      table.addEventListener('pm-filter', () => { table.filter = ''; });
      table.addEventListener('pm-page', () => { table.page = 1; });
      table.addEventListener('pm-selection-change', () => { table.selected = new Set(); });
    });
    await check(page);
  });
  test('a table shows the search that the app has put back', refused(async (page) => {
    const search = page.locator('pm-data-table input[type="search"]').first();
    await search.fill('A');
    await updated(page);
    expect(await search.inputValue()).toBe('');
  }));
  test('a table shows the page and the selection that the app has put back', refused(async (page) => {
    await page.locator('pm-data-table [aria-label="Next page"]').click();
    await updated(page);
    expect(await page.locator('pm-data-table [aria-current="page"]').innerText()).toBe('1');
    for (const part of ['tbody', 'thead']) {
      const box = page.locator(`pm-data-table ${part} input[type="checkbox"]`).first();
      await box.click();
      await updated(page);
      expect(await box.isChecked(), part).toBe(false);
    }
  }));

  test('a slider of the theme settings has a number when the page has written its style anew', on('<pm-theme-settings></pm-theme-settings>', async (page) => {
    const radius = page.locator('pm-theme-settings output').first();
    const start = await radius.innerText();
    await page.evaluate(() => { document.querySelector('pm-theme-settings')!.tune('--pm-radius', 13); });
    await updated(page);
    expect(await radius.innerText()).toBe('13 px');
    await page.evaluate(() => { document.documentElement.removeAttribute('style'); document.documentElement.setAttribute('data-text-size', 'sm'); });
    await eventually(async () => { expect(await radius.innerText()).toBe(start); });
  }));
});

describe('Enter that is held', () => {
  /** Enter goes down, and is held for some repeats once `ready` is there. */
  const hold = async (page: Page, ready: () => Promise<unknown>) => {
    await page.keyboard.down('Enter');
    await ready();
    for (let i = 0; i < 5; i++) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await updated(page);
  };
  /** The page keeps in `data-said` what these events told. */
  const listen = (page: Page, names: string[]) => page.evaluate((names) => {
    const { dataset } = document.body;
    for (const name of names) document.addEventListener(name, () => { dataset['said'] = `${dataset['said'] ?? ''}${name} `; });
  }, names);
  const said = async (page: Page) => ((await attribute(page, 'body', 'data-said')) ?? '').trim();
  const MENU = '<button id="open" popovertarget="menu">Open</button><pm-menu id="menu"><button role="menuitem">Delete</button></pm-menu>';

  for (const [what, html, inside] of [
    ['a menu', MENU, '#menu [role="menuitem"]'],
    ['a dialog', '<pm-button id="open" commandfor="box" command="--open">Open</pm-button><pm-dialog id="box" heading="Sure?" hide-close><button id="act">Delete</button></pm-dialog>', '#act'],
  ] as const) {
    test(`opens ${what}, and does not press what is in it`, on(html, async (page) => {
      await page.evaluate((inside) => { document.querySelector(inside)!.addEventListener('click', () => { document.dispatchEvent(new Event('acted')); }); }, inside);
      await listen(page, ['acted']);
      await page.locator('#open').focus();
      await hold(page, async () => {
        await page.locator(inside).waitFor();
        await page.locator(inside).focus();
      });
      expect(await said(page)).toBe('');
      expect(await page.locator(inside).isVisible()).toBe(true);
      // Pressed anew, it is for what has the focus.
      await page.keyboard.press('Enter');
      expect(await said(page)).toBe('acted');
    }));
  }

  test('opens the command palette, and runs none of its commands', on('<button id="open">Open</button><pm-command></pm-command>', async (page) => {
    await page.evaluate(() => {
      const palette = document.querySelector('pm-command')!;
      palette.items = [{ value: 'new', label: 'New project' }];
      document.getElementById('open')!.addEventListener('click', () => { palette.open = true; });
    });
    await listen(page, ['pm-select']);
    await page.locator('#open').focus();
    await hold(page, () => page.locator('pm-command [role="option"]').waitFor());
    expect(await said(page)).toBe('');
    await page.keyboard.press('Enter');
    expect(await said(page)).toBe('pm-select');
  }));

  test('chooses an item once, and does not open the menu again', on(MENU, async (page) => {
    await listen(page, ['pm-select']);
    await page.locator('#open').click();
    await page.locator('#menu [role="menuitem"]').focus();
    await hold(page, () => page.locator('#menu').waitFor({ state: 'hidden' }));
    expect(await said(page)).toBe('pm-select');
    expect(await page.locator('#menu').isVisible()).toBe(false);
  }));

  test('writes line after line in a text', on('<pm-dialog heading="Note" open><textarea id="text"></textarea></pm-dialog>', async (page) => {
    await page.locator('#text').focus();
    await hold(page, async () => {});
    expect((await page.locator('#text').inputValue()).length).toBe(6);
  }));

  test('is one step of a tour', on('<button id="new">New</button><pm-tour label="Tour"></pm-tour>', async (page) => {
    await page.evaluate(() => {
      const tour = document.querySelector('pm-tour')!;
      tour.steps = ['One', 'Two', 'Three'].map((title) => ({ target: '#new', title }));
      tour.start();
    });
    await page.locator('.pm-tour-card [data-act="next"]').focus();
    await hold(page, async () => {});
    expect(await page.evaluate(() => document.querySelector('pm-tour')!.index)).toBe(1);
  }));

  test('on the action of a toast is not for the next one', on('<pm-toaster></pm-toaster>', async (page) => {
    await page.evaluate(() => {
      for (const title of ['First', 'Second']) document.querySelector('pm-toaster')!.show({ title, duration: 0, action: { label: 'Undo', onClick: () => { document.dispatchEvent(new Event(`undo-${title}`)); } } });
    });
    await listen(page, ['undo-First', 'undo-Second']);
    const first = page.locator('.pm-toast', { hasText: 'First' }), second = page.locator('.pm-toast', { hasText: 'Second' });
    await second.locator('.pm-toast-action').focus();
    await hold(page, () => second.waitFor({ state: 'detached' }));
    expect(await said(page)).toBe('undo-Second');
    expect(await first.evaluateAll((all) => all.map((el) => el.hasAttribute('data-closing')))).toEqual([false]);
  }));

  const OPTIONS = `options='[{"value":"a","label":"Ada","children":[{"value":"b","label":"Ben"},{"value":"c","label":"Cy"}]}]'`;
  /** What a held key must leave as one press does: the events of the page, and what is said of it. */
  for (const [what, html, key, at, before, told] of [
    ['opens a speed dial, and does not press its action', '<pm-fab label="New"><button>Note</button></pm-fab>', 'Enter', 'pm-fab .pm-fab-main', [], ['pm-toggle', 'pm-open']],
    ['opens a cascader, and does not choose', `<pm-cascader label="City" value="b" ${OPTIONS}></pm-cascader>`, 'Enter', 'pm-cascader button', [], []],
    ['chooses once in a list of countries', '<pm-phone-input label="Phone" value="+14155550123" countries="US,CA"></pm-phone-input>', 'Enter', 'pm-phone-input button', ['Enter', 'ArrowDown'], ['pm-change']],
    ['checks once in a tree of options', `<pm-tree-select label="Folder" multiple expand-all ${OPTIONS}></pm-tree-select>`, 'Enter', 'pm-tree-select button', ['ArrowDown', 'ArrowDown'], ['pm-change']],
    ['chooses once in a combobox of several', '<pm-combobox label="Who" multiple><option>Ada</option><option>Ben</option></pm-combobox>', 'Enter', 'pm-combobox input', ['ArrowDown', 'ArrowDown'], ['pm-change']],
    ['checks once in a tree', '<pm-tree label="Files" selection="checkbox"><pm-tree-item label="Ada" value="a"></pm-tree-item></pm-tree>', 'Space', 'pm-tree-item', [], ['pm-check']],
    ['is one day of a range', '<pm-calendar range month="2026-05"></pm-calendar>', 'Enter', 'pm-calendar .pm-day[tabindex="0"]', [], []],
  ] as const) {
    test(what, on(html, async (page) => {
      const control = page.locator(at).first();
      await control.focus();
      for (const k of before) { await page.keyboard.press(k); await updated(page); }
      await listen(page, ['pm-toggle', 'pm-open', 'pm-close', 'pm-change', 'pm-check']);
      await page.keyboard.down(key);
      await updated(page);
      const once = await said(page);
      const open = await control.getAttribute('aria-expanded');
      for (let i = 0; i < 5; i++) { await page.keyboard.down(key); await updated(page); }
      await page.keyboard.up(key);
      await updated(page);
      expect(await said(page)).toBe(once);
      expect(await control.getAttribute('aria-expanded')).toBe(open);
      for (const name of told) expect(once).toContain(name);
    }));
  }

  test('goes into the control of a cell, and does not press it', on('<pm-data-table row-key="id"></pm-data-table>', async (page) => {
    await page.evaluate(() => {
      const table = document.querySelector('pm-data-table')!;
      const button = document.createElement('button');
      button.textContent = 'Delete';
      button.onclick = () => { document.dispatchEvent(new Event('acted')); };
      table.columns = [{ key: 'id', label: 'Act', render: () => button }];
      table.rows = [{ id: 1 }];
    });
    await listen(page, ['acted']);
    await page.locator('pm-data-table tbody td[data-c]').first().focus();
    await hold(page, async () => {});
    expect(await said(page)).toBe('');
    await page.keyboard.press('Enter');
    expect(await said(page)).toBe('acted');
  }));
});

describe('a tour and a cascader on a phone', () => {
  const phone = (html: string, check: (page: Page) => Promise<void>) => on(html, async (page) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { document.documentElement.setAttribute('mobile', ''); });
    await check(page);
  });
  const start = (page: Page) => page.locator('pm-tour').evaluate((el) => {
    Object.assign(el, { steps: [{ title: 'One' }, { title: 'Two' }] });
    (el as HTMLElement & { start(): void }).start();
  });
  const index = (page: Page) => page.locator('pm-tour').evaluate((el) => (el as HTMLElement & { index: number }).index);

  test('Escape ends the tour when the focus has left its card', phone('<pm-tour></pm-tour><p id="text">Text</p>', async (page) => {
    await start(page);
    await page.locator('#text').click({ position: { x: 2, y: 2 } });
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
    await page.keyboard.press('Escape');
    await eventually(async () => { expect(await index(page)).toBe(-1); });
  }));
  test('what is open on the page takes Escape before the tour', on('<pm-tour></pm-tour><button popovertarget="more">More</button><div id="more" popover>More</div>', async (page) => {
    await start(page);
    await page.getByRole('button', { name: 'More' }).click();
    const open = () => page.locator('#more').evaluate((el) => el.matches(':popover-open'));
    expect(await open()).toBe(true);
    await page.keyboard.press('Escape');
    await eventually(async () => { expect(await open()).toBe(false); });
    expect(await index(page)).toBe(0);
    await page.keyboard.press('Escape');
    await eventually(async () => { expect(await index(page)).toBe(-1); });
  }));
  test('the sheet of a cascader is as wide as the screen', phone('<pm-cascader label="Place"></pm-cascader>', async (page) => {
    await page.locator('pm-cascader').evaluate((el) => { Object.assign(el, { options: [{ value: 'a', label: 'Asia', children: [{ value: 'i', label: 'India' }] }] }); });
    await updated(page);
    await page.locator('pm-cascader').getByRole('combobox').click();
    await eventually(async () => {
      const box = await page.locator('.pm-cascader-panel').evaluate((el) => { const { left, width } = el.getBoundingClientRect(); return { left, width }; });
      expect(box).toEqual({ left: 0, width: 390 });
    });
  }));
});
