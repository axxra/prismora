/**
 * Fields and buttons that open a list, in a real browser: a combobox and the answers of its server, how much room a
 * list, a chosen text and a tag take, what is left of a list that closes, what is seen in forced colours, the button
 * that gets the focus back from a menu, and the size, the arrow and the empty choice of a select. What the options
 * decide is choices.test.ts. Runs in Chrome, Firefox and WebKit.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { fr } from '../packages/elements/src/utils/fr';
import type { provideMessages } from '../packages/elements/src/utils/locale';
import { distance, openLooks, picture } from './looks';
import { BROWSER, launch, serve, until, updated } from './serve';

// In the page: the library, and the server of a combobox: what it was asked, its answer when the test gives one, and what the form heard.
declare const Prismora: { provideMessages: typeof provideMessages };
declare const backend: { asked: string[]; heard: string[]; answer(labels: string[]): void };
declare global { interface Window { /** The values of a colour picker that the page heard of. */ pmHeard?: string[] } }

setDefaultTimeout(30_000);
let browser: Browser;
let server: ReturnType<typeof serve>;

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

/** A page of its own with some markup in it, closed after `use`. */
async function on(html: string, use: (page: Page) => Promise<void>, options: Parameters<typeof openLooks>[3] = {}): Promise<void> {
  const { page, errors } = await openLooks(browser, server.port, html, options);
  page.setDefaultTimeout(5000);
  try {
    await use(page);
    expect(errors).toEqual([]);
  } finally { await page.context().close(); }
}

