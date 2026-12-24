/**
 * A page that takes no HTML in a string (Trusted Types): every demo draws and opens there, and toasts, tabs and the
 * text editors work, with the two policies the guide names. A page that does not name the editors' is told so.
 */
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser, BrowserContext, Page } from 'playwright-core';
import { CATALOG } from '@prismora/elements/catalog';
import type { PmFileUpload } from '@prismora/elements/file-upload';
import type { PmToaster } from '@prismora/elements/toaster';
import { elementsDefined, eventually, launch, serve, updated } from './serve';

declare const refused: string[];

setDefaultTimeout(60_000);
let browser: Browser;
let context: BrowserContext;
let server: ReturnType<typeof serve>;

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
  context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

/** A page with these policies and this content, and what it says in the console. */
async function open(policies: string, body: string): Promise<{ page: Page; said: string[] }> {
  const page = await context.newPage();
  const said: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') said.push(message.text()); });
  const url = `http://localhost:${server.port}/trusted-types.html`;
  await page.route(url, (route) => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: `<!doctype html><html lang="en-GB"><head><title>Trusted Types</title>
      <meta http-equiv="Content-Security-Policy" content="require-trusted-types-for 'script'; trusted-types ${policies}">
      <script>const refused = []; document.addEventListener('securitypolicyviolation', (e) => refused.push(e.effectiveDirective + ' ' + e.sample));</script>
      <link rel="stylesheet" href="/packages/elements/css/dist/prismora.css">
      <script type="module" src="/packages/elements/dist/prismora.standalone.js"></script></head><body>${body}</body></html>`,
  }));
  await page.goto(url);
  await elementsDefined(page);
  await updated(page);
  return { page, said };
}
const refusals = (page: Page) => page.evaluate(() => refused);

/** Text pasted with its formatting. A made-up ClipboardEvent carries nothing in Firefox, so the event is given its data. */
const paste = (page: Page, area: string, html: string) => page.locator(area).evaluate((el, html) => {
  const clipboardData = { getData: (type: string) => (type === 'text/html' ? html : ''), files: [] };
  el.dispatchEvent(Object.defineProperty(new Event('paste', { bubbles: true, cancelable: true }), 'clipboardData', { value: clipboardData }));
}, html);

test('the page refuses a string, and every demo draws and opens without one', async () => {
  const { page } = await open('lit-html prismora', CATALOG.map(({ demo }) => `<section>${demo}</section>`).join(''));
  expect(await refusals(page)).toEqual([]);
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('*')) if ('open' in el && 'show' in el && typeof el.show === 'function') el.show();
  });
  await updated(page);
  expect(await refusals(page)).toEqual([]);
  // The page does check: a string of its own is refused.
  await page.evaluate(() => { try { document.createElement('p').innerHTML = '<b>Text</b>'; } catch { /* refused */ } });
  await eventually(async () => expect(await refusals(page)).toHaveLength(1));
  await page.close();
});

test('a toast and a closable tab have their icons', async () => {
  const { page } = await open('lit-html', '<pm-toaster></pm-toaster><pm-tabs label="Files"><pm-tab closable count="3">One</pm-tab><pm-tab>Two</pm-tab><pm-tab-panel>First</pm-tab-panel><pm-tab-panel>Second</pm-tab-panel></pm-tabs>');
  const toasts = await page.locator('pm-toaster').evaluate((toaster: PmToaster) => {
    for (const tone of ['accent', 'success', 'warning', 'danger', 'info', 'neutral'] as const) toaster.show({ title: tone, tone, duration: 0 });
    toaster.show({ title: 'loading', loading: true, duration: 0 });
    return [...document.querySelectorAll('.pm-toast')].map((el) => [
      el.querySelector('.pm-toast-title')?.textContent, el.querySelector('.pm-toast-icon')?.firstElementChild?.childElementCount, el.querySelectorAll('.pm-toast-close path').length,
    ]);
  });
  // A drawing is one path; a spinner is an empty box.
  expect(toasts).toEqual([['accent', 1, 1], ['success', 1, 1], ['warning', 1, 1], ['danger', 1, 1], ['info', 1, 1], ['neutral', 1, 1], ['loading', 0, 1]]);
  expect(await page.locator('pm-tab-panel').evaluateAll((panels) => panels.map((el) => el.hasAttribute('hidden')))).toEqual([false, true]);
  await page.locator('pm-tab .pm-tab-close').click();
  await eventually(async () => expect(await page.locator('pm-tab').allTextContents()).toEqual(['Two']));
  expect(await refusals(page)).toEqual([]);
  await page.close();
});

