/**
 * What everybody can read, measured from painted pixels (contrast.ts): text 4.5:1, the edges of controls and the focus
 * ring 3:1, on each surface and in both modes. The demo of every component, in parts that each take less than a minute;
 * and what an app puts on a ground in a colour: links, muted text, code, buttons and the ring.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, BrowserContext, Page } from 'playwright-core';
import { CATALOG } from '../packages/elements/src/catalog';
import { ROLES } from '../packages/elements/src/color';
import { buildThemeCss } from '../packages/elements/src/theme/build';
import { type Weak, contrastKit, measure } from './contrast';
import { elementsDefined, launch, serve, updated } from './serve';

setDefaultTimeout(60_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
let context: BrowserContext;

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
  context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  await context.addInitScript(contrastKit);
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

const SURFACES = ['flat', 'outline', 'gradient', 'glass', 'neumorphic'] as const;
const CSS = '/packages/elements/css/dist';

/** A page with every element and the whole stylesheet, and a theme of the app's own after it. */
async function open(theme = ''): Promise<Page> {
  const page = await context.newPage();
  await page.route('**/contrast.html', (route) => route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Contrast</title><link rel="icon" href="data:,">
    <link rel="stylesheet" href="${CSS}/prismora.css"><link rel="stylesheet" href="${CSS}/utilities.css"><style>${theme}</style><script type="module" src="/packages/elements/dist/prismora.standalone.js"></script>
    <style>body { margin: 0; padding: 2rem; min-block-size: 100vh; box-sizing: border-box; } main { max-inline-size: 72rem; }</style></head><body><main></main></body></html>` }));
  await start(page);
  return page;
}
/** The page as it is at first: nothing drawn or left behind by what was measured before. */
async function start(page: Page): Promise<void> {
  await page.goto(`http://localhost:${server.port}/contrast.html`);
  await page.waitForFunction(() => !!customElements.get('pm-button'));
  await elementsDefined(page);
}

/** Draws `html`, and measures it on each surface in both modes. What is too weak comes back as a line each. */
async function weakIn(page: Page, html: string, { surfaces = SURFACES, more = false }: { surfaces?: readonly string[]; more?: boolean } = {}): Promise<string[]> {
  await page.evaluate((html) => {
    const main = document.querySelector('main');
    if (main) main.innerHTML = html;
    for (const el of document.querySelectorAll<HTMLElement>('main [popover]')) el.showPopover();
  }, html);
  await updated(page);
  const lines: string[] = [];
  let compared = 0;
  const line = (at: string, { kind, where, words, ratio, needs, color, under }: Weak) => `${at}: ${kind} ${ratio} of ${needs}, ${color} on ${under}: ${where} "${words}"`;
  for (const surface of surfaces) for (const mode of ['light', 'dark']) {
    await page.evaluate(([surface, mode]) => Object.assign(document.documentElement.dataset, { surface, mode }), [surface, mode]);
    await updated(page);
    const { count, weak } = await measure(page, more);
    compared += count.text + count.edge + count.ring;
    lines.push(...weak.map((w) => line(`${surface} ${mode}`, w)));
  }
  // A page that draws nothing has nothing weak.
  return compared ? lines : ['nothing to compare'];
}

/** Text as an app writes it, and as it comes out of a CMS. */
const TEXT = `Card refused. <a href="#a">Use another</a> <span class="pm-muted">or wait</span> <code>E42</code> <strong>now</strong> <span class="pm-caption">since noon</span>`;
const PROSE = `<div class="pm-prose" data-size="sm"><p>Card <a href="#b">refused</a>, <code>E42</code>, <mark>today</mark> and <strong>now</strong></p><blockquote>Said the bank</blockquote><ul><li>One</li></ul><pre>retry</pre></div>`;
/** With a space between them, as in a line of text. Side by side, the text of a link would stand in the shade of a raised neighbour. */
const buttons = (slot = '') => ['ghost', 'link', 'outline', 'soft'].map((variant) => `<pm-button ${slot} size="sm" variant="${variant}">${variant}</pm-button>`).join(' ');
const inTones = (html: (tone: string) => string) => `<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem">${ROLES.map(html).join('')}</div>`;

describe('the demo of every component, on each surface, in light and dark', () => {
  // Drawn without a word, an edge or a control: their colours are pairs of the unit test (packages/elements/test/css/colours.test.ts).
  const only = new Set(['pm-icon', 'pm-skeleton', 'pm-sparkline', 'pm-spinner']);
  const demos = CATALOG.filter((c) => !c.childOf && !only.has(c.tag));
  const parts = 10;
  for (let part = 0; part < parts; part++) {
    const mine = demos.filter((_, i) => i % parts === part);
    test(`part ${part + 1} of ${parts}: ${mine.slice(0, 3).map((c) => c.tag).join(', ')} and ${mine.length - 3} more`, async () => {
      const page = await open();
      const weak: string[] = [];
      for (const { tag, demo } of mine) {
        await start(page);
        for (const line of await weakIn(page, demo)) weak.push(`${tag}, ${line}`);
      }
      expect(weak).toEqual([]);
      await page.close();
    });
  }
});

describe('what an app puts on a ground in a colour', () => {
  for (const variant of ['solid', 'soft', 'outline']) {
    test(`an alert, ${variant}: links, muted text, code, buttons, a spinner and the ring, in every tone`, async () => {
      const page = await open();
      expect(await weakIn(page, inTones((tone) => `<pm-alert tone="${tone}" variant="${variant}" heading="Payment" dismissible>${TEXT} <pm-spinner size="sm"></pm-spinner>${buttons('slot="actions"')}</pm-alert>`))).toEqual([]);
      expect(await weakIn(page, inTones((tone) => `<div class="pm-alert" data-tone="${tone}" data-variant="${variant}"><div class="pm-alert-body">${PROSE}</div></div>`))).toEqual([]);
      await page.close();
    });
  }
  test('a banner, a message of one\'s own and a coloured background', async () => {
    const page = await open();
    for (const variant of ['solid', 'soft']) expect(await weakIn(page, inTones((tone) => `<pm-banner tone="${tone}" variant="${variant}" dismissible>${TEXT}${buttons('slot="actions"')}</pm-banner>`))).toEqual([]);
    expect(await weakIn(page, inTones((tone) => `<pm-chat-message from="me" tone="${tone}">${TEXT}${buttons()}${tone === 'accent' ? PROSE : ''}</pm-chat-message>`))).toEqual([]);
    expect(await weakIn(page, `<pm-chat-message from="user">${TEXT}${PROSE}</pm-chat-message><pm-chat-message from="me" variant="plain">${TEXT}${buttons()}${PROSE}</pm-chat-message>`)).toEqual([]);
    const grounds = ['accent', 'success', 'warning', 'danger', 'info'].flatMap((tone) => [`pm-bg-${tone}-solid`, `pm-bg-${tone}`]);
    expect(await weakIn(page, `<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem">${[...grounds, 'pm-bg-inverse'].map((ground) => `<section class="${ground} pm-p-3">${TEXT}${ground.endsWith('solid') || ground.endsWith('inverse') ? buttons() : ''}</section>`).join('')}</div>`)).toEqual([]);
    expect(await weakIn(page, `<div class="pm-tooltip" popover="manual" style="position: static">${TEXT}</div>`)).toEqual([]);
    await page.close();
  });

  test('what opens over the page, a card and code take the page\'s colours back, and a ring of the app\'s own stays', async () => {
    const page = await open();
    const link = '<a href="#x">link</a>';
    const nested = (id: string, attrs: string) => `<pm-alert tone="danger" ${attrs}>${link}<div id="${id}"><div class="pm-card">${link}<button>x</button></div><pm-card>${link}<button>x</button></pm-card><dialog open style="position: static">${link}<button>x</button></dialog><div popover="manual">${link}<button>x</button></div><div class="pm-code">${link}<button>x</button></div></div></pm-alert>`;
    await page.evaluate((html) => { document.body.innerHTML = html; for (const el of document.querySelectorAll<HTMLElement>('[popover]')) el.showPopover(); },
      `<main>${link}<button>x</button>${nested('solid', 'variant="solid"')}${nested('soft', '')}<section id="own" style="--pm-ring: 3px dotted red"><div class="pm-card"><button>x</button></div><dialog open style="position: static"><button>x</button></dialog></section></main>`);
    await updated(page);
    const drawn = await page.evaluate(() => {
      const colour = (el: Element) => getComputedStyle(el).color;
      const ring = (el: HTMLElement) => { const how: FocusOptions & { focusVisible: boolean } = { focusVisible: true }; el.focus(how); const { outlineColor, outlineStyle, outlineWidth } = getComputedStyle(el); return [outlineColor, outlineStyle, outlineWidth].join(' '); };
      const all = <T,>(box: string, what: 'a' | 'button', read: (el: HTMLElement) => T) => [...document.querySelectorAll<HTMLElement>(`${box} ${what}`)].map(read);
      return {
        page: [all('main >', 'a', colour)[0], all('main >', 'button', ring)[0]], solid: all('pm-alert[variant=solid] >', 'a', colour), title: colour(document.querySelector('pm-alert') ?? document.body),
        nested: { links: [...all('#solid', 'a', colour), ...all('#soft', 'a', colour)], rings: [...all('#solid', 'button', ring), ...all('#soft', 'button', ring)] }, own: all('#own', 'button', ring),
      };
    });
    const [accent, ring] = drawn.page;
    expect(drawn.solid[0]).not.toBe(accent);
    expect(drawn.nested).toEqual({ links: Array(10).fill(accent), rings: Array(10).fill(ring) });
    expect(drawn.own).toEqual(['rgb(255, 0, 0) dotted 3px', 'rgb(255, 0, 0) dotted 3px']);
    await page.close();
  });
});

test('selected text: a solid ground turns its two colours round, everywhere else the text keeps its own', async () => {
  const page = await open();
  const text = '<b>Card refused</b>';
  await page.evaluate((html) => { document.body.innerHTML = html; for (const el of document.querySelectorAll<HTMLElement>('[popover]')) el.showPopover(); }, `
    ${ROLES.map((tone) => `<pm-alert class="solid" variant="solid" tone="${tone}">${text}</pm-alert>`).join('')}${['accent', 'success', 'warning', 'danger', 'info'].map((tone) => `<section class="solid pm-bg-${tone}-solid">${text}</section>`).join('')}
    <pm-banner class="solid" variant="solid">${text}</pm-banner><pm-chat-message class="solid" from="me">${text}</pm-chat-message>
    <section class="solid pm-bg-inverse">${text}</section><div class="solid pm-tooltip" popover="manual">${text}</div>
    <div class="page">${text}</div><p class="page pm-muted">${text}</p><p class="page" style="color: rgb(200, 0, 120)">${text}</p><pm-alert class="page" tone="danger">${text}</pm-alert><pm-chat-message class="page">${text}</pm-chat-message>
    <section class="pm-bg-accent-solid"><div class="page pm-card">${text}</div><pm-card class="page">${text}</pm-card><dialog open class="page">${text}</dialog><pm-alert class="page">${text}</pm-alert></section>`);
  await updated(page);
  for (const mode of ['light', 'dark']) {
    const odd = await page.evaluate((mode) => {
      document.documentElement.dataset.mode = mode;
      const paint = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
      /** The colour as bytes, over the ground under it. */
      const bytes = (...layers: string[]) => {
        for (const layer of ['white', ...layers]) if (paint) { paint.fillStyle = layer; paint.fillRect(0, 0, 1, 1); }
        return [...paint?.getImageData(0, 0, 1, 1).data ?? []];
      };
      const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - (b[i] ?? 0)) < 6);
      const ground = (el: Element | null): string => {
        const colour = el ? getComputedStyle(el).backgroundColor : 'white';
        return el && /^rgba\(0, 0, 0, 0\)$|^transparent$|\/ 0\)$/.test(colour) ? ground(el.assignedSlot ?? el.parentElement ?? (el.getRootNode() instanceof ShadowRoot ? (el.getRootNode() as ShadowRoot).host : null)) : colour;
      };
      const page = getComputedStyle(document.body, '::selection').backgroundColor, ink = getComputedStyle(document.body).color;
      return [...document.querySelectorAll('b')].flatMap((el) => {
        const own = getComputedStyle(el).color, under = ground(el), { color, backgroundColor } = getComputedStyle(el, '::selection');
        const solid = !!el.closest('.solid');
        const right = solid ? near(bytes(color), bytes(under)) && near(bytes(under, backgroundColor), bytes(own))
          // (Chrome paints the text in its own colour, and reports that of the page.)
          : [own, ink].some((colour) => near(bytes(color), bytes(colour))) && backgroundColor === page;
        return right ? [] : [`${mode} ${el.closest('.solid, .page')?.outerHTML.slice(0, 70)}: ${own} on ${under} → ${color} on ${backgroundColor}`];
      });
    }, mode);
    expect(odd).toEqual([]);
  }
  await page.close();
});

