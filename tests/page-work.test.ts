/**
 * The work an element gives the browser while a page is put together, and what waits until it is near the screen.
 *
 * - Elements look at the page together, once everything of a task is in it (look.ts): however many are put in, one by
 *   one as a router does it, the page is styled once for all of them.
 * - An element draws once when it starts, not again for something it could have known.
 * - A rule for an element that is not defined yet leaves the content of all others alone.
 * - A code block draws when it comes near the screen (near-screen.ts), in the box its text had until then.
 *
 * Chrome's trace tells what was worked out and for how many elements. The counts are the same on a slow machine.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, BrowserContextOptions, Page } from 'playwright-core';
import { CATALOG } from '../packages/elements/src/catalog';
import type { PmCodeBlock } from '../packages/elements/src/components/code-block';
import { BROWSER, elementsDefined, launch, serve } from './serve';

setDefaultTimeout(60_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

/** A page with Prismora's stylesheet and every element, and `body` in it from the start. Its errors fail the test. */
async function open(body: string, use: (page: Page) => Promise<void>, options: BrowserContextOptions = {}, before?: () => void): Promise<void> {
  const context = await browser.newContext({ viewport: { width: 1000, height: 800 }, ...options });
  try {
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    if (before) await page.addInitScript(before);
    await page.addInitScript(() => {
      /** The last moment before a frame is painted: its callbacks have run and it is laid out. */
      const beforeThePaint = () => new Promise<void>((done) => requestAnimationFrame(() => {
        const box = new ResizeObserver(() => { box.disconnect(); done(); });
        box.observe(document.documentElement);
      }));
      Object.assign(window, { beforeThePaint });
    });
    await page.route('**/page-work.html', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><html lang="en"><head><title>Page work</title><link rel="icon" href="data:,">
      <link rel="stylesheet" href="/packages/elements/css/dist/prismora.css"><script type="module" src="/packages/elements/dist/prismora.standalone.js"></script></head><body><main>${body}</main></body></html>` }));
    await page.goto(`http://localhost:${server.port}/page-work.html`);
    await page.waitForFunction(() => customElements.get('pm-button'));
    await elementsDefined(page);
    await painted(page);
    await use(page);
    expect(errors).toEqual([]);
  } finally { await context.close(); }
}
declare global { interface Window { beforeThePaint(): Promise<void>; gone: WeakRef<Element>[] } }
/** Two frames were made: what an element asked an observer or the next frame for is there. */
const painted = (page: Page) => page.evaluate(async () => { await window.beforeThePaint(); await window.beforeThePaint(); });

/** An event of Chrome's trace, as far as it is read here. */
interface TraceEvent { name: string; ph: string; ts: number; pid: number; args: { elementCount?: number } }
/** Runs `action` and gives the elements of each time the browser worked out styles meanwhile, and how often it did after each `performance.mark('part: …')` of the action. */
async function work(page: Page, action: () => Promise<unknown>): Promise<{ styled: number[]; marks: Record<string, number> }> {
  const cdp = await page.context().newCDPSession(page);
  const events: TraceEvent[] = [];
  cdp.on('Tracing.dataCollected', ({ value }) => { events.push(...value as unknown as TraceEvent[]); });
  const ended = new Promise((done) => cdp.once('Tracing.tracingComplete', done));
  await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'blink.user_timing'] } });
  await page.evaluate(() => { performance.mark('work-begins'); });
  await action();
  await page.evaluate(() => { performance.mark('work-ends'); });
  await cdp.send('Tracing.end');
  await ended;
  await cdp.detach();
  const [begins, ends] = ['work-begins', 'work-ends'].map((name) => events.find((event) => event.name === name));
  if (!begins || !ends) throw new Error('The trace has no marks');
  const styled: number[] = [];
  const marks: Record<string, number> = {};
  let mark = '';
  for (const event of events.filter(({ pid, ts }) => pid === begins.pid && ts > begins.ts && ts < ends.ts).sort((a, b) => a.ts - b.ts)) {
    if (event.name.startsWith('part: ')) marks[mark = event.name.slice(6)] = 0;
    else if (event.name === 'UpdateLayoutTree' && event.ph === 'X') {
      styled.push(event.args.elementCount ?? 0);
      marks[mark] = (marks[mark] ?? 0) + 1;
    }
  }
  return { styled, marks };
}