test('an icon made as an element is what its markup says', async () => {
  const built = await Bun.build({ entrypoints: [join(import.meta.dir, '../packages/icons/src/index.ts')], target: 'browser' });
  const code = await built.outputs[0]?.text();
  // `default` is the page's own policy, for the last drawing only.
  const { page } = await open('lit-html default', '');
  await page.route('**/icons.js', (route) => route.fulfill({ contentType: 'text/javascript', body: code ?? '' }));
  const drawn = await page.evaluate(async () => {
    const icons = await import('/icons.js' as string) as typeof import('../packages/icons/src/index');
    const { icon, iconElement, trash } = icons;
    const set = Object.values(icons).filter((data) => typeof data === 'object');
    const written = (markup: string) => markup.replace(/<(\w+)([^>]*?)\s*\/>/g, '<$1$2></$1>');
    const options = { size: 20, class: 'mine', strokeWidth: 1.5 };
    const wrong = set.filter((data) => iconElement(data, options).outerHTML !== written(icon(data, options))).map(({ name }) => name);
    const refusedSoFar = refused.length;
    const label = iconElement(trash, { label: 'Delete "a" & <b>' }).getAttribute('aria-label');
    Reflect.get(window, 'trustedTypes').createPolicy('default', { createHTML: (text: string) => text });
    const own = iconElement({ name: 'own', body: '<g opacity=".5"><path d="M4 4h16"/></g><title>Own</title>' });
    return { icons: set.length > 1000, wrong, refusedSoFar, label, own: [...own.children].map((el) => [el.localName, el.childElementCount, el.textContent]) };
  });
  expect(drawn).toEqual({ icons: true, wrong: [], refusedSoFar: 0, label: 'Delete "a" & <b>', own: [['g', 1, ''], ['title', 0, 'Own']] });
  await page.close();
});

test('the text editors show, take and send their text', async () => {
  const { page, said } = await open('lit-html prismora', `<form>
    <pm-editor name="note" label="Note" value="<p>Hello <strong>you</strong></p>"></pm-editor>
    <pm-block-editor name="article" label="Article" value="<h2>Title</h2><p>Text</p>"></pm-block-editor></form>`);
  const sent = () => page.evaluate(() => Object.fromEntries(new FormData(document.forms[0]).entries()));
  expect(await sent()).toEqual({ note: '<p>Hello <strong>you</strong></p>', article: '<h2>Title</h2><p>Text</p>' });
  await page.locator('pm-editor .pm-editor-area').click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type(' too');
  await paste(page, 'pm-editor .pm-editor-area', '<i onclick="alert(1)">, pasted</i>');
  expect((await sent())['note']).toMatch(/you.* too.*<(i|em)>, pasted<\/\1>/);
  const doc = page.locator('pm-block-editor .pm-be-doc');
  await doc.locator('p').last().click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type(' more');
  await page.keyboard.press('Enter');
  await page.keyboard.type('/table');
  await page.locator('.pm-be-menu [role="option"], .pm-be-menu [role^="menuitem"]').first().waitFor();
  await page.keyboard.press('Enter');
  await eventually(async () => expect(await doc.locator('table').evaluate((el: HTMLTableElement) => [...el.rows].map((row) => [...row.cells].map((cell) => cell.localName)))).toEqual([['th', 'th', 'th'], ['td', 'td', 'td'], ['td', 'td', 'td']]));
  await page.keyboard.press('ControlOrMeta+z');
  await eventually(async () => expect(await doc.locator('table').count()).toBe(0));
  await doc.locator('p').last().click();
  await paste(page, 'pm-block-editor .pm-be-doc', '<h3 onclick="alert(1)">Pasted</h3>');
  const article = (await sent())['article'];
  expect(article).toContain('<p>Text more</p>');
  expect(article).toContain('<h3>Pasted</h3>');
  await page.evaluate(() => document.forms[0]?.reset());
  expect(await sent()).toEqual({ note: '<p>Hello <strong>you</strong></p>', article: '<h2>Title</h2><p>Text</p>' });
  expect(await refusals(page)).toEqual([]);
  expect(said).toEqual([]);
  await page.close();
});

