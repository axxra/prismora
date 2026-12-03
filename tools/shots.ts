/**
 * Screenshots of the built site (apps/site/build), for reviewing a change by eye.
 *
 *   SHOT_OUT=/tmp/shots SHOT_JOBS='[{"name":"home","path":"/","w":390,"h":800,"full":true}]' bun tools/shots.ts
 *
 * A job: name (file name), path, w, h, and optionally full (whole page), fill ([selector, text]), click (selector)
 * and wait (ms). Console and page errors are printed next to each name.
 */
import { chromium } from 'playwright-core';
import { join } from 'node:path';
import { serve } from '../tests/serve';
const out = process.env.SHOT_OUT!;
const jobs = JSON.parse(process.env.SHOT_JOBS!) as { name: string; path: string; w: number; h: number; full?: boolean; click?: string; fill?: [string, string]; wait?: number }[];
const server = serve(join(import.meta.dir, '../apps/site/build'));
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
for (const j of jobs) {
  const ctx = await browser.newContext({ viewport: { width: j.w, height: j.h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('http://localhost:' + server.port + j.path, { waitUntil: 'networkidle' });
  if (j.fill) await page.fill(j.fill[0], j.fill[1]);
  if (j.click) await page.click(j.click);
  await page.waitForTimeout(j.wait ?? 400);
  await page.screenshot({ path: join(out, j.name + '.png'), fullPage: Boolean(j.full) });
  console.log(j.name, errors.length ? 'ERRORS: ' + errors.slice(0, 3).join(' | ') : 'ok');
  await ctx.close();
}
await browser.close();
server.stop(true);