describe.if(BROWSER === 'chromium')('putting elements in a page', () => {
  /** A page of some length: 900 elements of its own. */
  const TEXT = Array.from({ length: 100 }, (_, i) => `<section><h2>Part ${i}</h2><p>Some <b>text</b> with <a href="#x">a link</a> and <code>code</code>.</p><ul><li>One</li><li>Two</li></ul></section>`).join('');
  const KINDS = [
    '<pm-button>Save</pm-button>', '<pm-badge>New</pm-badge>', '<pm-input label="Name"></pm-input>', '<pm-switch label="On"></pm-switch>', '<pm-avatar name="Ada Lovelace"></pm-avatar>',
    '<pm-tabs label="Parts"><pm-tab>A</pm-tab><pm-tab>B</pm-tab><pm-tab-panel>One</pm-tab-panel><pm-tab-panel>Two</pm-tab-panel></pm-tabs>',
    '<pm-segmented label="View" value="a"><pm-segment value="a">A</pm-segment><pm-segment value="b">B</pm-segment></pm-segmented>',
    '<pm-progress value="40" label="Done"></pm-progress>', '<pm-code-block label="app.ts">const a = 1;</pm-code-block>', '<pm-alert heading="Saved">All is well.</pm-alert>',
  ];

  // All of them are in the page before the first one looks at it, and a handful of passes follow: their shadow trees, the
  // places they measure, the elements in them. With a look of each one's own it was 121 passes, and 60 layouts.
  const together = (styled: number[], elements: number) => {
    expect(styled[0], styled.join()).toBeGreaterThanOrEqual(elements);
    expect(styled.length, styled.join()).toBeLessThanOrEqual(8);
  };

  test('200 elements of ten kinds, put in one by one, are styled together', () => open(`<div id="stage"></div>${TEXT}`, async (page) => {
    const { styled } = await work(page, () => page.evaluate(async (kinds) => {
      const stage = document.getElementById('stage');
      const template = document.createElement('template');
      for (let i = 0; i < 200; i++) {
        template.innerHTML = kinds[i % kinds.length] ?? '';
        stage?.append(document.importNode(template.content, true));
      }
      await window.beforeThePaint();
      await window.beforeThePaint();
    }, KINDS));
    together(styled, 200);
  }));

  test('a page changed node by node, with nodes that are kept and moved, is styled together', () => open(TEXT, async (page) => {
    const { styled } = await work(page, () => page.evaluate(async (kinds) => {
      const main = document.querySelector('main');
      const old = [...main?.children ?? []];
      const template = document.createElement('template');
      template.innerHTML = Array.from({ length: 100 }, (_, i) => `<section><h2>New ${i}</h2>${kinds[i % 10]}${kinds[(i + 3) % 10]}</section>`).join('');
      for (const [i, node] of [...document.importNode(template.content, true).children].entries()) {
        // Every tenth part is one of the old page's, from another place in it.
        const kept = i % 10 === 9 && old.pop();
        if (kept) main?.insertBefore(kept, old[i] ?? null);
        if (old[i]) old[i]?.replaceWith(node);
        else main?.append(node);
      }
      await window.beforeThePaint();
      await window.beforeThePaint();
    }, KINDS));
    together(styled, 300);
  }));

  test('five of any element, put in one by one, are styled as often as one', () => open(`<div id="stage"></div>${TEXT}`, async (page) => {
    // Each one has something of its own to wait for: a picture that comes, the size of a canvas, a header of whole pixels.
    const EACH = ['pm-image', 'pm-signature', 'pm-data-table'];
    const { marks } = await work(page, () => page.evaluate(async (demos) => {
      const stage = document.getElementById('stage');
      const template = document.createElement('template');
      const put = async (name: string, times: number) => {
        performance.mark(`part: ${name}/${times}`);
        stage?.replaceChildren();
        for (let i = 0; i < times; i++) stage?.append(document.importNode(template.content, true));
        for (let frame = 0; frame < 3; frame++) await window.beforeThePaint();
      };
      for (const { tag, demo } of demos) {
        template.innerHTML = demo;
        await put(tag, 1);
        await put(tag, 5);
      }
    }, CATALOG.map(({ tag, demo }) => ({ tag, demo }))));
    const more = CATALOG.flatMap(({ tag }) => {
      const [one = 0, five = 0] = [marks[`${tag}/1`], marks[`${tag}/5`]];
      return one > 0 && five <= one + 3 ? [] : `${tag}: ${one} times, five of it ${five} times`;
    });
    expect(more.filter((line) => !EACH.some((tag) => line.startsWith(`${tag}:`)))).toEqual([]);
  }));

  test('a page in the background, where no frames come, lets go of the elements that are taken out of it', () => open('', async (page) => {
    await page.evaluate(async (kinds) => {
      const frames: unknown[] = [];
      window.requestAnimationFrame = (callback) => frames.push(callback);
      window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
      const gone: WeakRef<Element>[] = [];
      for (const kind of kinds) for (let i = 0; i < 5; i++) {
        document.body.insertAdjacentHTML('beforeend', kind);
        const el = document.body.lastElementChild;
        if (el instanceof HTMLElement) gone.push(new WeakRef(el));
        await new Promise((done) => setTimeout(done));
        el?.remove();
      }
      Object.assign(window, { gone });
    }, ['<pm-input label="Name"></pm-input>', '<pm-code-block>const a = 1;</pm-code-block>', '<pm-app-bar><h1>Mail</h1></pm-app-bar>']);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('HeapProfiler.collectGarbage');
    expect(await page.evaluate(() => window.gone.flatMap((ref) => ref.deref()?.localName ?? []))).toEqual([]);
  }));

  test('an element of an app that gets defined leaves the thousand elements in it as they are', () => open(`<app-page>${TEXT}</app-page>`, async (page) => {
    const { styled } = await work(page, () => page.evaluate(async () => {
      customElements.define('app-page', class extends HTMLElement {});
      await window.beforeThePaint();
    }));
    expect(styled.reduce((sum, elements) => sum + elements, 0)).toBeLessThan(20);
  }));

  test('a style that a script writes on a box leaves the thousand elements in it as they are', () => open(`<div id="box">${TEXT}</div>`, async (page) => {
    const { styled } = await work(page, () => page.evaluate(async () => {
      document.getElementById('box')?.style.setProperty('translate', '1px');
      await window.beforeThePaint();
    }));
    expect(styled.reduce((sum, elements) => sum + elements, 0)).toBeLessThan(20);
  }));

  test('an open list goes with its field while the page scrolls, and leaves its 500 rows as they are', () => open(`
    <div style="block-size: 300px"></div><pm-combobox label="Row"></pm-combobox><div style="block-size: 3000px"></div>`, async (page) => {
    await page.locator('pm-combobox').evaluate((el) => { Object.assign(el, { options: Array.from({ length: 500 }, (_, i) => ({ value: String(i), label: `Row ${i}` })) }); });
    await page.locator('pm-combobox input').click();
    await painted(page);
    const top = () => page.locator('pm-combobox .pm-listbox-popup').evaluate((el) => el.getBoundingClientRect().top);
    const before = await top();
    const { styled } = await work(page, () => page.evaluate(async () => {
      for (let i = 0; i < 5; i++) { scrollBy(0, 10); await window.beforeThePaint(); }
    }));
    expect(await top()).toBe(before - 50);
    expect(styled.reduce((sum, elements) => sum + elements, 0), styled.join()).toBeLessThan(200);
  }));
});