describe('pm-combobox and its server', () => {
  /** A combobox in a form whose server answers when the test says so. Ids are not labels: `id-Berlin` is Berlin. */
  const served = (attrs: string, use: (tools: { page: Page; type(text: string): Promise<void>; answer(...labels: string[]): Promise<void>; state(): Promise<{ rows: string[]; value: string; open: boolean }>; did(): Promise<{ asked: string[]; heard: string[] }> }) => Promise<void>) =>
    on(`<form><pm-combobox label="City" debounce="0" ${attrs}></pm-combobox></form>`, async (page) => {
      const box = page.locator('pm-combobox');
      await box.evaluate((el) => {
        Object.assign(window, { backend: { asked: [], heard: [] } });
        Object.assign(el, { loader: (query: string) => new Promise((done) => { backend.asked.push(query); backend.answer = (labels) => done(labels.map((label) => ({ value: `id-${label}`, label }))); }) });
        for (const type of ['pm-create', 'pm-change']) el.addEventListener(type, (e) => { if (e instanceof CustomEvent) backend.heard.push(`${type} ${e.detail.value}`); });
        el.closest('form')?.addEventListener('submit', (e) => { e.preventDefault(); backend.heard.push('submit'); });
      });
      await box.locator('input').click();
      await use({
        page,
        type: async (text) => { await page.keyboard.type(text); await updated(box); },
        answer: async (...labels) => { await page.evaluate((labels) => backend.answer(labels), labels); await updated(box); },
        state: () => box.evaluate((el) => ({
          rows: [...(el.shadowRoot?.querySelectorAll('[role="option"]') ?? [])].map((row) => `${row.hasAttribute('data-active') ? '>' : ''}${row.querySelector('.pm-option-label')?.textContent}`),
          value: String(Reflect.get(el, 'value')), open: el.shadowRoot?.querySelector('input')?.ariaExpanded === 'true',
        })),
        did: () => page.evaluate(() => ({ asked: backend.asked, heard: backend.heard })),
      });
    });

  test('opened again it offers the whole list, not what the last search found', () => served('min-chars="0"', async ({ page, answer, state, did }) => {
    const input = page.locator('pm-combobox input');
    await answer('Berlin', 'Oslo', 'Rome');
    await input.fill('ro');
    await answer('Rome');
    await page.keyboard.press('Enter');
    expect(await state()).toMatchObject({ value: 'id-Rome', open: false });
    await input.click();
    await answer('Berlin', 'Oslo', 'Rome');
    // On the choice, as a list that is all there from the start.
    expect(await state()).toMatchObject({ rows: ['Berlin', 'Oslo', '>Rome'], open: true });
    // Also after a search that was given up.
    await input.fill('os');
    await answer('Oslo');
    await page.keyboard.press('Escape');
    await page.keyboard.press('ArrowDown');
    await answer('Berlin', 'Oslo', 'Rome');
    expect((await state()).rows).toEqual(['Berlin', 'Oslo', '>Rome']);
    // The whole list is there: nothing to ask for.
    await page.keyboard.press('Escape');
    await page.keyboard.press('ArrowDown');
    expect((await did()).asked).toEqual(['', 'ro', '', 'os', '']);
  }));

  test('`multiple`: after a choice the list is the whole one again, with the highlight on what was chosen', () => served('min-chars="0" multiple', async ({ page, answer, state }) => {
    await page.locator('pm-combobox input').fill('ro');
    await answer('Rome');
    await page.keyboard.press('Enter');
    await answer('Berlin', 'Oslo', 'Rome');
    expect(await state()).toEqual({ rows: ['Berlin', 'Oslo', '>Rome'], value: 'id-Rome', open: true });
  }));

  test('Enter before the answer waits for it, and takes what was typed: never the first row of an older list', () => served('', async ({ page, type, answer, state, did }) => {
    await type('b');
    await answer('Berlin', 'Bergen');
    await type('ern');
    await page.keyboard.press('Enter');
    expect(await state()).toMatchObject({ value: '', open: true });
    await answer('Bern Airport', 'Bern');
    expect(await state()).toMatchObject({ value: 'id-Bern', open: false });
    expect((await did()).heard).toEqual(['pm-change id-Bern']);
    // Nobody has seen what else was found.
    await page.locator('pm-combobox input').fill('bergen');
    await page.keyboard.press('Enter');
    await answer('Bergen op Zoom');
    expect(await state()).toMatchObject({ rows: ['>Bergen op Zoom'], value: 'id-Bern', open: true });
    // A row that a person goes to is one they see.
    await type(' a');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    expect(await state()).toMatchObject({ value: 'id-Bergen op Zoom', open: false });
    expect((await did()).heard).toEqual(['pm-change id-Bern', 'pm-change id-Bergen op Zoom']);
  }));

  test('`creatable`: a text is new when the answer does not have it', () => served('creatable', async ({ page, type, answer, state, did }) => {
    await type('Berlin');
    expect((await state()).rows).toEqual([]);
    await page.keyboard.press('Enter');
    await answer('Berlin');
    expect(await state()).toMatchObject({ value: 'id-Berlin', open: false });
    expect((await did()).heard).toEqual(['pm-change id-Berlin']);
    await page.locator('pm-combobox input').fill('Berl');
    await page.keyboard.press('Enter');
    await answer('Berlin');
    expect(await state()).toMatchObject({ value: 'Berl', open: false });
    expect((await did()).heard).toEqual(['pm-change id-Berlin', 'pm-create Berl', 'pm-change Berl']);
    // More text after Enter: it was not the end.
    await page.locator('pm-combobox input').fill('Bo');
    await page.keyboard.press('Enter');
    await type('nn');
    await answer('Bonn');
    expect(await state()).toMatchObject({ rows: ['>Bonn'], value: 'Berl', open: true });
  }));

  test('the highlight stays on the option a person went to, and is on the first one otherwise', () => served('', async ({ page, type, answer, state }) => {
    await type('a');
    await answer('Aachen', 'Aarau', 'Aarhus');
    await type('a');
    await answer('Aalborg', 'Aachen', 'Aarhus');
    expect((await state()).rows).toEqual(['>Aalborg', 'Aachen', 'Aarhus']);
    await type('r');
    await page.keyboard.press('ArrowUp');
    expect((await state()).rows).toEqual(['Aalborg', 'Aachen', '>Aarhus']);
    await answer('Aarau', 'Aarhus', 'Aars');
    expect((await state()).rows).toEqual(['Aarau', '>Aarhus', 'Aars']);
    // An app that searches itself gives a list as well.
    await page.locator('pm-combobox').evaluate((el) => { Object.assign(el, { options: ['Aars', 'Aarhus'].map((label) => ({ value: `id-${label}`, label })) }); });
    await updated(page.locator('pm-combobox'));
    expect((await state()).rows).toEqual(['Aars', '>Aarhus']);
  }));

  test('Enter and on to the next field: the choice follows with the answer. A text that the list has already is taken at once', () => served('', async ({ page, type, answer, state, did }) => {
    const input = page.locator('pm-combobox input');
    await type('bergen');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    expect(await state()).toMatchObject({ value: '', open: false });
    await answer('Bergen', 'Bergen op Zoom');
    expect(await state()).toMatchObject({ value: 'id-Bergen', open: false });
    expect(await input.inputValue()).toBe('Bergen');
    await input.fill('bergen op zoom');
    await page.keyboard.press('Enter');
    expect(await state()).toMatchObject({ value: 'id-Bergen op Zoom', open: false });
    await answer('Bergen op Zoom Airport');
    expect(await state()).toMatchObject({ value: 'id-Bergen op Zoom', open: false });
    expect((await did()).heard).toEqual(['pm-change id-Bergen', 'pm-change id-Bergen op Zoom']);
  }));

  test('`creatable`: "Create" has the highlight once the answer lacks the text, and Enter takes it', () => served('creatable', async ({ page, type, answer, state, did }) => {
    await type('Bonn');
    await answer();
    expect((await state()).rows).toEqual(['>Create “Bonn”']);
    await page.keyboard.press('Enter');
    expect((await did()).heard).toEqual(['pm-create Bonn', 'pm-change Bonn']);
  }));

  test('the whole list is asked for once, however much is chosen before it comes, and also when a search was given up before its answer', () => served('min-chars="0" multiple', async ({ page, answer, state, did }) => {
    const input = page.locator('pm-combobox input');
    await input.fill('ro');
    await answer('Rome', 'Rostock', 'Rouen');
    for (const row of [0, 1, 2]) await page.locator('pm-combobox [role="option"]').nth(row).click();
    expect((await did()).asked).toEqual(['', 'ro', '']);
    await answer('Berlin', 'Rome', 'Rostock', 'Rouen');
    expect(await state()).toMatchObject({ rows: ['Berlin', 'Rome', 'Rostock', '>Rouen'], value: 'id-Rome,id-Rostock,id-Rouen' });
    await input.fill('ber');
    await page.keyboard.press('Escape');
    await page.keyboard.press('ArrowDown');
    expect((await did()).asked).toEqual(['', 'ro', '', 'ber', '']);
    await answer('Berlin', 'Rome', 'Rostock', 'Rouen');
    expect((await state()).rows).toHaveLength(4);
  }));

  test('a text that was entered waits for its own answer when the list is opened again meanwhile. Where that lacks it, the list is the whole one', async () => {
    for (const found of ['Bonn', 'Bonn Airport']) await served('min-chars="0"', async ({ page, answer, state, did }) => {
      const input = page.locator('pm-combobox input');
      await input.fill('ro');
      await answer('Rome');
      await input.fill('bonn');
      await page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
      await input.click();
      expect((await did()).asked).toEqual(['', 'ro', 'bonn']);
      await answer(found);
      expect(await state()).toMatchObject(found === 'Bonn' ? { value: 'id-Bonn', open: false } : { value: '', open: true });
      expect((await did()).asked.slice(3)).toEqual(found === 'Bonn' ? [] : ['']);
    });
  });

  test('`multiple`: a tag that is entered again stays, and is not made a second time', () => served('multiple creatable', async ({ page, type, answer, state, did }) => {
    await type('Rome');
    await answer('Rome');
    await page.keyboard.press('Enter');
    await type('Bonn');
    await page.keyboard.press('Enter');
    await answer();
    const heard = ['pm-change id-Rome', 'pm-create Bonn', 'pm-change id-Rome,Bonn'];
    expect(await did()).toMatchObject({ heard });
    for (const tag of ['rome', 'Bonn']) {
      await type(tag);
      await page.keyboard.press('Enter');
      await answer();
    }
    expect(await state()).toMatchObject({ value: 'id-Rome,Bonn' });
    expect(await did()).toMatchObject({ heard });
    // Seen in the list it is the tag: a second choice of it takes it away, as of any other row.
    await type('Bonn');
    await answer();
    expect((await state()).rows).toEqual(['>Bonn']);
  }));

  test('a field that can no longer be changed when the answer comes keeps its value', async () => {
    for (const off of ['disabled', 'readonly']) await served('creatable', async ({ page, type, answer, state, did }) => {
      await type('Bonn');
      await page.keyboard.press('Enter');
      await page.locator('pm-combobox').evaluate((el, off) => { el.toggleAttribute(off, true); }, off);
      await answer('Bonn');
      expect([off, (await state()).value, (await did()).heard]).toEqual([off, '', []]);
    });
  });

  test('a combobox that is taken out of the page chooses nothing. Put back, it asks again', () => served('creatable', async ({ page, answer, state, did }) => {
    await page.locator('pm-combobox input').fill('Bonn');
    await page.keyboard.press('Enter');
    await page.evaluate(async () => {
      const box = document.querySelector('pm-combobox');
      box?.remove();
      await Reflect.get(box ?? {}, 'updateComplete');
      backend.heard.push('taken out');
      document.querySelector('form')?.append(box ?? '');
    });
    await updated(page.locator('pm-combobox'));
    await answer('Bonn');
    expect(await did()).toEqual({ asked: ['Bonn', 'Bonn'], heard: ['taken out', 'pm-change id-Bonn'] });
    expect(await state()).toMatchObject({ value: 'id-Bonn' });
  }));
});