test('the line of a control in a colour: an outlined button, a pressed toggle, a wrong field, and what is chosen', async () => {
  const page = await open();
  expect(await weakIn(page, `<div style="display: grid; gap: 1rem; justify-items: start"><div>${ROLES.map((tone) => `<pm-button variant="outline" tone="${tone}">${tone}</pm-button> <pm-toggle pressed tone="${tone}" label="${tone}">A</pm-toggle>`).join(' ')}</div>
    <div><button class="pm-button" data-variant="outline" data-tone="success">Save</button> <button class="pm-toggle" aria-pressed="false">B</button> <pm-toggle label="C">C</pm-toggle></div>
    <div style="display: flex; gap: 1rem"><pm-input label="Name" error="Wrong"></pm-input><pm-select label="Country" error="Wrong"><option>A</option></pm-select><pm-combobox label="Town"><option>A</option></pm-combobox><pm-tag-input label="Tags"></pm-tag-input></div>
    <div style="display: flex; gap: 1rem"><pm-checkbox label="One" error="Wrong"></pm-checkbox><pm-checkbox label="Two" checked></pm-checkbox><pm-checkbox label="Three"></pm-checkbox><pm-switch label="Four" checked></pm-switch><pm-switch label="Five"></pm-switch></div></div>`)).toEqual([]);
  await page.close();
});

