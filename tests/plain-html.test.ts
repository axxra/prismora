/** Native HTML with classes (packages/elements/src/plain.ts) is drawn as its element is, and works without a script. */
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser } from 'playwright-core';
import { PLAIN_HTML } from '../packages/elements/src/plain';
import { openLooks } from './looks';
import { BROWSER, eventually, launch, rendering, serve, updated } from './serve';

setDefaultTimeout(60_000);

/** The part of both that is compared, and the element that shows the same as the example. */
const SAME: Record<string, { part: string; element: string }> = {
  'pm-badge': { part: '.pm-badge', element: '<pm-badge tone="success">Active</pm-badge>' },
  'pm-button': { part: '.pm-button', element: '<pm-button>Save</pm-button>' },
  'pm-checkbox': { part: '.pm-checkbox', element: '<pm-checkbox checked>I accept the terms</pm-checkbox>' },
  'pm-input': { part: '.pm-input', element: '<pm-input label="Email" type="email"></pm-input>' },
  'pm-kbd': { part: '.pm-kbd', element: '<pm-kbd keys="ctrl+k"></pm-kbd>' },
  'pm-pagination': { part: '.pm-page-btn[aria-current]', element: '<pm-pagination total="30" per-page="10" page="2"></pm-pagination>' },
  'pm-progress': { part: '.pm-progress', element: '<pm-progress value="64"></pm-progress>' },
  'pm-select': { part: '.pm-select', element: '<pm-select label="Country"><option>India</option></pm-select>' },
  'pm-slider': { part: '.pm-slider', element: '<pm-slider label="Volume" value="40"></pm-slider>' },
  'pm-stat': { part: '.pm-stat-delta', element: '<pm-stat label="Revenue" value="$48,200" delta="+12%"></pm-stat>' },
  'pm-switch': { part: '.pm-switch', element: '<pm-switch checked>Email alerts</pm-switch>' },
  'pm-tag': { part: '.pm-tag', element: '<pm-tag>Design</pm-tag>' },
};

let browser: Browser;
let server: ReturnType<typeof serve>;
beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

for (const mode of ['light', 'dark'] as const)
  test(`looks as the element does (${mode})`, async () => {
    const { page, errors } = await openLooks(browser, server.port, Object.entries(SAME).map(([tag, { element }]) => `<section id="${tag}" style="inline-size: 400px"><div class="plain">${PLAIN_HTML[tag]?.html}</div><div class="element">${element}</div></section>`).join(''), { mode });
    await updated(page);
    const looks = await page.evaluate((SAME) => Object.entries(SAME).map(([tag, { part }]) => {
      const section = document.getElementById(tag);
      const inside = section?.querySelector('.element > *');
      const look = (el?: Element | null) => {
        if (!el) return 'not there';
        const s = getComputedStyle(el);
        return ['height', 'font-size', 'font-weight', 'color', 'background-color', 'border-top-color', 'border-top-width', 'border-top-left-radius', 'padding-left', 'box-shadow'].map((name) => `${name}: ${s.getPropertyValue(name)}`).join('\n');
      };
      return { tag, plain: look(section?.querySelector(`.plain ${part}`)), element: look(inside?.shadowRoot?.querySelector(part) ?? inside?.querySelector(part)) };
    }), SAME);
    for (const { tag, plain, element } of looks) {
      expect(element, tag).toContain('height: ');
      expect(plain, tag).toBe(element);
    }
    expect(errors).toEqual([]);
    await page.context().close();
  });

test('radios in labels are a segmented control: chosen by a press and by the arrow keys, with one mark', async () => {
  const { page } = await openLooks(browser, server.port, `<button id="before">Before</button><form>${PLAIN_HTML['pm-segmented']?.html}</form>`);
  const state = () => page.evaluate(() => {
    const labels = [...document.querySelectorAll('.pm-segment')];
    const raised = labels.filter((el) => getComputedStyle(el).boxShadow !== 'none').map((el) => el.textContent?.trim());
    const ringed = labels.filter((el) => getComputedStyle(el).outlineStyle !== 'none').map((el) => el.textContent?.trim());
    return { raised, ringed, value: new FormData(document.querySelector('form') ?? undefined).get('view') };
  });
  expect(await state()).toEqual({ raised: ['List'], ringed: [], value: 'list' });
  // At the very edge of the label too: the radio covers all of it.
  const box = await page.locator('.pm-segment').nth(1).boundingBox();
  if (!box) throw new Error('no segment');
  await page.mouse.click(box.x + 2, box.y + 2);
  await rendering(page);
  await eventually(async () => expect(await state()).toEqual({ raised: ['Board'], ringed: [], value: 'board' }));
  // By the keyboard: the ring is round the label.
  await page.locator('#before').click();
  await page.keyboard.press('Tab');
  await eventually(async () => expect(await state()).toEqual({ raised: ['Board'], ringed: ['Board'], value: 'board' }));
  await page.keyboard.press('ArrowRight');
  await eventually(async () => {
    const { ringed, ...rest } = await state();
    expect(rest).toEqual({ raised: ['Calendar'], value: 'calendar' });
    // Safari's own radios have no ring after an arrow key either.
    if (BROWSER !== 'webkit') expect(ringed).toEqual(['Calendar']);
  });
  await page.context().close();
});
