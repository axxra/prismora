/**
 * Content that others wrote (pasted HTML, a model's answer, a value in a table) never runs script on the page and
 * never brings an element or an address that the documents of the elements do not name. The content is made at random
 * from parts that browsers read in surprising ways, from a seed that a failure prints. HOSTILE_SECONDS=60 looks longer,
 * and so does RANDOM_RUNS=50000 for what the readers of it promise.
 */
import type {} from '../packages/elements/test/browser/hostile-content';
import type {} from '../packages/elements/test/browser/known-content';
import type {} from '../packages/elements/test/browser/random-input';
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser } from 'playwright-core';
import { launch, serve } from './serve';

setDefaultTimeout(180_000);
const SECONDS = Number(process.env['HOSTILE_SECONDS'] ?? 3);
const SEED = Number(process.env['HOSTILE_SEED'] ?? 1);
let browser: Browser;
let server: ReturnType<typeof serve>;
beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

describe('content that others wrote', () => {
  for (const what of ['raw', 'editor', 'blocks', 'markdown', 'components', 'table'] as const) {
    test(what === 'raw' ? 'as it came runs script, and this test sees it' : `runs nothing: ${what}`, async () => {
      const built = await Bun.build({ entrypoints: [join(import.meta.dir, '../packages/elements/test/browser/hostile-content.ts')], target: 'browser' });
      const page = await (await browser.newContext()).newPage();
      // Nothing leaves the test: every address of the content is answered here, with script where one could run.
      // Only the table's template has frames of its own, for the address of a value: a page there is no script of the content.
      const answer = what === 'table' ? '' : '<script>top.hit?.("a page of the content")</script>';
      await page.route('**/*', (route) => route.request().url().includes('/tests/fixtures/') ? route.continue()
        : route.fulfill({ contentType: 'text/html', body: answer }));
      await page.goto(`http://localhost:${server.port}/tests/fixtures/hostile-content.html`);
      await page.addScriptTag({ content: await built.outputs[0]!.text(), type: 'module' });
      await page.waitForFunction(() => 'look' in window);
      const { made, wrong } = await page.evaluate(([what, seconds, seed]) => window.look(what, seconds, seed), [what, SECONDS, SEED] as const);
      await page.context().close();
      if (what === 'raw') { expect(wrong.join('\n')).toContain('script ran'); return; }
      expect(wrong).toEqual([]);
      expect(made).toBeGreaterThan(50);
    });
  }
});

describe('what a reader promises for any content', () => {
  for (const [reader, promise] of [
    ['sanitizeRichText', 'keeps only what the editor knows, and is done after one time'],
    ['savedForm', 'keeps only what the editor knows, and is done after one time'],
    ['sanitizeBlocks', 'keeps only what the editor knows, and is done after one time'],
    ['sanitizeLines', 'keeps only what the editor knows, and is done after one time'],
    ['renderMarkdown', 'draws nothing that runs, also when what it drew is read as HTML again'],
  ] as const) {
    test(`${reader} ${promise}`, async () => {
      const built = await Bun.build({ entrypoints: [join(import.meta.dir, '../packages/elements/test/browser/random-input.ts')], target: 'browser' });
      const page = await (await browser.newContext()).newPage();
      // A picture is asked for as soon as its element is made.
      await page.route('**/*', (route) => route.request().url().includes('/tests/fixtures/') ? route.continue() : route.fulfill({ body: '' }));
      await page.goto(`http://localhost:${server.port}/tests/fixtures/hostile-content.html`);
      await page.addScriptTag({ content: await built.outputs[0]!.text(), type: 'module' });
      await page.waitForFunction(() => 'promise' in window);
      const broken = await page.evaluate(([name, runs]) => window.promise(name, runs), [reader, Number(process.env['RANDOM_RUNS'] ?? 500)] as const);
      await page.context().close();
      expect(broken).toBe('');
    });
  }
});

describe('content in its smallest form', () => {
  for (const [what, gives] of [
    ['a value in a frame of a cell fills only its own place', ["' class='y", '', false, '/files/1', 'go({{a}})', '<b>x</b><i onclick="go()">y</i>', 0, 'Q & <A>']],
    ['a value in the style of a cell stays one value', ['width: 5px;', 'width: 5px;', 'color: rgb(1, 2, 3);', 'color: red; width: 5px;']],
    ['a size stays one value of a style', [[], '2rem']],
    ['a table with many joined cells is read at once', true],
    ['a long word is written as Markdown at once', true],
    ['a form of an answer never leaves the page', [null, true]],
    ['a form sends its fields under any name', ['city 1', 'elements 1', 'action 1', 'submit 1', 'noValidate 1', '__proto__ 1', 'constructor 1']],
    ['deeply nested HTML is read at once', ['<p>x</p>', true]],
    ['a day with many events at one time is laid out at once', [3000, 3000, true]],
    ['what is dropped after a drag that ended with its text follows the rules of a paste', [true, true, true, true]],
  ] as const) {
    test(what, async () => {
      const built = await Bun.build({ entrypoints: [join(import.meta.dir, '../packages/elements/test/browser/known-content.ts')], target: 'browser' });
      const page = await (await browser.newContext()).newPage();
      await page.goto(`http://localhost:${server.port}/tests/fixtures/hostile-content.html`);
      await page.addScriptTag({ content: await built.outputs[0]!.text(), type: 'module' });
      await page.waitForFunction(() => 'known' in window);
      const found = await page.evaluate((name) => window.known[name]?.(), what);
      await page.context().close();
      expect(found).toEqual(gives);
    });
  }
});
