/**
 * Every component page on the static docs build (apps/site/build): the live demo is visible, page errors fail
 * the test, playground controls start in sync with the demo markup, and every control can be changed without
 * breaking the demo.
 *
 * `SITE_COMPONENTS_ONLY=pm-tabs,pm-nav` runs the tests of those components alone (the preflight runs the ones whose
 * code changed so).
 */
import { afterAll, beforeAll, describe, expect, test, setDefaultTimeout } from 'bun:test';
import { join } from 'node:path';
import { type Browser, type Page } from 'playwright-core';
import { CATALOG } from '../packages/elements/src/catalog';
import { COMPONENTS } from '../packages/elements/src/manifest';
import { serve, launch } from './serve';
// The page's own reading of a demo's attributes: the controls are checked against what the page starts them from.
import { demoAttrs } from '../apps/site/src/lib/api';

// Starting a browser and the server can take more than the default 5 s on a busy CI machine.
setDefaultTimeout(30_000);

// Elements whose demo is closed or off-screen until opened by a trigger that the same demo also renders.
const OPENED_BY_TRIGGER = new Set(['pm-dialog', 'pm-drawer', 'pm-toaster', 'pm-command', 'pm-context-menu', 'pm-tooltip', 'pm-popover', 'pm-menu',
  'pm-back-to-top', 'pm-tour']); // fixed to the page corner: its host has no box of its own

const ONLY = process.env.SITE_COMPONENTS_ONLY?.split(',');
const chosen = (tag: string) => !ONLY || ONLY.includes(tag);