test('an element draws once when it starts, but for what it learns from the page', () => open('<div id="stage"></div>', async (page) => {
  // The width it has, a picture that came, a disabled group around it, the slot it ends in, text that is typed or told to
  // a screen reader, a number that counts up, a control that can carry its words.
  const LEARN = ['pm-bulk-bar', 'pm-chart', 'pm-checkbox', 'pm-format-number', 'pm-icon', 'pm-image', 'pm-indicator', 'pm-marquee', 'pm-scroll-area', 'pm-typewriter'];
  const more = await page.evaluate(async (demos) => {
    // The base class of the elements, where each update passes.
    let base: object | null = customElements.get('pm-button')?.prototype ?? null;
    while (base && !(Object.hasOwn(base, 'performUpdate') && Object.hasOwn(base, 'emit'))) base = Object.getPrototypeOf(base);
    const update: unknown = base && Reflect.get(base, 'performUpdate');
    if (!base || typeof update !== 'function') throw new Error('The base class was not found');
    const updates = new Map<Element, number>();
    Reflect.set(base, 'performUpdate', function (this: Element) { updates.set(this, (updates.get(this) ?? 0) + 1); return update.call(this); });
    const stage = document.getElementById('stage');
    const out: string[] = [];
    for (const demo of demos) {
      updates.clear();
      if (stage) stage.innerHTML = demo;
      for (let frame = 0; frame < 3; frame++) await window.beforeThePaint();
      for (const [el, n] of updates) if (n > 1) out.push(el.localName);
    }
    return [...new Set(out)].sort();
  }, CATALOG.map(({ demo }) => demo));
  expect(more.filter((tag) => !LEARN.includes(tag))).toEqual([]);
}));

