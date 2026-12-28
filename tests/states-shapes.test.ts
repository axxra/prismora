/**
 * Every part in every state (tests/states.ts), in every shape: without corners and with the roundest ones, square and round
 * controls, tight and wide, with larger text, a thicker line, from right to left and on a phone.
 */
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser } from 'playwright-core';
import { launch, serve } from './serve';
import { PIECES, type Setting, faultsOf, sweep, together } from './states';

setDefaultTimeout(240_000);
let browser: Browser;
let repo: ReturnType<typeof serve>;
beforeAll(async () => { repo = serve(join(import.meta.dir, '..')); browser = await launch(); }, 60_000);
afterAll(async () => { await browser?.close(); repo?.stop(true); });

const SETTINGS: Record<string, Setting & { pieces?: Record<string, string> }> = {
  'no corners': { square: true, style: { '--pm-radius': '0px' } },
  'roundest corners': { press: true, style: { '--pm-radius': '40px' } },
  'round controls': { plain: true, style: { '--pm-radius-control-ratio': '10' } },
  tight: { plain: true, style: { '--pm-density': '0.6' } },
  wide: { plain: true, style: { '--pm-density': '1.6' } },
  'right to left': { plain: true, dir: 'rtl' },
  'text at 200 %': { plain: true, style: { '--pm-text-scale': '2' } },
  'line of 3 px': { style: { '--pm-border-width': '3px' } },
  phone: { plain: true, press: true, context: { viewport: { width: 390, height: 844 } } },
};
test('every part in every state is right in every shape', async () => {
  const found = await together(Object.entries(SETTINGS).map(([name, { pieces = PIECES, ...setting }]) => async () => ({ name, ...(await sweep(browser, repo.port, pieces, setting)) })), 4);
  expect(found.flatMap((s) => faultsOf(s, s.name))).toEqual([]);
  for (const s of found) expect(s.parts, s.name).toBeGreaterThan(250);
});
