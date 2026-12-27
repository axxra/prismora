/**
 * Every part in every state (tests/states.ts), on every surface, light and dark.
 */
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser } from 'playwright-core';
import { launch, serve } from './serve';
import { PIECES, type Setting, faultsOf, sweep, together } from './states';
import { SURFACES } from '../packages/elements/src/theme/surfaces';

setDefaultTimeout(240_000);
let browser: Browser;
let repo: ReturnType<typeof serve>;
beforeAll(async () => { repo = serve(join(import.meta.dir, '..')); browser = await launch(); }, 60_000);
afterAll(async () => { await browser?.close(); repo?.stop(true); });

const SETTINGS: Record<string, Setting & { pieces?: Record<string, string> }> = Object.fromEntries(SURFACES.flatMap((surface) => [false, true].map((dark) => [`${surface}, ${dark ? 'dark' : 'light'}`, { surface, dark, plain: true }])));
test('every part in every state is right on every surface, light and dark', async () => {
  const found = await together(Object.entries(SETTINGS).map(([name, { pieces = PIECES, ...setting }]) => async () => ({ name, ...(await sweep(browser, repo.port, pieces, setting)) })), 4);
  expect(found.flatMap((s) => faultsOf(s, s.name))).toEqual([]);
  for (const s of found) expect(s.parts, s.name).toBeGreaterThan(250);
});
