/**
 * Behaviour of the simplest elements in a real browser: checkbox, switch, dialog, tooltip, card, button group,
 * skeleton, spinner, and one control height for every control of a size. They are used everywhere, so what users and assistive technology rely on is pinned here.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Browser, type Page } from 'playwright-core';
import type { PmCard } from '@prismora/elements/card';
import manifest from '../packages/elements/components.json';
import { CATALOG } from '../packages/elements/src/catalog';
import { type ApiAttribute, MANIFEST } from '../packages/elements/src/manifest';
import { codeVariantScript } from '../packages/elements/src/utils/code-variants';
import { partsOf, samples } from '../tools/samples';
import { openLooks } from './looks';
import { BROWSER, elementsDefined, eventually, launch, rendering, serve, settle, updated } from './serve';

setDefaultTimeout(20_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
let page: Page;
const errors: string[] = [];

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
  page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  page.setDefaultTimeout(4000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.port}/tests/fixtures/basics.html`);
  await page.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready);
  // Under this hook's limit, not the first test's: a fresh WebKit on a CI runner needs seconds for its first frames.
  await rendering(page);
  await page.waitForTimeout(200);
  // Its own limit, not the tests' 20 s: the first Chrome start on a CI runner takes about 10 s and now and then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

type Bag = Record<string, unknown>;
const prop = <T>(id: string, key: string) => page.evaluate(([i, k]) => (document.getElementById(i!) as unknown as Bag)[k!], [id, key]) as Promise<T>;
const formData = () => page.evaluate(() => Object.fromEntries(new FormData(document.getElementById('f') as HTMLFormElement)));
/** Count events `name` on element `id` from now on, keeping the last detail. */
const record = (id: string, name: string) => page.evaluate(([i, n]) => {
  const w = window as unknown as Bag;
  const fresh = !(`n_${i}_${n}` in w);
  w[`n_${i}_${n}`] = 0;
  if (fresh) document.getElementById(i!)!.addEventListener(n!, (e) => { w[`n_${i}_${n}`] = (w[`n_${i}_${n}`] as number) + 1; w[`d_${i}_${n}`] = (e as CustomEvent).detail; });
}, [id, name]);
const count = (id: string, name: string) => page.evaluate(([i, n]) => (window as unknown as Bag)[`n_${i}_${n}`], [id, name]) as Promise<number>;
const detail = (id: string, name: string) => page.evaluate(([i, n]) => (window as unknown as Bag)[`d_${i}_${n}`], [id, name]);
const dialogOpen = (id: string) => page.evaluate((i) => Boolean(document.getElementById(i)!.shadowRoot!.querySelector('dialog')!.open), id);

/**
 * The default that the comment of an attribute states: "(default 3)", or "`auto` (default)". Words that are no value
 * of it are none, nor is "(default 240; 200 for a donut)", which depends on another attribute.
 */
const statedDefault = ({ name, type, values, description = '' }: ApiAttribute): string | undefined => {
  if (name === 'popover') return undefined; // the element sets it itself when it comes to the page
  const value = (/\([Dd]efault:? `?([\w.-]+)`?[),:]/.exec(description) ?? /`?\b([\w-]+)`? \(default[),;:]/.exec(description))?.[1];
  if (value === undefined) return undefined;
  return (values ? values.includes(value) : type === 'number' ? Number.isFinite(Number(value)) : /-key$|^height$/.test(name)) ? value : undefined;
};

