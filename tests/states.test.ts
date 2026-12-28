/**
 * Every part of every element, in every state it can be in (tests/states.ts says what is measured and how): what is filled
 * stays in the round corners around it, every part answers the mouse and a press, the ring is whole, nothing jumps, and
 * every text can be read. Here at the default look, with every value of every attribute. The other suites named
 * `states-…` do the same on every surface, in every shape, in motion and on the docs site.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser } from 'playwright-core';
import { openLooks } from './looks';
import { BROWSER, launch, serve } from './serve';
import { MEANT, PIECES, PLAIN, type Swept, addStates, dress, faultsOf, lots, sweep, together } from './states';

setDefaultTimeout(240_000);
let browser: Browser;
let repo: ReturnType<typeof serve>;
beforeAll(async () => { repo = serve(join(import.meta.dir, '..')); browser = await launch(); }, 60_000);
afterAll(async () => { await browser?.close(); repo?.stop(true); });

describe('every part in every state', () => {
  let swept: Swept[] = [];
  test('stays in its box, answers, shows the focus and can be read', async () => {
    swept = await together(lots(PIECES, 4).map((pieces) => () => sweep(browser, repo.port, pieces, { values: true, press: true })), 4);
    expect(swept.flatMap((s) => faultsOf(s))).toEqual([]);
    // It did look: the catalogue has more than a thousand kinds of part.
    expect(swept.reduce((n, s) => n + s.parts, 0)).toBeGreaterThan(1000);
    expect(swept.reduce((n, s) => n + s.states, 0)).toBeGreaterThan(6000);
  });
  test('every part that recipes.css gives a state is among them', () => {
    const recipes = readFileSync(join(import.meta.dir, '../packages/elements/css/src/recipes.css'), 'utf8');
    const states = recipes.slice(recipes.indexOf('---------- States ----------')).replace(/\/\*[\s\S]*?\*\//g, '');
    const named = [...new Set([...states.matchAll(/\.(pm-[a-z0-9-]+)/g)].map((m) => m[1] ?? ''))];
    const seen = new Set(swept.flatMap((s) => [...s.classes]));
    expect(named.length).toBeGreaterThan(100);
    // A native country list in plain markup, and a button that is there only while it has the focus.
    expect(named.filter((c) => !seen.has(c)).sort()).toEqual(['pm-phone-select', 'pm-typewriter-toggle']);
  });
  test('every control that can be switched on is measured while it is on', () => {
    const on = new Set(swept.flatMap((s) => s.answers).map((a) => a.on));
    expect(['pm-checkbox', 'pm-radio', 'pm-switch', 'pm-check-label with a checkbox', 'pm-check-label with a radio', 'pm-toggle', 'pm-button', 'pm-tag', 'pm-segment', 'menuitemcheckbox', 'menuitemradio'].filter((k) => !on.has(k))).toEqual([]);
  });
  test('what is meant to be different still is', () => {
    const all = swept.flatMap((s) => [...s.faults, ...s.shared.map(({ part, kind }) => ({ part, check: kind.replace('solid ', '') }))]);
    expect(MEANT.filter((m) => !m.at && (m.engine ?? BROWSER) === BROWSER && !all.some((f) => f.check === m.check && m.part.test(f.part))).map((m) => m.why)).toEqual([]);
  });
});

test('a state that is set looks as it does under a real mouse', async () => {
  const wrong: string[] = [];
  let compared = 0;
  await together(Object.entries(PLAIN).map(([piece, html]) => async () => {
    const { page } = await openLooks(browser, repo.port, html, { reducedMotion: 'no-preference' });
    await page.addStyleTag({ content: '#stage { display: block; padding: 24px; }' });
    await dress(page, {});
    await addStates(page);
    const count = await page.evaluate(() => {
      // Firefox would drag a link that the mouse leaves pressed, and keep it pressed.
      document.addEventListener('dragstart', (e) => e.preventDefault());
      for (const el of document.querySelectorAll<HTMLElement>('[popover="manual"]')) if (!el.localName.startsWith('pm-')) el.showPopover();
      const kinds = new Set<string>();
      window.states.compared = window.states.parts(document.body).filter((el) => { const kind = `${el.className}${el.localName}`; return !kinds.has(kind) && !!kinds.add(kind); });
      return window.states.compared.length;
    });
    for (let i = 0; i < count; i++) {
      // A place that is the part's own, not that of what is in it or over it.
      const at = await page.evaluate((i) => {
        const el = window.states.compared[i];
        if (!el) return null;
        el.scrollIntoView({ block: 'center' });
        const { left, top, width, height } = el.getBoundingClientRect();
        for (const [x, y] of [[0.5, 0.5], [0.1, 0.5], [0.9, 0.5], [0.5, 0.15]] as const) {
          const point = { x: left + width * x, y: top + height * y };
          let hit = document.elementFromPoint(point.x, point.y);
          while (hit?.shadowRoot) { const inner = hit.shadowRoot.elementFromPoint(point.x, point.y); if (!inner || inner === hit) break; hit = inner; }
          if (hit === el) return point;
        }
        return null;
      }, i);
      // The thumb of a colour area moves with the area under it.
      if (!at || await page.evaluate((i) => window.states.compared[i]?.matches('.pm-color-area, .pm-color-area-thumb'), i)) continue;
      const drawn = () => page.evaluate((i) => { const el = window.states.compared[i]; return el ? window.states.drawn(el) : ''; }, i);
      const set = (state: string, on: boolean) => page.evaluate(({ i, state, on }) => { window.states.read(); const el = window.states.compared[i]; if (el) window.states.force(el, state, on); }, { i, state, on });
      await page.mouse.move(at.x, at.y);
      const hover = await drawn();
      // A press opens a list of the browser's, which stays open.
      const presses = await page.evaluate((i) => !window.states.compared[i]?.matches('select'), i);
      if (presses) await page.mouse.down();
      const pressed = await drawn();
      await page.mouse.move(1, 1);
      if (presses) await page.mouse.up();
      await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
      await set('hover', true);
      const setHover = await drawn();
      await set('active', true);
      const setPressed = await drawn();
      await set('active', false);
      await set('hover', false);
      const name = await page.evaluate((i) => { const el = window.states.compared[i]; return el ? window.looks.name(el) : ''; }, i);
      compared++;
      const other = (a: string, b: string) => { const [x, y] = [a, b].map((t) => t.split('","')); return (x ?? []).filter((v, i) => v !== y?.[i]).slice(0, 3).join(' '); };
      if (hover !== setHover) wrong.push(`${piece}: ${name}, hover: ${other(hover, setHover)}, set: ${other(setHover, hover)}`);
      // A press of a real mouse gives the focus too: only what a press alone changes is compared.
      if (presses && pressed !== setPressed && !/(?:^| )(?:input|select|textarea)/.test(name)) wrong.push(`${piece}: ${name}, pressed: ${other(pressed, setPressed)}, set: ${other(setPressed, pressed)}`);
    }
    await page.context().close();
  }), 4);
  expect(wrong).toEqual([]);
  expect(compared).toBeGreaterThan(60);
});