/** One name without a place to break and one with many. */
const NAMES = ['quarterly_report_2027_final_version_3.xlsx', 'United Kingdom of Great Britain and Northern Ireland'];
const data = (labels: string[]) => `options='${JSON.stringify(labels.map((label, i) => ({ value: `v${i}`, label })))}'`;

describe('the room a list and a choice take', () => {
  test('a choice is cut short on one line of its field, and a phone does not scroll sideways', () => {
    const fields = NAMES.flatMap((name) => {
      const option = `<option value="v0">${name}</option>`;
      return [
        `<pm-select label="Select">${option}</pm-select>`, `<pm-select label="Prompt" placeholder="${name}"><option>A</option></pm-select>`,
        `<pm-combobox label="Combobox" value="v0">${option}</pm-combobox>`, `<pm-combobox label="Several" multiple value="v0">${option}</pm-combobox>`,
        `<pm-cascader label="Cascader" value="v0" ${data([name])}></pm-cascader>`, `<pm-tree-select label="Tree" value="v0" ${data([name])}></pm-tree-select>`,
        `<select class="pm-select" aria-label="Markup">${option}</select>`,
      ];
    }).join('');
    return on(`<div style="display: grid; gap: 1rem; padding: 1rem">${fields}</div>`, async (page) => {
      const seen = await page.evaluate(() => [...document.querySelectorAll('#stage > div > *')].map((el) => {
        const field = el.shadowRoot?.querySelector('.pm-select, .pm-input') ?? el;
        const box = field.getBoundingClientRect();
        const parts = window.looks.inside(field).map((part) => part.getBoundingClientRect());
        // Firefox draws the text of a select itself, without the button in it.
        const text = [...field.querySelectorAll('button:first-child, .pm-picker-value, .pm-tag-label')].find((part) => part.getClientRects().length) ?? field;
        return {
          name: `${el.localName} ${el.getAttribute('label') ?? ''}`.trim(), high: Math.round(box.height),
          out: field.scrollWidth > field.clientWidth + 1 || parts.some((part) => part.left < box.left - 0.5 || part.right > box.right + 0.5),
          cut: text === field || text.scrollWidth > text.clientWidth ? getComputedStyle(text).textOverflow : 'not at all',
        };
      }));
      expect(seen).toHaveLength(14);
      expect(seen.filter(({ out }) => out)).toEqual([]);
      // A field with tags grows, and Chrome breaks the text of a select that has no button to draw it.
      expect(seen.filter(({ name, high }) => !/Several|^select/.test(name) && high !== 40)).toEqual([]);
      // An input shows the beginning of its text, and the keys go on through it.
      expect(seen.filter(({ name, cut }) => cut !== 'ellipsis' && !name.includes('Combobox'))).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    }, { viewport: { width: 320, height: 900 } });
  });

  const many = Array.from({ length: 30 }, (_, i) => `Option ${i + 1}`);
  const FIELDS = {
    'pm-combobox': `<pm-combobox label="A" hide-label>${many.map((name) => `<option>${name}</option>`).join('')}</pm-combobox>`,
    'pm-tree-select': `<pm-tree-select label="A" hide-label searchable ${data(many)}></pm-tree-select>`, 'pm-cascader': `<pm-cascader label="A" hide-label ${data(many)}></pm-cascader>`,
    'pm-color-picker': '<pm-color-picker label="A" hide-label swatches="#112233,#223344"></pm-color-picker>',
    'pm-date-picker': '<pm-date-picker label="A" hide-label></pm-date-picker>', 'pm-time-picker': '<pm-time-picker label="A" hide-label></pm-time-picker>',
  };
  const open = async (page: Page, tag: string) => {
    await page.locator(tag).locator(tag === 'pm-combobox' ? 'input' : '[part~="trigger"], .pm-picker-trigger').first().click();
    await updated(page.locator(tag));
  };

  test('a list stands beside its field and in the window, wherever the field is, and scrolls to its last row', () =>
    // A laptop at 200 % zoom.
    on(Object.values(FIELDS).map((html) => `<div style="position: fixed; left: 10px; inline-size: 260px" hidden>${html}</div>`).join(''), async (page) => {
      const wrong: string[] = [];
      for (const tag of Object.keys(FIELDS)) {
        const field = page.locator(tag);
        for (const top of [8, 96, 160, 208, 312]) {
          await field.evaluate((el, top) => { for (const box of document.querySelectorAll<HTMLElement>('#stage > div')) { box.hidden = !box.contains(el); box.style.top = `${top}px`; } }, top);
          await open(page, tag);
          const at = await field.evaluate((el) => {
            const [popup, group] = [':popover-open', '.pm-input-group, .pm-input'].map((part) => el.shadowRoot?.querySelector(part));
            if (!popup || !group) return;
            const box = (part: Element) => { const { top, bottom } = part.getBoundingClientRect(); return [Math.round(top), Math.round(bottom)] as const; };
            const rows = [...popup.querySelectorAll('.pm-listbox, .pm-time-col')].flatMap((list) => list.lastElementChild ?? []);
            for (const part of [popup, ...popup.querySelectorAll('*')]) part.scrollTop = part.scrollHeight;
            return { field: box(group), popup: box(popup), last: (rows.length ? rows : [...popup.querySelectorAll('button')].slice(-1)).map(box) };
          });
          if (!at) { wrong.push(`${tag} at ${top}: nothing opened`); continue; }
          const beside = at.popup[0] >= at.field[1] ? at.popup[0] - at.field[1] : at.field[0] - at.popup[1];
          const seen = [...at.last, at.popup].every(([from, to]) => from >= 0 && to <= 360) && at.last.every(([, to]) => to <= at.popup[1]);
          if (beside !== 4 || !seen || !at.last.length) wrong.push(`${tag} at ${top}: ${JSON.stringify(at)}`);
          await page.keyboard.press('Escape');
          await updated(field);
        }
      }
      expect(wrong).toEqual([]);

      // The option the keys go to is seen, and a list that gets shorter comes back to its field.
      await page.evaluate(() => { const [box] = document.querySelectorAll<HTMLElement>('#stage > div'); if (box) { box.hidden = false; box.style.top = '208px'; } });
      await page.locator('pm-combobox input').focus();
      const seen = async (part: string) => {
        await updated(page.locator('pm-combobox'));
        return page.locator(`pm-combobox ${part}`).evaluate((el) => { const { top, bottom } = el.getBoundingClientRect(); return { top, bottom, text: el.textContent }; });
      };
      await page.keyboard.press('ArrowUp');
      expect((await seen('[part="popup"]')).bottom).toBe(204);
      const { top, bottom, text } = await seen('[data-active]');
      expect([top >= 0, bottom <= 204, text]).toEqual([true, true, expect.stringContaining('Option 30')]);
      await page.keyboard.type('option 2');
      expect((await seen('[part="popup"]')).bottom).toBe(204);
    }, { viewport: { width: 640, height: 360 } }));

  test('a list that closes keeps its shape for as long as it is seen', () => on(FIELDS['pm-combobox'], async (page) => {
    await open(page, 'pm-combobox');
    const [before, leaving] = await page.locator('pm-combobox').evaluate(async (el) => {
      const wide = () => el.shadowRoot?.querySelector<HTMLElement>('.pm-option')?.offsetWidth;
      const before = wide();
      el.shadowRoot?.querySelector('input')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await Reflect.get(el, 'updateComplete');
      return [before, wide()];
    });
    // Firefox and Safari take a closed list away at once.
    expect(BROWSER === 'chromium' ? leaving : leaving || before).toBe(before);
  }, { reducedMotion: 'no-preference' }));

  test('a picker that is closed is its field alone for a screen reader, before it was opened and after', () => on(Object.values(FIELDS).join(''), async (page) => {
    const wrong: string[] = [];
    for (const tag of Object.keys(FIELDS)) {
      const read = () => page.locator(tag).ariaSnapshot();
      const closed = await read();
      await open(page, tag);
      const opened = await read();
      await page.keyboard.press('Escape');
      const after = await until(read, (text) => text === closed);
      const [first, second] = [closed, opened].map((text) => /^- (listbox|tree|dialog)\b/m.test(text));
      if (first || !second || after !== closed) wrong.push(`${tag}: ${JSON.stringify([closed, opened.slice(0, 200), after])}`);
    }
    expect(wrong).toEqual([]);
  }));
});

