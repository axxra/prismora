import assert from 'node:assert/strict';
import { html } from 'lit';
import { launch, rendering } from '../serve';
import { renderFragment } from './server.mts';
import { catalogMarkup, markupOf, verifyCatalog, verifyEarlyScript } from './catalog.mts';
import { compareCatalog } from './compare.mts';
import { verifyDays, verifyEarlyUse, verifyLateApp, verifyRedrawn, verifyReset } from './visitor.mts';
import { view as visitorView } from './visitor-view.mts';
import { staticPage } from './fyrqo.mts';

const heading = 'Ready <now> & "available"';
const message = '</template><script>throw new Error("unsafe")</script>';
const panel = (nonce?: string) => renderFragment(html`
  <pm-alert tone="success" heading=${heading} dismissible>${message}</pm-alert>
  <pm-progress label="Upload" value="40" show-value></pm-progress>
  <pm-progress label="Download" value="90" show-value></pm-progress>
  <pm-button commandfor="target" command="--save" variant="soft" size="lg">Save</pm-button>
  <div id="target"></div>
  <pm-card>Light DOM</pm-card>
`, nonce);
const markup = await panel();
assert.equal(await panel(), markup, 'a new request must not inherit previous render state');
assert.equal(markup.match(/shadowrootmode="open"/g)?.length, 4);
assert.match(markup, /<pm-card[^>]*>Light DOM<\/pm-card>/);
assert.ok(!markup.includes('<script>'));
assert.ok(!markup.includes(heading));

const catalog = await catalogMarkup();
const plain = await catalogMarkup(false);
assert.ok(!plain.includes('shadowrootmode'));
const visitor = await markupOf(visitorView());
const result = await Bun.build({
  entrypoints: ['client', 'catalog-client', 'early-client', 'visitor-client'].map((name) => `${import.meta.dir}/${name}.mts`), target: 'browser', minify: true,
  // This fixture and the checkout intentionally have separate installs. Hydration and
  // the elements need the same browser copy of lit-html, as in a deduplicated app.
  plugins: [{
    name: 'deduplicate-lit',
    setup(build) {
      const prefix = process.env.NODE_ENV === 'production' ? '' : 'development/';
      build.onResolve({ filter: /^lit-html(?:\/|$)/ }, ({ path }) => ({
        path: `${import.meta.dir}/node_modules/lit-html/${prefix}${path === 'lit-html' ? 'lit-html.js' : path.slice('lit-html/'.length)}`,
      }));
    },
  }],
});
if (!result.success) throw new AggregateError(result.logs);
const scripts = new Map(result.outputs.map((file) => [file.path.slice(file.path.lastIndexOf('/')), file]));
assert.equal(scripts.size, 4);
const css = Bun.file(new URL(import.meta.resolve('@prismora/elements/css/foundation.css')));
const client = scripts.get('/client.js');
assert.ok(client);
const home = await staticPage(markup, client, css);
const NONCE = 'cHJpc21vcmE=';
const signed = await panel(NONCE);
await assert.rejects(async () => panel('"><script>'), TypeError);
/** The policy that the guide gives (docs/troubleshooting#csp, docs/cdn#csp). */
const policy = (styles = '') => ({ 'content-security-policy': `default-src 'self'; script-src 'self'; style-src 'self'${styles}; style-src-attr 'unsafe-inline'; img-src 'self' data:` });
const documentFor = (content: string, headers: Record<string, string> = {}) => new Response(content, { headers: { 'content-type': 'text/html', ...headers } });
const demos = (content: string, url: URL, script = '', headers = url.searchParams.has('policy') ? policy() : {}) => documentFor(`<!doctype html><html lang="${url.searchParams.get('lang') ?? 'en'}"><meta charset="utf-8"><link rel="stylesheet" href="/foundation.css"><main>${content}</main>${script}</html>`, headers);
const server = Bun.serve({
  hostname: '127.0.0.1', port: 0,
  fetch(request) {
    const url = new URL(request.url);
    const { pathname } = url;
    switch (pathname) {
      case '/': return documentFor(home);
      case '/catalog': return demos(catalog, url);
      case '/plain': return demos(plain, url);
      case '/signed': return demos(signed, url, '', policy(` 'nonce-${NONCE}'`));
      case '/early': return demos(`<script src="/early-client.js"></script>${catalog}`, url, '<script type="module" src="/catalog-client.js"></script>');
      case '/visitor': return demos(visitor, url, '<script type="module" src="/visitor-client.js"></script>');
      case '/foundation.css': return new Response(css);
      default: return scripts.has(pathname) ? new Response(scripts.get(pathname)) : new Response(null, { status: 404 });
    }
  },
});

