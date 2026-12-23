import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { LitElementRenderer, render } from '@lit-labs/ssr';
import { collectResult } from '@lit-labs/ssr/lib/render-result.js';
import { TAGS } from '@prismora/elements';
import { SSR, shadowRenderer } from '@prismora/elements/ssr';
import type { TemplateResult } from 'lit';
import { rendering } from '../serve';
import { samples } from './samples.mts';

/** A page's markup as the server writes it: with the interior of each element, or its tags alone for the browser to draw. */
export const markupOf = (template: TemplateResult, interiors = true): Promise<string> => collectResult(render(template, {
  elementRenderers: interiors ? [shadowRenderer(LitElementRenderer, SSR.shadow)] : [],
}));

/** Every demo as the server writes it. */
export async function catalogMarkup(interiors = true) {
  assert.deepEqual(Object.values(SSR).flat().sort(), Object.keys(TAGS).sort(), 'classify every tag exactly once');
  for (const tag of SSR.light) assert.ok(!LitElementRenderer.matchesClass(TAGS[tag]), tag);
  const fragments: string[] = [];
  for (const [i, template] of samples.entries()) {
    const first = await markupOf(template, interiors);
    assert.equal(first, await markupOf(template, interiors), `non-deterministic output in sample ${i}`);
    fragments.push(`<section id="sample-${i}">${first}</section>`);
  }
  return fragments.join('');
}

/** A script that comes before the page's elements: each still takes over the markup that follows its tag. */
export async function verifyEarlyScript(page: Page) {
  await page.goto(new URL('/early', page.url()).href);
  await page.waitForFunction(() => 'ready' in document.documentElement.dataset);
  await rendering(page, 3);
  const left = await page.evaluate(() => ({
    // A root the element made itself holds no style: its styles are adopted.
    redrawn: [...document.querySelectorAll('[data-pm-ssr]')].filter((el) => !el.shadowRoot?.querySelector('style') || !Reflect.get(el, 'hasUpdated')).map((el) => el.localName),
    templates: document.querySelectorAll('template[shadowrootmode]').length,
  }));
  assert.deepEqual(left, { redrawn: [], templates: 0 });
  assert.equal(await page.locator('#sample-0 pm-button-group > pm-button').first().getAttribute('data-group'), 'first');
  console.log('Verified that a script which comes before the markup leaves that to its elements.');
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
  const snapshot = await page.evaluateHandle(() => {
    // The server draws the box of every slot, not knowing which are used. One that holds nothing may go.
    const unused = (el: Element | null): boolean => !!el && !el.textContent?.trim() && (el instanceof HTMLSlotElement
      ? !el.assignedNodes().length && !el.childElementCount : el.childElementCount === 1 && unused(el.firstElementChild));
    return [...document.querySelectorAll('[data-pm-ssr]')].map((host) => {
      const root = host.shadowRoot;
      if (!root) throw new Error(`Missing shadow root for ${host.localName}`);
      return { host, root, nodes: [...root.querySelectorAll('*')].filter((el) => !unused(el)) };
    });
  });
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