describe('the button that opened it', () => {
  const ROWS = ['r1', 'r2', 'r3'];
  const rows = (opens: string) => `<div style="padding: 1rem">${ROWS.map((id) => `<button id="${id}" popovertarget="${opens}" style="display: block; margin-block-end: 3rem">${id}</button>`).join('')}</div>`;

  test('one menu for the rows of a table: the button it was opened with shows it, and has the focus again after a choice', () => on(`${rows('m')}<pm-menu id="m"><button role="menuitem">Rename</button><button role="menuitem">Delete</button></pm-menu>`, async (page) => {
    const menu = page.locator('#m');
    const state = async () => {
      await updated(page);
      return page.evaluate((rows) => {
        const box = (id: string) => document.getElementById(id)?.getBoundingClientRect() ?? new DOMRect();
        const { top, left } = box('m');
        const near = rows.find((id) => { const at = box(id); return top >= at.bottom - 1 && top < at.bottom + 20 && Math.abs(left - at.left) < 20; });
        return { focus: document.activeElement?.id || document.activeElement?.textContent, open: rows.filter((id) => document.getElementById(id)?.ariaExpanded === 'true'), near };
      }, ROWS);
    };
    const isOpen = (open: boolean) => until(() => menu.evaluate((el) => el.matches(':popover-open')), (is) => is === open);
    await page.locator('#r3').focus();
    await page.keyboard.press('Enter');
    await isOpen(true);
    expect(await until(state, ({ focus }) => focus === 'Rename')).toEqual({ focus: 'Rename', open: ['r3'], near: 'r3' });
    await page.keyboard.press('Enter');
    await isOpen(false);
    expect(await until(state, ({ open }) => !open.length)).toMatchObject({ focus: 'r3', open: [] });
    // Safari gives a button that is pressed no focus: the menu knows it all the same.
    await page.locator('#r2').click();
    await isOpen(true);
    expect(await until(state, ({ focus }) => focus === 'Rename')).toEqual({ focus: 'Rename', open: ['r2'], near: 'r2' });
    await menu.locator('button').last().click();
    await isOpen(false);
    expect(await until(state, ({ open }) => !open.length)).toMatchObject({ focus: 'r2', open: [] });
  }));

  test('a button that leaves with its row in `pm-select` ("Delete"): another one that opens the menu has the focus, not the page', () => on(`${rows('m')}<pm-menu id="m"><button role="menuitem">Delete</button></pm-menu>`, async (page) => {
    const focus = () => page.evaluate(() => document.activeElement?.id || document.activeElement?.textContent?.trim());
    await page.locator('#m').evaluate((el) => { el.addEventListener('pm-select', () => document.getElementById('r3')?.remove()); });
    await page.locator('#r3').focus();
    await page.keyboard.press('Enter');
    expect(await until(focus, (at) => at === 'Delete')).toBe('Delete');
    await page.keyboard.press('Enter');
    await until(() => page.locator('#m').evaluate((el) => el.matches(':popover-open')), (is) => !is);
    expect(await focus()).toBe('r1');
  }));

  test('one popover for several buttons stands beside the one that was pressed', () => on(`${rows('p')}<pm-popover id="p">About it</pm-popover>`, async (page) => {
    for (const id of ['r2', 'r3', 'r1']) {
      await page.locator(`#${id}`).click();
      await until(() => page.locator('#p').evaluate((el) => el.matches(':popover-open')), Boolean);
      await updated(page);
      const [button, popover] = [await page.locator(`#${id}`).boundingBox(), await page.locator('#p').boundingBox()];
      expect([id, Math.abs((popover?.y ?? 0) - (button?.y ?? 0) - (button?.height ?? 0)) < 20]).toEqual([id, true]);
      await page.keyboard.press('Escape');
    }
  }));

  test('pm-rating: the star that was pressed has the focus, and the keys go on from it', () => on('<pm-rating label="Stars" value="2"></pm-rating>', async (page) => {
    const rating = page.locator('pm-rating');
    const at = async () => { await updated(rating); return rating.evaluate((el) => [Reflect.get(el, 'value'), el.shadowRoot?.activeElement?.ariaLabel]); };
    await rating.locator('button').nth(3).click();
    expect(await at()).toEqual([4, '4 stars']);
    await page.keyboard.press('ArrowRight');
    expect(await at()).toEqual([5, '5 stars']);
  }));
});

