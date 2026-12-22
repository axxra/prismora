import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { LitElementRenderer, render } from '@lit-labs/ssr';
import { collectResult } from '@lit-labs/ssr/lib/render-result.js';
import { TAGS } from '@prismora/elements';
import { SSR, shadowRenderer } from '@prismora/elements/ssr';
import { rendering } from '../serve';
import { samples } from './samples.mts';

export async function catalogMarkup() {
  assert.deepEqual(Object.values(SSR).flat().sort(), Object.keys(TAGS).sort(), 'classify every tag exactly once');
  for (const tag of SSR.light) assert.ok(!LitElementRenderer.matchesClass(TAGS[tag]), tag);
  const renderer = shadowRenderer(LitElementRenderer, SSR.shadow);
  const fragments: string[] = [];
  for (const [i, template] of samples.entries()) {
    const fragment = () => collectResult(render(template, { elementRenderers: [renderer] }));
    const first = await fragment();
    assert.equal(first, await fragment(), `non-deterministic output in sample ${i}`);
    fragments.push(`<section id="sample-${i}">${first}</section>`);
  }
  return fragments.join('');
}

export async function verifyCatalog(page: Page) {
  await page.goto(new URL('/catalog', page.url()).href);
  await rendering(page, 2);
  const probe = page.locator('#sample-0');
  assert.equal(await probe.locator('pm-switch input').isChecked(), false);
  assert.equal(await probe.locator('pm-checkbox input').isChecked(), true);
  assert.equal(await probe.locator('pm-number-input input').inputValue(), '12');
  assert.equal(await probe.locator('pm-input input').inputValue(), 'Example');
  assert.equal(await probe.locator('[data-pm-client]').evaluate((el) => !!el.shadowRoot), false);
  const snapshot = await page.evaluateHandle(() => [...document.querySelectorAll('[data-pm-ssr]')].map((host) => {
    const root = host.shadowRoot;
    if (!root) throw new Error(`Missing shadow root for ${host.localName}`);
    return { host, root, nodes: [...root.querySelectorAll('*')] };
  }));
  const tags = await snapshot.evaluate((list) => [...new Set(list.map(({ host }) => host.localName))].sort());
  assert.deepEqual(tags, [...SSR.shadow].sort(), 'every supported tag must render in a catalog example');
  await page.addScriptTag({ type: 'module', url: '/catalog-client.js' });
  await page.waitForFunction(() => 'ready' in document.documentElement.dataset);
  await rendering(page, 3);
  const stale = await snapshot.evaluate((list) => list.filter(({ host, root, nodes }) =>
    !host.isConnected || root !== host.shadowRoot || !('hasUpdated' in host && host.hasUpdated)
      || nodes.some((el) => el.getRootNode() !== root),
  ).map(({ host }) => host.localName));
  assert.deepEqual(stale, [], 'hydrating a catalog control must reuse its existing elements');
  assert.equal(await probe.locator('pm-button-group > pm-button').first().getAttribute('data-group'), 'first');
  assert.equal(await probe.locator('pm-result pm-button').isVisible(), true);
  assert.equal(await probe.locator('pm-card footer').isVisible(), true);
  assert.equal(await probe.locator('pm-card [part="media"]').isVisible(), false);
  await probe.locator('pm-card [slot="footer"]').evaluate((el) => el.remove());
  await probe.locator('pm-card footer').waitFor({ state: 'hidden' });
  console.log(`Verified ${tags.length} shadow tags and ${await snapshot.evaluate((list) => list.length)} hydrated instances.`);
}