test('an editor on a page that does not name its policy says which line to add, once', async () => {
  const { page, said } = await open('lit-html', '<pm-editor label="Note"></pm-editor><pm-editor label="More"></pm-editor><pm-button>Save</pm-button>');
  await eventually(() => expect(said.filter((text) => text.includes('trusted-types lit-html prismora'))).toHaveLength(1));
  expect(await page.locator('pm-button').evaluate((el) => !!el.shadowRoot?.querySelector('button'))).toBe(true);
  await page.close();
});

/** The policy that the guide prints for a page with a script tag. */
const PRINTED = /code=\{`(default-src[^`]+)`\}/.exec(readFileSync(join(import.meta.dir, '../apps/site/src/routes/docs/cdn/+page.tsx'), 'utf8'))?.[1]?.replace(/\s+/g, ' ') ?? '';
/** A page that is sent with a policy, and what it refuses. */
async function under(policy: string, body: string): Promise<Page> {
  const page = await context.newPage();
  await page.addInitScript(() => {
    const refused: string[] = [];
    Object.assign(window, { refused });
    document.addEventListener('securitypolicyviolation', (e) => refused.push(`${e.effectiveDirective} ${e.blockedURI}`));
  });
  await page.route(/^https:\/\/(www\.youtube-nocookie\.com|player\.vimeo\.com)\//, (route) => route.fulfill({ contentType: 'text/html', body: '<title>Player</title><p>Film</p>' }));
  const url = `http://localhost:${server.port}/policy.html`;
  await page.route(url, (route) => route.fulfill({
    contentType: 'text/html; charset=utf-8', headers: { 'content-security-policy': policy },
    body: '<!doctype html><html lang="en-GB"><head><title>Policy</title><link rel="stylesheet" href="/packages/elements/css/dist/prismora.css"><script type="module" src="/packages/elements/dist/prismora.standalone.js"></script></head><body></body></html>',
  }));
  await page.goto(url);
  await page.evaluate((body) => { document.body.innerHTML = body; }, body);
  await elementsDefined(page);
  await updated(page);
  return page;
}
/** Choose a picture of two colours, or a file that only says that it is one. */
const choose = (page: Page, whole: boolean) => page.locator('pm-file-upload').evaluate(async (upload: PmFileUpload, whole) => {
  const canvas = document.createElement('canvas');
  const picture = whole ? await new Promise<Blob | null>((drawn) => canvas.toBlob(drawn)) : new Blob(['no picture']);
  upload.addFiles([new File(picture ? [picture] : [], 'face.png', { type: 'image/png' })]);
}, whole);

test('the policy that the guide prints lets every demo draw, a chosen picture be cropped and shown, and a video play', async () => {
  const page = await under(PRINTED, CATALOG.map(({ demo }) => `<section>${demo}</section>`).join(''));
  expect(await page.evaluate(() => refused)).toEqual([]);
  await page.evaluate(() => { document.body.innerHTML = '<pm-file-upload label="Photo" crop="1"></pm-file-upload><pm-block-editor label="Page" value=\'<figure data-embed><iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" title="Film"></iframe></figure>\'></pm-block-editor>'; });
  await choose(page, true);
  await page.getByRole('button', { name: 'Apply' }).click();
  await eventually(async () => expect(await page.locator('pm-file-upload img.pm-file-thumb').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0));
  await page.frameLocator('pm-block-editor iframe').getByText('Film').waitFor();
  expect(await page.evaluate(() => refused)).toEqual([]);
  await page.close();
});

test.each([
  ['a file that is no picture', PRINTED, false],
  ['a policy that does not let the page open it', PRINTED.replace(' blob:', ''), true],
])('a picture that the crop step cannot open is refused with a message, not added uncropped: %s', async (_why, policy, whole) => {
  const page = await under(policy, '<pm-file-upload label="Photo" crop="1"></pm-file-upload>');
  await page.locator('pm-file-upload').evaluate((upload: PmFileUpload) => {
    const heard: string[] = [];
    Object.assign(window, { heard });
    upload.addEventListener('pm-change', () => heard.push('pm-change'));
    upload.addEventListener('pm-reject', (e) => heard.push(`pm-reject ${e.detail.file.name} ${e.detail.reason}`));
  });
  await choose(page, whole);
  await page.getByText('face.png: this picture cannot be opened').waitFor();
  expect(await page.evaluate(() => (window as unknown as { heard: string[] }).heard)).toEqual(['pm-reject face.png unreadable']);
  expect(await page.locator('pm-file-upload').evaluate((upload: PmFileUpload) => upload.files.length)).toBe(0);
  await page.close();
});
