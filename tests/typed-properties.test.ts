/**
 * The opt-in registered settings (css/dist/properties.css, from theme/style.ts) in a real browser: every rule is one
 * the browser takes, a value of the wrong kind gives the setting's default instead of breaking what reads it, a
 * right one is kept, and registering them costs no measurable style work on a large page.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { launch, serve } from './serve';

setDefaultTimeout(60_000);
const ROOT = join(import.meta.dir, '..');
const sheet = readFileSync(join(ROOT, 'packages/elements/css/dist/properties.css'), 'utf8');
const rules = [...sheet.matchAll(/@property (--pm-[a-z0-9-]+) \{ syntax: "([^"]+)"; inherits: true; initial-value: ([^;]+); \}/g)]
  .map((m) => ({ token: m[1] ?? '', syntax: m[2] ?? '', initial: m[3] ?? '' }));
let browser: Browser;
let server: ReturnType<typeof serve>;
let page: Page;

beforeAll(async () => {
  server = serve(ROOT);
  browser = await launch();
  page = await (await browser.newContext({ viewport: { width: 900, height: 900 } })).newPage();
  await page.goto(`http://localhost:${server.port}/tests/fixtures/typed-properties.html`);
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

/** A value of another kind than each syntax takes. */
const WRONG: Record<string, string> = {
  '<length>': '3s', '<length-percentage>': '3s', '<percentage>': '3px', '<number>': '3px', '<integer>': '2.5', '<time>': '3px',
  '<angle>': '3px', '<color>': '3px', '<string>': '3px',
};

describe('registered settings', () => {
  test('the sheet has a rule for each, and the browser takes every one', async () => {
    expect(rules.length).toBeGreaterThan(40);
    expect(rules.length).toBe(sheet.trim().split('\n').length);
    const taken = await page.evaluate(() => [...document.styleSheets].flatMap((s) => [...s.cssRules]).filter((r) => r instanceof CSSPropertyRule).map((r) => (r as CSSPropertyRule).name));
    expect(rules.map((r) => r.token).filter((t) => !taken.includes(t))).toEqual([]);
  });

  test('a value of the wrong kind gives the default; a right one is kept', async () => {
    const wrong = await page.evaluate(([rules, WRONG]) => {
      const el = document.getElementById('probe')!;
      return rules.flatMap((r) => {
        const bad = WRONG[r.syntax];
        if (!bad) return [];
        el.style.setProperty(r.token, bad);
        const got = getComputedStyle(el).getPropertyValue(r.token).trim();
        el.style.removeProperty(r.token);
        const initial = getComputedStyle(el).getPropertyValue(r.token).trim();
        return got === initial ? [] : [`${r.token}: ${bad} gave ${got}, not the default ${initial}`];
      });
    }, [rules, WRONG] as const);
    expect(wrong).toEqual([]);
    const kept = await page.evaluate(() => {
      const el = document.getElementById('marquee')!;
      el.style.setProperty('--pm-marquee-duration', '45s');
      const right = getComputedStyle(el).animationDuration;
      el.style.setProperty('--pm-marquee-duration', '45px');
      const fallback = getComputedStyle(el).getPropertyValue('--pm-marquee-duration').trim();
      el.style.removeProperty('--pm-marquee-duration');
      return { right, fallback };
    });
    expect(kept.fallback).toBe('30s');
    if (kept.right !== '0s') expect(kept.right).toBe('45s');
  });

  test('registering them costs no measurable style work on a page of 5,000 elements', async () => {
    const time = (withSheet: boolean) => page.evaluate(async (withSheet) => {
      const link = document.querySelector<HTMLLinkElement>('link[href$="properties.css"]')!;
      link.disabled = !withSheet;
      const host = document.createElement('div');
      host.innerHTML = Array.from({ length: 1000 }, () => '<section class="pm-card"><p class="pm-muted">a</p><button class="pm-button">b</button><span class="pm-badge">c</span><a href="#">d</a></section>').join('');
      document.body.append(host);
      const runs: number[] = [];
      for (let i = 0; i < 15; i++) {
        document.documentElement.style.setProperty('--pm-density', String(1 + (i % 2) * 0.1));
        const t = performance.now();
        void host.getBoundingClientRect().height;
        for (const el of host.querySelectorAll('button')) void getComputedStyle(el).paddingInline;
        runs.push(performance.now() - t);
      }
      host.remove();
      document.documentElement.style.removeProperty('--pm-density');
      link.disabled = false;
      runs.sort((a, b) => a - b);
      return runs[7] ?? 0;
    }, withSheet);
    const without = await time(false);
    const withIt = await time(true);
    console.log(`style and layout after a change, median of 15: ${without.toFixed(1)} ms without, ${withIt.toFixed(1)} ms with`);
    // Timers move with the machine: a sheet that cost real work would double it, noise does not.
    expect(withIt).toBeLessThan(without * 1.5 + 5);
  });
});