test('a letter in an open menu goes on to the next item that begins with it, and round to the first', () => on(`<button popovertarget="m">Row</button><pm-menu id="m">${['Rename', 'Delete', 'Duplicate'].map((name) => `<button role="menuitem">${name}</button>`).join('')}</pm-menu>`, async (page) => {
  const at = () => page.evaluate(() => document.activeElement?.textContent);
  await page.locator('button').first().click();
  expect(await until(at, (item) => item === 'Rename')).toBe('Rename');
  const passed: (string | null | undefined)[] = [];
  for (const letter of ['d', 'D', 'd', 'x', 'r']) { await page.keyboard.press(letter); passed.push(await at()); }
  expect(passed).toEqual(['Delete', 'Duplicate', 'Delete', 'Delete', 'Rename']);
}));

test('pm-tree-select says how many more are chosen in the language of the page', () => on(`<pm-tree-select label="Taxe" multiple value="v0,v1,v2" ${data(['Vente', 'Achat', 'Stock'])}></pm-tree-select>`, async (page) => {
  const shown = () => page.locator('pm-tree-select #v').textContent();
  expect(await shown()).toBe('Vente and 2 more');
  await page.evaluate((fr) => {
    document.documentElement.lang = 'fr';
    Prismora.provideMessages(document, { fr });
  }, fr);
  await updated(page);
  expect(await shown()).toBe('Vente et 2 de plus');
}));