test('the arrows beside a row of tabs come and go in the frame that shows the new size, without a "ResizeObserver loop" error', () => open(`
  <div id="box"><pm-tabs label="Parts">${'<pm-tab>Name</pm-tab>'.repeat(6)}${'<pm-tab-panel>Text</pm-tab-panel>'.repeat(6)}</pm-tabs></div>`, async (page) => {
  expect(await page.evaluate(async () => {
    const box = document.getElementById('box'), tabs = document.querySelector('pm-tabs'), first = document.querySelector('pm-tab');
    if (!box || !tabs || !first) throw new Error('The tabs are missing');
    const errors: string[] = [];
    addEventListener('error', (event: ErrorEvent) => errors.push(event.message));
    const arrows: boolean[] = [];
    for (const change of [
      () => { box.style.inlineSize = '200px'; }, () => { box.style.inlineSize = ''; },
      () => { first.textContent = 'A long name '.repeat(20); }, () => { first.textContent = 'Name'; },
      () => { box.style.inlineSize = '200px'; tabs.setAttribute('orientation', 'vertical'); }, () => tabs.removeAttribute('orientation'),
    ]) {
      change();
      // Not beforeThePaint(): its own observer, of the whole page, would let the row be told of twice in a frame.
      for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame);
      arrows.push(!!tabs.shadowRoot?.querySelector('.pm-tab-scroll:not([hidden])'));
    }
    return { errors, arrows };
  })).toEqual({ errors: [], arrows: [true, false, true, false, false, true] });
}));

test('an element has the default of the place and the theme that its task ends with, and the first frame shows it', () => open(`
  <style>.soft { --pm-default-button-variant: soft } .ghost { --pm-default-button-variant: ghost }</style>
  <div class="soft"></div><div class="ghost"></div><div class="soft"></div><div></div><div id="themed"></div>`, async (page) => {
  const got = await page.evaluate(async () => {
    document.documentElement.dataset['motion'] = 'none';
    const [soft, ghost, changing, styled, themed] = document.querySelectorAll('main > div');
    if (!soft || !ghost || !changing || !styled || !themed) throw new Error('The scopes are not in the page');
    const cases: Record<string, (el: Element) => unknown> = {
      'put in': (el) => soft.append(el),
      'moved on in the same task': (el) => { soft.append(el); ghost.append(el); },
      'taken out and put in elsewhere': (el) => { soft.append(el); el.remove(); ghost.append(el); },
      'moved after it stood in the page': async (el) => { soft.append(el); await window.beforeThePaint(); ghost.append(el); },
      'put in, then its scope changed': (el) => { changing.append(el); changing.className = 'ghost'; },
      'put in, then a style on its scope': (el) => { styled.append(el); styled.setAttribute('style', '--pm-default-button-variant: ghost'); },
      'put in, then a theme came': (el) => { themed.append(el); document.head.insertAdjacentHTML('beforeend', '<style>#themed { --pm-default-button-variant: ghost }</style>'); },
      'its own': (el) => { el.setAttribute('variant', 'link'); soft.append(el); },
    };
    const look = (el: Element) => [el.getAttribute('data-variant'), getComputedStyle(el.shadowRoot?.querySelector('.pm-button') ?? el).backgroundColor];
    const out: Record<string, unknown> = {};
    for (const [name, change] of Object.entries(cases)) {
      const el = document.createElement('pm-button');
      await change(el);
      await el.updateComplete;
      const drawn = look(el);
      await window.beforeThePaint();
      // The same button with the variant written on it.
      const written = document.createElement('pm-button');
      written.setAttribute('variant', drawn[0] ?? '');
      document.body.append(written);
      await written.updateComplete;
      out[name] = [drawn[0], String(look(el)) === String(drawn), String(look(written)) === String(drawn)];
    }
    return out;
  });
  expect(got).toEqual({
    'put in': ['soft', true, true],
    'moved on in the same task': ['ghost', true, true],
    'taken out and put in elsewhere': ['ghost', true, true],
    'moved after it stood in the page': ['ghost', true, true],
    'put in, then its scope changed': ['ghost', true, true],
    'put in, then a style on its scope': ['ghost', true, true],
    'put in, then a theme came': ['ghost', true, true],
    'its own': ['link', true, true],
  });
}));

