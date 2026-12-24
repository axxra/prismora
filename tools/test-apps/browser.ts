/**
 * Drives one production build in Chrome. Every app renders the same contract (see apps.ts):
 *   #demo: pm-input (name), pm-switch, #state "Hello <name> · notifications on|off · clicks N · plan <value>",
 *          #btn (counts + toast), pm-select #plan, #open-dialog → pm-dialog #dlg, pm-icon #ok
 *   #mode: light/dark through ThemeController, kept after reload
 *   #template: the page `prismora add dashboard --write` generated (every pm-* tag must be registered)
 * Console errors and uncaught exceptions fail the test.
 */
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { CHROME_PATH, serve } from '../browser';
import type { App } from './apps';

async function waitForPort(port: number, ms = 60_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { const r = await fetch(`http://localhost:${port}/`); if (r.status < 500) return; } catch {}
    await Bun.sleep(300);
  }
  throw new Error(`server did not start on port ${port}`);
}

export async function browserTest(app: App, dir: string) {
  let stop: () => void;
  let port: number;
  if ('dir' in app.serve) {
    const s = serve(join(dir, app.serve.dir));
    port = s.port!; stop = () => s.stop(true);
  } else {
    port = 4100 + Math.floor(Math.random() * 800);
    // setsid: the server gets its own process group, so stopping it also stops npx's child processes.
    const proc = Bun.spawn(['setsid', 'bash', '-lc', app.serve.cmd], { cwd: dir, env: { ...process.env, PORT: String(port) }, stdout: 'ignore', stderr: 'pipe' });
    stop = () => { try { process.kill(-proc.pid, 'SIGTERM'); } catch { proc.kill(); } };
    try { await waitForPort(port); } catch (e) { stop(); throw e; }
  }
  const browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  // Chrome's "Failed to load resource" message has no URL: record failing responses to tell a missing favicon apart.
  const failed: string[] = [];
  page.on('response', (r) => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });
  const step = async (name: string, fn: () => Promise<unknown>) => {
    try { await fn(); } catch (e) { throw new Error(`${name}: ${e instanceof Error ? e.message.split('\n')[0] : e}`); }
  };
  const waitState = (text: string) => page.waitForFunction((t) => document.querySelector('#state')?.textContent?.includes(t), text, { timeout: 10_000 });
  try {
    await page.goto(`http://localhost:${port}/`, { waitUntil: 'networkidle' });
    await step('initial render', () => waitState('Hello Ada'));
    await step('styles: theme tokens loaded', async () => {
      const accent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--pm-color-accent-solid').trim());
      if (!accent) throw new Error('--pm-color-accent-solid is empty (theme CSS not loaded)');
    });
    await step('input two-way binding', async () => { await page.locator('#demo pm-input input').fill('Prismora'); await waitState('Hello Prismora'); });
    await step('switch', async () => { await page.locator('#demo pm-switch input').click(); await waitState('notifications off'); });
    await step('button + toast', async () => {
      await page.locator('#btn').click();
      await waitState('clicks 1');
      await page.waitForSelector('.pm-toast', { timeout: 5000 });
    });
    await step('select', async () => { await page.locator('#plan select').selectOption('team'); await waitState('plan team'); });
    await step('dialog opens and closes', async () => {
      await page.locator('#open-dialog').click();
      await page.waitForFunction(() => (document.querySelector('#dlg') as HTMLElement & { open?: boolean | undefined })?.open === true, null, { timeout: 5000 });
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => (document.querySelector('#dlg') as HTMLElement & { open?: boolean | undefined })?.open === false, null, { timeout: 5000 });
    });
    await step('icon renders', () => page.waitForFunction(() => !!document.querySelector('#ok')?.shadowRoot?.querySelector('svg'), null, { timeout: 5000 }));
    if (app.addFramework) {
      // The page `prismora add dashboard --write` generated: embedded in #template, or its own route.
      const scope = app.templateUrl === '/' ? '#template' : 'body';
      if (app.templateUrl !== '/') await page.goto(`http://localhost:${port}${app.templateUrl}`, { waitUntil: 'networkidle' });
      await step(`generated template (${app.templateUrl}): every pm-* tag registered`, async () => {
        await page.waitForFunction((sc) => document.querySelectorAll(`${sc} *`).length > 50, scope, { timeout: 10_000 })
          .catch(async () => { throw new Error(`rendered only ${await page.evaluate((sc) => document.querySelectorAll(`${sc} *`).length, scope)} elements`); });
        await page.waitForFunction(() => [...document.querySelectorAll('*')].every((el) => !el.localName.startsWith('pm-') || customElements.get(el.localName)), null, { timeout: 10_000 })
          .catch(async () => {
            const missing = await page.evaluate(() => [...new Set([...document.querySelectorAll('*')].map((e) => e.localName).filter((n) => n.startsWith('pm-') && !customElements.get(n)))]);
            throw new Error(`not registered: ${missing.join(', ')}`);
          });
      });
      await step('generated template: styled', async () => {
        const bg = await page.evaluate(() => { const c = document.querySelector('pm-card'); const b = c?.shadowRoot?.querySelector('[part="base"]') ?? c ?? document.querySelector('.pm-card'); return b ? getComputedStyle(b).backgroundColor : 'none'; });
        if (bg === 'none' || bg === 'rgba(0, 0, 0, 0)') throw new Error(`cards have no background (${bg}): Prismora CSS not applied`);
      });
      await step('generated template: icons drawn', async () => {
        await page.waitForTimeout(300);
        const blank = await page.evaluate((sc) => [...document.querySelectorAll(`${sc} pm-icon`)].filter((i) => !i.shadowRoot?.querySelector('svg')).map((i) => i.getAttribute('name')), scope);
        if (blank.length) throw new Error(`icons not drawn (not registered): ${[...new Set(blank)].join(', ')}`);
      });
      await step('generated template: changing period updates the summary', async () => {
        const summary = page.locator(scope + ' [data-ref="summary"]').first();
        const before = await summary.textContent();
        await page.locator(scope + ' [data-ref="period"] pm-segment[value="7d"]').first().click();
        await page.waitForFunction(({ scope, before }) => {
          const text = document.querySelector(scope + ' [data-ref="summary"]')?.textContent;
          return !!text && text !== before;
        }, { scope, before }, { timeout: 10_000 });
      });
      if (app.templateUrl !== '/') await page.goto(`http://localhost:${port}/`, { waitUntil: 'networkidle' });
    }
    if (await page.locator('my-element').count()) {
      // Lit: Prismora elements inside a Lit component's shadow root, with Lit's own event binding.
      await step('lit component', async () => {
        await page.locator('my-element pm-button').click();
        await page.waitForFunction(() => document.querySelector('my-element')?.shadowRoot?.querySelector('pm-button')?.textContent?.includes('Lit clicks 1'), null, { timeout: 5000 });
      });
    }
    if (await page.locator('#qwik').count()) {
      await step('state of a Qwik component', async () => {
        await page.locator('#qwik pm-input input').fill('Prismora');
        await page.locator('#qwik').getByText('Hello Prismora').waitFor({ timeout: 5000 });
      });
    }
    await step('dark mode + persisted', async () => {
      await page.locator('#mode').click();
      await page.waitForFunction(() => document.documentElement.dataset.mode === 'dark', null, { timeout: 5000 });
      await page.reload({ waitUntil: 'networkidle' });
      const mode = await page.evaluate(() => document.documentElement.dataset.mode);
      if (mode !== 'dark') throw new Error(`after reload data-mode=${mode}`);
    });
    await page.screenshot({ path: join(dir, 'screenshot.png'), fullPage: false });
    const onlyFavicon = failed.every((f) => /favicon/i.test(f));
    const real = errors.filter((e) => !/favicon/i.test(e) && !(onlyFavicon && /Failed to load resource/.test(e)));
    if (real.length && failed.length) real.push(...failed.map((f) => `response: ${f}`));
    if (real.length) throw new Error(`console errors:\n  ${real.join('\n  ')}`);
  } finally {
    await browser.close();
    stop();
  }
}