// The engine of Safari has no forced colours.
test.skipIf(BROWSER === 'webkit')('in forced colours a marked word can be read on the ground it has', () => on(`<div style="display: grid; gap: 1rem; inline-size: 24rem">
  <pm-combobox label="City"><option>Grenoble</option><option>Granada</option></pm-combobox><pm-tree label="Files" filter="read"><pm-tree-item value="a" label="readme.md"></pm-tree-item></pm-tree>
  <div class="pm-prose"><p>A <mark>new</mark> word</p></div><pm-block-editor label="Text" value="<p>A <mark>new</mark> word</p>"></pm-block-editor></div>`, async (page) => {
  await page.locator('pm-combobox input').click();
  await page.keyboard.type('gr');
  await updated(page);
  const marks = await page.evaluate(() => {
    const light = (colour: string) => { const [r = 0, g = 0, b = 0] = window.looks.rgba(colour).split(' ').map((v) => { const c = Number(v) / 255; return c <= 0.04 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    return window.looks.all().filter((el) => el.localName === 'mark').map((el) => {
      let ground: Element | null = el;
      while (ground && window.looks.look(ground).fill.endsWith(' 0')) ground = window.looks.up(ground);
      const [a, b] = [light(getComputedStyle(el).color), light(ground ? getComputedStyle(ground).backgroundColor : 'Canvas')];
      return { name: window.looks.name(el), contrast: Math.round((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) };
    });
  });
  expect(marks.length).toBeGreaterThanOrEqual(5);
  expect(marks.filter(({ contrast }) => contrast < 7)).toEqual([]);
}, { forcedColors: 'active', colorScheme: 'dark', mode: 'dark' }));

// The picker of the screen is the stand-in of tools/browser.ts, in every page of every suite: the real one waits on the
// desktop of whoever runs the tests. Firefox and Safari have none.
test.skipIf(BROWSER !== 'chromium')('a colour is taken from the screen, a person can cancel, and a browser without a picker has no button', () =>
  on('<pm-color-picker inline alpha label="Ink" value="#3366cc80"></pm-color-picker>', async (page) => {
    const eye = page.locator('pm-color-picker').getByRole('button', { name: 'Pick a colour from the screen' });
    const heard = () => page.evaluate(() => window.pmHeard);
    await page.evaluate(() => {
      window.pmHeard = [];
      document.querySelector('pm-color-picker')?.addEventListener('pm-change', (e) => { if (e instanceof CustomEvent) window.pmHeard?.push(e.detail.value); });
    });
    await eye.click();
    await updated(page);
    expect(await heard()).toEqual([]);
    await page.evaluate(() => { window.pmPicked = '#22c55e'; });
    await eye.click();
    await updated(page);
    // The opacity it had stays.
    expect(await heard()).toEqual(['#22c55e80']);
    await page.evaluate(() => {
      delete window.EyeDropper;
      document.querySelector('pm-color-picker')?.remove();
      document.querySelector('#stage')?.insertAdjacentHTML('beforeend', '<pm-color-picker inline label="Ink"></pm-color-picker>');
    });
    await page.locator('pm-color-picker .pm-color-hue').waitFor();
    expect(await eye.count()).toBe(0);
  }));

test('the focus is seen on every preset colour, also on the one that is chosen', async () => {
  for (const forcedColors of BROWSER === 'webkit' ? ['none'] as const : ['none', 'active'] as const) {
    await on('<div style="padding: 1rem"><pm-color-picker inline label="Colour" value="#22c55e" swatches="#7c5cff,#22c55e,#0ea5e9"></pm-color-picker></div>', async (page) => {
      for (const [i, swatch] of (await page.locator('.pm-color-swatches > *').all()).entries()) {
        const box = await swatch.boundingBox();
        const look = () => picture(page, { x: (box?.x ?? 0) - 8, y: (box?.y ?? 0) - 8, width: (box?.width ?? 0) + 16, height: (box?.height ?? 0) + 16 });
        const rest = await look();
        await swatch.focus();
        await updated(page);
        const focus = await look();
        const changed = Array.from({ length: rest.width * rest.height }, (_, at) => [at % rest.width, Math.floor(at / rest.width)] as const).filter(([x, y]) => distance(rest.at(x, y), focus.at(x, y)) > 60);
        expect(changed.length, `colour ${i}, forced colours: ${forcedColors}`).toBeGreaterThan(100);
        await swatch.blur();
        await updated(page);
      }
    }, { forcedColors });
  }
});

test('a combobox of links without a script: every link is there, and the one of this page is marked', async () => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.route('**/links', (route) => route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="en"><title>Links</title><link rel="stylesheet" href="/packages/elements/css/dist/prismora.css">
      <pm-combobox label="Version"><a href="/v1">Version 1</a><a href="/v2" aria-current="page">Version 2</a></pm-combobox>` }));
    await page.goto(`http://localhost:${server.port}/links`);
    const links = page.locator('pm-combobox > a');
    expect(await links.allInnerTexts()).toEqual(['Version 1', 'Version 2']);
    expect(await Promise.all([links.first().isVisible(), links.last().isVisible()])).toEqual([true, true]);
    const [first, current] = await Promise.all([links.first().screenshot(), links.last().screenshot()]);
    expect(first.equals(current)).toBe(false);
  } finally { await context.close(); }
});
