/**
 * Behaviour of the extended component set in a real browser (standalone build + prismora.css).
 * Keyboard, pointer, form participation and events — what users and assistive tech rely on.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Browser, type ConsoleMessage, type Locator, type Page } from 'playwright-core';
import { MANIFEST } from '../packages/elements/src/manifest';
import { buildThemeCss } from '../packages/elements/src/theme/build';
import type { PmDataTable } from '@prismora/elements/data-table';
import { distance, picture } from './looks';
import { BROWSER, arrived, clipboardText, copyText, eventually, launch, serve, until, updated } from './serve';

declare const axe: typeof import('axe-core');

async function loadAxe() {
  if (await page.evaluate(() => typeof axe !== 'undefined')) return;
  await page.addScriptTag({ content: readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8') });
}

setDefaultTimeout(20_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
let page: Page;
const errors: string[] = [];

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  // Video players are a stand-in: these tests never wait on (or fail with) a video site.
  await ctx.route(/^https:\/\/(www\.youtube-nocookie\.com|player\.vimeo\.com)\//, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Video</title>' }));
  page = await ctx.newPage();
  // An upper bound only: a busy CI machine's WebKit can take seconds before an element is still enough to press.
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.port}/tests/fixtures/components.html`);
  await page.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready);
  // Ready is not drawn: each element has rendered, and a frame has shown it.
  await updated(page);
  // Launching the browser and defining every element on one page: a busy CI machine took over the 20 s a test gets.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });


test('international input preserves submitted digits and recognizes a country typed key by key', async () => {
  const actual = await page.evaluate(async () => {
    const form = document.createElement('form');
    const phone = Object.assign(document.createElement('pm-phone-input'), { name: 'number', label: 'Phone', country: 'US' });
    form.append(phone);
    document.body.append(form);
    try {
      const result: [string | undefined, FormDataEntryValue | null][] = [];
      for (const value of ['+2250708123456', '+2290197123456', '+22607123456', '+242061234567', '+3906123456']) {
        phone.value = value;
        await phone.updateComplete;
        result.push([phone.country, new FormData(form).get('number')]);
      }
      const field = phone.shadowRoot!.querySelector<HTMLInputElement>('input[type="tel"]')!;
      for (const [country, raw] of [['US', '+4917012345678'], ['US', '14155550123'], ['RU', '89123456789'], ['HU', '06201234567']] as const) {
        phone.country = country;
        phone.value = '';
        await phone.updateComplete;
        for (const ch of raw) {
          field.value += ch;
          field.dispatchEvent(new Event('input', { bubbles: true }));
          await phone.updateComplete;
        }
        result.push([phone.country, new FormData(form).get('number')]);
      }
      return result;
    } finally { form.remove(); }
  });
  expect(actual).toEqual([
    ['CI', '+2250708123456'], ['BJ', '+2290197123456'], ['BF', '+22607123456'], ['CG', '+242061234567'], ['IT', '+3906123456'],
    ['DE', '+4917012345678'], ['US', '+14155550123'], ['RU', '+79123456789'], ['HU', '+36201234567'],
  ]);
});

test('changing option lists keep each value and send only what is offered, in-place and loaded options too', async () => {
  const result = await page.evaluate(async () => {
    const form = document.createElement('form');
    form.innerHTML = `<pm-radio-group label="Radio" name="radio" value="old"><pm-radio value="old">Old</pm-radio><pm-radio value="new">New</pm-radio></pm-radio-group>
      <pm-segmented label="Segment" name="segment" value="old"><pm-segment value="old">Old</pm-segment><pm-segment value="new">New</pm-segment></pm-segmented>
      <pm-toggle-group label="Toggle" multiple name="toggle" value="old,new"><pm-toggle value="old">Old</pm-toggle><pm-toggle value="new">New</pm-toggle></pm-toggle-group>
      <pm-select label="Plan" name="plan" value="old"><option value="old">Old</option><option value="next">Next</option></pm-select>
      <pm-transfer label="Move" name="move" value="old,new" options='[{"label":"Old","value":"old"},{"label":"New","value":"new"}]'></pm-transfer>`;
    const loaded = Object.assign(document.createElement('pm-select'), {
      name: 'loaded', label: 'Group', value: 'old', loader: async () => [{ value: 'off', label: 'Off', disabled: true }, { value: 'new', label: 'New' }],
    });
    const done = new Promise<void>(resolve => loaded.addEventListener('pm-load', () => resolve(), { once: true }));
    form.append(loaded);
    document.body.append(form);
    try {
      await done;
      await loaded.updateComplete;
      const before = new FormData(form);
      for (const tag of ['pm-radio', 'pm-segment', 'pm-toggle']) form.querySelector(tag)!.remove();
      form.querySelector('option')!.value = 'new';
      form.querySelector('pm-transfer')!.options = [{ label: 'New', value: 'new' }];
      await new Promise<void>(r => requestAnimationFrame(() => r()));
      const after = new FormData(form);
      const names = ['radio', 'segment', 'toggle', 'plan', 'move', 'loaded'];
      return { before: before.get('plan'), after: names.map(name => after.getAll(name)), held: names.map(name => form.querySelector<HTMLElement & { value: string }>(`[name="${name}"]`)!.value) };
    } finally { form.remove(); }
  });
  expect(result.before).toBe('old');
  expect(result.after).toEqual([[], [], ['new'], [], ['new'], []]);
  expect(result.held).toEqual(['old', 'old', 'old,new', 'old', 'old,new', 'old']);
});

test('disabled and read-only controls, composition and restored state respect native form semantics', async () => {
  const result = await page.evaluate(async () => {
    const form = document.createElement('form');
    form.innerHTML = `<pm-input name="query" label="Search"></pm-input><pm-button type="submit" loading>Run</pm-button>
      <pm-pin-input value="123456" length="6" readonly label="PIN"></pm-pin-input>
      <pm-number-input name="amount" label="Amount" step="any"></pm-number-input>
      <pm-slider name="volume" label="Volume" value="120" max="50"></pm-slider>
      <pm-file-upload label="Documents" disabled></pm-file-upload>`;
    const box = Object.assign(document.createElement('pm-checkbox'), { name: 'checked', value: 'custom', error: 'Required' });
    form.append(box);
    let submits = 0;
    form.addEventListener('submit', e => { e.preventDefault(); submits++; });
    form.noValidate = true;
    document.body.append(form);
    try {
      const upload = form.querySelector('pm-file-upload')!;
      upload.addFiles([new File(['text'], 'example.txt')]);
      await upload.updateComplete;
      await box.updateComplete;
      const query = form.querySelector('pm-input')!.shadowRoot!.querySelector('input')!;
      query.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true, cancelable: true }));
      const button = form.querySelector('pm-button')!;
      button.loading = false;
      await button.updateComplete;
      query.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true, cancelable: true, isComposing: true }));
      const blocked = submits;
      query.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true, cancelable: true }));
      const pin = form.querySelector('pm-pin-input')!;
      pin.shadowRoot!.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
      box.formStateRestoreCallback('custom');
      await box.updateComplete;
      const remove = upload.shadowRoot!.querySelector<HTMLButtonElement>('button[aria-label="Remove example.txt"]')!;
      remove.click();
      const disabled = remove.disabled && upload.files.length === 1;
      upload.disabled = false;
      await upload.updateComplete;
      const data = new FormData(form);
      return {
        blocked, submits, disabled, pin: pin.value, checked: data.get('checked'), file: data.has('files'), volume: data.get('volume'),
        message: box.shadowRoot!.querySelector('[part="error"]')!.textContent?.trim(),
        step: form.querySelector('pm-number-input')!.shadowRoot!.querySelector('input')!.step,
      };
    } finally { form.remove(); }
  });
  expect(result).toEqual({ blocked: 0, submits: 1, disabled: true, pin: '123456', checked: 'custom', file: false, volume: '50', message: 'Required', step: 'any' });
});

test('editor round trips keep one paragraph, safe relative links, selection nodes and form entries', async () => {
  for (const tag of ['pm-editor', 'pm-block-editor'] as const) {
    const actual = await page.evaluate(async name => {
      const form = document.createElement('form');
      const editor = document.createElement(name);
      editor.setAttribute('name', 'article');
      editor.setAttribute('disabled', '');
      editor.setAttribute('value', 'Hello <strong>world</strong> and <a href="../docs">guide</a>.');
      form.append(editor);
      document.body.append(form);
      try {
        await new Promise<void>(r => requestAnimationFrame(() => r()));
        editor.disabled = false;
        await new Promise<void>(r => requestAnimationFrame(() => r()));
        const before = editor.querySelector('a[href="../docs"]');
        const value = editor.value;
        editor.value = value;
        return { keep: !!before && before === editor.querySelector('a[href="../docs"]'), value, field: new FormData(form).get('article') };
      } finally { form.remove(); }
    }, tag);
    expect(actual.keep, tag).toBe(true);
    expect(actual.field, tag).toBe(actual.value);
    expect(actual.value, tag).toContain('Hello <strong>world</strong> and <a href="../docs">guide</a>.');
    if (tag === 'pm-block-editor') expect(actual.value.match(/<p>/g)).toHaveLength(1);
  }
});

test('nested dialogs isolate backdrop presses and an action toast stays interactive over the modal', async () => {
  await page.evaluate(async () => {
    const panel = document.createElement('pm-drawer');
    panel.id = 'nested-check';
    panel.heading = 'Edit';
    panel.innerHTML = '<pm-dialog heading="Confirm" dismiss="none"><button id="nested-check-action">Delete</button></pm-dialog>';
    document.body.append(panel);
    panel.open = true;
    await panel.updateComplete;
    const dialog = panel.querySelector('pm-dialog')!;
    dialog.open = true;
    await dialog.updateComplete;
    document.getElementById('nested-check-action')!.onclick = () => {
      const api = (window as unknown as { Prismora: typeof import('@prismora/elements') }).Prismora;
      api.toast({ title: 'Deleted', action: { label: 'Undo', onClick: () => { panel.dataset['undone'] = 'yes'; } } });
    };
  });
  try {
    await page.locator('#nested-check-action').click();
    await page.locator('#nested-check .pm-toast-action').click();
    expect(await page.locator('#nested-check').getAttribute('data-undone')).toBe('yes');
    expect(await page.locator('#nested-check dialog:modal').count()).toBe(2);
  } finally { await page.locator('#nested-check').evaluate(el => el.remove()); }
});

test('removing an open modal moves its pending notification and action back to the page', async () => {
  await page.evaluate(async () => {
    const dialog = document.createElement('pm-dialog');
    dialog.id = 'removed-dialog';
    dialog.innerHTML = '<button id="remove-dialog">Finish</button>';
    document.body.append(dialog);
    dialog.show();
    await dialog.updateComplete;
    const api = (window as unknown as { Prismora: typeof import('@prismora/elements') }).Prismora;
    document.getElementById('remove-dialog')!.onclick = () => {
      api.toast({ id: 'moved', title: 'Saved', action: { label: 'Undo', onClick: () => { document.body.dataset['undone'] = 'yes'; } } });
      dialog.remove();
    };
  });
  try {
    await page.locator('#remove-dialog').click();
    const saved = page.locator('pm-toaster, [data-pm-toaster]').locator('.pm-toast', { hasText: 'Saved' });
    await saved.getByRole('button', { name: 'Undo' }).click();
    expect(await page.locator('body').getAttribute('data-undone')).toBe('yes');
    await saved.waitFor({ state: 'detached' });
  } finally {
    await page.evaluate(() => {
      document.getElementById('removed-dialog')?.remove();
      delete document.body.dataset['undone'];
      (window as unknown as { Prismora: typeof import('@prismora/elements') }).Prismora.toast.dismiss('moved');
    });
  }
});

test('a message that is there goes over a drawer that opens after it for its action only, and does not cover the buttons of the drawer without one', async () => {
  await page.evaluate(async () => {
    const api = (window as unknown as { Prismora: typeof import('@prismora/elements') }).Prismora;
    const drawer = document.createElement('pm-drawer');
    drawer.id = 'after-message';
    drawer.heading = 'Settings';
    document.body.append(drawer);
    api.toast({ id: 'plain', title: 'Connected' });
    api.toast({ id: 'undo', title: 'Deleted', action: { label: 'Undo', onClick: () => { document.body.dataset['undone'] = 'yes'; } } });
    drawer.open = true;
    await drawer.updateComplete;
  });
  const inDrawer = () => page.evaluate(() => [...document.getElementById('after-message')!.shadowRoot!.querySelectorAll('.pm-toast-title')].map((title) => title.textContent));
  try {
    await eventually(async () => expect(await inDrawer()).toEqual(['Deleted']));
    // It gets something to press: now it is needed there.
    await page.evaluate(() => { (window as unknown as { Prismora: typeof import('@prismora/elements') }).Prismora.toast({ id: 'plain', title: 'Connected', action: { label: 'Open', onClick: () => {} } }); });
    await eventually(async () => expect((await inDrawer()).sort()).toEqual(['Connected', 'Deleted']));
    await page.locator('#after-message .pm-toast-action', { hasText: 'Undo' }).click();
    expect(await page.locator('body').getAttribute('data-undone')).toBe('yes');
    await page.evaluate(() => { (document.getElementById('after-message') as HTMLElement & { open: boolean }).open = false; });
    await eventually(async () => expect(await page.locator('pm-toaster, [data-pm-toaster]').locator('.pm-toast-title').allTextContents()).toEqual(['Connected']));
  } finally {
    await page.evaluate(() => {
      (window as unknown as { Prismora: typeof import('@prismora/elements') }).Prismora.toast.dismiss();
      document.getElementById('after-message')?.remove();
      delete document.body.dataset['undone'];
    });
  }
});

test('the first tap after touch panning zooms and an app can own refresh completion', async () => {
  const actual = await page.evaluate(async () => {
    const el = document.createElement('pm-zoom');
    el.innerHTML = '<div style="width: 250px; height: 160px"></div>';
    const pull = document.createElement('pm-pull-refresh');
    pull.addEventListener('pm-refresh', () => { pull.refreshing = true; });
    document.body.append(el, pull);
    try {
      await Promise.all([el.updateComplete, pull.updateComplete]);
      el.zoomIn();
      await el.updateComplete;
      const start = el.scale;
      const view = el.shadowRoot!.querySelector('.pm-zoom')!;
      for (const [type, x] of [['pointerdown', 60], ['pointermove', 90], ['pointerup', 90]] as const) {
        view.dispatchEvent(new PointerEvent(type, { pointerId: 2, pointerType: 'touch', clientX: x, clientY: 25, bubbles: true }));
      }
      pull.refresh();
      await new Promise(resolve => setTimeout(resolve, 720));
      view.querySelector<HTMLButtonElement>('[aria-label="Zoom in"]')!.click();
      return { zoomed: el.scale > start, spinning: pull.refreshing };
    } finally { el.remove(); pull.remove(); }
  });
  expect(actual).toEqual({ zoomed: true, spinning: true });
});


test('remote page and keyboard board gestures preserve changes made while work is pending', async () => {
  const actual = await page.evaluate(async () => {
    const table = document.createElement('pm-data-table');
    table.columns = [{ key: 'id', label: 'Record' }];
    table.pageSize = 10;
    table.page = 3;
    const pages: number[] = [];
    table.loader = async ({ page }) => { pages.push(page); return { rows: [{ id: '21' }], total: 95 }; };
    const done = new Promise<void>(resolve => table.addEventListener('pm-load', () => resolve(), { once: true }));
    const board = document.createElement('pm-kanban');
    board.columns = [{ id: 'todo', title: 'Queued' }, { id: 'done', title: 'Finished' }];
    board.items = [{ id: 'one', column: 'todo', title: 'Original' }];
    document.body.append(table, board);
    try {
      await Promise.all([done, board.updateComplete]);
      const key = async (key: string) => {
        board.shadowRoot!.querySelector('[data-id="one"]')!.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key }));
        await board.updateComplete;
      };
      for (const action of ['Escape', ' ']) {
        await key(' ');
        await key('ArrowRight');
        board.items = [{ id: 'one', column: 'todo', title: 'Edited' }, { id: 'two', column: 'todo', title: 'New' }];
        await board.updateComplete;
        await key(action);
        if (action === 'Escape' && board.items.length !== 2) throw new Error('cancel lost a card');
      }
      return { pages, cards: board.items.map(item => item.title + '/' + item.column).sort() };
    } finally { board.remove(); table.remove(); }
  });
  expect(actual.pages[0]).toBe(3);
  expect(actual.cards).toEqual(['Edited/done', 'New/todo']);
});

test('selection and keyboard stops recover when tabs, breadcrumb and toolbar children change', async () => {
  const actual = await page.evaluate(async () => {
    const host = document.createElement('section');
    host.innerHTML = `<pm-toolbar label="Edit"><button>One</button><button>Two</button></pm-toolbar>
      <pm-tabs label="Views"><pm-tab>One</pm-tab><pm-tab>Two</pm-tab><pm-tab-panel>A</pm-tab-panel><pm-tab-panel>B</pm-tab-panel></pm-tabs>
      <pm-breadcrumb><pm-breadcrumb-item href="/">Home</pm-breadcrumb-item><pm-breadcrumb-item href="/items">Items</pm-breadcrumb-item></pm-breadcrumb>
      <pm-rating label="Average" value="4.1"></pm-rating>
      <pm-code-block>if enabled:\n\twork()<button slot="actions">Run</button></pm-code-block>`;
    document.body.append(host);
    const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    try {
      await frame();
      const [a, b] = host.querySelectorAll<HTMLButtonElement>('pm-toolbar button');
      a!.focus();
      a!.disabled = true;
      const tabs = host.querySelector('pm-tabs')!;
      tabs.tabs[0]!.focus();
      tabs.tabs[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      await frame();
      const reached = tabs.tabs.map(tab => tab.tabIndex);
      tabs.tabs[1]!.remove();
      tabs.panels[1]!.remove();
      host.querySelector('pm-breadcrumb')!.append(Object.assign(document.createElement('pm-breadcrumb-item'), { textContent: 'Details' }));
      await frame();
      const crumbs = [...host.querySelectorAll('pm-breadcrumb-item')];
      const stars = host.querySelector('pm-rating')!.shadowRoot!;
      return {
        toolbar: b!.tabIndex, reached, restored: tabs.selected, selected: tabs.tabs[0]!.getAttribute('aria-selected'),
        crumbs: crumbs.map(item => !!item.shadowRoot!.querySelector('[aria-current="page"]')),
        stars: stars.querySelectorAll('[data-on]').length, focusable: stars.querySelectorAll('[aria-checked="true"][tabindex="0"]').length,
        code: host.querySelector('pm-code-block')!.value,
      };
    } finally { host.remove(); }
  });
  expect(actual).toEqual({ toolbar: 0, reached: [-1, 0], restored: 0, selected: 'true', crumbs: [false, false, true], stars: 4, focusable: 1, code: 'if enabled:\n\twork()' });
});

test('a script address from data never runs, in every presentation of a nav item and in command and combobox options', async () => {
  const script = "javascript:void(document.documentElement.dataset.ran='yes')";
  const ran = async (follow: () => Promise<unknown>) => {
    await follow();
    // Chrome runs a `javascript:` link in a task of its own, after the click.
    return page.evaluate(() => new Promise<string>((done) => setTimeout(() => {
      const state = document.documentElement.dataset.ran ?? 'no';
      delete document.documentElement.dataset.ran;
      done(state);
    }, 50)));
  };
  const actual: Record<string, unknown> = {};
  try {
    for (const presentation of ['list', 'icons', 'rail', 'top', 'bar'] as const) {
      await page.evaluate(async ([href, mode]) => {
        const nav = Object.assign(document.createElement('pm-nav'), { id: 'script-links', label: 'Links', presentation: mode });
        nav.append(...[href, 'mailto:help@example.com'].map((to, i) => Object.assign(document.createElement('pm-nav-item'), { href: to, label: `Item ${i}`, icon: 'user' })));
        document.body.prepend(nav);
        await nav.updateComplete;
      }, [script, presentation] as const);
      await updated(page);
      const links = page.locator('#script-links a.pm-nav-link');
      actual[presentation] = [await ran(() => links.first().click()), await links.evaluateAll((all) => all.map((a) => a.getAttribute('href')))];
      await page.evaluate(() => document.getElementById('script-links')!.remove());
    }
    for (const tag of ['pm-command', 'pm-combobox'] as const) {
      await page.evaluate(async ([name, href]) => {
        const list = [{ value: 'a', label: 'Entry', href }];
        const el = Object.assign(document.createElement(name), { id: 'script-links', label: 'Pick', [name === 'pm-command' ? 'items' : 'options']: list });
        for (const event of ['pm-select', 'pm-change']) el.addEventListener(event, () => { document.documentElement.dataset.chosen = 'yes'; });
        document.body.prepend(el);
        if (name === 'pm-command') document.querySelector<HTMLElementTagNameMap['pm-command']>('pm-command#script-links')!.show();
        await el.updateComplete;
      }, [tag, script] as const);
      const field = page.locator('#script-links input').first();
      const followed = await ran(async () => { await field.click(); await field.pressSequentially('Ent'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); });
      actual[tag] = [followed, await page.evaluate(() => document.documentElement.dataset.chosen)];
      await page.evaluate(() => { document.getElementById('script-links')!.remove(); delete document.documentElement.dataset.chosen; });
    }
  } finally {
    await page.evaluate(() => {
      document.getElementById('script-links')?.remove();
      delete document.documentElement.dataset.ran;
      delete document.documentElement.dataset.chosen;
    });
  }
  const nav = ['no', [null, 'mailto:help@example.com']];
  const option = ['no', 'yes'];
  expect(actual).toEqual({ list: nav, icons: nav, rail: nav, top: nav, bar: nav, 'pm-command': option, 'pm-combobox': option });
});

test('an address with another scheme is a link in every element that takes one, and is followed by those that choose', async () => {
  const addresses = ['sms:+15551234567', 'webcal://example.com/team.ics', 'slack://channel?id=C1', 'blob:https://example.com/0b1c', 'data:text/csv,a%2Cb', '//cdn.example.com/plan.pdf', '/docs'];
  const actual = await page.evaluate(async (all) => {
    const host = document.createElement('div');
    document.body.append(host);
    const links: Record<string, string[]> = {};
    const followed: string[] = [];
    const follow = (e: MouseEvent) => { const a = e.composedPath().find((n) => n instanceof HTMLAnchorElement); if (a) { e.preventDefault(); followed.push(a.getAttribute('href') ?? ''); } };
    document.addEventListener('click', follow);
    try {
      for (const href of all) {
        host.innerHTML = `<pm-button href="${href}">Open</pm-button><pm-fab href="${href}" label="Open"></pm-fab><pm-list><pm-list-item href="${href}" heading="Open"></pm-list-item></pm-list>
          <pm-breadcrumb><pm-breadcrumb-item href="${href}">Open</pm-breadcrumb-item><pm-breadcrumb-item>Here</pm-breadcrumb-item></pm-breadcrumb>
          <pm-nav label="Links"><pm-nav-item href="${href}" label="Open"></pm-nav-item></pm-nav><pm-app-bar heading="Page" show-back="always" back="${href}"></pm-app-bar>
          <pm-pagination total="30" page-size="10" href-template="${href}"></pm-pagination><pm-command shortcut=""></pm-command>`;
        const command = host.querySelector('pm-command')!;
        command.items = [{ value: 'a', label: 'Open', href }];
        command.show();
        await Promise.all([...host.querySelectorAll<HTMLElement & { updateComplete?: Promise<unknown> }>('*')].map((el) => el.updateComplete));
        command.shadowRoot!.querySelector<HTMLElement>('[role=option]')!.click();
        for (const tag of ['pm-button', 'pm-fab', 'pm-list-item', 'pm-breadcrumb-item', 'pm-nav-item', 'pm-app-bar', 'pm-pagination']) {
          const link = host.querySelector(tag)!.shadowRoot!.querySelector('a');
          (links[tag] ??= []).push(link?.matches(':any-link') && link.tabIndex === 0 ? link.getAttribute('href') ?? '' : `no link: ${href}`);
        }
      }
      return { links, followed };
    } finally { document.removeEventListener('click', follow); host.remove(); }
  }, addresses);
  for (const [tag, found] of Object.entries(actual.links)) expect(found, tag).toEqual(addresses);
  expect(actual.followed).toEqual(addresses);
});

test('untrusted notification links, colour values and streamed UI obey their input policies', async () => {
  const actual = await page.evaluate(async () => {
    const notices = document.createElement('pm-notification-center');
    notices.notifications = [{ id: 'x', title: 'Message', href: 'java\nscript:void(0)' }, { id: 'ok', title: 'Guide', href: '../guide' }];
    const picker = document.createElement('pm-color-picker');
    picker.inline = true;
    picker.alpha = true;
    picker.dir = 'rtl';
    picker.swatches = ['#123', 'red;position:fixed;inset:0'];
    const slider = document.createElement('pm-slider');
    slider.dir = 'rtl';
    const answer = document.createElement('pm-ai-response');
    answer.types = ['list'];
    answer.actions = [];
    answer.ui = { type: 'list', label: 'Resources', items: [{ heading: 'Docs', href: 'https://example.org/doc' }] };
    answer.value = '```ui\n{"type":"rating","value":4}\n```';
    document.body.append(notices, picker, slider, answer);
    try {
      await Promise.all([notices.updateComplete, picker.updateComplete, slider.updateComplete, answer.updateComplete]);
      const external = answer.querySelector('pm-list-item')!;
      await external.updateComplete;
      const link = external.shadowRoot!.querySelector('a')!;
      const target = link.target;
      const rel = link.rel;
      const hidden = !answer.querySelector('pm-rating');
      answer.types = [];
      await answer.updateComplete;
      // The colours of the picker's tracks run from the start of the text to its end, and a slider is filled from its start.
      const direction = (el: Element) => getComputedStyle(el).getPropertyValue(el.matches('.pm-slider') ? '--_fill-from' : '--_fill-direction').trim();
      return {
        links: [...notices.shadowRoot!.querySelectorAll('a[href]')].map(link => link.getAttribute('href')),
        unsafe: [...picker.shadowRoot!.querySelectorAll('[style]')].some(item => item.getAttribute('style')?.includes('position:fixed')),
        target, rel, hidden, cleared: !answer.querySelector('pm-list-item'),
        tracks: [...picker.shadowRoot!.querySelectorAll('input[type="range"]'), slider.shadowRoot!.querySelector('input')!].map(direction),
      };
    } finally { answer.remove(); picker.remove(); slider.remove(); notices.remove(); }
  });
  expect(actual).toEqual({ links: ['../guide'], unsafe: false, target: '_blank', rel: 'noopener noreferrer', hidden: true, cleared: true, tracks: ['to left', 'to left', 'right'] });
});

test('modal surfaces defer queued opens while detached and reopen once when attached', async () => {
  for (const tag of ['pm-dialog', 'pm-drawer', 'pm-command'] as const) {
    const result = await page.evaluate(async (name) => {
      const el = document.createElement(name);
      let opened = 0;
      el.addEventListener('pm-open', () => opened++);
      document.body.append(el);
      try {
        await el.updateComplete;
        el.open = true;
        el.remove();
        await el.updateComplete;
        const modal = () => el.shadowRoot?.querySelector('dialog')?.matches(':modal');
        const detached = [modal(), opened];
        document.body.append(el);
        await el.updateComplete;
        const attached = [modal(), opened];
        el.remove();
        document.body.append(el);
        await el.updateComplete;
        return { detached, attached, moved: [modal(), opened] };
      } finally { el.remove(); }
    }, tag);
    expect(result, tag).toEqual({ detached: [false, 0], attached: [true, 1], moved: [true, 1] });
  }
});

test('list rows follow the frame, separators and theme through hover, focus and live edits', async () => {
  const list = page.locator('#row-shape');
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', `<pm-list id="row-shape" bordered divided label="Files" dir="rtl"
      style="--pm-radius-surface: 22px; --pm-radius-control: 8px; --pm-space-1: 4px; --pm-border-width: 2px">
      <pm-list-item hidden heading="Hidden"></pm-list-item>
      <pm-list-item interactive heading="First"></pm-list-item>
      <pm-list-item disabled interactive heading="Middle"></pm-list-item>
      <pm-list-item selected interactive heading="Last"><button slot="swipe-end">Remove</button></pm-list-item>
    </pm-list>`);
  });
  const rows = list.locator('pm-list-item:not([hidden])');
  const corners = () => rows.locator('.pm-list-item').evaluateAll(els => els.map(el => getComputedStyle(el).borderRadius));
  try {
    await updated(page);
    await rows.first().hover();
    expect(await list.locator('.pm-list').evaluate(el => getComputedStyle(el).borderRadius)).toBe('22px');
    expect(await corners()).toEqual(['16px 16px 0px 0px', '0px', '0px 0px 16px 16px']);
    await rows.first().locator('button').focus();
    expect(await rows.first().locator('button').evaluate(el => getComputedStyle(el).borderRadius)).toBe('16px 16px 0px 0px');
    expect(await list.locator('.pm-list-swipe').evaluate(el => getComputedStyle(el).borderRadius)).toBe('0px 0px 16px 16px');
    await rows.first().evaluate(el => el.remove());
    await rows.first().evaluate(el => el.remove());
    expect(await corners()).toEqual(['16px']);
    await list.evaluate(el => el.style.setProperty('--pm-radius-surface', '2px'));
    expect(await corners()).toEqual(['0px']);
    await list.evaluate(el => el.removeAttribute('divided'));
    await updated(page);
    expect(await corners()).toEqual(['8px']);
  } finally { await list.evaluate(el => el.remove()); }
});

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

/**
 * The block editor's handle has got to a block: it is level with the block's first line and has stood still for three
 * frames. Its name changes at once and it slides there from a later frame on, so the name alone does not say where it
 * is. A hover() or click() that finds it moving tries again after scrolling it to the window's edge, and the page
 * moving under a pointer that stays where it is puts another block under it.
 */
const handleBeside = (block: string) => page.evaluate((selector) => new Promise<void>((done, fail) => {
  const end = performance.now() + 10_000;
  let last = Number.NaN, still = 0;
  const frame = () => {
    const handle = document.querySelector('#be .pm-be-handle')?.getBoundingClientRect();
    const at = document.querySelector(selector)?.getBoundingClientRect();
    const middle = handle ? (handle.top + handle.bottom) / 2 : Number.NaN;
    const level = !!at && middle > at.top && middle < at.bottom;
    still = level && handle?.top === last ? still + 1 : 0;
    last = handle?.top ?? Number.NaN;
    if (still >= 3) done();
    else if (performance.now() > end) fail(new Error(`the handle is not beside ${selector}: its middle is at ${middle}, the block from ${at?.top} to ${at?.bottom}`));
    else requestAnimationFrame(frame);
  };
  frame();
}), block);

describe('components', () => {
  test('segmented: click, arrows skip disabled, form value', async () => {
    await page.locator('#seg pm-segment[value="list"]').click();
    expect(await prop('seg', 'value')).toBe('list');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    expect(await prop('seg', 'value')).toBe('cal');
    expect(await page.evaluate(() => document.activeElement?.getAttribute('value'))).toBe('cal');
    await page.locator('#seg pm-segment[value="list"]').press('Space');
    expect((await formData()).view).toEqual(['list']);
    await page.locator('#seg pm-segment[value="cal"]').press('Enter');
    expect((await formData()).view).toEqual(['cal']);
  });

  test('input: clear button, password reveal, counter, measured prefix', async () => {
    const inp = page.locator('#inp input');
    await inp.fill('hello');
    expect(await page.locator('#inp .pm-input-counter').textContent()).toContain('5 / 10');
    await listen('inp', 'pm-clear');
    // Stable means the same box on two frames in a row; a busy machine's WebKit draws frames late, so allow longer.
    await page.locator('#inp [part="clear"]').click({ timeout: 15_000 });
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
    // A real paste (a made-up paste event carries no text in Firefox).
    await copyText(page, '9-8 7');
    await page.evaluate(() => document.getElementById('pin')!.shadowRoot!.querySelectorAll('input')[1]!.focus());
    await page.keyboard.press('ControlOrMeta+v');
    await eventually(async () => expect(await prop('pin', 'value')).toBe('1987'));
    expect(await got('pm-complete')).toEqual({ value: '1987' });
    expect((await formData()).code).toEqual(['1987']);
    // A separator only where it splits the boxes into equal groups: none for 3 on four boxes, one for 2.
    const seps = (n: number) => page.evaluate(async (s) => {
      const el = document.getElementById('pin') as HTMLElement & { separator?: number; updateComplete: Promise<unknown> };
      el.separator = s; await el.updateComplete;
      return el.shadowRoot!.querySelectorAll('.pm-pin-sep').length;
    }, n);
    expect(await seps(3)).toBe(0);
    expect(await seps(2)).toBe(1);
    expect(await seps(4)).toBe(0);
    await page.evaluate(() => { (document.getElementById('pin') as HTMLElement & { separator?: number | undefined }).separator = undefined; });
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

  test('combobox links: the current link is the value, hints show, choosing one follows it unless pm-change is cancelled', async () => {
    const input = page.locator('#cbl input');
    // aria-current marks the choice; the field shows its text.
    expect(await prop('cbl', 'value')).toBe('2');
    expect(await input.inputValue()).toBe('Version 2');
    await input.click();
    expect(await page.locator('#cbl .pm-option-hint').evaluateAll((els) => els.map((e) => e.textContent!.trim()))).toEqual(['Latest', 'Older', 'Older']);
    await input.fill('3');
    expect(await page.locator('#cbl [role="option"]').count()).toBe(1);
    await listen('cbl', 'pm-change');
    await page.keyboard.press('Enter');
    expect(await got('pm-change')).toEqual({ value: '3', values: ['3'] });
    await page.waitForFunction(() => location.hash === '#v3');
    // Cancelled: the page opens it itself (a router's navigate()), so the link is not clicked.
    await page.evaluate(() => document.getElementById('cbl')!.addEventListener('pm-change', (e) => e.preventDefault(), { once: true }));
    await input.click();
    await page.locator('#cbl [role="option"]', { hasText: 'Version 1' }).click();
    expect(await prop('cbl', 'value')).toBe('1');
    expect(await page.evaluate(() => location.hash)).toBe('#v3');
    // The page moves aria-current (the next page's markup): without a value attribute, the choice follows it.
    await page.evaluate(() => {
      const links = document.querySelectorAll('#cbl > a');
      links[1]!.removeAttribute('aria-current');
      links[0]!.setAttribute('aria-current', 'page');
    });
    await page.waitForFunction(() => (document.getElementById('cbl') as HTMLElement & { value: string }).value === '3');
    await page.evaluate(() => { history.replaceState(null, '', location.pathname); });
  });

  test('combobox links: data-group lists them under their headings, and a search keeps the heading of what matches', async () => {
    await page.evaluate(() => {
      const box = document.createElement('div');
      box.id = 'cbg-box';
      box.innerHTML = `<pm-combobox id="cbg" label="Go to"><a href="#home" data-group="Site">Home</a><a href="#intro" data-group="Guide">Introduction</a><a href="#install" data-group="Guide">Install</a><a href="#api" data-group="Reference">API</a></pm-combobox>`;
      document.body.append(box);
    });
    const input = page.locator('#cbg input');
    await input.click();
    const groups = () => page.locator('#cbg .pm-listbox-group').evaluateAll((els) => els.map((e) => e.textContent!.trim()));
    await eventually(async () => expect(await groups()).toEqual(['Site', 'Guide', 'Reference']));
    await input.fill('inst');
    await eventually(async () => expect(await groups()).toEqual(['Guide']));
    expect(await page.locator('#cbg .pm-option-label').evaluateAll((els) => els.map((e) => e.textContent!.trim()))).toEqual(['Install']);
    await page.keyboard.press('Escape');
    await page.evaluate(() => document.getElementById('cbg-box')!.remove());
  });

  test('toc: marks the section being read, slides its indicator, follows rewritten links, and collapses to a disclosure', async () => {
    await page.evaluate(async () => {
      const box = document.createElement('section');
      box.id = 'toc-box';
      box.innerHTML = `<pm-toc id="toc" label="On this page"><nav class="pm-toc" aria-label="On this page"><a href="#toc-a">Alpha</a><a href="#toc-b">Beta</a><a href="#toc-c" data-level="3">Gamma</a></nav></pm-toc>
        <h2 id="toc-a" style="block-size: 120vh">Alpha</h2><h2 id="toc-b" style="block-size: 120vh">Beta</h2><h2 id="toc-c" style="block-size: 120vh">Gamma</h2>`;
      document.body.append(box);
      // The section in view is marked, and told, as the first frame begins.
      await new Promise((begun) => requestAnimationFrame(begun));
    });
    const current = () => page.evaluate(() => [...document.querySelectorAll('#toc a[aria-current]')].map((a) => `${a.getAttribute('href')} ${a.getAttribute('aria-current')}`));
    await listen('toc', 'pm-change');
    await page.evaluate(() => document.getElementById('toc-b')!.scrollIntoView());
    await page.waitForFunction(() => document.querySelector('#toc a[href="#toc-b"]')?.getAttribute('aria-current') === 'location');
    expect(await current()).toEqual(['#toc-b location']);
    expect(await got('pm-change')).toEqual({ id: 'toc-b' });
    // The indicator is drawn at the current link: the list says where, with the link's offset and height.
    const ind = await page.evaluate(() => {
      const list = document.getElementById('toc')!.shadowRoot!.querySelector<HTMLElement>('.pm-toc-list')!;
      const link = document.querySelector<HTMLElement>('#toc a[href="#toc-b"]')!;
      return { on: list.hasAttribute('data-indicator'), y: list.style.getPropertyValue('--_ind-y'), top: `${link.offsetTop}px`, h: list.style.getPropertyValue('--_ind-h') };
    });
    expect(ind.on).toBe(true);
    expect(ind.h).not.toBe('');
    // A router rewrites the list (the next article): the new links are followed and the section in view marked.
    await page.evaluate(() => {
      document.querySelector('#toc nav')!.innerHTML = '<a href="#toc-b">Beta again</a><a href="#toc-c">Gamma again</a>';
    });
    await page.waitForFunction(() => document.querySelector('#toc a[href="#toc-b"]')?.getAttribute('aria-current') === 'location');
    // Collapsed: one button names the list and the section being read; it opens the links, and a link closes it.
    await page.evaluate(() => document.getElementById('toc')!.setAttribute('collapse', ''));
    const toggle = page.locator('#toc').locator('button[part="toggle"]');
    await toggle.waitFor();
    expect(await toggle.getAttribute('aria-expanded')).toBe('false');
    expect(await toggle.locator('.pm-toc-toggle-label').textContent()).toBe('On this page');
    expect(await toggle.locator('.pm-toc-toggle-current').textContent()).toBe('Beta again');
    expect(await page.evaluate(() => document.getElementById('toc')!.matches(':state(collapsed)'))).toBe(true);
    expect(await page.locator('#toc a[href="#toc-c"]').isVisible()).toBe(false);
    await toggle.click();
    expect(await toggle.getAttribute('aria-expanded')).toBe('true');
    expect(await prop('toc', 'open')).toBe(true);
    await page.locator('#toc a[href="#toc-c"]').click();
    expect(await prop('toc', 'open')).toBe(false);
    // A media query that does not match: the list again.
    await page.evaluate(() => document.getElementById('toc')!.setAttribute('collapse', '(width < 1px)'));
    await page.locator('#toc a[href="#toc-b"]').waitFor();
    expect(await page.locator('#toc').locator('button[part="toggle"]').count()).toBe(0);
    await page.evaluate(() => { document.getElementById('toc-box')!.remove(); history.replaceState(null, '', location.pathname); scrollTo(0, 0); });
  });

  test('nav filter: narrows links by their text and group, hides empty groups, says how many, and takes the keys', async () => {
    await page.evaluate(() => {
      const box = document.createElement('section');
      box.id = 'nf-box';
      box.innerHTML = `<pm-nav-filter id="nf" label="Filter pages" shortcut="/" count-label="{count} of {total} pages" empty-label="No pages match"><nav class="pm-nav" aria-label="Pages">
        <div class="pm-nav-group" data-labelled><p class="pm-nav-heading">Start</p><ul class="pm-nav-list" role="list">
          <li class="pm-nav-item"><a class="pm-nav-link" href="#nf-install">Install</a></li><li class="pm-nav-item"><a class="pm-nav-link" href="#nf-first">First page</a></li></ul></div>
        <div class="pm-nav-group" data-labelled><p class="pm-nav-heading">Data</p><ul class="pm-nav-list" role="list">
          <li class="pm-nav-item"><a class="pm-nav-link" href="#nf-forms">Forms</a></li><li class="pm-nav-item" hidden><a class="pm-nav-link" href="#nf-secret">Hidden by the page</a></li><li class="pm-nav-item"><a class="pm-nav-link" href="#nf-load">Loading pages</a></li></ul></div>
      </nav></pm-nav-filter>`;
      document.body.prepend(box);
    });
    const shown = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#nf a')].filter((a) => a.checkVisibility()).map((a) => a.textContent));
    const input = page.locator('#nf input');
    const status = page.locator('#nf [part="status"]');
    expect(await shown()).toEqual(['Install', 'First page', 'Forms', 'Loading pages']);
    await listen('nf', 'pm-filter');
    await input.fill('page');
    expect(await got('pm-filter')).toEqual({ value: 'page', count: 2, total: 4 });
    expect(await shown()).toEqual(['First page', 'Loading pages']);
    expect(await status.textContent()).toBe('2 of 4 pages');
    // The words are marked where the browser has the highlight API.
    expect(await page.evaluate(() => !('highlights' in CSS) || CSS.highlights.has('pm-nav-filter'))).toBe(true);
    // A group's name finds all its links; a group with none left is hidden.
    await input.fill('data');
    expect(await shown()).toEqual(['Forms', 'Loading pages']);
    expect(await page.locator('#nf .pm-nav-group').first().isVisible()).toBe(false);
    // Every word must match, in the link or its group.
    await input.fill('start inst');
    expect(await shown()).toEqual(['Install']);
    await input.fill('zzz');
    expect(await status.textContent()).toBe('No pages match');
    await page.locator('#nf').locator('button[part="clear"]').click();
    expect(await input.inputValue()).toBe('');
    expect(await shown()).toEqual(['Install', 'First page', 'Forms', 'Loading pages']);
    // What the page hid itself stays hidden when the filter lets go.
    expect(await page.locator('#nf a[href="#nf-secret"]').isVisible()).toBe(false);
    // A rewritten list (a router morphing the next page) is filtered again at once.
    await input.fill('forms');
    await page.evaluate(() => { document.querySelector('#nf a[href="#nf-install"]')!.closest('li')!.removeAttribute('hidden'); });
    await page.waitForFunction(() => !document.querySelector<HTMLElement>('#nf a[href="#nf-install"]')!.checkVisibility());
    // Keys: Down to the first link left, Escape back to the field and again to empty it.
    await input.focus();
    await input.fill('page');
    await page.keyboard.press('ArrowDown');
    expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('First page');
    await page.keyboard.press('ArrowDown');
    expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Loading pages');
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => document.getElementById('nf')!.shadowRoot!.activeElement?.localName)).toBe('input');
    await page.keyboard.press('Escape');
    expect(await input.inputValue()).toBe('');
    // Enter opens the first link left; the shortcut focuses the field unless one is being typed in.
    await input.fill('forms');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => location.hash === '#nf-forms');
    await page.locator('#nf a[href="#nf-forms"]').focus();
    await page.keyboard.press('/');
    expect(await page.evaluate(() => document.getElementById('nf')!.shadowRoot!.activeElement?.localName)).toBe('input');
    await page.evaluate(() => { document.getElementById('nf-box')!.remove(); history.replaceState(null, '', location.pathname); });
    expect(await page.evaluate(() => !('highlights' in CSS) || !CSS.highlights.has('pm-nav-filter'))).toBe(true);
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
    await eventually(async () => expect(await page.evaluate(() => (document.getElementById('dp')!.shadowRoot!.activeElement as Element | null)?.tagName)).toBe('PM-CALENDAR'));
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
    await eventually(async () => {
      expect(await got('pm-change')).toEqual({ index: 1 });
      expect(await page.locator('#car .pm-carousel-dot[aria-current="true"]').getAttribute('aria-label')).toBe('Slide 2 of 3');
    });
  });

  test('carousel: a slide keeps what it is, and a group around it says which one it is', async () => {
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', `<div id="slides" style="inline-size: 20rem"><pm-carousel id="car-kinds" label="Featured" hide-controls hide-dots>
        <img alt="A red shoe" width="200" height="40"><a href="#shoe">Red shoe, 40 euro</a><button type="button">Buy both</button><div aria-label="Summer sale">All at half price</div><section><h3>News</h3></section></pm-carousel>
        <pm-carousel id="car-other" label="Other" hide-controls hide-dots><p>One</p></pm-carousel></div>`);
    });
    const tree = async (id: string) => (await page.locator(`#${id}`).ariaSnapshot()).split('\n').map((line) => line.trim().replace(/^- /, '').replace(/:$/, '')).filter((line) => !line.startsWith('/url'));
    const kinds = ['region "Featured"', 'group "1 of 5"', 'img "A red shoe"', 'group "2 of 5"', 'link "Red shoe, 40 euro"', 'group "3 of 5"', 'button "Buy both"', 'group "Summer sale": All at half price', 'group "5 of 5"', 'heading "News" [level=3]'];
    await eventually(async () => expect(await tree('car-kinds')).toEqual(kinds));
    if (BROWSER === 'chromium') {
      // The same from the browser itself: what a screen reader is given.
      const cdp = await page.context().newCDPSession(page);
      const root = await cdp.send('Runtime.evaluate', { expression: 'document.getElementById("car-kinds")' });
      const { nodes } = await cdp.send('Accessibility.queryAXTree', { objectId: root.result.objectId! });
      const said = nodes.filter((n) => !n.ignored && ['group', 'image', 'link', 'button', 'heading'].includes(String(n.role?.value)))
        .map((n) => [n.role?.value, n.name?.value, n.properties?.find((p) => String(p.name) === 'roledescription')?.value.value].filter(Boolean).join(' '));
      expect(said).toEqual(['group 1 of 5 slide', 'image A red shoe', 'group 2 of 5 slide', 'link Red shoe, 40 euro', 'group 3 of 5 slide', 'button Buy both', 'group Summer sale slide', 'group 5 of 5 slide', 'heading News']);
      await cdp.detach();
    }
    // Nothing of the app's own is written over: a slide only gets the name of its slot.
    const attributes = () => page.evaluate(() => [...document.querySelectorAll('#car-kinds > *')].map((s) => s.getAttributeNames().filter((n) => n !== 'slot').join(' ')));
    expect(await attributes()).toEqual(['alt width height', 'href', 'type', 'aria-label', '']);

    // Slides that come, go and change places: the groups follow, in the order of the page.
    const order = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#car-kinds > *')].sort((a, b) => a.offsetLeft - b.offsetLeft).map((s) => s.localName));
    await page.evaluate(() => {
      const car = document.getElementById('car-kinds')!;
      car.prepend(car.querySelector('section')!, Object.assign(document.createElement('p'), { textContent: 'New' }));
      car.querySelector('div')!.setAttribute('aria-label', 'Winter sale');
      document.getElementById('car-other')!.append(car.querySelector('a')!);
      document.getElementById('slides')!.append(car.querySelector('button')!);
    });
    await eventually(async () => {
      expect(await tree('car-kinds')).toEqual(['region "Featured"', 'group "1 of 4"', 'heading "News" [level=3]', 'group "2 of 4"', 'paragraph: New', 'group "3 of 4"', 'img "A red shoe"', 'group "Winter sale": All at half price']);
      expect(await tree('car-other')).toEqual(['region "Other"', 'group "1 of 2"', 'paragraph: One', 'group "2 of 2"', 'link "Red shoe, 40 euro"']);
    });
    expect(await order()).toEqual(['section', 'p', 'img', 'div']);
    // A slide that left is its own again; a name that a library takes away (a page patched in place) comes back.
    expect(await page.locator('#slides > button').getAttribute('slot')).toBeNull();
    await page.evaluate(() => document.querySelector('#car-kinds > section')!.removeAttribute('slot'));
    await eventually(async () => expect((await tree('car-kinds')).slice(0, 3)).toEqual(['region "Featured"', 'group "1 of 4"', 'heading "News" [level=3]']));
    expect(await order()).toEqual(['section', 'p', 'img', 'div']);
    await page.evaluate(() => document.getElementById('slides')!.remove());
  });

  test('carousel autoplay: moves on, Play / Pause with icons, stops on keyboard focus, Home / End, off with reduced motion', async () => {
    const car = page.locator('#car-auto');
    await car.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    const index = () => car.locator('.pm-carousel-dot[aria-current="true"]').getAttribute('aria-label');
    const pause = car.locator('[part="pause"]');
    expect(await pause.getAttribute('aria-label')).toBe('Pause slides');
    expect(await pause.locator('svg').count()).toBe(1);
    expect((await pause.textContent())!.trim()).toBe('');
    // Its names can be changed (another language).
    await car.evaluate((el) => { el.setAttribute('pause-label', 'Pausar'); el.setAttribute('play-label', 'Reproducir'); });
    expect(await pause.getAttribute('aria-label')).toBe('Pausar');
    await car.evaluate((el) => { el.setAttribute('paused', ''); });
    expect(await pause.getAttribute('aria-label')).toBe('Reproducir');
    await car.evaluate((el) => { el.removeAttribute('paused'); el.removeAttribute('pause-label'); el.removeAttribute('play-label'); });
    // goTo updates the dot before the native smooth scroll. Clicking during that scroll can cancel it in Firefox.
    await page.waitForFunction(() => {
      const car = document.querySelector('#car-auto');
      const track = car?.shadowRoot?.querySelector('[part="track"]');
      const first = car?.children[0];
      const second = car?.children[1];
      return track && first instanceof HTMLElement && second instanceof HTMLElement &&
        Math.abs(track.scrollLeft - (second.offsetLeft - first.offsetLeft)) < 2;
    }, null, { timeout: 5000 });
    expect(await index()).toBe('Slide 2 of 3');
    // Pause: the attribute, the event and the button's name follow; nothing moves.
    await listen('car-auto', 'pm-toggle');
    await pause.click();
    expect(await got('pm-toggle')).toEqual({ paused: true });
    expect(await car.getAttribute('paused')).toBe('');
    expect(await pause.getAttribute('aria-label')).toBe('Play slides');
    const at = await index();
    await page.mouse.move(0, 0);
    // A fixed wait, on purpose: this shows that a paused carousel does NOT move on (it would have, in this time).
    await page.waitForTimeout(2200);
    expect(await index()).toBe(at);
    // Play from code, then keyboard focus into the slides stops it for good.
    await car.evaluate((el: HTMLElement & { play(): void }) => el.play());
    expect(await car.getAttribute('paused')).toBeNull();
    // From the Play / Pause button back into the slides with the keyboard. (Safari does not focus a button it
    // clicks, so focus it as a keyboard user would have.)
    await pause.focus();
    await page.keyboard.press('Shift+Tab');
    // WebKit's Tab skips a scroll area with tabindex (its own setting, "Press Tab to highlight each item"); move
    // there after the key press, still as keyboard focus.
    if (process.env.BROWSER === 'webkit') await car.evaluate((el) => (el.shadowRoot!.querySelector('[part="track"]') as HTMLElement).focus());
    expect(await car.evaluate((el) => el.shadowRoot!.activeElement?.getAttribute('part'))).toBe('track');
    expect(await car.getAttribute('paused')).toBe('');
    await page.keyboard.press('End');
    const settle = (want: string) => page.waitForFunction((w) => document.querySelector('#car-auto')!.shadowRoot!.querySelector('.pm-carousel-dot[aria-current="true"]')?.getAttribute('aria-label') === w, want, { timeout: 3000 }).catch(() => undefined);
    await settle('Slide 3 of 3');
    expect(await index()).toBe('Slide 3 of 3');
    await car.locator('[part="track"]').press('Home');
    await settle('Slide 1 of 3');
    expect(await index()).toBe('Slide 1 of 3');
    // Reduced motion: no autoplay, so no button to pause it.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const btn = (n: number) => page.waitForFunction((k) => document.querySelector('#car-auto')!.shadowRoot!.querySelectorAll('[part="pause"]').length === k, n, { timeout: 3000 });
    await btn(0);
    expect(await pause.count()).toBe(0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await btn(1);
    expect(await pause.count()).toBe(1);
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
      // Rows scroll under the header and the pinned row, never over them: the pinned row (sticky as a whole row) sticks
      // right under the whole header (a name registered elsewhere as not inherited once stopped its offset), and the
      // header and filter cells are opaque under their quiet fill, also where that fill is see-through.
      const under = await page.evaluate(() => {
        const root = document.getElementById('dt2')!.shadowRoot!;
        const head = (root.querySelector('table.pm-table') as HTMLTableElement).tHead!.getBoundingClientRect().height;
        const alpha = (sel: string) => { const c = getComputedStyle(root.querySelector(sel)!).backgroundColor; const m = c.match(/\/\s*([\d.]+)\)|rgba\([^)]*,\s*([\d.]+)\)/); return m ? Number(m[1] ?? m[2]) : 1; };
        return { top: parseFloat(getComputedStyle(root.querySelector('tbody.pm-dt-pinned tr')!).insetBlockStart), head, th: alpha('thead th'), filter: root.querySelector('.pm-dt-filters td') ? alpha('.pm-dt-filters td') : 1 };
      });
      expect(Math.abs(under.top - under.head)).toBeLessThan(1);
      expect([under.th, under.filter]).toEqual([1, 1]);
    });

    test('row hover pauses while the rows scroll, so it does not ride along and jump', async () => {
      const row = dt2().locator('tbody:not(.pm-dt-pinned) tr[data-key="INV-1"]');
      const bg = () => row.evaluate((tr) => getComputedStyle(tr).backgroundColor);
      const plain = await bg();
      await row.hover();
      // Getting there may scroll the page, which pauses hover too; wait for that to settle.
      await page.waitForFunction(() => !document.getElementById('dt2')!.shadowRoot!.querySelector('[part="scroll"][data-scrolling]'));
      const hovered = await bg();
      expect(hovered).not.toBe(plain);
      // A scroll marks the area; the hover style steps aside until 150 ms after the last scroll event.
      await dt2().locator('[part="scroll"]').evaluate((el) => el.dispatchEvent(new Event('scroll')));
      expect(await dt2().locator('[part="scroll"]').getAttribute('data-scrolling')).toBe('');
      expect(await bg()).toBe(plain);
      await page.waitForFunction(() => !document.getElementById('dt2')!.shadowRoot!.querySelector('[part="scroll"][data-scrolling]'));
      expect(await bg()).toBe(hovered);
      // The page scrolling the rows past a still pointer pauses it as well.
      await page.evaluate(() => window.dispatchEvent(new Event('scroll')));
      expect(await dt2().locator('[part="scroll"]').getAttribute('data-scrolling')).toBe('');
      expect(await bg()).toBe(plain);
      await page.waitForFunction(() => !document.getElementById('dt2')!.shadowRoot!.querySelector('[part="scroll"][data-scrolling]'));
      expect(await bg()).toBe(hovered);
      await page.mouse.move(0, 0);
    });

    test('max-height scrolls inside a wide table, and cards in a narrow one flow with the page', async () => {
      const box = () => dt2().locator('[part="scroll"]').evaluate((el) => ({ limit: getComputedStyle(el).maxBlockSize, scrolls: el.scrollHeight > el.clientHeight + 1 }));
      await page.evaluate(() => { const el = document.getElementById('dt2')!; el.setAttribute('max-height', '6rem'); });
      await eventually(async () => expect(await box()).toEqual({ limit: '96px', scrolls: true }));
      await page.evaluate(() => { document.getElementById('dt2')!.style.maxInlineSize = '24rem'; });
      await eventually(async () => expect(await box()).toEqual({ limit: 'none', scrolls: false }));
      await page.evaluate(() => { const el = document.getElementById('dt2')!; el.removeAttribute('max-height'); el.style.maxInlineSize = '56rem'; });
      await updated(dt2());
      // Over the limit by less than a wheel notch: shown whole, no sliver of inner scroll to swallow the wheel.
      const full = await dt2().locator('[part="scroll"]').evaluate((el) => el.scrollHeight);
      await page.evaluate((h) => document.getElementById('dt2')!.setAttribute('max-height', `${h - 60}px`), full);
      await eventually(async () => expect(await dt2().locator('[part="scroll"]').evaluate((el) => [el.hasAttribute('data-fit'), el.scrollHeight > el.clientHeight + 1])).toEqual([true, false]));
      await page.evaluate((h) => document.getElementById('dt2')!.setAttribute('max-height', `${h - 200}px`), full);
      await eventually(async () => expect(await dt2().locator('[part="scroll"]').evaluate((el) => [el.hasAttribute('data-fit'), el.scrollHeight > el.clientHeight + 1])).toEqual([false, true]));
      await page.evaluate(() => document.getElementById('dt2')!.removeAttribute('max-height'));
    });

    test('the table has no stray overflow, and a new sort starts at the top', async () => {
      const area = dt2().locator('[part="scroll"]');
      // The last column's resize handle stays inside: nothing makes the area scroll sideways past the table itself
      // (a 4px scroll, a scrollbar with classic scrollbars). Whether the columns fit depends on the fonts installed.
      // Read once the motion of the previous test has settled: a part mid-transition counts as overflow.
      await eventually(async () => expect(await area.evaluate((el) => el.scrollWidth - Math.max(el.clientWidth, Math.ceil(el.querySelector('table')!.getBoundingClientRect().width)))).toBeLessThanOrEqual(0));
      await page.evaluate(() => document.getElementById('dt2')!.setAttribute('max-height', '6rem'));
      await eventually(async () => expect(await area.evaluate((el) => el.scrollHeight > el.clientHeight + 1)).toBe(true));
      await area.evaluate((el) => { el.scrollTop = 60; });
      await dt2().locator('thead th[data-col] button.pm-sort').first().click();
      await eventually(async () => expect(await area.evaluate((el) => el.scrollTop)).toBe(0));
      await dt2().locator('thead th[data-col] button.pm-sort').first().click();
      await dt2().locator('thead th[data-col] button.pm-sort').first().click();
      await page.evaluate(() => document.getElementById('dt2')!.removeAttribute('max-height'));
    });

    test('search, select filter and number range filter', async () => {
      await dt2().locator('.pm-dt-search input').fill('init');
      expect(await ids()).toEqual(['INV-3']);
      await dt2().locator('.pm-dt-search input').fill('');
      // The select filter opens Prismora's list (not the platform's menu): by pointer, then by keyboard.
      const choice = dt2().locator('.pm-dt-filters .pm-dt-select');
      await choice.click();
      expect(await choice.getAttribute('aria-expanded')).toBe('true');
      expect(await dt2().locator('[role="listbox"] [role="option"]').first().textContent()).toContain('All');
      await dt2().locator('[role="option"]', { hasText: 'EMEA' }).click();
      expect(await ids()).toEqual(['INV-1', 'INV-2']);
      expect(await choice.textContent()).toContain('EMEA');
      expect(await choice.getAttribute('aria-expanded')).toBe('false');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Home');
      await page.keyboard.press('Enter');
      expect(await choice.textContent()).toContain('All');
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

    test('restored column order ignores duplicates and retired keys, keeps pins and includes new columns', async () => {
      const restored = await page.evaluate(async () => {
        const table = document.querySelector<PmDataTable>('#dt2');
        if (!table) throw new Error('Missing invoice table');
        const keys = () => table.visibleColumns.map((c) => c.key);
        try {
          table.state = { order: ['owner', 'retired', 'owner', 'customer'], hidden: ['extra'] };
          await table.updateComplete;
          const initial = keys();
          const options = table.shadowRoot?.querySelectorAll('#col-picker input').length;
          table.moveColumn('owner', 'retired');
          table.moveColumn('region', 'customer');
          const moved = keys();
          table.state = { hidden: table.columns.map((c) => c.key).filter((k) => k !== 'owner') };
          await table.updateComplete;
          const last = table.shadowRoot?.querySelectorAll('#col-picker input:checked:disabled').length;
          return { initial, options, moved, last };
        } finally { table.resetColumns(); }
      });
      expect(restored).toEqual({
        initial: ['id', 'owner', 'customer', 'region', 'note', 'amount'],
        options: 7,
        moved: ['id', 'owner', 'region', 'customer', 'note', 'amount'],
        last: 1,
      });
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

    test('a cell with options edits in Prismora\'s list: it opens with the editor, a choice saves, Escape cancels', async () => {
      await page.keyboard.press('ArrowRight');
      const active = () => page.evaluate(() => (document.getElementById('dt2')!.shadowRoot!.activeElement as HTMLElement)?.dataset.col);
      expect(await active()).toBe('owner');
      await listen('dt2', 'pm-cell-edit');
      await page.keyboard.press('Enter');
      const editor = dt2().locator('.pm-dt-editor');
      expect(await editor.getAttribute('role')).toBe('combobox');
      expect(await editor.getAttribute('aria-expanded')).toBe('true');
      expect(await dt2().locator('[role="option"][aria-selected="true"]').textContent()).toContain('Bo');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      expect(await got('pm-cell-edit')).toMatchObject({ key: 'owner', value: 'Cy', previous: 'Bo' });
      expect(await dt2().locator('tr[data-key="INV-2"] td[data-col="owner"]').textContent()).toBe('Cy');
      expect(await active()).toBe('owner');
      // Escape leaves it as it was.
      await page.keyboard.press('Enter');
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('Escape');
      expect(await dt2().locator('.pm-dt-editor').count()).toBe(0);
      expect(await dt2().locator('tr[data-key="INV-2"] td[data-col="owner"]').textContent()).toBe('Cy');
      // Back where the next test expects the focus.
      await page.keyboard.press('ArrowLeft');
    });

    test('Space selects, Shift+click selects a range; group-by and expandable rows', async () => {
      await listen('dt2', 'pm-selection-change');
      await page.keyboard.press('Space');
      expect(await got('pm-selection-change')).toMatchObject({ keys: ['INV-2'] });
      await listen('dt2', 'pm-selection-change');
      await dt2().locator('tbody:not(.pm-dt-pinned) tr[data-key="INV-4"] .pm-select-cell input').click({ modifiers: ['Shift'] });
      expect(((await got('pm-selection-change')) as { keys: string[] }).keys.sort()).toEqual(['INV-2', 'INV-3', 'INV-4']);
      await set(`t.clearSelection(); t.groupBy = 'region';`);
      await eventually(async () => expect(await dt2().locator('.pm-dt-group').count()).toBe(2));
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
    const table = page.locator('#bt');
    const price = table.locator('tbody tr').first().locator('td').nth(1);
    // The fixture is en-GB. A dollar amount there must identify the currency's country.
    expect(await price.textContent()).toBe('US$0.00');
    await table.evaluate((el) => el.setAttribute('locale', 'en-US'));
    await updated(table);
    expect(await price.textContent()).toBe('$0.00');
    await table.evaluate((el) => el.removeAttribute('locale'));
    await updated(table);
    expect(await price.textContent()).toBe('US$0.00');
  });

  test('data table: unpinning keeps the checkbox column full width and opaque', async () => {
    const dt = page.locator('#dt2');
    const probe = () => dt.evaluate((e) => {
      const td = e.shadowRoot!.querySelector<HTMLElement>('tbody:not(.pm-dt-pinned) tr td.pm-select-cell')!;
      return { w: Math.round(td.getBoundingClientRect().width), bg: getComputedStyle(td).backgroundColor };
    });
    const before = await probe();
    await dt.evaluate((e) => (e as unknown as { pinColumn(k: string, p: null): void }).pinColumn('id', null));
    await updated(dt);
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

  test('stat: a number keeps its order on a right-to-left page', async () => {
    const r = await page.evaluate(async () => {
      const host = document.createElement('div'); host.dir = 'rtl';
      host.innerHTML = '<pm-stat label="Revenue" value="$48.2k" delta="+12.5%"></pm-stat>';
      document.body.append(host);
      const stat = host.firstElementChild as HTMLElement & { updateComplete: Promise<unknown> };
      await stat.updateComplete;
      // Where the first and the last character of a text are drawn.
      const ends = (selector: string) => {
        const text = [...[...stat.shadowRoot!.querySelector(selector)!.querySelectorAll('bdi')].at(-1)!.childNodes].find((n) => n.nodeType === 3) as Text;
        const at = (i: number) => { const range = document.createRange(); range.setStart(text, i); range.setEnd(text, i + 1); return range.getBoundingClientRect().left; };
        return at(0) < at(text.length - 1);
      };
      const out = { value: ends('.pm-stat-value'), delta: ends('.pm-stat-delta') };
      host.remove();
      return out;
    });
    expect(r).toEqual({ value: true, delta: true });
  });

  test('tabs: the panel of every tab is drawn when its tab is chosen', async () => {
    // Two tabs, then three: with one hidden panel Chrome 158 never drew it (it had no slot), so the second tab
    // of every pair of tabs was empty.
    const r = await page.evaluate(async () => {
      const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
      const out: Record<string, boolean[]> = {};
      for (const n of [2, 3]) {
        const host = document.createElement('div');
        host.innerHTML = `<pm-tabs label="Probe">${Array.from({ length: n }, (_, i) => `<pm-tab>Tab ${i}</pm-tab>`).join('')}${Array.from({ length: n }, (_, i) => `<pm-tab-panel><p>Panel ${i}</p></pm-tab-panel>`).join('')}</pm-tabs>`;
        document.body.append(host);
        const tabs = host.firstElementChild as HTMLElement & { selected: number; updateComplete: Promise<unknown> };
        await tabs.updateComplete; await wait(80);
        const seen: boolean[] = [];
        for (let i = 0; i < n; i++) {
          tabs.selected = i; await tabs.updateComplete; await wait(40);
          const panels = [...tabs.querySelectorAll('pm-tab-panel')];
          // Only the chosen panel shows its text, and it has a size.
          seen.push(panels.every((panel, k) => (panel.firstElementChild as HTMLElement).checkVisibility({ contentVisibilityAuto: true }) === (k === i) && (k !== i || panel.getBoundingClientRect().height > 0)));
        }
        out[n] = seen;
        host.remove();
      }
      return out;
    });
    expect(r).toEqual({ 2: [true, true], 3: [true, true, true] });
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
        out.cbTags = [...cb.shadowRoot!.querySelectorAll('.pm-tag')].map((t) => t.textContent!.replaceAll('✕', '').trim());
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
        (cmd as unknown as { hide(): void }).hide();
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

  test('hidden wins over the display of every mounted shadow host', async () => {
    const visible = await page.evaluate(() => {
      const controls = [...document.querySelectorAll<HTMLElement>('main *')].filter((el) => el.shadowRoot && !el.hidden);
      if (!controls.length) throw new Error('No shadow hosts mounted');
      try {
        for (const el of controls) el.hidden = true;
        return controls.filter((el) => getComputedStyle(el).display !== 'none').map((el) => el.localName);
      } finally {
        for (const el of controls) el.hidden = false;
      }
    });
    expect(visible).toEqual([]);
  });

  test('indicator: its words are read after an avatar and an icon, and stand behind what a control says of itself', async () => {
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', `<div id="marked">
        <pm-indicator count="120" label="{count} unread messages"><pm-avatar name="Ada Lovelace"></pm-avatar></pm-indicator>
        <pm-indicator dot label="Online"><pm-icon name="user" label="Bob"></pm-icon></pm-indicator>
        <pm-indicator count="2" label="{count} in it"><button type="button" aria-label="Cart" aria-describedby="cart-hint">C</button></pm-indicator>
        <pm-indicator id="mail" count="7"><button type="button" aria-label="Mail" aria-description="Opens beside the list">M</button></pm-indicator><span id="cart-hint" hidden>Free delivery</span></div>`);
    });
    const marked = page.locator('#marked');
    await eventually(async () => {
      const said = (await marked.ariaSnapshot()).replaceAll(/\s+/g, ' ');
      expect(said).toMatch(/img "Ada Lovelace".*99\+ unread messages.*img "Bob".*Online.*button "Cart".*2 in it/);
    });
    // A control is described: that is read with its name. The app's own words come first, and stay when the count goes.
    const described = () => page.locator('#mail button').evaluate((el) => el.getAttribute('aria-description'));
    const count = (n: number) => page.locator('#mail').evaluate((el, n) => { (el as HTMLElement & { count: number }).count = n; }, n);
    await eventually(async () => expect(await described()).toBe('Opens beside the list, 7 new'));
    await count(0);
    await eventually(async () => expect(await described()).toBe('Opens beside the list'));
    await page.locator('#mail button').evaluate((el) => { el.setAttribute('aria-description', 'Opens in a window'); });
    await count(3);
    await eventually(async () => expect(await described()).toBe('Opens in a window, 3 new'));
    await marked.evaluate((el) => { el.remove(); });
  });

  test('indicator: a count that is announced is in the page once, beside a picture too', async () => {
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', '<div id="live-count"><pm-indicator live count="2" label="{count} unread"><pm-avatar name="Ada Lovelace"></pm-avatar></pm-indicator></div>');
    });
    const said = async () => (await page.locator('#live-count').ariaSnapshot()).match(/status|\d unread/g);
    await eventually(async () => expect(await said()).toEqual(['2 unread', 'status']));
    await page.locator('#live-count pm-indicator').evaluate((el) => { el.setAttribute('count', '3'); });
    await eventually(async () => expect(await said()).toEqual(['status', '3 unread']));
    await page.locator('#live-count').evaluate((el) => { el.remove(); });
  });

  test('indicator follows a late control upgrade and releases a removed control', async () => {
    const descriptions = await page.evaluate(async () => {
      const indicator = document.createElement('pm-indicator');
      const child = document.createElement('late-inbox-button');
      indicator.count = 3;
      indicator.append(child);
      document.body.append(indicator);
      try {
        await indicator.updateComplete;
        await new Promise(requestAnimationFrame);
        customElements.define(child.localName, class extends HTMLElement {
          connectedCallback() {
            this.attachShadow({ mode: 'open' }).append(document.createElement('button'));
          }
        });
        await new Promise(requestAnimationFrame);
        const button = child.shadowRoot?.querySelector('button');
        const result = [child.getAttribute('aria-description'), button?.getAttribute('aria-description')];
        child.remove();
        await new Promise(requestAnimationFrame);
        return [...result, button?.getAttribute('aria-description')];
      } finally { indicator.remove(); }
    });
    expect(descriptions).toEqual([null, '3 new', null]);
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
      // On an icon button the badge sits on the icon, inside the button: it cannot reach past a bar the button is in.
      out.inside = rb.top >= rh.top - 0.5 && rb.right <= rh.right + 0.5;
      ind.count = 120; await wait(50);
      out.capped = badge().textContent;
      ind.count = 0; await wait(50);
      out.zeroHidden = badge().hidden;
      out.zeroDesc = btn.getAttribute('aria-description');
      const tab = document.querySelector('#ct pm-tab')!;
      out.tab = tab.shadowRoot?.querySelector('.pm-tab-count')?.textContent;
      out.tabDesc = tab.getAttribute('aria-description');
      tab.setAttribute('count', '0'); await wait(50);
      out.tabZero = tab.shadowRoot?.querySelector('.pm-tab-count');
      const item = document.querySelector('#cn pm-nav-item')!;
      out.nav = item.shadowRoot!.querySelector('.pm-nav-count')?.textContent;
      out.navName = item.shadowRoot!.querySelector('a')!.textContent!.replace(/\s+/g, ' ').trim();
      host.remove();
      return out;
    });
    expect(r).toEqual({ ind: '3', indHidden: false, desc: '3 unread', corner: true, inside: true, capped: '99+', zeroHidden: true, zeroDesc: null,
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
      // Desktop Firefox and Safari have no Touch constructor: an event that carries the same `touches` list.
      const touchEvent = (type: string, ys: number[]) => Object.defineProperty(new Event(type, { bubbles: true, cancelable: true }), 'touches', { value: ys.map((y) => ({ identifier: 1, target: pr, clientX: rect.left + 50, clientY: y })) });
      pr.dispatchEvent(touchEvent('touchstart', [rect.top + 10]));
      let prevented = false;
      for (let y = 10; y <= 250; y += 20) {
        const ev = touchEvent('touchmove', [rect.top + y]);
        pr.dispatchEvent(ev); prevented ||= ev.defaultPrevented; await wait(5);
      }
      pr.dispatchEvent(touchEvent('touchend', []));
      await wait(50);
      out.pull = { fired, refreshing: pr.refreshing, prevented, status: pr.shadowRoot!.querySelector('[role="status"]')!.textContent };
      resolve(); await wait(50);
      out.done = pr.refreshing;
      // Scrolled down: pulling does nothing.
      pr.scrollTop = 100;
      pr.dispatchEvent(touchEvent('touchstart', [rect.top + 10]));
      pr.dispatchEvent(touchEvent('touchmove', [rect.top + 200]));
      pr.dispatchEvent(touchEvent('touchend', []));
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

  test('a click that takes focus from an empty required field still lands on its target', async () => {
    await page.evaluate(() => {
      const host = Object.assign(document.createElement('main'), { id: 'blur-host' });
      host.innerHTML = '<pm-input id="blur-field" label="Name of the card holder" required></pm-input><button id="blur-button" type="button">Back</button>';
      document.body.append(host);
      host.querySelector('button')!.addEventListener('click', () => { (window as unknown as { clicked?: boolean }).clicked = true; });
    });
    try {
      await page.locator('#blur-field input').click();
      await page.locator('#blur-button').click();
      expect(await page.evaluate(() => (window as unknown as { clicked?: boolean }).clicked)).toBe(true);
      // The message still appears, once the pointer is released.
      await page.waitForFunction(() => !document.getElementById('blur-field')!.shadowRoot!.querySelector<HTMLElement>('.pm-error')!.hidden);
    } finally { await page.evaluate(() => document.getElementById('blur-host')!.remove()); }
  });

  test('steps without room for every label keep only the current one on screen; a full segmented control fills its row', async () => {
    const out = await page.evaluate(async () => {
      const host = document.createElement('main');
      host.style.inlineSize = '288px';
      host.innerHTML = `<pm-steps label="Narrow steps" current="1"><pm-step label="Workspace"></pm-step><pm-step label="Team"></pm-step><pm-step label="Preferences"></pm-step><pm-step label="Review"></pm-step></pm-steps>
        <pm-segmented label="Narrow size" full value="a"><pm-segment value="a">A</pm-segment><pm-segment value="b">B</pm-segment></pm-segmented>`;
      document.body.append(host);
      const frames = () => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      const steps = [...host.querySelectorAll<HTMLElement & { updateComplete: Promise<unknown> }>('pm-step')];
      const shown = async () => {
        await frames();
        await Promise.all(steps.map((step) => step.updateComplete));
        return steps.map((step) => step.shadowRoot!.querySelector<HTMLElement>('.pm-step-text')!.getBoundingClientRect().width > 2);
      };
      try {
        const narrow = await shown();
        const names = steps.map((step) => step.shadowRoot!.querySelector('.pm-step-label')!.textContent!.trim());
        const group = host.querySelector('pm-segmented')!;
        const fills = Math.round(group.shadowRoot!.querySelector('.pm-segmented')!.getBoundingClientRect().width) === Math.round(group.getBoundingClientRect().width) && Math.round(group.getBoundingClientRect().width) === 288;
        host.style.inlineSize = '640px';
        return { narrow, names, fills, wide: await shown() };
      } finally { host.remove(); }
    });
    expect(out.narrow).toEqual([false, true, false, false]);
    expect(out.names).toEqual(['Workspace, completed', 'Team, current', 'Preferences, not started', 'Review, not started']);
    expect(out.fills).toBe(true);
    expect(out.wide).toEqual([true, true, true, true]);
  });

  test('steps and a month calendar follow their width without a "ResizeObserver loop" error', async () => {
    // Both redraw at another height when they turn narrow or wide (steps drop their descriptions, a month its event
    // titles). A browser that sees that from the observer that reported the width raises the error on `window`, where
    // error monitors listen; Safari's engine also makes it a page error, which fails the last test of this suite.
    const out = await page.evaluate(async () => {
      const seen: string[] = [];
      const note = (e: ErrorEvent) => { if (/ResizeObserver/.test(e.message)) seen.push(e.message); };
      addEventListener('error', note);
      // Something around them watches its own size, as a router does with <html> to restore a scroll position while
      // the page grows: a height changed in the frame the width was reported in reaches it too late, the error.
      const around = new ResizeObserver(() => {});
      around.observe(document.documentElement);
      const host = document.createElement('main');
      host.style.inlineSize = '288px';
      host.innerHTML = `<pm-steps label="Set-up" current="1"><pm-step label="Method" description="App or text message"></pm-step><pm-step label="Connect" description="Scan or receive"></pm-step><pm-step label="Verify" description="Enter a code"></pm-step><pm-step label="Codes" description="For a lost phone"></pm-step></pm-steps>
        <pm-scheduler label="Month" view="month" date="2026-12-14" events='[{"id":"a","title":"Stand-up","start":"2026-12-14T09:30","end":"2026-12-14T10:00"},{"id":"b","title":"Review","start":"2026-12-14T11:00","end":"2026-12-14T12:00"}]'></pm-scheduler>`;
      document.body.append(host);
      const frames = () => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(res))));
      const steps = host.querySelector('pm-steps')!;
      const month = host.querySelector('pm-scheduler')!;
      const look = async () => {
        await frames();
        return { compact: !!steps.querySelector('pm-step')!.shadowRoot!.querySelector('.pm-step-text.pm-visually-hidden'), narrow: !!month.shadowRoot!.querySelector('.pm-scheduler-month[data-narrow]'), height: Math.round(steps.getBoundingClientRect().height + month.getBoundingClientRect().height) };
      };
      try {
        // Narrow from the first paint: decided as the first frame begins, and drawn before it is painted.
        type Updating = Element & { updateComplete: Promise<unknown> };
        const drawn = async () => { for (let i = 0; i < 2; i++) await Promise.all([steps, month, ...steps.querySelectorAll('pm-step')].map((e) => (e as Updating).updateComplete)); };
        await drawn();
        await new Promise((res) => requestAnimationFrame(res));
        await drawn();
        const first = [!!steps.querySelector('pm-step')!.shadowRoot!.querySelector('.pm-step-text.pm-visually-hidden'), !!month.shadowRoot!.querySelector('.pm-scheduler-month[data-narrow]')];
        const narrow = await look();
        host.style.inlineSize = '960px';
        const wide = await look();
        host.style.inlineSize = '288px';
        const again = await look();
        return { seen, first, narrow: [narrow.compact, narrow.narrow], wide: [wide.compact, wide.narrow], again: [again.compact, again.narrow], moved: narrow.height !== wide.height };
      } finally { removeEventListener('error', note); around.disconnect(); host.remove(); }
    });
    expect(out.first).toEqual([true, true]);
    expect(out.narrow).toEqual([true, true]);
    expect(out.wide).toEqual([false, false]);
    expect(out.again).toEqual([true, true]);
    expect(out.moved).toBe(true);
    expect(out.seen).toEqual([]);
  });

  test('the content of an overlay is not in the page before its element is defined', async () => {
    // A tag that is never defined stands for "the script has not run yet"; the rule lists the real overlay tags.
    const out = await page.evaluate(() => {
      const host = document.createElement('main');
      host.innerHTML = '<pm-menu id="early-menu"><a role="menuitem" href="/a">An item that must not show</a></pm-menu><pm-dialog heading="Early">Body</pm-dialog>';
      const doc = new DOMParser().parseFromString(`<!doctype html><html><body>${host.innerHTML}</body></html>`, 'text/html');
      // A document without the element definitions, with the page's stylesheets: what a visitor has before the script.
      const frame = document.createElement('iframe');
      document.body.append(frame);
      const inner = frame.contentDocument!;
      for (const sheet of document.querySelectorAll('link[rel="stylesheet"], style')) inner.head.append(sheet.cloneNode(true));
      inner.body.innerHTML = doc.body.innerHTML;
      return new Promise<{ menu: string; dialog: string; defined: boolean }>((resolve) => {
        const read = () => {
          const view = frame.contentWindow!;
          const result = {
            menu: view.getComputedStyle(inner.querySelector('pm-menu')!).display,
            dialog: view.getComputedStyle(inner.querySelector('pm-dialog')!).display,
            defined: inner.querySelector('pm-menu')!.matches(':defined'),
          };
          frame.remove();
          resolve(result);
        };
        const links = [...inner.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')];
        Promise.all(links.map((link) => link.sheet ? null : new Promise((done) => { link.onload = link.onerror = done; }))).then(() => setTimeout(read, 50));
      });
    });
    expect(out).toEqual({ menu: 'none', dialog: 'none', defined: false });
  });

  test('tabs before they are defined: the tabs stand in a row as the defined list draws them, over the panel that it will show', async () => {
    // Server-rendered tabs whose script has not run: the labels ran together as one line ("ProfileBillingTeam") and
    // the panels followed inline. A document without the element definitions stands for that page.
    const out = await page.evaluate(async () => {
      const markup = '<pm-tabs label="Settings"><pm-tab>Profile</pm-tab><pm-tab>Billing</pm-tab><pm-tab>Team</pm-tab><pm-tab-panel>First panel</pm-tab-panel><pm-tab-panel>Second panel</pm-tab-panel><pm-tab-panel>Third panel</pm-tab-panel></pm-tabs>';
      type Box = { x: number; y: number; w: number; h: number };
      const box = (el: Element, from: Element): Box => {
        const r = el.getBoundingClientRect(), o = from.getBoundingClientRect();
        return { x: Math.round(r.left - o.left), y: Math.round(r.top - o.top), w: Math.round(r.width), h: Math.round(r.height) };
      };
      const read = (tabs: Element, view: Window) => ({
        tabs: [...tabs.querySelectorAll('pm-tab')].map((t) => box(t, tabs)),
        panels: [...tabs.querySelectorAll('pm-tab-panel')].map((p) => ({ ...box(p, tabs), shown: view.getComputedStyle(p).display !== 'none' && p.getBoundingClientRect().height > 0 })),
      });
      // Before: the page's stylesheets, no script.
      const frame = document.createElement('iframe');
      frame.style.inlineSize = '640px';
      frame.style.blockSize = '400px';
      document.body.append(frame);
      const inner = frame.contentDocument!;
      for (const sheet of document.querySelectorAll('link[rel="stylesheet"]')) inner.head.append(sheet.cloneNode(true));
      inner.body.innerHTML = markup;
      inner.body.style.margin = '0';
      await Promise.all([...inner.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((link) => link.sheet ? null : new Promise((done) => { link.onload = link.onerror = done; })));
      await inner.fonts.ready;
      const early = inner.querySelector('pm-tabs')!;
      const before = { ...read(early, frame.contentWindow!), defined: early.matches(':defined') };
      frame.remove();
      // After: the same markup in this page, where the element is defined (the first panel only is shown).
      const host = document.createElement('div');
      host.style.inlineSize = '640px';
      host.innerHTML = markup;
      document.body.append(host);
      const tabs = host.querySelector('pm-tabs') as HTMLElement & { updateComplete: Promise<unknown> };
      await tabs.updateComplete;
      await new Promise(requestAnimationFrame);
      const after = read(tabs, window);
      host.remove();
      return { before, after };
    });
    const { before, after } = out;
    expect(before.defined).toBe(false);
    // One row: the same top, each tab after the last with a gap, as many pixels apart as the defined tabs.
    expect(new Set(before.tabs.map((t) => t.y)).size).toBe(1);
    for (const [i, t] of before.tabs.entries()) {
      expect(Math.abs(t.x - after.tabs[i]!.x), `tab ${i} x`).toBeLessThanOrEqual(1);
      expect(Math.abs(t.w - after.tabs[i]!.w), `tab ${i} width`).toBeLessThanOrEqual(1);
    }
    // The first panel, a block of the full width under the row of tabs, where the defined one is. The others wait for the
    // script; a page that gets none shows them all (tests/basics.test.ts).
    expect(before.panels.map((p) => p.shown)).toEqual([true, false, false]);
    expect(before.panels[0]?.w).toBe(after.panels[0]?.w);
    expect(before.panels[0]!.y).toBeGreaterThanOrEqual(Math.max(...before.tabs.map((t) => t.y + t.h)));
    expect(Math.abs(before.panels[0]!.y - after.panels[0]!.y)).toBeLessThanOrEqual(1);
  });

  describe('a property takes what its attribute takes', () => {
    // A framework sets either of the two, by its own rules: `max="50"` in a template of Vue is the text "50" in the
    // property `max`, and Svelte writes `null` for a prop that is gone.
    // (`form` of a button is the browser's own attribute: no property stands behind it.)
    const ELEMENTS = MANIFEST.components.map(({ tag, attributes }) => ({ tag, attributes: attributes.filter(({ name }) => name !== 'form').map(({ name, property, type, inherited }) => ({ name, property, type, inherited: !!inherited })) }));

    test('text', async () => {
      const different = await page.evaluate((elements) => {
        const TEXT: Record<string, string[]> = { boolean: ['', 'false'], number: ['7', '2.5', 'abc', ''], json: ['[1, 2]', '["a", "b"]', '[{"value":"a","label":"A"}]', '{"key":"a"}', 'a|b', '3, 4', ''], inherited: ['', 'false', 'off'] };
        const shown = (value: unknown) => (typeof value === 'number' ? String(value) : JSON.stringify(value) ?? 'undefined');
        return elements.flatMap(({ tag, attributes }) => attributes.flatMap(({ name, property, type, inherited }) => (TEXT[inherited ? 'inherited' : type] ?? []).flatMap((text) => {
          const [written, set] = [document.createElement(tag), document.createElement(tag)];
          written.setAttribute(name, text);
          Reflect.set(set, property, text);
          const [attribute, own] = [written, set].map((el) => shown(Reflect.get(el, property)));
          return attribute === own ? [] : [`${tag} ${name}="${text}": ${attribute}, as a property ${own}`];
        })));
      }, ELEMENTS);
      expect(different).toEqual([]);
    });

    test('a value that does not belong there is what the attribute makes of it', async () => {
      const different = await page.evaluate((elements) => {
        // A yes is the attribute without a value and a no is none. A number is written out, and in a text or a number the rest too.
        const GIVEN: [unknown, string | null][] = [[true, ''], [false, null], [12, '12'], [0, '0']];
        const WRITTEN: [unknown, string | null][] = [...[[], ['a', 'b'], {}, new Date(0), document.body].map((value): [unknown, string] => [value, String(value)]), ...GIVEN];
        const shown = (value: unknown) => (typeof value === 'number' ? String(value) : JSON.stringify(value) ?? 'undefined');
        return elements.flatMap(({ tag, attributes }) => attributes.flatMap(({ name, property, type, inherited }) => {
          if (type === 'boolean' || inherited || property in HTMLElement.prototype) return [];
          // The colours are a list too: one may hold a comma.
          return (type === 'json' || property === 'swatches' ? GIVEN : WRITTEN).flatMap(([value, text]) => {
            const [written, set] = [document.createElement(tag), document.createElement(tag)];
            if (text !== null) written.setAttribute(name, text);
            Reflect.set(set, property, value);
            const [attribute, own] = [written, set].map((el) => shown(Reflect.get(el, property)));
            return attribute === own ? [] : [`${tag}.${property} = ${JSON.stringify(value)}: ${own}, by the attribute ${attribute}`];
          });
        }));
      }, ELEMENTS);
      expect(different).toEqual([]);
    });

    test('what an application declares in a class of its own keeps to the rules of Lit', async () => {
      const out = await page.evaluate(() => {
        class PriceField extends customElements.get('pm-input')! {
          static properties = { total: {}, open: {}, person: {}, limit: { type: Number } };
        }
        customElements.define('app-price-field', PriceField);
        const el = document.createElement('app-price-field');
        // The label is the one property here that belongs to the text field.
        const given = { total: 5, open: true, person: { name: 'Ada' }, limit: false, label: 12 };
        Object.assign(el, given);
        return Object.keys(given).map((key) => Reflect.get(el, key));
      });
      expect(out).toEqual([5, true, { name: 'Ada' }, false, '12']);
    });

    test('nothing is the start value also where the browser upgraded an element that starts with nothing', async () => {
      const out = await page.evaluate(() => {
        const el = document.body.appendChild(document.createElement('app-note-field'));
        customElements.define('app-note-field', class extends customElements.get('pm-input')! {
          constructor() { super(); Object.assign(this, { hint: undefined, label: 'Note' }); }
        });
        Object.assign(el, { label: 'Other', value: 'typed' });
        Object.assign(el, { label: null, value: null });
        el.remove();
        return [Reflect.get(el, 'label'), Reflect.get(el, 'value')];
      });
      expect(out).toEqual(['Note', '']);
    });

    test('nothing: it is what the element starts with, and the element draws', async () => {
      const [kept, threw] = await page.evaluate(async (elements) => {
        const kept: string[] = [], threw: string[] = [];
        for (const nothing of [null, undefined, false]) for (const { tag, attributes } of elements) {
          const [el, untouched] = [document.createElement(tag), document.createElement(tag)];
          const properties = new Set(attributes.map(({ property }) => property));
          // Those without an attribute as well: whatever has a setter and is no private state.
          for (let proto: unknown = Object.getPrototypeOf(el); proto instanceof HTMLElement; proto = Object.getPrototypeOf(proto)) {
            for (const [name, { set }] of Object.entries(Object.getOwnPropertyDescriptors(proto))) if (set && !name.startsWith('_')) properties.add(name);
          }
          for (const property of properties) {
            // A no is a value of its own where a yes or no belongs, and the browser has its own rules.
            const isFlag = typeof Reflect.get(untouched, property) === 'boolean' || attributes.some((of) => of.property === property && (of.type === 'boolean' || of.inherited));
            if (nothing === false && (isFlag || property in HTMLElement.prototype)) continue;
            Reflect.set(el, property, nothing);
            const [now, first] = [el, untouched].map((of) => JSON.stringify(Reflect.get(of, property)));
            if (now !== first) kept.push(`${tag}.${property} = ${nothing}: ${now}, not ${first}`);
          }
          document.body.append(el);
          await Promise.resolve(Reflect.get(el, 'updateComplete')).catch((e: unknown) => { threw.push(`${tag}, ${nothing}: ${String(e)}`); });
          el.remove();
        }
        return [kept, threw] as const;
      }, ELEMENTS);
      expect(kept).toEqual([]);
      expect(threw).toEqual([]);
    });
  });

  test('a property set before the element is defined is applied when it is defined', async () => {
    // What a framework does when the elements load in a later chunk: it renders the tags and sets properties first.
    const out = await page.evaluate(async () => {
      const frame = document.createElement('iframe');
      document.body.append(frame);
      const inner = frame.contentDocument!;
      inner.body.innerHTML = '<pm-app><main class="pm-app-content"></main></pm-app><pm-editor label="Notes"></pm-editor><pm-input label="Name"></pm-input>';
      const app = inner.querySelector('pm-app') as HTMLElement & { collapsed: boolean };
      const editor = inner.querySelector('pm-editor') as HTMLElement & { value: string };
      const input = inner.querySelector('pm-input') as HTMLElement & { value: string };
      app.collapsed = true;
      editor.value = '<p>Written early</p>';
      input.value = 'Ada';
      for (const script of document.querySelectorAll<HTMLScriptElement>('script[src]')) {
        const copy = inner.createElement('script');
        copy.type = script.type;
        copy.src = script.src;
        inner.head.append(copy);
      }
      const registry = frame.contentWindow!.customElements;
      await Promise.all(['pm-app', 'pm-editor', 'pm-input'].map((tag) => registry.whenDefined(tag)));
      await new Promise((done) => setTimeout(done, 100));
      const result = { collapsed: app.hasAttribute('collapsed'), editor: editor.value, input: input.value, own: [app, editor].some((el) => Object.keys(el).some((key) => key === 'collapsed' || key === 'value')) };
      frame.remove();
      return result;
    });
    expect(out).toEqual({ collapsed: true, editor: '<p>Written early</p>', input: 'Ada', own: false });
  });

  test('so is one with an accessor of the element\'s own, on every element', async () => {
    const out = await page.evaluate(async (tags) => {
      const frame = document.createElement('iframe');
      document.body.append(frame);
      const inner = frame.contentDocument!;
      inner.body.innerHTML = `<pm-number-input label="Guests"></pm-number-input>
        <pm-checkbox-group label="Days"><pm-choice value="mon">Monday</pm-choice><pm-choice value="tue">Tuesday</pm-choice></pm-checkbox-group>
        <pm-toggle-group label="Style" multiple><pm-toggle value="bold">Bold</pm-toggle><pm-toggle value="italic">Italic</pm-toggle></pm-toggle-group>
        <pm-tree label="Files" selection="checkbox"><pm-tree-item value="a" label="A"></pm-tree-item><pm-tree-item value="b" label="B"></pm-tree-item></pm-tree>
        <pm-data-table label="Plans"></pm-data-table>`;
      const [guests, days, style, files, table] = [...inner.body.children];
      Object.assign(guests!, { valueAsNumber: 4 });
      Object.assign(days!, { values: ['tue'] });
      Object.assign(style!, { values: ['italic'] });
      Object.assign(files!, { values: ['b'] });
      Object.assign(table!, { state: { sorts: [{ key: 'plan', dir: 'asc' }], hidden: ['seats'] }, columns: [{ key: 'plan', label: 'Plan' }, { key: 'seats', label: 'Seats' }], rows: [{ plan: 'Team', seats: 3 }, { plan: 'Free', seats: 1 }] });
      // Every property that every element can take, as it is on one that nothing was done to.
      const every = tags.map((tag) => {
        const [early, defined] = [inner.createElement(tag), document.createElement(tag)];
        const names = new Set<string>();
        for (let proto: unknown = Object.getPrototypeOf(defined); proto instanceof HTMLElement; proto = Object.getPrototypeOf(proto)) {
          for (const [name, { set }] of Object.entries(Object.getOwnPropertyDescriptors(proto))) if (set && !name.startsWith('_')) names.add(name);
        }
        for (const name of names) Reflect.set(early, name, Reflect.get(defined, name));
        inner.body.append(early);
        return { tag, early, names: [...names] };
      });
      for (const script of document.querySelectorAll<HTMLScriptElement>('script[src]')) {
        const copy = inner.createElement('script');
        copy.type = script.type;
        copy.src = script.src;
        inner.head.append(copy);
      }
      await Promise.all(tags.map((tag) => frame.contentWindow!.customElements.whenDefined(tag)));
      await Promise.all([...inner.body.children].map((el) => Reflect.get(el, 'updateComplete')));
      const result = {
        hidden: every.flatMap(({ tag, early, names }) => names.filter((name) => Object.hasOwn(early, name)).map((name) => `${tag}.${name}`)),
        guests: Reflect.get(guests!, 'value'), days: Reflect.get(days!, 'value'), style: Reflect.get(style!, 'value'), files: Reflect.get(files!, 'values'),
        plans: [...table!.shadowRoot!.querySelectorAll('tbody td')].map((cell) => cell.textContent!.trim()),
      };
      frame.remove();
      return result;
    }, MANIFEST.components.map(({ tag }) => tag));
    expect(out).toEqual({ hidden: [], guests: '4', days: 'tue', style: 'italic', files: ['b'], plans: ['Free', 'Team'] });
  });

  test('an element keeps the class its styles hang on when the page writes its class anew', async () => {
    const own = MANIFEST.components.flatMap(({ tag, ownClass }) => (ownClass ? [{ tag, ownClass }] : []));
    expect(own.map(({ tag }) => tag)).toContain('pm-tab');
    const classes = await page.evaluate((own) => own.map(({ tag }) => {
      const el = document.body.appendChild(document.createElement(tag));
      const states = [el.className];
      el.className = 'chosen';
      states.push(el.className);
      el.setAttribute('class', 'wide odd');
      states.push(el.className);
      el.remove();
      return { tag, states };
    }), own);
    expect(classes).toEqual(own.map(({ tag, ownClass }) => ({ tag, states: [ownClass, `chosen ${ownClass}`, `wide odd ${ownClass}`] })));
  });

  test('an error that is cleared while typing disappears at once, not at the next update', async () => {
    const out = await page.evaluate(async () => {
      const host = document.createElement('main');
      host.innerHTML = '<pm-textarea id="lag-field" label="Message for the lag test" required></pm-textarea>';
      document.body.append(host);
      const field = host.firstElementChild as HTMLElement & { error: string; value: string; updateComplete: Promise<unknown> };
      await customElements.whenDefined('pm-textarea');
      await field.updateComplete;
      const shown = () => !field.shadowRoot!.querySelector<HTMLElement>('.pm-error')!.hidden;
      try {
        field.error = 'Write your message.';
        await field.updateComplete;
        const withError = shown();
        field.value = 'Hello';
        field.error = '';
        await field.updateComplete;
        await new Promise((res) => setTimeout(res, 50));
        return { withError, afterClear: shown() };
      } finally { host.remove(); }
    });
    expect(out).toEqual({ withError: true, afterClear: false });
  });

  test('the hint of a checkbox or switch is small text under the label', async () => {
    const out = await page.evaluate(async () => {
      const host = document.createElement('main');
      host.innerHTML = '<pm-switch id="hint-switch" label="Pause" hint="Nothing is sent."></pm-switch><pm-checkbox id="hint-check" label="News" hint="Once a month."></pm-checkbox>';
      document.body.append(host);
      await new Promise((res) => setTimeout(res, 200));
      const size = (id: string, selector: string) => parseFloat(getComputedStyle(document.getElementById(id)!.shadowRoot!.querySelector(selector)!).fontSize);
      try {
        return { switch: size('hint-switch', '.pm-hint') < size('hint-switch', 'label'), checkbox: size('hint-check', '.pm-hint') < size('hint-check', 'label') };
      } finally { host.remove(); }
    });
    expect(out).toEqual({ switch: true, checkbox: true });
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
      const valid1 = host.checkValidity(); // only asks
      await new Promise((res) => setTimeout(res, 100));
      const asked = { rating: msg('fr'), toggle: msg('ft') };
      host.requestSubmit(); // fires invalid on each invalid control, and sends nothing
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
      host.remove();
      return { before, hintLinked, valid1, asked, after, valid2, fixed, afterReset };
    });
    // Custom errors show at once; required messages wait for a submit attempt.
    expect(r.before).toEqual({ rating: '', toggle: '', seg: 'Not available', range: 'Too wide', file: 'Rejected by server' });
    expect(r.hintLinked).toBe(true);
    expect(r.valid1).toBe(false);
    expect(r.asked).toEqual({ rating: '', toggle: '' });
    expect(r.after.rating).toBe('Please choose a rating.');
    expect(r.after.toggle).toBe('Please choose an option.');
    expect(r.valid2).toBe(true);
    expect(r.fixed).toEqual({ rating: '', toggle: '', seg: '' });
    expect(r.afterReset).toBe('');
    // Firefox logs "The invalid form control … is not focusable" about each host. Its focus went to the control inside.
    if (BROWSER === 'firefox') errors.splice(0, errors.length, ...errors.filter((e) => !/invalid form control with name=‘[rstgf]’ is not focusable/.test(e)));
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
      const pages = [...sr('xpg').querySelectorAll<HTMLButtonElement>('button.pm-page-btn')];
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

  test('chart: a series with its own suffix does not take the chart\'s value-prefix', async () => {
    const cells = await page.evaluate(async () => {
      const host = document.createElement('div');
      host.innerHTML = `<pm-chart id="cfx" type="combo" label="Revenue and margin" value-prefix="$" labels='["Jan","Feb"]'
        series='[{"name":"Revenue","values":[1200,1500]},{"name":"Margin","values":[38,41],"suffix":"%","axis":"secondary","kind":"line"}]'></pm-chart>`;
      document.body.append(host);
      const el = document.getElementById('cfx') as HTMLElement & { updateComplete: Promise<unknown> };
      await el.updateComplete;
      const out = [...el.shadowRoot!.querySelectorAll('table tbody td')].map((td) => td.textContent!.trim()).join(' ');
      host.remove();
      return out;
    });
    expect(cells).toBe('$1,200 38% $1,500 41%');
  });

  test('list item: its own tone colours the row (text and leading icon), not the description; a list tone does not', async () => {
    const r = await page.evaluate(async () => {
      const host = document.createElement('div');
      host.innerHTML = `<p class="pm-text-danger" id="ref">x</p>
        <pm-list label="Account"><pm-list-item id="lt1" interactive tone="danger" heading="Sign out" description="On this phone" icon-start="log-out"></pm-list-item>
        <pm-list-item id="lt2" interactive heading="Profile" icon-start="user"></pm-list-item></pm-list>
        <pm-list label="Toned" tone="danger"><pm-list-item id="lt3" heading="Plain"></pm-list-item></pm-list>`;
      document.body.append(host);
      await Promise.all(['lt1', 'lt2', 'lt3'].map((id) => (document.getElementById(id) as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete));
      const color = (id: string, sel: string) => getComputedStyle(document.getElementById(id)!.shadowRoot!.querySelector(sel)!).color;
      const danger = getComputedStyle(document.getElementById('ref')!).color;
      const out = {
        heading: color('lt1', '.pm-list-heading') === danger,
        icon: color('lt1', '.pm-list-start') === danger,
        description: color('lt1', '.pm-list-desc') === danger,
        plain: color('lt2', '.pm-list-heading') === danger,
        listTone: color('lt3', '.pm-list-heading') === danger,
      };
      host.remove();
      return out;
    });
    expect(r).toEqual({ heading: true, icon: true, description: false, plain: false, listTone: false });
  });

  test('drawer: size sets the width of a side drawer; full makes a bottom drawer as tall as the screen', async () => {
    const r = await page.evaluate(async () => {
      const host = document.createElement('div');
      host.innerHTML = ['sm', 'md', 'lg', 'full', ''].map((s) => `<pm-drawer id="dz-${s || 'none'}" heading="Size" ${s ? `size="${s}"` : ''}>Body</pm-drawer>`).join('')
        + '<pm-drawer id="dz-start" side="start" size="lg" heading="Start">Body</pm-drawer><pm-drawer id="dz-bottom" side="bottom" size="full" heading="Bottom">Body</pm-drawer>';
      document.body.append(host);
      const out: Record<string, number> = {};
      for (const el of host.querySelectorAll<HTMLElement & { show(): void; hide(): Promise<void>; updateComplete: Promise<unknown> }>('pm-drawer')) {
        el.show();
        await el.updateComplete;
        for (const a of el.shadowRoot!.getAnimations()) a.finish();
        const box = el.shadowRoot!.querySelector('dialog')!.getBoundingClientRect();
        out[el.id.slice(3)] = Math.round(el.id === 'dz-bottom' ? box.height : box.width);
        await el.hide();
      }
      out.vh = innerHeight;
      host.remove();
      return out;
    });
    const rem = 16;
    expect([r.sm, r.md, r.lg, r.full, r.none, r.start]).toEqual([20 * rem, 24 * rem, 32 * rem, 1280, 24 * rem, 32 * rem]);
    expect(r.bottom).toBe(r.vh);
  });

  test('drawer: a plain-HTML popover drawer opened by popovertarget slides onto the screen from every side', async () => {
    // The drawer of a page without script: `<nav popover class="pm-drawer">` and a button with `popovertarget`. The open
    // rule matched only `[open]` (a <dialog>), so it stayed off the screen and transparent.
    const r = await page.evaluate(async () => {
      const host = document.createElement('div');
      host.innerHTML = ['end', 'start', 'bottom', 'top'].map((side) => `<button id="pd-btn-${side}" popovertarget="pd-${side}">Menu</button><nav id="pd-${side}" popover class="pm-drawer" data-side="${side}"><a href="#a">A link</a></nav>`).join('');
      document.body.append(host);
      const out: Record<string, { opacity: string; inside: boolean; flex: string; backdrop: string }> = {};
      try {
        for (const side of ['end', 'start', 'bottom', 'top']) {
          const el = document.getElementById(`pd-${side}`)!;
          document.getElementById(`pd-btn-${side}`)!.click();
          await new Promise(requestAnimationFrame);
          for (const a of el.getAnimations({ subtree: true })) a.finish();
          const box = el.getBoundingClientRect();
          const at = { end: [box.right, innerWidth], start: [box.left, 0], bottom: [box.bottom, innerHeight], top: [box.top, 0] }[side]!;
          out[side] = {
            opacity: getComputedStyle(el).opacity,
            // On the screen and against its own edge.
            inside: box.width > 0 && box.height > 0 && box.left >= -1 && box.top >= -1 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1 && Math.abs(at[0]! - at[1]!) <= 1,
            flex: getComputedStyle(el).display,
            backdrop: getComputedStyle(el, '::backdrop').backgroundColor,
          };
          el.hidePopover();
        }
      } finally { host.remove(); }
      return out;
    });
    for (const side of ['end', 'start', 'bottom', 'top']) {
      expect(r[side], side).toMatchObject({ opacity: '1', inside: true, flex: 'flex' });
      expect(r[side]!.backdrop, `${side}: the page behind is dimmed`).not.toMatch(/^(transparent|rgba\(0, 0, 0, 0\))$/);
    }
  });

  test('the page layout class is not a pagination button; plain pagination markup still draws page buttons', async () => {
    const r = await page.evaluate(() => {
      const host = document.createElement('div');
      host.innerHTML = `<div class="pm-page" id="lp"><h1>Title</h1><p>Text</p><p>More text</p></div>
        <nav class="pm-pagination"><button class="pm-page-btn" id="pb">1</button><button class="pm-page" id="po">2</button></nav>`;
      document.body.append(host);
      const cs = (id: string) => getComputedStyle(document.getElementById(id)!);
      const out = {
        layout: `${cs('lp').display} ${cs('lp').flexDirection} ${cs('lp').alignItems} ${cs('lp').cursor}`,
        layoutTall: document.getElementById('lp')!.getBoundingClientRect().height > 60,
        button: `${cs('pb').display} ${cs('pb').justifyContent}`,
        // The old name, deprecated: still a page button inside a pagination.
        old: `${cs('po').display} ${cs('po').justifyContent} ${cs('po').blockSize === cs('pb').blockSize}`,
      };
      host.remove();
      return out;
    });
    expect(r.layout).toBe('flex column normal auto');
    expect(r.layoutTall).toBe(true);
    expect(r.button).toBe('flex center'); // inline-flex, made a block by the flex row it sits in
    expect(r.old).toBe('flex center true');
  });

  test('stat: a change is read as more, less or none in every language, and in brackets', async () => {
    const trends = await page.evaluate(async () => {
      const stat = document.createElement('pm-stat');
      stat.label = 'Change';
      document.body.append(stat);
      const trend = async (delta: unknown) => {
        Reflect.set(stat, 'delta', delta);
        await stat.updateComplete;
        return stat.shadowRoot?.querySelector('.pm-stat-delta')?.getAttribute('data-trend') ?? '';
      };
      const read = async (deltas: unknown[]) => { const all: string[] = []; for (const delta of deltas) all.push(await trend(delta)); return all.join(' '); };
      const out: Record<string, string> = {};
      // As the browser writes them: digits of their own, marks nobody sees, a minus behind the currency.
      for (const locale of ['en', 'ar-EG', 'he', 'fa', 'ur', 'nl', 'de-CH', 'sv', 'fr', 'ja']) {
        const percent = new Intl.NumberFormat(locale, { style: 'percent' });
        const money = new Intl.NumberFormat(locale, { style: 'currency', currency: 'CHF' });
        out[locale] = await read([percent.format(-0.05), percent.format(0), percent.format(0.05), money.format(-5), money.format(0), money.format(5)]);
      }
      out['by hand'] = await read(['(5%)', '–5%', '- 3 pts', '+0.4%', '3-5%', '-0.0%', '±0', -3, 3]);
      out['no figure'] = await read(['-', '−', '–', '—']);
      stat.remove();
      return out;
    });
    const written = 'down neutral up down neutral up';
    expect(trends).toEqual({
      en: written, 'ar-EG': written, he: written, fa: written, ur: written, nl: written, 'de-CH': written, sv: written, fr: written, ja: written,
      'by hand': 'down down down up up neutral neutral down up',
      'no figure': 'neutral neutral neutral neutral',
    });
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

  test('icon loader: a name that is not registered is fetched once, then every icon of that name draws', async () => {
    const r = await page.evaluate(async () => {
      const P = (window as unknown as { Prismora: { registerIconLoader: (l: (n: string) => Promise<{ name: string; body: string } | undefined>) => void } }).Prismora;
      const asked: string[] = [];
      P.registerIconLoader(async (name) => {
        asked.push(name);
        await new Promise((res) => setTimeout(res, 20));
        return name === 'lazy-dot' ? { name, body: '<circle cx="12" cy="12" r="4"/>' } : undefined;
      });
      const host = document.createElement('div');
      host.innerHTML = '<pm-icon id="ld1" name="lazy-dot"></pm-icon><pm-icon id="ld2" name="lazy-dot"></pm-icon><pm-icon id="ln" name="no-such-icon"></pm-icon><pm-button id="lb" icon-start="lazy-dot">Go</pm-button>';
      document.body.append(host);
      await new Promise((res) => setTimeout(res, 300));
      const drawn = (el: Element | null | undefined) => !!el?.shadowRoot?.querySelector('svg circle');
      const out = {
        asked: asked.toSorted(),
        both: drawn(document.getElementById('ld1')) && drawn(document.getElementById('ld2')),
        inButton: drawn(document.getElementById('lb')?.shadowRoot?.querySelector('pm-icon')),
        unknown: !!document.getElementById('ln')!.shadowRoot!.querySelector('svg'),
      };
      host.remove();
      return out;
    });
    expect(r.asked).toEqual(['lazy-dot', 'no-such-icon']);
    expect(r.both).toBe(true);
    expect(r.inButton).toBe(true);
    expect(r.unknown).toBe(false);
  });

  test('icon loader: late results respect explicit registrations and disconnected icons catch up', async () => {
    const result = await page.evaluate(async () => {
      type Icon = { name: string; body: string };
      const api = (window as unknown as { Prismora: {
        registerIcons: (icons: Icon[]) => void;
        registerIconLoader: (loader: (name: string) => Promise<Icon | undefined>) => void;
      } }).Prismora;
      const pending = Promise.withResolvers<Icon>();
      const name = 'late-registration';
      api.registerIconLoader(async (id) => id === name ? pending.promise : undefined);
      const el = document.createElement('pm-icon');
      el.setAttribute('name', name);
      document.body.append(el);
      await el.updateComplete;
      el.remove();
      api.registerIcons([{ name, body: '<circle r="5"/>' }]);
      pending.resolve({ name, body: '<circle r="9"/>' });
      await pending.promise;
      document.body.append(el);
      await new Promise((resolve) => requestAnimationFrame(resolve));
      await el.updateComplete;
      const radius = el.shadowRoot?.querySelector('circle')?.getAttribute('r');
      el.remove();
      return radius;
    });
    expect(result).toBe('5');
  });

  test('tree checkbox: cascade down, mixed parents, lazy load', async () => {
    const t = page.locator('#ctree');
    await listen('ctree', 'pm-check');
    await t.locator('pm-tree-item[value="inv.view"]').click();
    expect(await got('pm-check')).toMatchObject({ values: ['inv.view'] });
    expect(await t.locator('pm-tree-item[label="Billing"]').getAttribute('aria-checked')).toBe('mixed');
    await page.keyboard.press('ArrowUp'); // To its folder.
    await page.keyboard.press('Space');
    expect(await prop('ctree', 'values')).toEqual(['inv.view', 'inv.pay']);
    expect(await t.locator('pm-tree-item[label="Billing"]').getAttribute('aria-checked')).toBe('true');
    await listen('ctree', 'pm-load');
    await t.locator('pm-tree-item[value="reports"]').focus();
    await page.keyboard.press('ArrowRight');
    expect(await got('pm-load')).toMatchObject({ value: 'reports' });
    expect(await t.locator('pm-tree-item[value="reports"]').getAttribute('aria-busy')).toBe('true');
    await page.evaluate(() => { const it = document.querySelector('#ctree pm-tree-item[value="reports"]')!; it.innerHTML = '<pm-tree-item label="Sales" value="rep.sales"></pm-tree-item>'; });
    await eventually(async () => expect(await t.locator('pm-tree-item[value="reports"]').getAttribute('aria-busy')).toBeNull());
    await page.evaluate(() => { (document.getElementById('ctree') as unknown as { filter: string }).filter = 'pay'; });
    await eventually(async () => {
      expect(await t.locator('pm-tree-item:not([hidden])').evaluateAll((els) => els.map((e) => e.getAttribute('label')))).toEqual(['Billing', 'Pay invoices']);
      expect(await t.locator('pm-tree-item[value="inv.pay"] mark').textContent()).toBe('Pay');
    });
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

  // WebKit has no forced colours.
  if (BROWSER !== 'webkit') test('progress: a bar that does not know how far it is has a part that is seen in forced colours', async () => {
    // A page of its own: a picture starts the page's animations again, and `animation-play-state` stops none of them after that.
    const plain = await browser.newPage({ forcedColors: 'active' });
    try {
      await plain.goto(`http://localhost:${server.port}/tests/fixtures/width.html`);
      await plain.evaluate(() => { document.body.innerHTML = '<pm-progress label="B" style="display: block; inline-size: 20rem"></pm-progress>'; });
      const bar = plain.locator('.pm-progress');
      await bar.waitFor();
      await eventually(async () => {
        const at = await picture(plain, (await bar.boundingBox())!);
        const row = Array.from({ length: 20 }, (_, i) => at.at(Math.round(at.width * (0.05 + i * 0.045)), Math.floor(at.height / 2)));
        expect(Math.max(...row.map((colour) => distance(colour, row[0]!)))).toBeGreaterThan(100);
      });
    } finally { await plain.close(); }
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
    await eventually(async () => expect(await prop('cmd', 'open')).toBe(true));
    await page.keyboard.type('share');
    expect(await page.locator('#cmd [role="option"]').evaluateAll((els) => els.map((e) => e.textContent!.trim()))).toEqual(['Invite people']);
    await listen('cmd', 'pm-select');
    await page.keyboard.press('Enter');
    expect(await got('pm-select')).toMatchObject({ value: 'invite' });
    await eventually(async () => expect(await prop('cmd', 'open')).toBe(false));
    // Focus returns when the closing animation ends (a little later in Firefox and Safari).
    await page.waitForFunction(() => document.activeElement?.getAttribute('value') === 'list');
  });

  test('command palette: opens on the first command that can be chosen, forgets commands that are taken away, and keeps those given as data', async () => {
    const seen = await page.evaluate(async () => {
      const host = document.createElement('div');
      host.innerHTML = `<pm-command shortcut=""><pm-command-item value="admin" disabled>Admin</pm-command-item><pm-command-item value="new">New file</pm-command-item><pm-command-item value="old" disabled>Old file</pm-command-item></pm-command>`;
      document.body.append(host);
      const el = host.querySelector('pm-command')!;
      const chosen: string[] = [];
      el.addEventListener('pm-select', (e) => chosen.push(e.detail.value));
      const input = () => el.shadowRoot!.querySelector('input')!;
      const active = () => el.shadowRoot!.querySelector('[data-active]')?.textContent.trim() ?? 'none';
      const type = async (value: string) => { input().value = value; input().dispatchEvent(new Event('input')); await el.updateComplete; };
      const enter = async () => { input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); await el.updateComplete; };
      try {
        el.show();
        await el.updateComplete;
        const atStart = active();
        await type('file');
        const typed = active();
        await type('admin');
        const onlyDisabled = [active(), input().getAttribute('aria-activedescendant')];
        await enter();
        await type('');
        // The app takes every command away, as at a sign-out.
        el.replaceChildren();
        await new Promise((done) => setTimeout(done));
        await el.updateComplete;
        const removed = el.shadowRoot!.querySelectorAll('[role=option]').length;
        await enter();
        const none = [...chosen];
        // Data that is given in the same step stays.
        el.innerHTML = '<pm-command-item value="a">A</pm-command-item>';
        await new Promise((done) => setTimeout(done));
        el.replaceChildren();
        el.items = [{ value: 'data', label: 'From data' }];
        await new Promise((done) => setTimeout(done));
        await el.updateComplete;
        const data = active();
        await enter();
        return { atStart, typed, onlyDisabled, removed, none, data, chosen };
      } finally { host.remove(); }
    });
    expect(seen).toEqual({ atStart: 'New file', typed: 'New file', onlyDisabled: ['none', null], removed: 0, none: [], data: 'From data', chosen: ['data'] });
  });

  test('command palette: Escape closes with the same events as a press outside, which has to begin outside; the shortcut works on a keyboard of another script', async () => {
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', '<pm-command id="cmd-close" shortcut="mod+j"><pm-command-item value="a">Alpha</pm-command-item></pm-command>');
      const el = document.querySelector('pm-command#cmd-close')!;
      const log: string[] = [];
      for (const name of ['pm-close-start', 'pm-close-end', 'pm-close']) el.addEventListener(name, () => log.push(name));
      Object.assign(window, { closeLog: log });
    });
    const palette = page.locator('pm-command#cmd-close');
    const events = async () => {
      await page.waitForFunction(() => (window as unknown as { closeLog: string[] }).closeLog.length === 3);
      return page.evaluate(() => (window as unknown as { closeLog: string[] }).closeLog.splice(0));
    };
    const all = ['pm-close-start', 'pm-close-end', 'pm-close'].sort();
    try {
      // Ctrl+J on a Russian keyboard.
      await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'о', code: 'KeyJ', ctrlKey: true, metaKey: false, bubbles: true, cancelable: true })));
      await palette.locator('input').fill('alp');
      await page.keyboard.press('Escape');
      expect((await events()).sort()).toEqual(all);
      await palette.evaluate((el: HTMLElement & { show(): void }) => el.show());
      await palette.locator('input').fill('alpha');
      const field = (await palette.locator('input').boundingBox())!;
      // Marks the typed text, and lets go beside the palette.
      await page.mouse.move(field.x + field.width / 2, field.y + field.height / 2);
      await page.mouse.down();
      await page.mouse.move(4, field.y + field.height / 2, { steps: 3 });
      await page.mouse.up();
      expect(await palette.evaluate((el: HTMLElement & { open: boolean }) => [el.open, el.shadowRoot!.querySelector('input')!.value])).toEqual([true, 'alpha']);
      await page.mouse.click(4, 4);
      expect((await events()).sort()).toEqual(all);
    } finally { await palette.evaluate((el) => el.remove()); }
  });

  test('command palette: an item\'s description is a muted line under its label, at most two lines, and the search finds it', async () => {
    const out = await page.evaluate(async () => {
      const host = document.createElement('div');
      host.innerHTML = `<pm-command id="cmd-desc" shortcut=""><pm-command-item value="theming" description="${'One seed colour refracted into light and dark modes, '.repeat(6)}">Theming</pm-command-item><pm-command-item value="icons">Icons</pm-command-item></pm-command>`;
      document.body.append(host);
      const el = host.querySelector('pm-command') as HTMLElement & { show(): void; hide(): void; updateComplete: Promise<unknown> };
      try {
        el.show();
        await el.updateComplete;
        const root = el.shadowRoot!;
        const option = root.querySelector<HTMLElement>('[role="option"]')!;
        const label = option.querySelector<HTMLElement>('.pm-option-label')!;
        const description = option.querySelector<HTMLElement>('.pm-command-description')!;
        const lines = description.getBoundingClientRect().height / parseFloat(getComputedStyle(description).lineHeight);
        const drawn = {
          below: description.getBoundingClientRect().top >= label.getBoundingClientRect().bottom - 1,
          lines: Math.round(lines),
          muted: getComputedStyle(description).color !== getComputedStyle(label).color,
          smaller: parseFloat(getComputedStyle(description).fontSize) < parseFloat(getComputedStyle(label).fontSize),
          plain: root.querySelectorAll('.pm-command-description').length,
        };
        const input = root.querySelector('input')!;
        input.value = 'dark modes';
        input.dispatchEvent(new Event('input'));
        await el.updateComplete;
        return { drawn, found: [...root.querySelectorAll('.pm-option-label')].map((n) => n.textContent!.trim()) };
      } finally { el.hide(); host.remove(); }
    });
    expect(out).toEqual({ drawn: { below: true, lines: 2, muted: true, smaller: true, plain: 1 }, found: ['Theming'] });
  });

  test('command palette: a chosen link is followed as a link click, which a client router can take; a cancelled pm-select follows nothing', async () => {
    // Before, `location.assign(href)`: a full page load that no client router (Fyrqo, Next, SvelteKit…) could stop.
    const out = await page.evaluate(async () => {
      const host = document.createElement('div');
      host.innerHTML = '<pm-command id="cmd-link" shortcut=""><pm-command-item value="docs" href="#cmd-followed">Docs</pm-command-item><pm-command-item value="kept" href="#cmd-kept">Kept</pm-command-item></pm-command>';
      document.body.append(host);
      const el = host.querySelector('pm-command') as HTMLElement & { show(): void; updateComplete: Promise<unknown> };
      const clicks: string[] = [];
      // What a router does: it listens for clicks on links in the document and takes them.
      const router = (e: MouseEvent) => {
        const link = e.composedPath().find((n): n is HTMLAnchorElement => n instanceof HTMLAnchorElement && n.hasAttribute('href'));
        if (!link) return;
        clicks.push(link.getAttribute('href')!);
        e.preventDefault();
      };
      document.addEventListener('click', router);
      const hash = location.hash;
      const choose = async (label: string) => {
        el.show();
        await el.updateComplete;
        [...el.shadowRoot!.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent!.trim() === label)!.click();
        await el.updateComplete;
      };
      try {
        await choose('Docs');
        const followed = { clicks: [...clicks], hash: location.hash === hash };
        el.addEventListener('pm-select', (e) => e.preventDefault(), { once: true });
        await choose('Kept');
        return { followed, cancelled: { clicks: clicks.slice(followed.clicks.length), hash: location.hash === hash }, left: document.querySelectorAll('body > a[hidden]').length };
      } finally { document.removeEventListener('click', router); host.remove(); }
    });
    expect(out).toEqual({ followed: { clicks: ['#cmd-followed'], hash: true }, cancelled: { clicks: [], hash: true }, left: 0 });
  });

  test('command palette: rich items: an icon or an image before the text, a badge, muted meta, the shortcut and an end icon after it, from attributes and from data', async () => {
    const out = await page.evaluate(async () => {
      const host = document.createElement('div');
      const avatar = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'%3E%3Crect width='10' height='10' fill='%237c5cff'/%3E%3C/svg%3E";
      host.innerHTML = `<pm-command id="cmd-rich" shortcut="">
        <pm-command-item value="a" icon="star" badge="New" meta="Docs" shortcut="Ctrl A" icon-end="star" description="With everything">Starred</pm-command-item>
        <pm-command-item value="b"><svg slot="icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/></svg>Own icon</pm-command-item>
      </pm-command>`;
      document.body.append(host);
      const el = host.querySelector('pm-command') as HTMLElement & { show(): void; hide(): void; items: unknown[]; updateComplete: Promise<unknown> };
      const row = (o: Element) => [...o.children].map((c) => c.className.replace(/^pm-/, ''));
      try {
        el.show();
        await el.updateComplete;
        const root = el.shadowRoot!;
        const [a, b] = [...root.querySelectorAll('[role="option"]')];
        const fromAttributes = {
          row: row(a!),
          icon: a!.querySelector('.pm-command-icon pm-icon')?.getAttribute('name'),
          drawn: a!.querySelector('.pm-command-icon')!.getBoundingClientRect().width > 0,
          badge: a!.querySelector('.pm-badge')?.textContent, meta: a!.querySelector('.pm-command-meta')?.textContent,
          // The text is what names the option; what stands around it is decorative.
          hidden: [...a!.querySelectorAll('.pm-command-icon')].every((i) => i.getAttribute('aria-hidden') === 'true'),
          ownIcon: b!.querySelector('.pm-command-icon circle') !== null,
          ownIconLabel: b!.querySelector('.pm-option-label')?.textContent,
        };
        el.items = [{ value: 'ada', label: 'Ada Lovelace', image: avatar, meta: 'Owner' }];
        await el.updateComplete;
        const option = root.querySelector('[role="option"]')!;
        const img = option.querySelector<HTMLImageElement>('img.pm-command-image')!;
        await img.decode().catch(() => {});
        const fromData = { row: row(option), alt: img.getAttribute('alt'), width: Math.round(img.getBoundingClientRect().width) > 0 };
        return { fromAttributes, fromData };
      } finally { el.hide(); host.remove(); }
    });
    expect(out).toEqual({
      fromAttributes: {
        row: ['command-icon', 'command-text', 'badge', 'command-meta', 'kbd', 'command-icon pm-command-end'],
        icon: 'star', drawn: true, badge: 'New', meta: 'Docs', hidden: true, ownIcon: true, ownIconLabel: 'Own icon',
      },
      fromData: { row: ['command-image', 'option-label', 'command-meta'], alt: '', width: true },
    });
  });

  test('command palette: group-display="inline" keeps results in score order across groups, each with its group over its label', async () => {
    const out = await page.evaluate(async () => {
      const host = document.createElement('div');
      host.innerHTML = `<pm-command id="cmd-inline" shortcut="">
        <pm-command-item value="setup" group="Getting started">Store setup</pm-command-item>
        <pm-command-item value="intro" group="Getting started" description="Pages that hold a store">Introduction</pm-command-item>
        <pm-command-item value="persist" group="State">Persisting stores</pm-command-item>
      </pm-command>`;
      document.body.append(host);
      const el = host.querySelector('pm-command') as HTMLElement & { show(): void; hide(): void; groupDisplay?: string; updateComplete: Promise<unknown> };
      const read = async () => {
        const root = el.shadowRoot!;
        const input = root.querySelector('input')!;
        input.value = 'store';
        input.dispatchEvent(new Event('input'));
        await el.updateComplete;
        return {
          labels: [...root.querySelectorAll('.pm-option-label')].map((n) => n.textContent),
          headings: root.querySelectorAll('.pm-listbox-group').length,
          inline: [...root.querySelectorAll('.pm-command-group')].map((n) => n.textContent),
        };
      };
      try {
        el.show();
        await el.updateComplete;
        const headed = await read();
        el.groupDisplay = 'inline';
        await el.updateComplete;
        return { headed, inline: await read() };
      } finally { el.hide(); host.remove(); }
    });
    // Under headings a group's items stay together, a weak match before a better one of the next group; inline, every
    // result takes the place of its score.
    expect(out).toEqual({
      headed: { labels: ['Store setup', 'Introduction', 'Persisting stores'], headings: 2, inline: [] },
      inline: { labels: ['Store setup', 'Persisting stores', 'Introduction'], headings: 0, inline: ['Getting started', 'State', 'Getting started'] },
    });
  });

  test('command palette: results that come in later leave the highlight where a person put it, and a screen reader hears their number', async () => {
    const seen = await page.evaluate(async () => {
      const el = Object.assign(document.createElement('pm-command'), { shortcut: '', debounce: 0 });
      el.items = ['Accounts', 'Archive', 'Audit log'].map((label, i) => ({ value: label, label, group: i < 2 ? 'Pages' : 'Actions' }));
      let answer: (items: { value: string; label: string; group?: string }[]) => void = () => {};
      let fail: (reason: Error) => void = () => {};
      el.loader = () => new Promise((done, failed) => { answer = done; fail = failed; });
      const chosen: string[] = [];
      el.addEventListener('pm-select', (e) => chosen.push(e.detail.value));
      document.body.append(el);
      const drawn = async () => { await new Promise((done) => setTimeout(done)); await el.updateComplete; };
      try {
        el.show();
        await el.updateComplete;
        const input = el.shadowRoot!.querySelector('input')!;
        const status = el.shadowRoot!.querySelector<HTMLElement>('[role=status]')!;
        const state = () => {
          const active = el.shadowRoot!.querySelector('[data-active]');
          return [active?.textContent.trim(), input.getAttribute('aria-activedescendant') === active?.id, status.isConnected && status.textContent.trim(), status.offsetHeight > 1];
        };
        const type = async (value: string) => { input.value = value; input.dispatchEvent(new Event('input')); await drawn(); };
        const key = async (name: string) => { input.dispatchEvent(new KeyboardEvent('keydown', { key: name })); await drawn(); };
        const start = state();
        await type('a');
        await key('ArrowDown');
        await key('ArrowDown');
        const asked = state();
        answer([{ value: 'r1', label: 'Alpha', group: 'Pages' }, { value: 'r2', label: 'Atlas', group: 'Pages' }]);
        await drawn();
        const moved = state();
        await type('q');
        answer([{ value: 'r2', label: 'Atlas' }, { value: 'r1', label: 'Alpha' }]);
        await drawn();
        const again = state();
        await key('ArrowDown');
        el.items = [...el.items, { value: 'queue', label: 'Queue' }];
        await drawn();
        const added = state();
        await type('qx');
        fail(new Error('Offline'));
        await drawn();
        const failed = state();
        await type('');
        const after = state();
        await type('a');
        await key('ArrowDown');
        await key('Enter');
        return { start, asked, moved, again, added, failed, after, chosen };
      } finally { el.remove(); }
    });
    expect(seen).toEqual({
      start: ['Accounts', true, '', false],
      asked: ['Audit log', true, 'Searching…', true],
      moved: ['Audit log', true, 'Results: 5', false],
      again: ['Atlas', true, 'Results: 2', false],
      added: ['Alpha', true, 'Results: 3', false],
      failed: [undefined, false, "Couldn't load results. Retry", true],
      after: ['Accounts', true, '', false],
      chosen: ['Archive'],
    });
  });

  test('command palette: a shortcut and a path keep their order in a page that is read from right to left', async () => {
    const seen = await page.evaluate(async () => {
      const el = Object.assign(document.createElement('pm-command'), { shortcut: '', dir: 'rtl' });
      el.items = [{ value: 'team', label: 'الفريق', meta: '/settings/team', shortcut: '⇧ ⌘ K' }];
      document.body.append(el);
      /** The letters of a part of the row, as they stand on the screen from left to right. */
      const letters = (part: string) => {
        const walk = document.createTreeWalker(el.shadowRoot!.querySelector(part)!, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        const found: [left: number, letter: string][] = [];
        while (walk.nextNode()) for (const [i, letter] of [...walk.currentNode.textContent ?? ''].entries()) {
          range.setStart(walk.currentNode, i);
          range.setEnd(walk.currentNode, i + 1);
          found.push([range.getBoundingClientRect().left, letter]);
        }
        return found.sort(([a], [b]) => a - b).map(([, letter]) => letter).join('');
      };
      try {
        el.show();
        await el.updateComplete;
        return [letters('.pm-command-meta'), letters('.pm-option .pm-kbd')];
      } finally { el.remove(); }
    });
    expect(seen).toEqual(['/settings/team', '⇧ ⌘ K']);
  });

  test('command palette: a step through thousands of commands does not search them again', async () => {
    const read = await page.evaluate(async () => {
      let count = 0;
      const el = Object.assign(document.createElement('pm-command'), { shortcut: '' });
      el.items = Array.from({ length: 5000 }, (_, i) => ({ value: `v${i}`, get label() { count++; return `Entry ${i}`; } }));
      document.body.append(el);
      try {
        el.show();
        await el.updateComplete;
        const input = el.shadowRoot!.querySelector('input')!;
        input.value = 'entry';
        input.dispatchEvent(new Event('input'));
        await el.updateComplete;
        count = 0;
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
        await el.updateComplete;
        return { active: el.shadowRoot!.querySelector('[data-active]')?.textContent.trim(), few: count <= 200 };
      } finally { el.remove(); }
    });
    expect(read).toEqual({ active: 'Entry 1', few: true });
  });

  test('command palette: a thousand commands are drawn as far as they are seen, and all can be reached', async () => {
    await page.evaluate(async () => {
      const el = Object.assign(document.createElement('pm-command'), { id: 'cmd-many', shortcut: '' });
      el.items = Array.from({ length: 1000 }, (_, i) => ({ value: `v${i}`, label: `Entry ${i}`, group: i < 90 ? 'First' : i < 200 ? 'Second' : 'Third' }));
      document.body.append(el);
      el.show();
      await el.updateComplete;
    });
    const list = page.locator('#cmd-many [role=listbox]');
    const rows = () => list.locator('[role=option]').count();
    try {
      expect(await rows()).toBe(100);
      expect(await list.locator('[role=group]').count()).toBe(2);
      // A screen reader hears the length of the whole list.
      expect(await list.locator('[role=option]').nth(4).evaluate((o) => [o.ariaPosInSet, o.ariaSetSize])).toEqual(['5', '1000']);
      // Scrolled: more come, and the list stays where it is.
      await list.evaluate((l) => { l.scrollTop = l.scrollHeight; });
      await eventually(async () => expect(await rows()).toBe(200));
      expect(await list.evaluate((l) => l.scrollTop)).toBeGreaterThan(2000);
      // A search starts at the top again; the keyboard wraps to the last one.
      await page.keyboard.type('Entry');
      expect(await rows()).toBe(100);
      expect(await list.evaluate((l) => l.scrollTop)).toBeLessThan(40);
      await page.keyboard.press('ArrowUp');
      const active = list.locator('[data-active]');
      await eventually(async () => expect(await active.textContent()).toContain('Entry 999'));
      expect(await page.locator('#cmd-many input').getAttribute('aria-activedescendant')).toBe(await active.getAttribute('id'));
      expect(await active.evaluate((o) => { const [a, b] = [o.getBoundingClientRect(), o.closest('[role=listbox]')!.getBoundingClientRect()]; return a.top >= b.top && a.bottom <= b.bottom + 1; })).toBe(true);
      // A short list says nothing about its size: all of it is there.
      await page.locator('#cmd-many input').fill('Entry 99');
      await eventually(async () => expect(await rows()).toBe(19));
      expect(await active.textContent()).toContain('Entry 99');
      expect(await list.locator('[aria-setsize]').count()).toBe(0);
    } finally { await page.evaluate(() => document.querySelector('#cmd-many')!.remove()); }
  });

  test('command palette: an item written as markup is shown as written, and searched, chosen and followed like any other', async () => {
    const out = await page.evaluate(async () => {
      const host = document.createElement('div');
      host.innerHTML = `<pm-command id="cmd-written" shortcut="">
        <pm-command-item value="plain">Plain</pm-command-item>
        <pm-command-item value="grace" label="Grace Hopper" href="#cmd-grace"><b class="who">Grace</b> <i class="status">away</i></pm-command-item>
      </pm-command>`;
      document.body.append(host);
      const el = host.querySelector('pm-command') as HTMLElement & { show(): void; hide(): void; open: boolean; updateComplete: Promise<unknown> };
      const clicks: string[] = [];
      const router = (e: MouseEvent) => {
        const link = e.composedPath().find((n): n is HTMLAnchorElement => n instanceof HTMLAnchorElement && n.hasAttribute('href'));
        if (link) { clicks.push(link.getAttribute('href')!); e.preventDefault(); }
      };
      document.addEventListener('click', router);
      let chosen: unknown;
      el.addEventListener('pm-select', (e) => { chosen = (e as CustomEvent<{ value: string }>).detail.value; });
      try {
        el.show();
        await el.updateComplete;
        const root = el.shadowRoot!;
        const written = host.querySelector<HTMLElement>('pm-command-item[value="grace"]')!;
        const options = [...root.querySelectorAll<HTMLElement>('[role="option"]')];
        const slot = options[1]!.querySelector('slot');
        const shown = {
          // Its own markup, in its own row, drawn where the row is.
          slotted: slot?.assignedElements()[0] === written,
          inRow: (() => { const r = options[1]!.getBoundingClientRect(), w = host.querySelector('.who')!.getBoundingClientRect(); return w.top >= r.top - 1 && w.bottom <= r.bottom + 1 && w.width > 0; })(),
          // The plain item is drawn by the palette, not slotted.
          plainSlotted: host.querySelector('pm-command-item[value="plain"]')!.hasAttribute('slot'),
        };
        const input = root.querySelector('input')!;
        input.value = 'hopper';
        input.dispatchEvent(new Event('input'));
        await el.updateComplete;
        const found = root.querySelectorAll('[role="option"]').length;
        const activeId = input.getAttribute('aria-activedescendant');
        const active = root.getElementById(activeId ?? '')?.querySelector('slot')?.assignedElements()[0] === written;
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
        await el.updateComplete;
        return { shown, found, active, chosen, clicks, open: el.open };
      } finally { document.removeEventListener('click', router); el.hide(); host.remove(); }
    });
    expect(out).toEqual({ shown: { slotted: true, inRow: true, plainSlotted: false }, found: 1, active: true, chosen: 'grace', clicks: ['#cmd-grace'], open: false });
  });

  test('command palette: renderItem draws the inside of each row (a node or text), told which row is active; undefined keeps the palette\'s own layout', async () => {
    const out = await page.evaluate(async () => {
      const host = document.createElement('div');
      host.innerHTML = '<pm-command id="cmd-render" shortcut=""></pm-command>';
      document.body.append(host);
      type Item = { value: string; label: string; data?: unknown };
      const el = host.querySelector('pm-command') as HTMLElement & { show(): void; hide(): void; items: Item[]; renderItem?: (item: Item, state: { active: boolean; query: string; index: number }) => unknown; updateComplete: Promise<unknown> };
      const seen: string[] = [];
      el.items = [{ value: 'a', label: 'Alpha', data: { colour: 'red' } }, { value: 'b', label: 'Beta' }, { value: 'c', label: 'Gamma' }];
      el.renderItem = (item, state) => {
        seen.push(`${item.value}:${state.index}:${state.active}`);
        if (item.value === 'c') return undefined;
        if (item.value === 'b') return `Text for ${item.label}`;
        const node = document.createElement('span');
        node.className = 'swatch';
        node.textContent = `${item.label} in ${(item.data as { colour: string }).colour}`;
        return node;
      };
      try {
        el.show();
        await el.updateComplete;
        const root = el.shadowRoot!;
        const options = [...root.querySelectorAll('[role="option"]')];
        return {
          drawn: options.map((o) => o.textContent!.trim()),
          node: options[0]!.querySelector('.swatch') !== null,
          own: options[2]!.querySelector('.pm-option-label')?.textContent,
          seen: seen.slice(-3),
        };
      } finally { el.hide(); host.remove(); }
    });
    expect(out).toEqual({ drawn: ['Alpha in red', 'Text for Beta', 'Gamma'], node: true, own: 'Gamma', seen: ['a:0:true', 'b:1:false', 'c:2:false'] });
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
    // Out of every calendar: the last or the first day, as for a step out of the years of four digits.
    for (const far of ['+9000y', '+99999999y', '+99999999999999999999w']) expect(await resolve(far)).toBe('9999-12-31');
    for (const far of ['-3000y', '-999999999m', '-9999999999d']) expect(await resolve(far)).toBe('0001-01-01');
    await page.locator('#dpr [part="trigger"]').click();
    await eventually(async () => expect(await page.locator('#dpr pm-calendar .pm-calendar-grid').count()).toBe(2));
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
    const thumb = page.locator('#cp .pm-color-area-thumb');
    await eventually(async () => expect(await page.evaluate(() => document.getElementById('cp')!.shadowRoot!.activeElement?.className)).toBe('pm-color-area-thumb'));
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
    await eventually(async () => expect(await page.locator('#tp .pm-time-col').count()).toBe(2));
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

  test('splitter: collapse folds a pane away, the other fills the box; flush drops the frame', async () => {
    const box = (part: string) => page.locator(`#spl`).evaluate((el, p) => {
      const r = el.shadowRoot!.querySelector(`[part="${p}"]`)!.getBoundingClientRect();
      return { w: Math.round(r.width), shown: r.width > 0 && r.height > 0 };
    }, part);
    const width = await page.locator('#spl').evaluate((el) => Math.round(el.shadowRoot!.querySelector('[part="base"]')!.clientWidth));
    await page.locator('#spl').evaluate((el) => el.setAttribute('collapse', 'start'));
    await eventually(async () => expect(await box('start')).toEqual({ w: 0, shown: false }));
    expect((await box('separator')).shown).toBe(false);
    expect(await box('end')).toEqual({ w: width, shown: true });
    await page.locator('#spl').evaluate((el) => el.setAttribute('collapse', 'end'));
    await eventually(async () => expect(await box('start')).toEqual({ w: width, shown: true }));
    expect((await box('end')).shown).toBe(false);
    await page.locator('#spl').evaluate((el) => el.removeAttribute('collapse'));
    await eventually(async () => expect((await box('separator')).shown).toBe(true));
    const border = () => page.locator('#spl').evaluate((el) => getComputedStyle(el.shadowRoot!.querySelector('[part="base"]')!).borderTopWidth);
    expect(await border()).not.toBe('0px');
    await page.locator('#spl').evaluate((el) => el.toggleAttribute('flush', true));
    await eventually(async () => expect(await border()).toBe('0px'));
    await page.locator('#spl').evaluate((el) => el.removeAttribute('flush'));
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
    await eventually(async () => {
      expect(await page.locator('#ctx-menu').evaluate((m) => m.matches(':popover-open'))).toBe(true);
      expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Open');
    });
    await page.keyboard.press('Escape');
    expect(await page.locator('#ctx-menu').evaluate((m) => m.matches(':popover-open'))).toBe(false);
    await page.locator('#ctx-area').click({ button: 'right' });
    await eventually(async () => expect(await page.locator('#ctx-menu').evaluate((m) => m.matches(':popover-open'))).toBe(true));
    await page.keyboard.press('Escape');
  });

  test('context menu: a long press opens it and its release does not click the region; an action keeps the focus it moves', async () => {
    await page.evaluate(() => {
      const w = window as unknown as { regionClicks: number };
      w.regionClicks = 0;
      document.getElementById('ctx-area')!.addEventListener('click', () => { w.regionClicks++; });
    });
    await page.evaluate(() => {
      const area = document.getElementById('ctx-area')!;
      const r = area.getBoundingClientRect();
      area.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true, composed: true, clientX: r.left + 4, clientY: r.top + 4 }));
    });
    await eventually(async () => expect(await page.locator('#ctx-menu').evaluate((m) => m.matches(':popover-open'))).toBe(true));
    // The finger lifts: the click the browser would make on the region is not the reader's (layers.test.ts has a real one).
    expect(await page.evaluate(() => document.getElementById('ctx-area')!.dispatchEvent(new Event('touchend', { bubbles: true, composed: true, cancelable: true })))).toBe(false);
    // Choosing an entry that puts the focus in a field (an inline rename): the field keeps it once the menu closes.
    await page.evaluate(() => {
      const field = Object.assign(document.createElement('input'), { id: 'ctx-field' });
      document.getElementById('ctx-area')!.append(field);
      document.getElementById('ctx-menu')!.addEventListener('pm-select', () => field.focus(), { once: true });
      // pm-close comes after the menu's own close, where the focus would be moved back.
      document.getElementById('ctx')!.addEventListener('pm-close', () => { (window as unknown as { ctxClosed: boolean }).ctxClosed = true; }, { once: true });
    });
    await page.locator('#ctx-menu [role="menuitem"]').first().click();
    await eventually(async () => expect(await page.evaluate(() => (window as unknown as { ctxClosed?: boolean }).ctxClosed)).toBe(true));
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('ctx-field');
    // Later clicks on the region are its own.
    await page.evaluate(() => document.getElementById('ctx-area')!.click());
    expect(await page.evaluate(() => (window as unknown as { regionClicks: number }).regionClicks)).toBe(1);
    await page.evaluate(() => document.getElementById('ctx-field')!.remove());
  });

  test('menu: the keys skip hidden entries', async () => {
    await page.evaluate(() => { document.querySelector<HTMLElement>('#ctx-menu [role="menuitem"]')!.hidden = true; });
    await page.locator('#ctx-area').focus();
    await page.keyboard.press('Shift+F10');
    await eventually(async () => expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Delete'));
    await page.keyboard.press('ArrowDown');
    expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Delete');
    await page.keyboard.press('Escape');
    await page.evaluate(() => { document.querySelector<HTMLElement>('#ctx-menu [role="menuitem"]')!.hidden = false; });
  });

  test('tree: controls in an item keep their clicks and keys; a data-reveal action shows on focus', async () => {
    await page.evaluate(() => {
      const tree = document.createElement('pm-tree');
      tree.id = 'tree-ctl';
      tree.setAttribute('label', 'Project');
      tree.innerHTML = `<pm-tree-item label="src" value="src" expanded id="tc-src"><button slot="end" data-reveal id="tc-more" aria-label="More">…</button>
          <pm-tree-item label="a.ts" value="src/a.ts" id="tc-a"></pm-tree-item>
          <pm-tree-item value="src/b.ts" id="tc-b"><input slot="label" id="tc-input" aria-label="Name" value="b"></pm-tree-item>
        </pm-tree-item>`;
      document.body.append(tree);
      const w = window as unknown as { treeSelects: string[] };
      w.treeSelects = [];
      tree.addEventListener('pm-select', (e) => w.treeSelects.push((e as CustomEvent<{ value: string }>).detail.value));
    });
    const selects = () => page.evaluate(() => (window as unknown as { treeSelects: string[] }).treeSelects);
    const more = page.locator('#tc-more');
    // The "more" button is out of sight until its item has focus.
    expect(await more.evaluate((b) => getComputedStyle(b).opacity)).toBe('0');
    await page.locator('#tc-a').focus();
    await page.keyboard.press('ArrowUp');
    await eventually(async () => expect(await more.evaluate((b) => getComputedStyle(b).opacity)).toBe('1'));
    // Its click is its own: the folder neither collapses nor is selected.
    await more.click();
    expect(await page.locator('#tc-src').getAttribute('aria-expanded')).toBe('true');
    expect(await selects()).toEqual([]);
    // A field in the label slot takes the keys a tree would use: letters, arrows, Enter, Space.
    await page.locator('#tc-input').click();
    await page.keyboard.press('End');
    await page.keyboard.type('x y');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    expect(await page.locator('#tc-input').inputValue()).toBe('bx y');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('tc-input');
    expect(await selects()).toEqual([]);
    // The row itself still selects.
    await page.locator('#tc-a').click();
    expect(await selects()).toEqual(['src/a.ts']);
    await page.evaluate(() => document.getElementById('tree-ctl')!.remove());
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

  test('chart: draws every series, arrow keys read values, click reports the point, table mirrors the data', async () => {
    const r = await page.evaluate(() => {
      const root = document.getElementById('ch')!.shadowRoot!;
      return { bars: root.querySelectorAll('rect.pm-chart-mark').length, legend: [...root.querySelectorAll('.pm-chart-legend li')].map((l) => l.textContent!.trim()),
        rows: [...root.querySelectorAll('tbody tr')].map((tr) => tr.textContent!.replace(/\s+/g, ' ').trim()), ticks: [...root.querySelectorAll('svg text')].map((t) => t.textContent) };
    });
    expect(r.bars).toBe(8);
    expect(r.legend).toEqual(['Web', 'App']);
    expect(r.rows[0]).toBe('Mon105');
    expect(r.ticks).toContain('40');
    expect(r.ticks).toContain('Mon');
    await listen('ch', 'pm-select');
    await page.evaluate(() => (document.getElementById('ch')!.shadowRoot!.querySelector('.pm-chart-plot') as HTMLElement).focus());
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    const live = () => page.evaluate(() => document.getElementById('ch')!.shadowRoot!.querySelector('[aria-live]')!.textContent);
    expect(await live()).toBe('Tue: Web 20, App 15');
    expect(await page.evaluate(() => document.getElementById('ch')!.shadowRoot!.querySelector('.pm-chart-tip')!.textContent)).toContain('Tue');
    await page.keyboard.press('End');
    expect(await live()).toBe('Thu: Web 40, App 20');
    await page.keyboard.press('Enter');
    expect(await got('pm-select')).toEqual({ index: 3, label: 'Thu', values: [40, 20] });
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => document.getElementById('ch')!.shadowRoot!.querySelector('.pm-chart-tip'))).toBeNull();
    // Donut: one slice per label, total in the middle; empty chart says so.
    const d = await page.evaluate(() => {
      const root = document.getElementById('ch-donut')!.shadowRoot!;
      return { slices: root.querySelectorAll('.pm-chart-slice').length, total: root.querySelector('.pm-chart-total')!.textContent, empty: document.getElementById('ch-empty')!.shadowRoot!.textContent!.trim() };
    });
    expect(d).toEqual({ slices: 3, total: '100', empty: 'Nothing here' });
  });

  /** Shadow-root query helpers for the chart fixtures. */
  const chart = <T>(id: string, fn: (root: ShadowRoot) => T) => page.evaluate(([i, f]) => new Function('root', `return (${f})(root)`)(document.getElementById(i!)!.shadowRoot!), [id, fn.toString()]) as Promise<T>;
  const keys = async (id: string, ...pressed: string[]) => {
    await page.evaluate((i) => (document.getElementById(i)!.shadowRoot!.querySelector('.pm-chart-plot') as HTMLElement).focus(), id);
    for (const k of pressed) await page.keyboard.press(k);
    return chart(id, (root) => root.querySelector('[aria-live]')!.textContent);
  };

  test('chart: a stacked area chart stacks its series and totals them in the tooltip', async () => {
    const r = await chart('ch-stack', (root) => ({ areas: root.querySelectorAll('.pm-chart-area').length, ticks: [...root.querySelectorAll('svg text')].map((t) => t.textContent) }));
    expect(r.areas).toBe(2);
    expect(r.ticks).toContain('40');
    expect(await keys('ch-stack', 'End')).toBe('Wed: Desktop 30, Phone 10, Total 40');
    expect(await chart('ch-stack', (root) => root.querySelector('.pm-chart-tip')!.textContent)).toContain('Total');
  });

  test('chart: combo draws bars and a line on a second, captioned axis with its own suffix', async () => {
    const r = await chart('ch-combo', (root) => ({
      bars: root.querySelectorAll('rect.pm-chart-mark').length, lines: root.querySelectorAll('.pm-chart-line').length,
      captions: [...root.querySelectorAll('.pm-chart-caption')].map((t) => t.textContent), ticks: [...root.querySelectorAll('svg text')].map((t) => t.textContent),
      legend: [...root.querySelectorAll('.pm-chart-legend li')].map((l) => [l.textContent!.trim(), l.querySelector('[data-line]') !== null]),
    }));
    expect(r.bars).toBe(3);
    expect(r.lines).toBe(1);
    expect(r.captions).toEqual(['Orders', 'Rate']);
    expect(r.ticks).toContain('4%');
    expect(r.ticks).toContain('500');
    expect(r.legend).toEqual([['Orders', false], ['Rate (right axis)', true]]);
    expect(await keys('ch-combo', 'ArrowRight')).toBe('Jan: Orders 300, Rate 2%');
  });

  test('chart: scatter sizes bubbles by area, names its axes and reads points left to right', async () => {
    const r = await chart('ch-scatter', (root) => ({
      radii: [...root.querySelectorAll('.pm-chart-point')].map((c) => Math.round(Number(c.getAttribute('r')))),
      captions: [...root.querySelectorAll('.pm-chart-caption')].map((t) => t.textContent),
      head: [...root.querySelectorAll('thead th')].map((t) => t.textContent),
    }));
    expect(r.radii[1]).toBe(r.radii[0]! * 2);
    expect(r.captions).toEqual(['Rating', 'Price']);
    expect(r.head).toEqual(['Series', 'Point', 'Price', 'Rating', 'Reviews']);
    await listen('ch-scatter', 'pm-select');
    expect(await keys('ch-scatter', 'ArrowRight')).toBe('Cheap, A: Price 10, Rating 3, Reviews 400');
    expect(await keys('ch-scatter', 'ArrowRight')).toBe('Mid, B: Price 20, Rating 5, Reviews 25');
    await page.keyboard.press('Enter');
    expect(await got('pm-select')).toEqual({ index: 0, label: 'Mid', values: [20, 5, 25], series: 1 });
    expect(await chart('ch-scatter', (root) => root.querySelectorAll('.pm-chart-point[data-active]').length)).toBe(1);
  });

  test('chart: radar draws a ring per tick, an outline per series and reads each spoke', async () => {
    const r = await chart('ch-radar', (root) => ({ outlines: root.querySelectorAll('.pm-chart-line').length, rings: root.querySelectorAll('.pm-chart-ring').length, spokes: [...root.querySelectorAll('svg > text')].map((t) => t.textContent) }));
    expect(r.outlines).toBe(2);
    expect(r.rings).toBeGreaterThan(1);
    expect(r.spokes.slice(0, 4)).toEqual(['Speed', 'Storage', 'Support', 'Price']);
    expect(await keys('ch-radar', 'ArrowRight', 'ArrowRight')).toBe('Storage: Starter 2, Business 4');
  });

  test('chart: funnel narrows by value, reads shares, and steps with up and down', async () => {
    const w = await chart('ch-funnel', (root) => [...root.querySelectorAll('rect.pm-chart-mark')].map((b) => Number(b.getAttribute('width'))));
    expect(w[0]! / w[1]!).toBeCloseTo(2.5, 1);
    expect(await keys('ch-funnel', 'ArrowDown', 'ArrowDown')).toBe('Cart: 400, Of first 40%, Of previous 40%');
    expect(await keys('ch-funnel', 'ArrowUp')).toBe('Visited: 1,000, Of first 100%');
    expect(await chart('ch-funnel', (root) => [...root.querySelectorAll('tbody tr')].map((t) => t.textContent!.replace(/\s+/g, ' ').trim()))).toEqual(['Visited1,000100%', 'Cart40040%', 'Paid10010%']);
  });

  test('chart: heat map shades cells in steps, marks missing ones, moves by rows and shows its scale', async () => {
    const r = await chart('ch-heat', (root) => ({
      cells: [...root.querySelectorAll('.pm-chart-cell')].map((c) => (c.hasAttribute('data-empty') ? 'empty' : c.getAttribute('fill')!.match(/\d+%/)![0])),
      scale: [...root.querySelectorAll('.pm-chart-scale span')].map((s) => s.textContent || 'swatch'),
      rows: [...root.querySelectorAll('tbody th')].map((t) => t.textContent),
    }));
    expect(r.cells).toEqual(['20%', '60%', '100%', '20%', '40%', 'empty']);
    expect(r.scale).toEqual(['0', 'swatch', 'swatch', 'swatch', 'swatch', 'swatch', '10']);
    expect(r.rows).toEqual(['Mon', 'Tue']);
    await listen('ch-heat', 'pm-select');
    expect(await keys('ch-heat', 'ArrowRight', 'ArrowRight', 'ArrowDown')).toBe('Tue, W2: 4');
    await page.keyboard.press('Enter');
    expect(await got('pm-select')).toEqual({ index: 1, label: 'W2', values: [4], series: 1 });
  });

  test('chart: gauge fills its arc to the value and names the range', async () => {
    const r = await chart('ch-gauge', (root) => ({ dash: root.querySelector('.pm-chart-gauge')!.getAttribute('stroke-dasharray'), text: [...root.querySelectorAll('svg text')].map((t) => t.textContent), cells: [...root.querySelectorAll('tbody td')].map((t) => t.textContent) }));
    expect(r.dash).toBe('72.00 200');
    expect(r.text).toEqual(['72%', '0%', '100%']);
    expect(r.cells).toEqual(['72%', '0%', '100%']);
    expect(await keys('ch-gauge', 'ArrowRight')).toBe('Storage used: 72% (0% to 100%)');
    await page.evaluate(() => { const g = document.getElementById('ch-gauge') as HTMLElement & { max: number }; g.max = 80; });
    await page.waitForFunction(() => document.getElementById('ch-gauge')!.shadowRoot!.querySelector('.pm-chart-gauge')!.getAttribute('stroke-dasharray') === '90.00 200');
  });

  test('chart and sparkline: a missing value keeps its place as a gap, in every type and however it is given', async () => {
    type Seen = { rows: string[]; marks: number; dots: number; lines: number; areas: number; svg: string; odd: string[] };
    const seen = await page.evaluate(async () => {
      const host = Object.assign(document.createElement('div'), { id: 'gaps' });
      host.style.inlineSize = '24rem';
      document.body.append(host);
      const missing: Record<string, unknown> = { null: null, undefined, NaN, Infinity, text: 'n/a', blank: '' };
      const attributes = ['[4,null,6]', '4,,6', '4,-,6', '4 - 6', '[4, , 6]', '4,,6,'];
      const make = (type: string, set: (el: HTMLElement) => void) => {
        const el = document.createElement('pm-chart');
        for (const [name, value] of Object.entries({ type, label: 'Visits', labels: 'Mon,Tue,Wed' })) el.setAttribute(name, value);
        set(el);
        return host.appendChild(el);
      };
      const charts = ['bar', 'line', 'area', 'combo', 'donut', 'scatter', 'radar', 'funnel', 'heatmap'].map((type) => [type, [
        ...attributes.map((text) => make(type, (el) => el.setAttribute('values', text))),
        ...Object.values(missing).map((none) => make(type, (el) => Object.assign(el, { values: [4, none, 6] }))),
        make(type, (el) => Object.assign(el, { values: ['4', null, '6'] })),
        make(type, (el) => el.setAttribute('series', '[{"name":"Visits","values":[4,null,6]}]')),
        make(type, (el) => Object.assign(el, { series: [{ name: 'Visits', values: [4, NaN, 6] }] })),
      ]] as const);
      charts.forEach(([type, [first]]) => { first!.id = `gap-${type}`; });
      const all = charts.flatMap(([, list]) => list);
      for (let i = 0; i < 120 && all.some((el) => !el.shadowRoot!.querySelector('svg')); i++) await new Promise(requestAnimationFrame);
      /** A drawing as text, without Lit's own comments. */
      const drawing = (svg: Element | null) => {
        const copy = document.createElement('div');
        if (svg) copy.append(svg.cloneNode(true));
        const comments = document.createNodeIterator(copy, NodeFilter.SHOW_COMMENT);
        for (let node = comments.nextNode(); node; node = comments.nextNode()) (node as Comment).remove();
        return copy.innerHTML.replace(/pm-chart-well-\d+/g, '');
      };
      return charts.map(([type, list]) => [type, list.map((el) => {
        const root = el.shadowRoot!;
        const count = (selector: string) => root.querySelectorAll(selector).length;
        return {
          rows: [...root.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((cell) => cell.textContent!.trim()).join('|')),
          marks: count('.pm-chart-mark:not([data-empty])'), dots: count('.pm-chart-dot'), lines: count('.pm-chart-line'), areas: count('.pm-chart-area'),
          svg: drawing(root.querySelector('.pm-chart-plot svg')),
          odd: root.innerHTML.match(/NaN|Infinity|undefined|null|∞/g) ?? [],
        };
      })] as const);
    }) as [string, Seen[]][];
    const rows = ['Mon|4', 'Tue|No data', 'Wed|6'];
    const drawn: Record<string, Partial<Seen>> = {
      bar: { rows, marks: 2 }, combo: { rows, marks: 2 }, donut: { rows, marks: 2 },
      line: { rows, lines: 2, dots: 2 }, area: { rows, lines: 2, dots: 2, areas: 2 }, radar: { rows, dots: 0 },
      scatter: { rows: ['Visits|Mon|Mon|4', 'Visits|Wed|Wed|6'], marks: 2 },
      funnel: { rows: ['Mon|4|100%', 'Tue|No data|', 'Wed|6|150%'], marks: 2, areas: 0 },
      heatmap: { rows: ['Visits|4|No data|6'], marks: 2 },
    };
    for (const [type, [first, ...others]] of seen) {
      expect({ type, ...first }).toMatchObject({ type, ...drawn[type], odd: [] });
      for (const other of others) expect(other).toEqual(first!);
    }
    // Read with the keyboard, and said as well as shown.
    for (const type of ['bar', 'line', 'area', 'combo', 'donut', 'radar']) expect(await keys(`gap-${type}`, 'ArrowRight', 'ArrowRight')).toBe('Tue: No data');
    expect(await keys('gap-funnel', 'ArrowDown', 'ArrowDown')).toBe('Tue: No data');
    expect(await keys('gap-heatmap', 'ArrowRight', 'ArrowRight')).toBe('Visits, Tue: No data');
    expect(await keys('gap-scatter', 'ArrowRight', 'ArrowRight')).toBe('Wed: 6');
    await listen('gap-bar', 'pm-select');
    await keys('gap-bar', 'Home', 'ArrowRight', 'Enter');
    expect(await got('pm-select')).toEqual({ index: 1, label: 'Tue', values: [undefined] });

    const more = await page.evaluate(async () => {
      const host = document.getElementById('gaps')!;
      const draw = async (attrs: Record<string, string>, selector: string) => {
        const el = document.createElement('pm-chart');
        for (const [name, value] of Object.entries({ label: 'Visits', labels: 'Mon,Tue,Wed,Thu,Fri', ...attrs })) el.setAttribute(name, value);
        host.append(el);
        while (!el.shadowRoot?.querySelector('svg, .pm-chart-empty')) await new Promise(requestAnimationFrame);
        el.shadowRoot.querySelector<HTMLElement>('.pm-chart-plot')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
        await (el as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
        return [...el.shadowRoot.querySelectorAll(selector)].map((n) => n.getAttribute('d')?.replace(/[\d.,-]+/g, '') ?? n.textContent!.trim());
      };
      const none: Record<string, string[]> = {};
      for (const type of ['bar', 'line', 'area', 'combo', 'donut', 'scatter', 'radar', 'funnel', 'heatmap', 'gauge']) none[type] = await draw({ type, values: '[null,null]' }, 'svg, .pm-chart-empty');
      const spark = (attrs: Record<string, string>) => {
        const el = document.createElement('pm-sparkline');
        for (const [name, value] of Object.entries({ label: 'Trend', ...attrs })) el.setAttribute(name, value);
        host.append(el);
        const root = el.shadowRoot!;
        return (el as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete.then(() => [root.querySelector('svg')!.getAttribute('aria-label'),
          ...[...root.querySelectorAll('path, rect')].map((n) => n.getAttribute('d')?.replace(/\.00/g, '') ?? n.getAttribute('x'))]);
      };
      const result = {
        line: await draw({ type: 'line', values: '1,2,,4,5' }, '.pm-chart-line'),
        area: await draw({ type: 'area', values: '1,2,,4,5' }, '.pm-chart-area'),
        // The first spoke belongs to what is before the gap and after it: one outline from Thu to Tue.
        radar: await draw({ type: 'radar', values: '1,2,,4,5' }, '.pm-chart-line, .pm-chart-area'),
        round: await draw({ type: 'radar', values: '1,2,3,4,5' }, '.pm-chart-line, .pm-chart-area'),
        total: await draw({ type: 'bar', stacked: '', series: '[{"name":"A","values":[null]},{"name":"B","values":[3]}]' }, '[aria-live]'),
        none,
        spark: [await spark({ values: '[4,null,6]' }), await spark({ values: '2,4,,6', type: 'bar' }), await spark({ values: '[null,4,6]', type: 'area' }), await spark({ values: '[null,null]' }), await spark({ values: '3,5 8' })],
      };
      host.remove();
      return result;
    });
    expect(more).toEqual({
      line: ['ML', 'ML'], area: ['MLLLZ', 'MLLLZ'], radar: ['MLLLLZ', 'MLLL'], round: ['MLLLLZ', 'MLLLLZ'], total: ['Mon: A No data, B 3, Total 3'],
      none: Object.fromEntries(['bar', 'line', 'area', 'combo', 'donut', 'scatter', 'radar', 'funnel', 'heatmap', 'gauge'].map((type) => [type, ['Nothing here']])),
      spark: [['Trend: 4 to 6', 'M0,30h0M100,2h0'], ['Trend: 2 to 6', '3.75', '28.75', '78.75'], ['Trend: 4 to 6', 'M50,30L100,2L100,32L50,32Z', 'M50,30L100,2'], ['Trend: No data'], ['Trend: 3 to 8', 'M0,30L50,18.80L100,2']],
    });
  });

  /** What charts show that are drawn 300 px wide with the page's text this large, and which of their texts lie on another one or leave the chart. */
  const drawn = async (list: Record<string, string>[], size = '100%') => {
    await page.evaluate(([list, size]) => {
      document.documentElement.style.fontSize = size;
      const host = document.createElement('div');
      host.id = 'drawn';
      host.style.inlineSize = '300px';
      document.body.prepend(host);
      for (const attributes of list) {
        const el = host.appendChild(document.createElement('pm-chart'));
        for (const [name, value] of Object.entries({ label: 'Chart', lang: 'en-US', ...attributes })) el.setAttribute(name, value);
        // The data arrives after the element: its first drawing is not its first render.
        if (el.loading) void el.updateComplete.then(() => requestAnimationFrame(() => el.removeAttribute('loading')));
      }
    }, [list, size] as const);
    await page.waitForFunction(() => [...document.querySelectorAll('#drawn pm-chart')].every((el) => el.shadowRoot?.querySelector('.pm-chart-marks')));
    await updated(page);
    return page.evaluate(() => {
      const host = document.getElementById('drawn')!;
      const charts = [...host.querySelectorAll('pm-chart')].map(({ shadowRoot, type }) => {
        const root = shadowRoot!;
        const { width, height } = root.querySelector<SVGSVGElement>('.pm-chart-plot svg')!.viewBox.baseVal;
        // As long as its words and as high as its letters. The box of a browser is larger: by the tip of a letter that is wider
        // than its place (the K of DejaVu Sans), and for Chinese and Japanese by the room above and below that their font asks for.
        const texts = [...root.querySelectorAll<SVGTextElement>('.pm-chart-plot svg text')].map((el) => {
          const at = el.getBBox();
          const [middle, half] = [at.y + at.height / 2, parseFloat(getComputedStyle(el).fontSize) / 2];
          return { text: el.textContent, box: { left: at.x, right: at.x + el.getComputedTextLength(), top: middle - half, bottom: middle + half } };
        });
        const wrong = texts.flatMap((a, i) => [
          ...(a.box.left < -1 || a.box.right > width + 1 || a.box.top < -2 || a.box.bottom > height + 2 ? [`${type}: ${a.text} leaves the chart`] : []),
          ...texts.slice(i + 1).filter((b) => Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left) > 1 && Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top) > 1).map((b) => `${type}: ${a.text} on ${b.text}`),
        ]);
        return { texts: texts.map(({ text }) => text), wrong, cells: [...root.querySelectorAll('td')].map((cell) => cell.textContent), bars: root.querySelectorAll('rect.pm-chart-mark').length, lines: root.querySelectorAll('.pm-chart-line').length };
      });
      host.remove();
      document.documentElement.style.fontSize = '';
      return charts;
    });
  };

  test('chart: every value of an axis has a label of its own, and a small number is not 0', async () => {
    const [near, small, two, gauge] = await drawn([
      { values: '12500,12530,12600', min: '12500', 'value-prefix': '$' },
      { type: 'line', values: '0.004,0.008,0.012', 'value-suffix': ' s' },
      { type: 'combo', series: '[{"name":"Orders","values":[300,400]},{"name":"Share","values":[0.3,0.9]}]' },
      { type: 'gauge', values: '1020000', min: '1000000', max: '1050000' },
    ]);
    expect(near!.texts.slice(0, 6)).toEqual(['$12.5K', '$12.52K', '$12.54K', '$12.56K', '$12.58K', '$12.6K']);
    expect(near!.cells).toEqual(['$12,500', '$12,530', '$12,600']);
    expect(small!.texts.slice(0, 5)).toEqual(['0 s', '0.005 s', '0.01 s', '0.015 s', '1']);
    expect(small!.cells).toEqual(['0.004 s', '0.008 s', '0.012 s']);
    expect(two!.texts.filter((_, i) => i < 10 && i % 2)).toEqual(['0', '0.25', '0.5', '0.75', '1']);
    expect(gauge!.texts).toEqual(['1M', '1M', '1.05M']);
    // The table and the tooltip tell them apart too, and a computed number is not written with every decimal it has.
    const [close, mean] = await drawn([{ values: '1.2345,1.2346,1.2347', min: '1.2345' }, { values: '3.3333333333,10,0.30000000000000004' }]);
    expect([close!.cells, mean!.cells]).toEqual([['1.2345', '1.2346', '1.2347'], ['3.33', '10', '0.3']]);
  });

  test('chart: no text lies on another or leaves the chart, with large text and in Japanese and Chinese', async () => {
    const series = (names: string, values: number[]) => JSON.stringify(names.split(',').map((name, i) => ({ name, values: values.map((v) => v * (i + 1)) })));
    const latin = [
      { labels: 'January,February,March,April,May,June', values: '12400,9800,15100,8700,11900,14300', 'value-prefix': '$' },
      { type: 'area', stacked: '', labels: 'Monday,Tuesday,Wednesday,Thursday,Friday', series: series('Desktop,Phone', [1200, 2100, 1900, 2400, 1700]) },
      { type: 'combo', labels: 'January,February,March', series: '[{"name":"Revenue of all shops","values":[120000,150000,180000]},{"name":"Margin of all orders","values":[38,41,39.5],"suffix":"%"}]' },
      { type: 'donut', labels: 'Search,Direct,Social', values: '12400,8300,5100', 'value-prefix': '$' },
      { type: 'gauge', labels: 'Used disk space', values: '724000', max: '1000000', 'value-suffix': ' MB' },
      { type: 'funnel', labels: 'Visited the shop,Put into the cart,Paid', values: '12400,4100,980' },
      { type: 'heatmap', labels: 'Week 1,Week 2,Week 3,Week 4,Week 5,Week 6', series: series('Monday,Tuesday,Wednesday,Thursday,Friday,Saturday,Sunday', [3, 5, 2, 8, 6, 4]) },
      { type: 'radar', labels: 'Speed,Storage,Support,Price,Security,Documentation,Languages,Templates', series: series('Starter,Business', [3, 4, 2, 5, 4, 3, 2, 4]) },
      { type: 'scatter', labels: 'Price in euros,Rating by customers', series: '[{"name":"A","points":[{"x":1200,"y":4000},{"x":1900,"y":4500},{"x":2600,"y":3700}]}]' },
      { type: 'line', loading: '', labels: 'January,February,March', values: '12400,9800,15100', 'value-prefix': '$' },
    ];
    const months = '一月,二月,三月,四月,五月,六月,七月,八月,九月,十月,十一月,十二月';
    const days = '月曜日の売上,火曜日の売上,水曜日の売上,木曜日の売上,金曜日の売上';
    const wide = [
      { labels: months, values: '3,5,2,8,6,4,3,5,2,8,6,4' },
      { type: 'heatmap', labels: months, series: series(days, [3, 5, 2, 8, 6, 4, 3, 5, 2, 8, 6, 4]) },
      { type: 'funnel', labels: days, values: '12400,8100,4100,2100,980' },
      { type: 'radar', labels: days, values: '3,5,2,8,6' },
      { type: 'donut', labels: days, values: '3,5,2,8,6' },
    ];
    for (const [list, sizes] of [[latin, ['100%', '150%', '200%']], [wide, ['100%', '200%']]] as const) {
      for (const size of sizes) expect((await drawn([...list], size)).flatMap(({ wrong }) => wrong), size).toEqual([]);
    }
  });

  test('chart: a font that comes after the drawing gets the room it needs', async () => {
    let arrive = () => {};
    const font = new Promise<void>((resolve) => { arrive = resolve; });
    await page.route('**/late-font.woff2', async (route) => {
      await font;
      await route.fulfill({ contentType: 'font/woff2', path: Bun.resolveSync('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', join(import.meta.dir, '../packages/fonts')) });
    });
    // Twice as wide as the font that stands in for it.
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('afterbegin', `<div id="late-font" style="inline-size: 400px; font-family: 'Late Font', sans-serif">
        <style>@font-face { font-family: 'Late Font'; src: url(/late-font.woff2); font-display: swap; size-adjust: 200%; }</style>
        <pm-chart lang="en-US" label="Orders" labels="Jan,Feb" values="125000,128000" min="125000" value-prefix="EUR "></pm-chart></div>`);
    });
    const chart = page.locator('#late-font pm-chart');
    /** Where the longest label of the axis starts, and how wide it is. */
    const label = () => chart.locator('.pm-chart-plot svg text').evaluateAll((all) => all.map((el) => { const { x, width } = (el as SVGTextElement).getBBox(); return { x, width }; }).reduce((a, b) => (b.x < a.x ? b : a)));
    await chart.locator('.pm-chart-marks').waitFor();
    const before = await label();
    expect(before.x).toBeGreaterThan(-1);
    arrive();
    await eventually(async () => expect((await label()).width).toBeGreaterThan(before.width * 1.5));
    await eventually(async () => expect((await label()).x).toBeGreaterThan(-1));
    await page.locator('#late-font').evaluate((el) => { el.remove(); });
    await page.unroute('**/late-font.woff2');
  });

  test('chart: a width that is there for less than a frame is not drawn', async () => {
    const widths = await page.evaluate(async () => {
      const box = document.createElement('div');
      box.style.inlineSize = '500px';
      box.innerHTML = '<pm-chart label="Orders" labels="Jan,Feb" values="1,2"></pm-chart>';
      document.body.prepend(box);
      const chart = box.querySelector('pm-chart')!;
      const drawn = () => chart.shadowRoot?.querySelector('.pm-chart-plot svg')?.getAttribute('viewBox')?.split(' ')[2];
      while (!drawn()) await new Promise((later) => setTimeout(later, 20));
      // The browser draws no frame for a while, but tells of each size.
      const { requestAnimationFrame: ask, cancelAnimationFrame: cancel } = window;
      const waiting = new Map<number, FrameRequestCallback>();
      let last = 1e9;
      window.requestAnimationFrame = (run) => { waiting.set(++last, run); return last; };
      window.cancelAnimationFrame = (id) => { if (!waiting.delete(id)) cancel(id); };
      const seen = (width: number) => new Promise<void>((done) => {
        const watch = new ResizeObserver(([entry]) => { if (Math.round(entry!.contentRect.width) === width) { watch.disconnect(); setTimeout(done); } });
        box.style.inlineSize = `${width}px`;
        watch.observe(chart);
      });
      await seen(130);
      await seen(500);
      Object.assign(window, { requestAnimationFrame: ask, cancelAnimationFrame: cancel });
      for (const run of waiting.values()) run(performance.now());
      await chart.updateComplete;
      const back = drawn();
      box.remove();
      return back;
    });
    expect(widths).toBe('500');
  });

  test('chart: a type, a kind or an axis it does not know is drawn as the default, and the console names it once', async () => {
    const said: string[] = [];
    const listen = (message: ConsoleMessage) => { if (message.text().includes('pm-chart')) said.push(message.text()); };
    page.on('console', listen);
    const [pie, , combo] = await drawn([{ type: 'pie', values: '1,2' }, { type: 'pie', values: '3' }, { type: 'combo', series: '[{"name":"Orders","values":[300,400]},{"name":"Rate","values":[3,4],"kind":"dots","axis":"right"}]' }]);
    page.off('console', listen);
    expect([pie!.bars, combo!.bars, combo!.lines, combo!.texts.includes('Rate')]).toEqual([2, 2, 1, true]);
    expect(said).toEqual(['type "pie"', 'kind "dots"', 'axis "right"'].map((what) => expect.stringContaining(`<pm-chart> has no ${what}`)));
  });

  test('sparkline, meter and description list expose their meaning', async () => {
    const r = await page.evaluate(() => {
      const sp = document.getElementById('sp')!.shadowRoot!.querySelector('svg')!;
      const mt = document.getElementById('mt')!.shadowRoot!;
      const meter = mt.querySelector('[role="meter"]')!;
      return { spark: [sp.getAttribute('role'), sp.getAttribute('aria-label')], level: mt.querySelector('.pm-meter')!.getAttribute('data-level'),
        now: meter.getAttribute('aria-valuenow'), text: meter.getAttribute('aria-valuetext'), fill: Math.round(mt.querySelector<HTMLElement>('.pm-meter-fill')!.getBoundingClientRect().width / meter.getBoundingClientRect().width * 100),
        items: [...document.querySelectorAll('#dl pm-description-item')].map((i) => i.getAttribute('role')) };
    });
    expect(r.spark).toEqual(['img', 'Trend: 1 to 8']);
    expect([r.level, r.now, r.text, r.fill]).toEqual(['bad', '90', '90%', 90]);
    expect(r.items).toEqual(['listitem', 'listitem']);
  });

  test('banner: dismiss hides it and is remembered; image: fallback on error, zoom opens a lightbox', async () => {
    await page.evaluate(() => (document.getElementById('bn')!.shadowRoot!.querySelector('.pm-banner-close') as HTMLElement).click());
    // Remembered at once; hidden once its exit has run.
    expect(await page.evaluate(() => localStorage.getItem('pm-banner:fixture'))).toBe('1');
    await page.waitForFunction(() => document.getElementById('bn')!.hidden);
    await page.waitForFunction(() => document.getElementById('im-bad')!.shadowRoot!.querySelector('.pm-image-fallback'));
    expect(await page.evaluate(() => document.getElementById('im-bad')!.shadowRoot!.querySelector('.pm-image-fallback')!.textContent!.trim())).toBe('Missing photo');
    await page.waitForFunction(() => document.getElementById('im')!.shadowRoot!.querySelector('.pm-image-zoom'));
    const ratio = await page.evaluate(() => { const b = document.getElementById('im')!.getBoundingClientRect(); return Math.round((b.width / b.height) * 100) / 100; });
    expect(ratio).toBe(1.33);
    await page.evaluate(() => (document.getElementById('im')!.shadowRoot!.querySelector('.pm-image-zoom') as HTMLElement).click());
    expect(await page.evaluate(() => document.getElementById('im')!.shadowRoot!.querySelector('dialog')!.open)).toBe(true);
    // The large image zooms and pans in a pm-zoom: a click on it is not a close; Close and Escape are.
    const dlg = (q: string) => page.evaluate((s) => { const d = document.getElementById('im')!.shadowRoot!.querySelector('dialog')!; return s ? !!d.querySelector(s) : d.open; }, q);
    expect(await dlg('pm-zoom > img')).toBe(true);
    await page.evaluate(() => (document.getElementById('im')!.shadowRoot!.querySelector('dialog pm-zoom img') as HTMLElement).click());
    expect(await dlg('')).toBe(true);
    await page.evaluate(() => (document.getElementById('im')!.shadowRoot!.querySelector('.pm-lightbox-close') as HTMLElement).click());
    expect(await dlg('')).toBe(false);
    await page.evaluate(() => (document.getElementById('im')!.shadowRoot!.querySelector('.pm-image-zoom') as HTMLElement).click());
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => document.getElementById('im')!.shadowRoot!.querySelector('dialog')!.open)).toBe(false);
  });

  test('confirm(): resolves true or false, focuses the safe button for destructive actions, restores focus', async () => {
    type P = { Prismora: { confirm(o: unknown): Promise<boolean> }; __c?: boolean | string };
    const open = (opts: unknown) => page.evaluate((o) => { const w = window as unknown as P; w.__c = 'pending'; void w.Prismora.confirm(o).then((v) => { w.__c = v; }); }, opts);
    const result = () => page.evaluate(() => (window as unknown as P).__c);
    await page.locator('#inp input').focus();
    await open({ title: 'Delete project?', description: 'This cannot be undone.', confirmLabel: 'Delete', tone: 'danger' });
    const d = page.locator('dialog[role="alertdialog"]');
    expect(await d.getAttribute('aria-labelledby')).toBeTruthy();
    expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Cancel');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => (window as unknown as P).__c !== 'pending');
    expect(await result()).toBe(false);
    expect(await page.evaluate(() => document.querySelectorAll('dialog[role="alertdialog"]').length)).toBe(0);
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('inp');
    await open('Publish now?');
    expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Confirm');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => (window as unknown as P).__c !== 'pending');
    expect(await result()).toBe(true);
    await open('Leave page?');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => (window as unknown as P).__c !== 'pending');
    expect(await result()).toBe(false);
  });

  test('checkbox group: several values in the form, max disables the rest; radio cards show descriptions', async () => {
    const boxes = () => page.evaluate(() => [...document.getElementById('cg')!.shadowRoot!.querySelectorAll('input')].map((i) => [i.checked, i.disabled]));
    expect(await boxes()).toEqual([[true, false], [false, false], [false, false]]);
    await page.evaluate(() => (document.getElementById('cg')!.shadowRoot!.querySelectorAll('input')[2] as HTMLElement).click());
    expect(await prop('cg', 'value')).toBe('a,c');
    expect(await boxes()).toEqual([[true, false], [false, true], [true, false]]);
    expect(await page.evaluate(() => new FormData(document.getElementById('pf-form') as HTMLFormElement).getAll('topics'))).toEqual(['a', 'c']);
    const card = await page.evaluate(() => { const l = document.getElementById('rc')!.shadowRoot!.querySelectorAll('label')[1]!; return [l.hasAttribute('data-card'), l.textContent!.replace(/\s+/g, ' ').trim()]; });
    expect(card).toEqual([true, 'Team10 seats']);
  });

  test('form: invalid submit shows a focused summary linking to fields; valid submit reports values, stays busy, shows server errors', async () => {
    type W = { __sub?: unknown; __resolve?: (v: unknown) => void };
    await page.evaluate(() => {
      const w = window as unknown as W;
      document.getElementById('pf')!.addEventListener('pm-submit', (e) => {
        const d = (e as CustomEvent).detail;
        w.__sub = d.values;
        d.waitUntil(new Promise((res) => { w.__resolve = res; }));
      });
    });
    const submit = () => page.evaluate(() => (document.getElementById('pf-form') as HTMLFormElement).requestSubmit());
    await submit();
    const summary = page.locator('#pf .pm-form-summary');
    expect(await summary.locator('li').allTextContents()).toEqual([expect.stringContaining('Email:')]);
    expect(await page.evaluate(() => document.activeElement?.className)).toBe('pm-form-summary');
    expect(await page.evaluate(() => (window as unknown as W).__sub)).toBeUndefined();
    await summary.locator('a').click();
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('pf-email');
    await page.keyboard.type('ada@example.com');
    await submit();
    expect(await page.evaluate(() => (window as unknown as W).__sub)).toEqual({ email: 'ada@example.com', topics: ['a', 'c'], plan: 'solo' });
    expect(await summary.count()).toBe(0);
    expect(await page.evaluate(() => [(document.getElementById('pf') as unknown as { busy: boolean }).busy, (document.getElementById('pf-submit') as unknown as { loading: boolean }).loading])).toEqual([true, true]);
    await page.evaluate(() => (window as unknown as W).__resolve!({ errors: { email: 'Already registered' } }));
    await page.waitForFunction(() => !(document.getElementById('pf') as unknown as { busy: boolean }).busy);
    expect(await summary.locator('li').allTextContents()).toEqual(['Email: Already registered']);
    expect(await prop('pf-email', 'error')).toBe('Already registered');
    // Editing the field clears the server error.
    await page.locator('#pf-email input').fill('grace@example.com');
    expect(await prop('pf-email', 'error')).toBeUndefined();
  });

  test('image: the words for a picture that failed are seen without a ratio too, and a new srcset is tried', async () => {
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', `<div id="lost" style="inline-size: 25rem"><pm-image src="data:image/png;base64,AAAA" alt="A desk with a laptop" loading="eager"></pm-image>
        <pm-image src="data:image/png;base64,AAAA" alt="A chair" width="400" height="100" loading="eager"></pm-image></div>`);
    });
    const lost = page.locator('#lost');
    const boxes = () => lost.evaluate((el) => [...el.children].map((image) => {
      const words = image.shadowRoot?.querySelector('.pm-image-fallback');
      const range = document.createRange();
      if (words) range.selectNodeContents(words);
      const [box, text] = [image.getBoundingClientRect(), range.getBoundingClientRect()];
      return { text: words?.textContent?.trim(), seen: text.height > 8 && text.top >= box.top && text.bottom <= box.bottom, ratio: Math.round(box.width / box.height) };
    }));
    await eventually(async () => expect(await boxes()).toMatchObject([{ text: 'A desk with a laptop', seen: true }, { text: 'A chair', seen: true, ratio: 4 }]));
    // Another file to choose from: the picture is asked for again.
    await lost.locator('pm-image').first().evaluate((el) => { el.setAttribute('srcset', `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"/>')} 40w`); });
    await lost.locator('pm-image').first().locator('.pm-image[data-state="loaded"] img').waitFor();
    await lost.evaluate((el) => { el.remove(); });
  });

  test('image: the full-screen view loads the widest file of srcset, once it is opened', async () => {
    const asked: string[] = [];
    await page.route('**/tree-*.svg', (route) => {
      const width = /tree-(\d+)/.exec(route.request().url())?.[1] ?? '';
      asked.push(width);
      return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="200"><rect width="100%" height="100%" fill="teal"/></svg>` });
    });
    await page.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<pm-image id="tree-photo" src="/tree-200.svg" srcset="/tree-300.svg 300w, /tree-1500.svg 1500w" sizes="300px" alt="A tree" zoomable loading="eager"></pm-image>'); });
    const larger = page.getByRole('button', { name: 'View larger: A tree' });
    await larger.waitFor();
    await updated(page.locator('#tree-photo'));
    // The one that fits its place in the page, and no other.
    expect(asked).toEqual(['300']);
    await larger.click();
    await eventually(() => expect(asked).toEqual(['300', '1500']));
    const view = page.locator('#tree-photo dialog img');
    expect(await view.evaluate((img) => (img as HTMLImageElement).currentSrc)).toContain('tree-1500');
    // It has the room of the window, not the 300 px it has in the page.
    expect((await view.boundingBox())!.width).toBeGreaterThan(600);
    await page.keyboard.press('Escape');
    await page.locator('#tree-photo').evaluate((el) => { el.remove(); });
    await page.unroute('**/tree-*.svg');
  });

  test('chat: stays at the newest message in a dialog that opens later, when a picture loads and when it gets less room', async () => {
    let arrive = () => {};
    const photo = new Promise<void>((resolve) => { arrive = resolve; });
    await page.route('**/late-photo.svg', async (route) => {
      await photo;
      await route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"/>' });
    });
    await page.evaluate(() => {
      const messages = Array.from({ length: 30 }, (_, i) => `<pm-chat-message name="Ada">Message ${i + 1}</pm-chat-message>`).join('');
      document.body.insertAdjacentHTML('beforeend', `<dialog id="talk"><pm-chat label="Talk" style="block-size: 300px; inline-size: 320px">${messages}</pm-chat></dialog>`);
    });
    await updated(page.locator('#talk'));
    const chat = page.locator('#talk pm-chat');
    const box = chat.locator('.pm-chat');
    const place = () => box.evaluate((el) => ({ scrolled: el.scrollTop > 200, fromEnd: Math.round(el.scrollHeight - el.scrollTop - el.clientHeight) }));
    const latest = () => eventually(async () => expect(await place()).toEqual({ scrolled: true, fromEnd: 0 }));
    await page.evaluate(() => { (document.getElementById('talk') as HTMLDialogElement).showModal(); });
    await latest();
    await chat.evaluate((el) => { el.insertAdjacentHTML('beforeend', '<pm-chat-message name="Bob"><img src="/late-photo.svg" alt="The new desk" style="display: block"></pm-chat-message>'); });
    await latest();
    const before = await box.evaluate((el) => el.scrollHeight);
    arrive();
    await eventually(async () => expect(await box.evaluate((el) => el.scrollHeight)).toBeGreaterThan(before + 300));
    await latest();
    await chat.evaluate((el) => { el.style.blockSize = '150px'; });
    await latest();
    // A reader who has scrolled up is left where they are, whatever arrives.
    await box.hover();
    await page.mouse.wheel(0, -400);
    const button = chat.getByRole('button', { name: 'Jump to latest' });
    await button.waitFor();
    // At rest: an engine can take a moment for the way of the wheel.
    let last = -1;
    const top = await until(() => box.evaluate((el) => el.scrollTop), (at) => { const rests = at === last; last = at; return rests; });
    await chat.evaluate((el) => { el.insertAdjacentHTML('beforeend', '<pm-chat-message name="Ada">One more</pm-chat-message>'); });
    await updated(chat);
    expect(Math.abs(await box.evaluate((el) => el.scrollTop) - top)).toBeLessThan(2);
    await button.click();
    await latest();
    await page.locator('#talk').evaluate((el) => { el.remove(); });
    await page.unroute('**/late-photo.svg');
  });

  test('chat: one step up leaves the end, however fast an answer streams in', async () => {
    await page.evaluate(() => {
      const messages = Array.from({ length: 30 }, (_, i) => `<pm-chat-message name="Ada">Message ${i + 1}</pm-chat-message>`).join('');
      document.body.insertAdjacentHTML('beforeend', `<pm-chat id="stream" label="Talk" style="block-size: 300px; inline-size: 320px">${messages}<pm-chat-message variant="plain"><p></p></pm-chat-message></pm-chat>`);
    });
    const chat = page.locator('#stream');
    await updated(chat);
    await chat.scrollIntoViewIfNeeded();
    const words = await chat.evaluateHandle((el) => {
      const text = el.querySelector('p')!;
      return setInterval(() => { text.append('some more words of the answer, '); }, 16);
    });
    const box = chat.locator('.pm-chat');
    const fromEnd = () => box.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight);
    const button = chat.getByRole('button', { name: 'Jump to latest' });
    const grown = await box.evaluate((el) => el.scrollHeight);
    await eventually(async () => expect(await box.evaluate((el) => el.scrollHeight)).toBeGreaterThan(grown + 100));
    // Nobody went up: the end is followed.
    expect(await button.count()).toBe(0);
    expect(await fromEnd()).toBeLessThan(48);
    const steps = [async () => { await box.focus(); await page.keyboard.press('ArrowUp'); }, async () => { await box.hover(); await page.mouse.wheel(0, -30); }];
    for (const step of steps) {
      await step();
      await button.waitFor();
      // The answer goes on below, and the reader stays.
      await eventually(async () => expect(await fromEnd()).toBeGreaterThan(200));
      await button.click();
      await eventually(async () => expect([await button.count(), await fromEnd() < 48]).toEqual([0, true]));
    }
    await words.evaluate((timer) => { clearInterval(timer); });
    await chat.evaluate((el) => { el.remove(); });
  });

  test('chat: log semantics and status; composer sends on Enter, keeps a new line on Shift+Enter', async () => {
    const r = await page.evaluate(() => {
      const log = document.getElementById('chat')!.shadowRoot!.querySelector('.pm-chat')!;
      const me = document.getElementById('msg-me')!.shadowRoot!;
      return [log.getAttribute('role'), log.getAttribute('aria-label'), me.querySelector('.pm-message')!.getAttribute('data-from'), me.querySelector('.pm-message-status')!.getAttribute('data-status')];
    });
    expect(r).toEqual(['log', 'Support chat', 'me', 'failed']);
    await listen('comp', 'pm-send');
    const box = page.locator('#comp textarea');
    await box.focus();
    await page.keyboard.type('Line one');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type('Line two');
    expect(await got('pm-send')).toBeUndefined();
    await page.keyboard.press('Enter');
    expect(await got('pm-send')).toEqual({ value: 'Line one\nLine two', mentions: [] });
    expect(await prop('comp', 'value')).toBe('');
    expect(await page.evaluate(() => (document.getElementById('comp')!.shadowRoot!.querySelector('[part="send"]') as HTMLButtonElement).disabled)).toBe(true);
  });

  test('number formats by locale; countdown counts to zero and reports it; back to top appears after scrolling', async () => {
    expect(await prop('nm', 'text')).toBe('€1,234.50');
    expect(await page.evaluate(() => document.getElementById('cd')!.shadowRoot!.querySelector('[role="timer"]')?.getAttribute('aria-label') ?? 'done')).toMatch(/Starts in 1 minutes|done/);
    await page.evaluate(() => new Promise<void>((res) => {
      const el = document.getElementById('cd') as HTMLElement & { remaining: number };
      if (el.remaining === 0) res(); else el.addEventListener('pm-complete', () => res(), { once: true });
    }));
    expect(await prop('cd', 'remaining')).toBe(0);
    const hidden = () => page.evaluate(() => document.getElementById('btt')!.shadowRoot!.querySelector('button')!.hasAttribute('data-hidden'));
    await page.evaluate(() => scrollTo(0, 0));
    // A scroll event comes with the next frame, which a busy machine's WebKit draws late: wait on a timer for it.
    await page.waitForFunction(() => document.getElementById('btt')!.shadowRoot!.querySelector('button')!.hasAttribute('data-hidden'), null, { polling: 100, timeout: 4000 }).catch(() => undefined);
    expect(await hidden()).toBe(true);
    await page.evaluate(() => scrollTo(0, 400));
    await page.waitForFunction(() => !document.getElementById('btt')!.shadowRoot!.querySelector('button')!.hasAttribute('data-hidden'));
    await page.evaluate(() => document.getElementById('btt')!.shadowRoot!.querySelector('button')!.click());
    await page.waitForFunction(() => scrollY === 0);
    expect(await page.evaluate(() => document.activeElement?.localName)).toBe('main');
  });

  test('input: mask formats while typing; strength bar rates a password', async () => {
    await page.locator('#mask input').fill('');
    await page.locator('#mask input').pressSequentially('5550102030x9');
    expect(await prop('mask', 'value')).toBe('(555) 010-2030');
    await page.locator('#mask input').press('Backspace');
    await page.locator('#mask input').press('Backspace');
    await page.locator('#mask input').press('Backspace');
    await page.locator('#mask input').press('Backspace');
    expect(await prop('mask', 'value')).toBe('(555) 010');
    const strength = page.locator('#pwd [part="strength"] [aria-live="polite"]');
    const checkStrength = async (value: string, label: string) => {
      await page.locator('#pwd input').fill(value);
      // The announcement is a complete, translatable sentence. Only the rating is visible.
      expect(await strength.locator('.pm-visually-hidden').textContent()).toBe(`Password strength: ${label}`);
      expect(await strength.locator('[aria-hidden="true"]').innerText()).toBe(label);
    };
    await checkStrength('abc', 'Too short');
    await checkStrength('correct-Horse-battery-9', 'Strong');
    await page.locator('#pwd input').fill('');
    expect(await strength.textContent()).toBe('');
  });

  test('theme switch sets and saves the mode; toggle flips light and dark; top drawer opens from the top', async () => {
    const pick = (m: string) => page.evaluate((mode) => (document.getElementById('ts')!.shadowRoot!.querySelector(`input[value="${mode}"]`) as HTMLElement).click(), m);
    await listen('ts', 'pm-change');
    await pick('dark');
    expect(await page.evaluate(() => [document.documentElement.dataset.mode, JSON.parse(localStorage.getItem('pm-theme')!).mode])).toEqual(['dark', 'dark']);
    expect(await got('pm-change')).toEqual({ mode: 'dark' });
    await pick('system');
    expect(await page.evaluate(() => document.documentElement.dataset.mode ?? null)).toBeNull();
    await page.evaluate(() => document.getElementById('ts2')!.shadowRoot!.querySelector('button')!.click());
    expect(await page.evaluate(() => document.documentElement.dataset.mode)).toBe('dark');
    await page.evaluate(() => document.getElementById('ts2')!.shadowRoot!.querySelector('button')!.click());
    expect(await page.evaluate(() => document.documentElement.dataset.mode)).toBe('light');
    await page.evaluate(() => { delete document.documentElement.dataset.mode; localStorage.removeItem('pm-theme'); });
    await page.evaluate(() => (document.getElementById('dr-top') as unknown as { show(): void }).show());
    await page.waitForFunction(() => document.getElementById('dr-top')!.shadowRoot!.querySelector('dialog')!.open);
    // It slides down from the top edge: it is measured once it has arrived.
    await arrived(page.locator('#dr-top'));
    await page.evaluate(() => Promise.all(document.getElementById('dr-top')!.shadowRoot!.querySelector('dialog')!.getAnimations().map((a) => a.finished)));
    const box = await page.evaluate(() => { const d = document.getElementById('dr-top')!.shadowRoot!.querySelector('dialog')!; const r = d.getBoundingClientRect(); return [d.open, Math.round(r.top), Math.round(r.width) >= innerWidth - 20]; });
    expect(box).toEqual([true, 0, true]);
    await page.keyboard.press('Escape');
    // Closed (its exit transition has run) before the next test starts.
    await page.waitForFunction(() => !document.getElementById('dr-top')!.shadowRoot!.querySelector('dialog')!.open);
  });

  test('theme switch and theme settings: a controller that holds what they show draws nothing again; a different choice does', async () => {
    // A page is drawn from `data-mode` and the other attributes on <html>, which the no-flash script writes from the
    // saved choices. The controller an app hands over a moment later holds the same choices: being handed it was a
    // change of its own, and both elements drew themselves a second time on every page load.
    const out = await page.evaluate(async () => {
      delete document.documentElement.dataset.mode;
      type Choices = Record<string, string | null>;
      type Follower = HTMLElement & { updateComplete: Promise<boolean>; isUpdatePending: boolean; controller?: unknown };
      /** As a ThemeController is: `subscribe` answers at once with the state, then on every change. */
      const controllerOf = (state: Choices) => {
        const listeners = new Set<(s: Choices) => void>();
        return {
          state,
          set(patch: Choices) { Object.assign(state, patch); for (const fn of listeners) fn({ ...state }); },
          subscribe(fn: (s: Choices) => void) { listeners.add(fn); fn({ ...state }); return () => { listeners.delete(fn); }; },
          listeners: () => listeners.size,
        };
      };
      const results: Record<string, unknown> = {};
      const follower = (el: HTMLElement): el is Follower => 'updateComplete' in el && 'isUpdatePending' in el;
      for (const tag of ['pm-theme-switch', 'pm-theme-settings']) {
        const el = document.createElement(tag);
        if (!follower(el)) throw new Error(`<${tag}> is not defined`);
        document.body.append(el);
        await el.updateComplete;
        const mode = () => el.shadowRoot!.querySelector<HTMLInputElement>('input[type="radio"]:checked')?.value;
        let drawn = 0;
        const seen = new MutationObserver((records) => { drawn += records.length; });
        seen.observe(el.shadowRoot!, { subtree: true, childList: true, attributes: true, characterData: true });
        // What an untouched page shows, as a ThemeController holds it (with the choices these elements do not show).
        const controller = controllerOf({ mode: 'system', theme: null, surface: null, radius: null, density: null, motion: null, font: null, textSize: null, transition: null, mobile: null });
        el.controller = controller;
        const handed = el.isUpdatePending;
        // A choice neither element shows (the phone layout).
        controller.set({ mobile: 'native' });
        const other = el.isUpdatePending;
        await el.updateComplete;
        seen.takeRecords();
        const redrawn = drawn;
        // A choice they show.
        controller.set({ mode: 'dark' });
        const changed = el.isUpdatePending;
        await el.updateComplete;
        const shown = mode();
        // Taken out of the page it lets go of the controller; put back it follows it again.
        el.remove();
        const left = controller.listeners();
        controller.set({ mode: 'light' });
        document.body.append(el);
        await el.updateComplete;
        const back = [controller.listeners(), mode()];
        seen.disconnect();
        el.remove();
        results[tag] = { handed, other, redrawn, changed, shown, left, back };
      }
      return results;
    });
    const expected = { handed: false, other: false, redrawn: 0, changed: true, shown: 'dark', left: 0, back: [1, 'light'] };
    expect(out).toEqual({ 'pm-theme-switch': expected, 'pm-theme-settings': expected });
  });

  test('menu: a submenu that the pointer opened stays when its item is clicked, and one that a click opened closes with the next', async () => {
    const open = () => page.evaluate(() => document.getElementById('m2-sub')!.matches(':popover-open'));
    await page.locator('#m2-btn').click();
    await page.locator('#m2-a').hover();
    await page.locator('#m2-sub-btn').hover();
    await eventually(async () => expect(await open()).toBe(true));
    await page.mouse.down();
    await page.mouse.up();
    await page.evaluate(() => new Promise((done) => setTimeout(done, 100)));
    expect(await open()).toBe(true);
    // The keys go on in the submenu, as after a click that opens it.
    expect(await page.evaluate(() => document.activeElement?.closest('pm-menu')?.id)).toBe('m2-sub');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await eventually(async () => expect(await page.evaluate(() => document.getElementById('m2')!.matches(':popover-open'))).toBe(false));
    await page.mouse.move(0, 0);
    // Without a pointer that hovers (a finger, a screen reader) a click opens it, and the next one closes it.
    await page.locator('#m2-btn').click();
    for (const now of [true, false]) {
      await page.evaluate(() => { document.getElementById('m2-sub-btn')!.click(); });
      await eventually(async () => expect(await open()).toBe(now));
    }
    await page.keyboard.press('Escape');
    await page.mouse.move(0, 0);
  });

  test('menu: submenu opens with Arrow Right, closes with Arrow Left, selecting closes the chain; checkbox and radio items', async () => {
    const open = (id: string) => page.evaluate((i) => document.getElementById(i)!.matches(':popover-open'), id);
    // Focus moves when the menu has opened or closed, a moment after the key.
    const focused = (id: string) => eventually(async () => expect(await page.evaluate(() => document.activeElement?.id)).toBe(id));
    await page.locator('#m2-btn').click();
    await focused('m2-a');
    await page.keyboard.press('ArrowDown');
    await focused('m2-sub-btn');
    // Arrow Down in the parent skips the submenu's items.
    await page.keyboard.press('ArrowDown');
    await focused('m2-c');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowRight');
    expect(await open('m2-sub')).toBe(true);
    await focused('m2-s1');
    expect(await page.evaluate(() => document.getElementById('m2-sub-btn')!.getAttribute('aria-expanded'))).toBe('true');
    // The submenu sits beside its item, not over the parent menu.
    const beside = await page.evaluate(() => { const a = document.getElementById('m2')!.getBoundingClientRect(); const b = document.getElementById('m2-sub')!.getBoundingClientRect(); return b.left >= a.right - 12 || b.right <= a.left + 12; });
    expect(beside).toBe(true);
    await page.keyboard.press('ArrowLeft');
    expect(await open('m2-sub')).toBe(false);
    expect(await open('m2')).toBe(true);
    await focused('m2-sub-btn');
    await page.keyboard.press('ArrowRight');
    await focused('m2-s1');
    await listen('m2', 'pm-select');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    expect(await open('m2')).toBe(false);
    expect(await open('m2-sub')).toBe(false);
    expect(await got('pm-select')).toBeTruthy();
    await focused('m2-btn');
    // Checkbox item toggles and keeps the menu open; radio item moves the tick within its group and closes.
    await page.locator('#m2-btn').click();
    await page.locator('#m2-c').click();
    expect(await page.evaluate(() => document.getElementById('m2-c')!.getAttribute('aria-checked'))).toBe('true');
    expect(await open('m2')).toBe(true);
    await page.locator('#m2-r2').click();
    expect(await page.evaluate(() => ['m2-r1', 'm2-r2'].map((i) => document.getElementById(i)!.getAttribute('aria-checked')))).toEqual(['false', 'true']);
    expect(await open('m2')).toBe(false);
  });

  test('menubar: roving focus, Arrow Down opens, Left and Right switch menus', async () => {
    const open = (id: string) => page.evaluate((i) => document.getElementById(i)!.matches(':popover-open'), id);
    // Focus moves when the menu has opened or closed, a moment after the key.
    const focused = (id: string) => eventually(async () => expect(await page.evaluate(() => document.activeElement?.id)).toBe(id));
    expect(await page.evaluate(() => [document.getElementById('mb')!.getAttribute('role'), document.getElementById('mb-1')!.tabIndex, document.getElementById('mb-2')!.tabIndex, document.getElementById('mb-1')!.getAttribute('role')])).toEqual(['menubar', 0, -1, 'menuitem']);
    await page.locator('#mb-1').focus();
    await page.keyboard.press('ArrowRight');
    await focused('mb-2');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowDown');
    expect(await open('mb-m1')).toBe(true);
    await focused('mb-new');
    await page.keyboard.press('ArrowRight');
    expect(await open('mb-m1')).toBe(false);
    expect(await open('mb-m2')).toBe(true);
    await focused('mb-undo');
    await page.keyboard.press('Escape');
    expect(await open('mb-m2')).toBe(false);
  });

  test('popover: hover card opens on hover and focus, stays open over the card, closes on leave and Escape', async () => {
    const open = () => page.evaluate(() => document.getElementById('hc')!.matches(':popover-open'));
    await page.mouse.move(5, 5);
    await page.locator('#hc-a').hover();
    await eventually(async () => expect(await open()).toBe(true));
    const above = await page.evaluate(() => document.getElementById('hc')!.getBoundingClientRect().bottom <= document.getElementById('hc-a')!.getBoundingClientRect().top + 2);
    expect(above).toBe(true);
    // Straight there: hover() may scroll the page first, and then the pointer is over the card no more.
    const link = await page.evaluate(() => { const r = document.getElementById('hc-link')!.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] as const; });
    await page.mouse.move(...link);
    // A fixed wait, on purpose: this shows that the card does NOT close while the pointer is over it.
    await page.waitForTimeout(350);
    expect(await open()).toBe(true);
    await page.mouse.move(5, 5);
    await eventually(async () => expect(await open()).toBe(false));
    await page.locator('#hc-a').focus();
    await eventually(async () => expect(await open()).toBe(true));
    await page.keyboard.press('Escape');
    expect(await open()).toBe(false);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  });

  test('code block: a long line scrolls inside a narrow block instead of being cut off', async () => {
    const m = await page.evaluate(async () => {
      const box = document.createElement('div');
      box.style.cssText = 'inline-size: 200px';
      const el = document.createElement('pm-code-block');
      el.textContent = `const line = '${'x'.repeat(200)}';`;
      box.append(el);
      document.body.append(box);
      await (el as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
      const pre = el.shadowRoot!.querySelector('pre')!;
      const r = { block: el.getBoundingClientRect().width, pre: pre.getBoundingClientRect().width, scrolls: pre.scrollWidth > pre.clientWidth };
      box.remove();
      return r;
    });
    expect(m.block).toBeLessThanOrEqual(200);
    expect(m.pre).toBeLessThanOrEqual(m.block);
    expect(m.scrolls).toBe(true);
  });

  test('code that grows keeps the lines that stand above, and a long comment stays one', async () => {
    const seen = await page.evaluate(async () => {
      const el = Object.assign(document.createElement('pm-code-block'), { language: 'js' as const });
      document.body.append(el);
      const lines = (n: number) => Array.from({ length: n }, (_, i) => `run(${i});\n`).join('');
      const code = `${lines(60)}/* ${lines(120)}*/\n${lines(60)}`;
      el.code = code;
      await el.updateComplete;
      const parts = () => [...el.shadowRoot!.querySelectorAll('code > span')];
      const [first, comment] = [parts()[0], el.shadowRoot!.querySelector('.t-c')];
      el.code = `${code}end();`;
      await el.updateComplete;
      const answer = {
        stay: [first, comment].map((part) => !!part?.isConnected), comments: el.shadowRoot!.querySelectorAll('.t-c').length,
        comment: comment?.textContent === `/* ${lines(120)}*/`, text: el.shadowRoot!.querySelector('code')!.textContent === `${code}end();`,
      };
      el.remove();
      return answer;
    });
    expect(seen).toEqual({ stay: [true, true], comments: 1, comment: true, text: true });
  });

  test('the parts of a list item, a quote and a definition have space between them, and those of a card in a text keep their own', async () => {
    const gaps = await page.evaluate(async () => {
      const box = document.createElement('div');
      box.className = 'pm-prose';
      const code = '<pm-code-block label="a.ts">run(a);</pm-code-block>';
      box.innerHTML = `<ul><li><p>One</p>${code}<p>Two</p><p>Three</p></li><li>Plain</li></ul><blockquote><p>One</p><p>Two</p></blockquote>
        <dl><dt>Term</dt><dd>One<pre>run(a);</pre><p>Two</p></dd></dl><div class="pm-stack" style="gap: 3px"><p>One</p><p>Two</p></div>`;
      document.body.append(box);
      await customElements.whenDefined('pm-code-block');
      await new Promise((r) => setTimeout(r, 100));
      const below = (selector: string) => [...box.querySelectorAll(selector)].map((el) => {
        const before = el.previousElementSibling;
        return before ? Math.round(el.getBoundingClientRect().top - before.getBoundingClientRect().bottom) : 0;
      });
      const seen = { item: below('li > * + *'), quote: below('blockquote > * + *'), definition: below('dd > * + *'), own: below('.pm-stack > * + *') };
      box.remove();
      return seen;
    });
    for (const parts of [gaps.item, gaps.quote, gaps.definition]) for (const gap of parts) expect(gap).toBeWithin(8, 20);
    expect(gaps.item).toHaveLength(3);
    expect(gaps.own).toEqual([3]);
  });

  test('code is read from left to right on a page that is read from right to left, and what stands around it is not', async () => {
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', `<div id="code-rtl" dir="rtl">
        <pm-code-block label="a.js">if (a[0]) {\n  run(a);\n}</pm-code-block><pm-code-block label="b.js"><pre>run(a);</pre></pm-code-block><pm-code-block compact prompt="$">npm install (a)</pm-code-block>
        <pm-editor label="Note" value="&lt;p&gt;Use &lt;code&gt;run(a);&lt;/code&gt;&lt;/p&gt;&lt;pre&gt;run(a);&lt;/pre&gt;"></pm-editor><pm-block-editor label="Page" value="&lt;p&gt;Use &lt;code&gt;run(a);&lt;/code&gt;&lt;/p&gt;&lt;pre&gt;&lt;code&gt;run(a);&lt;/code&gt;&lt;/pre&gt;"></pm-block-editor>
        <pm-ai-response value="Use \`run(a);\`"></pm-ai-response><div class="pm-prose"><p>Use <code>run(a);</code></p></div><div class="pm-shell-command" data-prompt="$"><code>npm install (a)</code></div></div>`);
    });
    const code = page.locator('#code-rtl').locator('pre, code');
    await updated(page.locator('#code-rtl'));
    await eventually(async () => expect(await code.count()).toBeGreaterThanOrEqual(13));
    const wrong = await code.evaluateAll((all) => all.flatMap((el) => {
      // Where the first and the last character are drawn, on their own line.
      const texts: Text[] = [];
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) if (walk.currentNode instanceof Text && walk.currentNode.data.trim()) texts.push(walk.currentNode);
      const [first, last] = [texts[0], texts.at(-1)];
      if (!first || !last) return [];
      const at = (node: Text, i: number) => { const range = document.createRange(); range.setStart(node, i); range.setEnd(node, i + 1); return range.getBoundingClientRect(); };
      const [start, end] = [at(first, 0), at(last, last.data.trimEnd().length - 1)];
      const ordered = Math.abs(start.top - end.top) > 4 || start.left < end.left;
      const { direction } = getComputedStyle(el);
      const host = (el.getRootNode() as ShadowRoot).host ?? el.parentElement;
      return ordered && direction === 'ltr' ? [] : [`${host?.localName} ${el.localName}: ${direction}, ${ordered}`];
    }));
    expect(wrong).toEqual([]);
    const around = await page.locator('#code-rtl').locator('.pm-code-bar, .pm-editor-toolbar, .pm-be-doc > p').evaluateAll((all) => [...new Set(all.map((el) => getComputedStyle(el).direction))]);
    expect(around).toEqual(['rtl']);
    // Far from the screen a block is not drawn yet. Its lines run as they will, and a bar with a label as the page does.
    const far = await page.locator('#code-rtl').evaluate((box) => {
      box.innerHTML = '<div style="block-size: 9000px"></div><pm-code-block>run(a);</pm-code-block><pm-code-block label="b.js"><pre>run(a);</pre></pm-code-block>';
      return [...box.querySelectorAll('pm-code-block')].map((el) => [el.matches(':state(undrawn)'), getComputedStyle(el).direction]);
    });
    expect(far).toEqual([[true, 'ltr'], [true, 'rtl']]);
    // What says its own direction has it.
    expect(await page.locator('#code-rtl').evaluate((el) => { el.innerHTML = '<pre dir="rtl"></pre>'; return getComputedStyle(el.firstElementChild!).direction; })).toBe('rtl');
    await page.locator('#code-rtl').evaluate((el) => { el.remove(); });
  });

  test('code block: far from the screen it has the height it is drawn with, whatever its bar holds', async () => {
    const long = 'A Solidity contract checking an ML-DSA signature through the precompile';
    const moved = await page.evaluate(async (long) => {
      const code = 'address constant A = address(0x0100);\naddress constant B = address(0x0200);';
      const pre = `<pre>${code}</pre>`;
      const versions = (names: string[]) => names.map((name) => `<pre data-variant="${name}">${code}</pre>`).join('');
      const inside = { text: code, pre, two: versions(['npm', 'bun']), many: versions(['TypeScript', 'JavaScript', 'Python', 'Rust']), actions: `<button slot="actions">Open in the playground</button>${pre}` };
      const box = document.body.appendChild(document.createElement('div'));
      box.id = 'code-heights';
      box.innerHTML = '<div style="block-size: 9000px"></div>' + ['ltr', 'rtl'].map((dir) => [320, 390, 600, 1280].map((width) => ['Short', long].map((label) =>
        Object.entries(inside).map(([kind, html]) => `<div dir="${dir}" style="inline-size: ${width}px"><pm-code-block data-kind="${kind} ${dir} ${width} ${label.length}" label="${label}">${html}</pm-code-block></div>`).join('')).join('')).join('')).join('');
      const blocks = [...box.querySelectorAll('pm-code-block')];
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const before = blocks.map((el) => ({ el, waited: el.matches(':state(undrawn)'), height: el.getBoundingClientRect().height }));
      for (const el of blocks) await el.updateComplete;
      const out = before.map(({ el, waited, height }) => ({ kind: el.dataset['kind']!, waited, by: Math.round((el.getBoundingClientRect().height - height) * 10) / 10 }));
      const label = blocks.at(-4)!.shadowRoot!.querySelector<HTMLElement>('.pm-code-label')!;
      // A short one in a right-to-left page: its own direction, and the side of its bar.
      const short = [...box.querySelectorAll('[dir="rtl"] [label="Short"]')].at(-1)!.shadowRoot!.querySelector<HTMLElement>('.pm-code-label')!;
      const cut = [getComputedStyle(short).direction, (() => { const text = document.createRange(); text.selectNodeContents(short); return Math.round(short.parentElement!.getBoundingClientRect().right - text.getBoundingClientRect().right) < 20; })()];
      box.remove();
      return { cut, moved: out.filter((one) => one.by), waited: out.filter((one) => one.waited).map((one) => one.kind), title: label.title };
    }, long);
    expect(moved.moved).toEqual([]);
    // A label alone never keeps a block from waiting.
    expect(moved.waited.filter((kind) => /^(?:text|pre) /.test(kind))).toHaveLength(32);
    expect(moved.title).toBe(long);
    // An English label in a right-to-left page is cut at its end, and stands at the page's side.
    expect(moved.cut).toEqual(['ltr', true]);
  });

  test('code block: reads and dedents its text, colours tokens, numbers lines, collapses and copies', async () => {
    const sr = (sel: string) => page.evaluate((q) => { const r = document.getElementById('cblock')!.shadowRoot!; const el = r.querySelector(q); return el ? { text: el.textContent, n: r.querySelectorAll(q).length } : null; }, sel);
    expect(await prop<string>('cblock', 'value')).toBe('const a = 1;\nconst b = "two";\n// three\nexport { a, b };');
    expect((await sr('.pm-code-line'))?.n).toBe(4);
    expect((await sr('.t-k'))?.text).toBe('const');
    expect((await sr('.t-c'))?.text).toBe('// three');
    expect((await sr('.pm-code-label'))?.text).toBe('demo.ts');
    expect(await page.evaluate(() => document.getElementById('cblock')!.shadowRoot!.querySelector('.pm-code')!.hasAttribute('data-collapsed'))).toBe(true);
    await page.evaluate(() => (document.getElementById('cblock')!.shadowRoot!.querySelector('.pm-code-more') as HTMLElement).click());
    expect(await page.evaluate(() => document.getElementById('cblock')!.shadowRoot!.querySelector('.pm-code')!.hasAttribute('data-collapsed'))).toBe(false);
    // Wrap: a toggle in the bar, its state the wrap attribute.
    const wrapped = () => page.evaluate(() => [document.getElementById('cblock')!.hasAttribute('wrap'), document.getElementById('cblock')!.shadowRoot!.querySelector('[part="wrap"]')!.getAttribute('aria-pressed'), getComputedStyle(document.getElementById('cblock')!.shadowRoot!.querySelector('pre')!).whiteSpace]);
    expect(await wrapped()).toEqual([false, 'false', 'pre']);
    await page.evaluate(() => (document.getElementById('cblock')!.shadowRoot!.querySelector('[part="wrap"]') as HTMLElement).click());
    expect(await wrapped()).toEqual([true, 'true', 'pre-wrap']);
    await page.evaluate(() => (document.getElementById('cblock')!.shadowRoot!.querySelector('[part="wrap"]') as HTMLElement).click());
    await listen('cblock', 'pm-copy');
    await page.evaluate(() => (document.getElementById('cblock')!.shadowRoot!.querySelector('[part="copy"]') as HTMLElement).click());
    await eventually(async () => expect(await got('pm-copy')).toBeTruthy());
    expect(await clipboardText(page)).toContain('export { a, b };');
    expect(await got('pm-copy')).toBeTruthy();
  });

  test('code block: preserves indented bodies, including Makefile tabs, and excludes actions from Copy', async () => {
    const snippets = ['def f():\n    return 1', 'services:\n  web:\n    image: app', 'all:\n\tbuild\n\ttest'];
    const values = await page.evaluate((texts) => {
      const box = document.createElement('section');
      box.id = 'indented-code';
      for (const text of texts) {
        const block = document.createElement('pm-code-block');
        block.append(text, Object.assign(document.createElement('button'), { slot: 'actions', textContent: 'Run' }));
        box.append(block);
      }
      document.body.append(box);
      return [...box.querySelectorAll('pm-code-block')].map(block => block.value);
    }, snippets);
    const box = page.locator('#indented-code');
    try {
      expect(values).toEqual(snippets);
      await box.locator('pm-code-block').last().locator('[part="copy"]').click();
      await eventually(async () => expect(await clipboardText(page)).toBe(snippets[2]!));
    } finally {
      await box.evaluate(el => el.remove());
    }
  });

  test('code block: a command (prompt, compact) draws its prompt, which is not copied, and puts Copy at the end of the line with no bar', async () => {
    await page.evaluate(() => {
      const box = document.createElement('div');
      box.id = 'cb-cmd-box';
      box.innerHTML = '<pm-code-block id="cb-cmd" compact prompt="$" language="shell">npm create acme</pm-code-block>';
      document.body.append(box);
    });
    await page.waitForFunction(() => document.getElementById('cb-cmd')?.shadowRoot?.querySelector('pre'));
    const shape = await page.evaluate(() => {
      const r = document.getElementById('cb-cmd')!.shadowRoot!;
      const line = r.querySelector('.pm-code-line')!;
      const pre = r.querySelector('pre')!.getBoundingClientRect();
      const copy = r.querySelector('[part="copy"]')!.getBoundingClientRect();
      return {
        bar: !!r.querySelector('.pm-code-bar'),
        prompt: getComputedStyle(line, '::before').content,
        text: line.textContent,
        copyBeside: copy.left >= pre.right - 1 && Math.abs(copy.top + copy.height / 2 - (pre.top + pre.height / 2)) < 2,
        label: r.querySelector('pre')!.getAttribute('aria-label'),
      };
    });
    expect(shape.bar).toBe(false);
    expect(shape.prompt).toContain('$');
    expect(shape.text).toBe('npm create acme');
    expect(shape.copyBeside).toBe(true);
    expect(shape.label).toBe('Command');
    await page.evaluate(() => (document.getElementById('cb-cmd')!.shadowRoot!.querySelector('[part="copy"]') as HTMLElement).click());
    await eventually(async () => expect(await clipboardText(page)).toBe('npm create acme'));
    await page.evaluate(() => document.getElementById('cb-cmd-box')!.remove());
  });

  test('code block: Shiki\'s two themes (light and dark as custom properties) show the colours of the mode in use', async () => {
    const colours = () => page.evaluate(() => ['cb-shiki', 'cb-shiki-class'].map((id) => getComputedStyle(document.querySelector(`#${id} .tok`)!).color));
    await page.evaluate(async () => {
      const box = document.createElement('div');
      box.id = 'cb-shiki-box';
      const pre = '<pre class="shiki" style="--shiki-light:#111111;--shiki-dark:#eeeeee" tabindex="0"><code><span class="line"><span class="tok" style="--shiki-light:#d73a49;--shiki-dark:#ff7b72">const</span> a = 1</span></code></pre>';
      box.innerHTML = `<pm-code-block id="cb-shiki">${pre}</pm-code-block><div class="pm-code" id="cb-shiki-class">${pre}</div>`;
      document.body.append(box);
      await (box.firstElementChild as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
    });
    const root = await page.evaluate(() => document.documentElement.getAttribute('data-mode'));
    await page.evaluate(() => document.documentElement.setAttribute('data-mode', 'light'));
    expect(await colours()).toEqual(['rgb(215, 58, 73)', 'rgb(215, 58, 73)']);
    await page.evaluate(() => document.documentElement.setAttribute('data-mode', 'dark'));
    expect(await colours()).toEqual(['rgb(255, 123, 114)', 'rgb(255, 123, 114)']);
    await page.evaluate((m) => { if (m === null) document.documentElement.removeAttribute('data-mode'); else document.documentElement.setAttribute('data-mode', m); document.getElementById('cb-shiki-box')!.remove(); }, root);
  });

  test('code block: Shiki\'s CSS-variables theme takes the theme\'s token colours, in both modes', async () => {
    // createCssVariablesTheme writes `color: var(--shiki-token-keyword)` on spans: the block names those roles.
    const read = () => page.evaluate(() => {
      const probe = document.getElementById('cb-vars-probe')!;
      const tok = (id: string) => getComputedStyle(document.querySelector(`#${id} .kw`)!).color;
      return { block: tok('cb-vars'), cls: tok('cb-vars-class'), want: getComputedStyle(probe).color };
    });
    await page.evaluate(async () => {
      const box = document.createElement('div');
      box.id = 'cb-vars-box';
      const pre = '<pre class="shiki" style="background-color:var(--shiki-background);color:var(--shiki-foreground)"><code><span class="line"><span class="kw" style="color:var(--shiki-token-keyword)">const</span> a = 1</span></code></pre>';
      box.innerHTML = `<pm-code-block id="cb-vars">${pre}</pm-code-block><div class="pm-code" id="cb-vars-class">${pre}</div><span id="cb-vars-probe" style="color:color-mix(in oklab, var(--pm-color-accent-text) 78%, var(--pm-color-fg))">x</span>`;
      document.body.append(box);
      await (box.firstElementChild as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
    });
    const root = await page.evaluate(() => document.documentElement.getAttribute('data-mode'));
    for (const mode of ['light', 'dark']) {
      await page.evaluate((m) => document.documentElement.setAttribute('data-mode', m), mode);
      const c = await read();
      expect(c.block).toBe(c.want);
      expect(c.cls).toBe(c.want);
    }
    await page.evaluate((m) => { if (m === null) document.documentElement.removeAttribute('data-mode'); else document.documentElement.setAttribute('data-mode', m); document.getElementById('cb-vars-box')!.remove(); }, root);
  });

  test('code block: a <pre> highlighted elsewhere is shown as it is, with the bar, Wrap, max-lines and Copy of its text', async () => {
    // What a docs site's build writes (Shiki: colours on spans, light and dark as custom properties). Before, the
    // block showed only its text, highlighted again by its own highlighter, and the site's colours were lost.
    const read = () => page.evaluate(() => {
      const el = document.getElementById('cb-pre')!;
      const root = el.shadowRoot!;
      const pre = el.querySelector('pre')!;
      const slot = root.querySelector<HTMLSlotElement>('slot:not([name])');
      return {
        own: !!root.querySelector('[part="pre"]'),
        slotted: slot ? slot.assignedElements().map((n) => n.localName) : [],
        drawn: pre.getBoundingClientRect().height > 0,
        colour: getComputedStyle(pre.querySelector('.kw')!).color,
        label: root.querySelector('.pm-code-label')!.textContent,
        value: (el as HTMLElement & { value: string }).value,
        focusable: pre.tabIndex === 0,
        wrap: getComputedStyle(pre).whiteSpace,
        collapsed: root.querySelector('.pm-code')!.hasAttribute('data-collapsed') && getComputedStyle(pre).overflowY === 'hidden',
      };
    });
    await page.evaluate(async () => {
      const box = document.createElement('div');
      box.id = 'cb-pre-box';
      box.innerHTML = '<pm-code-block id="cb-pre" label="app.ts" max-lines="2"><pre class="shiki" style="--shiki-dark: #eee"><code><span class="line"><span class="kw" style="color: rgb(200, 30, 90)">const</span> a = 1;</span>\n<span class="line">const b = 2;</span>\n<span class="line">const c = 3;</span></code></pre></pm-code-block>';
      document.body.append(box);
      await (box.firstElementChild as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
    });
    try {
      expect(await read()).toEqual({
        own: false, slotted: ['pre'], drawn: true, colour: 'rgb(200, 30, 90)', label: 'app.ts',
        value: 'const a = 1;\nconst b = 2;\nconst c = 3;', focusable: true, wrap: 'pre', collapsed: true,
      });
      await page.evaluate(() => (document.getElementById('cb-pre')!.shadowRoot!.querySelector('[part="wrap"]') as HTMLElement).click());
      await eventually(async () => expect((await read()).wrap).toBe('pre-wrap'));
      await page.evaluate(() => (document.getElementById('cb-pre')!.shadowRoot!.querySelector('.pm-code-more') as HTMLElement).click());
      await eventually(async () => expect((await read()).collapsed).toBe(false));
      await page.evaluate(() => (document.getElementById('cb-pre')!.shadowRoot!.querySelector('[part="copy"]') as HTMLElement).click());
      await eventually(async () => expect(await clipboardText(page)).toBe('const a = 1;\nconst b = 2;\nconst c = 3;'));
      // Text, as before: highlighted by the block itself, in its own <pre>.
      await page.evaluate(async () => {
        const el = document.getElementById('cb-pre') as HTMLElement & { updateComplete: Promise<unknown> };
        el.textContent = 'const d = 4;';
        await new Promise(requestAnimationFrame);
        await el.updateComplete;
      });
      expect(await page.evaluate(() => {
        const root = document.getElementById('cb-pre')!.shadowRoot!;
        return [!!root.querySelector('[part="pre"] .t-k'), !!root.querySelector<HTMLSlotElement>('slot:not([name])')];
      })).toEqual([true, false]);
    } finally { await page.evaluate(() => document.getElementById('cb-pre-box')?.remove()); }
  });

  test('code block: versions of one snippet (<pre data-variant>) behind a switch in the bar; a sync key shows one choice in every block, kept for the next page', async () => {
    await page.evaluate(() => localStorage.removeItem('pm-code-variants'));
    const block = (id: string, extra = '') => `<pm-code-block id="${id}" label="app.tsx" sync="lang-test" ${extra}><pre data-variant="TSX"><code>const a: number = 1</code></pre><pre data-variant="JSX" data-label="app.jsx"><code>const a = 1</code></pre></pm-code-block>`;
    // A choice's name and the switch's text can differ: one key for .ts and .tsx snippets, "JS" or "JSX" on the switch.
    const read = (id: string) => page.evaluate((id) => {
      const el = document.getElementById(id) as HTMLElement & { variant?: string; value: string };
      const root = el.shadowRoot!;
      return {
        switch: [...root.querySelectorAll('.pm-code-switch button')].map((b) => `${b.textContent}${b.getAttribute('aria-pressed') === 'true' ? '*' : ''}`),
        shown: [...el.querySelectorAll(':scope > pre')].filter((p) => p.getBoundingClientRect().height > 0).map((p) => (p as HTMLElement).dataset.variant),
        label: root.querySelector('.pm-code-label')!.textContent,
        value: el.value,
        wrap: !!root.querySelector('[part="wrap"]'),
        action: (root.querySelector('slot[name="actions"]') as HTMLSlotElement | null)?.assignedElements().map((a) => a.textContent) ?? [],
      };
    }, id);
    await page.evaluate(async (html) => {
      const box = document.createElement('div');
      box.id = 'cb-var-box';
      box.innerHTML = html;
      document.body.append(box);
      await Promise.all([...box.querySelectorAll('pm-code-block')].map((b) => (b as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete));
    }, block('cb-v1', 'hide-wrap') + block('cb-v2').replace('</pm-code-block>', '<button slot="actions" type="button">Run</button></pm-code-block>') + '<pm-code-block id="cb-v3" sync="other"><pre data-variant="npm">npm i x</pre><pre data-variant="bun">bun add x</pre></pm-code-block><pm-code-block id="cb-v5" sync="lang-test"><pre data-variant="TSX" data-variant-label="TS"><code>let b: string</code></pre><pre data-variant="JSX" data-variant-label="JS"><code>let b</code></pre></pm-code-block>');
    try {
      expect(await read('cb-v1')).toEqual({ switch: ['TSX*', 'JSX'], shown: ['TSX'], label: 'app.tsx', value: 'const a: number = 1', wrap: false, action: [] });
      expect((await read('cb-v2')).action).toEqual(['Run']);
      await page.evaluate(() => {
        const w = window as unknown as { cbChanges: string[] };
        w.cbChanges = [];
        for (const id of ['cb-v1', 'cb-v2']) document.getElementById(id)!.addEventListener('pm-change', (e) => w.cbChanges.push(`${id}:${(e as CustomEvent<{ variant: string }>).detail.variant}`));
      });
      await page.evaluate(() => (document.getElementById('cb-v1')!.shadowRoot!.querySelectorAll('.pm-code-switch button')[1] as HTMLElement).click());
      await eventually(async () => expect((await read('cb-v2')).shown).toEqual(['JSX']));
      // The chosen one fires, the one that follows it does not.
      expect(await page.evaluate(() => (window as unknown as { cbChanges: string[] }).cbChanges)).toEqual(['cb-v1:JSX']);
      expect(await page.evaluate(() => document.getElementById('cb-v2')!.getAttribute('variant'))).toBe('JSX');
      expect(await read('cb-v1')).toEqual({ switch: ['TSX', 'JSX*'], shown: ['JSX'], label: 'app.jsx', value: 'const a = 1', wrap: false, action: [] });
      // Another key keeps its own choice.
      expect((await read('cb-v3')).shown).toEqual(['npm']);
      expect((await read('cb-v5')).switch).toEqual(['TS', 'JS*']);
      // Kept for the next page (and the stylesheet for blocks a client router brings in before they are defined).
      expect(await page.evaluate(() => [localStorage.getItem('pm-code-variants'), document.adoptedStyleSheets.some((sheet) => [...sheet.cssRules].some((rule) => rule.cssText.includes('data-variant="JSX"')))])).toEqual(['{"lang-test":"JSX"}', true]);
      await page.evaluate(async (html) => {
        const box = document.getElementById('cb-var-box')!;
        box.insertAdjacentHTML('beforeend', html);
        await (box.lastElementChild as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
      }, block('cb-v4'));
      expect((await read('cb-v4')).shown).toEqual(['JSX']);
      // Copy copies the version shown.
      await page.evaluate(() => (document.getElementById('cb-v4')!.shadowRoot!.querySelector('[part="copy"]') as HTMLElement).click());
      await eventually(async () => expect(await clipboardText(page)).toBe('const a = 1'));
    } finally { await page.evaluate(() => { document.getElementById('cb-var-box')?.remove(); document.getElementById('pm-code-variants')?.remove(); localStorage.removeItem('pm-code-variants'); }); }
  });

  test('qr code: draws a 29-module symbol with a quiet zone, names it, and explains an empty value', async () => {
    const info = await page.evaluate(() => { const svg = document.getElementById('qr')!.shadowRoot!.querySelector('svg')!; return [svg.getAttribute('viewBox'), svg.getAttribute('role'), svg.getAttribute('aria-label'), svg.querySelector('path')!.getAttribute('d')!.startsWith('M4 4h7v1h-7z')]; });
    expect(info).toEqual(['0 0 37 37', 'img', 'Open www.prismora.design', true]);
    expect(await page.evaluate(() => (document.getElementById('qr') as unknown as { toSvg(): string }).toSvg().startsWith('<svg xmlns'))).toBe(true);
    expect(await page.evaluate(() => document.getElementById('qr-long')!.shadowRoot!.querySelector('.pm-qr-error')?.textContent)).toBe('Nothing to encode');
  });

  test('virtual list: renders only the rows in view, keeps positions for screen readers, fires pm-end', async () => {
    const box = page.locator('#vl .pm-vlist');
    expect(await box.getAttribute('role')).toBe('status');
    expect(await box.getAttribute('tabindex')).toBeNull();
    await page.evaluate(() => { (document.getElementById('vl') as unknown as { items: string[] }).items = Array.from({ length: 5000 }, (_x, i) => `Row ${i + 1}`); });
    await updated(page.locator('#vl'));
    expect(await box.getAttribute('role')).toBe('list');
    expect(await box.getAttribute('tabindex')).toBe('0');
    const rows = () => page.evaluate(() => [...document.getElementById('vl')!.shadowRoot!.querySelectorAll('.pm-vlist-row')].map((r) => [r.textContent, r.getAttribute('aria-posinset'), r.getAttribute('aria-setsize')]));
    const first = await rows();
    expect(first.length).toBeLessThan(20);
    expect(first[0]).toEqual(['Row 1', '1', '5000']);
    expect(await page.evaluate(() => document.getElementById('vl')!.shadowRoot!.querySelector<HTMLElement>('.pm-vlist-space')!.offsetHeight)).toBe(150000);
    await page.evaluate(() => (document.getElementById('vl') as unknown as { scrollToIndex(i: number): void }).scrollToIndex(2500));
    const mid = await until(rows, (now) => now.some((r) => r[0] === 'Row 2501'));
    expect(mid.length).toBeLessThan(20);
    expect(mid.some((r) => r[0] === 'Row 2501')).toBe(true);
    await listen('vl', 'pm-end');
    await page.evaluate(() => (document.getElementById('vl') as unknown as { scrollToIndex(i: number): void }).scrollToIndex(4999));
    await eventually(async () => expect(await got('pm-end')).toEqual({ count: 5000 }));
  });

  test('signature: required until drawn, submits a PNG, clear empties it', async () => {
    const valid = () => page.evaluate(() => (document.getElementById('sig-form') as HTMLFormElement).checkValidity());
    const value = () => page.evaluate(() => new FormData(document.getElementById('sig-form') as HTMLFormElement).get('sig'));
    expect(await valid()).toBe(false);
    expect(await value()).toBe(null);
    const box = await page.evaluate(() => { const c = document.getElementById('sig')!.shadowRoot!.querySelector('canvas')!; c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(); return { x: r.left, y: r.top }; });
    await listen('sig', 'pm-change');
    await page.mouse.move(box.x + 30, box.y + 60);
    await page.mouse.down();
    await page.mouse.move(box.x + 80, box.y + 30, { steps: 4 });
    await page.mouse.move(box.x + 140, box.y + 80, { steps: 4 });
    await page.mouse.up();
    await eventually(async () => expect(await got('pm-change')).toEqual({ empty: false }));
    expect(await valid()).toBe(true);
    expect(String(await value()).startsWith('data:image/png;base64,')).toBe(true);
    expect(await page.evaluate(() => (document.getElementById('sig') as unknown as { strokes: unknown[][] }).strokes.length)).toBe(1);
    // Something was really drawn on the canvas.
    expect(await page.evaluate(() => { const c = document.getElementById('sig')!.shadowRoot!.querySelector('canvas')!; const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n > 50; })).toBe(true);
    await page.evaluate(() => (document.getElementById('sig')!.shadowRoot!.querySelector('[part="clear"]') as HTMLElement).click());
    await eventually(async () => expect(await prop<boolean>('sig', 'empty')).toBe(true));
    expect(await value()).toBe(null);
  });

  test('signature: the picture has the ink and the size of the pad, whether the pad is shown or not', async () => {
    type Pad = HTMLElement & { strokes: { x: number; y: number }[][]; toDataURL(): string; updateComplete: Promise<unknown> };
    await page.evaluate(() => {
      const box = Object.assign(document.createElement('form'), { id: 'sig-later', innerHTML: '<div hidden><pm-signature id="pad" name="pad" label="Signature" required style="inline-size: 20rem"></pm-signature></div>' });
      document.querySelector('main')!.prepend(box);
    });
    const shown = (yes: boolean, width = '20rem') => page.evaluate(async ([yes, width]) => {
      const pad = document.getElementById('pad')!;
      pad.style.inlineSize = width; pad.parentElement!.hidden = !yes;
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    }, [yes, width] as const);
    /** Size and ink of a picture: `form` is what is sent, `now` what the app gets when it asks. */
    const picture = (which: 'form' | 'now') => page.evaluate(async (which) => {
      const pad = document.getElementById('pad') as Pad;
      const url = which === 'now' ? pad.toDataURL() : String(new FormData(document.getElementById('sig-later') as HTMLFormElement).get('pad'));
      const img = Object.assign(new Image(), { src: url });
      await img.decode();
      const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const px = ctx.getImageData(0, 0, c.width, c.height).data;
      let ink = 0, right = 0;
      for (let i = 3; i < px.length; i += 4) if (px[i]! > 0) { ink++; right = Math.max(right, ((i - 3) / 4) % c.width); }
      const r = Math.min(3, devicePixelRatio);
      return { width: Math.round(c.width / r), height: Math.round(c.height / r), ink, right: Math.round(right / r) };
    }, which);
    try {
      // A saved signature put back while nobody sees the pad: it is in the form, with all of its ink.
      await page.evaluate(async () => {
        const pad = document.getElementById('pad') as Pad;
        await pad.updateComplete;
        pad.strokes = [[{ x: 20, y: 40 }, { x: 120, y: 90 }, { x: 250, y: 30 }]];
      });
      const before = await picture('form');
      expect(before.ink).toBeGreaterThan(200);
      expect(before.right).toBeGreaterThan(245);
      expect(await page.evaluate(() => (document.getElementById('sig-later') as HTMLFormElement).checkValidity())).toBe(true);
      // Shown for the first time: the picture takes the size of the pad, and nobody is told that something was drawn.
      await listen('pad', 'pm-change');
      await shown(true);
      const size = await page.evaluate(() => { const c = document.getElementById('pad')!.shadowRoot!.querySelector('canvas')!; return { width: c.clientWidth, height: c.clientHeight }; });
      const whole = await picture('form');
      expect(whole).toMatchObject(size);
      expect(whole.ink).toBeGreaterThan(200);
      expect(await got('pm-change')).toBeUndefined();
      // Hidden again (the next step of a form): the same picture.
      await shown(false);
      expect(await picture('now')).toEqual(whole);
      expect(await picture('form')).toEqual(whole);
      // On a pad that became narrower the ink is not cut off in the picture.
      await shown(true, '10rem');
      expect((await picture('now')).right).toBe(whole.right);
    } finally {
      await page.evaluate(() => document.getElementById('sig-later')?.remove());
    }
  });

  test('tour: steps through targets, moves and returns focus, Escape skips', async () => {
    const state = () => page.evaluate(() => { const t = document.getElementById('tour') as unknown as { index: number }; const card = document.querySelector('.pm-tour-card'); return { index: t.index, title: card?.querySelector('.pm-tour-title')?.textContent, count: card?.querySelector('.pm-tour-count')?.textContent, inCard: !!card?.contains(document.activeElement), buttons: [...(card?.querySelectorAll('button') ?? [])].map((b) => b.textContent) }; });
    // Waits are for what is read next, not for a time: the card is drawn for a step and holds focus. A step scrolls its
    // target into view smoothly and puts the ring on it in the frame after each scroll event, so a fixed pause could
    // read the ring before it was placed or while the page still moved under it (WebKit on a busy machine).
    const atStep = (title: string) => page.waitForFunction((t) => { const card = document.querySelector('.pm-tour-card'); return card?.querySelector('.pm-tour-title')?.textContent === t && card.contains(document.activeElement); }, title);
    await page.locator('#tour-t1').focus();
    await page.evaluate(() => (document.getElementById('tour') as unknown as { start(): void }).start());
    await atStep('One');
    expect(await state()).toEqual({ index: 0, title: 'One', count: '1 of 3', inCard: true, buttons: ['Skip', 'Next'] });
    // The ring surrounds the target, and still does once the page has stopped moving (two frames with both in one place).
    await page.waitForFunction(() => {
      const r = document.querySelector('.pm-tour-ring')!.getBoundingClientRect(); const t = document.getElementById('tour-t1')!.getBoundingClientRect();
      const w = window as unknown as { __tourAt?: string };
      const at = `${r.left},${r.top},${r.width},${r.height},${t.left},${t.top}`, still = w.__tourAt === at;
      w.__tourAt = at;
      return still && r.left < t.left && r.right > t.right && r.top < t.top && r.bottom > t.bottom;
    });
    await page.keyboard.press('Enter');
    await atStep('Two');
    expect(await state()).toEqual({ index: 1, title: 'Two', count: '2 of 3', inCard: true, buttons: ['Skip', 'Back', 'Next'] });
    await listen('tour', 'pm-finish');
    await page.evaluate(() => { const t = document.getElementById('tour') as unknown as { next(): void }; t.next(); });
    await atStep('Three');
    expect((await state()).buttons).toEqual(['Back', 'Done']);
    await page.evaluate(() => (document.querySelector('.pm-tour-card [data-act="next"]') as HTMLElement).click());
    expect(await got('pm-finish')).toEqual({ index: 2 });
    expect(await page.evaluate(() => [document.querySelector('.pm-tour-card'), document.activeElement?.id])).toEqual([null, 'tour-t1']);
    await listen('tour', 'pm-skip');
    await page.evaluate(() => (document.getElementById('tour') as unknown as { start(): void }).start());
    await atStep('One');
    await page.keyboard.press('Escape');
    expect(await got('pm-skip')).toEqual({ index: 0 });
    expect(await page.evaluate(() => document.querySelector('.pm-tour-card'))).toBe(null);
  });

  const pickData = () => page.evaluate(() => { const out: Record<string, string[]> = {}; for (const [k, v] of new FormData(document.getElementById('pick-form') as HTMLFormElement)) (out[k] ??= []).push(String(v)); return out; });
  /** Run a function (given as source) against an element's shadow root. */
  const inShadow = <T>(id: string, fn: string) => page.evaluate(([i, f]) => new Function('r', `return (${f})(r)`)(document.getElementById(i!)!.shadowRoot) as T, [id, fn]) as Promise<T>;

  test('cascader: keyboard through the levels, leaf-only choice, path in the field, form value', async () => {
    const trigger = () => inShadow<(string | null)[]>('casc', `(r) => { const b = r.querySelector('button'); return [b.getAttribute('aria-expanded'), b.textContent.trim(), b.getAttribute('aria-activedescendant')]; }`);
    await page.evaluate(() => document.getElementById('casc')!.focus());
    expect((await trigger())[1]).toBe('Select…');
    await page.keyboard.press('ArrowDown');
    await eventually(async () => expect(await trigger()).toEqual(['true', 'Select…', 'o-de']));
    expect(await inShadow<number>('casc', `(r) => r.querySelectorAll('.pm-cascader-panel ul').length`)).toBe(2);
    // Enter on a branch opens it instead of choosing it.
    await page.keyboard.press('Enter');
    expect((await trigger())[2]).toBe('o-de-be');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    expect((await trigger())[2]).toBe('o-munich');
    expect(await inShadow<number>('casc', `(r) => r.querySelectorAll('.pm-cascader-panel ul').length`)).toBe(3);
    await page.keyboard.press('ArrowLeft');
    expect((await trigger())[2]).toBe('o-de-by');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    await listen('casc', 'pm-change');
    await page.keyboard.press('Enter');
    expect(await got('pm-change')).toEqual({ value: 'nuremberg', path: ['de', 'de-by', 'nuremberg'] });
    expect(await trigger()).toEqual(['false', 'Germany / Bavaria / Nuremberg', null]);
    expect((await pickData()).city).toEqual(['nuremberg']);
    // Disabled options are skipped: Down from Japan stays on Japan (Iceland is disabled).
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
    expect((await trigger())[2]).toBe('o-jp');
    await page.keyboard.press('Escape');
    expect((await trigger())[0]).toBe('false');
  });

  test('tree select: single choice expands branches; multiple ticks a whole branch and shows mixed parents', async () => {
    await page.evaluate(() => document.getElementById('ts-one')!.focus());
    await page.keyboard.press('ArrowDown');
    const active = (id: string) => inShadow<string | null>(id, `(r) => r.querySelector('[data-active]')?.id ?? null`);
    await eventually(async () => expect(await active('ts-one')).toBe('t-docs'));
    // The panel is as wide as the field or its rows, not as wide as the screen.
    // Layout widths: the panel scales in as it opens, and its drawn box is smaller until it has.
    const widths = await inShadow<number[]>('ts-one', `(r) => [r.querySelector('.pm-tree-panel').offsetWidth, r.querySelector('button').getBoundingClientRect().width, innerWidth]`);
    expect(widths[0]!).toBeGreaterThanOrEqual(Math.floor(widths[1]!));
    expect(widths[0]!).toBeLessThan(Math.max(widths[1]! + 1, 420));
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    expect(await active('ts-one')).toBe('t-invoices');
    await page.keyboard.press('ArrowLeft');
    expect(await active('ts-one')).toBe('t-docs');
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    expect(await prop<string>('ts-one', 'value')).toBe('contracts');
    expect(await inShadow<string>('ts-one', `(r) => r.querySelector('button').textContent.trim()`)).toBe('Contracts');
    expect((await pickData()).folder).toEqual(['contracts']);

    await inShadow('ts-many', `(r) => r.querySelector('button').click()`);
    // The search field has the focus once the panel has drawn.
    await eventually(async () => expect(await inShadow<boolean>('ts-many', `(r) => !!r.activeElement?.matches('.pm-tree-search input')`)).toBe(true));
    // Search filters to matches and their parents.
    await page.keyboard.type('q1');
    await eventually(async () => expect(await inShadow<string[]>('ts-many', `(r) => [...r.querySelectorAll('[role="treeitem"]')].map((e) => e.id)`)).toEqual(['t-docs', 't-reports', 't-q1']));
    await page.keyboard.press('Control+A'); await page.keyboard.press('Backspace');
    // The whole tree is back.
    await eventually(async () => expect(await inShadow<boolean>('ts-many', `(r) => !!r.querySelector('#t-media')`)).toBe(true));
    await listen('ts-many', 'pm-change');
    await inShadow('ts-many', `(r) => r.querySelector('#t-media').click()`);
    expect(await got('pm-change')).toEqual({ value: 'photos,video', values: ['photos', 'video'] });
    await inShadow('ts-many', `(r) => r.querySelector('#t-docs .pm-tree-twist').click()`);
    await eventually(async () => expect(await inShadow<boolean>('ts-many', `(r) => !!r.querySelector('#t-invoices')`)).toBe(true));
    await inShadow('ts-many', `(r) => r.querySelector('#t-invoices').click()`);
    await eventually(async () => {
      expect(await inShadow<(string | null)[]>('ts-many', `(r) => ['t-media', 't-docs', 't-invoices', 't-contracts'].map((i) => r.getElementById(i)?.getAttribute('aria-checked') ?? null)`)).toEqual(['true', 'mixed', 'true', 'false']);
      expect((await pickData()).folders).toEqual(['photos', 'video', 'invoices']);
      expect(await inShadow<string>('ts-many', `(r) => r.querySelector('.pm-picker-value').textContent.trim()`)).toBe('Photos and 2 more');
    });
    await page.keyboard.press('Escape');
    expect(await inShadow<string>('ts-many', `(r) => r.querySelector('button').getAttribute('aria-expanded')`)).toBe('false');
  });

  test('transfer: tick and move with buttons, keyboard and double-click; submits one entry per item; required', async () => {
    const lists = () => inShadow<string[][]>('tr', `(r) => ['lb-source', 'lb-target'].map((i) => [...r.querySelectorAll('#' + i + ' [role="option"]')].map((o) => o.querySelector('.pm-option-label').textContent.trim()))`);
    expect((await lists())[1]).toEqual(['Name']);
    expect((await lists())[0]).toEqual(['Email', 'Role', 'Team', 'Status', 'Created', 'Last active']);
    await inShadow('tr', `(r) => { r.querySelector('#lb-source-0').click(); r.querySelector('#lb-source-2').click(); }`);
    await updated(page.locator('#tr'));
    await listen('tr', 'pm-change');
    await inShadow('tr', `(r) => r.querySelector('[aria-label="Add ticked to Selected"]').click()`);
    await eventually(async () => expect(await got('pm-change')).toEqual({ value: 'name,email,team', values: ['name', 'email', 'team'] }));
    expect((await pickData()).cols).toEqual(['name', 'email', 'team']);
    // Keyboard in the source list: Down, Space ticks, Enter moves.
    await inShadow('tr', `(r) => r.querySelector('#lb-source').focus()`);
    await page.keyboard.press('Home'); await page.keyboard.press('ArrowDown'); await page.keyboard.press(' '); await page.keyboard.press('Enter');
    await eventually(async () => expect((await lists())[1]).toEqual(['Name', 'Email', 'Team', 'Status']));
    await inShadow('tr', `(r) => r.querySelector('#lb-target-0').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`);
    await eventually(async () => expect((await lists())[1]).toEqual(['Email', 'Team', 'Status']));
    await inShadow('tr', `(r) => r.querySelector('[aria-label="Remove all from Selected"]').click()`);
    await eventually(async () => {
      expect((await pickData()).cols).toBeUndefined();
      expect(await page.evaluate(() => document.getElementById('tr')!.matches(':invalid'))).toBe(true);
    });
    await inShadow('tr', `(r) => r.querySelector('[aria-label="Add all to Selected"]').click()`);
    await eventually(async () => {
      expect((await lists())[1]!.length).toBe(7);
      expect(await page.evaluate(() => document.getElementById('tr')!.matches(':valid'))).toBe(true);
    });
  });

  test('scheduler: week grid, overlapping events side by side, all-day row, navigation and slot events', async () => {
    const info = await inShadow<{ days: number; heads: string[]; events: string[]; allDay: string[]; title: string }>('sch', `(r) => ({
      days: r.querySelectorAll('.pm-scheduler-day').length,
      heads: [...r.querySelectorAll('.pm-scheduler-day-head h3')].map((h) => h.getAttribute('aria-label')),
      events: [...r.querySelectorAll('.pm-scheduler-day .pm-scheduler-event')].map((e) => e.textContent.trim()),
      allDay: [...r.querySelectorAll('.pm-scheduler-allday .pm-scheduler-event')].map((e) => e.textContent.trim()),
      title: r.querySelector('.pm-scheduler-title').textContent.trim(),
    })`);
    expect(info.days).toBe(7);
    expect(info.heads[0]).toMatch(/Monday.*14.*December|Monday, December 14/);
    expect(info.events.length).toBe(6);
    expect(info.events[0]).toMatch(/^Stand-up, 0?9:30.*to 10:00/); // Firefox writes 09:30 for this locale
    expect(info.allDay).toEqual(['Release, all day']);
    expect(info.title).toMatch(/14.*20.*2026/);
    // Design review (10:00–11:30) and Customer call (10:30–11:00) overlap: half width each, next to each other.
    const boxes = await inShadow<{ w: number; x: number; col: number }[]>('sch', `(r) => { const col = r.querySelector('.pm-scheduler-day').getBoundingClientRect(); return ['Design review', 'Customer call', 'Stand-up'].map((t) => { const b = [...r.querySelectorAll('.pm-scheduler-event')].find((e) => e.textContent.includes(t)).getBoundingClientRect(); return { w: Math.round(b.width), x: Math.round(b.left - col.left), col: Math.round(col.width) }; }); }`);
    expect(Math.abs(boxes[0]!.w - boxes[0]!.col / 2)).toBeLessThan(3);
    expect(boxes[1]!.x).toBeGreaterThan(boxes[0]!.x + boxes[0]!.w - 3);
    expect(Math.abs(boxes[2]!.w - boxes[2]!.col)).toBeLessThan(3);
    await listen('sch', 'pm-event-click');
    await inShadow('sch', `(r) => r.querySelector('.pm-scheduler-day .pm-scheduler-event').click()`);
    expect(((await got('pm-event-click')) as { event: { id: string } }).event.id).toBe('1');
    await listen('sch', 'pm-slot-click');
    await inShadow('sch', `(r) => r.querySelector('.pm-scheduler-day-head button').click()`);
    expect(await got('pm-slot-click')).toEqual({ start: '2026-12-14T10:00', end: '2026-12-14T11:00' });
    await listen('sch', 'pm-navigate');
    await inShadow('sch', `(r) => r.querySelector('[aria-label="Next week"]').click()`);
    await eventually(async () => {
      expect(await got('pm-navigate')).toEqual({ date: '2026-12-21', view: 'week', from: '2026-12-21', to: '2026-12-27' });
      expect(await inShadow<string>('sch', `(r) => r.querySelector('.pm-scheduler-empty')?.textContent ?? ''`)).toBe('Nothing here');
    });
    await inShadow('sch', `(r) => r.querySelector('[aria-label="Previous week"]').click()`);
    await inShadow('sch', `(r) => r.querySelector('.pm-scheduler-views button').click()`);
    await eventually(async () => expect(await inShadow<number>('sch', `(r) => r.querySelectorAll('.pm-scheduler-day').length`)).toBe(1));
    // Narrow container: one day; the view switch offers Day and Month only.
    await page.evaluate(() => { const s = document.getElementById('sch')!; s.setAttribute('view', 'week'); s.style.inlineSize = '22rem'; });
    await eventually(async () => expect(await inShadow<[number, string]>('sch', `(r) => [r.querySelectorAll('.pm-scheduler-day').length, [...r.querySelectorAll('.pm-scheduler-views button')].map((b) => b.textContent).join()]`)).toEqual([1, 'Day,Month']));
    // A narrow month keeps its grid, with the number of events on a day instead of their titles.
    await page.evaluate(() => { document.getElementById('sch')!.setAttribute('view', 'month'); });
    await eventually(async () => expect(await inShadow<string>('sch', `(r) => r.querySelector('.pm-scheduler-more').getAttribute('aria-label')`)).toMatch(/^3 events on Monday/));
    await page.evaluate(() => { document.getElementById('sch')!.style.inlineSize = '60rem'; });
    await updated(page.locator('#sch'));
  });

  test('scheduler: month view with whole weeks, events per day, a day opens from its number, months step', async () => {
    await page.evaluate(() => { const s = document.getElementById('sch')!; s.setAttribute('view', 'month'); s.setAttribute('date', '2026-12-14'); });
    await updated(page.locator('#sch'));
    const info = await inShadow<{ cells: number; outside: number; title: string; first: string; events: number }>('sch', `(r) => ({
      cells: r.querySelectorAll('.pm-scheduler-cell').length,
      outside: r.querySelectorAll('.pm-scheduler-cell[data-outside]').length,
      title: r.querySelector('.pm-scheduler-title').textContent.trim(),
      first: r.querySelector('.pm-scheduler-date').getAttribute('aria-label'),
      events: [...r.querySelectorAll('.pm-scheduler-cell')].find((c) => c.querySelector('.pm-scheduler-date').textContent === '14' && !c.hasAttribute('data-outside')).querySelectorAll('.pm-scheduler-event, .pm-scheduler-more').length,
    })`);
    // December 2026 starts on a Tuesday: five weeks from Monday 30 November to Sunday 3 January.
    expect(info.cells).toBe(35);
    expect(info.outside).toBe(4);
    expect(info.title).toMatch(/December 2026/);
    expect(info.first).toMatch(/Monday.*30.*November|Monday, November 30/);
    // Three events on the 14th fit in the cell.
    expect(info.events).toBe(3);
    await listen('sch', 'pm-navigate');
    await inShadow('sch', `(r) => r.querySelector('[aria-label="Next month"]').click()`);
    await eventually(async () => expect(await got('pm-navigate')).toEqual({ date: '2027-01-14', view: 'month', from: '2026-12-28', to: '2027-01-31' }));
    await inShadow('sch', `(r) => r.querySelector('[aria-label="Previous month"]').click()`);
    await updated(page.locator('#sch'));
    await inShadow('sch', `(r) => [...r.querySelectorAll('.pm-scheduler-date')].find((b) => b.textContent === '17').click()`);
    await eventually(async () => expect(await inShadow<[number, string]>('sch', `(r) => [r.querySelectorAll('.pm-scheduler-day').length, r.querySelector('.pm-scheduler-allday .pm-scheduler-event').textContent.trim()]`)).toEqual([1, 'Release, all day']));
    await page.evaluate(() => { const s = document.getElementById('sch')!; s.setAttribute('view', 'week'); s.setAttribute('date', '2026-12-14'); });
    await updated(page.locator('#sch'));
  });

  test('block editor: clean value, Markdown shortcuts, slash menu in its transition, marks, alignment, undo, reorder, JSON and Markdown, form', async () => {
    const value = () => prop<string>('be', 'value');
    const doc = page.locator('#be .pm-be-doc');
    // Script, handlers, javascript: links and an iframe that is not a video player are gone.
    expect(await value()).toBe('<h2>Title</h2><p>Hello <strong>world</strong></p><p>Safe bad <a href="https://example.com" rel="noopener noreferrer">good</a></p>');
    expect(await page.evaluate(() => new FormData(document.getElementById('be-form') as HTMLFormElement).get('body'))).toBe(await value());
    expect(await page.locator('#be .pm-be-foot').textContent()).toMatch(/^6 words · 1 min read$/);
    // An address a browser reads as another site ('//…', '/\…') is not kept as a link; a path on this site is.
    await page.evaluate((html) => { (document.getElementById('be') as unknown as { value: string }).value = html; }, '<p><a href="/\\evil.example">a</a> <a href="//evil.example">b</a> <a href="/docs">c</a></p>');
    expect(await value()).toBe('<p>a b <a href="/docs">c</a></p>');
    // Start fresh and type with Markdown shortcuts.
    await page.evaluate(() => { (document.getElementById('be') as unknown as { value: string }).value = ''; });
    expect(await page.evaluate(() => document.querySelector('#be .pm-be-doc')!.hasAttribute('data-empty'))).toBe(true);
    await doc.click();
    await listen('be', 'pm-input');
    await page.keyboard.type('# Big title');
    expect(await got('pm-input')).toBeTruthy();
    await page.keyboard.press('Enter');
    await page.keyboard.type('- one');
    await page.keyboard.press('Enter');
    await page.keyboard.type('two');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('[] task');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('> wise words');
    await page.keyboard.press('Enter');
    await page.keyboard.type('```ts');
    await page.keyboard.press('Enter');
    await page.keyboard.type('const a = 1;');
    expect(await value()).toBe('<h1>Big title</h1><ul><li>one</li><li>two</li></ul><ul data-checklist=""><li>task</li></ul><blockquote>wise words</blockquote><pre data-lang="ts"><code>const a = 1;</code></pre>');
    // Enter twice at the end of code leaves it; "---" Enter is a divider.
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('---');
    await page.keyboard.press('Enter');
    expect(await value()).toMatch(/<\/pre><hr>$/);
    // The slash menu: filter, choose with Enter; "/" is taken out of the text. It moves as the editor's transition says.
    await page.evaluate(() => document.getElementById('be')!.setAttribute('transition', 'slide-down'));
    await page.keyboard.type('/call');
    await page.waitForFunction(() => document.querySelector('#be .pm-be-menu')!.matches(':popover-open'));
    expect(await page.locator('#be .pm-be-menu').getAttribute('data-transition')).toBe('slide-down');
    await page.evaluate(() => document.getElementById('be')!.removeAttribute('transition'));
    expect(await page.locator('#be .pm-be-menu [role="option"]').allTextContents()).toEqual(['Callout']);
    expect(await doc.getAttribute('aria-activedescendant')).toBeTruthy();
    await page.keyboard.press('Enter');
    await page.keyboard.type('Heads up');
    expect(await value()).toMatch(/<hr><aside data-tone="info">Heads up<\/aside>$/);
    // Select a word: the bubble shows; marks from it and from the keyboard.
    for (let i = 0; i < 2; i++) await page.keyboard.press('Control+Shift+ArrowLeft');
    await page.waitForFunction(() => document.querySelector('#be .pm-be-bubble')!.matches(':popover-open'));
    await page.locator('#be .pm-be-bubble [data-cmd="mark:mark"]').click();
    expect(await value()).toContain('<aside data-tone="info"><mark>Heads up</mark></aside>');
    expect(await page.locator('#be .pm-be-bubble [data-cmd="mark:mark"]').getAttribute('aria-pressed')).toBe('true');
    await page.keyboard.press('Control+b');
    expect(await value()).toMatch(/<strong><mark>Heads up<\/mark><\/strong>|<mark><strong>Heads up<\/strong><\/mark>/);
    // Alignment with the shortcut, then undo and redo it.
    await page.keyboard.press('Control+Shift+e');
    expect(await value()).toContain('<aside data-tone="info" style="text-align: center">');
    await page.keyboard.press('Control+z');
    expect(await value()).not.toContain('text-align');
    await page.keyboard.press('Control+Shift+z');
    expect(await value()).toContain('text-align: center');
    // Move the callout above the divider from the keyboard.
    await page.keyboard.press('Alt+Shift+ArrowUp');
    expect(await value()).toMatch(/<aside[^>]*>.*<\/aside><hr>$/);
    // The block menu from the handle: turn the callout into a heading.
    await page.locator('#be .pm-be-handle').click();
    await page.waitForFunction(() => document.querySelector('#be .pm-be-menu')!.matches(':popover-open'));
    await page.locator('#be .pm-be-menu [role="option"]', { hasText: 'Heading 2' }).click();
    expect(await value()).toMatch(/<h2 style="text-align: center">/);
    // Drag the first block (the title) below the list with the handle; the drop line shows while dragging.
    // At once: a smooth scroll still under way moves the blocks under the pointer, and it lands on another one.
    await page.evaluate(() => document.getElementById('be')!.scrollIntoView({ block: 'start', behavior: 'instant' }));
    const first = page.locator('#be .pm-be-doc > h1');
    const onTitle = () => page.evaluate(() => !!document.querySelector('#be .pm-be-handle')?.getAttribute('aria-label')?.startsWith('Heading 1'));
    // The handle moves to the block under the pointer; on a slow machine, point at the title again until it is there.
    for (let i = 0; i < 5 && !(await onTitle()); i++) {
      await page.mouse.move(2, 2);
      await first.hover();
      await page.waitForFunction(() => document.querySelector('#be .pm-be-handle')?.getAttribute('aria-label')?.startsWith('Heading 1'), undefined, { timeout: 1000 }).catch(() => {});
    }
    // Then it slides there. Not hover(): on a slow machine it found the handle still moving, scrolled it to the bottom
    // of the window for its next try, and the drag below then began at the edge, where the page scrolls along with it
    // (one thread: every run; WebKit at full speed: one run in three). The pointer goes to where the handle stands.
    await handleBeside('#be .pm-be-doc > h1');
    expect(await page.locator('#be .pm-be-handle').getAttribute('aria-label')).toBe('Heading 1: drag to move, or press for options');
    const handle = await page.locator('#be .pm-be-handle').boundingBox();
    const list = await page.locator('#be .pm-be-doc > ul').first().boundingBox();
    await page.mouse.move(handle!.x + handle!.width / 2, handle!.y + handle!.height / 2);
    await page.mouse.down();
    await page.mouse.move(handle!.x + 6, handle!.y + 30, { steps: 4 });
    expect(await page.evaluate(() => [!!document.querySelector('#be .pm-be-doc > [data-dragging]'), !document.querySelector('#be .pm-be-drop')!.hasAttribute('hidden')])).toEqual([true, true]);
    await page.mouse.move(handle!.x + 6, list!.y + list!.height - 4, { steps: 6 });
    await page.mouse.up();
    expect(await value()).toMatch(/^<ul><li>one<\/li><li>two<\/li><\/ul><h1>Big title<\/h1><ul data-checklist/);
    expect(await page.locator('#be [data-dragging]').count()).toBe(0);
    // JSON and Markdown.
    const blocks = await prop<{ type: string }[]>('be', 'blocks');
    expect(blocks.map((b) => b.type)).toEqual(['list', 'heading', 'checklist', 'quote', 'code', 'heading', 'divider']);
    expect(blocks.map((b) => b.type)).toContain('code');
    const md = await prop<string>('be', 'markdown');
    expect(md).toContain('- one\n- two');
    expect(md).toContain('- [ ] task');
    expect(md).toContain('```ts\nconst a = 1;\n```');
    expect(md).toContain('# Big title');
    // Blocks in, the same HTML out.
    await page.evaluate(() => { (document.getElementById('be') as unknown as { blocks: unknown }).blocks = [{ type: 'heading', level: 3, html: 'From <em>JSON</em>' }, { type: 'image', src: '/apps/site/static/mark.svg', alt: 'A', caption: 'Cap', width: 'wide' }, { type: 'embed', src: 'https://youtu.be/dQw4w9WgXcQ' }]; });
    expect(await value()).toBe('<h3>From <em>JSON</em></h3><figure data-width="wide"><img src="/apps/site/static/mark.svg" alt="A"><figcaption>Cap</figcaption></figure><figure data-embed=""><iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" title="Video" loading="lazy" allowfullscreen="" referrerpolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen"></iframe></figure>');
    // Pasted markup is cleaned; a video link on an empty line becomes the video.
    await page.locator('#be .pm-be-doc > p:last-child').click();
    await page.evaluate(() => {
      const data: Record<string, string> = { 'text/html': '<div style="color:red">Pasted <span class="x">text</span><img src=/apps/site/static/mark.svg onerror=alert(1)><script>bad()</script></div>', 'text/plain': 'Pasted text' };
      const paste = Object.defineProperty(new Event('paste', { bubbles: true, cancelable: true }), 'clipboardData', { value: { getData: (type: string) => data[type] ?? '', files: [] } });
      document.querySelector('#be .pm-be-doc')!.dispatchEvent(paste);
    });
    const after = await value();
    expect(after).toContain('Pasted text');
    expect(after).not.toMatch(/style=|onerror|<script|<span|class=/);
    // Toolbar: one tab stop, arrows move.
    expect(await page.evaluate(() => [...document.querySelectorAll('#be .pm-be-toolbar button')].filter((b) => (b as HTMLElement).tabIndex === 0).length)).toBe(1);
    await page.locator('#be .pm-be-type').focus();
    await page.keyboard.press('ArrowRight');
    expect(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.cmd)).toBe('mark:bold');
    // Required and reset.
    await page.evaluate(() => { const e = document.getElementById('be')!; e.setAttribute('required', ''); (e as unknown as { value: string }).value = ''; });
    expect(await page.evaluate(() => (document.getElementById('be-form') as HTMLFormElement).checkValidity())).toBe(false);
    await page.evaluate(() => { const e = document.getElementById('be')!; e.removeAttribute('required'); (document.getElementById('be-form') as HTMLFormElement).reset(); });
    expect(await value()).toContain('<h2>Title</h2>');
  });

  test('segmented: moving a row keeps overflow arrows in sync with its width', async () => {
    const box = page.locator('#seg-over').locator('..');
    const seg = box.locator('pm-segmented');
    const right = seg.locator('.pm-row-arrow[data-side="right"]');
    await eventually(async () => expect(await right.isVisible()).toBe(true));
    const width = await box.evaluate((el) => {
      const child = el.querySelector('pm-segmented');
      if (!child || !(el instanceof HTMLElement)) throw new Error('missing segmented row');
      const original = el.style.inlineSize;
      el.style.inlineSize = '900px';
      child.remove();
      el.append(child);
      return original;
    });
    try {
      await eventually(async () => expect(await right.isVisible()).toBe(false));
    } finally {
      await box.evaluate((el, size) => { if (el instanceof HTMLElement) el.style.inlineSize = size; }, width);
    }
    await eventually(async () => expect(await right.isVisible()).toBe(true));
  });

  test('segmented: a row too wide shows an arrow only on the side that has more; an arrow steps; a pick comes into view', async () => {
    const seg = page.locator('#seg-over');
    await seg.scrollIntoViewIfNeeded();
    const state = () => seg.evaluate((el) => { const r = el.shadowRoot!.querySelector('.pm-segmented') as HTMLElement; const shown = (side: string) => { const a = el.shadowRoot!.querySelector(`.pm-row-arrow[data-side="${side}"]`) as HTMLElement; return !a.hidden && getComputedStyle(a).display !== 'none'; }; return { left: shown('left'), right: shown('right'), x: Math.round(r.scrollLeft) }; });
    expect(await state()).toEqual({ left: false, right: true, x: 0 });
    await seg.locator('.pm-row-arrow[data-side="right"]').click();
    await page.waitForFunction(() => { const r = document.querySelector('#seg-over')!.shadowRoot!.querySelector('.pm-segmented') as HTMLElement; return r.scrollLeft > 0 && !r.getAnimations().length; });
    await eventually(async () => expect((await state()).left).toBe(true));
    await seg.locator('pm-segment[value="d"]').click();
    await eventually(async () => {
      expect(await seg.evaluate((el) => { const r = el.shadowRoot!.querySelector('.pm-segmented')!.getBoundingClientRect(); const s = el.querySelector('pm-segment[value="d"]')!.getBoundingClientRect(); return s.left >= r.left - 1 && s.right <= r.right + 1; })).toBe(true);
      expect(await state()).toMatchObject({ right: false, left: true });
    });
  });

  test('select, slider and number input: a pick fires pm-change with { value } (never the native event)', async () => {
    const got = () => page.evaluate(() => (window as unknown as { changes: unknown[] }).changes);
    await page.evaluate(() => {
      const w = window as unknown as { changes: unknown[] }; w.changes = [];
      for (const id of ['sel2', 'sl2', 'num']) document.getElementById(id)!.addEventListener('pm-change', (e) => w.changes.push([id, (e as CustomEvent).detail]));
    });
    await page.locator('#sel2 select').selectOption('y-pro');
    await page.locator('#sl2 input').first().evaluate((el: HTMLInputElement) => { el.value = '4'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change')); });
    await page.locator('#num input').evaluate((el: HTMLInputElement) => { el.value = '4'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change')); });
    expect(await got()).toEqual([['sel2', { value: 'y-pro' }], ['sl2', { value: '4' }], ['num', { value: '4' }]]);
    expect(await page.locator('#sel2').evaluate((el) => (el as HTMLElement & { value: string }).value)).toBe('y-pro');
  });

  test('block editor: a video gets its own menu (address, width, delete), a question can be cancelled, an "on" tool stays on under the pointer', async () => {
    const be = page.locator('#be');
    const open = (sel: string) => be.evaluate((el, sel) => el.querySelector(sel)!.matches(':popover-open'), sel);
    await be.locator('.pm-be-doc > *').first().click();
    await be.locator('.pm-be-tool[aria-label="Insert block"]').click();
    await be.locator('.pm-be-menu li').filter({ hasText: 'Video' }).first().click();
    expect(await open('.pm-be-ask')).toBe(true);
    // Cancel leaves without inserting anything.
    await be.locator('.pm-be-ask [data-cancel]').click();
    expect(await open('.pm-be-ask')).toBe(false);
    expect(await be.locator('figure[data-embed]').count()).toBe(0);
    await be.locator('.pm-be-doc > *').first().click();
    await be.locator('.pm-be-tool[aria-label="Insert block"]').click();
    await be.locator('.pm-be-menu li').filter({ hasText: 'Video' }).first().click();
    await be.locator('.pm-be-ask input').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    await be.locator('.pm-be-ask button[type=submit]').click();
    const video = be.locator('figure[data-embed]');
    expect(await video.count()).toBe(1);
    // The player does not swallow the pointer while its block is not chosen: hovering it shows its own handle.
    const box = (await video.boundingBox())!;
    await page.mouse.move(2, 2);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
    await page.waitForFunction(() => document.querySelector('#be .pm-be-handle')?.getAttribute('aria-label')?.startsWith('Video'), undefined, { timeout: 3000 }).catch(() => {});
    expect(await be.locator('.pm-be-handle').getAttribute('aria-label')).toMatch(/^Video/);
    await handleBeside('#be .pm-be-doc > figure[data-embed]');
    await be.locator('.pm-be-handle').click();
    const items = (await be.locator('.pm-be-menu li').allInnerTexts()).map((t) => t.trim().split('\n')[0]);
    expect(items).toEqual(expect.arrayContaining(['Video address…', 'Full width', 'Duplicate', 'Delete']));
    expect(items).not.toContain('Heading 1');
    await be.locator('.pm-be-menu li').filter({ hasText: 'Delete' }).click();
    expect(await video.count()).toBe(0);
    // A pressed tool keeps its "on" fill under the pointer instead of the plain hover fill.
    await be.locator('.pm-be-doc strong').first().click();
    const bold = be.locator('.pm-be-toolbar .pm-be-tool[aria-label="Bold"]');
    // The browser tells of the new place of the caret a moment after the press.
    await eventually(async () => expect(await bold.getAttribute('aria-pressed')).toBe('true'));
    const italic = be.locator('.pm-be-toolbar .pm-be-tool[aria-label="Italic"]');
    await italic.hover();
    const plainHover = await italic.evaluate((el) => getComputedStyle(el).backgroundColor);
    await bold.hover();
    expect(await bold.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(plainHover);
  });

  test('block editor: a toolbar menu closes on a press outside it or on its button again, and stays over the editor', async () => {
    const be = page.locator('#be');
    const menuOpen = () => be.evaluate((el) => el.querySelector('.pm-be-menu')!.matches(':popover-open'));
    const plus = be.locator('.pm-be-tool[aria-label="Insert block"]');
    await be.locator('.pm-be-doc > *').first().click();
    await plus.click();
    expect(await menuOpen()).toBe(true);
    expect(await plus.getAttribute('aria-expanded')).toBe('true');
    // Its end lines up with the button's end: the menu does not hang past the editor.
    const [menuRight, shellRight] = await be.evaluate((el) => [el.querySelector('.pm-be-menu')!.getBoundingClientRect().right, el.querySelector('.pm-be')!.getBoundingClientRect().right]);
    expect(menuRight).toBeLessThanOrEqual(shellRight + 1);
    // A press in the text closes it (focus never left the editor, so this was missed before).
    await be.locator('.pm-be-doc > *').first().click();
    expect(await menuOpen()).toBe(false);
    expect(await plus.getAttribute('aria-expanded')).toBe('false');
    // Its own button toggles it.
    await plus.click();
    await plus.click();
    expect(await menuOpen()).toBe(false);
    // A press anywhere else on the page closes it too.
    await plus.click();
    await page.mouse.click(2, 2);
    expect(await menuOpen()).toBe(false);
  });
  test('editor and block editor: what other code puts beside their parts is handled as in any element', async () => {
    const seen = await page.evaluate(async () => {
      const out: Record<string, unknown> = {};
      for (const tag of ['pm-editor', 'pm-block-editor'] as const) {
        const el = document.createElement(tag);
        el.innerHTML = '<p>One</p>';
        document.body.append(el);
        await new Promise((done) => { requestAnimationFrame(done); });
        const parts = [...el.childNodes];
        const mark = (text: string) => Object.assign(document.createElement('i'), { textContent: text });
        const [a, b, c] = [mark('a'), mark('b'), mark('c')];
        el.insertBefore(a, el.firstChild);
        el.append(b);
        el.replaceChild(c, b);
        const beside = [...el.childNodes].map((node) => (parts.includes(node as ChildNode) ? 'part' : node.textContent));
        el.removeChild(a);
        el.removeChild(c);
        let foreign = '';
        try { el.removeChild(mark('d')); } catch (error) { foreign = error instanceof DOMException ? error.name : 'another error'; }
        // A framework that adds a child at the end adds it to the ones the element was given.
        el.insertBefore(mark('e'), null);
        out[tag] = [beside.filter((part, i) => part !== beside[i - 1]), parts.every((part, i) => el.childNodes[i] === part) && el.childNodes.length === parts.length, foreign, el.value];
        el.remove();
      }
      return out;
    });
    const same = [['a', 'part', 'c'], true, 'NotFoundError', '<p>One</p>'];
    expect(seen).toEqual({ 'pm-editor': same, 'pm-block-editor': same });
  });

  test('editor: sanitises its value, formats with toolbar and shortcuts, links safely, submits HTML, required', async () => {
    const value = () => prop<string>('ed', 'value');
    // Script, event handler, javascript: link and target attribute are gone; text and the safe link stay.
    expect(await value()).toBe('<p>Hello <b>world</b></p><p>Safe bad link <a href="https://example.com" rel="noopener noreferrer">good link</a></p>');
    expect(await page.evaluate(() => new FormData(document.getElementById('ed-form') as HTMLFormElement).get('notes'))).toBe(await value());
    // An address a browser reads as another site ('//…', '/\…') is not kept as a link; a path on this site is.
    await page.evaluate((html) => { (document.getElementById('ed') as unknown as { value: string }).value = html; }, '<p><a href="/\\evil.example">a</a> <a href="//evil.example">b</a> <a href="/docs">c</a></p>');
    expect(await value()).toBe('<p>a b <a href="/docs">c</a></p>');
    const area = page.locator('#ed .pm-editor-area');
    await page.evaluate(() => { (document.getElementById('ed') as unknown as { value: string }).value = ''; });
    expect(await page.evaluate(() => [document.querySelector('#ed .pm-editor-area')!.hasAttribute('data-empty'), (document.getElementById('ed-form') as HTMLFormElement).checkValidity()])).toEqual([true, false]);
    await area.click();
    await listen('ed', 'pm-input');
    await page.keyboard.type('Hello world');
    expect(await got('pm-input')).toBeTruthy();
    expect(await page.evaluate(() => (document.getElementById('ed-form') as HTMLFormElement).checkValidity())).toBe(true);
    // Select "world" and make it bold with the toolbar; the button shows the state.
    for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+ArrowLeft');
    await page.locator('#ed [data-tool="bold"]').click();
    expect(await value()).toMatch(/^<p>Hello <(b|strong)>world<\/(b|strong)><\/p>$/);
    expect(await page.locator('#ed [data-tool="bold"]').getAttribute('aria-pressed')).toBe('true');
    await page.keyboard.press('Control+i');
    expect(await value()).toMatch(/<(i|em)>/);
    // Link through Ctrl+K: a bare domain gets https; a javascript: address is refused in the box, and the link stays.
    await page.keyboard.press('Control+k');
    await page.keyboard.type('example.com/docs');
    await page.keyboard.press('Enter');
    expect(await value()).toContain('<a href="https://example.com/docs" rel="noopener noreferrer">');
    await page.keyboard.press('Control+k');
    await page.keyboard.press('Control+a');
    await page.keyboard.type('javascript:alert(1)');
    await page.keyboard.press('Enter');
    expect(await value()).toContain('<a href="https://example.com/docs" rel="noopener noreferrer">');
    expect(await page.locator('#ed .pm-editor-link').getByRole('alert').isVisible()).toBe(true);
    await page.keyboard.press('Escape');
    // Heading toggles on and off; list button makes a list.
    await page.locator('#ed [data-tool="h2"]').click();
    expect(await value()).toMatch(/^<h2>/);
    await page.locator('#ed [data-tool="h2"]').click();
    expect(await value()).toMatch(/^<p>/);
    await page.locator('#ed [data-tool="bullet"]').click();
    expect(await value()).toMatch(/<ul><li>/);
    // Pasted markup is cleaned.
    await page.evaluate(() => {
      // An event that carries the clipboard's two formats (a made-up ClipboardEvent carries nothing in Firefox).
      const data: Record<string, string> = { 'text/html': '<div style="color:red">Pasted <img src=x onerror=alert(1)><span class="x">text</span><script>bad()</script></div>', 'text/plain': 'Pasted text' };
      const paste = Object.defineProperty(new Event('paste', { bubbles: true, cancelable: true }), 'clipboardData', { value: { getData: (type: string) => data[type] ?? '' } });
      document.querySelector('#ed .pm-editor-area')!.dispatchEvent(paste);
    });
    const after = await value();
    expect(after).toContain('Pasted text');
    expect(after).not.toMatch(/style=|<img|<script|<span|onerror|class=/);
    // Toolbar: one tab stop, arrows move between buttons.
    expect(await page.evaluate(() => [...document.querySelectorAll('#ed .pm-editor-toolbar button')].filter((b) => (b as HTMLElement).tabIndex === 0).length)).toBe(1);
    await page.locator('#ed [data-tool="bold"]').focus();
    await page.keyboard.press('ArrowRight');
    expect(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.tool)).toBe('italic');
    await page.evaluate(() => (document.getElementById('ed-form') as HTMLFormElement).reset());
    expect(await value()).toContain('Hello <b>world</b>');
  });

  test('inline edit: Enter saves, Escape cancels, required refuses empty, blur saves', async () => {
    const text = page.locator('#inl').locator('.text');
    await listen('inl', 'pm-change');
    await text.click();
    const input = page.locator('#inl input');
    await input.fill('Website 2');
    await input.press('Enter');
    expect(await got('pm-change')).toEqual({ value: 'Website 2', previous: 'Website' });
    expect(await prop<string>('inl', 'value')).toBe('Website 2');
    // Back on the text, which still has focus for the keyboard.
    expect(await page.evaluate(() => document.getElementById('inl')!.shadowRoot!.activeElement?.classList.contains('text'))).toBe(true);
    await page.keyboard.press('Enter');
    await input.fill('Nope');
    await input.press('Escape');
    expect(await prop<string>('inl', 'value')).toBe('Website 2');
    await text.click();
    await input.fill('   ');
    await input.press('Enter');
    expect(await page.locator('#inl [role="alert"]').textContent()).toBe('Project name cannot be empty.');
    expect(await prop<boolean>('inl', 'editing')).toBe(true);
    await input.fill('Site');
    await page.locator('h1').first().click();
    expect(await prop<string>('inl', 'value')).toBe('Site');
  });

  test('share button: copies the absolute link without a share sheet and says so', async () => {
    await listen('shr', 'pm-share');
    await page.evaluate(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); });
    await page.locator('#shr button').click();
    await page.waitForFunction(() => (window as unknown as Record<string, unknown>)['ev_pm-share'] !== undefined);
    const detail = (await got('pm-share')) as { url: string; method: string };
    expect(detail.method).toBe('copy');
    expect(detail.url).toMatch(/^http:\/\/localhost:\d+\/docs$/);
    expect(await clipboardText(page)).toBe(detail.url);
    expect(await page.locator('#shr button').textContent()).toContain('Link copied');
  });

  test('hidden works on every element; avatar group shows max and a count', async () => {
    expect(await page.evaluate(() => [...document.querySelectorAll('#agx pm-avatar')].map((a) => getComputedStyle(a).display === 'none'))).toEqual([false, false, true]);
    expect(await inShadow<string>('agx', `(r) => r.querySelector('[part="overflow"]').textContent.trim()`)).toBe('+1');
    expect(await page.evaluate(() => { const b = document.createElement('pm-badge'); b.hidden = true; b.textContent = 'x'; document.body.append(b); const d = getComputedStyle(b).display; b.remove(); return d; })).toBe('none');
  });

  test('back to top inside a scrolling panel: appears after the threshold and scrolls the panel', async () => {
    const shown = () => page.evaluate(() => !document.getElementById('bttx2')!.shadowRoot!.querySelector('button')!.hasAttribute('data-hidden'));
    await page.locator('#bttx-box').evaluate((el) => { el.scrollTop = 0; });
    await eventually(async () => expect(await shown()).toBe(false));
    await page.locator('#bttx-box').evaluate((el) => { el.scrollTop = 200; });
    // It appears on the panel's scroll event, which a busy machine can send later than a fixed wait allows.
    await page.waitForFunction(() => !document.getElementById('bttx2')!.shadowRoot!.querySelector('button')!.hasAttribute('data-hidden'));
    expect(await shown()).toBe(true);
    // Floats inside the panel, not in the window corner.
    const [btn, box] = await page.evaluate(() => [document.getElementById('bttx2')!.shadowRoot!.querySelector('button')!.getBoundingClientRect().toJSON(), document.getElementById('bttx-box')!.getBoundingClientRect().toJSON()]);
    expect(btn.bottom).toBeLessThanOrEqual(box.bottom + 1);
    expect(btn.right).toBeLessThanOrEqual(box.right + 1);
    await page.evaluate(() => (document.getElementById('bttx2')!.shadowRoot!.querySelector('button') as HTMLButtonElement).click());
    await page.waitForFunction(() => document.getElementById('bttx-box')!.scrollTop === 0);
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('bttx-box');
  });

  test('a marquee follows the nearest motion scope when reassigned to a slot', async () => {
    await page.evaluate(() => {
      const host = document.createElement('section');
      host.id = 'slot-motion';
      host.style.cssText = 'position:fixed;left:0;top:0;width:18rem';
      host.attachShadow({ mode: 'open' }).innerHTML = '<div data-motion="full"><slot></slot></div><div data-motion="none"><slot name="calm"></slot></div>';
      host.innerHTML = '<pm-marquee pause="never"><span>Updates</span></pm-marquee>';
      document.body.append(host);
    });
    const host = page.locator('#slot-motion');
    const marquee = host.locator('pm-marquee');
    const runs = () => marquee.locator('[data-run]').count();
    try {
      await marquee.locator('[data-run]').waitFor({ state: 'attached' });
      await marquee.evaluate((el) => { el.slot = 'calm'; });
      await updated(marquee);
      expect(await runs()).toBe(0);
      await host.evaluate((el) => el.shadowRoot?.querySelector('[data-motion="none"]')?.setAttribute('data-motion', 'full'));
      await marquee.locator('[data-run]').waitFor({ state: 'attached' });
      expect(await runs()).toBe(1);
    } finally {
      await host.evaluate((el) => el.remove());
    }
  });

  test('decorative motion pauses offscreen and in a hidden tab without changing the user pause', async () => {
    await page.evaluate(() => {
      const host = document.createElement('section');
      host.id = 'motion-probe';
      host.style.cssText = 'position:fixed;left:0;top:0;width:18rem';
      host.dataset.motion = 'full';
      host.innerHTML = '<pm-marquee pause="never"><span>Updates</span></pm-marquee><pm-typewriter words="One|Two" speed="20" delete-speed="20" hold="50"></pm-typewriter>';
      document.body.append(host);
    });
    const host = page.locator('#motion-probe');
    const marquee = host.locator('pm-marquee');
    const state = () => marquee.locator('.pm-marquee-inner').evaluate((el) => getComputedStyle(el).animationPlayState);
    const hidden = (value: boolean) => page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { value, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, value);
    try {
      await marquee.locator('[data-run]').waitFor({ state: 'attached' });
      await host.evaluate((el) => { el.style.top = '120vh'; });
      expect(await until(state, (s) => s === 'paused')).toBe('paused');
      expect(await marquee.getAttribute('paused')).toBeNull();
      await hidden(true);
      await host.evaluate((el) => { el.style.top = '0px'; });
      await updated(marquee);
      expect(await state()).toBe('paused');
      await hidden(false);
      expect(await until(state, (s) => s === 'running')).toBe('running');
      await hidden(true);
      expect(await until(state, (s) => s === 'paused')).toBe('paused');
      const word = host.locator('pm-typewriter [aria-hidden=true]').first();
      const frozen = await word.textContent();
      expect(await host.locator('pm-typewriter [part=cursor]').evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
      await marquee.evaluate((el) => el.setAttribute('paused', ''));
      await updated(host);
      expect(await word.textContent()).toBe(frozen);
      await hidden(false);
      await updated(marquee);
      expect(await state()).toBe('paused');
      await host.evaluate((el) => { el.dataset.motion = 'none'; });
      await marquee.locator('[data-still]').waitFor({ state: 'attached' });
      expect(await word.textContent()).toBe('One');
      await marquee.evaluate((el) => el.removeAttribute('paused'));
      await host.evaluate((el) => { el.dataset.motion = 'full'; });
      await marquee.locator('[data-run]').waitFor({ state: 'attached' });
      expect(await until(state, (s) => s === 'running')).toBe('running');
    } finally {
      await page.evaluate(() => {
        document.getElementById('motion-probe')?.remove();
        Reflect.deleteProperty(document, 'hidden');
        document.dispatchEvent(new Event('visibilitychange'));
      });
    }
  });

  test('marquee: fills the box with hidden copies, moves, pauses, and stays still without motion', async () => {
    // Scrolling can leave the pointer over the moving row. Check that pause explicitly, then move away.
    const marquee = page.locator('#mq');
    const state = () => marquee.locator('.pm-marquee-inner').evaluate(el => getComputedStyle(el).animationPlayState);
    await marquee.hover();
    await marquee.locator('[data-run]:not([data-paused])').waitFor({ state: 'attached' });
    expect(await until(state, s => s === 'paused')).toBe('paused');
    expect(await prop('mq', 'paused')).toBe(false);
    await page.mouse.move(2, 2);
    expect(await until(state, s => s === 'running')).toBe('running');
    const m = await page.evaluate(() => {
      const el = document.getElementById('mq')!;
      const inner = el.shadowRoot!.querySelector('.pm-marquee-inner') as HTMLElement;
      const copies = [...el.querySelectorAll('[data-pm-copy]')] as HTMLElement[];
      return {
        own: el.querySelectorAll('.mq-item:not([data-pm-copy])').length, copies: copies.length,
        hidden: copies.every((c) => c.getAttribute('aria-hidden') === 'true' && c.inert),
        // Enough copies that the box is still full when one run has scrolled out.
        filled: inner.scrollWidth >= el.clientWidth + (inner.firstElementChild as HTMLElement).offsetWidth - 1, anim: getComputedStyle(inner).animationName,
        group: el.shadowRoot!.querySelector('[role="group"]')!.getAttribute('aria-label'),
      };
    });
    expect(m.own).toBe(3);
    expect(m.copies).toBeGreaterThanOrEqual(3);
    expect(m.copies % 3).toBe(0);
    expect(m).toMatchObject({ hidden: true, filled: true, anim: 'pm-marquee-x', group: 'Customers' });
    const x = () => page.evaluate(() => (document.getElementById('mq')!.shadowRoot!.querySelector('.pm-marquee-inner') as HTMLElement).getBoundingClientRect().x);
    const x1 = await x();
    // Moved left, or wrapped back to the start of the next run (the loop can end between the two readings).
    const moved = await until(x, (now) => now < x1 || now - x1 > 100);
    expect(moved < x1 || moved - x1 > 100).toBe(true);
    // The pause button is reachable by keyboard and stops the movement.
    await page.evaluate(() => (document.getElementById('mq')!.shadowRoot!.querySelector('.pm-marquee-toggle') as HTMLElement).click());
    expect(await prop('mq', 'paused')).toBe(true);
    // Paused, and drawn where it stopped: the frame after the pause is the first that holds its place.
    await page.waitForFunction(() => document.getElementById('mq')!.shadowRoot!.querySelector('.pm-marquee-inner')!.getAnimations().every((a) => a.playState === 'paused'));
    await updated(page.locator('#mq'));
    const x2 = await x();
    // A fixed wait, on purpose: this shows that a paused marquee does NOT move.
    await page.waitForTimeout(120);
    expect(await x()).toBe(x2);
    await page.evaluate(() => (document.getElementById('mq') as unknown as { play(): void }).play());
    // A new item is copied too.
    await page.evaluate(() => { const s = document.createElement('span'); s.className = 'mq-item'; s.textContent = 'Litware'; document.getElementById('mq')!.append(s); });
    await eventually(async () => expect(await page.evaluate(() => [...document.querySelectorAll('#mq [data-pm-copy]')].some((c) => c.textContent === 'Litware'))).toBe(true));
    // Its copies never widen a grid or flex parent.
    expect(await page.evaluate(() => document.getElementById('mq-grid')!.getBoundingClientRect().width)).toBe(320);
    // motion="none": no copies, no animation, a row the reader scrolls.
    const still = await page.evaluate(() => {
      const el = document.getElementById('mq-still')!;
      const view = el.shadowRoot!.querySelector('.pm-marquee-view') as HTMLElement;
      return [el.querySelectorAll('[data-pm-copy]').length, getComputedStyle(view.querySelector('.pm-marquee-inner')!).animationName, getComputedStyle(view).overflowX];
    });
    expect(still).toEqual([0, 'none', 'auto']);
    // Standing still it scrolls, so the keyboard must reach it; moving, it is not a tab stop.
    expect(await page.evaluate(() => ['mq-still', 'mq'].map((id) => document.getElementById(id)!.shadowRoot!.querySelector('.pm-marquee-view')!.getAttribute('tabindex')))).toEqual(['0', null]);
    // The reader's system setting does the same as motion="none".
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await eventually(async () => expect(await page.evaluate(() => { const el = document.getElementById('mq')!; return [el.querySelectorAll('[data-pm-copy]').length, el.shadowRoot!.querySelector('.pm-marquee-view')!.getAttribute('tabindex')]; })).toEqual([0, '0']));
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await eventually(async () => expect(await page.evaluate(() => document.querySelectorAll('#mq [data-pm-copy]').length)).toBeGreaterThanOrEqual(4));
  });

  /** Rows of links and buttons, each saying when it was pressed: the page's own items, never a copy. */
  const pressable = (p: Page) => p.evaluate(async () => {
    const items = '<a href="#acme">Acme</a><button type="button" data-copy="2">Call us</button><pm-button href="#shop">Shop</pm-button><pm-button>Ask</pm-button><a href="#umbrella"><svg viewBox="0 0 8 8" width="24" height="24" role="img" aria-label="Umbrella"><path d="M0 0h8v8H0z"/></svg></a>';
    const box = Object.assign(document.createElement('div'), { id: 'press' });
    box.innerHTML = `<pm-marquee id="mq-side" label="Side">${items}</pm-marquee><pm-marquee id="mq-rtl" label="Right to left" dir="rtl" reverse>${items}</pm-marquee>
      <pm-marquee id="mq-down" label="Down" vertical style="--pm-marquee-size: 40rem">${items}</pm-marquee><pm-marquee id="mq-on" label="Goes on" pause="never" speed="8">${items}</pm-marquee>`;
    box.style.cssText = 'display: grid; gap: 3rem; inline-size: 60rem; max-inline-size: 100vw';
    document.body.prepend(box);
    const pressed: string[] = [];
    (window as unknown as { __pressed: string[] }).__pressed = pressed;
    for (const el of box.querySelectorAll('pm-marquee > *')) el.addEventListener('click', () => pressed.push(el.textContent!.trim() || 'Umbrella'));
    addEventListener('click', (e) => { if ((e.target as Element).closest?.('[data-pm-copy]')) pressed.push('a copy'); });
    while ([...box.children].some((el) => !el.querySelector('[data-pm-copy]'))) await new Promise(requestAnimationFrame);
    await Promise.all([...box.querySelectorAll('pm-button')].map((el) => el.updateComplete));
  });
  /** Where the items of a row can be pressed now, with their names: the page's own and the copies. */
  const places = (p: Page, id: string) => p.evaluate((id) => {
    const row = document.getElementById(id)!;
    const view = row.shadowRoot!.querySelector('.pm-marquee-view')!.getBoundingClientRect();
    return [...row.children].map((el) => ({ el, at: el.getBoundingClientRect() }))
      .filter(({ at }) => at.left > view.left && at.right < Math.min(view.right, innerWidth) && at.top > view.top && at.bottom < view.bottom)
      .map(({ el, at }) => ({ name: el.textContent!.trim() || 'Umbrella', copy: el.hasAttribute('data-pm-copy'), x: at.left + at.width / 2, y: at.top + at.height / 2 }))
      .sort((a, b) => a.x - b.x || a.y - b.y);
  }, id);
  const answer = (p: Page) => p.evaluate(() => { const w = window as unknown as { __pressed: string[] }; const said = [...w.__pressed.splice(0), location.hash]; history.replaceState(null, '', location.pathname); return said; });
  const FOLLOWED: Record<string, string> = { Acme: '#acme', Shop: '#shop', Umbrella: '#umbrella' };

  test('marquee: every item on the screen works when it is clicked, wherever the row has got to', async () => {
    await pressable(page);
    for (const id of ['mq-side', 'mq-rtl', 'mq-down', 'mq-on']) {
      const row = page.locator(`#${id}`);
      await row.scrollIntoViewIfNeeded();
      await row.hover({ position: { x: 5, y: 5 } });
      if (id !== 'mq-on') expect(await until(() => row.locator('.pm-marquee-inner').evaluate((el) => getComputedStyle(el).animationPlayState), (s) => s === 'paused')).toBe('paused');
      const all = await places(page, id);
      expect(all.filter((p) => p.copy).length).toBeGreaterThan(3);
      const answers: unknown[] = [];
      for (let i = 0; i < all.length; i++) {
        // The row that goes on has moved a little since: read where the item is now.
        const { x, y } = id === 'mq-on' ? (await places(page, id)).reduce((a, b) => (Math.abs(b.x - all[i]!.x) < Math.abs(a.x - all[i]!.x) ? b : a)) : all[i]!;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.up();
        answers.push(await answer(page));
      }
      expect([id, answers]).toEqual([id, all.map(({ name }) => [name, FOLLOWED[name] ?? ''])]);
    }
    // The copies are still nothing to the keyboard and to screen readers.
    expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#press [data-pm-copy]')].every((c) => c.inert && c.ariaHidden === 'true'))).toBe(true);
    await page.evaluate(() => document.getElementById('press')!.remove());
  });

  test('marquee: pointing at a row that goes down, partly above the window, leaves the page where it is', async () => {
    await pressable(page);
    await page.locator('#mq-down').evaluate((el) => { (el as HTMLElement & { stop(): void }).stop(); scrollBy(0, el.getBoundingClientRect().top + el.clientHeight / 2); });
    await updated(page.locator('#mq-down'));
    const before = await page.evaluate(() => scrollY);
    const seen = (await places(page, 'mq-down')).filter(({ y }) => y > 20).sort((a, b) => a.y - b.y);
    expect(seen.filter((p) => p.copy).length).toBeGreaterThan(1);
    const got: unknown[] = [];
    // Each is another run than the last one, if it can be: the page's own items change places every time.
    for (const { x, y } of [...seen, ...[...seen].reverse()]) {
      await page.mouse.move(x, y);
      await updated(page.locator('#mq-down'));
      await page.mouse.down();
      await page.mouse.up();
      got.push([...await answer(page), await page.evaluate(() => scrollY)]);
    }
    expect(got).toEqual([...seen, ...[...seen].reverse()].map(({ name }) => [name, FOLLOWED[name] ?? '', before]));
    await page.evaluate(() => { document.getElementById('press')!.remove(); scrollTo(0, 0); });
  });

  test('marquee: a tap on any item works too, without a pointer that was there before', async () => {
    // Firefox has no phone emulation: a touch there is not followed by a click.
    if (BROWSER === 'firefox') return;
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 }, hasTouch: true });
    const phone = await ctx.newPage();
    try {
      await phone.goto(`http://localhost:${server.port}/tests/fixtures/components.html`);
      await phone.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready);
      await pressable(phone);
      for (const id of ['mq-side', 'mq-down', 'mq-on']) {
        await phone.locator(`#${id}`).evaluate((el) => { (el as HTMLElement & { stop(): void }).stop(); el.scrollIntoView({ block: 'center' }); });
        await updated(phone.locator(`#${id}`));
        const all = await places(phone, id);
        const answers: unknown[] = [];
        // From the end to the start, so that the row's own items are never under the finger already.
        for (const { x, y } of [...all].reverse()) { await phone.touchscreen.tap(x, y); answers.unshift(await answer(phone)); }
        expect([id, answers]).toEqual([id, all.map(({ name }) => [name, FOLLOWED[name] ?? ''])]);
      }
    } finally { await ctx.close(); }
  });

  test('marquee: a copy shows what its item was given as properties, as a framework gives it', async () => {
    await page.evaluate(() => {
      const row = Object.assign(document.createElement('pm-marquee'), { id: 'mq-given', label: 'Team' });
      const box = document.createElement('div');
      box.append(Object.assign(document.createElement('pm-sparkline'), { label: 'Visits', values: [1, 5, 2] }));
      row.append(Object.assign(document.createElement('pm-avatar'), { name: 'Ada Lovelace' }), Object.assign(document.createElement('pm-stat'), { label: 'Orders', value: '12' }), box);
      document.body.append(row);
    });
    const row = page.locator('#mq-given');
    await row.locator('[data-pm-copy]').first().waitFor({ state: 'attached' });
    await updated(row);
    const { own, copies } = await row.evaluate((el) => {
      const drawn = (all: NodeListOf<Element>) => [...new Set([...all].map((item) => {
        const root = (item.querySelector('pm-sparkline') ?? item).shadowRoot;
        return root?.querySelector('path')?.getAttribute('d') ?? root?.querySelector('[part="base"]')?.textContent?.replace(/\s+/g, ' ').trim();
      }))];
      return { own: drawn(el.querySelectorAll(':scope > :not([data-pm-copy])')), copies: drawn(el.querySelectorAll('[data-pm-copy]')) };
    });
    expect(own).toHaveLength(3);
    expect(own.slice(0, 2)).toEqual(['AL', 'Orders 12']);
    expect(copies).toEqual(own);
    await row.evaluate((el) => { el.remove(); });
  });

  test('typewriter: a Pause button on keyboard focus stops it, and nothing moves for long once the last letter is typed', async () => {
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', `<p id="typed">We are <pm-typewriter words="fast|fair" speed="5" delete-speed="5" hold="20" once></pm-typewriter> and
        <pm-typewriter words="calm|quiet|kind" speed="5" delete-speed="5" hold="20"></pm-typewriter>, always <pm-typewriter words="open"></pm-typewriter>.</p>`);
      document.getElementById('typed')!.scrollIntoView({ block: 'center' });
    });
    const [once, on, one] = [0, 1, 2].map((n) => page.locator('#typed pm-typewriter').nth(n)) as [Locator, Locator, Locator];
    /** How long the cursor blinks in all, in milliseconds. */
    const blinks = (typed: Locator) => typed.evaluate((el) => el.shadowRoot!.querySelector('.pm-typewriter-cursor')!.getAnimations().map((a) => a.effect?.getComputedTiming().endTime));
    await eventually(async () => {
      for (const typed of [once, one]) {
        const [end] = await blinks(typed);
        expect(end).toBeGreaterThan(1000);
        expect(end).toBeLessThan(5000);
        expect(await typed.locator('button').count()).toBe(0);
      }
    });
    expect(await once.locator('[aria-hidden="true"]').first().textContent()).toBe('fair');
    // The one that goes on can be stopped with the keyboard: its button is there to be seen when it has the focus.
    const pause = on.getByRole('button', { name: 'Pause' });
    const wide = () => on.locator('button').evaluate((el) => el.getBoundingClientRect().width > 20 && getComputedStyle(el).clipPath === 'none');
    expect(await wide()).toBe(false);
    await page.keyboard.press('Tab');
    await pause.focus();
    expect(await wide()).toBe(true);
    await page.keyboard.press('Enter');
    await on.getByRole('button', { name: 'Play' }).waitFor();
    expect(await on.evaluate((el) => (el as HTMLElement & { paused: boolean }).paused)).toBe(true);
    await page.keyboard.press('Enter');
    await pause.waitFor();
    await page.locator('#typed').evaluate((el) => { el.remove(); });
  });

  test('typewriter: a heading, a link and a region are named by its words, not by its Pause button, which stays in reach', async () => {
    const names = [['heading', 'Apps that are quick, fair today'], ['region', 'Apps that are quick, fair today'], ['link', 'Be quick, fair']] as const;
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', `<section id="named" aria-labelledby="named-by"><h2 id="named-by">Apps that are <pm-typewriter words="quick|fair"></pm-typewriter> today</h2>
        <a href="#named">Be <pm-typewriter words="quick|fair"></pm-typewriter></a></section>`);
      document.getElementById('named')!.scrollIntoView({ block: 'center' });
    });
    const named = page.locator('#named');
    const pause = named.getByRole('button', { name: 'Pause', exact: true });
    expect(await pause.count()).toBe(2);
    for (const [role, name] of names) expect([role, await page.getByRole(role, { name, exact: true }).count()]).toEqual([role, 1]);
    // What the browser itself says. (Firefox 162 and WebKit 27 say the same, measured by hand: no test can ask them.)
    if (BROWSER === 'chromium') {
      const cdp = await page.context().newCDPSession(page);
      const { nodes } = await cdp.send('Accessibility.getFullAXTree');
      const has = (role: string, name: string) => nodes.filter((node) => !node.ignored && node.role?.value === role && node.name?.value === name).length;
      expect([...names.map(([role, name]) => has(role, name)), has('group', 'quick, fair')]).toEqual([1, 1, 1, 2]);
      expect(has('button', 'Pause')).toBeGreaterThanOrEqual(2);
      await cdp.detach();
    }
    // The keyboard gets to it.
    await named.evaluate((el) => { el.tabIndex = -1; el.focus(); });
    await page.keyboard.press('Tab');
    expect(await pause.first().evaluate((el) => (el.getRootNode() as ShadowRoot).activeElement === el)).toBe(true);
    await named.evaluate((el) => { el.remove(); });
  });

  test('typewriter: its Pause button stays in the page at the end of a line, in both directions', async () => {
    // The button is seen by somebody who uses the keyboard.
    await page.keyboard.press('Tab');
    const over = await page.evaluate(async () => {
      const all: unknown[] = [];
      for (const dir of ['ltr', 'rtl']) {
        const host = document.createElement('div');
        host.dir = dir;
        // The last word of a line that ends where the window does.
        host.style.cssText = 'position: fixed; inset: 0 0 auto; text-align: end';
        const typed = Object.assign(document.createElement('pm-typewriter'), { words: ['a', 'b'] });
        host.append(typed);
        document.body.append(host);
        await typed.updateComplete;
        const button = typed.shadowRoot!.querySelector('button')!;
        button.focus();
        const at = button.getBoundingClientRect();
        all.push([at.width > 20, Math.round(at.left) >= 0, Math.round(at.right) <= document.documentElement.clientWidth]);
        host.remove();
      }
      return all;
    });
    expect(over).toEqual([[true, true, true], [true, true, true]]);
  });

  test('compare: the slider uncovers the second picture by keyboard and pointer', async () => {
    const range = page.locator('#cmp .pm-compare-range');
    expect(await range.getAttribute('aria-label')).toBe('Before and after');
    await listen('cmp', 'pm-input');
    await range.focus();
    await page.keyboard.press('ArrowRight');
    expect(await prop('cmp', 'value')).toBe(55);
    expect(await got('pm-input')).toEqual({ value: 55 });
    await page.keyboard.press('Home');
    expect(await prop('cmp', 'value')).toBe(0);
    await page.keyboard.press('End');
    expect(await prop('cmp', 'value')).toBe(100);
    const box = (await page.locator('#cmp').boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.25, box.y + box.height / 2);
    const v = await prop<number>('cmp', 'value');
    expect(v).toBeGreaterThan(15);
    expect(v).toBeLessThan(35);
    const clip = await page.evaluate(() => getComputedStyle(document.getElementById('cmp')!.shadowRoot!.querySelector('.pm-compare-before')!).clipPath);
    expect(clip).toContain('inset(');
    expect(await range.getAttribute('aria-valuetext')).toBe(`${Math.round(v)}% Before`);
  });

  test('typewriter: starts with the first phrase, types the others, and screen readers get plain text', async () => {
    const shown = (id: string) => page.evaluate((i) => document.getElementById(i)!.shadowRoot!.querySelector('[aria-hidden="true"]')!.textContent, id);
    expect(await page.evaluate(() => document.getElementById('tw')!.shadowRoot!.querySelector('.sr')!.textContent)).toBe('fast, fair, yours');
    const seen = new Set<string>();
    // Not Playwright's scroll: it waits for the box to hold still, and a typewriter changes its width as it types.
    await page.evaluate(() => document.getElementById('tw')!.scrollIntoView({ block: 'center' }));
    // Every frame's text, until both phrases have been typed out (or ten seconds are over: the assertions then say which is missing).
    for (const text of await page.evaluate(() => new Promise<string[]>((done) => {
      const shown = () => document.getElementById('tw')!.shadowRoot!.querySelector('[aria-hidden="true"]')!.textContent ?? '';
      const texts = new Set<string>();
      const end = performance.now() + 10_000;
      const frame = () => {
        texts.add(shown());
        if ((texts.has('fair') && texts.has('yours')) || performance.now() > end) done([...texts]);
        else requestAnimationFrame(frame);
      };
      frame();
    }))) seen.add(text);
    expect(seen.has('fair')).toBe(true);
    expect(seen.has('yours')).toBe(true);
    // "fast" to "fair" keeps the letters they share.
    expect([...seen].every((t) => ['fast', 'fair', 'yours'].some((w) => w.startsWith(t)))).toBe(true);
    await page.evaluate(() => (document.getElementById('tw') as unknown as { stop(): void }).stop());
    const at = await shown('tw');
    // A fixed wait, on purpose: this shows that a stopped typewriter does NOT go on typing.
    await page.waitForTimeout(150);
    expect(await shown('tw')).toBe(at);
    // Without motion it shows the first phrase and does not change.
    expect(await shown('tw-still')).toBe('calm');
    // A fixed wait, on purpose: this shows that the phrase does NOT change.
    await page.waitForTimeout(100);
    expect(await shown('tw-still')).toBe('calm');
  });

  test('status and result: named for assistive technology, errors are announced, actions work', async () => {
    const st = await page.evaluate(() => {
      const base = document.getElementById('st-label')!.shadowRoot!.querySelector('.pm-status')!;
      const dot = document.getElementById('st')!.shadowRoot!.querySelector('.pm-status-dot')!;
      return [base.getAttribute('role'), base.getAttribute('aria-label'), getComputedStyle(dot, '::after').animationName, document.getElementById('st')!.shadowRoot!.querySelector('.pm-status')!.hasAttribute('role')];
    });
    expect(st).toEqual(['img', 'Outage', 'pm-status-pulse', false]);
    const rs = await page.evaluate(() => {
      const r = (id: string) => document.getElementById(id)!.shadowRoot!.querySelector('.pm-result')!;
      return [r('res').getAttribute('role'), r('res').getAttribute('data-tone'), r('res').querySelector('[role="heading"]')!.textContent, r('res').querySelector('.pm-result-code')!.textContent,
        r('res-ok').getAttribute('role'), r('res-ok').getAttribute('data-tone'), r('res').querySelector('svg path') instanceof SVGPathElement];
    });
    expect(rs).toEqual(['alert', 'danger', 'The import failed', 'Error 500', 'status', 'success', true]);
    await page.locator('#res-retry').click();
  });

  test('collapsible: opens and closes, hides closed content from the keyboard, and "Show more" only when text is cut', async () => {
    const trigger = page.locator('#col .pm-collapsible-trigger');
    expect(await trigger.getAttribute('aria-expanded')).toBe('false');
    expect(await page.evaluate(() => (document.getElementById('col')!.shadowRoot!.querySelector('.pm-collapsible-inner') as HTMLElement).inert)).toBe(true);
    await listen('col', 'pm-toggle');
    await trigger.focus();
    await page.keyboard.press('Enter');
    expect(await prop('col', 'open')).toBe(true);
    expect(await got('pm-toggle')).toEqual({ open: true });
    expect(await trigger.getAttribute('aria-expanded')).toBe('true');
    await eventually(async () => expect((await page.locator('#col-btn').boundingBox())!.height).toBeGreaterThan(20));
    // A listener can keep it open.
    await page.evaluate(() => document.getElementById('col')!.addEventListener('pm-toggle', (e) => e.preventDefault(), { once: true }));
    await trigger.click();
    expect(await prop('col', 'open')).toBe(true);
    await trigger.click();
    expect(await prop('col', 'open')).toBe(false);
    // Preview: cut text gets a button, short text does not.
    const more = page.locator('#col-more .pm-collapsible-trigger');
    expect(await more.textContent()).toContain('Show more');
    const h1 = (await page.locator('#col-more').boundingBox())!.height;
    await more.click();
    expect(await more.textContent()).toContain('Show less');
    await eventually(async () => expect((await page.locator('#col-more').boundingBox())!.height).toBeGreaterThan(h1 + 20));
    expect(await page.locator('#col-short .pm-collapsible-trigger').isVisible()).toBe(false);
  });

  test('collapsible: a preview goes by the text it has now', async () => {
    await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<pm-collapsible id="col-late" preview-size="4rem" style="inline-size: 12rem">Loading</pm-collapsible>'));
    const text = async (words: number) => { await page.locator('#col-late').evaluate((el, words) => { el.textContent = 'word '.repeat(words); }, words); };
    /** The button's text ('' where there is none), and whether more than the preview of 64 px is seen (above it is the room for a ring or a shadow). */
    const look = () => page.locator('#col-late').evaluate((el) => {
      const [button, inner] = ['.pm-collapsible-trigger', '.pm-collapsible-inner'].map((part) => el.shadowRoot?.querySelector<HTMLElement>(part));
      return [button?.offsetHeight ? button.textContent?.trim() : '', !!inner && inner.offsetHeight - parseFloat(getComputedStyle(inner).paddingBlockStart) > 64];
    });
    const now = (...state: [button: string, whole: boolean]) => eventually(async () => expect(await look()).toEqual(state));
    await now('', false);
    for (const words of [200, 3, 200]) {
      await text(words);
      await now(words > 3 ? 'Show more' : '', false);
    }
    await page.locator('#col-late .pm-collapsible-trigger').click();
    await now('Show less', true);
    // Short by the time it is closed: there is nothing more to show.
    await text(3);
    await page.locator('#col-late .pm-collapsible-trigger').click();
    await now('', false);
    // A narrower screen makes more lines of the same text.
    await page.locator('#col-late').evaluate((el) => { el.style.inlineSize = '40rem'; el.textContent = 'word '.repeat(20); });
    await now('', false);
    await page.locator('#col-late').evaluate((el) => { el.style.inlineSize = '5rem'; });
    await now('Show more', false);
    await page.locator('#col-late').evaluate((el) => el.remove());
  });

  test('fab: one button alone; with actions a speed dial with arrows, Escape and outside press', async () => {
    const main = page.locator('#fab .pm-fab-main');
    expect(await main.getAttribute('aria-expanded')).toBe('false');
    expect(await main.getAttribute('aria-label')).toBe('Create');
    expect(await page.locator('#fab-a').isVisible()).toBe(false);
    await main.click();
    expect(await prop('fab', 'open')).toBe(true);
    await eventually(async () => {
      expect(await page.locator('#fab-a').isVisible()).toBe(true);
      // Focus goes to the action nearest the button; arrows move through the list.
      expect(await page.evaluate(() => document.activeElement?.id)).toBe('fab-b');
    });
    await page.keyboard.press('ArrowUp');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('fab-a');
    await page.keyboard.press('Escape');
    expect(await prop('fab', 'open')).toBe(false);
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('fab');
    await main.click();
    await page.mouse.click(5, 5);
    expect(await prop('fab', 'open')).toBe(false);
    // Choosing an action closes it and the action gets its click.
    await main.click();
    await page.locator('#fab-a').waitFor({ state: 'visible' });
    await page.evaluate(() => { (window as unknown as { __fab?: boolean }).__fab = false; document.getElementById('fab-a')!.addEventListener('click', () => { (window as unknown as { __fab?: boolean }).__fab = true; }, { once: true }); });
    await page.locator('#fab-a').click();
    expect(await page.evaluate(() => (window as unknown as { __fab?: boolean }).__fab)).toBe(true);
    expect(await prop('fab', 'open')).toBe(false);
    // Without actions: a plain button with its label shown, no menu semantics.
    const one = page.locator('#fab-one .pm-fab-main');
    expect(await one.getAttribute('aria-expanded')).toBeNull();
    expect(await one.textContent()).toContain('New order');
  });

  test('phone input: one international value from country and national number; paste sets the country; length is checked', async () => {
    const form = () => page.evaluate(() => Object.fromEntries(new FormData(document.getElementById('ph-form') as HTMLFormElement)) as Record<string, string>);
    expect((await form()).office).toBe('+14155550123');
    expect(await prop('ph-us', 'country')).toBe('US');
    expect(await page.locator('#ph-us input[type="tel"]').inputValue()).toBe('4155550123');
    // The country list is Prismora's own: themed, searchable, keyboard driven.
    const country = page.locator('#ph .pm-phone-country');
    await page.locator('#ph-us .pm-phone-country').click();
    expect(await page.locator('#ph-us [role="option"]').count()).toBe(3);
    await page.keyboard.press('Escape');
    expect(await page.locator('#ph-us .pm-phone-country').getAttribute('aria-expanded')).toBe('false');
    expect(await country.getAttribute('aria-label')).toMatch(/^Country: /);
    expect(await country.getAttribute('role')).toBe('combobox');
    await country.click();
    expect(await page.locator('#ph [role="option"]').count()).toBeGreaterThan(200);
    expect(await page.locator('#ph [role="option"][aria-selected="true"]').count()).toBe(1);
    await page.locator('#ph input[type="search"]').fill('+49');
    expect(await page.locator('#ph [role="option"]').evaluateAll((os) => os.map((o) => o.textContent!.replace(/\s+/g, ' ').trim()))).toEqual(['🇩🇪 Germany +49']);
    await page.keyboard.press('Escape');
    // Required and empty: invalid.
    expect(await page.evaluate(() => (document.getElementById('ph') as unknown as HTMLInputElement).checkValidity())).toBe(false);
    const input = page.locator('#ph input[type="tel"]');
    await listen('ph', 'pm-input');
    await input.fill('07911 123456');
    expect(await prop('ph', 'value')).toBe('+447911123456');
    expect(await got('pm-input')).toEqual({ value: '+447911123456', country: 'GB', national: '07911 123456' });
    expect((await form()).phone).toBe('+447911123456');
    expect(await page.evaluate(() => (document.getElementById('ph') as unknown as HTMLInputElement).checkValidity())).toBe(true);
    // Too short.
    await input.fill('0791');
    expect(await page.evaluate(() => [(document.getElementById('ph') as unknown as HTMLInputElement).checkValidity(), (document.getElementById('ph') as unknown as HTMLInputElement).validationMessage])).toEqual([false, 'Enter the full phone number.']);
    // A pasted international number picks its country.
    await input.fill('+49 30 901820');
    expect(await prop('ph', 'country')).toBe('DE');
    expect(await prop('ph', 'value')).toBe('+4930901820');
    expect(await input.inputValue()).toBe('30901820');
    expect(await country.getAttribute('aria-label')).toBe('Country: Germany +49');
    expect(await page.locator('#ph .pm-phone-country').textContent()).toContain('+49');
    // Choosing a country keeps the number.
    // (Leaving the number field for the button commits the number first: listen from here.)
    await country.click();
    await listen('ph', 'pm-change');
    await page.locator('#ph input[type="search"]').fill('france');
    await page.keyboard.press('Enter');
    expect(await country.getAttribute('aria-expanded')).toBe('false');
    expect(await prop('ph', 'value')).toBe('+3330901820');
    expect(await got('pm-change')).toMatchObject({ country: 'FR' });
    // Italy keeps the leading zero; a value set from outside is split.
    await page.evaluate(() => { (document.getElementById('ph') as unknown as { value: string }).value = '+390612345678'; });
    await eventually(async () => expect([await prop('ph', 'country'), await input.inputValue(), await prop('ph', 'value')]).toEqual(['IT', '0612345678', '+390612345678']));
    await page.evaluate(() => (document.getElementById('ph-form') as HTMLFormElement).reset());
    await eventually(async () => {
      expect((await form()).office).toBe('+14155550123');
      expect(await prop('ph', 'value')).toBe('');
    });
    // Leave the field, so its error message does not appear (and move the page) in the middle of a later click.
    await page.evaluate(() => (document.getElementById('ph')!.shadowRoot!.activeElement as HTMLElement | null)?.blur());
  });

  test('cookie consent: nothing optional is on, both answers weigh the same, the choice is stored and reported', async () => {
    await page.evaluate(() => localStorage.removeItem('pm-consent:fixture'));
    const names = await page.locator('#cc .pm-consent-actions button').allTextContents();
    // Inline (a settings page) shows the choices at once; the floating notice has "Customize" in that place.
    expect(names.map((n) => n.trim())).toEqual(['Reject all', 'Accept all', 'Save choices']);
    const [w1, w2, v1, v2] = await page.evaluate(() => {
      const [reject, accept] = [...document.getElementById('cc')!.shadowRoot!.querySelectorAll<HTMLElement>('.pm-consent-actions button')];
      return [reject!.offsetWidth, accept!.offsetWidth, reject!.dataset.variant, accept!.dataset.variant];
    });
    expect(Math.abs(w1 - w2)).toBeLessThan(12);
    expect(v1).toBe(v2);
    expect(await page.locator('#cc .pm-consent').getAttribute('aria-labelledby')).toBe('title');
    // Inline: the choices are shown; only the necessary one is on, and it cannot be switched off.
    const switches = await page.evaluate(() => [...document.getElementById('cc')!.shadowRoot!.querySelectorAll<HTMLInputElement>('.pm-switch')].map((i) => [i.id, i.checked, i.disabled]));
    expect(switches).toEqual([['c-necessary', true, true], ['c-analytics', false, false], ['c-marketing', false, false]]);
    await listen('cc', 'pm-consent');
    await page.locator('#cc #c-analytics').click();
    await page.locator('#cc button[data-action="save"]').click();
    expect(await got('pm-consent')).toEqual({ choice: { necessary: true, analytics: true, marketing: false }, action: 'save' });
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('pm-consent:fixture')!) as { v: string; choice: Record<string, boolean> });
    expect([stored.v, stored.choice]).toEqual(['2', { necessary: true, analytics: true, marketing: false }]);
    expect(await prop('cc', 'consent')).toEqual({ necessary: true, analytics: true, marketing: false });
    await listen('cc', 'pm-consent');
    await page.locator('#cc button[data-action="reject"]').click();
    expect(await got('pm-consent')).toEqual({ choice: { necessary: true, analytics: false, marketing: false }, action: 'reject' });
    // A floating notice stays away once answered, and comes back for another version of the cookie list.
    const floating = await page.evaluate(async () => {
      const el = document.createElement('pm-cookie-consent') as HTMLElement & { open: boolean; updateComplete: Promise<unknown>; version: string };
      el.setAttribute('storage-key', 'fixture'); el.setAttribute('version', '2');
      document.body.append(el); await el.updateComplete;
      const first = [el.open, getComputedStyle(el).display];
      el.version = '3'; await el.updateComplete;
      const second = [el.open, getComputedStyle(el).position];
      el.remove();
      return [first, second];
    });
    expect(floating).toEqual([[false, 'none'], [true, 'fixed']]);
  });

  test('cookie consent: what the visitor switched stays switched until it is stored, whatever the app sets again', async () => {
    const id = 'consent-again';
    // The app renders: a new array with the same content, as React, Vue or Svelte hand over with every change.
    const render = (extra: { id: string; label: string }[] = []) => page.evaluate(async ([id, extra]) => {
      const el = document.getElementById(id)!;
      Object.assign(el, { categories: [{ id: 'necessary', label: 'Necessary', required: true }, { id: 'analytics', label: 'Analytics' }, { id: 'marketing', label: 'Marketing' }, ...extra] });
      await (el as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
    }, [id, extra] as const);
    const switches = () => page.evaluate((id) => Object.fromEntries([...document.getElementById(id)!.shadowRoot!.querySelectorAll<HTMLInputElement>('.pm-switch')].map((i) => [i.id.slice(2), i.checked])), id);
    const act = (action: string) => page.locator(`#${id} button[data-action="${action}"]`).click();
    try {
      await page.evaluate((id) => {
        localStorage.removeItem(`pm-consent:${id}`);
        const el = Object.assign(document.createElement('pm-cookie-consent'), { id });
        el.setAttribute('storage-key', id);
        document.body.append(el);
      }, id);
      // The first visit: switched on, and still on.
      await render();
      await act('customize');
      await page.locator(`#${id} #c-analytics`).click();
      await render();
      expect(await switches()).toEqual({ necessary: true, analytics: true, marketing: false });
      await listen(id, 'pm-consent');
      await act('save');
      expect(await got('pm-consent')).toEqual({ choice: { necessary: true, analytics: true, marketing: false }, action: 'save' });
      // The next one: what is stored is shown, and what is switched off now is stored as off.
      await page.evaluate((id) => (document.getElementById(id) as HTMLElement & { show(): void }).show(), id);
      await render([{ id: 'chat', label: 'Chat' }]);
      expect(await switches()).toEqual({ necessary: true, analytics: true, marketing: false, chat: false });
      await page.locator(`#${id} #c-analytics`).click();
      await page.locator(`#${id} #c-marketing`).click();
      await render([{ id: 'chat', label: 'Chat' }]);
      await page.evaluate((id) => { document.querySelector('main')!.append(document.getElementById(id)!); }, id);
      expect(await switches()).toEqual({ necessary: true, analytics: false, marketing: true, chat: false });
      await listen(id, 'pm-consent');
      await act('save');
      expect(await got('pm-consent')).toEqual({ choice: { necessary: true, analytics: false, marketing: true, chat: false }, action: 'save' });
      // Opened again without storing: the switches say what is stored.
      const show = () => page.evaluate(async (id) => { const el = document.getElementById(id) as HTMLElement & { show(): void; updateComplete: Promise<unknown> }; el.show(); await el.updateComplete; }, id);
      await show();
      await page.locator(`#${id} #c-chat`).click();
      await show();
      expect(await switches()).toEqual({ necessary: true, analytics: false, marketing: true, chat: false });
    } finally {
      await page.evaluate((id) => { localStorage.removeItem(`pm-consent:${id}`); document.getElementById(id)?.remove(); }, id);
    }
  });

  test('kanban: cards from data, keyboard and pointer moves, refusal, limits and events', async () => {
    // As it is drawn: a card that is held stands where it would land.
    const order = () => page.locator('#kb .pm-kanban-column').evaluateAll((columns) => columns.map((c) => `${(c as HTMLElement).dataset.column}:${[...c.querySelectorAll<HTMLElement>('.pm-kanban-card')].map((el) => el.dataset.id).join('')}`).join(' '));
    const card = (id: string) => page.locator(`#kb .pm-kanban-card[data-id="${id}"]`);
    const say = () => page.evaluate(() => document.getElementById('kb')!.shadowRoot!.querySelector('[aria-live]')!.textContent);
    expect(await order()).toBe('todo:abc doing:d done:');
    expect(await page.locator('#kb .pm-kanban-count').allTextContents()).toEqual(['3', '1 / 1', '0']);
    expect(await page.locator('#kb .pm-kanban-empty').count()).toBe(1);
    expect(await card('a').locator('.pm-kanban-avatar').textContent()).toBe('AL');
    // Enter opens; Space picks up, arrows move, Space drops.
    await listen('kb', 'pm-select');
    await card('a').focus();
    await page.keyboard.press('Enter');
    expect(await got('pm-select')).toMatchObject({ id: 'a' });
    await listen('kb', 'pm-move');
    await page.keyboard.press(' ');
    expect(await say()).toContain('Picked up Alpha. To do, position 1 of 3.');
    await page.keyboard.press('ArrowDown');
    expect(await order()).toBe('todo:bac doing:d done:');
    await page.keyboard.press('ArrowRight');
    await eventually(async () => {
      expect(await order()).toBe('todo:bc doing:da done:');
      expect(await say()).toBe('Doing, position 2 of 2.');
      expect(await page.evaluate(() => (document.getElementById('kb')!.shadowRoot!.activeElement as HTMLElement | null)?.dataset.id)).toBe('a');
    });
    expect(await got('pm-move')).toBeUndefined();
    await page.keyboard.press(' ');
    expect(await got('pm-move')).toMatchObject({ id: 'a', from: { column: 'todo', index: 0 }, to: { column: 'doing', index: 1 } });
    // Over the limit: shown, not blocked.
    expect(await page.locator('#kb .pm-kanban-count[data-over]').textContent()).toBe('2 / 1');
    // Escape puts a card back.
    await card('b').focus();
    await page.keyboard.press(' ');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await eventually(async () => expect(await order()).toBe('todo:c doing:da done:b'));
    await page.keyboard.press('Escape');
    expect(await order()).toBe('todo:bc doing:da done:');
    // A listener can refuse a move.
    await page.evaluate(() => document.getElementById('kb')!.addEventListener('pm-move', (e) => e.preventDefault(), { once: true }));
    expect(await page.evaluate(() => (document.getElementById('kb') as unknown as { move(id: string, c: string): boolean }).move('c', 'done'))).toBe(false);
    expect(await order()).toBe('todo:bc doing:da done:');
    // Drag with the mouse: a gap shows the landing place, and the card lands there.
    await page.locator('#kb').scrollIntoViewIfNeeded();
    const from = (await card('c').boundingBox())!;
    const to = (await page.locator('#kb .pm-kanban-column[data-column="done"] .pm-kanban-list').boundingBox())!;
    await page.mouse.move(from.x + 20, from.y + 10);
    await page.mouse.down();
    await page.mouse.move(from.x + 40, from.y + 20, { steps: 3 });
    await page.mouse.move(to.x + 30, to.y + 20, { steps: 6 });
    expect(await page.locator('#kb .pm-kanban-column[data-column="done"] .pm-kanban-drop').count()).toBe(1);
    expect(await page.locator('#kb .pm-kanban-ghost').count()).toBe(1);
    await listen('kb', 'pm-select');
    await page.mouse.up();
    expect(await order()).toBe('todo:b doing:da done:c');
    expect(await page.locator('#kb .pm-kanban-ghost').count()).toBe(0);
    // A fixed wait, on purpose: this shows that a drag does NOT end in a pm-select.
    await page.waitForTimeout(30);
    expect(await got('pm-select')).toBeUndefined();
    // Reorder inside a column: drop Delta below Alpha.
    const d = (await card('d').boundingBox())!;
    const a = (await card('a').boundingBox())!;
    await page.mouse.move(d.x + 20, d.y + 10);
    await page.mouse.down();
    await page.mouse.move(d.x + 24, d.y + 30, { steps: 3 });
    await page.mouse.move(a.x + 24, a.y + a.height + 30, { steps: 5 });
    await page.mouse.up();
    expect(await order()).toBe('todo:b doing:ad done:c');
    await listen('kb', 'pm-add');
    await page.locator('#kb .pm-kanban-add').first().click();
    expect(await got('pm-add')).toEqual({ column: 'todo' });
  });

  test('open dialogs and drawers in a page header add no page landmarks', async () => {
    await loadAxe();
    for (const tag of ['pm-dialog', 'pm-drawer'] as const) for (const footer of [false, true]) {
      const host = await page.evaluateHandle(({ tag, footer }) => {
        const host = document.createElement('div');
        const modal = document.createElement(tag);
        modal.setAttribute('heading', 'Options');
        modal.setAttribute('close-label', 'Fermer');
        if (tag === 'pm-drawer') modal.setAttribute('side', 'bottom');
        if (footer) modal.append(Object.assign(document.createElement('button'), { slot: 'footer', textContent: 'OK' }));
        const header = document.createElement('header');
        header.append(modal);
        host.append(header, document.createElement('footer'));
        document.body.append(host);
        modal.show();
        return host;
      }, { tag, footer });
      try {
        const dialog = page.getByRole('dialog', { name: 'Options' });
        await dialog.getByRole('button', { name: 'Fermer' }).waitFor();
        const action = page.locator('header > :is(pm-dialog, pm-drawer)').getByRole('button', { name: 'OK', exact: true });
        await action.waitFor({ state: footer ? 'visible' : 'detached' });
        const violations = await page.evaluate(async () => {
          const values = ['landmark-no-duplicate-banner', 'landmark-no-duplicate-contentinfo',
            'landmark-banner-is-top-level', 'landmark-contentinfo-is-top-level', 'landmark-unique'];
          const result = await axe.run(document, { runOnly: { type: 'rule', values } });
          return result.violations.map((v) => v.id);
        });
        expect(violations).toEqual([]);
      } finally {
        await host.evaluate(el => el.remove());
        await host.dispose();
      }
    }
  });

  test('accessibility: no axe violations on the fixture', async () => {
    await loadAxe();
    const res = await page.evaluate(() => axe.run({ resultTypes: ['violations'] }));
    // An expanded tree branch's content includes its children's labels; its own name (the visible label) is correct per
    // the WAI-ARIA tree pattern, so the experimental label/content rule is not applied to tree items.
    const relevant = res.violations
      .map((x) => ({ ...x, nodes: x.id === 'label-content-name-mismatch' ? x.nodes.filter((n) => !JSON.stringify(n.target).includes('pm-tree-item')) : x.nodes }))
      .filter((x) => x.nodes.length);
    const v = relevant.map((x) => `${x.id} (${x.impact}): ${x.nodes.map((n) => JSON.stringify(n.target)).join(' | ')}`);
    expect(v).toEqual([]);
  });

  test('Enter in a text field submits its form, as in a native input; a disabled submit button blocks it', async () => {
    await page.evaluate(() => {
      const w = window as unknown as { submits: number };
      w.submits = 0;
      document.getElementById('enter-form')!.addEventListener('submit', (e) => { e.preventDefault(); w.submits += 1; });
    });
    const submits = () => page.evaluate(() => (window as unknown as { submits: number }).submits);
    await page.locator('#enter-in input').focus();
    await page.keyboard.press('Enter');
    expect(await submits()).toBe(1);
    await page.locator('#enter-num input').focus();
    await page.keyboard.press('Enter');
    expect(await submits()).toBe(2);
    // A new line in a textarea, and Enter with a modifier, do not submit.
    await page.locator('#enter-area textarea').focus();
    await page.keyboard.press('Enter');
    await page.locator('#enter-in input').focus();
    await page.keyboard.press('Shift+Enter');
    expect(await submits()).toBe(2);
    await page.evaluate(() => { (document.getElementById('enter-btn') as HTMLElement & { disabled: boolean }).disabled = true; });
    await page.locator('#enter-in input').focus();
    await page.keyboard.press('Enter');
    expect(await submits()).toBe(2);
    await page.locator('#enter-in input').blur();
  });

  test('tooltip: removed while its show timer runs, it neither opens nor throws', async () => {
    const before = errors.length;
    await page.evaluate(() => {
      const box = Object.assign(document.createElement('div'), { id: 'tip-gone' });
      box.innerHTML = '<button id="tip-gone-b">Bold</button><pm-tooltip id="tip-gone-t" for="tip-gone-b">Bold (⌘B)</pm-tooltip>';
      document.body.append(box);
    });
    await page.waitForFunction(() => document.getElementById('tip-gone-b')?.hasAttribute('aria-describedby'));
    await page.locator('#tip-gone-b').hover();
    // Before the 350 ms show delay ends: the timer then called showPopover() on an element no longer in the page,
    // which throws InvalidStateError, and so did the retry in its catch.
    await page.evaluate(() => document.getElementById('tip-gone-t')!.remove());
    // A fixed wait, on purpose: longer than the show delay, to show that its timer does NOT throw for a trigger that is gone.
    await page.waitForTimeout(600);
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.getElementById('tip-gone')!.remove());
    expect(errors.slice(before)).toEqual([]);
  });

  test('zoom: buttons, keys, Ctrl + wheel, pinch and drag zoom and pan inside the edges; a press without a drag still clicks', async () => {
    const view = page.locator('#zm .pm-zoom');
    const state = () => page.evaluate(() => {
      const z = document.getElementById('zm') as HTMLElement & { scale: number };
      const m = getComputedStyle(z.shadowRoot!.querySelector('.pm-zoom-content')!).transform.match(/matrix\(([^)]+)\)/);
      const [a, , , , x, y] = (m?.[1] ?? '1,0,0,1,0,0').split(',').map(Number);
      return { scale: z.scale, matrix: Math.round(a! * 100) / 100, x: Math.round(x!), y: Math.round(y!), level: z.shadowRoot!.querySelector('.pm-zoom-level')!.textContent };
    });
    const settled = () => page.waitForFunction(() => { const c = document.getElementById('zm')!.shadowRoot!.querySelector('.pm-zoom-content')!; return !c.getAnimations().length; });
    const btn = (label: string) => page.locator(`#zm .pm-zoom-btn[aria-label="${label}"]`);
    expect(await view.getAttribute('role')).toBe('group');
    expect(await view.getAttribute('aria-label')).toBe('Plan');
    expect(await state()).toMatchObject({ scale: 1, level: '100%' });
    expect(await btn('Zoom out').isDisabled()).toBe(true);
    expect(await btn('Reset zoom').isDisabled()).toBe(true);
    // The buttons' icons are drawn (SVG paths, not HTML elements of that name).
    expect(await page.locator('#zm .pm-zoom-btn path').evaluateAll((ps) => ps.length > 0 && ps.every((p) => p instanceof SVGPathElement && p.getBBox().width + p.getBBox().height > 0))).toBe(true);
    await listen('zm', 'pm-zoom-change');
    // A button zooms around the centre: 300 × 200 at 1.5 is 450 × 300, so the content moves by half the growth.
    await btn('Zoom in').click();
    await settled();
    expect(await state()).toMatchObject({ scale: 1.5, matrix: 1.5, x: -75, y: -50, level: '150%' });
    expect(await got('pm-zoom-change')).toMatchObject({ scale: 1.5 });
    // The keys pan, but never past an edge.
    await view.focus();
    for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight');
    await settled();
    expect((await state()).x).toBe(-150);
    for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowUp');
    await settled();
    expect((await state()).y).toBe(0);
    await page.keyboard.press('0');
    await settled();
    expect(await state()).toMatchObject({ scale: 1, x: 0, y: 0 });
    // At its smallest, the wheel is the page's; Ctrl + wheel (and a trackpad pinch) zooms at the pointer.
    expect(await view.evaluate((el) => { const e = new WheelEvent('wheel', { deltaY: 100, cancelable: true, bubbles: true }); el.dispatchEvent(e); return e.defaultPrevented; })).toBe(false);
    const box = (await view.boundingBox())!;
    await page.mouse.move(box.x + 10, box.y + 10);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -200);
    await page.keyboard.up('Control');
    await settled();
    const wheeled = await state();
    expect(wheeled.scale).toBeGreaterThan(1.5);
    // The point under the pointer stays put: (10 - x) / scale is the same content point as before (10).
    expect(Math.abs((10 - wheeled.x) / wheeled.scale - 10)).toBeLessThan(1);
    await page.evaluate(() => (document.getElementById('zm') as HTMLElement & { reset(): void }).reset());
    await settled();
    // A pinch: two touch pointers moving apart double the scale.
    await view.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const fire = (type: string, id: number, x: number) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: r.left + x, clientY: r.top + 100, bubbles: true, composed: true }));
      fire('pointerdown', 1, 100); fire('pointerdown', 2, 150);
      fire('pointermove', 2, 200);
      fire('pointerup', 1, 100); fire('pointerup', 2, 200);
    });
    await settled();
    expect((await state()).scale).toBe(2);
    // Zoomed in, a mouse drag pans by as far as it moved.
    const before = await state();
    await page.mouse.move(box.x + 150, box.y + 100);
    await page.mouse.down();
    await page.mouse.move(box.x + 170, box.y + 110, { steps: 4 });
    await page.mouse.up();
    await settled();
    const after = await state();
    expect(after.x - before.x).toBe(Math.min(20, -before.x));
    expect(after.y - before.y).toBe(Math.min(10, -before.y));
    // A press that does not move is a click on the content.
    await page.evaluate(() => { (document.getElementById('zm') as HTMLElement & { reset(): void }).reset(); (window as unknown as { zmClicks: number }).zmClicks = 0; document.getElementById('zm-link')!.addEventListener('click', (e) => { e.preventDefault(); (window as unknown as { zmClicks: number }).zmClicks++; }); });
    await settled();
    await page.locator('#zm-link').click();
    expect(await page.evaluate(() => (window as unknown as { zmClicks: number }).zmClicks)).toBe(1);
    // Set from outside: the scale attribute zooms, held to max.
    await page.evaluate(() => document.getElementById('zm')!.setAttribute('scale', '100'));
    await settled();
    expect((await state()).scale).toBe(4);
    await page.evaluate(() => (document.getElementById('zm') as HTMLElement & { reset(): void }).reset());
  });

  test('scroll area: edges follow the scroll position, keys scroll it, the end is announced once', async () => {
    const more = (id: string, sel = '.pm-scroll-area') => page.evaluate(([i, s]) => document.getElementById(i!)!.shadowRoot!.querySelector(s!)!.getAttribute('data-more'), [id, sel]);
    const box = page.locator('#sa .pm-scroll-area');
    expect(await more('sa')).toBe('bottom');
    expect(await box.getAttribute('tabindex')).toBe('0');
    expect(await box.getAttribute('role')).toBe('region');
    expect(await box.getAttribute('aria-label')).toBe('Log');
    expect(await box.evaluate((el) => getComputedStyle(el).maskImage)).toContain('linear-gradient');
    await listen('sa', 'pm-scroll-end');
    await box.focus();
    await page.keyboard.press('End');
    await page.waitForFunction(() => document.getElementById('sa')!.shadowRoot!.querySelector('.pm-scroll-area')!.getAttribute('data-more') === 'top');
    expect(await got('pm-scroll-end')).toBe(true);
    await page.keyboard.press('Home');
    await page.waitForFunction(() => document.getElementById('sa')!.shadowRoot!.querySelector('.pm-scroll-area')!.getAttribute('data-more') === 'bottom');
    // A row with shadows: the end side is shaded until the reader scrolls there.
    expect(await more('sa-row', '.pm-scroll-frame')).toBe('end');
    expect(await page.locator('#sa-row .pm-scroll-edge[data-side="end"]').evaluate((el) => Number(getComputedStyle(el).opacity))).toBeGreaterThan(0);
    expect(await page.locator('#sa-row .pm-scroll-edge[data-side="start"]').evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(0);
    await page.evaluate(() => (document.getElementById('sa-row') as HTMLElement & { scrollToEnd(smooth?: boolean): void }).scrollToEnd(false));
    await page.waitForFunction(() => document.getElementById('sa-row')!.shadowRoot!.querySelector('.pm-scroll-frame')!.getAttribute('data-more') === 'start');
    // Nothing to scroll: no tab stop and no edges.
    expect(await page.locator('#sa-short .pm-scroll-area').getAttribute('tabindex')).toBeNull();
    expect(await more('sa-short')).toBe('');
  });

  test('filter bar: search fires after a pause and on Enter, Clear all empties it and fires pm-clear', async () => {
    const field = page.locator('#fb input[type="search"]');
    expect(await field.getAttribute('aria-label')).toBe('Search people');
    expect(await page.locator('#fb .pm-filter-bar').getAttribute('role')).toBe('search');
    expect(await page.locator('#fb .pm-filter-clear').count()).toBe(0);
    // The end group takes no room while nothing is in it.
    expect(await page.locator('#fb .pm-filter-end').evaluate((el) => (el as HTMLElement).hidden)).toBe(true);
    expect(await page.locator('#fb-end .pm-filter-end').evaluate((el) => (el as HTMLElement).hidden)).toBe(false);
    await listen('fb', 'pm-search');
    await field.fill('ada');
    await page.waitForFunction(() => (window as unknown as Record<string, unknown>)['ev_pm-search'] !== undefined);
    expect(await got('pm-search')).toEqual({ value: 'ada' });
    await listen('fb', 'pm-search');
    await field.press('Enter');
    expect(await got('pm-search')).toEqual({ value: 'ada' });
    await listen('fb', 'pm-clear');
    await page.locator('#fb .pm-filter-clear').click();
    expect(await got('pm-clear')).toBe(true);
    expect(await prop('fb', 'value')).toBe('');
    expect(await page.locator('#fb .pm-filter-clear').count()).toBe(0);
    expect(await page.evaluate(() => document.getElementById('fb')!.shadowRoot!.activeElement?.localName)).toBe('input');
    // Filters applied without a search: Clear all shows, and stays until the page says nothing is filtered.
    expect(await page.locator('#fb-end .pm-filter-clear').textContent()).toBe('Clear all');
    await page.evaluate(() => { document.getElementById('fb-end')!.addEventListener('pm-clear', (e) => { (e.target as HTMLElement & { active: number }).active = 0; }, { once: true }); });
    await page.locator('#fb-end .pm-filter-clear').click();
    expect(await page.locator('#fb-end .pm-filter-clear').count()).toBe(0);
  });

  test('bulk bar: shows above 0, announces the count, clears with its button or Escape', async () => {
    const bar = page.locator('#bb .pm-bulk-bar');
    const status = page.locator('#bb [role="status"]');
    expect(await bar.isVisible()).toBe(false);
    expect(await status.textContent()).toBe('');
    await page.evaluate(() => { (document.getElementById('bb') as HTMLElement & { count: number }).count = 1240; document.documentElement.lang = 'en-GB'; });
    await page.waitForFunction(() => document.getElementById('bb')!.shadowRoot!.querySelector('[role="status"]')!.textContent === '1,240 picked');
    expect(await bar.isVisible()).toBe(true);
    expect(await bar.getAttribute('role')).toBe('group');
    expect(await page.locator('#bb .pm-bulk-count').textContent()).toBe('1,240 picked');
    await listen('bb', 'pm-clear');
    await page.locator('#bb-act').focus();
    await page.keyboard.press('Escape');
    expect(await got('pm-clear')).toBe(true);
    expect(await prop('bb', 'count')).toBe(0);
    expect(await bar.isVisible()).toBe(false);
    // Cancelled: the bar stays.
    await page.evaluate(() => { const el = document.getElementById('bb') as HTMLElement & { count: number }; el.count = 2; el.addEventListener('pm-clear', (e) => e.preventDefault(), { once: true }); });
    await page.locator('#bb [part="clear"]').click();
    expect(await prop('bb', 'count')).toBe(2);
    await page.locator('#bb [part="clear"]').click();
    expect(await prop('bb', 'count')).toBe(0);
  });

  test('wizard: Next checks the step, Enter moves on, focus goes to the title, Finish checks all and submits', async () => {
    const shown = () => page.evaluate(() => [...document.querySelectorAll('#wz pm-wizard-step')].map((s) => !(s as HTMLElement).hidden));
    const inShadow = (sel: string) => page.locator(`#wz ${sel}`);
    expect(await shown()).toEqual([true, false, false]);
    expect(await inShadow('.pm-wizard-back').count()).toBe(0);
    expect(await inShadow('.pm-wizard-next').textContent()).toBe('Next');
    expect(await inShadow('.pm-wizard-count').textContent()).toBe('Step 1 of 3');
    await listen('wz', 'pm-invalid');
    // A Prismora field shows its own message: the browser's popup is not asked for on top of it.
    await page.evaluate(() => { Object.assign(document.getElementById('wz-name')!, { reportValidity: () => { (window as unknown as Record<string, unknown>).wzPopup = true; return false; } }); });
    await inShadow('.pm-wizard-next').click();
    expect(await got('pm-invalid')).toEqual({ index: 0 });
    expect(await page.evaluate(() => (window as unknown as Record<string, unknown>).wzPopup)).toBeUndefined();
    expect(await page.locator('#wz-name').evaluate((el) => (el as HTMLElement & { validationMessage: string }).validationMessage)).not.toBe('');
    expect(await shown()).toEqual([true, false, false]);
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('wz-name');
    expect(await page.evaluate(() => document.getElementById('wz')!.shadowRoot!.querySelector('pm-step')!.getAttribute('status'))).toBe('error');
    // Fixed fields clear the mark.
    await page.locator('#wz-name input').fill('Ada');
    await page.locator('#wz-code').fill('12');
    await page.waitForFunction(() => !document.getElementById('wz')!.shadowRoot!.querySelector('pm-step')!.hasAttribute('status'));
    await listen('wz', 'pm-change');
    await page.locator('#wz-code').press('Enter');
    expect(await got('pm-change')).toEqual({ index: 1, previous: 0 });
    expect(await shown()).toEqual([false, true, false]);
    expect(await page.evaluate(() => document.getElementById('wz')!.shadowRoot!.activeElement?.className)).toBe('pm-wizard-title');
    expect(await inShadow('.pm-wizard-title').textContent()).toBe('Profile');
    expect(await inShadow('.pm-wizard-count').textContent()).toBe('Step 2 of 3');
    await inShadow('.pm-wizard-back').click();
    expect(await shown()).toEqual([true, false, false]);
    await inShadow('.pm-wizard-next').click();
    await inShadow('.pm-wizard-next').click();
    expect(await shown()).toEqual([false, false, true]);
    expect(await inShadow('.pm-wizard-next').textContent()).toBe('Finish');
    // The indicator goes back to a completed step.
    await page.locator('#wz pm-step').nth(1).locator('.pm-step-hit').click();
    expect(await shown()).toEqual([false, true, false]);
    await inShadow('.pm-wizard-next').click();
    await page.evaluate(() => {
      const w = window as unknown as { wzSubmits: number };
      w.wzSubmits = 0;
      document.getElementById('wz-form')!.addEventListener('submit', (e) => { e.preventDefault(); w.wzSubmits += 1; });
    });
    await listen('wz', 'pm-finish');
    await inShadow('.pm-wizard-next').click();
    expect(await got('pm-finish')).toBe(true);
    expect(await page.evaluate(() => (window as unknown as { wzSubmits: number }).wzSubmits)).toBe(1);
    // Finish with an earlier step made invalid goes back to it.
    await page.locator('#wz-code').evaluate((el) => { (el as HTMLInputElement).value = 'x'; });
    await inShadow('.pm-wizard-next').click();
    expect(await shown()).toEqual([true, false, false]);
    await page.waitForFunction(() => document.activeElement?.id === 'wz-code');
    expect(await page.evaluate(() => (window as unknown as { wzSubmits: number }).wzSubmits)).toBe(1);
  });

  test('zoom: a picture that loads later stands where it would have stood, in a view with a height of its own', async () => {
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', '<div id="zm-late"><style>#zm-late pm-zoom { inline-size: 200px; } #zm-late pm-zoom::part(base) { block-size: 200px; }</style><pm-zoom label="Plan" min="0.5"><img alt="" style="display: block"></pm-zoom></div>');
    });
    const zoom = page.locator('#zm-late pm-zoom');
    await updated(zoom);
    await zoom.locator('img').evaluate((el) => { (el as HTMLImageElement).src = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="600"/>')}`; });
    await eventually(async () => expect(await zoom.evaluate((el) => {
      const view = el.shadowRoot!.querySelector('.pm-zoom')!;
      const [room, picture] = [view.getBoundingClientRect(), el.querySelector('img')!.getBoundingClientRect()];
      return [Math.round(room.height), Math.round(picture.height), Math.round(picture.top - room.top), Reflect.get(el, '_over')];
    })).toEqual([200, 600, 0, true]));
    await page.locator('#zm-late').evaluate((el) => { el.remove(); });
  });

  test('notification center: unread badge, grouped list, read on choose, mark all, keys, empty state', async () => {
    // Its items dated today as the list opens (the fixture may have loaded before midnight).
    await page.evaluate(() => { const w = window as unknown as { ncItems: () => unknown[] }; (document.getElementById('nc') as HTMLElement & { notifications: unknown[] }).notifications = w.ncItems(); });
    const trigger = page.locator('#nc [part="trigger"]');
    expect(await trigger.getAttribute('aria-label')).toBe('Notifications, 2 unread');
    // The bell is drawn (its paths are SVG elements, with a size).
    expect(await trigger.locator('svg path').first().evaluate((p) => (p as SVGPathElement).getBBox().width)).toBeGreaterThan(0);
    expect(await page.locator('#nc [part="badge"]').textContent()).toBe('2');
    await listen('nc', 'pm-open');
    await trigger.click();
    await page.waitForFunction(() => (window as unknown as Record<string, unknown>)['ev_pm-open'] === true);
    expect(await prop('nc', 'open')).toBe(true);
    expect(await page.locator('#nc .pm-notify').evaluate((el) => el.matches(':popover-open'))).toBe(true);
    expect(await page.locator('#nc .pm-notify-day').allTextContents()).toEqual(['Today', expect.any(String)]);
    // Newest first, and focus on the first one.
    expect(await page.locator('#nc .pm-notify-item-title').allTextContents()).toEqual(['Ada replied', 'Invoice paid', 'Old news']);
    expect(await page.evaluate(() => document.getElementById('nc')!.shadowRoot!.activeElement?.textContent)).toContain('Ada replied');
    await page.keyboard.press('ArrowDown');
    expect(await page.evaluate(() => document.getElementById('nc')!.shadowRoot!.activeElement?.textContent)).toContain('Invoice paid');
    await listen('nc', 'pm-select');
    await listen('nc', 'pm-read');
    await page.keyboard.press('Enter');
    expect(await got('pm-select')).toMatchObject({ id: 'b' });
    expect(await got('pm-read')).toEqual({ ids: ['b'] });
    expect(await page.locator('#nc [part="badge"]').textContent()).toBe('1');
    await listen('nc', 'pm-read');
    await page.locator('#nc header .pm-button').click();
    expect(await got('pm-read')).toEqual({ ids: ['a'] });
    expect(await page.locator('#nc [part="badge"]').count()).toBe(0);
    expect(await trigger.getAttribute('aria-label')).toBe('Notifications');
    expect(await page.locator('#nc header .pm-button').isDisabled()).toBe(true);
    await listen('nc', 'pm-close');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => (window as unknown as Record<string, unknown>)['ev_pm-close'] === true);
    expect(await prop('nc', 'open')).toBe(false);
    expect(await page.evaluate(() => document.getElementById('nc')!.shadowRoot!.activeElement?.getAttribute('part'))).toBe('trigger');
    await page.evaluate(() => { const el = document.getElementById('nc') as HTMLElement & { notifications: unknown[]; open: boolean }; el.notifications = []; el.open = true; });
    expect(await page.locator('#nc .pm-empty-state-title').textContent()).toBe('You are all caught up');
    await page.evaluate(() => { (document.getElementById('nc') as HTMLElement & { open: boolean }).open = false; });
    expect(await page.locator('#nc .pm-notify').evaluate((el) => el.matches(':popover-open'))).toBe(false);
  });

  test('composer mentions: @ opens the people in its transition, keys choose, the name is written in, pm-send reports the ids', async () => {
    const area = page.locator('#comp-m textarea');
    const popup = page.locator('#comp-m [part="mentions"]');
    const options = () => page.locator('#comp-m [role="option"]').allTextContents();
    expect(await area.getAttribute('aria-autocomplete')).toBe('list');
    await page.evaluate(() => document.getElementById('comp-m')!.setAttribute('transition', 'fade'));
    await area.click();
    await page.keyboard.type('Thanks @');
    await page.waitForFunction(() => document.getElementById('comp-m')!.shadowRoot!.querySelector('[part="mentions"]')!.matches(':popover-open'));
    expect(await popup.getAttribute('data-transition')).toBe('fade');
    expect((await options()).map((t) => t.trim())).toEqual(['Ada LovelaceEngineering', 'Grace Hopper', 'Alan Turing']);
    expect(await area.getAttribute('aria-activedescendant')).toMatch(/-0$/);
    await page.keyboard.type('a');
    // "a": names that start with it first.
    expect((await options()).map((t) => t.trim())).toEqual(['Ada LovelaceEngineering', 'Alan Turing', 'Grace Hopper']);
    await page.keyboard.press('ArrowDown');
    expect(await area.getAttribute('aria-activedescendant')).toMatch(/-1$/);
    await listen('comp-m', 'pm-mention');
    await page.keyboard.press('Enter');
    expect(await got('pm-mention')).toEqual({ id: 'u3', label: 'Alan Turing' });
    expect(await prop('comp-m', 'value')).toBe('Thanks @Alan Turing ');
    expect(await popup.evaluate((el) => el.matches(':popover-open'))).toBe(false);
    // Escape closes the list and keeps the text; the pointer chooses too.
    await page.keyboard.type('and @gr');
    await page.waitForFunction(() => document.getElementById('comp-m')!.shadowRoot!.querySelector('[part="mentions"]')!.matches(':popover-open'));
    await page.keyboard.press('Escape');
    expect(await popup.evaluate((el) => el.matches(':popover-open'))).toBe(false);
    expect(await prop('comp-m', 'value')).toBe('Thanks @Alan Turing and @gr');
    await page.keyboard.type('a');
    await page.locator('#comp-m [role="option"]').first().click();
    expect(await prop('comp-m', 'value')).toBe('Thanks @Alan Turing and @Grace Hopper ');
    // An email address is not a mention.
    await page.keyboard.type('mail ada@x');
    expect(await popup.evaluate((el) => el.matches(':popover-open'))).toBe(false);
    await listen('comp-m', 'pm-send');
    await page.keyboard.press('Enter');
    expect(await got('pm-send')).toEqual({ value: 'Thanks @Alan Turing and @Grace Hopper mail ada@x', mentions: ['u3', 'u2'] });
    expect(await prop('comp-m', 'value')).toBe('');
  });

  test('file upload crop: a pending decode cannot open a modal after removal and reattachment', async () => {
    expect(await page.evaluate(async () => {
      const upload = document.createElement('pm-file-upload');
      upload.setAttribute('crop', '1');
      document.body.append(upload);
      const decode = HTMLImageElement.prototype.decode;
      try {
        await upload.updateComplete;
        const picture = await new Promise<Blob | null>((resolve) => document.createElement('canvas').toBlob(resolve));
        if (!picture) throw new Error('Could not draw the test picture');
        // Wait for the actual decode so the object URL stays valid while the browser reads the picture.
        let pending: Promise<void> | undefined;
        HTMLImageElement.prototype.decode = function () {
          pending = decode.call(this);
          return pending;
        };
        upload.addFiles([new File([picture], 'photo.png', { type: 'image/png' })]);
        if (!pending) throw new Error('The crop did not start');
        upload.remove();
        document.body.append(upload);
        await pending;
        await upload.updateComplete;
        return !!upload.shadowRoot?.querySelector('dialog[open]');
      } finally {
        HTMLImageElement.prototype.decode = decode;
        upload.remove();
      }
    })).toBe(false);
  });

  test('file upload crop: a picture opens in the crop dialog in its transition, keys and zoom move it, Apply adds the cropped picture', async () => {
    // A 400×200 picture: left half red, right half blue.
    const add = () => page.evaluate(async () => {
      const c = Object.assign(document.createElement('canvas'), { width: 400, height: 200 });
      const g = c.getContext('2d')!;
      g.fillStyle = '#f00'; g.fillRect(0, 0, 200, 200); g.fillStyle = '#00f'; g.fillRect(200, 0, 200, 200);
      const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'));
      (document.getElementById('fu-crop') as HTMLElement & { addFiles(f: File[]): File[] }).addFiles([new File([blob], 'photo.png', { type: 'image/png' })]);
    });
    const dialog = page.locator('#fu-crop .pm-crop');
    const view = () => page.locator('#fu-crop .pm-crop-img').evaluate((el) => (el as HTMLElement).style.transform);
    await page.evaluate(() => document.getElementById('fu-crop')!.setAttribute('transition', 'slide-up'));
    await add();
    await page.waitForFunction(() => document.getElementById('fu-crop')!.shadowRoot!.querySelector<HTMLDialogElement>('.pm-crop')!.open);
    expect(await dialog.getAttribute('data-transition')).toBe('slide-up');
    // Not added until it is cropped; the square frame and the focus are on the picture.
    expect(await prop<File[]>('fu-crop', 'files')).toEqual([]);
    const frame = await page.locator('#fu-crop .pm-crop-frame').boundingBox();
    expect(Math.round(frame!.width)).toBe(Math.round(frame!.height));
    expect(await page.evaluate(() => document.getElementById('fu-crop')!.shadowRoot!.activeElement?.className)).toBe('pm-crop-frame');
    const start = await view();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');
    expect(await view()).not.toBe(start);
    // The left edge of the picture is as far as it goes: more Left changes nothing.
    for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowLeft');
    // Firefox writes a move with nothing down as `translate(0px)`.
    expect(await view()).toMatch(/translate\(0px(?:, 0px)?\)/);
    await page.keyboard.press('+');
    expect(Number(await page.locator('#fu-crop .pm-crop-zoom input').inputValue())).toBeGreaterThan(0);
    await page.keyboard.press('0');
    await page.keyboard.press('Shift+ArrowLeft');
    for (let i = 0; i < 6; i++) await page.keyboard.press('Shift+ArrowLeft');
    await listen('fu-crop', 'pm-crop');
    await page.locator('#fu-crop .pm-crop footer .pm-button').nth(1).click();
    await page.waitForFunction(() => (window as unknown as Record<string, unknown>)['ev_pm-crop'] !== undefined);
    expect(await dialog.evaluate((el) => (el as HTMLDialogElement).open)).toBe(false);
    // The cropped picture: square, the left (red) half of the original, at its own resolution.
    const out = await page.evaluate(async () => {
      const f = (document.getElementById('fu-crop') as HTMLElement & { files: File[] }).files[0]!;
      const bmp = await createImageBitmap(f);
      const c = Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height });
      const g = c.getContext('2d')!;
      g.drawImage(bmp, 0, 0);
      return { name: f.name, type: f.type, w: bmp.width, h: bmp.height, centre: [...g.getImageData(100, 100, 1, 1).data] };
    });
    expect(out).toEqual({ name: 'photo.png', type: 'image/png', w: 200, h: 200, centre: [255, 0, 0, 255] });
    // Cancel (Escape) leaves a picture out; the list offers to crop one again.
    await add();
    await page.waitForFunction(() => document.getElementById('fu-crop')!.shadowRoot!.querySelector<HTMLDialogElement>('.pm-crop')!.open);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('fu-crop')!.shadowRoot!.querySelector<HTMLDialogElement>('.pm-crop')!.open);
    expect((await prop<File[]>('fu-crop', 'files')).length).toBe(1);
    expect(await page.locator('#fu-crop .pm-file-crop').getAttribute('aria-label')).toBe('Crop photo.png');
    await page.locator('#fu-crop .pm-file-crop').click();
    await page.waitForFunction(() => document.getElementById('fu-crop')!.shadowRoot!.querySelector<HTMLDialogElement>('.pm-crop')!.open);
    await page.keyboard.press('Escape');
  });

  test('no console or page errors', () => {
    expect(errors).toEqual([]);
  });
});

test('scroll fade lengths and command search fields register cleanly in Chrome', async () => {
  if (BROWSER !== 'chromium') return;
  const probe = await browser.newPage();
  const session = await probe.context().newCDPSession(probe);
  const issues: string[] = [];
  session.on('Audits.issueAdded', ({ issue }) => {
    const details = JSON.stringify(issue.details);
    if (/propertyRuleIssueDetails|FormEmptyIdAndNameAttributesForInputError/.test(details)) issues.push(details);
  });
  try {
    await session.send('Audits.enable');
    await probe.route('**/check-controls', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="en">
      <link rel="stylesheet" href="/packages/elements/css/dist/components/scroll-area.css">
      <script type="module" src="/packages/elements/dist/prismora.standalone.js"></script>
      <pm-command shortcut=""></pm-command>
      <pm-scroll-area orientation="horizontal"><div style="width:1800px">Content</div></pm-scroll-area>
      <div class="pm-scroll-area" data-fade style="height:100px"><div style="height:900px"></div></div></html>` }));
    await probe.goto(`http://localhost:${server.port}/check-controls`);
    const field = probe.locator('pm-command input');
    await field.waitFor({ state: 'attached' });
    expect(await field.getAttribute('name')).toBe('search');
    expect(await field.getAttribute('aria-label')).toBeTruthy();
    for (const reducedMotion of ['no-preference', 'reduce'] as const) {
      await probe.emulateMedia({ reducedMotion });
      for (const dir of ['ltr', 'rtl']) for (const size of [16, 32]) {
        const result = await probe.evaluate(async ({ dir, size }) => {
          const pane = document.querySelector<HTMLElement>('body > .pm-scroll-area');
          if (!pane) throw new Error('Missing fade container');
          document.documentElement.dir = dir;
          document.documentElement.style.fontSize = `${size}px`;
          const stops = [];
          const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
          for (const top of [0, 400, 800]) {
            pane.scrollTop = top;
            await frame();
            await frame();
            const style = getComputedStyle(pane);
            stops.push(['--_top', '--_bottom'].map((key) => Number.parseFloat(style.getPropertyValue(key))));
          }
          return stops;
        }, { dir, size });
        expect(result).toEqual([[0, 1.5 * size], [1.5 * size, 1.5 * size], [1.5 * size, 0]]);
      }
    }
    expect(issues).toEqual([]);
  } finally {
    await probe.close();
  }
});

test('minimal base and a generated theme give controls the same tokens and geometry as foundation-core', async () => {
  const probe = await browser.newPage();
  try {
    const theme = buildThemeCss({ seed: '#00685f' });
    const bundle = await Bun.build({ entrypoints: [join(import.meta.dir, 'fixtures/minimal-theme.ts')], target: 'browser' });
    if (!bundle.success || !bundle.outputs[0]) throw new Error(bundle.logs.map(String).join('\n'));
    const script = await bundle.outputs[0].text();
    await probe.route('**/minimal.js', (route) => route.fulfill({ contentType: 'application/javascript', body: script }));
    await probe.route('**/custom-theme/*', (route) => {
      const file = new URL(route.request().url()).pathname.split('/').pop();
      return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="en">
        <link rel="stylesheet" href="/packages/elements/css/dist/${file}.css">
        <style>${theme}</style>
        <script type="module" src="/minimal.js"></script>
        <pm-button>Continue</pm-button><pm-icon name="mark" label="Saved"></pm-icon>
        <pm-drawer heading="Options">Contents</pm-drawer><span class="pm-visually-hidden">Instructions</span>
        <section class="pm-stack"></section></html>` });
    });
    async function sample(file: string) {
      await probe.goto(`http://localhost:${server.port}/custom-theme/${file}`);
      const button = probe.locator('pm-button button');
      await button.waitFor();
      const result = await button.evaluate((el) => {
        const style = getComputedStyle(el);
        return [style.getPropertyValue('--pm-color-accent-solid').trim(), style.backgroundColor, style.color,
          style.borderRadius, style.fontSize, style.height, style.width];
      });
      expect(result[0]).toBeTruthy();
      await probe.locator('pm-icon svg path').first().waitFor({ state: 'attached' });
      expect(await probe.evaluate(() => !!customElements.get('pm-command'))).toBe(false);
      await probe.locator('pm-drawer').evaluate((el) => el.setAttribute('open', ''));
      const dialog = probe.locator('pm-drawer dialog');
      await dialog.waitFor({ state: 'visible' });
      result.push(...await dialog.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).borderRadius]));
      await probe.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      expect(await probe.locator('.pm-visually-hidden').evaluate((el) => el.getBoundingClientRect().width)).toBe(1);
      expect(await probe.locator('section').evaluate((el) => getComputedStyle(el).display)).toBe(file === 'base' ? 'block' : 'flex');
      return result;
    }
    for (const colorScheme of ['light', 'dark'] as const) {
      await probe.emulateMedia({ colorScheme });
      expect(await sample('base')).toEqual(await sample('foundation-core'));
    }
  } finally {
    await probe.close();
  }
});
