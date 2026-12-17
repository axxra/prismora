/**
 * Visual regression: kitchen sinks in light, dark and forced-colors.
 * First run (or UPDATE_SNAPSHOTS=1) writes baselines to tests/__screenshots__.
 */
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { type Browser, chromium } from 'playwright-core';
import { CHROME_PATH, serve } from './serve';

const DIR = join(import.meta.dir, '__screenshots__');
const REFERENCE = process.env.VISUAL_BASE;
const UPDATE = process.env.UPDATE_SNAPSHOTS === '1';
mkdirSync(DIR, { recursive: true });

let browser: Browser;
let server: ReturnType<typeof serve>;
beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await chromium.launch({ executablePath: CHROME_PATH });
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

const CASES = [
  { page: 'index.html', name: 'kitchen-light', colorScheme: 'light' },
  { page: 'index.html', name: 'kitchen-dark', colorScheme: 'dark' },
  { page: 'index.html', name: 'kitchen-forced-colors', colorScheme: 'dark', forcedColors: 'active' },
  { page: 'elements.html', name: 'elements-light', colorScheme: 'light' },
  { page: 'elements.html', name: 'elements-dark', colorScheme: 'dark' },
] as const;

describe('visual', () => {
  for (const c of CASES) {
    test(c.name, async () => {
      const ctx = await browser.newContext({
        viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1, colorScheme: c.colorScheme, reducedMotion: 'reduce',
        ...('forcedColors' in c ? { forcedColors: c.forcedColors } : {}),
      });
      const page = await ctx.newPage();
      try {
        await page.goto(`http://localhost:${server.port}/playgrounds/html/${c.page}`);
        await page.addStyleTag({ content: '*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }' });
        await page.waitForTimeout(700);
        const shot = PNG.sync.read(await page.screenshot({ fullPage: true }));
        const file = join(REFERENCE ?? DIR, `${c.name}.png`);
        if (!REFERENCE && (UPDATE || !existsSync(file))) {
          writeFileSync(file, PNG.sync.write(shot));
          return;
        }
        if (REFERENCE) writeFileSync(join(DIR, `${c.name}.actual.png`), PNG.sync.write(shot));
        const base = PNG.sync.read(readFileSync(file));
        expect({ w: shot.width, h: shot.height }).toEqual({ w: base.width, h: base.height });
        const diff = new PNG({ width: base.width, height: base.height });
        const changed = pixelmatch(base.data, shot.data, diff.data, base.width, base.height, { threshold: 0.12 });
        const ratio = changed / (base.width * base.height);
        if (ratio > 0.002) writeFileSync(join(DIR, `${c.name}.diff.png`), PNG.sync.write(diff));
        expect(ratio).toBeLessThanOrEqual(0.002);
      } finally {
        await ctx.close();
      }
    }, 30000);
  }
});
