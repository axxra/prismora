/**
 * Behaviour of the extended component set in a real browser (standalone build + prismora.css).
 * Keyboard, pointer, form participation and events — what users and assistive tech rely on.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Browser, type Page, chromium } from 'playwright-core';
import { serve } from './serve';

setDefaultTimeout(20_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
let page: Page;
const errors: string[] = [];

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome' });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  page = await ctx.newPage();
  page.setDefaultTimeout(4000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.port}/tests/fixtures/components.html`);
  await page.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready);
  await page.waitForTimeout(200);
});
afterAll(async () => { await browser?.close(); server?.stop(true); });

const formData = () => page.evaluate(() => {
  const fd = new FormData(document.getElementById('f') as HTMLFormElement);
  const out: Record<string, string[]> = {};
  for (const [k, v] of fd) (out[k] ??= []).push(typeof v === 'string' ? v : `file:${v.name}`);
  return out;
});
const prop = <T>(id: string, key: string) => page.evaluate(([i, k]) => (document.getElementById(i!) as unknown as Record<string, unknown>)[k!], [id, key]) as Promise<T>;
/** Record the detail of the next event `name` on element `id`. */
const listen = (id: string, name: string) => page.evaluate(([i, n]) => {
  (window as unknown as Record<string, unknown>)[`ev_${n}`] = undefined;
  document.getElementById(i!)!.addEventListener(n!, (e) => { (window as unknown as Record<string, unknown>)[`ev_${n}`] = (e as CustomEvent).detail ?? true; }, { once: true });
}, [id, name]);
const got = (name: string) => page.evaluate((n) => (window as unknown as Record<string, unknown>)[`ev_${n}`], name);

