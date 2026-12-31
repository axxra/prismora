/**
 * Every part that an element draws has its name in the manifest. tools/manifest.ts reads the names in the templates;
 * this looks at what stands in the shadow roots of every demo, closed and opened, in a browser.
 */
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser } from 'playwright-core';
import { COMPONENTS } from '../packages/elements/src/manifest';
import { openLooks } from './looks';
import { launch, serve } from './serve';

setDefaultTimeout(60_000);

/** A second name that says what the field is for (`select surface`): the description of the first one tells of it. */
const PAIRS: Record<string, readonly string[]> = { 'pm-theme-settings': ['select', 'slider'] };

let browser: Browser;
let server: ReturnType<typeof serve>;
beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

test('every part that is drawn is named in the manifest', async () => {
  const { page } = await openLooks(browser, server.port);
  const drawn = await page.evaluate(async (PAIRS) => {
    const found = new Map<string, Set<string>>();
    const look = (root: Document | ShadowRoot) => {
      for (const el of root.querySelectorAll('*')) {
        if (!el.shadowRoot) continue;
        const names = found.get(el.localName) ?? new Set();
        found.set(el.localName, names);
        for (const part of el.shadowRoot.querySelectorAll('[part]')) {
          const [first = '', ...more] = part.part;
          for (const name of PAIRS[el.localName]?.includes(first) ? [first] : [first, ...more]) names.add(name);
        }
        look(el.shadowRoot);
      }
    };
    look(document);
    // What is there only while it is open.
    for (const el of document.querySelectorAll('*')) {
      if (!el.shadowRoot || !('open' in el) || el.open) continue;
      el.open = true;
      await new Promise(requestAnimationFrame);
      look(document);
      el.open = false;
    }
    return [...found].map(([tag, names]) => ({ tag, names: [...names] }));
  }, PAIRS);
  const named = new Map(COMPONENTS.map((c) => [c.tag, new Set(c.parts.map((p) => p.name))]));
  expect(drawn.flatMap(({ tag, names }) => names.filter((name) => !named.get(tag)?.has(name)).map((name) => `${tag} ${name}`))).toEqual([]);
  // The look went through nearly all of them, and saw most of the parts there are.
  const seen = drawn.reduce((sum, { names }) => sum + names.length, 0);
  const all = COMPONENTS.reduce((sum, c) => sum + c.parts.length, 0);
  console.log(`${drawn.length} elements, ${seen} of ${all} parts seen`);
  expect(seen / all).toBeGreaterThan(0.85);
  await page.context().close();
});