let browser: Browser;
let server: ReturnType<typeof serve>;
let page: Page;
const errors: string[] = [];
beforeAll(async () => {
  server = serve(join(import.meta.dir, '../apps/site/build'));
  browser = await launch();
  page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

/** Size of the demo's own elements, and of everything in the stage. */
const measure = (tag: string) => page.evaluate((t) => {
  const stage = document.querySelector('.site-demo-content')!;
  const own = [...stage.querySelectorAll(t)].map((e) => { const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
  const r = stage.getBoundingClientRect();
  return { own, stage: { w: Math.round(r.width), h: Math.round(r.height) }, text: (stage.textContent ?? '').trim().length + stage.querySelectorAll('*').length };
}, tag);

test('a component page lists everything the element has, with the type of each property and of each event\'s detail', async () => {
  const missing: string[] = [];
  for (const { tag, childOf } of CATALOG.filter((e) => chosen(e.childOf ?? e.tag))) {
    const api = COMPONENTS.find((c) => c.tag === tag);
    if (!api) continue;
    const html = await (await fetch(`http://localhost:${server.port}/components/${(childOf ?? tag).slice(3)}`)).text();
    const text = (code: string) => code.split(/<[^>]*>/).join('').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&');
    const listed = new Set([...html.matchAll(/<code[^>]*>(.*?)<\/code>/gs)].map((m) => text(m[1] ?? '')));
    const own = [
      ...api.attributes.map((a) => a.name),
      ...api.properties.flatMap((p) => [p.name, p.tsType ?? `the type of ${p.name}`]),
      ...api.events.flatMap((e) => [e.name, ...(e.detail && e.detail !== 'void' ? [e.detail] : [])]),
      ...api.slots.map((s) => s.name || '(default)'), ...api.parts.map((p) => `::part(${p.name})`), ...api.methods.map((m) => `${m}()`),
    ];
    missing.push(...own.filter((name) => !listed.has(name)).map((name) => `${tag}: ${name}`));
  }
  expect(missing).toEqual([]);
});

describe('every component page', () => {
  for (const entry of CATALOG.filter((e) => !e.childOf && chosen(e.tag))) {
    const tag = entry.tag;
    test(tag, async () => {
      const open = async () => {
        errors.length = 0;
        await page.goto(`http://localhost:${server.port}/components/${tag.slice(3)}`, { timeout: 10_000 });
        await page.waitForFunction((t) => !!document.querySelector(`.site-demo-content ${t}`) && customElements.get(t), tag, { timeout: 5000 });
        await page.waitForTimeout(250);
      };
      // A busy CI machine can drop or stall one fetch of a file that exists (a script chunk, so the page never loads or
      // never starts): open such a page once more. A page that is really broken fails again. The same rule as
      // tests/site-crawl.test.ts.
      const opened = await open().then(() => true, () => false);
      if (!opened || (errors.length && errors.every((e) => e.includes('Failed to fetch dynamically imported module')))) await open();

      const first = await measure(tag);
      expect(first.stage.h, `${tag}: stage is empty`).toBeGreaterThan(8);
      if (!OPENED_BY_TRIGGER.has(tag)) {
        expect(first.own.some((s) => s.w > 8 && s.h > 8), `${tag}: demo element has no size ${JSON.stringify(first.own)}`).toBe(true);
      }

      // Playground controls start from the demo's attributes.
      const attrs = demoAttrs(entry.demo, tag);
      for (const name of entry.playground ?? []) {
        const ctl = page.locator(`#pg-${name}`);
        if (!(await ctl.count())) continue; // free-text attributes have no control
        // The props dropdown: open again if the demo closed it (an overlay it opened takes its place).
        if (!(await page.evaluate(() => ((e) => !!e && (e.matches(':popover-open') || (e as HTMLElement & { open?: boolean }).open === true))(document.getElementById('pg-props'))))) {
          await page.click('#pg-props-btn');
          await page.waitForFunction(() => ((e) => !!e && (e.matches(':popover-open') || (e as HTMLElement & { open?: boolean }).open === true))(document.getElementById('pg-props')));
        }
        const kind = await ctl.evaluate((e) => (e as HTMLInputElement).type);
        if (kind === 'checkbox') {
          expect(await ctl.isChecked(), `${tag}: "${name}" checkbox should match the demo`).toBe(name in attrs && attrs[name] !== false);
          await ctl.click();
          await page.waitForTimeout(120);
          const on = await ctl.isChecked();
          expect(await page.locator(`.site-demo-content ${tag}`).first().evaluate((e, n) => e.hasAttribute(n), name), `${tag}: toggling "${name}" changes the element`).toBe(on);
          await ctl.click();
          await page.waitForTimeout(120);
        } else if (kind === 'select-one') {
          const v = attrs[name];
          if (typeof v === 'string') expect(await ctl.inputValue(), `${tag}: "${name}" select should match the demo`).toBe(v);
          const options = await ctl.locator('option').evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value).filter(Boolean));
          for (const o of options) {
            await ctl.selectOption(o);
            await page.waitForTimeout(80);
            expect(await page.locator(`.site-demo-content ${tag}`).first().getAttribute(name), `${tag}: ${name}=${o}`).toBe(o);
          }
          await ctl.selectOption(typeof v === 'string' ? v : '');
          await page.waitForTimeout(80);
        }
      }
      const after = await measure(tag);
      if (!OPENED_BY_TRIGGER.has(tag)) expect(after.own.some((s) => s.w > 8 && s.h > 8), `${tag}: demo vanished after using the controls`).toBe(true);
      expect(errors, `${tag}: page errors`).toEqual([]);
    }, 30_000);
  }
});

/**
 * A component's preview page on a 320 px phone: the page itself never scrolls sideways, whatever the demo; a wide
 * one (a toolbar, an app bar) scrolls or wraps inside its own box. Both directions, and after the window was wide.
 */
describe('preview pages at 320 px (GPT audit B16)', () => {
  for (const tag of ['pm-toolbar', 'pm-app-bar'].filter(chosen)) {
    test(`${tag}: the preview fits the phone, left to right and right to left, before and after a wide window`, async () => {
      const ctx = await browser.newContext({ viewport: { width: 320, height: 570 }, hasTouch: true, reducedMotion: 'reduce' });
      const phone = await ctx.newPage();
      const failures: string[] = [];
      phone.on('pageerror', (e) => failures.push(e.message));
      try {
        await phone.goto(`http://localhost:${server.port}/components/${tag.slice(3)}/preview`);
        await phone.waitForFunction((t) => !!document.querySelector(t) && !!customElements.get(t), tag);
        const over = (dir: string) => phone.evaluate(async (d) => {
          document.documentElement.dir = d;
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          return document.documentElement.scrollWidth - document.documentElement.clientWidth;
        }, dir);
        // Before: 52 px (the toolbar) and 19 px (the app bar) outside the viewport.
        expect({ ltr: await over('ltr'), rtl: await over('rtl') }).toEqual({ ltr: 0, rtl: 0 });
        await phone.setViewportSize({ width: 1024, height: 620 });
        await over('ltr');
        await phone.setViewportSize({ width: 320, height: 570 });
        expect({ ltr: await over('ltr'), rtl: await over('rtl') }).toEqual({ ltr: 0, rtl: 0 });
        expect(failures).toEqual([]);
      } finally { await ctx.close(); }
    });
  }
});