test('with a very dark or a very light brand colour, what stands on the page itself is readable where its light shows through', async () => {
  const loose = ROLES.map((tone) => `<div>${['outline', 'ghost', 'link'].map((variant) => `<pm-button size="sm" variant="${variant}" tone="${tone}">${tone}</pm-button>`).join(' ')} <pm-badge tone="${tone}" variant="outline">${tone}</pm-badge></div>`).join('');
  const html = `<div style="display: grid; align-content: space-between; min-block-size: 800px"><div>${TEXT}${loose}</div><pm-chat-message from="user">${TEXT}</pm-chat-message><div style="justify-self: end">${TEXT}${loose}</div></div>`;
  for (const seed of ['#000000', '#1e3a8a', '#facc15', '#f9a8d4']) {
    const page = await open(buildThemeCss({ seed }));
    expect(await weakIn(page, html, { surfaces: ['glass', 'gradient', 'neumorphic'] }), seed).toEqual([]);
    await page.close();
  }
});

test('every field writes its placeholder in the theme\'s muted colour', async () => {
  const page = await open();
  const FIELDS = ['pm-input', 'pm-textarea', 'pm-number-input', 'pm-combobox', 'pm-autocomplete', 'pm-tag-input', 'pm-phone-input', 'pm-command', 'pm-data-table', 'pm-composer', 'pm-color-picker'];
  await page.evaluate((tags) => { document.body.innerHTML = `<i style="color: var(--pm-color-fg-muted)"></i>${tags.map((tag) => `<${tag} placeholder="Look for…" label="Field" searchable></${tag}>`).join('')}<input class="pm-input" placeholder="Look for…" aria-label="Field"><div class="pm-combobox"><input placeholder="Look for…" aria-label="Field"></div>`; }, FIELDS.filter((tag) => CATALOG.some((c) => c.tag === tag)));
  await updated(page);
  for (const mode of ['light', 'dark']) {
    const found = await page.evaluate((mode) => {
      document.documentElement.dataset.mode = mode;
      const all = (root: Document | ShadowRoot): Element[] => [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.shadowRoot ? all(el.shadowRoot) : [])]);
      const muted = getComputedStyle(document.querySelector('i') ?? document.body).color;
      const fields = all(document).filter((el): el is HTMLInputElement | HTMLTextAreaElement => (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && !!el.placeholder);
      const host = (el: Element) => { const root = el.getRootNode(); return root instanceof ShadowRoot ? root.host.localName : el.className || el.parentElement?.className; };
      return { count: fields.length, others: fields.flatMap((el) => { const { color, opacity } = getComputedStyle(el, '::placeholder'); return color === muted && opacity === '1' ? [] : [`${host(el)}: ${color} ${opacity}, not ${muted}`]; }) };
    }, mode);
    expect(found.count).toBeGreaterThan(6);
    expect(found.others, mode).toEqual([]);
  }
  await page.close();
});