test('elements read the defaults again when a style on a box around them can have changed one, and otherwise not', () => open(`
  <style>#box { --pm-default-button-variant: var(--look, soft) }</style>
  <div id="box" class="open">${'<pm-button>Save</pm-button>'.repeat(5)}</div>`, async (page) => {
  const got = await page.evaluate(async () => {
    const box = document.getElementById('box');
    const read = CSSStyleDeclaration.prototype.getPropertyValue;
    let reads = 0;
    CSSStyleDeclaration.prototype.getPropertyValue = function (name) {
      if (name === '--pm-default-button-variant') reads++;
      return read.call(this, name);
    };
    const variants = () => [...new Set([...document.querySelectorAll('pm-button')].map((el) => el.dataset['variant']))].join();
    /** The defaults the buttons have in the next frame, and how many of them read theirs for that. */
    const after = async (change: () => void) => {
      reads = 0;
      change();
      await window.beforeThePaint();
      return `${variants()} ${reads / 5}`;
    };
    return {
      'nothing': await after(() => {}),
      'where the box stands, for a script that moves it': await after(() => { for (let i = 0; i < 5; i++) box?.style.setProperty('translate', `${i}px`); }),
      'the class it has': await after(() => { if (box) box.className = 'open'; }),
      'what the default is worked out from': await after(() => box?.style.setProperty('--look', 'ghost')),
      'the default': await after(() => box?.style.setProperty('--pm-default-button-variant', 'outline')),
      'no style': await after(() => box?.removeAttribute('style')),
    };
  });
  expect(got).toEqual({
    'nothing': 'soft 0',
    'where the box stands, for a script that moves it': 'soft 0',
    'the class it has': 'soft 0',
    'what the default is worked out from': 'ghost 1',
    'the default': 'outline 1',
    'no style': 'soft 1',
  });
}));

test('the header of a data table keeps its height when it had another one for a moment of a frame', () => open(`
  <div id="box"><pm-data-table label="People" columns='[{"key":"name","header":"Name"}]' rows='[{"name":"Ada"}]'></pm-data-table></div>`, async (page) => {
  const { before, after } = await page.evaluate(async () => {
    const box = document.getElementById('box'), row = document.querySelector('pm-data-table')?.shadowRoot?.querySelector('thead tr'), cell = row?.querySelector('th');
    if (!box || !row || !cell) throw new Error('The table is missing');
    const height = async () => {
      for (let frame = 0; frame < 4; frame++) await new Promise(requestAnimationFrame);
      return row.getBoundingClientRect().height;
    };
    // A layout that answers to its own size.
    new ResizeObserver(() => { cell.style.paddingBlock = ''; }).observe(box);
    const before = await height();
    box.style.blockSize = '900px';
    cell.style.paddingBlock = '30.4px';
    return { before, after: await height() };
  });
  expect(after).toBe(before);
}));

