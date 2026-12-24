/**
 * Behaviour of the simplest elements in a real browser: checkbox, switch, dialog, tooltip, card, button group,
 * skeleton, spinner, and one control height for every control of a size. They are used everywhere, so what users and assistive technology rely on is pinned here.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Browser, type Page } from 'playwright-core';
import type { PmCard } from '@prismora/elements/card';
import { codeVariantScript } from '../packages/elements/src/utils/code-variants';
import { eventually, launch, rendering, serve } from './serve';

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
  const heights = async (options: { touch?: boolean; script?: boolean } = {}) => {
    const ctx = await browser.newContext(options.touch ? { viewport: { width: 412, height: 900 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 900 } });
    const tab = await ctx.newPage();
    // Before the elements are defined: the server's markup, drawn by Prismora's CSS alone.
    if (options.script === false) await tab.route(/prismora\.standalone\.js$/, (route) => route.abort());
    await tab.goto(`http://localhost:${server.port}/tests/fixtures/heights.html`);
    await tab.waitForFunction(() => document.querySelectorAll('#rows .row').length === 3);
    if (options.script !== false) await tab.waitForFunction(() => [...document.querySelectorAll('#rows *')].every((el) => !el.localName.startsWith('pm-') || customElements.get(el.localName)));
    await rendering(tab);
    const measured = await tab.evaluate(() => {
      const box = (el: Element) => Math.round(el.getBoundingClientRect().height * 100) / 100;
      const rows: Record<string, Record<string, number>> = {};
      for (const row of document.querySelectorAll<HTMLElement>('#rows .row')) {
        rows[row.dataset.size!] = Object.fromEntries([...row.querySelectorAll<HTMLElement>('[data-control]')].map((c) => [c.dataset.control!, box(c.firstElementChild!)]));
      }
      const header = [...document.querySelectorAll('#header .pm-site-actions > *')].map(box);
      return { rows, header };
    });
    await ctx.close();
    return measured;
  };
  const sameHeight = (row: Record<string, number>) => {
    const [first] = Object.values(row);
    return Object.fromEntries(Object.entries(row).filter(([, h]) => Math.abs(h - first!) > 0.5));
  };

  test('one control height per size: buttons, icon buttons, segmented, theme switch, inputs, selects and the search trigger line up', async () => {
    for (const touch of [false, true]) {
      const { rows, header } = await heights({ touch });
      expect(Object.keys(rows)).toEqual(['sm', 'md', 'lg']);
      for (const [size, row] of Object.entries(rows)) {
        expect(Object.keys(row).length).toBeGreaterThan(12);
        // Every control of the row as tall as the first: nothing listed is off.
        expect({ size, touch, off: sameHeight(row) }).toEqual({ size, touch, off: {} });
      }
      // Each size is taller than the one before (the tokens are used, not one fixed height); on a touch screen the
      // small and the medium are both a finger's size, 44 px.
      if (touch) expect([rows.sm!['pm-button']!, rows.md!['pm-button']!]).toEqual([44, 44]);
      else expect(rows.sm!['pm-button']!).toBeLessThan(rows.md!['pm-button']!);
      expect(rows.md!['pm-button']!).toBeLessThan(rows.lg!['pm-button']!);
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
    await tab.waitForFunction(() => document.querySelectorAll('#rows .row').length === 3 && !!customElements.get('pm-combobox'));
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
    const { rows, header } = await heights({ script: false });
    for (const row of Object.values(rows)) {
      // Plain-HTML controls and the elements that reserve their box before they start.
      const held = ['pm-button', 'pm-button icon', '.pm-button', '.pm-button icon', '.pm-segmented', 'pm-segmented', 'pm-theme-switch', 'pm-theme-switch toggle', 'pm-input', '.pm-input', '.pm-select', '.pm-search-trigger', '.pm-toggle'];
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
      const out = { outer: h('pane-outer'), cell: h('pane-cell'), inner: h('pane-inner'), log: h('pane-log'), scrolls: log.scrollHeight > log.clientHeight };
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