describe('components', () => {
  test('segmented: click, arrows skip disabled, form value', async () => {
    await page.locator('#seg pm-segment[value="list"]').click();
    expect(await prop('seg', 'value')).toBe('list');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    expect(await prop('seg', 'value')).toBe('cal');
    expect(await page.evaluate(() => document.activeElement?.getAttribute('value'))).toBe('cal');
    expect((await formData()).view).toEqual(['cal']);
  });

  test('input: clear button, password reveal, counter, measured prefix', async () => {
    const inp = page.locator('#inp input');
    await inp.fill('hello');
    expect(await page.locator('#inp .pm-input-counter').textContent()).toContain('5 / 10');
    await listen('inp', 'pm-clear');
    await page.locator('#inp [part="clear"]').click();
    expect(await got('pm-clear')).toBeTruthy();
    expect(await prop('inp', 'value')).toBe('');
    expect(await page.locator('#inp [part="clear"]').count()).toBe(0);
    const pw = page.locator('#pw input');
    expect(await pw.getAttribute('type')).toBe('password');
    await page.locator('#pw [part="password-toggle"]').click();
    expect(await pw.getAttribute('type')).toBe('text');
    expect(await page.locator('#pw [part="password-toggle"]').getAttribute('aria-pressed')).toBe('true');
    // The prefix text must not overlap typed text.
    const [pad, prefix] = await page.evaluate(() => {
      const r = document.getElementById('url')!.shadowRoot!;
      return [parseFloat(getComputedStyle(r.querySelector('input')!).paddingInlineStart), (r.querySelector('[data-slot="start"]') as HTMLElement).offsetWidth];
    });
    expect(pad).toBeGreaterThanOrEqual(prefix);
  });

  test('number input: buttons and keys step, clamp to min/max', async () => {
    await page.locator('#num [data-dir="up"]').click();
    await page.locator('#num [data-dir="up"]').click();
    expect(await prop('num', 'value')).toBe('5');
    expect(await page.locator('#num [data-dir="up"]').isDisabled()).toBe(true);
    await page.locator('#num input').focus();
    await page.keyboard.press('PageDown');
    expect(await prop('num', 'value')).toBe('1');
    await page.keyboard.press('ArrowUp');
    expect((await formData()).seats).toEqual(['2']);
  });

  test('pin input: typing advances, backspace, paste fills, complete fires', async () => {
    await page.locator('#pin input').first().click();
    await page.keyboard.type('12');
    expect(await prop('pin', 'value')).toBe('12');
    await page.keyboard.press('Backspace');
    expect(await prop('pin', 'value')).toBe('1');
    await page.keyboard.type('x'); // rejected (numeric)
    expect(await prop('pin', 'value')).toBe('1');
    await listen('pin', 'pm-complete');
    await page.evaluate(() => {
      const cell = document.getElementById('pin')!.shadowRoot!.querySelectorAll('input')[1]!;
      const dt = new DataTransfer(); dt.setData('text', '9-8 7');
      cell.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    expect(await prop('pin', 'value')).toBe('1987');
    expect(await got('pm-complete')).toEqual({ value: '1987' });
    expect((await formData()).code).toEqual(['1987']);
  });

  test('rating: click and arrow keys; form value', async () => {
    await page.locator('#rate [part="star"]').nth(3).click();
    expect(await prop('rate', 'value')).toBe(4);
    await page.keyboard.press('ArrowRight');
    expect(await prop('rate', 'value')).toBe(5);
    await page.keyboard.press('Home');
    expect(await prop('rate', 'value')).toBe(1);
    expect((await formData()).rating).toEqual(['1']);
  });

  test('combobox: filters, highlights, Enter selects, Esc closes', async () => {
    const input = page.locator('#cb input');
    await input.click();
    expect(await page.locator('#cb [role="option"]').count()).toBe(4);
    await input.pressSequentially('an');
    expect(await page.locator('#cb [role="option"]').evaluateAll((els) => els.map((e) => e.textContent!.trim()))).toEqual(['Germany', 'France', 'Japan']);
    expect(await page.locator('#cb mark').first().textContent()).toBe('an');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    expect(await prop('cb', 'value')).toBe('fr');
    expect(await input.inputValue()).toBe('France');
    expect(await input.getAttribute('aria-expanded')).toBe('false');
    expect((await formData()).country).toEqual(['fr']);
    await input.pressSequentially('zz');
    expect(await page.locator('#cb .pm-listbox-empty').textContent()).toContain('No results');
    await page.keyboard.press('Escape');
    expect(await input.getAttribute('aria-expanded')).toBe('false');
  });

  test('combobox multiple: tags, create, backspace removes', async () => {
    const input = page.locator('#cbm input');
    await input.click();
    await page.locator('#cbm [role="option"]', { hasText: 'Beta' }).click();
    expect(await prop('cbm', 'values')).toEqual(['a', 'b']);
    await input.pressSequentially('Gamma');
    await listen('cbm', 'pm-create');
    await page.keyboard.press('Enter');
    expect(await got('pm-create')).toEqual({ value: 'Gamma' });
    expect(await page.locator('#cbm .pm-tag').count()).toBe(3);
    expect((await formData()).tags).toEqual(['a', 'b', 'Gamma']);
    await page.keyboard.press('Backspace');
    expect(await prop('cbm', 'values')).toEqual(['a', 'b']);
    await page.keyboard.press('Escape');
  });

  test('calendar: grid keyboard, month paging, Monday start for en-GB', async () => {
    expect(await page.locator('#cal th').first().getAttribute('abbr')).toBe('Monday');
    await page.locator('#cal .pm-day[tabindex="0"]').focus();
    await listen('cal', 'pm-change');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    expect(await prop('cal', 'value')).toBe('2026-03-18');
    await page.keyboard.press('PageDown');
    expect(await page.locator('#cal .pm-calendar-title').textContent()).toBe('April 2026');
    expect(await page.locator('#cal .pm-day[aria-current="date"]').count()).toBeLessThanOrEqual(1);
  });

  test('date picker: typed date parses in locale order; popup picks; min/max validity', async () => {
    const input = page.locator('#dp input');
    await input.fill('2/12/2026'); // en-GB: day/month/year
    await input.press('Tab');
    expect(await prop('dp', 'value')).toBe('2026-12-02');
    expect(await input.inputValue()).toBe('2 Dec 2026');
    await page.locator('#dp [part="trigger"]').click();
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => (document.getElementById('dp')!.shadowRoot!.activeElement as Element | null)?.tagName)).toBe('PM-CALENDAR');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    expect(await prop('dp', 'value')).toBe('2026-12-01');
    expect(await input.getAttribute('aria-expanded')).toBe('false');
    expect((await formData()).due).toEqual(['2026-12-01']);
    await input.fill('2027-05-05');
    await input.press('Tab');
    expect(await page.evaluate(() => (document.getElementById('dp') as unknown as { checkValidity(): boolean }).checkValidity())).toBe(false);
    await input.fill('2026-06-01');
    await input.press('Tab');
  });

  test('file upload: accepts, rejects by type and count, removes, submits', async () => {
    const file = (name: string, mimeType: string) => ({ name, mimeType, buffer: Buffer.from('x') });
    await listen('fu', 'pm-reject');
    await page.locator('#fu input[type=file]').setInputFiles([file('a.png', 'image/png'), file('b.txt', 'text/plain'), file('c.pdf', 'application/pdf'), file('d.png', 'image/png')]);
    expect(await page.locator('#fu .pm-file-name').evaluateAll((els) => els.map((e) => e.textContent!.trim()))).toEqual(['a.png', 'c.pdf']);
    expect(await got('pm-reject')).toBeTruthy();
    expect(await page.locator('#fu .pm-error').textContent()).toContain('b.txt');
    expect((await formData()).files).toEqual(['file:a.png', 'file:c.pdf']);
    await page.locator('#fu button[aria-label="Remove a.png"]').click();
    expect(await page.locator('#fu .pm-file-name').evaluateAll((els) => els.map((e) => e.textContent!.trim()))).toEqual(['c.pdf']);
  });

  test('tree: arrows expand/collapse/move, Enter selects', async () => {
    const first = page.locator('#tree > pm-tree-item').first();
    await first.focus();
    expect(await first.getAttribute('aria-expanded')).toBe('false');
    await page.keyboard.press('ArrowRight');
    expect(await first.getAttribute('aria-expanded')).toBe('true');
    await page.keyboard.press('ArrowRight');
    expect(await page.evaluate(() => document.activeElement?.getAttribute('label'))).toBe('index.ts');
    expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-level'))).toBe('2');
    await listen('tree', 'pm-select');
    await page.keyboard.press('Enter');
    expect(await got('pm-select')).toMatchObject({ value: 'src/index.ts' });
    await page.keyboard.press('ArrowLeft');
    expect(await page.evaluate(() => document.activeElement?.getAttribute('label'))).toBe('src');
    await page.keyboard.press('ArrowLeft');
    expect(await first.getAttribute('aria-expanded')).toBe('false');
    await page.keyboard.press('r'); // type-ahead
    expect(await page.evaluate(() => document.activeElement?.getAttribute('label'))).toBe('README.md');
  });

  test('breadcrumb collapses and expands; last item is current', async () => {
    expect(await page.locator('#bc pm-breadcrumb-item:visible').count()).toBe(3);
    expect(await page.locator('#bc pm-breadcrumb-item').last().locator('[aria-current="page"]').count()).toBe(1);
    await page.locator('#bc button').first().click();
    expect(await page.locator('#bc pm-breadcrumb-item:visible').count()).toBe(5);
  });

  test('pagination and steps emit changes', async () => {
    await listen('pg', 'pm-change');
    await page.locator('#pg button[aria-label="Next page"]').click();
    expect(await got('pm-change')).toEqual({ page: 2 });
    expect(await page.locator('#pg [aria-current="page"]').textContent()).toContain('2');
    await listen('steps', 'pm-change');
    await page.locator('#steps pm-step').first().locator('button, [role="button"]').first().click();
    expect(await got('pm-change')).toEqual({ index: 0 });
  });

  test('carousel: next/prev and dots', async () => {
    await listen('car', 'pm-change');
    await page.locator('#car [part="next"]').click();
    await page.waitForTimeout(600);
    expect(await got('pm-change')).toEqual({ index: 1 });
    expect(await page.locator('#car .pm-carousel-dot[aria-current="true"]').getAttribute('aria-label')).toBe('Slide 2 of 3');
    expect(await page.locator('#car > div').first().getAttribute('aria-roledescription')).toBe('slide');
  });

  test('data table: sort (natural, case-insensitive), select all, paging', async () => {
    const names = () => page.locator('#dt tbody td:not(.pm-select-cell)').evaluateAll((tds) => tds.filter((_, i) => i % 2 === 0).map((t) => t.textContent!.trim()));
    expect(await names()).toEqual(['Cara', 'abe']);
    await page.locator('#dt .pm-sort', { hasText: 'Name' }).click();
    expect(await names()).toEqual(['abe', 'Bea']);
    expect(await page.locator('#dt th').nth(1).getAttribute('aria-sort')).toBe('ascending');
    await page.locator('#dt .pm-sort', { hasText: 'Age' }).click();
    await page.locator('#dt .pm-sort', { hasText: 'Age' }).click();
    expect(await names()).toEqual(['Bea', 'Cara']);
    await listen('dt', 'pm-selection-change');
    await page.locator('#dt thead input[type=checkbox]').check();
    expect(await got('pm-selection-change')).toMatchObject({ keys: ['3', '1'] });
    await page.locator('#dt pm-pagination button[aria-label="Next page"]').click();
    expect(await names()).toEqual(['abe']);
    expect(await page.locator('#dt thead input[type=checkbox]').evaluate((i: HTMLInputElement) => i.checked)).toBe(false);
  });

  describe('advanced data table', () => {
    const dt2 = () => page.locator('#dt2');
    const ids = () => page.locator('#dt2 tbody:not(.pm-dt-pinned) tr[data-key]').evaluateAll((trs) => trs.map((t) => t.getAttribute('data-key')));
    const set = (js: string) => page.evaluate(`(() => { const t = document.getElementById('dt2'); ${js} })()`);

    test('frozen columns stick to both edges; pinned row stays on top; header groups and merged cells', async () => {
      const r = await page.evaluate(() => {
        const root = document.getElementById('dt2')!.shadowRoot!;
        const cs = (sel: string) => getComputedStyle(root.querySelector(sel)!);
        const region = [...root.querySelectorAll('tbody:not(.pm-dt-pinned) td[data-col="region"]:not([data-merged])')].map((td) => (td as HTMLTableCellElement).rowSpan);
        return {
          idPos: cs('tbody td[data-col="id"]').position, amountPos: cs('tbody td[data-col="amount"]').position,
          amountEnd: cs('tbody td[data-col="amount"]').insetInlineEnd,
          pinned: root.querySelector('tbody.pm-dt-pinned tr')!.getAttribute('data-key'),
          group: (root.querySelector('.pm-dt-group-head') as HTMLTableCellElement).colSpan,
          region, note: (root.querySelector('tr[data-key="INV-2"] td[data-col="note"]') as HTMLTableCellElement).colSpan,
          extraHidden: root.querySelector('tr[data-key="INV-2"] td[data-col="extra"]')!.hasAttribute('data-merged'),
          total: root.querySelector('tfoot td[data-col], tfoot td:last-child')!.textContent!.trim(),
        };
      });
      expect(r).toMatchObject({ idPos: 'sticky', amountPos: 'sticky', amountEnd: '0px', pinned: 'INV-9', group: 2, region: [2, 2], note: 2, extraHidden: true, total: '830' });
    });

    test('search, select filter and number range filter', async () => {
      await dt2().locator('.pm-dt-search input').fill('init');
      expect(await ids()).toEqual(['INV-3']);
      await dt2().locator('.pm-dt-search input').fill('');
      await dt2().locator('.pm-dt-filters select').selectOption('EMEA');
      expect(await ids()).toEqual(['INV-1', 'INV-2']);
      await dt2().locator('.pm-dt-filters select').selectOption('');
      await dt2().locator('.pm-dt-filters input[aria-label="Filter Amount"]').fill('80..300');
      expect(await ids()).toEqual(['INV-1', 'INV-2']);
      await dt2().locator('.pm-dt-filters input[aria-label="Filter Amount"]').fill('>=250');
      expect(await ids()).toEqual(['INV-2', 'INV-4']);
      await dt2().locator('.pm-dt-filters input[aria-label="Filter Amount"]').fill('');
      expect((await ids()).length).toBe(4);
    });

    test('multi-column sort with Shift+click', async () => {
      await dt2().locator('th[data-col="owner"] .pm-sort').click();
      await dt2().locator('th[data-col="amount"] .pm-sort').click({ modifiers: ['Shift'] });
      await dt2().locator('th[data-col="amount"] .pm-sort').click({ modifiers: ['Shift'] });
      expect(await prop<{ key: string; direction: string }[]>('dt2', 'sorts')).toEqual([{ key: 'owner', direction: 'asc' }, { key: 'amount', direction: 'desc' }]);
      expect(await ids()).toEqual(['INV-1', 'INV-3', 'INV-2', 'INV-4']);
      await set(`t.sorts = [];`);
    });

    test('column menu hides and pins; picker resets; keyboard resize changes width', async () => {
      await dt2().locator('th[data-col="owner"] .pm-dt-colmenu').click();
      await dt2().locator('#col-menu [role="menuitem"]', { hasText: 'Hide column' }).click();
      expect(await page.evaluate(() => (document.getElementById('dt2') as unknown as { visibleColumns: { key: string }[] }).visibleColumns.map((c) => c.key))).not.toContain('owner');
      await dt2().locator('th[data-col="customer"] .pm-dt-colmenu').click();
      await page.keyboard.press('ArrowDown');
      await dt2().locator('#col-menu [role="menuitem"]', { hasText: 'Pin to start' }).click();
      expect(await page.evaluate(() => getComputedStyle(document.getElementById('dt2')!.shadowRoot!.querySelector('tbody td[data-col="customer"]')!).position)).toBe('sticky');
      await dt2().locator('[popovertarget="col-picker"]').click();
      await dt2().locator('#col-picker .pm-dt-btn').click();
      const st = await prop<{ hidden: string[]; pins: Record<string, unknown> }>('dt2', 'state');
      expect(st.hidden).toEqual([]);
      expect(st.pins).toEqual({});
      await page.keyboard.press('Escape');
      const resizer = dt2().locator('th[data-col="customer"] .pm-dt-resizer');
      const before = await dt2().locator('th[data-col="customer"]').evaluate((th) => th.getBoundingClientRect().width);
      await resizer.focus();
      await page.keyboard.press('Shift+ArrowRight');
      const after = await dt2().locator('th[data-col="customer"]').evaluate((th) => th.getBoundingClientRect().width);
      expect(Math.round(after - before)).toBeGreaterThanOrEqual(40);
      await set(`t.resetColumns();`);
    });

    test('keyboard grid: arrows move between cells, Enter edits, Enter commits with a cancelable event', async () => {
      await dt2().locator('tbody:not(.pm-dt-pinned) tr[data-key="INV-1"] td[data-col="id"]').click();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowRight');
      expect(await page.evaluate(() => (document.getElementById('dt2')!.shadowRoot!.activeElement as HTMLElement)?.dataset.col)).toBe('customer');
      await page.keyboard.press('ArrowDown');
      expect(await page.evaluate(() => (document.getElementById('dt2')!.shadowRoot!.activeElement!.parentElement as HTMLElement).dataset.key)).toBe('INV-2');
      await listen('dt2', 'pm-cell-edit');
      await page.keyboard.press('Enter');
      await page.keyboard.type('Globex Ltd');
      await page.keyboard.press('Enter');
      expect(await got('pm-cell-edit')).toMatchObject({ key: 'customer', value: 'Globex Ltd', previous: 'Globex' });
      expect(await dt2().locator('tr[data-key="INV-2"] td[data-col="customer"]').textContent()).toBe('Globex Ltd');
      expect(await page.evaluate(() => (document.getElementById('dt2')!.shadowRoot!.activeElement as HTMLElement)?.dataset.col)).toBe('customer');
    });

    test('Space selects, Shift+click selects a range; group-by and expandable rows', async () => {
      await listen('dt2', 'pm-selection-change');
      await page.keyboard.press('Space');
      expect(await got('pm-selection-change')).toMatchObject({ keys: ['INV-2'] });
      await listen('dt2', 'pm-selection-change');
      await dt2().locator('tbody:not(.pm-dt-pinned) tr[data-key="INV-4"] .pm-select-cell input').click({ modifiers: ['Shift'] });
      expect(((await got('pm-selection-change')) as { keys: string[] }).keys.sort()).toEqual(['INV-2', 'INV-3', 'INV-4']);
      await set(`t.clearSelection(); t.groupBy = 'region';`);
      await page.waitForTimeout(50);
      expect(await dt2().locator('.pm-dt-group').count()).toBe(2);
      await dt2().locator('.pm-dt-group-toggle').first().click();
      expect(await ids()).toEqual(['INV-1', 'INV-2']);
      await set(`t.groupBy = undefined;`);
      await dt2().locator('tr[data-key="INV-1"] .pm-dt-expand').click();
      expect(await dt2().locator('.pm-dt-detail').textContent()).toContain('Details for INV-1');
    });

    test('CSV export neutralises formulas; state round-trips', async () => {
      const csv = await page.evaluate(() => (document.getElementById('dt2') as unknown as { toCsv(): string }).toCsv());
      expect(csv.split('\r\n')[0]).toBe('Invoice,Region,Customer,Owner,Note,Extra,Amount');
      expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
      const back = await page.evaluate(() => {
        const t = document.getElementById('dt2') as unknown as { state: unknown; sorts: unknown };
        t.state = { sorts: [{ key: 'amount', direction: 'desc' }], hidden: ['note'] };
        const s = t.state as { sorts: unknown; hidden: string[] };
        t.state = { sorts: [], hidden: [] };
        return s;
      });
      expect(back).toMatchObject({ sorts: [{ key: 'amount', direction: 'desc' }], hidden: ['note'] });
    });
  });

  test('basic pm-table: sort and Intl formatting', async () => {
    const cells = () => page.locator('#bt tbody tr td:first-child').allTextContents();
    await page.locator('#bt .pm-sort', { hasText: 'Price' }).click();
    expect(await cells()).toEqual(['Starter', 'Team', 'Business']);
    expect(await page.locator('#bt tbody tr').first().locator('td').nth(1).textContent()).toBe('$0.00');
  });

  test('data table: unpinning keeps the checkbox column full width and opaque', async () => {
    const dt = page.locator('#dt2');
    const probe = () => dt.evaluate((e) => {
      const td = e.shadowRoot!.querySelector<HTMLElement>('tbody:not(.pm-dt-pinned) tr td.pm-select-cell')!;
      return { w: Math.round(td.getBoundingClientRect().width), bg: getComputedStyle(td).backgroundColor };
    });
    const before = await probe();
    await dt.evaluate((e) => (e as unknown as { pinColumn(k: string, p: null): void }).pinColumn('id', null));
    await page.waitForTimeout(50);
    const after = await probe();
    expect(after.w).toBeGreaterThanOrEqual(40);
    expect(after.w).toBe(before.w);
    expect(after.bg).not.toBe('rgba(0, 0, 0, 0)');
    await dt.evaluate((e) => (e as unknown as { pinColumn(k: string, p: string): void }).pinColumn('id', 'start'));
  });

  test('tables: header/cell templates (escaped), render functions, formats, classes', async () => {
    const r = await page.evaluate(async () => {
      const t = document.getElementById('tpl') as unknown as HTMLElement & { columns: unknown[]; rows: unknown[]; updateComplete: Promise<unknown> };
      t.columns = [
        { key: 'name', label: 'Name', sortable: true },
        { key: 'size', label: 'Size', type: 'bytes' },
        { key: 'share', label: 'Share', type: 'percent', formatOptions: { maximumFractionDigits: 0 } },
        { key: 'weight', label: 'Weight', type: 'number', suffix: ' kg', cellClass: (row: { weight: number }) => (row.weight > 10 ? 'heavy' : undefined) },
        { key: 'at', label: 'At', type: 'time' },
        { key: 'tags', label: 'Tags' },
        { key: 'status', label: 'Status', renderHeader: () => { const b = document.createElement('b'); b.textContent = '●'; return b; },
          render: (row: { status: string }) => { const s = document.createElement('span'); s.className = 'chip'; s.textContent = row.status; return s; } },
      ];
      t.rows = [{ id: '7', name: '<img src=x onerror=alert(1)>', owner: { name: 'Ada' }, size: 1536, share: 0.426, weight: 12.5, at: '14:05', tags: ['a', 'b'], status: 'Live' }];
      await t.updateComplete;
      const root = t.shadowRoot!;
      const cells = [...root.querySelectorAll('tbody td')];
      const a = cells[0]!.querySelector('a')!;
      return {
        head: root.querySelector('thead th .pm-sort')!.textContent!.trim(),
        headName: root.querySelector('thead th .pm-sort')!.getAttribute('aria-label'),
        statusHead: root.querySelectorAll('thead th')[6]!.getAttribute('aria-label'),
        link: a.getAttribute('href'), linkText: a.textContent, injected: !!cells[0]!.querySelector('img'), owner: cells[0]!.querySelector('small')!.textContent,
        rest: cells.slice(1).map((c) => c.textContent!.trim()),
        heavy: cells[3]!.classList.contains('heavy'), nowrap: cells[1]!.hasAttribute('data-nowrap'), chip: !!cells[6]!.querySelector('.chip'),
      };
    });
    expect(r).toEqual({
      head: 'File name', headName: null, statusHead: 'Status',
      link: '/files/7', linkText: '<img src=x onerror=alert(1)>', injected: false, owner: 'Ada',
      rest: ['1.5 kB', '43%', '12.5 kg', '2:05 PM', 'a, b', 'Live'],
      heavy: true, nowrap: true, chip: true,
    });
  });

  test('tabs: manual activation, disabled skipped, Delete closes a closable tab', async () => {
    const tabs = page.locator('#tabs2 pm-tab');
    await tabs.first().focus();
    await page.keyboard.press('ArrowRight');
    expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).toBe('Three');
    expect(await prop('tabs2', 'selected')).toBe(0);
    await page.keyboard.press('Enter');
    expect(await prop('tabs2', 'selected')).toBe(2);
    await listen('tabs2', 'pm-close');
    await page.keyboard.press('Delete');
    expect(await got('pm-close')).toMatchObject({ index: 2 });
    expect(await tabs.allTextContents()).toEqual(['One', 'Two', 'Four']);
    expect(await page.locator('#tabs2 pm-tab-panel').count()).toBe(3);
    expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).toBe('Four');
  });

  test('server data: combobox, data table, command palette, select and tree load from an API', async () => {
    const PEOPLE = ['Ada Lovelace', 'Alan Turing', 'Grace Hopper', 'Adele Goldberg'].map((name, i) => ({ id: i + 1, name, team: i % 2 ? 'Infra' : 'Lang' }));
    const ORDERS = Array.from({ length: 23 }, (_, i) => ({ id: i + 1, customer: i % 3 ? 'Acme' : 'Globex', amount: (i + 1) * 10 }));
    const seen: string[] = [];
    await page.route('**/api/**', async (route) => {
      const url = new URL(route.request().url());
      seen.push(url.pathname + url.search);
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      if (url.pathname === '/api/people') {
        if (q === 'fail') return route.fulfill({ status: 500, body: 'nope' });
        return route.fulfill({ json: { data: PEOPLE.filter((p) => p.name.toLowerCase().includes(q)) } });
      }
      if (url.pathname === '/api/orders') {
        let rows = ORDERS.filter((o) => !q || o.customer.toLowerCase().includes(q));
        if (url.searchParams.get('sort') === 'amount' && url.searchParams.get('order') === 'desc') rows = [...rows].reverse();
        const page = Number(url.searchParams.get('page') ?? 1), size = Number(url.searchParams.get('pageSize') ?? 10);
        return route.fulfill({ json: { items: rows.slice((page - 1) * size, page * size), meta: { total: rows.length } } });
      }
      if (url.pathname === '/api/plans') return route.fulfill({ json: [{ id: 'free', name: 'Free' }, { id: 'pro', name: 'Pro' }] });
      if (url.pathname.startsWith('/api/folders/')) return route.fulfill({ json: [{ name: 'a.ts', id: 'root/a.ts' }, { name: 'lib', id: 'root/lib', hasChildren: true }] });
      return route.fulfill({ status: 404 });
    });
    try {
      const r = await page.evaluate(async () => {
        const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));
        const until = async (fn: () => boolean, ms = 3000) => { const t = Date.now(); while (!fn() && Date.now() - t < ms) await wait(25); return fn(); };
        const host = document.createElement('div');
        host.innerHTML = `
          <pm-combobox id="sc" label="Person" multiple src="/api/people?q={query}" options-path="data" value-key="id" label-key="name" description-key="team" debounce="50"></pm-combobox>
          <pm-data-table id="sd" label="Orders" src="/api/orders" rows-path="items" total-path="meta.total" page-size="10" searchable debounce="50"
            columns='[{"key":"id","label":"ID"},{"key":"customer","label":"Customer"},{"key":"amount","label":"Amount","type":"number","sortable":true}]'></pm-data-table>
          <pm-select id="ss" label="Plan" src="/api/plans" value-key="id" label-key="name" value="pro"></pm-select>
          <pm-tree id="st" label="Files" src="/api/folders/{value}/children" label-key="name" value-key="id"><pm-tree-item label="root" value="root" lazy></pm-tree-item></pm-tree>
          <pm-command id="sk" shortcut=""><pm-command-item value="new" group="Actions">New file</pm-command-item></pm-command>`;
        document.body.append(host);
        await wait(150);
        const out: Record<string, unknown> = {};
        // ---- combobox ----
        const cb = document.getElementById('sc')!;
        const input = cb.shadowRoot!.querySelector('input')!;
        const type = async (v: string) => { input.focus(); input.value = v; input.dispatchEvent(new Event('input', { bubbles: true, composed: true })); };
        const opts = () => [...cb.shadowRoot!.querySelectorAll('.pm-option .pm-option-label')].map((e) => e.textContent);
        const status = () => cb.shadowRoot!.querySelector('.pm-listbox-empty')?.textContent?.trim() ?? '';
        await type('a'); await wait(10);
        out.cbLoading = status();
        await until(() => opts().length === 4);
        out.cbFirst = opts();
        (cb.shadowRoot!.querySelectorAll<HTMLElement>('.pm-option'))[0]!.click();
        await type('grace'); await until(() => opts().length === 1 && opts()[0] === 'Grace Hopper');
        out.cbSecond = opts();
        out.cbTags = [...cb.shadowRoot!.querySelectorAll('.pm-tag')].map((t) => t.textContent!.replace('✕', '').trim());
        out.cbValues = (cb as HTMLElement & { values: string[] }).values;
        await type('fail'); await until(() => status().startsWith("Couldn't"));
        out.cbError = status();
        out.cbRetry = !!cb.shadowRoot!.querySelector('.pm-listbox-retry');
        // ---- data table ----
        const dt = document.getElementById('sd')!;
        const cells = () => [...dt.shadowRoot!.querySelectorAll('tbody tr')].map((tr) => tr.querySelector('td')?.textContent?.trim());
        await until(() => cells().length === 10 && cells()[0] === '1');
        out.dtPage1 = cells();
        out.dtRange = dt.shadowRoot!.querySelector('.count')?.textContent?.trim();
        dt.shadowRoot!.querySelector<HTMLElement>('th[data-col="amount"] .pm-sort')!.click(); await wait(10);
        dt.shadowRoot!.querySelector<HTMLElement>('th[data-col="amount"] .pm-sort')!.click();
        await until(() => cells()[0] === '23');
        out.dtSortedFirst = cells()[0];
        const search = dt.shadowRoot!.querySelector<HTMLInputElement>('.pm-dt-search input')!;
        search.value = 'globex'; search.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        await until(() => cells().length === 8);
        out.dtSearchTotal = cells();
        // ---- select ----
        const sel = document.getElementById('ss')!.shadowRoot!.querySelector('select')!;
        await until(() => sel.options.length === 2);
        out.selOptions = [...sel.options].map((o) => o.textContent);
        out.selValue = sel.value;
        // ---- tree ----
        const root = document.querySelector('#st pm-tree-item') as HTMLElement & { toggle(f?: boolean): void };
        root.toggle(true);
        await until(() => root.querySelectorAll(':scope > pm-tree-item').length === 2);
        out.tree = [...root.querySelectorAll(':scope > pm-tree-item')].map((i) => `${i.getAttribute('label') ?? (i as HTMLElement & { label: string }).label}${(i as HTMLElement & { lazy: boolean }).lazy ? '+' : ''}`);
        // ---- command palette with a loader ----
        const cmd = document.getElementById('sk') as HTMLElement & { show(): void; loader: unknown; debounce: number };
        cmd.debounce = 0;
        cmd.loader = async (q: string) => [{ id: 'doc-1', title: `Doc about ${q}`, url: '#doc-1' }];
        cmd.show(); await wait(50);
        const ci = cmd.shadowRoot!.querySelector('input')!;
        ci.value = 'new'; ci.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        const groups = () => [...cmd.shadowRoot!.querySelectorAll('.pm-listbox-group')].map((g) => g.textContent);
        await until(() => groups().includes('Results'));
        out.cmdGroups = groups();
        out.cmdItems = [...cmd.shadowRoot!.querySelectorAll('.pm-option-label')].map((e) => e.textContent);
        (cmd as HTMLElement & { hide(): void }).hide();
        host.remove();
        return out;
      });
      expect(r.cbLoading).toBe('Loading…');
      expect(r.cbFirst).toEqual(['Ada Lovelace', 'Alan Turing', 'Grace Hopper', 'Adele Goldberg']);
      expect(r.cbSecond).toEqual(['Grace Hopper']);
      expect(r.cbTags).toEqual(['Ada Lovelace']); // label kept although Ada is not in the new results
      expect(r.cbValues).toEqual(['1']);
      expect(r.cbError).toContain("Couldn't load results");
      expect(r.cbRetry).toBe(true);
      expect(r.dtPage1).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
      expect(r.dtRange).toBe('1–10 of 23');
      expect(r.dtSortedFirst).toBe('23');
      expect(r.dtSearchTotal).toEqual(['22', '19', '16', '13', '10', '7', '4', '1']); // sort kept while searching; one page
      expect(r.selOptions).toEqual(['Free', 'Pro']);
      expect(r.selValue).toBe('pro');
      expect(r.tree).toEqual(['a.ts', 'lib+']);
      expect(r.cmdGroups).toEqual(['Actions', 'Results']);
      expect(r.cmdItems).toEqual(['New file', 'Doc about new']);
      // Debounced: typing "a" then "grace" did not send a request per keystroke; sort/search went to the server.
      expect(seen.some((u) => u.startsWith('/api/orders?') && u.includes('sort=amount') && u.includes('order=desc'))).toBe(true);
      expect(seen.some((u) => u.includes('q=globex') && u.includes('page=1'))).toBe(true);
      expect(seen.filter((u) => u.startsWith('/api/folders/root/children')).length).toBe(1);
    } finally {
      await page.unroute('**/api/**');
      // The "fail" search deliberately answers 500; the browser logs that one response. Anything else still fails.
      const i = errors.findIndex((e) => e.includes('status of 500'));
      if (i >= 0) errors.splice(i, 1);
    }
  });

  test('counts: indicator, tab and nav item badges', async () => {
    const r = await page.evaluate(async () => {
      const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));
      const host = document.createElement('div');
      host.innerHTML = `
        <pm-indicator id="ci" count="3" label="{count} unread"><pm-button icon icon-start="bell" label="Notifications"></pm-button></pm-indicator>
        <pm-tabs id="ct" label="Mail"><pm-tab count="5" count-label="{count} unread">Inbox</pm-tab><pm-tab>Sent</pm-tab><pm-tab-panel>a</pm-tab-panel><pm-tab-panel>b</pm-tab-panel></pm-tabs>
        <pm-nav label="Main" id="cn"><pm-nav-item href="#i" label="Inbox" icon="inbox" count="250" count-label="{count} unread"></pm-nav-item></pm-nav>`;
      document.body.append(host);
      await wait(200);
      const ind = document.getElementById('ci') as HTMLElement & { count: number };
      const badge = () => ind.shadowRoot!.querySelector<HTMLElement>('.pm-indicator-badge')!;
      const btn = ind.querySelector('pm-button')!.shadowRoot!.querySelector('button')!;
      const out: Record<string, unknown> = { ind: badge().textContent, indHidden: badge().hidden, desc: btn.getAttribute('aria-description') };
      const rb = badge().getBoundingClientRect(), rh = btn.getBoundingClientRect();
      out.corner = rb.right > rh.right - 4 && rb.top < rh.top + 4; // sits on the top-end corner
      ind.count = 120; await wait(50);
      out.capped = badge().textContent;
      ind.count = 0; await wait(50);
      out.zeroHidden = badge().hidden;
      out.zeroDesc = btn.getAttribute('aria-description');
      const tab = document.querySelector('#ct pm-tab')!;
      out.tab = tab.querySelector('.pm-tab-count')?.textContent;
      out.tabDesc = tab.getAttribute('aria-description');
      tab.setAttribute('count', '0'); await wait(50);
      out.tabZero = tab.querySelector('.pm-tab-count');
      const item = document.querySelector('#cn pm-nav-item')!;
      out.nav = item.shadowRoot!.querySelector('.pm-nav-count')?.textContent;
      out.navName = item.shadowRoot!.querySelector('a')!.textContent!.replace(/\s+/g, ' ').trim();
      host.remove();
      return out;
    });
    expect(r).toEqual({ ind: '3', indHidden: false, desc: '3 unread', corner: true, capped: '99+', zeroHidden: true, zeroDesc: null,
      tab: '5', tabDesc: '5 unread', tabZero: null, nav: '99+', navName: 'Inbox, 99+ unread 99+' });
  });

  test('mobile gestures: list swipe actions and pull to refresh', async () => {
    const r = await page.evaluate(async () => {
      const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));
      const host = document.createElement('div');
      host.innerHTML = `
        <pm-list id="sw" label="Inbox" style="inline-size: 360px">
          <pm-list-item id="sw1" heading="One" interactive><pm-button slot="swipe-end" tone="danger">Delete</pm-button><pm-button slot="swipe-start">Archive</pm-button></pm-list-item>
          <pm-list-item id="sw2" heading="Two" interactive><pm-button slot="swipe-end" tone="danger">Delete</pm-button></pm-list-item>
        </pm-list>
        <pm-pull-refresh id="pr" style="block-size: 120px"><div style="block-size: 400px">feed</div></pm-pull-refresh>
        <pm-button id="prb" commandfor="pr" command="--refresh">Refresh</pm-button>`;
      document.body.append(host);
      await wait(200);
      const out: Record<string, unknown> = {};
      const item = document.getElementById('sw1') as HTMLElement & { open: string | null; close(): void };
      const sw = item.shadowRoot!.querySelector<HTMLElement>('.pm-list-swipe')!;
      const row = item.shadowRoot!.querySelector<HTMLElement>('.pm-list-item')!;
      const selects: unknown[] = [];
      item.addEventListener('pm-select', (e) => selects.push(e));
      const swipes: unknown[] = [];
      item.addEventListener('pm-swipe', (e) => swipes.push((e as CustomEvent).detail.side));
      const r0 = row.getBoundingClientRect();
      const pe = (type: string, x: number) => sw.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: 7, isPrimary: true, clientX: x, clientY: r0.top + 10, bubbles: true, composed: true }));
      pe('pointerdown', r0.left + 300);
      for (let x = 300; x >= 100; x -= 20) { pe('pointermove', r0.left + x); await wait(5); }
      pe('pointerup', r0.left + 100);
      row.querySelector('button')!.click(); // the click after a swipe must not activate the row
      await wait(300);
      out.open = item.open;
      out.moved = Math.round(row.getBoundingClientRect().left - r0.left) < -20;
      out.noSelect = selects.length;
      // Tapping the open row closes it rather than activating it.
      row.querySelector('button')!.click(); await wait(50);
      out.afterTap = item.open ?? null;
      out.stillNoSelect = selects.length;
      // Keyboard: focusing an action opens that side.
      item.querySelector<HTMLElement>('[slot="swipe-start"]')!.focus(); await wait(50);
      out.focusOpen = item.open;
      // Opening another row closes this one.
      (document.getElementById('sw2') as HTMLElement & { open: string }).open = 'end'; await wait(50);
      out.oneOpen = item.open ?? null;
      out.swipes = swipes;
      // ---- pull to refresh ----
      const pr = document.getElementById('pr') as HTMLElement & { refreshing: boolean };
      let resolve!: () => void;
      let fired = 0;
      pr.addEventListener('pm-refresh', (e) => { fired++; (e as CustomEvent).detail.waitUntil(new Promise<void>((res) => { resolve = res; })); });
      const rect = pr.getBoundingClientRect();
      const touch = (y: number) => new Touch({ identifier: 1, target: pr, clientX: rect.left + 50, clientY: y });
      pr.dispatchEvent(new TouchEvent('touchstart', { touches: [touch(rect.top + 10)], bubbles: true, cancelable: true }));
      let prevented = false;
      for (let y = 10; y <= 250; y += 20) {
        const ev = new TouchEvent('touchmove', { touches: [touch(rect.top + y)], bubbles: true, cancelable: true });
        pr.dispatchEvent(ev); prevented ||= ev.defaultPrevented; await wait(5);
      }
      pr.dispatchEvent(new TouchEvent('touchend', { touches: [], bubbles: true, cancelable: true }));
      await wait(50);
      out.pull = { fired, refreshing: pr.refreshing, prevented, status: pr.shadowRoot!.querySelector('[role="status"]')!.textContent };
      resolve(); await wait(50);
      out.done = pr.refreshing;
      // Scrolled down: pulling does nothing.
      pr.scrollTop = 100;
      pr.dispatchEvent(new TouchEvent('touchstart', { touches: [touch(rect.top + 10)], bubbles: true }));
      pr.dispatchEvent(new TouchEvent('touchmove', { touches: [touch(rect.top + 200)], bubbles: true, cancelable: true }));
      pr.dispatchEvent(new TouchEvent('touchend', { touches: [], bubbles: true }));
      await wait(20);
      out.scrolledFired = fired;
      // Invoker button for mouse and keyboard users.
      document.getElementById('prb')!.shadowRoot!.querySelector('button')!.click(); await wait(20);
      out.invoker = { fired, refreshing: pr.refreshing };
      host.remove();
      return out;
    });
    expect(r).toEqual({
      open: 'end', moved: true, noSelect: 0, afterTap: null, stillNoSelect: 0, focusOpen: 'start', oneOpen: null, swipes: ['end', null, 'start', null],
      pull: { fired: 1, refreshing: true, prevented: true, status: 'Refreshing…' }, done: false, scrolledFired: 1, invoker: { fired: 2, refreshing: true },
    });
  });

  test('fields: hint, error and required on rating, segmented, toggle group, range slider and file upload', async () => {
    const r = await page.evaluate(async () => {
      const host = document.createElement('form');
      host.innerHTML = `
        <pm-rating id="fr" name="r" label="Rate" required hint="Pick a score"></pm-rating>
        <pm-segmented id="fs" name="s" label="View" error="Not available"><pm-segment value="a">A</pm-segment><pm-segment value="b">B</pm-segment></pm-segmented>
        <pm-toggle-group id="ft" name="t" label="Fmt" required hint="Choose one"><pm-toggle value="b">B</pm-toggle><pm-toggle value="i">I</pm-toggle></pm-toggle-group>
        <pm-range-slider id="fg" name="g" label="Price" error="Too wide" size="sm"></pm-range-slider>
        <pm-file-upload id="ff" name="f" label="Doc" error="Rejected by server"></pm-file-upload>`;
      document.body.append(host);
      await new Promise((res) => setTimeout(res, 200));
      const sr = (id: string) => document.getElementById(id)!.shadowRoot!;
      const msg = (id: string) => { const e = sr(id).querySelector<HTMLElement>('.pm-error:not([hidden])[role="alert"]'); return e?.textContent?.trim() ?? ''; };
      const before = { rating: msg('fr'), toggle: msg('ft'), seg: msg('fs'), range: msg('fg'), file: msg('ff') };
      const hintLinked = (sr('fr').querySelector('[role="radiogroup"]')!.getAttribute('aria-describedby') ?? '').split(' ')
        .every((id) => !!sr('fr').getElementById(id));
      const valid1 = host.checkValidity(); // fires invalid on each invalid control
      await new Promise((res) => setTimeout(res, 100));
      const after = { rating: msg('fr'), toggle: msg('ft') };
      // Fix everything: pick a rating and a toggle, clear the custom errors.
      (sr('fr').querySelectorAll<HTMLButtonElement>('button')[3]!).click();
      (document.querySelector('#ft pm-toggle') as HTMLElement).click();
      for (const id of ['fs', 'fg', 'ff']) document.getElementById(id)!.removeAttribute('error');
      await new Promise((res) => setTimeout(res, 150));
      const valid2 = host.checkValidity();
      const fixed = { rating: msg('fr'), toggle: msg('ft'), seg: msg('fs') };
      host.reset();
      await new Promise((res) => setTimeout(res, 100));
      const afterReset = msg('fr');
      const thumb = getComputedStyle(sr('fg').querySelector('.pm-range')!).getPropertyValue('--_thumb').trim();
      host.remove();
      return { before, hintLinked, valid1, after, valid2, fixed, afterReset, thumb };
    });
    // Custom errors show at once; required messages wait for a submit attempt.
    expect(r.before).toEqual({ rating: '', toggle: '', seg: 'Not available', range: 'Too wide', file: 'Rejected by server' });
    expect(r.hintLinked).toBe(true);
    expect(r.valid1).toBe(false);
    expect(r.after.rating).toBe('Please choose a rating.');
    expect(r.after.toggle).toBe('Please choose an option.');
    expect(r.valid2).toBe(true);
    expect(r.fixed).toEqual({ rating: '', toggle: '', seg: '' });
    expect(r.afterReset).toBe('');
    expect(r.thumb).toBe('1rem');
  });

  test('disabled: copy button, accordion item and pagination block interaction', async () => {
    const r = await page.evaluate(async () => {
      const host = document.createElement('div');
      host.innerHTML = `<pm-copy-button id="dc" value="x" disabled></pm-copy-button>
        <pm-accordion><pm-accordion-item id="da" heading="Locked" disabled>Body</pm-accordion-item></pm-accordion>
        <pm-pagination id="xpg" total="100" page="2" disabled size="lg"></pm-pagination>`;
      document.body.append(host);
      await new Promise((res) => setTimeout(res, 150));
      const sr = (id: string) => document.getElementById(id)!.shadowRoot!;
      const copyDisabled = sr('dc').querySelector('button')!.disabled;
      sr('da').querySelector('summary')!.click();
      await new Promise((res) => setTimeout(res, 50));
      const accOpen = (document.getElementById('da') as HTMLElement & { open: boolean }).open;
      const pages = [...sr('xpg').querySelectorAll<HTMLButtonElement>('button.pm-page')];
      pages[3]?.click();
      const out = { copyDisabled, accOpen, allPagesDisabled: pages.length > 0 && pages.every((b) => b.disabled),
        page: (document.getElementById('xpg') as HTMLElement & { page: number }).page,
        pageHeight: Math.round(pages[0]!.getBoundingClientRect().height) };
      host.remove();
      return out;
    });
    expect(r.copyDisabled).toBe(true);
    expect(r.accOpen).toBe(false);
    expect(r.allPagesDisabled).toBe(true);
    expect(r.page).toBe(2);
    expect(r.pageHeight).toBeGreaterThanOrEqual(36);
  });

  test('stat: the arrow follows the direction; inverse flips only the colour', async () => {
    const r = await page.evaluate(async () => {
      const host = document.createElement('div');
      host.innerHTML = `<pm-stat id="s1" label="Revenue" value="1" delta="+5%"></pm-stat>
        <pm-stat id="s2" label="Churn" value="2%" delta="+0.4%" inverse></pm-stat>
        <pm-stat id="s3" label="Cost" value="3" delta="-2%" inverse></pm-stat>`;
      document.body.append(host);
      await new Promise((res) => setTimeout(res, 150));
      const d = (id: string) => {
        const el = document.getElementById(id)!.shadowRoot!.querySelector('.pm-stat-delta')!;
        return { trend: el.getAttribute('data-trend'), arrow: getComputedStyle(el, '::before').content, color: getComputedStyle(el).color };
      };
      const out = { up: d('s1'), badUp: d('s2'), goodDown: d('s3') };
      host.remove();
      return out;
    });
    expect([r.up.trend, r.badUp.trend, r.goodDown.trend]).toEqual(['up', 'up', 'down']);
    expect(r.badUp.arrow).toContain('↑');
    expect(r.goodDown.arrow).toContain('↓');
    expect(r.goodDown.color).toBe(r.up.color);
    expect(r.badUp.color).not.toBe(r.up.color);
  });

  test('icons by name: icon-start / icon-end / icon render, slots override them, icons stay decorative', async () => {
    const r = await page.evaluate(async () => {
      const host = document.createElement('div');
      host.innerHTML = `
        <pm-button id="ib" icon-start="star" icon-end="star">Save</pm-button>
        <pm-button id="io" icon icon-start="star" label="Favourite"></pm-button>
        <pm-button id="is" icon-start="star"><b slot="start">S</b>Slot wins</pm-button>
        <pm-input id="ii" label="Find" icon-start="star"></pm-input>
        <pm-tag id="it" icon-start="star">Tag</pm-tag>
        <pm-list><pm-list-item id="il" heading="Row" icon-start="star" icon-end="star"></pm-list-item></pm-list>
        <pm-alert id="ia" heading="Hi" icon="star">Body</pm-alert>
        <pm-empty-state id="ie" heading="Empty" icon="star"></pm-empty-state>
        <pm-stat id="ist" label="Revenue" value="1" icon="star"></pm-stat>
        <pm-steps current="0" label="S"><pm-step id="isp" label="One" icon="star"></pm-step></pm-steps>
        <pm-timeline><pm-timeline-item id="itl" heading="Done" icon="star"></pm-timeline-item></pm-timeline>
        <pm-tree label="T"><pm-tree-item id="itr" label="Leaf" icon="star"></pm-tree-item></pm-tree>
        <pm-nav label="N"><pm-nav-item id="inv" href="#x" label="Home" icon="star"></pm-nav-item></pm-nav>`;
      document.body.append(host);
      await new Promise((res) => setTimeout(res, 300));
      const icons = (id: string) => [...document.getElementById(id)!.shadowRoot!.querySelectorAll('pm-icon')]
        .filter((i) => !!i.shadowRoot?.querySelector('svg') && i.getBoundingClientRect().width > 0);
      const ids = ['ib', 'io', 'ii', 'it', 'il', 'ia', 'ie', 'ist', 'isp', 'itl', 'itr', 'inv'];
      const out = {
        counts: Object.fromEntries(ids.map((id) => [id, icons(id).length])),
        slotWins: icons('is').length,
        onlyName: document.querySelector('#io')!.shadowRoot!.querySelector('.pm-button')!.getAttribute('aria-label'),
        decorative: icons('ib').every((i) => i.shadowRoot!.querySelector('.pm-icon')!.getAttribute('aria-hidden') === 'true'),
      };
      host.remove();
      return out;
    });
    expect(r.counts).toEqual({ ib: 2, io: 1, ii: 1, it: 1, il: 2, ia: 1, ie: 1, ist: 1, isp: 1, itl: 1, itr: 1, inv: 1 });
    expect(r.slotWins).toBe(0);
    expect(r.onlyName).toBe('Favourite');
    expect(r.decorative).toBe(true);
  });

  test('tree checkbox: cascade down, mixed parents, lazy load', async () => {
    const t = page.locator('#ctree');
    await listen('ctree', 'pm-check');
    await t.locator('pm-tree-item[value="inv.view"]').click();
    expect(await got('pm-check')).toMatchObject({ values: ['inv.view'] });
    expect(await t.locator('pm-tree-item[label="Billing"]').getAttribute('aria-checked')).toBe('mixed');
    await t.locator('pm-tree-item[label="Billing"]').focus();
    await page.keyboard.press('Space');
    expect(await prop('ctree', 'values')).toEqual(['inv.view', 'inv.pay']);
    expect(await t.locator('pm-tree-item[label="Billing"]').getAttribute('aria-checked')).toBe('true');
    await listen('ctree', 'pm-load');
    await t.locator('pm-tree-item[value="reports"]').focus();
    await page.keyboard.press('ArrowRight');
    expect(await got('pm-load')).toMatchObject({ value: 'reports' });
    expect(await t.locator('pm-tree-item[value="reports"]').getAttribute('aria-busy')).toBe('true');
    await page.evaluate(() => { const it = document.querySelector('#ctree pm-tree-item[value="reports"]')!; it.innerHTML = '<pm-tree-item label="Sales" value="rep.sales"></pm-tree-item>'; });
    await page.waitForTimeout(50);
    expect(await t.locator('pm-tree-item[value="reports"]').getAttribute('aria-busy')).toBeNull();
    await page.evaluate(() => { (document.getElementById('ctree') as unknown as { filter: string }).filter = 'pay'; });
    await page.waitForTimeout(50);
    expect(await t.locator('pm-tree-item:not([hidden])').evaluateAll((els) => els.map((e) => e.getAttribute('label')))).toEqual(['Billing', 'Pay invoices']);
    expect(await t.locator('pm-tree-item[value="inv.pay"] mark').textContent()).toBe('Pay');
    await page.evaluate(() => { (document.getElementById('ctree') as unknown as { filter: string }).filter = ''; });
  });

  test('select placeholder + optgroups; slider marks; textarea counter; avatar status', async () => {
    const valid = () => page.evaluate(() => (document.getElementById('f2') as HTMLFormElement).checkValidity());
    expect(await valid()).toBe(false);
    expect(await page.locator('#sel2 select optgroup').evaluateAll((g) => g.map((x) => (x as HTMLOptGroupElement).label))).toEqual(['Monthly', 'Yearly']);
    await page.locator('#sel2 select').selectOption('y-pro');
    expect(await valid()).toBe(true);
    expect(await page.locator('#sl2 input').getAttribute('aria-valuetext')).toBe('M');
    await page.locator('#sl2 .mark', { hasText: 'XL' }).click();
    expect(await prop('sl2', 'value')).toBe('4');
    await page.locator('#ta2 textarea').fill('hello');
    expect(await page.locator('#ta2 .pm-input-counter').textContent()).toBe('5 / 10');
    expect(await page.locator('#av2 [role="img"]').getAttribute('aria-label')).toBe('Ada Lovelace (online)');
  });

  test('file upload: per-file progress and status', async () => {
    const r = await page.evaluate(async () => {
      const fu = document.getElementById('fu') as unknown as { files: File[]; setProgress(f: File, p: number): void; setStatus(f: File, s: string, m?: string): void; updateComplete: Promise<unknown>; shadowRoot: ShadowRoot; addFiles(f: File[]): File[] };
      fu.files = [];
      const [f] = fu.addFiles([new File(['x'], 'a.pdf', { type: 'application/pdf' })]);
      fu.setProgress(f!, 40);
      await fu.updateComplete;
      const bar = fu.shadowRoot.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow');
      fu.setStatus(f!, 'error', 'Server said no');
      await fu.updateComplete;
      const err = fu.shadowRoot.querySelector('.pm-file-error')?.textContent;
      fu.files = [];
      return { bar, err };
    });
    expect(r).toEqual({ bar: '40', err: 'Server said no' });
  });

  test('display components render', async () => {
    await listen('tag', 'pm-remove');
    await page.locator('#tag button').click();
    expect(await got('pm-remove')).toBeTruthy();
    expect(await page.locator('#ag').evaluate((e) => e.shadowRoot!.textContent)).toContain('+2');
    expect(await page.locator('#ic svg').count()).toBe(1);
    expect(await page.locator('#ic').locator('svg').getAttribute('aria-hidden')).toBeNull();
    expect(await page.locator('pm-progress[variant="circular"] [role="progressbar"]').getAttribute('aria-valuenow')).toBe('40');
  });

  test('command palette: Ctrl+K opens, fuzzy filters, Enter selects, focus returns', async () => {
    await page.locator('#seg pm-segment[value="list"]').focus();
    await page.keyboard.press('Control+k');
    await page.waitForTimeout(150);
    expect(await prop('cmd', 'open')).toBe(true);
    await page.keyboard.type('share');
    expect(await page.locator('#cmd [role="option"]').evaluateAll((els) => els.map((e) => e.textContent!.trim()))).toEqual(['Invite people']);
    await listen('cmd', 'pm-select');
    await page.keyboard.press('Enter');
    expect(await got('pm-select')).toMatchObject({ value: 'invite' });
    await page.waitForTimeout(400);
    expect(await prop('cmd', 'open')).toBe(false);
    expect(await page.evaluate(() => document.activeElement?.getAttribute('value'))).toBe('list');
  });

  test('calendar: title drills into month and year views; picking returns to days', async () => {
    const cal = page.locator('#cal');
    await cal.locator('.pm-calendar-title').click();
    expect(await prop('cal', 'view')).toBe('months');
    expect(await cal.locator('.pm-calendar-cell').count()).toBe(12);
    await cal.locator('.pm-calendar-title').click();
    expect(await prop('cal', 'view')).toBe('years');
    await cal.locator('.pm-calendar-cell', { hasText: '2028' }).click();
    expect(await prop('cal', 'view')).toBe('months');
    await cal.locator('.pm-calendar-cell', { hasText: 'Jun' }).click();
    expect(await prop('cal', 'view')).toBe('days');
    expect((await cal.locator('.pm-calendar-title').textContent())!.trim()).toBe('June 2028');
    // Keyboard: Escape backs out of the month view.
    await cal.locator('.pm-calendar-title').click();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Escape');
    expect(await prop('cal', 'view')).toBe('days');
    expect((await cal.locator('.pm-calendar-title').textContent())!.trim()).toBe('June 2028');
  });

  test('date picker: two months, presets and relative tokens', async () => {
    const resolve = (t: string) => page.evaluate((x) => (customElements.get('pm-date-picker') as unknown as { resolveDate(a: string, b: string): string }).resolveDate(x, '2026-03-10'), t);
    expect(await resolve('-6d')).toBe('2026-03-04');
    expect(await resolve('month-end')).toBe('2026-03-31');
    expect(await resolve('-1m')).toBe('2026-02-10');
    expect(await resolve('year-start')).toBe('2026-01-01');
    await page.locator('#dpr [part="trigger"]').click();
    await page.waitForTimeout(100);
    expect(await page.locator('#dpr pm-calendar .pm-calendar-grid').count()).toBe(2);
    await page.locator('#dpr .presets button', { hasText: 'This month' }).click();
    const v = await prop<string>('dpr', 'value');
    expect(v).toMatch(/^\d{4}-\d{2}-01\/\d{4}-\d{2}-\d{2}$/);
    expect((await formData()).period).toEqual([v]);
  });

  test('color picker: typed hex, area keys, swatches, form value', async () => {
    const input = page.locator('#cp input.pm-input');
    await input.fill('#0EA5E9');
    await input.press('Tab');
    expect(await prop('cp', 'value')).toBe('#0ea5e9');
    await page.locator('#cp [part="trigger"]').click();
    await page.waitForTimeout(100);
    const thumb = page.locator('#cp .pm-color-area-thumb');
    expect(await page.evaluate(() => document.getElementById('cp')!.shadowRoot!.activeElement?.className)).toBe('pm-color-area-thumb');
    await listen('cp', 'pm-change');
    await page.keyboard.press('Shift+ArrowDown');
    expect(await got('pm-change')).toBeTruthy();
    expect(await prop('cp', 'value')).not.toBe('#0ea5e9');
    expect(await thumb.getAttribute('aria-valuetext')).toContain('brightness');
    await page.locator('#cp .pm-color-swatch[aria-label="#22c55e"]').click();
    expect(await prop('cp', 'value')).toBe('#22c55e');
    await page.keyboard.press('Escape');
    expect((await formData()).color).toEqual(['#22c55e']);
  });

  test('time picker: typed 12 h time, column pick, 24 h display for en-GB', async () => {
    const input = page.locator('#tp input');
    await input.fill('2:30 pm');
    await input.press('Tab');
    expect(await prop('tp', 'value')).toBe('14:30');
    expect(await input.inputValue()).toBe('14:30');
    await page.locator('#tp [part="trigger"]').click();
    await page.waitForTimeout(100);
    expect(await page.locator('#tp .pm-time-col').count()).toBe(2);
    await page.locator('#tp .pm-time-col[aria-label="Minutes"] [role="option"]', { hasText: '45' }).click();
    expect(await prop('tp', 'value')).toBe('14:45');
    await page.keyboard.press('Escape');
    expect((await formData()).start).toEqual(['14:45']);
    await input.fill('25:00');
    await input.press('Tab');
    expect(await page.evaluate(() => (document.getElementById('tp') as unknown as { checkValidity(): boolean }).checkValidity())).toBe(false);
    await input.fill('09:00');
    await input.press('Tab');
  });

  test('range slider: thumbs move by keys, never cross, submit both values', async () => {
    const [lo, hi] = [page.locator('#rs input').first(), page.locator('#rs input').last()];
    await lo.focus();
    await page.keyboard.press('ArrowRight');
    expect(await prop('rs', 'value')).toBe('30,80');
    await hi.focus();
    await page.keyboard.press('Home');
    expect(await prop('rs', 'value')).toBe('30,30');
    expect((await formData()).price).toEqual(['30', '30']);
    expect(await lo.getAttribute('aria-label')).toBe('Minimum price');
  });

  test('toggle group: multiple pressed, roving focus skips disabled, form values', async () => {
    await page.locator('#tg pm-toggle[value="bold"]').click();
    await page.locator('#tg pm-toggle[value="strike"]').click();
    expect(await prop('tg', 'value')).toBe('bold,strike');
    expect(await page.locator('#tg pm-toggle[value="bold"]').getAttribute('aria-pressed')).toBe('true');
    expect((await formData()).fmt).toEqual(['bold', 'strike']);
    await page.locator('#tg pm-toggle[value="italic"]').focus();
    await page.keyboard.press('ArrowRight');
    expect(await page.evaluate(() => document.activeElement?.getAttribute('value'))).toBe('strike');
    await page.keyboard.press('Space');
    expect(await prop('tg', 'value')).toBe('bold');
  });

  test('splitter: separator keys resize within limits', async () => {
    const bar = page.locator('#spl [role="separator"]');
    await bar.focus();
    await page.keyboard.press('ArrowRight');
    expect(await prop('spl', 'position')).toBe(41);
    await page.keyboard.press('End');
    expect(await bar.getAttribute('aria-valuenow')).toBe('90');
    await page.keyboard.press('Enter');
    expect(await prop('spl', 'position')).toBe(10);
  });

  test('toolbar: one tab stop, arrows skip disabled', async () => {
    expect(await page.locator('#tb button[tabindex="0"]').count()).toBe(1);
    await page.locator('#tb button', { hasText: 'One' }).focus();
    await page.keyboard.press('ArrowRight');
    expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Two');
    await page.keyboard.press('End');
    expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Three');
    expect(await page.locator('#tb button[tabindex="0"]').textContent()).toBe('Three');
  });

  test('context menu: Shift+F10 and right-click open the menu; Escape closes', async () => {
    await page.locator('#ctx-area').focus();
    await page.keyboard.press('Shift+F10');
    await page.waitForTimeout(80);
    expect(await page.locator('#ctx-menu').evaluate((m) => m.matches(':popover-open'))).toBe(true);
    expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Open');
    await page.keyboard.press('Escape');
    expect(await page.locator('#ctx-menu').evaluate((m) => m.matches(':popover-open'))).toBe(false);
    await page.locator('#ctx-area').click({ button: 'right' });
    await page.waitForTimeout(80);
    expect(await page.locator('#ctx-menu').evaluate((m) => m.matches(':popover-open'))).toBe(true);
    await page.keyboard.press('Escape');
  });

  test('nav: current item, parent opens automatically and toggles', async () => {
    expect(await page.locator('#nav pm-nav-item[current] a').getAttribute('aria-current')).toBe('page');
    const parent = page.locator('#nav-proj button.pm-nav-link');
    expect(await parent.getAttribute('aria-expanded')).toBe('true');
    await parent.click();
    expect(await parent.getAttribute('aria-expanded')).toBe('false');
    await parent.click();
    expect(await page.evaluate(() => (document.getElementById('nav') as unknown as { syncCurrent(p: string): void }).syncCurrent('/x'))).toBeUndefined();
  });

  test('list: interactive rows select; sortable reorders by keyboard', async () => {
    await listen('li1', 'pm-select');
    await page.locator('#li1 button').click();
    expect(await got('pm-select')).toMatchObject({ value: 'ada' });
    await listen('sort', 'pm-reorder');
    await page.locator('#sort > div').first().focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Space');
    expect(await got('pm-reorder')).toMatchObject({ order: ['b', 'c', 'a'], from: 0, to: 2 });
    expect(await prop('sort', 'value')).toEqual(['b', 'c', 'a']);
  });

  test('relative time renders a <time> with a full-date title', async () => {
    const t = page.locator('#rt time');
    expect(await t.getAttribute('datetime')).toBe('2020-01-01T00:00:00Z');
    expect(await t.textContent()).toMatch(/years? ago/);
  });

  test('accessibility: no axe violations on the fixture', async () => {
    await page.addScriptTag({ content: readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8') });
    const res = await page.evaluate(async () => (window as unknown as { axe: { run(o?: unknown): Promise<{ violations: { id: string; impact: string; nodes: { target: unknown[] }[] }[] }> } })
      .axe.run({ resultTypes: ['violations'] }));
    // An expanded tree branch's content includes its children's labels; its own name (the visible label) is correct per
    // the WAI-ARIA tree pattern, so the experimental label/content rule is not applied to tree items.
    const relevant = res.violations
      .map((x) => ({ ...x, nodes: x.id === 'label-content-name-mismatch' ? x.nodes.filter((n) => !JSON.stringify(n.target).includes('pm-tree-item')) : x.nodes }))
      .filter((x) => x.nodes.length);
    const v = relevant.map((x) => `${x.id} (${x.impact}): ${x.nodes.map((n) => JSON.stringify(n.target)).join(' | ')}`);
    expect(v).toEqual([]);
  });

  test('no console or page errors', () => {
    expect(errors).toEqual([]);
  });
});