describe('code blocks', () => {
  const FAR = '<div style="block-size: 3000px"></div>';
  const CODE = 'const a = 1;\nconst b = 2;';
  /** Which blocks of the page are drawn, by their place in it. */
  const drawn = (page: Page) => page.evaluate(() => [...document.querySelectorAll('pm-code-block')].flatMap((el, i) => (el.shadowRoot ? i : [])));
  /** The page scrolled by `step` pixels for each of `frames` frames: the blocks that a frame showed before they were drawn. */
  const seenUndrawn = (page: Page, step: number, frames: number) => page.evaluate(async ({ step, frames }) => {
    const late: string[] = [];
    for (let i = 0; i < frames; i++) {
      scrollBy({ top: step, behavior: 'instant' });
      await window.beforeThePaint();
      for (const [n, el] of document.querySelectorAll('pm-code-block').entries()) {
        const { top, bottom } = el.getBoundingClientRect();
        if (bottom > 0 && top < innerHeight && !el.shadowRoot?.querySelector('.pm-code')) late.push(`block ${n} in frame ${i}`);
      }
    }
    return late;
  }, { step, frames });
  const page30 = Array.from({ length: 30 }, (_, i) => `<pm-code-block label="Part ${i}">const part = ${i};</pm-code-block>${FAR}`).join('');

  test('of thirty blocks on a page the one on the screen draws in the first frame, the others as they come near', () => open(page30, async (page) => {
    expect(await drawn(page)).toEqual([0]);
    expect(await seenUndrawn(page, 300, 45)).toEqual([]);
    // Passed on the way: 0 to 4. Engines differ in how far below the window "near" ends.
    expect((await drawn(page)).filter((block) => block > 5)).toEqual([]);
    // A jump: the frame that shows a far place for the first time shows its blocks drawn.
    expect(await seenUndrawn(page, 30_000, 1)).toEqual([]);
    expect((await drawn(page)).length).toBeLessThan(12);
  }));

  test('a block put in on the screen is drawn in the frame that shows it first', () => open('', async (page) => {
    const shown = await page.evaluate(async () => {
      const put = () => { const el = document.createElement('pm-code-block'); el.textContent = 'const a = 1;'; document.body.prepend(el); return el; };
      const inTask = put();
      await window.beforeThePaint();
      const first = !!inTask.shadowRoot?.querySelector('.pm-code');
      // And while a frame is being made.
      let inFrame: Element | undefined;
      requestAnimationFrame(() => { inFrame = put(); });
      await window.beforeThePaint();
      return [first, !!inFrame?.shadowRoot?.querySelector('.pm-code')];
    });
    expect(shown).toEqual([true, true]);
  }));

  test('print draws every block before the pages are made', () => open(page30, async (page) => {
    if (BROWSER === 'chromium') await page.pdf();
    else await page.evaluate(() => { dispatchEvent(new Event('beforeprint')); });
    expect(await drawn(page)).toHaveLength(30);
    expect(await page.evaluate(() => document.querySelectorAll(':state(undrawn)').length)).toBe(0);
    // At once, not a moment later: a script that prints is still running then.
    await page.evaluate((code) => { document.querySelector('main')?.insertAdjacentHTML('beforeend', `<pm-code-block id="last">${code}</pm-code-block>`); }, CODE);
    await painted(page);
    expect(await page.evaluate(() => {
      const last = document.getElementById('last');
      const before = !!last?.shadowRoot;
      dispatchEvent(new Event('beforeprint'));
      return [before, last?.shadowRoot?.querySelector('pre')?.textContent];
    })).toEqual([false, CODE]);
  }));

  test('a block in a closed panel draws in the frame that opens it', () => open(`
    <pm-tabs label="Code"><pm-tab>A</pm-tab><pm-tab>B</pm-tab><pm-tab-panel>Text</pm-tab-panel><pm-tab-panel><pm-code-block>${CODE}</pm-code-block></pm-tab-panel></pm-tabs>
    <details><summary>More</summary><pm-code-block>${CODE}</pm-code-block></details>
    <div id="closed" hidden><pm-code-block>${CODE}</pm-code-block></div>`, async (page) => {
    expect(await drawn(page)).toEqual([]);
    const frames = await page.evaluate(async () => {
      const blocks = [...document.querySelectorAll('pm-code-block')];
      document.querySelector('pm-tabs')?.setAttribute('selected', '1');
      const details = document.querySelector('details');
      if (details) details.open = true;
      document.getElementById('closed')?.removeAttribute('hidden');
      const out: string[] = [];
      for (let i = 0; i < 4; i++) {
        await window.beforeThePaint();
        out.push(...blocks.flatMap((el, n) => (el.checkVisibility() && !el.shadowRoot?.querySelector('.pm-code') ? `block ${n} in frame ${i}` : [])));
      }
      return out;
    });
    expect(frames).toEqual([]);
    expect(await drawn(page)).toEqual([0, 1, 2]);
  }));

  test('the text, highlighted or not, stays in its place and the block keeps its size when it draws', async () => {
    const PRE = '<pre><code><b>const</b> a = 1;\nconst b = 2;</code></pre>';
    const blocks: Record<string, string> = {
      'text': `<pm-code-block>${CODE}</pm-code-block>`,
      'a line too long': `<pm-code-block label="long">${'word '.repeat(300)}\nend</pm-code-block>`,
      'a last line break': `<pm-code-block label="config.ts" language="js">${CODE}\n</pm-code-block>`,
      'line numbers': `<pm-code-block line-numbers>${CODE}</pm-code-block>`,
      'a prompt': `<pm-code-block prompt="$" language="shell">npm install\nnpm start</pm-code-block>`,
      'compact': `<pm-code-block compact>npm install</pm-code-block>`,
      'compact, a prompt': `<pm-code-block compact prompt="$">npm install</pm-code-block>`,
      'compact, highlighted': `<pm-code-block compact>${PRE}</pm-code-block>`,
      'max-lines, short': `<pm-code-block max-lines="4">${CODE}</pm-code-block>`,
      'highlighted': `<pm-code-block label="app.ts">${PRE}</pm-code-block>`,
      'highlighted, actions': `<pm-code-block label="app.ts">${PRE}<button slot="actions">Run</button></pm-code-block>`,
      'highlighted, max-lines, short': `<pm-code-block max-lines="4">${PRE}</pm-code-block>`,
      'versions': `<pm-code-block variant="bun"><pre data-variant="npm">npm install</pre><pre data-variant="bun">bun install\nbun start</pre></pm-code-block>`,
    };
    // What the text in the page cannot stand for is drawn at once, as far away as it is.
    const never: Record<string, string> = {
      'code': `<pm-code-block code="const a = 1;"></pm-code-block>`,
      'wrap': `<pm-code-block wrap>${'word '.repeat(300)}</pm-code-block>`,
      'max-lines, long': `<pm-code-block max-lines="1">${CODE}</pm-code-block>`,
      'highlighted, max-lines, long': `<pm-code-block max-lines="1">${PRE}</pm-code-block>`,
      'lines around it': `<pm-code-block>\n\n  ${CODE}\n\n</pm-code-block>`,
      'other elements': `<pm-code-block>npm <b>install</b></pm-code-block>`,
    };
    const SCREENS: Record<string, BrowserContextOptions> = { wide: {}, narrow: { viewport: { width: 390, height: 800 } }, touch: { viewport: { width: 390, height: 800 }, hasTouch: true } };
    for (const mode of ['light', 'dark']) for (const [screen, options] of Object.entries(SCREENS)) {
      await open(FAR + [...Object.values(blocks), ...Object.values(never)].join('<p>Text</p>'), async (page) => {
        await page.evaluate((mode) => { document.documentElement.dataset['mode'] = mode; }, mode);
        await painted(page);
        const names = [...Object.keys(blocks), ...Object.keys(never)];
        expect((await drawn(page)).map((i) => names[i])).toEqual(Object.keys(never));
        const changed = await page.evaluate(async (names) => {
          const look = (el: PmCodeBlock) => {
            const walk = document.createTreeWalker(el.shadowRoot?.querySelector('pre') ?? el, NodeFilter.SHOW_TEXT);
            const range = document.createRange();
            // The first text that is drawn: not of a version that is hidden.
            for (let text = walk.nextNode(); text; text = walk.nextNode()) {
              range.selectNodeContents(text);
              if (range.getClientRects().length) break;
            }
            const box = el.getBoundingClientRect();
            const [line] = range.getClientRects();
            // Line numbers and a prompt take their place at the start of the line when they are drawn.
            const start = el.lineNumbers || el.prompt ? 0 : (line?.left ?? 0) - box.left;
            return [box.width, box.height, (line?.top ?? 0) - box.top, start].map((n) => Math.round(n * 10) / 10).join(' ');
          };
          const out: string[] = [];
          for (const [i, el] of [...document.querySelectorAll('pm-code-block')].entries()) {
            if (el.shadowRoot) continue;
            const before = look(el);
            await Reflect.get(el, 'updateComplete');
            await window.beforeThePaint();
            const after = look(el);
            if (before !== after || !el.shadowRoot) out.push(`${names[i]}: ${before}, then ${after}`);
          }
          return out;
        }, names);
        expect(changed, `${mode}, ${screen}`).toEqual([]);
      }, options);
    }
  });

  test('whoever needs a block that waits has it drawn, and its value is there without that', async () => {
    const needs: Record<string, (page: Page) => Promise<unknown>> = {
      'updateComplete': (page) => page.evaluate(() => Reflect.get(document.querySelector('pm-code-block') ?? {}, 'updateComplete')),
      'copy()': (page) => page.evaluate(() => { void document.querySelector('pm-code-block')?.copy(); }),
      'choose()': (page) => page.evaluate(() => { document.querySelector('pm-code-block')?.choose('b'); }),
      'a property': (page) => page.evaluate(() => { const el = document.querySelector('pm-code-block'); if (el) el.code = 'const c = 3;'; }),
      'the focus': (page) => page.evaluate(() => { document.querySelector('pre')?.focus({ preventScroll: true }); }),
      'the Tab key': (page) => page.keyboard.press('Tab'),
      'a search in the page': (page) => page.keyboard.press('ControlOrMeta+f'),
    };
    for (const [name, need] of Object.entries(needs)) {
      await open(`${FAR}<pm-code-block><pre data-variant="a">one</pre><pre data-variant="b">two</pre></pm-code-block>`, async (page) => {
        expect(await page.evaluate(() => document.querySelector('pm-code-block')?.value)).toBe('one');
        expect(await drawn(page), `${name}: before`).toEqual([]);
        await need(page);
        await painted(page);
        expect(await drawn(page), name).toEqual([0]);
      });
    }
  });

  // A framework that takes over the HTML of a server compares each tag with its own: React reports an attribute too many.
  test('a block that waits leaves its tag as the page wrote it, and an attribute that the page adds stays', () => open(`${FAR}
    <pm-code-block label="a">${CODE}</pm-code-block><pm-code-block label="b"><pre>${CODE}</pre></pm-code-block><pm-code-block>${'word '.repeat(300)}</pm-code-block>
    <div hidden><pm-code-block>${CODE}</pm-code-block></div><div style="content-visibility: auto"><pm-code-block>${CODE}</pm-code-block><pm-code-block><pre>${CODE}</pre></pm-code-block></div>`, async (page) => {
    const tags = () => page.evaluate(() => [...document.querySelectorAll('pm-code-block')].map((el) => [...el.attributes].map((a) => `${a.name}=${a.value}`).join()));
    expect(await tags()).toEqual(['label=a', 'label=b', '', '', '', '']);
    // A box that scrolls has to be a Tab stop. This one does not scroll before it is drawn.
    expect(await drawn(page)).toEqual([]);
    expect(await page.evaluate(() => [...document.querySelectorAll('pm-code-block')].map((el) => getComputedStyle(el).overflowX))).toEqual(Array(6).fill('hidden'));
    await page.evaluate(() => { document.querySelector('pm-code-block')?.setAttribute('tabindex', '0'); });
    await page.keyboard.press('Tab');
    await painted(page);
    expect(await drawn(page)).toHaveLength(6);
    expect(await tags()).toEqual(['label=a,tabindex=0', 'label=b', '', '', '', '']);
  }));

  test('blocks that wait follow the version chosen in another one, still without being drawn', () => {
    const block = '<pm-code-block sync="page-work"><pre data-variant="a">one</pre><pre data-variant="b">two</pre></pm-code-block>';
    return open(block + FAR + block, async (page) => {
      const shown = () => page.evaluate(() => [...document.querySelectorAll('pm-code-block')].map((el) => [el.value, ...[...el.querySelectorAll('pre')].flatMap((pre) => (pre.checkVisibility() ? pre.textContent : []))]));
      expect(await shown()).toEqual([['one', 'one'], ['one', 'one']]);
      await page.evaluate(() => { document.querySelector('pm-code-block')?.choose('b'); });
      await painted(page);
      expect(await shown()).toEqual([['two', 'two'], ['two', 'two']]);
      expect(await drawn(page)).toEqual([0]);
    });
  });

  test('a block waits only where a stylesheet lays out its text, and a browser can tell when it comes near', async () => {
    await open(FAR, async (page) => {
      expect(await page.evaluate(async (code) => {
        const host = document.body.appendChild(document.createElement('div'));
        const root = host.attachShadow({ mode: 'open' });
        root.innerHTML = `<div style="display: grid"><pm-code-block>${code}</pm-code-block></div>`;
        await window.beforeThePaint();
        return !!root.querySelector('pm-code-block')?.shadowRoot;
      }, CODE)).toBe(true);
    });
    await open(page30, async (page) => { expect(await drawn(page)).toHaveLength(30); }, {}, () => { Reflect.deleteProperty(window, 'IntersectionObserver'); });
    await open(page30, async (page) => { expect(await drawn(page)).toHaveLength(30); }, {}, () => { CSS.supports = () => false; });
    // A scrollbar that takes room is part of the height, and only the drawn block has it.
    await open(`${FAR}<pm-code-block>${CODE}</pm-code-block><pm-code-block>${'word '.repeat(300)}</pm-code-block>`, async (page) => { expect(await drawn(page)).toEqual([1]); }, {}, () => {
      Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true, get(this: Element) { return this === document.documentElement ? innerWidth - 15 : Math.floor(this.getBoundingClientRect().width); } });
    });
  });
});
