/**
 * Every part in every state (tests/states.ts), as it changes: with the times of the theme and nothing at once beside something
 * that glides; after a touch, switched off, in forced colours, and in every template.
 */
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser } from 'playwright-core';
import { BROWSER, launch, serve } from './serve';
import { PIECES, type Setting, TEMPLATES, faultsOf, sweep, together } from './states';

setDefaultTimeout(240_000);
let browser: Browser;
let repo: ReturnType<typeof serve>;
beforeAll(async () => { repo = serve(join(import.meta.dir, '..')); browser = await launch(); }, 60_000);
afterAll(async () => { await browser?.close(); repo?.stop(true); });

const SETTINGS: Record<string, Setting & { pieces?: Record<string, string> }> = {
  motion: { motion: true },
  'motion, neumorphic': { motion: true, surface: 'neumorphic' },
  touch: { mode: 'still', press: true, context: { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } } },
  off: { mode: 'off' },
  'off, neumorphic': { mode: 'off', surface: 'neumorphic' },
  // Safari has no forced colours.
  ...(BROWSER === 'webkit' ? {} : { 'forced colours': { forced: true, plain: true, context: { forcedColors: 'active' } } }),
  templates: { wide: true, pieces: TEMPLATES },
};
test('every part glides, nothing stays after a touch, and nothing answers while it is off', async () => {
  const found = await together(Object.entries(SETTINGS).map(([name, { pieces = PIECES, ...setting }]) => async () => ({ name, ...(await sweep(browser, repo.port, pieces, setting)) })), 4);
  expect(found.flatMap((s) => faultsOf(s, s.name))).toEqual([]);
  for (const s of found) expect(s.parts, s.name).toBeGreaterThan(250);
});