describe('basics', () => {
  test('every element can be made with document.createElement (how React, Vue, Solid and Angular make them)', async () => {
    // An element that gives itself an attribute or a child in its constructor fails here, and stays a plain unknown element.
    const tags = [...new Set(readFileSync(join(import.meta.dir, '../packages/elements/src/registry.ts'), 'utf8').match(/'pm-[a-z-]+'/g)!.map((tag) => tag.slice(1, -1)))];
    expect(tags.length).toBeGreaterThan(100);
    errors.length = 0;
    const failed = await page.evaluate((tags) => tags.filter((tag) => { const el = document.createElement(tag); return el.constructor !== customElements.get(tag) || el.attributes.length > 0 || el.childNodes.length > 0; }), tags);
    expect(failed).toEqual([]);
    expect(errors).toEqual([]);
  });
  test('the markup in the samples of the docs is drawn without an error or a warning', async () => {
    const tab = await page.context().newPage();
    const said: string[] = [];
    tab.on('pageerror', (e) => said.push(e.message));
    // A picture or a page that only the reader has is not found here.
    tab.on('console', (m) => { if (/^(?:error|warning)$/.test(m.type()) && !m.text().startsWith('Failed to load resource')) said.push(m.text()); });
    await tab.goto(`http://localhost:${server.port}/tests/fixtures/basics.html`);
    await tab.waitForFunction(() => Reflect.get(window, '__ready'));
    let drawn = 0;
    const wrong: string[] = [];
    for (const sample of samples()) {
      for (const markup of partsOf(sample).markup) {
        said.length = 0;
        const empty = await tab.evaluate(async (markup) => {
          // In a document of its own first: its scripts, sheets and frames are the reader's.
          const read = new DOMParser().parseFromString(markup, 'text/html');
          for (const el of read.querySelectorAll('script, link, style, iframe, base, meta')) el.remove();
          const box = document.createElement('main');
          box.append(...document.importNode(read.body, true).childNodes);
          document.body.replaceChildren(box);
          const own = [...box.querySelectorAll('*')].filter((el) => el.localName.startsWith('pm-'));
          await Promise.all(own.map((el) => Reflect.get(el, 'updateComplete')));
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          return own.filter((el) => !el.matches(':defined') || el.shadowRoot?.childElementCount === 0).map((el) => `<${el.localName}> is empty`);
        }, markup);
        drawn++;
        wrong.push(...[...said, ...empty].map((text) => `${sample.where}: ${text}`));
      }
    }
    await tab.close();
    expect(wrong).toEqual([]);
    expect(drawn).toBeGreaterThan(40);
  });
  test('an attribute set to the default that its comment states looks as it does without it', async () => {
    const wanted = MANIFEST.components.flatMap((c) => c.attributes.flatMap((a) => {
      const value = a.default === undefined ? statedDefault(a) : undefined;
      if (value === undefined) return [];
      const entry = CATALOG.find((e) => e.tag === c.tag);
      const top = entry?.childOf ? CATALOG.find((e) => e.tag === entry.childOf) : entry;
      const others = a.values?.filter((v) => v !== value) ?? (a.type === 'number' ? [String(Number(value) + 1), '1'] : ['nothing']);
      return top ? [{ tag: c.tag, name: a.name, value, others, demo: top.demo }] : [];
    }));
    const tab = await (await browser.newContext({ viewport: { width: 1100, height: 900 }, reducedMotion: 'reduce' })).newPage();
    await tab.goto(`http://localhost:${server.port}/tests/fixtures/basics.html`);
    await tab.waitForFunction(() => Reflect.get(window, '__ready'));
    await tab.evaluate(() => { document.documentElement.dataset['motion'] = 'none'; });
    const wrong: string[] = [];
    let told = 0;
    for (const one of wanted) {
      const { same, differs } = await tab.evaluate(async ({ tag, name, value, others, demo }) => {
        const box = document.createElement('main');
        box.innerHTML = demo;
        document.body.replaceChildren(box);
        const all = [...box.querySelectorAll(tag)];
        const look = async () => {
          await Promise.all([...box.querySelectorAll('*')].map((el) => Reflect.get(el, 'updateComplete')));
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          const lines: string[] = [];
          const walk = (el: Element) => {
            const { x, y, width, height } = el.getBoundingClientRect();
            const css = getComputedStyle(el);
            const text = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.nodeValue?.trim()).join('');
            lines.push([el.localName, el.getAttribute('aria-level'), text, x, y, width, height, css.display, css.color, css.backgroundColor, css.borderWidth, css.boxShadow, css.position, css.objectFit, css.justifyContent].join('|'));
            for (const child of [...el.shadowRoot?.children ?? [], ...el.children]) if (child.localName !== 'style') walk(child);
          };
          walk(box);
          return lines.join('\n');
        };
        const set = async (to: string | null) => { for (const el of all) { if (to === null) el.removeAttribute(name); else el.setAttribute(name, to); } return look(); };
        await look();
        const without = await set(null);
        const same = await set(value) === without;
        let differs = false;
        for (const other of others) differs ||= await set(other) !== without;
        return { same, differs };
      }, one);
      if (!same) wrong.push(`${one.tag} ${one.name}: ${one.value}`);
      if (differs) told++;
    }
    await tab.context().close();
    expect(wrong, 'The comment of the attribute states another default than the element has.').toEqual([]);
    // The others show on a phone, opened, or with data of their own: there the demo looks the same with any value.
    expect(told).toBeGreaterThan(30);
  });
  test('checkbox: click and Space toggle, events, form value, required', async () => {
    await record('cb', 'pm-change');
    const input = page.locator('#cb input');
    expect(await input.getAttribute('type')).toBe('checkbox');
    expect(await input.evaluate((el: HTMLInputElement) => el.labels?.[0]?.textContent?.trim())).toContain('Accept the terms');
    expect(await formData()).not.toHaveProperty('terms');
    // Required and unchecked: the form does not submit.
    await page.locator('#submit').click();
    expect(await page.evaluate(() => (window as unknown as Bag).__submitted)).toBeUndefined();
    expect(await page.evaluate(() => (document.getElementById('f') as HTMLFormElement).checkValidity())).toBe(false);

    await input.click();
    expect(await prop('cb', 'checked')).toBe(true);
    expect(await count('cb', 'pm-change')).toBe(1);
    expect(await formData()).toMatchObject({ terms: 'yes' });
    await input.focus();
    await page.keyboard.press('Space');
    expect(await prop('cb', 'checked')).toBe(false);
    expect(await count('cb', 'pm-change')).toBe(2);
    await page.keyboard.press('Space');
    await page.locator('#submit').click();
    expect(await page.evaluate(() => (window as unknown as Bag).__submitted)).toBe(1);
  });

  test('checkbox: indeterminate clears on click, disabled does nothing and is not submitted', async () => {
    const ind = page.locator('#cb-ind input');
    expect(await ind.evaluate((el: HTMLInputElement) => el.indeterminate)).toBe(true);
    await ind.click();
    expect(await prop('cb-ind', 'indeterminate')).toBe(false);
    expect(await prop('cb-ind', 'checked')).toBe(true);

    expect(await page.locator('#cb-off input').isDisabled()).toBe(true);
    await page.locator('#cb-off').click({ force: true });
    expect(await prop('cb-off', 'checked')).toBe(true);
    expect(await formData()).not.toHaveProperty('off');
  });

  test('switch: role, toggle by click and keyboard, readonly, form reset', async () => {
    await record('sw', 'pm-change');
    const input = page.locator('#sw input');
    expect(await input.getAttribute('role')).toBe('switch');
    expect((await formData()).alerts).toBe('on');
    await input.click();
    expect(await prop('sw', 'checked')).toBe(false);
    expect(await formData()).not.toHaveProperty('alerts');
    await input.focus();
    await page.keyboard.press('Space');
    expect(await prop('sw', 'checked')).toBe(true);
    expect(await count('sw', 'pm-change')).toBe(2);

    // Read-only: focusable and announced, but click and Space change nothing.
    await page.locator('#sw-ro input').click();
    await page.keyboard.press('Space');
    expect(await prop('sw-ro', 'checked')).toBe(false);
    expect(await page.locator('#sw-ro input').evaluate((el: HTMLInputElement) => [el.checked, el.getAttribute('aria-readonly')])).toEqual([false, 'true']);

    // Reset returns every control to the state in the markup.
    await input.click();
    await page.locator('#reset').click();
    expect(await prop('sw', 'checked')).toBe(true);
    expect(await prop('cb', 'checked')).toBe(false);
    expect(await prop('cb-off', 'checked')).toBe(true);
  });

  test('dialog: opens from an invoker, names itself, traps focus, Esc closes and returns focus', async () => {
    await record('dlg', 'pm-open');
    await record('dlg', 'pm-close');
    await page.locator('#open-dlg').click();
    await page.waitForFunction(() => document.getElementById('dlg')!.shadowRoot!.querySelector('dialog')!.open);
    expect(await count('dlg', 'pm-open')).toBe(1);
    expect(await prop('dlg', 'open')).toBe(true);
    const named = await page.evaluate(() => {
      const root = document.getElementById('dlg')!.shadowRoot!;
      const d = root.querySelector('dialog')!;
      return {
        modal: d.matches(':modal'),
        title: root.getElementById(d.getAttribute('aria-labelledby')!)?.textContent?.trim(),
        description: root.getElementById(d.getAttribute('aria-describedby')!)?.textContent?.trim(),
      };
    });
    expect(named).toEqual({ modal: true, title: 'Delete project', description: 'This cannot be undone.' });

    // Focus starts inside and never reaches the page behind, however far Tab goes (the browser's own toolbar is
    // part of the cycle, where the page reports <body>).
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest('#dlg')))).toBe(true);
    const visited = new Set<string>();
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('Tab');
      visited.add(await page.evaluate(() => { const a = document.activeElement; return !a || a === document.body ? 'body' : a.closest('#dlg') ? `dlg:${a.id || a.tagName}` : `outside:${a.id}`; }));
    }
    expect([...visited].filter((v) => v.startsWith('outside'))).toEqual([]);
    expect([...visited].filter((v) => v.startsWith('dlg')).length).toBeGreaterThanOrEqual(3);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('dlg')!.shadowRoot!.querySelector('dialog')!.open);
    // The close event comes a task after the dialog closes.
    await page.waitForFunction(() => (window as unknown as Bag)['n_dlg_pm-close'] === 1);
    expect(await count('dlg', 'pm-close')).toBe(1);
    expect(await prop('dlg', 'open')).toBe(false);
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('open-dlg');
  });

  test('dialog: show() and close(value), the open attribute, and the close button', async () => {
    await record('dlg', 'pm-close');
    await page.evaluate(() => (document.getElementById('dlg') as unknown as { show(): void }).show());
    await page.waitForFunction(() => document.getElementById('dlg')!.shadowRoot!.querySelector('dialog')!.open);
    await page.evaluate(() => (document.getElementById('dlg') as unknown as { close(v: string): Promise<void> }).close('deleted'));
    // The close event comes a task after the dialog closes: wait for it, not for the closed state.
    await page.waitForFunction(() => (window as unknown as Bag)['n_dlg_pm-close'] === 1);
    expect(await detail('dlg', 'pm-close')).toEqual({ returnValue: 'deleted' });

    await page.evaluate(() => document.getElementById('dlg')!.setAttribute('open', ''));
    await page.waitForFunction(() => document.getElementById('dlg')!.shadowRoot!.querySelector('dialog')!.open);
    await page.locator('#dlg').locator('button[aria-label]').first().click();
    await page.waitForFunction(() => !document.getElementById('dlg')!.shadowRoot!.querySelector('dialog')!.open);
    await page.waitForFunction(() => !document.getElementById('dlg')!.hasAttribute('open'));
    await page.waitForFunction(() => (window as unknown as Bag)['n_dlg_pm-close'] === 2);
    // The return value does not leak into the next close.
    expect(await detail('dlg', 'pm-close')).toEqual({ returnValue: '' });
  });

  test('dialog: dismiss="none" ignores Esc and has no close button; dismiss="any" closes on an outside click', async () => {
    await page.evaluate(() => (document.getElementById('dlg-locked') as unknown as { show(): void }).show());
    await page.waitForFunction(() => document.getElementById('dlg-locked')!.shadowRoot!.querySelector('dialog')!.open);
    expect(await page.locator('#dlg-locked').locator('button[aria-label]').count()).toBe(0);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    expect(await dialogOpen('dlg-locked')).toBe(true);
    await page.evaluate(() => (document.getElementById('dlg-locked') as unknown as { close(): Promise<void> }).close());
    await page.waitForFunction(() => !document.getElementById('dlg-locked')!.shadowRoot!.querySelector('dialog')!.open);

    await page.evaluate(() => (document.getElementById('dlg-any') as unknown as { show(): void }).show());
    await page.waitForFunction(() => document.getElementById('dlg-any')!.shadowRoot!.querySelector('dialog')!.open);
    await page.mouse.click(8, 8);
    await page.waitForFunction(() => !document.getElementById('dlg-any')!.shadowRoot!.querySelector('dialog')!.open);
  });

  test('tooltip: names an unnamed trigger, describes a named one, shows on focus and hover, Esc hides', async () => {
    const wiring = await page.evaluate(() => ({
      role: document.getElementById('tip1')!.getAttribute('role'),
      icon: document.getElementById('tip-icon')!.getAttribute('aria-labelledby'),
      named: document.getElementById('tip-named')!.getAttribute('aria-describedby'),
      namedLabel: document.getElementById('tip-named')!.hasAttribute('aria-labelledby'),
      sibling: document.getElementById('tip-sibling')!.getAttribute('aria-describedby') === document.getElementById('tip3')!.id,
    }));
    expect(wiring).toEqual({ role: 'tooltip', icon: 'tip1', named: 'tip2', namedLabel: false, sibling: true });
    const open = (id: string) => page.evaluate((i) => document.getElementById(i)!.matches(':popover-open'), id);

    await page.locator('#tip-named').focus();
    expect(await open('tip2')).toBe(true);
    // Placed next to its trigger, inside the viewport.
    const boxes = await page.evaluate(() => ({ tip: document.getElementById('tip2')!.getBoundingClientRect().toJSON(), trigger: document.getElementById('tip-named')!.getBoundingClientRect().toJSON() }));
    expect(boxes.tip.width).toBeGreaterThan(20);
    expect(Math.abs((boxes.tip.x + boxes.tip.width / 2) - (boxes.trigger.x + boxes.trigger.width / 2))).toBeLessThan(80);
    expect(Math.min(Math.abs(boxes.tip.bottom - boxes.trigger.top), Math.abs(boxes.tip.top - boxes.trigger.bottom))).toBeLessThan(24);
    await page.keyboard.press('Escape');
    expect(await open('tip2')).toBe(false);

    await page.locator('#tip-icon').hover();
    await page.waitForFunction(() => document.getElementById('tip1')!.matches(':popover-open'));
    // Hoverable (WCAG 1.4.13): moving onto the tooltip keeps it open.
    await page.locator('#tip1').hover();
    await page.waitForTimeout(300);
    expect(await open('tip1')).toBe(true);
    await page.mouse.move(900, 700);
    await page.waitForFunction(() => !document.getElementById('tip1')!.matches(':popover-open'));
  });

  test('card: heading and description, optional regions render only when used', async () => {
    const read = (id: string) => page.evaluate((i) => {
      const root = document.getElementById(i)!.shadowRoot!;
      return {
        article: Boolean(root.querySelector('article')),
        title: root.querySelector('.pm-card-title')?.textContent?.trim() ?? null,
        description: root.querySelector('.pm-card-description')?.textContent?.trim() ?? null,
        header: Boolean(root.querySelector('header')), footer: Boolean(root.querySelector('footer')), media: Boolean(root.querySelector('.pm-card-media')),
      };
    }, id);
    expect(await read('card')).toEqual({ article: true, title: 'Storage', description: '42% used', header: true, footer: true, media: false });
    expect(await read('card-plain')).toEqual({ article: true, title: null, description: null, header: false, footer: false, media: false });
    // A header slot replaces the heading attribute.
    expect(await read('card-custom')).toEqual({ article: true, title: null, description: null, header: true, footer: false, media: true });
    await page.evaluate(() => { (document.getElementById('card') as unknown as Bag).heading = 'Disk'; });
    await page.waitForFunction(() => document.getElementById('card')!.shadowRoot!.querySelector('.pm-card-title')?.textContent?.trim() === 'Disk');
  });

  test('card: initial slot assignment and replacement keep the current render', async () => {
    const draws = await page.evaluate(async () => {
      const card: PmCard = document.createElement('pm-card');
      const render = card.render.bind(card);
      let count = 0;
      card.render = () => { count++; return render(); };
      const footer = Object.assign(document.createElement('span'), { slot: 'footer', textContent: 'Next' });
      card.append('Body', footer);
      document.body.append(card);
      const snapshot = async () => {
        await new Promise(requestAnimationFrame);
        await card.updateComplete;
        return [count, !!card.shadowRoot?.querySelector('footer')];
      };
      try {
        const initial = await snapshot();
        card.replaceChildren('Updated', footer);
        const replaced = await snapshot();
        footer.remove();
        const removed = await snapshot();
        card.append(footer);
        return [initial, replaced, removed, await snapshot()];
      } finally {
        card.remove();
      }
    });
    expect(draws).toEqual([[1, true], [1, true], [2, false], [3, true]]);
  });

  test('button group: labelled group, marks first / middle / last and follows changes', async () => {
    const marks = (id: string) => page.evaluate((i) => [...document.getElementById(i)!.children].map((c) => c.getAttribute('data-group')), id);
    expect(await page.evaluate(() => { const g = document.getElementById('bg')!.shadowRoot!.querySelector('[role="group"]')!; return g.getAttribute('aria-label'); })).toBe('Text alignment');
    expect(await marks('bg')).toEqual(['first', 'middle', 'last']);
    expect(await marks('bg-one')).toEqual([null]);
    await page.evaluate(() => document.getElementById('bg')!.lastElementChild!.remove());
    await page.waitForFunction(() => document.getElementById('bg')!.lastElementChild!.getAttribute('data-group') === 'last');
    expect(await marks('bg')).toEqual(['first', 'last']);
    // The joined buttons touch: no gap between them.
    const gap = await page.evaluate(() => { const [a, b] = [...document.getElementById('bg')!.children].map((c) => c.getBoundingClientRect()); return Math.round(b!.left - a!.right); });
    expect(gap).toBeLessThanOrEqual(0);
  });

  test('skeleton: hidden from assistive technology, lines, shape and size', async () => {
    const read = (id: string) => page.evaluate((i) => {
      const root = document.getElementById(i)!.shadowRoot!;
      const bars = [...root.querySelectorAll<HTMLElement>('.pm-skeleton')];
      return { hidden: root.firstElementChild!.getAttribute('aria-hidden'), bars: bars.length, w: bars.map((b) => Math.round(b.getBoundingClientRect().width)), h: bars.map((b) => Math.round(b.getBoundingClientRect().height)), shape: bars[0]!.dataset.shape ?? null };
    }, id);
    const one = await read('sk');
    expect(one.hidden).toBe('true');
    expect(one.bars).toBe(1);
    expect(one.h[0]).toBeGreaterThan(0);
    const lines = await read('sk-lines');
    expect(lines.bars).toBe(3);
    expect(lines.w[2]).toBeLessThan(lines.w[0]!); // the last line is shorter, like a paragraph
    const circle = await read('sk-circle');
    expect(circle).toMatchObject({ shape: 'circle', w: [48], h: [48] });
  });

  test('spinner: a named status, sized by `size`', async () => {
    const read = (id: string) => page.evaluate((i) => {
      const s = document.getElementById(i)!.shadowRoot!.querySelector<HTMLElement>('.pm-spinner')!;
      return { role: s.getAttribute('role'), label: s.getAttribute('aria-label'), size: Math.round(s.getBoundingClientRect().width) };
    }, id);
    const a = await read('sp');
    const b = await read('sp-named');
    expect(a.role).toBe('status');
    expect(a.label).toBeTruthy();
    expect(b.label).toBe('Saving the file');
    expect(b.size).toBeGreaterThan(a.size);
  });

  test('prose hyphenates its text and never its code', async () => {
    const hyphens = await page.evaluate(() => Object.fromEntries(['p', 'code', 'kbd', 'pre'].map((t) => [t, getComputedStyle(document.querySelector(`#prose ${t}`)!).hyphens])));
    expect(hyphens).toEqual({ p: 'auto', code: 'manual', kbd: 'manual', pre: 'manual' });
  });

  /**
   * Heights of every control of `/tests/fixtures/heights.html`, by size row, and of the site header's actions. The page
   * is opened by itself (its own tab), so a row of controls measured there is what an app's row is.
   */
  const heights = async (options: { touch?: boolean; script?: boolean; density?: string } = {}) => {
    const ctx = await browser.newContext(options.touch ? { viewport: { width: 412, height: 900 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 900 } });
    const tab = await ctx.newPage();
    // Before the elements are defined: the server's markup, drawn by Prismora's CSS alone.
    if (options.script === false) await tab.route(/prismora\.standalone\.js$/, (route) => route.abort());
    await tab.goto(`http://localhost:${server.port}/tests/fixtures/heights.html`);
    await tab.waitForFunction(() => document.querySelectorAll('#rows .row').length === 5);
    if (options.script !== false) await tab.waitForFunction(() => [...document.querySelectorAll('#rows *')].every((el) => !el.localName.startsWith('pm-') || customElements.get(el.localName)));
    if (options.density) await tab.evaluate((density) => { document.documentElement.dataset.density = density; }, options.density);
    await rendering(tab);
    const measured = await tab.evaluate(() => {
      const box = (el: Element) => Math.round(el.getBoundingClientRect().height * 100) / 100;
      const rows: Record<string, Record<string, number>> = {};
      for (const row of document.querySelectorAll<HTMLElement>('#rows .row')) {
        rows[row.dataset.size!] = Object.fromEntries([...row.querySelectorAll<HTMLElement>('[data-control]')].map((c) => [c.dataset.control!, box(c.firstElementChild!)]));
      }
      const header = [...document.querySelectorAll('#header .pm-site-actions > *')].map(box);
      return { rows, header, switches: [...document.querySelectorAll('[data-control="pm-theme-switch"] > *')].map((el) => Math.round(el.getBoundingClientRect().width)) };
    });
    await ctx.close();
    return measured;
  };
  const sameHeight = (row: Record<string, number>) => {
    const [first] = Object.values(row);
    return Object.fromEntries(Object.entries(row).filter(([, h]) => Math.abs(h - first!) > 0.5));
  };

  test('one control height per size: buttons, icon buttons, segmented, theme switch, inputs, selects and the search trigger line up', async () => {
    for (const [touch, density] of [[false, ''], [true, ''], [false, 'compact']] as const) {
      const { rows, header } = await heights({ touch, density });
      expect(Object.keys(rows)).toEqual(['xs', 'sm', 'md', 'lg', 'xl']);
      for (const [size, row] of Object.entries(rows)) {
        expect(Object.keys(row).length).toBeGreaterThan(12);
        // Every control of the row as tall as the first: nothing listed is off.
        expect({ size, touch, density, off: sameHeight(row) }).toEqual({ size, touch, density, off: {} });
      }
      // Each size is taller than the one before (the tokens are used, not one fixed height); on a touch screen the
      // sizes up to the medium one are a finger's size, 44 px.
      const high = Object.values(rows).map((row) => row['pm-button']!);
      if (touch) expect(high.slice(0, 3)).toEqual([44, 44, 44]);
      expect(high.map((h, i) => i > (touch ? 2 : 0) && h <= high[i - 1]!)).not.toContain(true);
      // A site header: search trigger, theme switch, an icon link and an icon button, one height with no app CSS.
      expect(header.length).toBe(4);
      expect(new Set(header).size).toBe(1);
      expect(header[0]).toBe(rows.md!['pm-button']!);
    }
  });

  test('a combobox\'s arrow is a select\'s at every size: the text\'s size, as far from the end as the text from the start', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const tab = await ctx.newPage();
    await tab.goto(`http://localhost:${server.port}/tests/fixtures/heights.html`);
    await tab.waitForFunction(() => document.querySelectorAll('#rows .row').length === 5 && !!customElements.get('pm-combobox'));
    await rendering(tab);
    const arrows = await tab.evaluate(() => [...document.querySelectorAll<HTMLElement>('#rows .row')].map((row) => {
      const select = row.querySelector('[data-control=".pm-select"] select')!;
      const combo = row.querySelector('[data-control="pm-combobox"] pm-combobox')!.shadowRoot!;
      const svg = combo.querySelector('.pm-combobox-icon svg')!.getBoundingClientRect();
      const box = combo.querySelector('.pm-combobox')!.getBoundingClientRect();
      const cs = getComputedStyle(select);
      return { size: row.dataset.size, select: [Math.round(Number.parseFloat(cs.fontSize)), Math.round(Number.parseFloat(cs.paddingLeft) + Number.parseFloat(cs.borderLeftWidth))], combobox: [Math.round(svg.width), Math.round(box.right - svg.right)] };
    }));
    // Before: a 16 px arrow in a box as wide as a medium control, at every size.
    for (const a of arrows) expect({ size: a.size, combobox: a.combobox }).toEqual({ size: a.size, combobox: a.select });
    await ctx.close();
  });

  test('before the elements are defined, the controls that hold their box are already the height of their size', async () => {
    const { rows, header, switches } = await heights({ script: false });
    // As wide too, so the header around it stays where it is.
    expect(switches).toEqual((await heights()).switches);
    for (const row of Object.values(rows)) {
      // Plain-HTML controls and the elements that reserve their box before they start.
      const held = ['pm-button', 'pm-button icon', '.pm-button', '.pm-button icon', '.pm-segmented', 'pm-segmented', 'pm-theme-switch', 'pm-theme-switch toggle', 'pm-copy-button', 'pm-input', '.pm-input', '.pm-select', '.pm-search-trigger', '.pm-toggle', 'pm-toggle', 'pm-toggle-group'];
      expect(sameHeight(Object.fromEntries(held.map((k) => [k, row[k]!])))).toEqual({});
    }
    expect(new Set(header).size).toBe(1);
  });

  test('tabs: align puts the tabs at the start, centre or end of their row, or shares the row out, defined or not yet', async () => {
    const places = async (script: boolean) => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const tab = await ctx.newPage();
      if (!script) await tab.route(/prismora\.standalone\.js$/, (route) => route.abort());
      await tab.goto(`http://localhost:${server.port}/tests/fixtures/heights.html`);
      if (script) await tab.waitForFunction(() => !!customElements.get('pm-tabs') && [...document.querySelectorAll('#aligned pm-tab')].every((t) => t.getAttribute('role') === 'tab'));
      await rendering(tab);
      const out = await tab.evaluate(() => [...document.querySelectorAll('#aligned pm-tabs')].map((tabs) => {
        const row = tabs.getBoundingClientRect();
        const [a, b] = [...tabs.querySelectorAll(':scope > pm-tab')].map((t) => t.getBoundingClientRect());
        return { align: tabs.getAttribute('align') ?? 'start', before: Math.round(a!.left - row.left), after: Math.round(row.right - b!.right), widths: Math.round(a!.width + b!.width) };
      }));
      await ctx.close();
      return out;
    };
    for (const script of [true, false]) {
      const [center, end, stretch, start] = await places(script);
      // Centred: as much room before the tabs as after them (within the pills' own padding).
      expect({ script, centred: Math.abs(center!.before - center!.after) <= 8 && center!.before > 100 }).toEqual({ script, centred: true });
      expect({ script, end: end!.after <= 8 && end!.before > 100 }).toEqual({ script, end: true });
      expect({ script, stretch: stretch!.before <= 8 && stretch!.after <= 8 && stretch!.widths > 600 }).toEqual({ script, stretch: true });
      expect({ script, start: start!.before <= 8 && start!.after > 100 }).toEqual({ script, start: true });
    }
  });

  test('code block versions before definition: the first shows under a bar as tall as the defined one, or the saved choice when the head script ran', async () => {
    const look = async (saved?: Record<string, string>, script = false) => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const tab = await ctx.newPage();
      if (!script) await tab.route(/prismora\.standalone\.js$/, (route) => route.abort());
      if (saved) await tab.addInitScript((s) => localStorage.setItem('pm-code-variants', s), JSON.stringify(saved));
      // The script a page puts in its <head>, as an app would (in its root layout or its framework's head setting).
      await tab.route(/heights\.html$/, async (route) => {
        const res = await route.fetch();
        // Permit only the fixture's style block. Saved variants must work with the site's style policy.
        const body = (await res.text()).replace('<style>', '<style nonce="fixture">')
          .replace('</head>', `<script>${codeVariantScript}</script></head>`);
        await route.fulfill({ response: res, body, headers: {
          ...res.headers(), 'content-security-policy': "style-src 'self' 'nonce-fixture'; style-src-attr 'unsafe-inline'",
        } });
      });
      await tab.goto(`http://localhost:${server.port}/tests/fixtures/heights.html`);
      if (script) await tab.waitForFunction(() => [...document.querySelectorAll('#variants pm-code-block')].every((b) => b.shadowRoot?.querySelector('.pm-code-bar')));
      await rendering(tab);
      const out = await tab.evaluate(() => [...document.querySelectorAll('#variants pm-code-block')].map((b) => {
        const pre = [...b.querySelectorAll(':scope > pre')].find((p) => p.getBoundingClientRect().height > 0)!;
        return {
          shown: [...b.querySelectorAll(':scope > pre')].filter((p) => p.getBoundingClientRect().height > 0).map((p) => (p as HTMLElement).dataset.variant),
          // Where the code starts in the block: under the bar, the same before and after definition.
          font: getComputedStyle(pre).fontSize,
          top: Math.round(pre.getBoundingClientRect().top - b.getBoundingClientRect().top),
          action: (b.querySelector('[slot="actions"]') as HTMLElement | null)?.getBoundingClientRect().height ?? 0,
        };
      }));
      await ctx.close();
      return out;
    };
    const plain = await look();
    expect(plain.map((b) => b.shown)).toEqual([['TSX'], ['npm']]);
    // Its button waits for the bar it belongs in.
    expect(plain[0]!.action).toBe(0);
    expect((await look({ lang: 'JSX' })).map((b) => b.shown)).toEqual([['JSX'], ['npm']]);
    const defined = await look({ lang: 'JSX' }, true);
    expect(defined.map((b) => b.shown)).toEqual([['JSX'], ['npm']]);
    expect(defined.map((b) => b.top)).toEqual(plain.map((b) => b.top));
    expect(defined.map((b) => b.font)).toEqual(plain.map((b) => b.font));
  });

  test('pager: previous and next side by side, next at the end when alone, stacked when narrow; arrows only for the eye', async () => {
    const boxes = (id: string) => page.evaluate((i) => [...document.getElementById(i)!.children].map((a) => {
      const r = a.getBoundingClientRect();
      const host = document.getElementById(i)!.getBoundingClientRect();
      return { left: Math.round(r.left - host.left), top: Math.round(r.top - host.top), end: getComputedStyle(a).textAlign };
    }), id);
    const two = await boxes('pager-two');
    expect(two[0]!.top).toBe(two[1]!.top);
    expect(two[1]!.left).toBeGreaterThan(two[0]!.left);
    expect(two[1]!.end).toBe('end');
    const [alone] = await boxes('pager-one');
    expect(alone!.left).toBe(two[1]!.left);
    const narrow = await boxes('pager-narrow');
    expect(narrow[1]!.top).toBeGreaterThan(narrow[0]!.top);
    expect(narrow[1]!.left).toBe(narrow[0]!.left);
    const arrows = await page.evaluate(() => ['prev', 'next'].map((rel) => {
      const caption = document.querySelector(`#pager-two [rel=${rel}] .pm-caption`)!;
      return getComputedStyle(caption, rel === 'prev' ? '::before' : '::after').content;
    }));
    expect(arrows).toEqual(['"←" / ""', '"→" / ""']);
  });

  test('panes nest: a data-fill pane is as tall as the box it is in, its toolbar stays and its body takes what is left', async () => {
    const sizes = await page.evaluate(() => {
      const host = document.createElement('div');
      host.innerHTML = `<div class="pm-pane" id="pane-outer" style="--pm-pane-offset: calc(100dvh - 30rem)">
        <div style="block-size: 3rem">Toolbar</div>
        <div class="pm-pane-body" id="pane-cell">
          <div class="pm-pane" data-fill id="pane-inner">
            <div style="block-size: 2rem">Header</div>
            <div class="pm-pane-body pm-scroll-area" id="pane-log" style="--pm-scroll-height: 100%">${'<p>Line</p>'.repeat(80)}</div>
          </div>
        </div>
      </div>`;
      document.body.append(host);
      const h = (id: string) => Math.round(document.getElementById(id)!.getBoundingClientRect().height);
      const log = document.getElementById('pane-log')!;
      // The body has room around its content for a focus ring and a shadow.
      const { paddingTop, paddingBottom } = getComputedStyle(document.getElementById('pane-cell')!);
      const room = Math.round(Number.parseFloat(paddingTop) + Number.parseFloat(paddingBottom));
      const out = { outer: h('pane-outer'), cell: h('pane-cell') - room, inner: h('pane-inner'), log: h('pane-log'), scrolls: log.scrollHeight > log.clientHeight };
      host.remove();
      return out;
    });
    expect(sizes.outer).toBe(480);
    expect(sizes.inner).toBe(sizes.cell);
    expect(sizes.log).toBeLessThan(sizes.inner - 32);
    expect(sizes.log).toBeGreaterThan(sizes.inner - 64);
    expect(sizes.scrolls).toBe(true);
  });

  test('alert: a long URL or identifier wraps inside the alert, with or without an icon', async () => {
    const sizes = await page.evaluate(() => {
      const host = document.createElement('div');
      host.style.inlineSize = '20rem';
      const long = `http://localhost/${'segment/'.repeat(30)}file.tsx:10:360`;
      host.innerHTML = `<div class="pm-alert" data-tone="danger" id="alert-plain"><p class="pm-alert-body">${long}</p></div>
        <div class="pm-alert" data-tone="danger" id="alert-icon"><span class="pm-alert-icon">!</span><p class="pm-alert-title">Error</p><p class="pm-alert-body">${long}</p></div>`;
      document.body.append(host);
      const fits = (id: string) => {
        const box = document.getElementById(id)!;
        const body = box.querySelector('.pm-alert-body')!;
        return { box: Math.round(box.getBoundingClientRect().width), body: Math.round(body.getBoundingClientRect().right - box.getBoundingClientRect().right), scroll: body.scrollWidth <= body.clientWidth };
      };
      const out = { plain: fits('alert-plain'), icon: fits('alert-icon') };
      host.remove();
      return out;
    });
    for (const fit of [sizes.plain, sizes.icon]) {
      expect(fit.box).toBe(320);
      expect(fit.body).toBeLessThan(0);
      expect(fit.scroll).toBe(true);
    }
  });

  test('skip link: out of sight until it has focus, then the first thing on the page, at a control\'s height', async () => {
    const box = () => page.evaluate(() => { const r = document.getElementById('skip')!.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top) }; });
    expect((await box()).w).toBeLessThanOrEqual(1);
    await page.evaluate(() => document.getElementById('skip')!.focus());
    const shown = await box();
    expect(shown.w).toBeGreaterThan(80);
    expect(shown.h).toBe(40);
    expect(shown.top).toBe(8);
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  });

  test('docs layout: contents that collapse keep only their button\'s room until the element starts, so the article does not move', async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const tab = await ctx.newPage();
    await tab.goto(`http://localhost:${server.port}/tests/fixtures/docs-toc-early.html`);
    const got = await tab.evaluate(() => {
      const toc = document.querySelector('pm-toc')!;
      const probe = document.createElement('div');
      probe.style.blockSize = 'var(--pm-control-height-md)';
      document.body.append(probe);
      const room = probe.getBoundingClientRect().height;
      probe.remove();
      return { defined: !!customElements.get('pm-toc'), height: toc.getBoundingClientRect().height, room, shown: [...toc.querySelectorAll('*')].some((el) => el.checkVisibility({ visibilityProperty: true })) };
    });
    expect(got.defined).toBe(false);
    expect(got.shown).toBe(false);
    expect(got.height).toBe(got.room);
    await ctx.close();
  });
  test('docs layout: whatever follows the pager stands apart from it, a touch target away', async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const tab = await ctx.newPage();
    await tab.goto(`http://localhost:${server.port}/tests/fixtures/docs.html`);
    const gap = await tab.evaluate(() => document.getElementById('after-pager')!.getBoundingClientRect().top - document.getElementById('pager')!.getBoundingClientRect().bottom);
    // WCAG 2.5.8: an undersized target needs 24 px around it free of another target.
    expect(gap).toBeGreaterThanOrEqual(24);
    await ctx.close();
  });
  test('docs layout: page list, article and contents by width (also behind a display: contents wrapper), the asides sticking under the header; anchors and divided prose', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const tab = await ctx.newPage();
    await tab.goto(`http://localhost:${server.port}/tests/fixtures/docs.html`);
    const look = () => tab.evaluate(() => {
      const shown = (id: string) => { const el = document.getElementById(id)!; return getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0; };
      const fab = document.querySelector('.pm-docs-open')!;
      return { nav: shown('docs-nav'), toc: shown('docs-toc'), open: getComputedStyle(fab).display !== 'none', columns: getComputedStyle(document.getElementById('docs')!).gridTemplateColumns.split(' ').length, navTop: Math.round(document.getElementById('docs-nav')!.getBoundingClientRect().top) };
    });
    expect(await look()).toMatchObject({ nav: true, toc: true, open: false, columns: 3 });
    await tab.evaluate(() => scrollTo(0, 1200));
    // Both asides stick 5rem under the top.
    const rem5 = await tab.evaluate(() => Math.round(5 * Number.parseFloat(getComputedStyle(document.documentElement).fontSize)));
    expect(await tab.evaluate(() => ['docs-nav', 'docs-toc'].map((id) => Math.round(document.getElementById(id)!.getBoundingClientRect().top)))).toEqual([rem5, rem5]);
    await tab.setViewportSize({ width: 1000, height: 900 });
    expect(await look()).toMatchObject({ nav: true, toc: false, open: false, columns: 2 });
    await tab.setViewportSize({ width: 400, height: 800 });
    expect(await look()).toMatchObject({ nav: false, toc: false, open: true, columns: 1 });
    // The anchor shows while its heading is hovered or it has focus; a divided prose starts each h2 under a rule.
    await tab.setViewportSize({ width: 1440, height: 900 });
    await tab.evaluate(() => scrollTo(0, 0));
    const anchor = () => tab.evaluate(() => Number(getComputedStyle(document.querySelector('#one .pm-anchor')!).opacity));
    // A viewport change can leave the anchor partway through its opacity transition.
    await tab.hover('#brand');
    await eventually(async () => expect(await anchor()).toBe(0));
    await tab.hover('#one');
    await eventually(async () => expect(await anchor()).toBe(1));
    await tab.hover('#brand');
    await eventually(async () => expect(await anchor()).toBe(0));
    // The anchor never stands outside its column: at the end of the heading's line in a column narrower than a page's
    // text (this one, between the page list and the contents), in the margin before the heading in a wider one.
    const place = (width: string) => tab.evaluate((w) => {
      const h = document.getElementById('two')!; h.style.inlineSize = w;
      const a = h.querySelector('.pm-anchor')!.getBoundingClientRect(); const r = h.getBoundingClientRect();
      const out = { width: getComputedStyle(h).borderTopWidth, before: a.right <= r.left + 1, inside: a.left >= r.left - 1 && a.right <= r.right + 1, end: Math.abs(a.right - r.right) <= 1 };
      h.style.inlineSize = ''; return out;
    }, width);
    expect(await place('')).toEqual({ width: '1px', before: false, inside: true, end: true });
    expect(await place('50rem')).toMatchObject({ before: true, inside: false });
    expect(await tab.evaluate(() => getComputedStyle(document.querySelector('.pm-site-nav [aria-current]')!).color)).toBe(await tab.evaluate(() => { const p = document.createElement('p'); p.style.color = 'var(--pm-color-accent-text)'; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; }));
    // A logo without a size of its own is the brand's mark height, square from its viewBox.
    const mark = await tab.evaluate(() => { const svg = document.querySelector('#brand svg')!.getBoundingClientRect(); const fs = Number.parseFloat(getComputedStyle(document.getElementById('brand')!).fontSize); return [Math.round(svg.height / fs * 100) / 100, Math.round(svg.width) === Math.round(svg.height)]; });
    expect(mark).toEqual([1.65, true]);
    // Prose draws a bare <pre>, and leaves the one in a code block to the block.
    expect(await tab.evaluate(() => [getComputedStyle(document.querySelector('#prose-code pre')!).borderTopWidth, getComputedStyle(document.getElementById('bare-pre')!).borderTopWidth])).toEqual(['0px', '1px']);
    expect(await tab.evaluate(() => getComputedStyle(document.querySelector('#centred-code pre')!).textAlign)).toBe('start');
    // An alert without an icon starts its title and body at the same edge.
    const alertX = await tab.evaluate(() => ['plain-alert-title', 'plain-alert-body'].map((id) => document.getElementById(id)!.getBoundingClientRect().left));
    expect(alertX[0]).toBe(alertX[1]!);
    // Taller than its content (a grid row stretches it), the body still follows the title.
    const alertGap = await tab.evaluate(() => document.getElementById('plain-alert-body')!.getBoundingClientRect().top - document.getElementById('plain-alert-title')!.getBoundingClientRect().bottom);
    expect(alertGap).toBeLessThan(12);
    // A list as the body, in prose: no margin, markers just inside the column, the alert body's size (as a <p> body).
    const lists = await tab.evaluate(() => ['list-alert-body', 'list-pm-alert-body'].map((id) => {
      const list = document.getElementById(id)!;
      const cs = getComputedStyle(list);
      const em = Number.parseFloat(cs.fontSize);
      return { margin: `${cs.marginBlockStart} ${cs.marginBlockEnd}`, pad: Math.round(Number.parseFloat(cs.paddingInlineStart) / em * 10) / 10, size: cs.fontSize };
    }));
    const bodySize = await tab.evaluate(() => getComputedStyle(document.getElementById('plain-alert-body')!).fontSize);
    expect(lists[0]).toEqual({ margin: '0px 0px', pad: 1.1, size: bodySize });
    // A list in <pm-alert> (its size is the body's in the element's shadow root, which this page does not load).
    expect({ ...lists[1], size: '' }).toEqual({ margin: '0px 0px', pad: 1.1, size: '' });
    // A centred stat: label, value and footer on its middle line; xl is the step of the type scale after lg.
    const stat = await tab.evaluate(() => {
      const box = document.getElementById('centred-stat')!.getBoundingClientRect();
      const mid = (id: string) => { const r = document.getElementById(id)!.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - (box.left + box.width / 2)) <= 1; };
      const px = (id: string) => Number.parseFloat(getComputedStyle(document.getElementById(id)!).fontSize);
      const scale = (n: string) => { const p = document.createElement('p'); p.style.fontSize = `var(--pm-font-size-${n})`; document.body.append(p); const v = Number.parseFloat(getComputedStyle(p).fontSize); p.remove(); return v; };
      return { mids: ['centred-stat-label', 'centred-stat-value', 'centred-stat-footer'].map(mid), xl: px('centred-stat-value') === scale('5xl'), above: px('centred-stat-value') > px('lg-stat-value') };
    });
    expect(stat).toEqual({ mids: [true, true, true], xl: true, above: true });
    // A menu of places marks the one you are in the theme's way, as every navigation does (a bar at its start here).
    await tab.click('.pm-picker-trigger');
    const marks = await tab.evaluate(() => ['v-now', 'v-old'].map((id) => { const el = document.getElementById(id)!; const bar = getComputedStyle(el, '::before'); return bar.content !== 'none' && bar.content !== 'normal' && Number.parseFloat(bar.width) > 0 && getComputedStyle(el).fontWeight === '600'; }));
    expect(marks).toEqual([true, false]);
    await ctx.close();
  });

  test('product site: split and full-screen heroes, announcement, shell command, facts, a sweeping gradient, page progress, split sections and points', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const tab = await ctx.newPage();
    // Before the elements are defined, then after: the copy button holds its box, so the command does not move.
    await tab.route(/prismora\.standalone\.js$/, (route) => route.abort());
    await tab.goto(`http://localhost:${server.port}/tests/fixtures/site.html`);
    const copyBox = () => tab.evaluate(() => { const r = document.getElementById('copy-btn')!.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
    const before = await copyBox();
    await tab.unroute(/prismora\.standalone\.js$/);
    await tab.goto(`http://localhost:${server.port}/tests/fixtures/site.html`);
    await tab.waitForFunction(() => customElements.get('pm-copy-button'));
    await tab.evaluate(() => (document.getElementById('copy-btn') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete);
    expect(await copyBox()).toEqual(before);
    // The page progress bar: hidden at 0, as long as the progress, and a separate switch to show it.
    const bar = (style: string) => tab.evaluate((st) => {
      const el = document.getElementById('progress')!; el.style.cssText = `${st}; transition: none`;
      const cs = getComputedStyle(el); return { o: Number(cs.opacity), w: Math.round(el.getBoundingClientRect().width), top: Math.round(el.getBoundingClientRect().top) };
    }, style);
    expect(await bar('')).toMatchObject({ o: 0, w: 0, top: 0 });
    expect(await bar('--pm-progress: 0.5')).toMatchObject({ o: 1, w: 720 });
    expect(await bar('--pm-progress: 1; --pm-progress-visible: 0')).toMatchObject({ o: 0, w: 1440 });
    const look = () => tab.evaluate(() => {
      const r = (id: string) => document.getElementById(id)!.getBoundingClientRect();
      return { copyLeft: Math.round(r('copy').left), mediaLeft: Math.round(r('media').left), mediaTop: Math.round(r('media').top), copyTop: Math.round(r('copy').top), align: getComputedStyle(document.getElementById('copy')!).textAlign };
    });
    const wide = await look();
    expect(wide.mediaLeft).toBeGreaterThan(wide.copyLeft + 400);
    expect(wide.align).toBe('start');
    await tab.setViewportSize({ width: 600, height: 900 });
    const narrow = await look();
    expect(narrow.mediaLeft).toBe(narrow.copyLeft);
    expect(narrow.mediaTop).toBeGreaterThan(narrow.copyTop);
    await tab.setViewportSize({ width: 1440, height: 900 });
    const details = await tab.evaluate(() => {
      const fill = document.getElementById('fill')!;
      const shell = document.getElementById('shell')!;
      const code = shell.querySelector('code')!;
      return {
        fill: Math.round(fill.getBoundingClientRect().height) >= innerHeight - 9 * Number.parseFloat(getComputedStyle(document.documentElement).fontSize) - 1,
        // The prompt is drawn from data-prompt, and not drawn without it.
        prompt: [getComputedStyle(shell, '::before').content, getComputedStyle(document.getElementById('shell-bare')!, '::before').content],
        oneLine: code.getBoundingClientRect().height < 30,
        // The announcement follows the control corner (a pill where controls are pills), as its links and buttons do.
        announce: getComputedStyle(document.getElementById('announce')!).borderRadius === (() => { const p = document.createElement('p'); p.style.borderRadius = 'var(--pm-radius-control)'; document.body.append(p); const r = getComputedStyle(p).borderRadius; p.remove(); return r; })(),
        facts: getComputedStyle(document.getElementById('facts')!).listStyleType,
        sweep: getComputedStyle(document.getElementById('sweep')!).animationName,
      };
    });
    expect(details).toEqual({ fill: true, prompt: ['"$" / ""', 'none'], oneLine: true, announce: true, facts: 'none', sweep: 'pm-gradient-sweep' });
    // A meter takes its value as --pm-value; a score's ring fills to it, once it has scrolled into view.
    await tab.evaluate(() => document.getElementById('numbers')!.scrollIntoView({ block: 'center' }));
    await eventually(async () => expect(await tab.evaluate(() => {
      const fill = document.querySelector('#meter .pm-meter-fill')!;
      const track = document.querySelector('#meter .pm-meter-track')!;
      const ring = (id: string) => getComputedStyle(document.querySelector(`#${id} .pm-score-value`)!, '::before').backgroundImage;
      const size = (id: string) => Math.round(document.querySelector(`#${id} .pm-score-value`)!.getBoundingClientRect().width);
      return { pct: Math.round((fill.getBoundingClientRect().width / track.getBoundingClientRect().width) * 100), gradient: getComputedStyle(fill).backgroundImage.includes('linear-gradient('), full: ring('score').includes('100%'), half: ring('score-half').includes('50%'), sizes: [size('score') > size('score-half')] };
    })).toEqual({ pct: 40, gradient: true, full: true, half: true, sizes: [true] }));
    // A split section: the visual takes at most half the width, beside its text; data-reverse puts it first. Points and
    // a card that is a link: the point's title is the link (underlined quietly), the card's text is not underlined.
    const split = await tab.evaluate(() => {
      const box = (id: string) => document.getElementById(id)!.getBoundingClientRect();
      const whole = box('split');
      return {
        half: box('split-visual').width <= whole.width / 2 + 1,
        beside: box('split-visual').left > box('split-copy').right,
        reversed: box('split-reverse-visual').left < whole.left + 1,
        point: getComputedStyle(document.getElementById('point-link')!).textDecorationLine,
        card: getComputedStyle(document.getElementById('card-anchor')!).textDecorationLine,
      };
    });
    expect(split).toEqual({ half: true, beside: true, reversed: true, point: 'underline', card: 'none' });
    await tab.setViewportSize({ width: 390, height: 844 });
    expect(await tab.evaluate(() => document.getElementById('split-visual')!.getBoundingClientRect().top > document.getElementById('split-copy')!.getBoundingClientRect().bottom)).toBe(true);
    await ctx.close();
    const still = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const quiet = await still.newPage();
    await quiet.goto(`http://localhost:${server.port}/tests/fixtures/site.html`);
    expect(await quiet.evaluate(() => getComputedStyle(document.getElementById('sweep')!).animationName)).toBe('none');
    await still.close();
  });

  test('no console errors', () => { expect(errors).toEqual([]); });
});