try {
  const browser = await launch();
  let release = () => {};
  const delayed = new Promise<void>(resolve => { release = resolve; });
  try {
    const page = await browser.newPage();
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== server.url.origin) return route.abort();
      if (url.pathname === '/client.js') await delayed;
      return route.continue();
    });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await Promise.all([
      page.waitForRequest('**/client.js'),
      page.goto(server.url.href, { waitUntil: 'commit' }),
    ]);
    await page.waitForFunction(() => document.readyState !== 'loading' && document.styleSheets.length > 0);
    await rendering(page, 2);
    // No client code has been downloaded. The browser parser alone created the roots.
    assert.equal(await page.evaluate(() => customElements.get('pm-alert') === undefined), true);
    assert.equal(await page.locator('pm-alert [part="title"]').textContent(), heading);
    assert.equal(await page.locator('pm-alert').textContent(), message);
    assert.equal(await page.getByRole('button', { name: 'Save' }).isVisible(), true);
    assert.equal(await page.getByRole('progressbar', { name: 'Upload' }).isVisible(), true);
    assert.equal(await page.getByRole('progressbar', { name: 'Download' }).isVisible(), true);
    const before = await page.evaluateHandle(() => {
      const roots = [...document.querySelectorAll('main > *')].flatMap((el) => el.shadowRoot ?? []);
      const nodes = roots.flatMap((root) => [...root.querySelectorAll('*')]);
      const changes: string[] = [];
      const watch = new MutationObserver((records) => {
        for (const record of records) changes.push(record.target.nodeName);
      });
      for (const root of roots) watch.observe(root, { childList: true, subtree: true });
      const layout = () => roots.map((root) => {
        const { width, height } = root.host.getBoundingClientRect();
        const base = root.querySelector('[part="base"]');
        if (!base || !width || !height || !root.querySelector('style')) throw Error('Missing first-paint markup');
        return [width, height, getComputedStyle(base).backgroundColor];
      });
      return { roots, nodes, changes, watch, layout, initial: layout() };
    });

    release();
    await page.waitForLoadState();
    await page.waitForFunction(() => ['pm-alert', 'pm-progress', 'pm-button'].every((tag) => customElements.get(tag)));
    await rendering(page, 2);
    const result = await before.evaluate(({ roots, nodes, changes, watch, layout, initial }) => {
      watch.disconnect();
      const current = roots.flatMap((root) => [...root.querySelectorAll('*')]);
      return {
        roots: roots.length,
        same: roots.every((root) => root.host.isConnected && root === root.host.shadowRoot)
          && nodes.length === current.length && nodes.every((node, i) => node === current[i]),
        changes, initial, hydrated: layout(),
        copies: Reflect.get(globalThis, 'litHtmlVersions')?.length,
      };
    });
    assert.equal(result.roots, 4);
    assert.equal(result.same, true, 'hydration must reuse all original nodes');
    assert.deepEqual(result.changes, [], 'hydration must not recreate shadow content');
    assert.deepEqual(result.hydrated, result.initial);
    assert.equal(result.copies, 1, 'the client must load one Lit runtime');
    assert.deepEqual(errors, []);
    const events = await page.evaluateHandle(() => {
      const events: string[] = [];
      document.getElementById('target')?.addEventListener('command', () => events.push('command'));
      document.addEventListener('pm-dismiss', () => events.push('dismiss'));
      return events;
    });
    await page.getByRole('button', { name: 'Save' }).click();
    await page.getByRole('button', { name: 'Dismiss' }).click();
    assert.deepEqual(await events.jsonValue(), ['command', 'dismiss']);
    assert.equal(await page.locator('pm-alert').isVisible(), false);
    const progress = page.getByRole('progressbar', { name: 'Upload' });
    await page.locator('pm-progress').first().evaluate((el) => el.setAttribute('value', '72'));
    assert.equal(await progress.getAttribute('value'), '72');
    assert.equal(await before.evaluate(({ nodes }) => nodes.every((node) => node.isConnected)), true);
    assert.deepEqual(errors, []);
    // A page with a policy, and no script at all: the nonce lets the styles of each shadow root in.
    const strict = await browser.newPage();
    await strict.goto(`${server.url.href}signed`);
    assert.deepEqual(await strict.locator('main > :is(pm-alert, pm-progress, pm-button)').evaluateAll((all) => all.map((el) => {
      const { width, height } = el.getBoundingClientRect();
      const base = el.shadowRoot?.querySelector('[part="base"]');
      return [width, height, base && getComputedStyle(base).backgroundColor];
    })), result.initial);
    await strict.close();
    console.log('Verified Fyrqo static HTML, delayed JavaScript, shadow node identity, layout, listeners and reactive updates.');
    await verifyCatalog(page);
    await verifyEarlyScript(page);
    assert.deepEqual(errors, []);
    const month = 35 * 24 * 60 * 60 * 1000;
    await compareCatalog(browser, server.url.href, { lang: 'en' });
    await compareCatalog(browser, server.url.href, { lang: 'en', alone: true });
    await compareCatalog(browser, server.url.href, { lang: 'en', policy: true });
    await compareCatalog(browser, server.url.href, { lang: 'fr', timezoneId: 'Pacific/Kiritimati', now: new Date(Date.now() + month) });
    console.log('Verified that every hydrated demo ends as the browser alone draws it, also in another language, time zone and month, and under a policy.');
    for (const check of [verifyEarlyUse, verifyLateApp, verifyReset, verifyRedrawn, verifyDays]) await check(browser, server.url.href);
    console.log('Verified that what a visitor did before the script stays, is sent with the form and is told once, and that a day is the day its label says.');
  } finally {
    release();
    await browser.close();
  }
} finally {
  server.stop(true);
}