/** A page of its own with some markup in it, closed after `use`. */
async function on(html: string, use: (page: Page) => Promise<void>, options: Parameters<typeof openLooks>[3] = {}): Promise<void> {
  const { page: tab, errors: thrown } = await openLooks(browser, server.port, html, options);
  tab.setDefaultTimeout(5000);
  try {
    await use(tab);
    expect(thrown).toEqual([]);
  } finally { await tab.context().close(); }
}

describe('the room that an element keeps before its script (css/src/held.css)', () => {
  const WORDS = 'The name of the person who signs for the parcel when it comes to the door';
  const sizes = new Map(manifest.components.map(({ tag, attributes }) => [tag, attributes.flatMap((a): readonly string[] => (a.name === 'size' && 'values' in a ? a.values : []))]));
  // An answer that is still to come has no height to hold.
  const demos = CATALOG.filter(({ childOf, tag }) => !childOf && tag !== 'pm-ai-response');
  /** Every demo of the docs as it is, in each size of its element, and with a text of two lines on a phone. */
  const asItIs = demos.map(({ tag, demo }) => ({ name: tag, html: demo }));
  const inEachSize = demos.flatMap(({ tag, demo }) => (sizes.get(tag) ?? []).map((size) => ({ name: `${tag} ${size}`, html: demo.replaceAll(new RegExp(`<${tag}\\b(?![^>]* size=)`, 'g'), `<${tag} size="${size}"`) })));
  const withWords = demos.filter(({ demo }) => / (?:label|heading|hint|description)="/.test(demo))
    .map(({ tag, demo }) => ({ name: tag, html: demo.replaceAll(new RegExp(`(<${tag}(?:-item)?\\b[^>]*?) (label|heading|hint|description)="[^"]*"`, 'g'), `$1 $2="${WORDS}"`) }));
  /** How high these are is not in the page before their script. They hold a usual height, and at least a third of theirs. */
  const BY_SCRIPT: Record<string, string> = {
    'pm-block-editor': 'its text is data', 'pm-data-table': 'its rows are data', 'pm-kanban': 'its cards are data', 'pm-table': 'its rows are data',
    'pm-chart[type="funnel"]': 'as high as it has stages', 'pm-cookie-consent': 'its choices are texts of its own', 'pm-theme-settings': 'its choices are texts of its own',
    'pm-bulk-bar': 'it draws the count beside its buttons', 'pm-filter-bar': 'it draws the button that clears the filters',
    'pm-marquee:not([vertical])': 'the room for the shadows of its items is taken back by a margin',
  };
  const ON_A_PHONE = { 'pm-chart': 'its legend takes the lines that it needs', 'pm-steps': 'it hides the labels that do not fit' };
  /** A text of two lines, where it shares them with what the script draws. */
  const BESIDE = {
    ...ON_A_PHONE, 'pm-code-block': 'the buttons of its bar', 'pm-meter': 'its value', 'pm-nav': 'the line of a group', 'pm-range-slider': 'its values', 'pm-stat': 'its icon', 'pm-timeline': 'its time goes to a line of its own', 'pm-timeline-item': 'its time goes to a line of its own', 'pm-wizard': 'its steps',
  };
  interface Place { demos?: typeof asItIs; density?: string; css?: string; phone?: boolean; also?: Record<string, string> }
  const PLACES: [string, Place][] = [
    ['as it is', {}],
    ['in each of its sizes', { demos: inEachSize }],
    ['at a compact density', { density: 'compact' }],
    ['at a spacious density', { density: 'spacious' }],
    ['with a larger root size', { css: 'html { font-size: 20px }' }],
    ['with the sizes that an app sets', { css: ':root { --pm-control-height-md: 3.25rem; --pm-spacing: 1.25; --pm-font-size-sm: 1rem; --pm-border-width: 2px }' }],
    ['on a phone', { phone: true, also: ON_A_PHONE }],
    ['with a text of two lines on a phone', { phone: true, demos: withWords, also: BESIDE }],
  ];

  test.each(PLACES)('is as high as the element after it, %s', async (_, { demos = asItIs, density = 'comfortable', css = '', phone = false, also = {} }) => {
    const context = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 800, height: 900 }, isMobile: phone, hasTouch: phone, reducedMotion: 'reduce' });
    try {
      const tab = await context.newPage();
      const url = `http://localhost:${server.port}/held.html`;
      await tab.route(url, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><html lang="en-GB" data-density="${density}"><head>
        <meta name="viewport" content="width=device-width, initial-scale=1"><title>Held</title><link rel="stylesheet" href="/packages/elements/css/dist/prismora.css">
        <style>section { display: flow-root } ${css}</style></head><body>${demos.map(({ name, html }) => `<section data-demo="${name}">${html}</section>`).join('\n')}</body></html>` }));
      await tab.goto(url);
      await tab.evaluate(() => document.fonts.ready);
      // The whole demo, and each element in it that the demo is of.
      const heights = () => tab.evaluate(({ tags, usual }) => [...document.querySelectorAll('section')].map((demo, i) => {
        const own = [...demo.querySelectorAll(tags[i] ?? '')];
        return [demo, ...own].map((box) => ({ height: Math.round(box.getBoundingClientRect().height), usual: (box === demo ? own : [box]).some((el) => el.matches(usual)) }));
      }), { tags: demos.map(({ name }) => name.split(' ')[0] ?? ''), usual: Object.keys({ ...BY_SCRIPT, ...also }).join() });
      const before = await heights();
      await tab.addScriptTag({ type: 'module', url: '/packages/elements/dist/prismora.standalone.js' });
      await elementsDefined(tab);
      await updated(tab);
      await settle(tab);
      const after = await heights();
      const off = demos.flatMap(({ name }, i) => (after[i] ?? []).flatMap(({ height, usual }, k) => {
        const held = before[i]?.[k]?.height ?? 0;
        return (usual ? held < height / 3 : Math.abs(held - height) > Math.max(8, height * 0.05)) ? [`${name}${k ? `, number ${k}` : ''}: ${held} -> ${height}`] : [];
      }));
      expect(off).toEqual([]);
    } finally { await context.close(); }
  });

  test.each([390, 768, 1280])('the page of an app stands where it will, whatever navigation its shell will have at %ipx (components/app.css)', async (width) => {
    const touch = width < 1024;
    const context = await browser.newContext({ viewport: { width, height: 800 }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
    try {
      const tab = await context.newPage();
      const url = `http://localhost:${server.port}/shell.html`;
      const LAYOUTS = ['', 'mobile', 'mobile="false"', 'tablet-nav="sidebar"', 'tablet-nav="drawer"', 'layout="rail"', 'layout="top"', 'collapsible collapsed', 'detail-open', 'mobile detail-open'];
      // The last two stand in a page that has the native look.
      const starts = [...LAYOUTS.map((given) => `<div><pm-app ${given}>`), '<div mobile><pm-app>', '<div mobile><pm-app mobile="false" detail-open>'];
      const shell = `<aside class="pm-app-side"><a class="pm-brand" href="#home"><pm-icon name="zap"></pm-icon><span class="pm-brand-name">Analytical Engines</span></a>
        <pm-button class="pm-workspace" variant="ghost"><pm-avatar slot="start" name="Ada Lovelace" size="sm"></pm-avatar><span class="pm-workspace-name">Workspace of Ada</span></pm-button>
        <pm-nav label="Main"><pm-nav-item href="#home" label="Overview" icon="home" current></pm-nav-item><pm-nav-item href="#orders" label="Orders" icon="box"></pm-nav-item></pm-nav>
        <div class="pm-app-side-footer"><pm-card class="pm-app-full" size="sm">Everything in one place</pm-card></div></aside>
        <div class="pm-app-main"><pm-app-bar nav-toggle back="#orders"></pm-app-bar><main class="pm-app-content"><pm-breadcrumb><pm-breadcrumb-item href="#orders">Orders</pm-breadcrumb-item><pm-breadcrumb-item current>Order 1042</pm-breadcrumb-item></pm-breadcrumb><h1>Order 1042</h1></main></div>
        <aside class="pm-app-detail" aria-label="Customer">Ada Lovelace</aside>`;
      await tab.route(url, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><html lang="en-GB"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Shell</title>
        <link rel="stylesheet" href="/packages/elements/css/dist/prismora.css"></head><body>${starts.map((start) => `${start}${shell}</pm-app></div>`).join('\n')}</body></html>` }));
      await tab.goto(url);
      await tab.evaluate(() => document.fonts.ready);
      // The page beside or under the navigation, and what is written in it: left, right and top, from the corner of its shell.
      const places = () => tab.evaluate(() => [...document.querySelectorAll('pm-app')].map((app) => {
        const { left, top } = app.getBoundingClientRect();
        return [...app.querySelectorAll('.pm-app-main, h1')].map((part) => part.getBoundingClientRect()).flatMap((box) => [box.left - left, box.right - left, box.top - top]).map(Math.round);
      }));
      const before = await places();
      await tab.addScriptTag({ type: 'module', url: '/packages/elements/dist/prismora.standalone.js' });
      await elementsDefined(tab);
      await updated(tab);
      const after = await places();
      const moved = starts.flatMap((start, i) => (before[i]?.some((at, k) => Math.abs(at - (after[i]?.[k] ?? 0)) > 3) ? [`${start} ${before[i]} -> ${after[i]}`] : []));
      expect(moved).toEqual([]);
    } finally { await context.close(); }
  });

  test.each([390, 768, 1280])('a page that gets no script shows all that is written in it, at %ipx', async (width) => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width, height: 900 }, isMobile: width < 1024, hasTouch: width < 1024 });
    try {
      const tab = await context.newPage();
      const url = `http://localhost:${server.port}/no-script.html`;
      // On a phone the sidebar of an app opens from a button.
      const side = width < 640 ? '' : '<aside class="pm-app-side"><b class="pm-brand-name">Lumen</b><p class="pm-app-full">In the sidebar</p></aside>';
      const written = `<pm-app mobile>${side}<div class="pm-app-main"><pm-app-bar back="#orders"></pm-app-bar><main class="pm-app-content"><pm-breadcrumb><a href="#orders">The page above</a></pm-breadcrumb></main></div></pm-app>
        <pm-tabs><pm-tab>Tab 1</pm-tab><pm-tab>Tab 2</pm-tab><pm-tab-panel><p>Panel 1</p></pm-tab-panel><pm-tab-panel><p>Panel 2</p></pm-tab-panel></pm-tabs>
        <pm-accordion><pm-accordion-item heading="Shut"><p>In the accordion</p></pm-accordion-item></pm-accordion><pm-collapsible heading="Shut"><p>In the collapsible</p></pm-collapsible>
        <pm-nav><pm-nav-item>Mail<b slot="end">12 new</b><pm-nav-item><i>Drafts</i></pm-nav-item></pm-nav-item></pm-nav>
        <pm-tree><pm-tree-item><b slot="label">Folder</b><b slot="end">3 files</b><pm-tree-item><b slot="label">File</b></pm-tree-item></pm-tree-item></pm-tree>
        <pm-description-list><pm-description-item><b slot="label">Name</b><i>Ada</i></pm-description-item></pm-description-list>
        <pm-list><pm-list-item heading="Row"><a slot="end" href="#end">At the end</a><a slot="swipe-end" href="#swipe">Behind the row</a></pm-list-item></pm-list>
        <pm-card><p>In the card</p><a slot="footer" href="#1">Footer 1</a><a slot="footer" href="#2">Footer 2</a><a slot="footer" href="#3">Footer 3</a></pm-card>
        <pm-wizard><pm-wizard-step label="One"><p>Step 1</p></pm-wizard-step><pm-wizard-step label="Two"><p>Step 2</p></pm-wizard-step></pm-wizard>`;
      await tab.route(url, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><title>No script</title><link rel="stylesheet" href="/packages/elements/css/dist/prismora.css">${written}` }));
      await tab.goto(url);
      const words = [...written.matchAll(/<(?:p|b|i|a|pm-tab)\b[^>]*>([^<]+)</g)].map(([, word = '']) => word);
      const unseen = (await Promise.all(words.map(async (word) => (await tab.getByText(word, { exact: true }).isVisible() ? [] : [word])))).flat();
      expect(unseen).toEqual([]);
    } finally { await context.close(); }
  });
});

describe('words of any length', () => {
  const LONG = 'Donaudampfschifffahrtsgesellschaftskapitaen_2026.pdf';
  const WORDS = 'Zahlungsmethode hinzufügen und fortfahren';
  const PLACES = [
    `<pm-button>${LONG}</pm-button>`, `<button class="pm-button">${WORDS}</button>`, `<pm-badge>${LONG}</pm-badge>`, `<span class="pm-badge" data-size="lg">${WORDS}</span>`, `<pm-share-button label="${LONG}"></pm-share-button>`,
    `<pm-status tone="success">${LONG}</pm-status>`, `<pm-card heading="${LONG}" description="${LONG}">${LONG}</pm-card>`, `<pm-empty-state heading="${LONG}" description="${LONG}"></pm-empty-state>`,
    `<pm-accordion><pm-accordion-item heading="${LONG}" open>${LONG}</pm-accordion-item></pm-accordion>`, `<pm-collapsible heading="${LONG}" open>${LONG}</pm-collapsible>`,
    `<pm-timeline><pm-timeline-item heading="${LONG}" description="${LONG}"></pm-timeline-item></pm-timeline>`,
  ];

  test('a word as long as a file name breaks inside its element on the smallest phone', () => on(PLACES.map((html, i) => `<div data-place="${i}" style="inline-size: 288px; overflow: auto">${html}</div>`).join(''), async (tab) => {
    const wide = await tab.evaluate(() => [...document.querySelectorAll('[data-place]')].filter((box) => box.scrollWidth > box.clientWidth).map((box) => `${box.firstElementChild?.localName} ${box.scrollWidth} of ${box.clientWidth}px`));
    expect(wide).toEqual([]);
  }, { viewport: { width: 320, height: 800 } }));

  test('in a question and in a message on a phone too', () => on('', async (tab) => {
    for (const ask of [`confirm({ title: 'Delete?', confirmLabel: '${LONG}' })`, `toast({ title: 'Deleted', duration: 0, action: { label: '${LONG}', onClick() {} } })`]) {
      await tab.evaluate(`void Prismora.${ask}`);
      const label = tab.getByRole('button', { name: LONG });
      await label.waitFor();
      const past = await label.evaluate((el) => { const range = document.createRange(); range.selectNodeContents(el); return Math.round(range.getBoundingClientRect().right - (el.parentElement?.getBoundingClientRect().right ?? 0)); });
      expect(past, ask).toBeLessThan(0);
      await label.click();
      await label.waitFor({ state: 'detached' });
    }
  }, { viewport: { width: 390, height: 800 } }));

  const TEXT = '<p>Some words about this setting that take the whole room of the row, and go on and on</p>';
  const LABELS = {
    button: '<pm-button>Save changes</pm-button>', 'link button': '<pm-button href="#x" variant="soft">Save changes</pm-button>', 'button in plain markup': '<button class="pm-button">Save changes</button>',
    badge: '<pm-badge>In review</pm-badge>', 'badge in plain markup': '<span class="pm-badge">In review</span>', status: '<pm-status>In review</pm-status>', share: '<pm-share-button label="Share it"></pm-share-button>',
  };
  const ROWS: [where: string, row: (label: string) => string][] = [
    ['beside a text', (label) => `<div style="display: flex">${TEXT}${label}</div>`],
    ['in a box beside a text', (label) => `<div style="display: flex">${TEXT}<div>${label}</div></div>`],
    ['two in a row beside a text', (label) => `<div style="display: flex">${TEXT}<div style="display: flex">${label}${label}</div></div>`],
    ['in a grid beside a text', (label) => `<div style="display: flex">${TEXT}<div style="display: grid">${label}</div></div>`],
    ['in a cell', (label) => `<table><tr><td>${TEXT}</td><td>${label}</td></tr></table>`],
    ['in a cell of a table with a look', (label) => `<table class="pm-table"><tr><td>${TEXT}</td><td>${label}</td></tr></table>`],
  ];
  /** A plain button is one box with a least width of its own, which is all that a grid in a row keeps for it. */
  const inGrid = (where: string, name: string) => where.includes('grid') && name === 'button in plain markup';
  test.each(ROWS)('a label of a few words stays on one line and in its place %s', (where, row) => on(Object.entries(LABELS).filter(([name]) => !inGrid(where, name)).map(([name, label]) => `<div data-label="${name}" style="inline-size: 360px; overflow: auto">${row(label)}</div>`).join(''), async (tab) => {
    const wrong = await tab.evaluate(() => [...document.querySelectorAll('[data-label]')].flatMap((box) => {
      const labels = [...box.querySelectorAll('pm-button, .pm-button, pm-badge, .pm-badge, pm-status, pm-share-button')];
      const lines = labels.map((el) => {
        const range = document.createRange();
        range.selectNodeContents(el.shadowRoot?.querySelector('button span') ?? el);
        return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
      });
      const past = box.scrollWidth - box.clientWidth;
      return lines.some((count) => count > 1) || past > 0 ? [`${box.getAttribute('data-label')}: ${lines.join(' and ')} lines, ${past}px past the row`] : [];
    }));
    expect(wrong).toEqual([]);
  }));

  test('a button fills what is laid out as a block, a column or a grid, and a short one is a finger wide', () => on(`
    <div style="inline-size: 300px"><pm-button style="display: block">Save</pm-button><pm-button style="display: grid">Save</pm-button><pm-button style="inline-size: 100%">Save</pm-button></div>
    <div style="inline-size: 300px; display: flex; flex-direction: column"><pm-button>Save</pm-button></div><div style="inline-size: 300px; display: grid"><pm-button>Save</pm-button></div>
    <div style="inline-size: 300px; display: flex"><pm-button style="flex: 1">Save</pm-button></div><p><pm-button size="xs">1</pm-button></p>`, async (tab) => {
    const widths = await tab.locator('pm-button').evaluateAll((all) => all.map((el) => [el, el.shadowRoot?.querySelector('[part=base]')].map((box) => Math.round(box?.getBoundingClientRect().width ?? 0))));
    expect(widths.slice(0, -1)).toEqual(Array.from({ length: 6 }, () => [300, 300]));
    expect(widths.at(-1)?.[1]).toBeGreaterThanOrEqual(24);
    expect(widths.at(-1)?.[0]).toBe(widths.at(-1)?.[1] ?? 0);
  }));

  test.each([['a finger', true], ['a mouse', false]])('a button with a short label or an icon is as wide as it is high, on the smallest phone too, for %s', (_, hasTouch) => on(['xs', 'sm', 'md', 'lg', 'xl'].map((size) =>
    `<p><pm-button size="${size}">1</pm-button> <button class="pm-button" data-size="${size}">1</button> <pm-button size="${size}" variant="link" icon label="Add">+</pm-button></p>`).join(''), async (tab) => {
    const sizes = await tab.locator('pm-button, button.pm-button').evaluateAll((all) => all.map((el) => {
      const root = el.getRootNode();
      const { width, height } = el.getBoundingClientRect();
      return { button: (root instanceof ShadowRoot ? root.host : el).outerHTML, width, height };
    }));
    expect(sizes.length).toBe(25);
    expect(sizes.filter(({ width, height }) => width < height - 1)).toEqual([]);
  }, { viewport: { width: 320, height: 800 }, hasTouch }));

  test('a link button stands on the line of the words around it', () => on(['0.875rem', '1rem', '1.5rem'].map((size) => {
    // A box without a height stands on the line that the letters beside it stand on.
    const line = '<i style="display: inline-block; inline-size: 0"></i>';
    return `<p style="font-size: ${size}">${line}Read ${['sm', 'md', 'lg'].map((of) => `<pm-button variant="link" size="${of}"><span>the terms${line}</span></pm-button>`).join(', ')} and <a class="pm-button" data-variant="link" href="#x"><span>more${line}</span></a>.</p>`;
  }).join(''), async (tab) => {
    const off = await tab.evaluate(() => [...document.querySelectorAll('p')].map((p) => {
      const lines = [...p.querySelectorAll('i')].map((i) => i.getBoundingClientRect().bottom);
      return lines.map((y) => Math.round((y - (lines[0] ?? 0)) * 10) / 10);
    }));
    expect(off).toEqual(Array.from({ length: 3 }, () => [0, 0, 0, 0, 0]));
  }));
});

describe('content that comes later', () => {
  test('shows in every slot in which it shows from the start', () => on('', async (tab) => {
    const slots = manifest.components.flatMap(({ tag, slots }) => slots.map(({ name }) => ({ tag, name })));
    expect(slots.length).toBeGreaterThan(100);
    const wrong = await tab.evaluate(async (slots) => {
      const stage = document.getElementById('stage');
      const settled = async (el: Element) => {
        for (let i = 0; i < 3; i++) { await (el as Element & { updateComplete?: Promise<unknown> }).updateComplete; await new Promise((frame) => { requestAnimationFrame(frame); }); }
      };
      const make = (tag: string) => { const el = document.createElement(tag); for (const name of ['label', 'heading']) if (name in el) el.setAttribute(name, 'Name'); return el; };
      const child = (slot: string) => { const el = document.createElement('span'); if (slot) el.slot = slot; el.textContent = 'Some text'; return el; };
      const seen = (el: Element) => { const { width, height } = el.getBoundingClientRect(); return width > 1 && height > 1; };
      const wrong: string[] = [];
      for (const { tag, name } of slots) {
        const first = make(tag); const early = child(name); first.append(early); stage?.replaceChildren(first);
        await settled(first);
        const shown = seen(early);
        const second = make(tag); stage?.replaceChildren(second); await settled(second);
        const late = child(name); second.append(late); await settled(second);
        if (shown && !seen(late)) wrong.push(`${tag}: ${name || 'its content'}`);
      }
      return wrong;
    }, slots);
    expect(wrong).toEqual([]);
  }), 60_000);

  test('a tag names what its button removes, also when an app changes the words', () => on('<pm-tag removable>Draft</pm-tag>', async (tab) => {
    await tab.getByRole('button', { name: 'Remove Draft' }).waitFor();
    await tab.evaluate(() => { const words = document.querySelector('pm-tag')?.firstChild; if (words) words.nodeValue = 'Published'; });
    await tab.getByRole('button', { name: 'Remove Published' }).waitFor();
  }));

  test('a button that comes later is an entry of the menu bar, reached with the arrows', () => on('<pm-menubar label="Main"><button popovertarget="m1">File</button><pm-menu id="m1"><button role="menuitem">New</button></pm-menu></pm-menubar>', async (tab) => {
    await tab.evaluate(() => { const help = document.createElement('button'); help.textContent = 'Help'; help.setAttribute('popovertarget', 'm1'); document.querySelector('pm-menubar')?.append(help); });
    await tab.getByRole('menuitem', { name: 'Help' }).waitFor();
    await tab.getByRole('menuitem', { name: 'File' }).focus();
    await tab.keyboard.press('ArrowRight');
    expect(await tab.evaluate(() => document.activeElement?.textContent)).toBe('Help');
  }));

  test('Tab comes back to the entry of a menu bar that had the focus last', () => on('<pm-menubar label="Main"><button popovertarget="m1">File</button><button popovertarget="m2">Edit</button><pm-menu id="m1"><button role="menuitem">New</button></pm-menu><pm-menu id="m2"><button role="menuitem">Copy</button></pm-menu></pm-menubar><button>After</button>', async (tab) => {
    await tab.getByRole('menuitem', { name: 'File' }).focus();
    await tab.keyboard.press('ArrowRight');
    await tab.keyboard.press('Tab');
    expect(await tab.evaluate(() => document.activeElement?.textContent)).toBe('After');
    await tab.keyboard.press('Shift+Tab');
    expect(await tab.evaluate(() => document.activeElement?.textContent)).toBe('Edit');
  }));
});

describe('a part whose slot is filled by an element of the app', () => {
  test('shows and hides with what that element is given, and never hides the whole', () => on('<div id="app"></div>', async (tab) => {
    const shown = (selector: string) => tab.evaluate((q) => document.querySelector(q)?.checkVisibility(), selector);
    await tab.evaluate(() => {
      customElements.define('shop-bar', class extends HTMLElement {
        constructor() {
          super();
          this.attachShadow({ mode: 'open' }).innerHTML = '<pm-app-bar><slot></slot><slot name="find" slot="search"></slot></pm-app-bar>';
        }
      });
      const app = document.querySelector('#app');
      if (app) app.innerHTML = '<shop-bar><b>Shop</b></shop-bar>';
    });
    await eventually(async () => expect(await shown('shop-bar b')).toBe(true));
    await tab.evaluate(() => { document.querySelector('shop-bar')?.insertAdjacentHTML('beforeend', '<input slot="find" aria-label="Find">'); });
    await eventually(async () => expect(await shown('shop-bar input')).toBe(true));
    await tab.evaluate(() => { document.querySelector('shop-bar input')?.remove(); });
    await rendering(tab);
    expect(await shown('shop-bar b')).toBe(true);
  }));
});

describe('the text of a card', () => {
  test('its heading is one of the page, at the level that is asked for, or none', () => on(`
    <pm-card heading="Plan"></pm-card><pm-card heading="Usage" heading-level="3"></pm-card><pm-card heading="Item" heading-level="0"></pm-card>`, async (tab) => {
    expect(await tab.locator('#stage').getByRole('heading').allTextContents()).toEqual(['Plan', 'Usage']);
    await tab.getByRole('heading', { name: 'Plan', level: 2 }).waitFor();
    await tab.getByRole('heading', { name: 'Usage', level: 3 }).waitFor();
  }));

  test('a card that is a link has a higher shadow under the mouse, on every surface', () => on(['flat', 'glass', 'gradient', 'neumorphic', 'outline'].map((surface) => `<pm-card interactive surface="${surface}" heading="${surface}">Text</pm-card>`).join(''), async (tab) => {
    const shadow = (card: ReturnType<Page['locator']>) => card.evaluate((el) => { const box = el.shadowRoot?.querySelector('.pm-card'); return box ? getComputedStyle(box).boxShadow : ''; });
    for (const card of await tab.locator('pm-card').all()) {
      await tab.mouse.move(0, 0);
      const rest = await shadow(card);
      await card.hover();
      await eventually(async () => expect(await shadow(card), await card.getAttribute('surface') ?? '').not.toBe(rest));
    }
  }));

  test('a field between two sentences keeps the distance of the card', () => on('<pm-card>Who is <b>this</b> for?<pm-input id="field" label="Name"></pm-input>Ask <a href="#x">us</a> for more.</pm-card>', async (tab) => {
    const [above, below] = await tab.evaluate(() => {
      const card = document.querySelector('pm-card');
      const field = document.getElementById('field')?.getBoundingClientRect();
      const line = (node: Node | null | undefined) => { const range = document.createRange(); if (node) range.selectNodeContents(node); return range.getBoundingClientRect(); };
      return [(field?.top ?? 0) - line(card?.childNodes[2]).bottom, line(card?.childNodes[4]).top - (field?.bottom ?? 0)];
    });
    expect(above).toBeGreaterThan(12);
    expect(below).toBeGreaterThan(12);
  }));
});

describe('a page that reads from right to left', () => {
  /** Whether the picture of an icon is drawn the other way round. */
  const turned = (tab: Page) => tab.evaluate(() => Object.fromEntries([...document.querySelectorAll('#stage [id]')].map((el) => {
    const icon = el.localName === 'pm-icon' ? el : el.shadowRoot?.querySelector('pm-icon');
    return [el.id, (icon?.shadowRoot?.querySelector('svg')?.getScreenCTM()?.a ?? 0) < 0];
  })));

  test('an icon that points along the line turns with it, one that does not stays, and an attribute decides otherwise', () => on(`
    <pm-icon id="next" name="arrow-right"></pm-icon><pm-icon id="chevron" name="chevron-left"></pm-icon><pm-icon id="undo" name="undo"></pm-icon><pm-icon id="up" name="arrow-up"></pm-icon>
    <pm-icon id="check" name="check"></pm-icon><pm-icon id="search" name="search"></pm-icon><pm-button id="back" icon-start="arrow-left">Back</pm-button><pm-button id="done" icon-start="check">Done</pm-button>
    <pm-icon id="own" name="truck" mirror></pm-icon><pm-icon id="still" name="arrow-right" mirror="false"></pm-icon>`, async (tab) => {
    expect(Object.values(await turned(tab))).not.toContain(true);
    await tab.evaluate(() => { document.documentElement.dir = 'rtl'; });
    expect(await turned(tab)).toEqual({ next: true, chevron: true, undo: true, up: false, check: false, search: false, back: true, done: false, own: true, still: false });
  }));

  test('the keys of a shortcut stand in the order they are pressed', () => on(`
    <p dir="rtl"><pm-kbd>Ctrl</pm-kbd> <pm-kbd>Shift</pm-kbd> <pm-kbd>K</pm-kbd></p><p dir="rtl"><kbd><kbd class="pm-kbd">Ctrl</kbd> <kbd class="pm-kbd">Shift</kbd> <kbd class="pm-kbd">K</kbd></kbd></p>`, async (tab) => {
    const order = await tab.evaluate(() => [...document.querySelectorAll('#stage p')].map((line) =>
      [...line.querySelectorAll('pm-kbd, .pm-kbd')].sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left).map((key) => key.textContent)));
    expect(order).toEqual([['Ctrl', 'Shift', 'K'], ['Ctrl', 'Shift', 'K']]);
  }));
});

describe('in the shadow root of an app\'s own element', () => {
  /** The same markup in the page and in a shadow root. */
  const everywhere = (html: string, use: (tab: Page) => Promise<void>) => async () => {
    await on(html, use);
    await on('<app-part></app-part>', async (tab) => {
      await tab.evaluate((html) => { const root = document.querySelector('app-part')?.attachShadow({ mode: 'open' }); if (root) root.innerHTML = html; }, html);
      await updated(tab);
      await use(tab);
    });
  };
  /** What has the focus, by its name or its text. */
  const focused = (tab: Page) => tab.evaluate(() => {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    const root = el?.getRootNode();
    return el?.getAttribute('aria-label') || el?.textContent?.trim() || (root instanceof ShadowRoot ? root.host.textContent?.trim() : '');
  });

  test('the arrows move through the actions of a round button', everywhere('<pm-fab label="Create" inline><pm-button>Document</pm-button><pm-button>Folder</pm-button><pm-button>Link</pm-button></pm-fab>', async (tab) => {
    await tab.getByRole('button', { name: 'Create' }).focus();
    await tab.keyboard.press('Enter');
    const first = await eventually(async () => { const name = await focused(tab); expect(['Document', 'Folder', 'Link']).toContain(name); return name; });
    await tab.keyboard.press('ArrowUp');
    await eventually(async () => expect(await focused(tab)).not.toBe(first));
    await tab.keyboard.press('ArrowDown');
    await eventually(async () => expect(await focused(tab)).toBe(first));
  }));

  test('the arrows move through the tools of an editor', everywhere('<pm-editor label="Body"></pm-editor>', async (tab) => {
    await tab.getByRole('textbox', { name: 'Body' }).click();
    await tab.keyboard.press('Alt+F10');
    const first = await eventually(async () => { const name = await focused(tab); expect(name).not.toBe('Body'); return name; });
    await tab.keyboard.press('ArrowRight');
    await eventually(async () => expect(await focused(tab)).not.toBe(first));
    await tab.keyboard.press('ArrowLeft');
    await eventually(async () => expect(await focused(tab)).toBe(first));
  }));

  test('"/" in a document opens the menu of blocks, and what is chosen comes where the caret is', everywhere('<pm-block-editor label="Body" value="<p>Hello</p>"></pm-block-editor>', async (tab) => {
    await tab.locator('pm-block-editor [contenteditable=true] p').first().click();
    await tab.keyboard.press('End');
    await tab.keyboard.press('Enter');
    await tab.keyboard.type('/heading 2');
    await tab.getByRole('option', { name: /heading 2/i }).first().waitFor();
    await tab.keyboard.press('Enter');
    await tab.keyboard.type('Title');
    await eventually(async () => expect(await tab.locator('pm-block-editor').evaluate((el) => (el as HTMLElement & { value: string }).value)).toMatch(/<p[^>]*>Hello<\/p>\s*<h2[^>]*>Title<\/h2>/));
  }));

  // The sheets of a page are for that page alone: the element starts there without them.
  test('an element starts also in a frame, where the app puts its own element with a menu in it', () => on('<iframe title="Preview"></iframe>', async (tab) => {
    const roles = await tab.evaluate(() => {
      const part = document.createElement('app-part');
      const root = part.attachShadow({ mode: 'open' });
      root.innerHTML = '<pm-menu><button role="menuitem">New</button></pm-menu>';
      const menu = root.querySelector('pm-menu');
      const roles: (string | null | undefined)[] = [];
      for (const place of [document.querySelector('iframe')?.contentDocument?.body, document.getElementById('stage'), document.querySelector('iframe')?.contentDocument?.body]) {
        place?.append(part);
        roles.push(menu?.getAttribute('role'));
      }
      return roles;
    });
    expect(roles).toEqual(['menu', 'menu', 'menu']);
  }));
});

describe('the row that the keys are on', () => {
  /** The rows of an open list or menu that show the focus ring. */
  const ringed = (tab: Page) => tab.evaluate(() => {
    const rows = (root: ParentNode): Element[] => [...root.querySelectorAll('*')].flatMap((el) => [...(el.matches('[role^="menuitem"], [role="option"], [role="treeitem"]') ? [el] : []), ...(el.shadowRoot ? rows(el.shadowRoot) : [])]);
    return rows(document).filter((el) => { const { outlineStyle, outlineWidth } = getComputedStyle(el); return outlineStyle === 'solid' && Number.parseFloat(outlineWidth) >= 2; }).map((el) => el.textContent?.trim());
  });
  const NAMES = ['One', 'Two', 'Three'];
  const LISTS: [what: string, html: string, open: string][] = [
    ['a menu', `<button id="field" popovertarget="menu">Actions</button><pm-menu id="menu">${NAMES.map((name) => `<button role="menuitem">${name}</button>`).join('')}</pm-menu>`, 'Enter'],
    ['a list of suggestions', `<pm-combobox id="field" label="Pick">${NAMES.map((name) => `<option>${name}</option>`).join('')}</pm-combobox>`, 'ArrowDown'],
    ['a cascader', `<pm-cascader id="field" label="Pick" options='${JSON.stringify(NAMES.map((label) => ({ value: label, label })))}'></pm-cascader>`, 'Enter'],
  ];
  test.each(LISTS)('has the focus ring in %s, and the row under the mouse has none', (_what, html, open) => on(html, async (tab) => {
    await tab.locator('#field').locator('input, button').or(tab.locator('button#field')).first().focus();
    await tab.keyboard.press(open);
    await eventually(async () => {
      await tab.keyboard.press('ArrowDown');
      expect(await ringed(tab)).toEqual(['Two']);
    });
    await tab.getByText('Three', { exact: true }).filter({ visible: true }).first().hover();
    expect(await ringed(tab)).not.toContain('Three');
  }));

  test('has it in a transfer list too while its list has the focus, and an empty list has a ring of its own', () => on(`<pm-transfer label="Columns" options='${JSON.stringify(NAMES)}'></pm-transfer>`, async (tab) => {
    const [from, to] = [tab.locator('#lb-source'), tab.locator('#lb-target')];
    const own = (list: typeof from) => list.evaluate((el) => getComputedStyle(el).outlineStyle);
    await from.focus();
    await tab.keyboard.press('ArrowDown');
    await eventually(async () => expect(await ringed(tab)).toEqual(['Two']));
    expect(await own(from)).toBe('none');
    await to.focus();
    expect(await ringed(tab)).toEqual([]);
    expect(await own(to)).toBe('solid');
  }));
});

// Playwright gives a finger that scrolls to Chrome alone.
describe.if(BROWSER === 'chromium')('pull to refresh', () => {
  const rows = Array.from({ length: 40 }, (_, i) => `<p style="margin: 0; padding: 12px">Row ${i + 1}</p>`).join('');
  const feed = `<pm-pull-refresh>${rows}</pm-pull-refresh>`;
  const PHONE = { viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true };
  /** A finger that goes down or up the middle of the screen and stops before it is lifted. */
  const drag = async (tab: Page, from: number, to: number) => {
    const cdp = await tab.context().newCDPSession(tab);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: 195, y }] });
    await send('touchStart', from);
    for (let i = 1; i <= 12; i++) { await send('touchMove', from + ((to - from) * i) / 12); await rendering(tab, 1); }
    await rendering(tab, 6);
    await send('touchEnd');
    await cdp.detach();
  };
  const PLACES: [where: string, html: string][] = [
    ['the page', feed],
    ['the main area of an app', `<div style="position: fixed; inset: 0; display: grid; grid-template-rows: 56px 1fr"><header>App</header><main id="box" style="overflow: auto">${feed}</main></div>`],
    ['a drawer', `<pm-drawer open heading="Inbox">${feed}</pm-drawer>`],
  ];
  test.each(PLACES)('in %s a finger scrolls back up first, and refreshes from the top', (_where, html) => on(html, async (tab) => {
    await tab.evaluate(() => {
      const asked: true[] = [];
      Object.assign(window, { asked });
      document.addEventListener('pm-refresh', () => asked.push(true));
    });
    const top = () => tab.evaluate(() => Math.round(document.querySelector('pm-pull-refresh p')?.getBoundingClientRect().top ?? 0));
    const asked = () => tab.evaluate(() => (window as unknown as { asked: true[] }).asked.length);
    const start = await top();
    await drag(tab, 600, 300);
    expect(await top()).toBeLessThan(start - 100);
    await drag(tab, 300, 400);
    expect(await asked()).toBe(0);
    await eventually(async () => { await drag(tab, 300, 650); expect(await top()).toBeGreaterThanOrEqual(start); });
    await tab.evaluate(() => { (window as unknown as { asked: true[] }).asked.length = 0; });
    await eventually(async () => { await drag(tab, 300, 650); expect(await asked()).toBeGreaterThan(0); });
  }, PHONE));

  /** The parts of a page that a finger pulls down on, each once, and whether it asks for a refresh. */
  const pulls = async (tab: Page, from: string) => {
    await tab.evaluate(() => {
      document.body.removeAttribute('data-asked');
      document.addEventListener('pm-refresh', () => document.body.setAttribute('data-asked', ''), { once: true });
    });
    const at = await tab.evaluate((from) => { const box = document.querySelector(from)?.getBoundingClientRect(); return (box?.top ?? 0) + 20; }, from);
    await drag(tab, at, at + 320);
    await updated(tab);
    return tab.evaluate(() => document.body.hasAttribute('data-asked'));
  };
  const list = (id: string, style = '') => `<div id="${id}" style="overflow: auto; block-size: 200px; ${style}">${rows}</div>`;
  test('a list in the content scrolls back up first, and at its top the page refreshes', () => on(`<pm-pull-refresh>${list('list')}</pm-pull-refresh>`, async (tab) => {
    const scrolled = (top?: number) => tab.evaluate((top) => { const box = document.getElementById('list'); if (box && top !== undefined) box.scrollTop = top; return box?.scrollTop ?? 0; }, top);
    await scrolled(150);
    expect(await pulls(tab, '#list')).toBe(false);
    await scrolled(0);
    expect(await pulls(tab, '#list')).toBe(true);
  }, PHONE));

  test('a box at its top hands the finger to the scrolled page around it, unless it keeps its scrolling to itself', () => on(`
    <div style="block-size: 100px"></div>
    <div id="open" style="overflow: auto; block-size: 200px">${feed}</div><div id="kept" style="overflow: auto; overscroll-behavior: contain; block-size: 200px">${feed}</div><div style="block-size: 1200px"></div>`, async (tab) => {
    await tab.evaluate(() => scrollTo(0, 60));
    expect(await pulls(tab, '#open')).toBe(false);
    await tab.evaluate(() => scrollTo(0, 60));
    expect(await pulls(tab, '#kept')).toBe(true);
  }, PHONE));

  test('what follows the finger itself, or lies over the content, does not refresh it', () => on(`
    <pm-pull-refresh><div id="hand" style="touch-action: none; block-size: 100px">Sign here</div><div id="plain" style="block-size: 100px">Text</div>
      <dialog id="over" style="margin: 0; padding: 0; inset: 0; inline-size: 300px; max-inline-size: none; block-size: 600px; max-block-size: none"><p>Over it</p></dialog></pm-pull-refresh>`, async (tab) => {
    expect(await pulls(tab, '#hand')).toBe(false);
    expect(await pulls(tab, '#plain')).toBe(true);
    await tab.evaluate(() => document.querySelector('dialog')?.showModal());
    expect(await pulls(tab, '#over')).toBe(false);
  }, PHONE));

  test('in a page that is zoomed in, a finger moves the view back up first', () => on(feed, async (tab) => {
    const cdp = await tab.context().newCDPSession(tab);
    await cdp.send('Input.synthesizePinchGesture', { x: 195, y: 500, scaleFactor: 2 });
    const seen = () => tab.evaluate(() => ({ scale: visualViewport?.scale ?? 1, top: visualViewport?.offsetTop ?? 0 }));
    await eventually(async () => { const { scale, top } = await seen(); expect(scale).toBeGreaterThan(1.5); expect(top).toBeGreaterThan(100); });
    await tab.evaluate(() => { document.addEventListener('pm-refresh', () => { document.title = 'asked'; }); });
    await drag(tab, 200, 420);
    expect(await tab.title()).not.toBe('asked');
    expect((await seen()).top).toBeLessThan(100);
  }, PHONE));

  test('the spinner is the app\'s to stop when the app says that it is loading', () => on('<pm-pull-refresh><p>Row</p></pm-pull-refresh>', async (tab) => {
    const states = await tab.evaluate(async () => {
      const feed = document.querySelector('pm-pull-refresh') as HTMLElement & { refreshing: boolean; refresh(): void };
      // As a framework does it: the state is written to the element after the event.
      feed.addEventListener('pm-refresh', () => { queueMicrotask(() => { feed.refreshing = true; }); }, { once: true });
      feed.refresh();
      // Longer than the element's own spinner, which would have stopped by now.
      await new Promise((later) => setTimeout(later, 900));
      const held = feed.refreshing;
      feed.refreshing = false;
      return [held, feed.refreshing];
    });
    expect(states).toEqual([true, false]);
  }));
});

describe('an event', () => {
  test('that the element waits for says so, and stopping it leaves everything as it was', () => on('<div id="stage"></div>', async (tab) => {
    const got = await tab.evaluate(async () => {
      const press = (el: Element | null | undefined, selector: string) => el?.shadowRoot?.querySelector<HTMLElement>(selector)?.click();
      const open = (el: Element, name = 'open') => el.hasAttribute(name);
      const CASES: [name: string, html: string, act: (el: HTMLElement) => void, state: (el: HTMLElement) => unknown][] = [
        ['pm-toggle', '<pm-accordion single><pm-accordion-item heading="One" open>1</pm-accordion-item><pm-accordion-item heading="Two">2</pm-accordion-item></pm-accordion>', (el) => press(el.lastElementChild, 'summary'), (el) => [...el.children].map((item) => open(item))],
        ['pm-toggle', '<pm-collapsible label="More">Text</pm-collapsible>', (el) => press(el, 'button'), (el) => open(el)],
        ['pm-toggle', '<pm-fab label="New"><pm-button>Note</pm-button><pm-button>Task</pm-button></pm-fab>', (el) => press(el, '.pm-fab-main'), (el) => open(el)],
        ['pm-toggle', '<pm-nav label="Main"><pm-nav-item label="Docs"><pm-nav-item label="Start" href="#start"></pm-nav-item></pm-nav-item></pm-nav>', (el) => press(el.firstElementChild, 'button'), (el) => open(el.firstElementChild!, 'expanded')],
        ['pm-toggle', '<pm-tree label="Files"><pm-tree-item label="src"><pm-tree-item label="a.ts"></pm-tree-item></pm-tree-item></pm-tree>', (el) => (el.firstElementChild as HTMLElement & { toggle(): void }).toggle(), (el) => open(el.firstElementChild!, 'expanded')],
        ['pm-dismiss', '<pm-alert dismissible>Saved</pm-alert>', (el) => press(el, 'button'), (el) => el.hidden],
        ['pm-dismiss', '<pm-banner dismissible>New version</pm-banner>', (el) => press(el, 'button'), (el) => el.hidden],
        ['pm-remove', '<pm-tag removable>Draft</pm-tag>', (el) => press(el, 'button'), (el) => el.isConnected],
        ['pm-clear', '<pm-filter-bar value="ada" active="1"></pm-filter-bar>', (el) => (el as HTMLElement & { clear(): void }).clear(), (el) => (el as HTMLElement & { value: string }).value],
        ['pm-send', '<pm-composer value="Hello"></pm-composer>', (el) => press(el, '[part="send"]'), (el) => (el as HTMLElement & { value: string }).value],
        ['pm-change', '<pm-wizard label="New"><pm-wizard-step label="One">1</pm-wizard-step><pm-wizard-step label="Two">2</pm-wizard-step></pm-wizard>', (el) => (el as HTMLElement & { next(): boolean }).next(), (el) => (el as HTMLElement & { current: number }).current],
      ];
      const settled = () => new Promise((later) => setTimeout(later, 60));
      const changes = async (is: () => boolean) => { const end = performance.now() + 2000; while (!is() && performance.now() < end) await settled(); return is(); };
      const rows: string[] = [];
      for (const [name, html, act, state] of CASES) {
        const stage = document.querySelector('#stage')!;
        stage.innerHTML = html;
        const el = stage.firstElementChild as HTMLElement;
        await settled();
        const before = JSON.stringify(state(el));
        const asked: boolean[] = [];
        el.addEventListener(name, (e) => { if (!asked.length) e.preventDefault(); asked.push(e.cancelable && JSON.stringify(state(el)) === before); });
        act(el);
        await settled();
        const kept = JSON.stringify(state(el)) === before;
        act(el);
        // A bar leaves the page first, then it is hidden.
        const changed = await changes(() => JSON.stringify(state(el)) !== before);
        rows.push(`${el.localName} ${name}: asked ${asked}, ${kept ? 'kept' : 'changed all the same'}, then ${changed ? 'changed' : 'nothing'}`);
      }
      return rows;
    });
    expect(got.filter((row) => !row.endsWith(': asked true,true, kept, then changed'))).toEqual([]);
    expect(got.length).toBe(11);
  }));

  test('that only reports what has happened does not claim that it can be stopped', () => on('<pm-input label="Name"></pm-input><pm-checkbox>Terms</pm-checkbox><pm-segmented label="View"><pm-segment value="a">A</pm-segment><pm-segment value="b">B</pm-segment></pm-segmented>', async (tab) => {
    await tab.evaluate(() => {
      const heard: string[] = [];
      Object.assign(window, { heard });
      for (const name of ['pm-input', 'pm-change']) document.addEventListener(name, (e) => heard.push(`${(e.target as Element).localName} ${name} ${e.cancelable}`));
    });
    await tab.getByLabel('Name').fill('Ada');
    await tab.keyboard.press('Tab');
    await tab.locator('pm-checkbox input').check();
    await tab.getByRole('radio', { name: 'B' }).click();
    expect(await tab.evaluate(() => [...new Set((window as unknown as { heard: string[] }).heard)])).toEqual(['pm-input pm-input false', 'pm-input pm-change false', 'pm-checkbox pm-change false', 'pm-segmented pm-change false']);
  }));

  test('of a picture is the picture\'s own: a branch around it has a `pm-load` with another meaning', () => on('<pm-tree label="Files"><pm-tree-item label="Photos" lazy></pm-tree-item></pm-tree><div id="outer"></div>', async (tab) => {
    const heard = await tab.evaluate(async () => {
      const outer: string[] = [];
      const own: string[] = [];
      for (const name of ['pm-load', 'pm-error']) document.addEventListener(name, (e) => outer.push(`${name} ${(e.target as Element).localName}`));
      const picture = (src: string) => new Promise<void>((done) => {
        const image = document.createElement('pm-image');
        image.setAttribute('alt', 'A dot');
        for (const name of ['pm-load', 'pm-error']) image.addEventListener(name, () => { own.push(name); done(); });
        image.setAttribute('src', src);
        document.querySelector('#outer')!.append(image);
      });
      await picture("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='4'/%3E");
      await picture('data:image/png;base64,AAAA');
      document.querySelector<HTMLElement & { toggle(): void }>('pm-tree-item')!.toggle();
      return { own, outer };
    });
    expect(heard).toEqual({ own: ['pm-load', 'pm-error'], outer: ['pm-load pm-tree-item'] });
  }));

  test('of an accordion comes too when the browser opens an item for a text it found, and a link in a heading keeps its click', () => on('<pm-accordion single><pm-accordion-item heading="One" open>1</pm-accordion-item><pm-accordion-item><span slot="heading">Two <a href="#two">link</a></span>2</pm-accordion-item></pm-accordion>', async (tab) => {
    const items = tab.locator('pm-accordion-item');
    const open = () => items.evaluateAll((all) => all.map((item) => item.hasAttribute('open')));
    await tab.getByRole('link', { name: 'link' }).click();
    expect(await open()).toEqual([true, false]);
    expect(await tab.evaluate(() => location.hash)).toBe('#two');
    await tab.evaluate(() => {
      const heard: boolean[] = [];
      Object.assign(window, { heard });
      document.addEventListener('pm-toggle', (e) => heard.push(e.cancelable));
      document.querySelectorAll('pm-accordion-item')[1]!.shadowRoot!.querySelector('details')!.open = true;
    });
    await eventually(async () => expect(await open()).toEqual([false, true]));
    expect(await tab.evaluate(() => (window as unknown as { heard: boolean[] }).heard)).toEqual([false]);
  }));
});
