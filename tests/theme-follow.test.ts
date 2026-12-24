/**
 * A theme's defaults for an element (`components: { tabs: { variant: 'pills' } }`) draw exactly as the same value
 * written on the element: every element that takes them is rendered from its demo once with the attribute and once
 * with only the theme's default, and the computed styles of the host, everything in its shadow tree and its light
 * children (and their ::before and ::after) are the same. An element mirrors what it is (attribute or default) to
 * `data-<prop>` on its host and its styles key on that (PmElement.themed); a rule on the written attribute alone draws
 * the attribute and not the default, which this finds.
 *
 * And each style of tabs draws exactly one mark on the chosen tab: an underline, a pill or the moving indicator,
 * never two of them at once. Every navigation element marks where you are the theme's one way (theme/current.ts:
 * track, bar, soft, pill), with one mark.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, BrowserContext, Page } from 'playwright-core';
import { CATALOG, snippetSheets } from '../packages/elements/src/catalog';
import { MANIFEST } from '../packages/elements/src/manifest';
import { ROLES, contrastRatio, deltaEOK, parseColor, rgbToOklch } from '../packages/elements/src/color';
import { DEFAULT_THEME, type NamedTheme, SURFACES, buildThemeCss } from '../packages/elements/src/theme';
import { picture } from './looks';
import { elementsDefined, launch, serve, settle, updated } from './serve';

setDefaultTimeout(120_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
let still: BrowserContext;
let page: Page;

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
  // Reduced motion: what is drawn is its final value at once (the motion tokens are 0).
  still = await browser.newContext({ viewport: { width: 1100, height: 900 }, reducedMotion: 'reduce' });
  page = await still.newPage();
  await page.goto(`http://localhost:${server.port}/tests/fixtures/theme-follow.html`);
  await page.waitForFunction(() => !!customElements.get('pm-button'));
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

test('a chart shows its server description until registration and exposes one data table after it', async () => {
  const tab = await still.newPage();
  try {
    await tab.route('**/chart-fallback.html', (route) => route.fulfill({ contentType: 'text/html', body: `<!doctype html>
      <link rel="stylesheet" href="/packages/elements/css/dist/foundation.css">
      <style>.orders { display: block; min-block-size: 240px; }</style>
      <pm-chart class="orders" type="bar" label="Orders" labels="Mon,Tue" values="8,13" height="240">
        <p>Orders rose from 8 on Monday to 13 on Tuesday.</p>
      </pm-chart>` }));
    await tab.goto(`http://localhost:${server.port}/chart-fallback.html`);
    const summary = tab.locator('pm-chart > p');
    expect(await summary.isVisible()).toBe(true);
    const height = () => tab.locator('pm-chart').evaluate(el => el.getBoundingClientRect().height);
    const before = await height();
    expect(before).toBeGreaterThanOrEqual(240);
    await tab.addScriptTag({ type: 'module', url: '/packages/elements/dist/prismora.standalone.js' });
    await tab.locator('pm-chart [part=plot] svg').waitFor({ state: 'attached' });
    expect(await summary.isVisible()).toBe(false);
    const table = tab.getByRole('table');
    expect(await table.count()).toBe(1);
    expect(await table.textContent()).toMatch(/Mon.*8.*Tue.*13/s);
    expect(await height()).toBe(before);
  } finally { await tab.close(); }
});

test('a full generated theme looks the same with either foundation before and after upgrade', async () => {
  const tab = await still.newPage();
  const css = buildThemeCss({
    seed: '#15735a', surface: 'gradient', radius: { base: 17 },
    themes: { panel: { seed: '#be123c', surface: 'glass' } },
  });
  const capture = () => tab.evaluate((surfaces) => {
    const root = document.documentElement;
    const targets = [...document.querySelectorAll('main, section, pm-button, pm-input')];
    const inner = targets.flatMap((el) => [...(el.shadowRoot?.querySelectorAll('button, input') ?? [])]);
    return ['light', 'dark'].flatMap((mode) => surfaces.map((surface) => {
      root.dataset.mode = mode;
      root.dataset.surface = surface;
      return [...targets, ...inner].map((el) => {
        const style = getComputedStyle(el);
        return {
          scheme: style.colorScheme, color: style.color, background: style.backgroundColor,
          radius: style.borderRadius, shadow: style.boxShadow, padding: style.padding, fontSize: style.fontSize,
          surface: style.getPropertyValue('--pm-surface').trim(),
          accent: style.getPropertyValue('--pm-color-accent-solid').trim(),
        };
      });
    }));
  }, SURFACES);
  try {
    await tab.route('**/foundation.html', route => route.fulfill({ contentType: 'text/html', body: `<!doctype html>
      <link rel="stylesheet" href="/packages/elements/css/dist/foundation.css"><style>${css}</style>
      <main class="pm-stack"><pm-button>Save</pm-button><section data-theme="panel">
        <pm-input label="Name" data-elevation="2"></pm-input></section></main>` }));
    await tab.goto(`http://localhost:${server.port}/foundation.html`);
    const switchTo = (name: string) => tab.locator('link').evaluate((el, name) => new Promise<void>((resolve, reject) => {
      el.addEventListener('load', () => resolve(), { once: true });
      el.addEventListener('error', () => reject(new Error(name)), { once: true });
      el.setAttribute('href', `/packages/elements/css/dist/${name}.css`);
    }), name);
    const before = await capture();
    expect(before[0]?.[0]?.accent).toBeTruthy();
    expect(before[0]?.[2]?.surface).toBe('glass');
    await switchTo('foundation-core');
    expect(await capture()).toEqual(before);
    await tab.addScriptTag({ type: 'module', url: '/packages/elements/dist/prismora.standalone.js' });
    await elementsDefined(tab);
    await updated(tab);
    const after = await capture();
    expect(after[0]?.length).toBeGreaterThan(before[0]?.length ?? 0);
    await switchTo('foundation');
    expect(await capture()).toEqual(after);
  } finally { await tab.close(); }
});

test('an app that loads the foundation, and the sheets of the classes it writes, shows every element as with every sheet', async () => {
  const tab = await still.newPage();
  const css = '/packages/elements/css/dist';
  try {
    await tab.route('**/foundation.html', (route) => route.fulfill({ contentType: 'text/html', body: `<!doctype html>
      <link rel="stylesheet" href="${css}/foundation.css"><div id="demo"></div><link rel="stylesheet" href="${css}/core.css" id="every">` }));
    await tab.goto(`http://localhost:${server.port}/foundation.html`);
    await tab.addScriptTag({ type: 'module', url: '/packages/elements/dist/prismora.standalone.js' });
    await tab.waitForFunction(() => !!customElements.get('pm-button'));
    const changed: Record<string, string[]> = {};
    const examples = [
      ...CATALOG.map(({ tag, demo }) => [tag, demo] as const),
      ['a choice in a menu', `<pm-menu><button slot="trigger">Sort</button><button role="menuitemradio" aria-checked="true">Newest</button><button role="menuitemcheckbox" aria-checked="true">Archived too</button></pm-menu>
        <pm-menu data-tick="end"><button slot="trigger">Team</button><button role="menuitemradio" aria-checked="true">Atlas</button></pm-menu>`],
      ['a row that swipes', '<pm-scroll-area orientation="horizontal" label="Filters"><div class="pm-cluster"><pm-tag>All</pm-tag><pm-tag>Open</pm-tag></div></pm-scroll-area>'],
      ['code highlighted before it reaches the page', '<pm-code-block label="a.ts"><pre><code><span style="--shiki-light:#a00;--shiki-dark:#faa">const</span> <span style="color:var(--shiki-token-string)">a</span></code></pre></pm-code-block>'],
    ] as const;
    // The editors draw their field in the page, where checkbox.css sets every `.pm-hint` a little lower.
    const page = (tag: string) => (tag === 'pm-editor' || tag === 'pm-block-editor' ? [`${css}/components/checkbox.css`] : []);
    for (const [tag, demo] of examples) {
      const sheets = [...snippetSheets(demo).map((path) => path.replace('@prismora/elements/css', css)), ...page(tag)];
      await tab.locator('#demo').evaluate(async (box, { demo, sheets }) => {
        for (const link of document.querySelectorAll('link[data-demo]')) link.remove();
        await Promise.all(sheets.map((href) => new Promise((resolve) => {
          const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href, onload: resolve });
          link.dataset.demo = '';
          box.before(link);
        })));
        box.innerHTML = demo;
      }, { demo, sheets });
      await elementsDefined(tab);
      await updated(tab);
      const found = await tab.locator('#demo').evaluate((box) => {
        const every = document.querySelector<HTMLLinkElement>('#every')?.sheet;
        if (!every) throw new Error('core.css did not load');
        const names = [...getComputedStyle(document.body)].filter((name) => !name.startsWith('--'));
        const all = (root: Element | ShadowRoot): Element[] => [...root.children].flatMap((el) => [el, ...(el.shadowRoot ? all(el.shadowRoot) : []), ...all(el)]);
        const elements = all(box).filter((el) => el.localName !== 'style');
        const read = (on: boolean) => {
          every.disabled = !on;
          // From a layout of the whole page: Chrome gives an automatic margin as 0px or as its length, by what it laid out last.
          box.style.display = 'none';
          box.getBoundingClientRect();
          box.style.removeProperty('display');
          return elements.map((el) => ['', '::before', '::after'].map((part) => {
            const style = getComputedStyle(el, part || null);
            return part && style.content === 'none' ? [] : names.map((name) => style.getPropertyValue(name));
          }));
        };
        const [alone, together] = [read(false), read(true)];
        return together.flatMap((parts, i) => {
          const el = elements[i];
          const differ = parts.flatMap((now, j) => names.filter((_, k) => now[k] !== alone[i]?.[j]?.[k]).map((name) => `${['', '::before ', '::after '][j]}${name}`));
          return el && differ.length ? [`${el.localName}.${[...el.classList].join('.')}: ${differ.slice(0, 6).join(', ')}`] : [];
        });
      });
      if (found.length) changed[tag] = [...found.slice(0, 6), `${found.length} elements`];
    }
    expect(changed).toEqual({});
  } finally { await tab.close(); }
});

test('a generated nested theme can choose its own surface over an earlier default theme', async () => {
  const css = buildThemeCss({
    seed: '#15735a',
    themes: { inherited: { seed: '#1e40af' }, panel: { seed: '#be123c', surface: 'glass' } },
  });
  const actual = await page.evaluate(({ css, surfaces }) => {
    const style = Object.assign(document.createElement('style'), { textContent: css });
    const root = document.createElement('div');
    document.head.append(style);
    document.body.append(root);
    try {
      root.innerHTML = '<section data-theme="inherited"></section><section data-theme="panel"><pm-button>Save</pm-button></section><section data-theme="panel" data-surface="outline"></section>';
      const nested = document.createElement('div');
      nested.innerHTML = '<span><section data-theme="inherited"></section></span>';
      root.append(nested);
      return surfaces.map((surface) => {
        root.dataset.surface = surface;
        nested.dataset.surface = surface === 'flat' ? 'glass' : 'flat';
        return [...root.querySelectorAll('section, pm-button')].map((el) => getComputedStyle(el).getPropertyValue('--pm-surface').trim());
      });
    } finally { root.remove(); style.remove(); }
  }, { css, surfaces: SURFACES });
  expect(actual).toEqual(SURFACES.map((surface) => [surface, 'glass', 'glass', 'outline', surface === 'flat' ? 'glass' : 'flat']));
});

test('a named theme draws its section as the same options draw the page', async () => {
  const options: Record<string, NamedTheme> = {
    'corners as a number': { radius: 20 },
    density: { density: 0.7 },
    'space and icons': { space: { scale: 1.4, control: 3 }, icon: { size: 1.4, stroke: 1 } },
    type: { typography: { font: 'editorial', scale: 1.4, base: 1.1, headingWeight: 800, tracking: 0.03, code: 0.8 } },
    'a family of its own': { typography: { sans: 'Georgia, serif', mono: 'Courier, monospace', body: 'serif' } },
    'defaults of components': { components: { button: { variant: 'soft' }, tabs: { variant: 'pills' } } },
    'the mark of where you are': { currentMark: 'pill' },
    'a surface, its borders and shadows': { surface: 'neumorphic', border: { width: 3 }, shadow: { depth: 2, angle: 90 } },
  };
  const read = (css: string, theme: string | null) => page.evaluate(async ({ css, theme }) => {
    const style = Object.assign(document.createElement('style'), { textContent: css });
    const box = document.createElement('section');
    if (theme) box.dataset.theme = theme;
    box.innerHTML = `<h2 class="pm-title">Orders</h2><div class="pm-prose"><p>Read <code>it</code></p></div><pm-button>Save</pm-button>
      <pm-tabs label="Views"><pm-tab panel="a">One</pm-tab><pm-tab panel="b">Two</pm-tab><pm-tab-panel name="a">1</pm-tab-panel><pm-tab-panel name="b">2</pm-tab-panel></pm-tabs>
      <pm-card><pm-input label="Name"></pm-input></pm-card>`;
    document.head.append(style);
    document.body.prepend(box);
    try {
      const all = (root: Element | ShadowRoot): Element[] => [...root.children].flatMap((el) => [el, ...(el.shadowRoot ? all(el.shadowRoot) : []), ...all(el)]);
      await customElements.whenDefined('pm-tabs');
      for (let i = 0; i < 3; i++) await new Promise((done) => requestAnimationFrame(done));
      const names = [...getComputedStyle(box)].filter((name) => !name.startsWith('--'));
      return [box, ...all(box)].filter((el) => el.localName !== 'style').map((el) => {
        const drawn = getComputedStyle(el);
        return [`${el.localName}.${el.className}`, Object.fromEntries(names.map((name) => [name, drawn.getPropertyValue(name)]))] as const;
      });
    } finally { box.remove(); style.remove(); }
  }, { css, theme });
  const seed = '#15735a';
  const plain = await read(buildThemeCss({ seed }), null);
  const wrong: Record<string, string[]> = {};
  for (const [what, option] of Object.entries(options)) {
    const whole = await read(buildThemeCss({ ...option, seed }), null);
    expect(JSON.stringify(whole) === JSON.stringify(plain), `${what} changes the page`).toBe(false);
    const named = await read(buildThemeCss({ seed, themes: { night: option } }), 'night');
    expect(named.map(([el]) => el)).toEqual(whole.map(([el]) => el));
    const differ = whole.flatMap(([el, drawn], i) => Object.keys(drawn).filter((name) => named[i]?.[1][name] !== drawn[name]).map((name) => `${el} ${name}: ${named[i]?.[1][name]} instead of ${drawn[name]}`));
    if (differ.length) wrong[what] = differ.slice(0, 5);
  }
  expect(wrong).toEqual({});
});

describe('the colour of sliders, progress bars and status dots', () => {
  /** The colours a section draws with (its parts', and the named properties'), in the mode asked for, as rgb 0 to 1. */
  const drawn = (css: string, theme: string | null, mode: 'light' | 'dark', properties: string[]) => page.evaluate(async ({ css, theme, mode, properties }) => {
    const style = Object.assign(document.createElement('style'), { textContent: css });
    const box = document.createElement('section');
    box.dataset.mode = mode;
    if (theme) box.dataset.theme = theme;
    box.innerHTML = `<pm-slider label="Volume" value="60"></pm-slider><pm-progress label="Upload" value="60"></pm-progress>
      <pm-meter label="Disk" value="60" tone="accent"></pm-meter><pm-indicator dot tone="accent" label="New"></pm-indicator>
      <pm-range-slider label="Price" value="20,60"></pm-range-slider>
      <pm-chart type="bar" label="Orders" labels="Mon,Tue" values="8,13"></pm-chart>
      <pm-steps current="1"><pm-step>Cart</pm-step><pm-step>Pay</pm-step></pm-steps>
      <pm-status tone="accent">Live</pm-status><pm-timeline><pm-timeline-item heading="Paid" tone="accent"></pm-timeline-item></pm-timeline>
      <pm-kanban label="Board" columns='[{"id":"a","title":"To do","tone":"accent"}]' items="[]"></pm-kanban><pm-nav label="Main"><pm-nav-item count="1" dot>Inbox</pm-nav-item></pm-nav>`;
    document.head.append(style);
    document.body.prepend(box);
    try {
      const canvas = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!;
      const rgb = (color: string): [number, number, number, number] => {
        canvas.clearRect(0, 0, 1, 1);
        canvas.fillStyle = color;
        canvas.fillRect(0, 0, 1, 1);
        const [r = 0, g = 0, b = 0, a = 0] = canvas.getImageData(0, 0, 1, 1).data;
        return [r / 255, g / 255, b / 255, a / 255];
      };
      const all = (root: Element | ShadowRoot): Element[] => [...root.children].flatMap((el) => [el, ...(el.shadowRoot ? all(el.shadowRoot) : []), ...all(el)]);
      for (let i = 0; i < 3; i++) await new Promise((done) => requestAnimationFrame(done));
      const parts = all(box).flatMap((el) => ['', '::before', '::after'].flatMap((pseudo) => {
        const look = getComputedStyle(el, pseudo || null);
        const host = el.getRootNode() instanceof ShadowRoot ? (el.getRootNode() as ShadowRoot).host.localName : el.localName;
        return ['accent-color', 'color', 'background-color', 'border-top-color', 'fill', 'stroke'].map((name) => ({ part: `${host} ${el.localName}${pseudo} ${name}`, color: rgb(look.getPropertyValue(name)) }));
      }));
      const probe = document.createElement('i');
      box.append(probe);
      const named = Object.fromEntries(properties.map((name) => { probe.style.color = `var(${name})`; return [name, rgb(getComputedStyle(probe).color)]; }));
      return { parts, named };
    } finally { box.remove(); style.remove(); }
  }, { css, theme, mode, properties });
  const color = ([r, g, b]: number[]) => rgbToOklch([r ?? 0, g ?? 0, b ?? 0]);
  /** A theme file as the releases before 0.16 wrote it: it does not name these colours. */
  const older = (css: string) => css.replace(/\s*--pm-color-\w+-mark: [^;]+;/g, '');
  const brand = '#0a7a3c';
  const night = '#b45309';

  test('a theme file of an older release, or one solid colour in an app\'s CSS, colours every part', async () => {
    const file = older(buildThemeCss({ seed: brand, themes: { night: { seed: night } } }));
    const cases = [
      { css: file, theme: null, hue: parseColor(brand).h },
      { css: file, theme: 'night', hue: parseColor(night).h },
      { css: `:root { --pm-color-accent-solid: ${brand}; }`, theme: null, hue: parseColor(brand).h },
    ];
    for (const { css, theme, hue } of cases) for (const mode of ['light', 'dark'] as const) {
      const { parts, named } = await drawn(css, theme, mode, ['--pm-tone-mark', '--pm-tone-solid']);
      const far = (h: number) => Math.abs(((h - hue + 540) % 360) - 180);
      for (const [name, value] of Object.entries(named)) expect(far(color(value).h), `${theme} ${mode} ${name}`).toBeLessThan(12);
      const mark = color(named['--pm-tone-mark']!);
      // Every part that marks a value has it.
      const filled = parts.filter(({ color: [r, g, b, a] }) => a === 1 && deltaEOK(color([r, g, b]), mark) < 0.01).map(({ part }) => part.split(' ')[0]);
      const values = ['pm-chart', 'pm-indicator', 'pm-kanban', 'pm-meter', 'pm-nav-item', 'pm-progress', 'pm-range-slider', 'pm-slider', 'pm-status', 'pm-step', 'pm-timeline-item'];
      expect(values.filter((tag) => !filled.includes(tag)), `${theme} ${mode}`).toEqual([]);
    }
  });

  test('the built-in theme keeps the colours that its palette gives, at 3:1 on the track', async () => {
    const properties = ROLES.map((role) => `--pm-color-${role}-mark`);
    for (const mode of ['light', 'dark'] as const) {
      const built = await drawn('', null, mode, [...properties, '--pm-neutral-5']);
      const generated = await drawn(buildThemeCss(DEFAULT_THEME), null, mode, properties);
      const track = color(built.named['--pm-neutral-5']!);
      for (const name of properties) {
        // Mixed with white a colour is a little paler than one that is lightened: by 0.04 at most, danger and secondary in dark mode.
        expect(deltaEOK(color(built.named[name]!), color(generated.named[name]!)), `${mode} ${name}`).toBeLessThan(0.045);
        expect(contrastRatio(color(built.named[name]!), track), `${mode} ${name}`).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

test('a value stands out from its track, and a dot from the page, on every surface and with a pale brand', async () => {
  /** What is filled, and beside it what is not: from the first place to the second, in parts of the box's width. */
  const PLACES: Record<string, [filled: number, empty: number]> = { 'pm-slider .pm-slider': [0.25, 0.85], 'pm-progress .pm-progress': [0.25, 0.85], 'pm-meter .pm-meter-track': [0.25, 0.85], 'pm-range-slider .pm-range-track': [0.5, 0.95], '.pm-file-progress': [0.25, 0.85], 'pm-status .pm-status-dot': [0.5, -1.5] };
  const box = await page.evaluateHandle(() => {
    const box = Object.assign(document.createElement('section'), { innerHTML: `<pm-slider label="D" value="50"></pm-slider><pm-progress label="A" value="50"></pm-progress><pm-meter label="B" value="50" tone="accent"></pm-meter>
      <pm-range-slider label="C" value="20,70"></pm-range-slider><div class="pm-file-progress"><span style="inline-size: 50%"></span></div><pm-status tone="accent">Live</pm-status>` });
    box.style.cssText = 'display: grid; gap: 1.5rem; inline-size: 30rem; padding: 2rem; background: var(--pm-sf-page)';
    document.body.prepend(box);
    return box;
  });
  const style = await page.addStyleTag({ content: ' ' });
  const weak: string[] = [];
  try {
    for (const surface of SURFACES) for (const seed of [DEFAULT_THEME.seed, '#22c55e', '#a3e635', '#f472b6']) for (const mode of ['light', 'dark'] as const) {
      await style.evaluate((el, css) => { el.textContent = css; }, buildThemeCss({ seed, surface }));
      await page.evaluate((mode) => { document.documentElement.dataset.mode = mode; }, mode);
      await updated(page);
      for (const [part, places] of Object.entries(PLACES)) {
        const { x, y, width, height } = (await page.locator(`section ${part}`).first().boundingBox())!;
        const seen = await picture(page, { x: x - 20, y, width: width + 20, height });
        const [filled, empty] = places.map((share) => seen.at(Math.floor((20 + width * share) * seen.scale), Math.floor(height / 2 * seen.scale)));
        const ratio = contrastRatio(parseColor(`rgb(${filled!.join(' ')})`), parseColor(`rgb(${empty!.join(' ')})`));
        if (ratio < 3) weak.push(`${part}, ${surface}, ${mode}, ${seed}: ${ratio.toFixed(2)}`);
      }
    }
  } finally {
    await box.evaluate((el) => el.remove());
    await style.evaluate((el) => { (el as Element).remove(); });
    await page.evaluate(() => { delete document.documentElement.dataset.mode; });
  }
  expect(weak).toEqual([]);
});

const CONTEXT = ['tone', 'surface', 'radius', 'density', 'motion', 'elevation'];
/** The elements (from the manifest) and, for those the page defines with a theme name, what each themes. */
const TAGS = MANIFEST.components.map((c) => c.tag);

/**
 * Runs in the page: puts the demo in the stage (the value written on every instance of the element, or set as the
 * theme's default around it) and reads what is drawn.
 */
const draw = (html: string, tag: string, name: string, prop: string, attr: string, value: string, how: 'attribute' | 'theme') => page.evaluate(async ({ html, tag, name, prop, attr, value, how }) => {
  const stage = document.getElementById('stage')!;
  stage.replaceChildren();
  stage.removeAttribute('style');
  if (how === 'theme') stage.style.setProperty(`--pm-default-${name}-${prop}`, value);
  const t = document.createElement('template');
  t.innerHTML = html;
  for (const el of t.content.querySelectorAll(tag)) if (how === 'attribute') el.setAttribute(attr, value); else el.removeAttribute(attr);
  stage.append(t.content);
  const all = (root: ParentNode): Element[] => [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.shadowRoot ? all(el.shadowRoot) : [])]);
  for (let i = 0; i < 2; i++) {
    await Promise.all(all(stage).map((el) => (el as unknown as { updateComplete?: Promise<unknown> }).updateComplete));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }
  // Every picture has arrived (or failed) first: one that arrived after the loops were stopped started its fade then,
  // and was read part way (seen on CI: pm-image at 0.80 with the attribute, 0.58 with the theme).
  const pictures = all(stage).filter((el): el is HTMLImageElement => el instanceof HTMLImageElement);
  // The fixture compares settled styles, even for a lazy image outside the viewport.
  for (const img of pictures) img.loading = 'eager';
  await Promise.race([Promise.all(pictures.map((img) => (img.complete ? null : new Promise((r) => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }); })))), new Promise((r) => setTimeout(r, 5000))]);
  await Promise.all(all(stage).map((el) => (el as unknown as { updateComplete?: Promise<unknown> }).updateComplete));
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  // A loop (a picture's loading pulse) is read at its start; what fades in as it arrives is read once it is there.
  for (const a of document.getAnimations()) if (!Number.isFinite(a.effect?.getComputedTiming().endTime)) { a.pause(); a.currentTime = 0; }
  await Promise.race([Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 2000))]);
  // An image in a shadow root can start its opacity transition after the document snapshot.
  // Finish that transition on the image before sampling either version of the component.
  for (const img of pictures) for (const animation of img.getAnimations()) {
    if (animation instanceof CSSTransition && animation.transitionProperty === 'opacity') animation.finish();
  }
  // And a loop that started meanwhile (once the picture arrived) is read at its start too.
  for (const a of document.getAnimations()) if (!Number.isFinite(a.effect?.getComputedTiming().endTime)) { a.pause(); a.currentTime = 0; }
  const PROPS = ['display', 'visibility', 'opacity', 'color', 'background-color', 'background-image', 'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
    'border-top-style', 'border-bottom-style', 'border-top-color', 'border-bottom-color', 'border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius',
    'outline-style', 'outline-width', 'outline-color', 'outline-offset', 'box-shadow', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'font-size', 'font-weight', 'line-height',
    'width', 'height', 'gap', 'translate', 'scale', 'content'];
  // Opacity to a hundredth: a picture's loading pulse can be a frame apart between two renders, and no eye sees less.
  const look = (el: Element, pseudo?: string) => { const s = getComputedStyle(el, pseudo); return PROPS.map((p) => (p === 'opacity' ? Number(s.opacity).toFixed(2) : s.getPropertyValue(p))).join('|'); };
  const path = (el: Element) => { const parts: string[] = []; for (let e: Element | null = el; e && e !== stage; e = e.parentElement ?? ((e.getRootNode() as ShadowRoot).host ?? null)) parts.unshift(e.localName + (e.getAttribute('part') ? `[part=${e.getAttribute('part')}]` : '')); return parts.join(' > '); };
  return all(stage).map((el, i) => `${i} ${path(el)}\n  ${look(el)}\n  ::before ${look(el, '::before')}\n  ::after ${look(el, '::after')}`);
}, { html, tag, name, prop, attr, value, how });

describe('a theme default draws as the same attribute', () => {
  test('the elements with props of their own a theme sets (variant, size) are known', async () => {
    const themed = await page.evaluate((tags) => tags.filter((tag) => ((customElements.get(tag) as unknown as { themed?: readonly string[] } | undefined)?.themed ?? []).length), TAGS);
    expect(themed.sort()).toEqual(['pm-badge', 'pm-button', 'pm-tabs', 'pm-tag']);
  });

  // Every element that takes defaults: each of its own themed props with every value, its tone (the context prop an
  // element most often reads itself), and one more of the shared context props (mirrored the same way for every
  // element by PmElement; taken in turn, so each is tried on a fifth of the elements), with their last value (`pill`,
  // `spacious`, `info`…), which differs most from what is drawn unset.
  TAGS.forEach((tag, n) => {
    test(`${tag}: the same computed styles from the attribute and from the theme`, async () => {
      const own = await page.evaluate((tag) => {
        const ctor = customElements.get(tag) as unknown as { componentName?: string; themed?: readonly string[] } | undefined;
        return ctor?.componentName ? { name: ctor.componentName, themed: [...(ctor.themed ?? [])] } : null;
      }, tag);
      if (!own) return;
      const attrs = MANIFEST.components.find((c) => c.tag === tag)?.attributes ?? [];
      const context = ['tone', CONTEXT[1 + (n % (CONTEXT.length - 1))]];
      const tried = attrs.filter((a) => (own.themed.includes(a.property) || context.includes(a.property)) && a.values?.length)
        .flatMap((a) => (own.themed.includes(a.property) ? a.values! : [a.values!.at(-1)!]).map((value) => ({ prop: a.property, attr: a.name, value })));
      expect(tried.length).toBeGreaterThan(0);
      const html = CATALOG.find((e) => e.tag === tag)?.demo ?? `<${tag}></${tag}>`;
      const differ: string[] = [];
      for (const { prop, attr, value } of tried) {
        const a = await draw(html, tag, own.name, prop, attr, value, 'attribute');
        const b = await draw(html, tag, own.name, prop, attr, value, 'theme');
        const first = a.findIndex((line, i) => line !== b[i]);
        if (first >= 0 || a.length !== b.length) differ.push(`${prop}=${value}:\n attribute ${a[first] ?? '(nothing)'}\n theme     ${b[first] ?? '(nothing)'}`);
      }
      expect(differ).toEqual([]);
    });
  });
});

test('the title of what an element draws follows the theme\'s headings: font, weight, leading and tracking', async () => {
  // A line that names a day, a group or a row, or stands bold over a message, is text and no title.
  const TEXT = ['pm-alert-title', 'pm-calendar-title', 'pm-listbox-title', 'pm-kanban-title', 'pm-list-heading', 'pm-nav-heading', 'pm-notify-day', 'pm-notify-item-title', 'pm-scheduler h3'];
  const tab = await still.newPage();
  await tab.goto(`http://localhost:${server.port}/tests/fixtures/theme-follow.html`);
  await tab.waitForFunction(() => !!customElements.get('pm-button'));
  const found: Record<string, string[]> = {};
  for (const { demo } of CATALOG.filter((c) => !c.childOf)) {
    await tab.evaluate((html) => {
      document.body.innerHTML = html;
      for (const el of document.querySelectorAll('pm-dialog, pm-drawer, pm-notification-center, pm-cookie-consent')) Object.assign(el, { open: true });
    }, demo);
    await updated(tab);
    for (const [title, still] of await tab.evaluate((TEXT) => {
      const all = (root: ParentNode, host = ''): [Element, string][] => [...root.querySelectorAll('*')].flatMap((el) => [[el, host], ...(el.shadowRoot ? all(el.shadowRoot, el.localName) : [])]);
      const name = (el: Element) => el.classList[0] ?? el.localName;
      const titles = all(document.body).filter(([el, host]) => host && (/^h[1-6]$/.test(el.localName) || el.role === 'heading' || /-(title|heading)$/.test(name(el))) && !TEXT.includes(name(el)) && !TEXT.includes(`${host} ${name(el)}`));
      const read = () => titles.map(([el]) => { const { fontFamily, fontWeight, lineHeight, letterSpacing, fontSize } = getComputedStyle(el); return { font: fontFamily, weight: fontWeight, leading: (parseFloat(lineHeight) / parseFloat(fontSize)).toFixed(2), tracking: letterSpacing }; });
      const before = read();
      document.documentElement.style.cssText = '--pm-font-display: serif; --pm-heading-weight: 350; --pm-heading-leading: 2; --pm-heading-tracking: 0.2em';
      const after = read();
      document.documentElement.style.cssText = '';
      return titles.map(([el, host], i): [string, string[]] => [`${host} ${name(el)}`, Object.entries(after[i] ?? {}).filter(([name, value]) => value === Reflect.get(before[i] ?? {}, name)).map(([name]) => name)]);
    }, TEXT)) (found[title] ??= []).push(...still);
  }
  await tab.close();
  expect(Object.keys(found).length).toBeGreaterThan(11);
  expect(Object.entries(found).filter(([, still]) => still.length)).toEqual([]);
});

describe('tabs draw one mark on the chosen tab', () => {
  /** Runs in the page: how many marks the chosen tab of the tabs in #marks shows (underline, pill, indicator). */
  const marks = (p: Page) => p.evaluate(() => {
    const tabs = document.querySelector('#marks pm-tabs')!;
    const tab = tabs.querySelector('pm-tab[aria-selected="true"]')!;
    const list = tabs.shadowRoot!.querySelector('.pm-tablist')!;
    const seen = (s: CSSStyleDeclaration) => s.display !== 'none' && s.visibility !== 'hidden' && parseFloat(s.opacity) > 0;
    const clear = (c: string) => c === 'transparent' || /rgba\(.*,\s*0\)$/.test(c) || /\/\s*0\)$/.test(c);
    const line = (s: CSSStyleDeclaration) => ['Top', 'Right', 'Bottom', 'Left'].some((e) => parseFloat(s.getPropertyValue(`border-${e.toLowerCase()}-width`)) > 0 && !clear(s.getPropertyValue(`border-${e.toLowerCase()}-color`)));
    const after = getComputedStyle(tab, '::after');
    const own = getComputedStyle(tab);
    const ind = getComputedStyle(list, '::before');
    const found: string[] = [];
    if (after.content !== 'none' && seen(after) && line(after)) found.push('underline');
    if (!clear(own.backgroundColor) || (own.outlineStyle !== 'none' && parseFloat(own.outlineWidth) > 0 && !clear(own.outlineColor))) found.push('pill');
    if (list.hasAttribute('data-indicator') && ind.content !== 'none' && seen(ind) && (line(ind) || !clear(ind.backgroundColor))) found.push('indicator');
    return found;
  });

  for (const [style, attrs, theme] of [
    ['underline', '', ''], ['pills', ' variant="pills"', ''], ['pills from the theme', '', 'pills'], ['vertical', ' orientation="vertical"', ''],
  ] as const) {
    for (const motion of ['reduce', 'no-preference'] as const) {
      test(`${style} (${motion === 'reduce' ? 'reduced motion' : 'moving'}): one mark, chosen at first and after a change`, async () => {
        const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 }, reducedMotion: motion });
        const p = await ctx.newPage();
        await p.goto(`http://localhost:${server.port}/tests/fixtures/theme-follow.html`);
        await p.evaluate(([attrs, theme]) => {
          const box = document.getElementById('marks')!;
          if (theme) box.style.setProperty('--pm-default-tabs-variant', theme);
          box.innerHTML = `<pm-tabs label="Docs"${attrs}><pm-tab>One</pm-tab><pm-tab>Two</pm-tab><pm-tab>Three</pm-tab><pm-tab-panel>1</pm-tab-panel><pm-tab-panel>2</pm-tab-panel><pm-tab-panel>3</pm-tab-panel></pm-tabs>`;
        }, [attrs, theme] as const);
        await elementsDefined(p);
        await updated(p); await settle(p);
        expect(await marks(p)).toHaveLength(1);
        await p.locator('#marks pm-tab').nth(2).click();
        // While it moves the indicator is the one mark (or the new tab's own fades in): never two at once. Once there
        // the tab's own mark takes over.
        expect((await marks(p)).length).toBeLessThanOrEqual(1);
        await updated(p); await settle(p);
        expect(await marks(p)).toHaveLength(1);
        await ctx.close();
      });
    }
  }
});

/** Each navigation element, with its current item: markup, and where to find the item and the list it is in. */
const NAVS: { name: string; html: string; item: string; list: string; track: boolean; bar: 'v' | 'h'; reason?: string }[] = [
  { name: 'toc', html: '<nav class="pm-toc"><a href="#a">Install</a><a href="#b" aria-current="location">Options</a><a href="#c">Events</a></nav>', item: 'a[aria-current]', list: '.pm-toc', track: true, bar: 'v' },
  { name: 'side nav', html: '<pm-nav label="Docs" presentation="list" style="inline-size: 16rem"><pm-nav-group label="Guide"><pm-nav-item href="#1" label="One"></pm-nav-item><pm-nav-item href="#2" label="Two" current></pm-nav-item><pm-nav-item href="#3" label="Three"></pm-nav-item></pm-nav-group></pm-nav>', item: 'pm-nav-item[current] >>> .pm-nav-link', list: 'pm-nav-group >>> [role="list"]', track: true, bar: 'v' },
  { name: 'top nav', html: '<pm-nav label="Main" presentation="top"><pm-nav-item href="#1" label="One"></pm-nav-item><pm-nav-item href="#2" label="Two" current></pm-nav-item></pm-nav>', item: 'pm-nav-item[current] >>> .pm-nav-link', list: '', track: false, bar: 'h' },
  { name: 'tab bar', html: '<pm-nav label="Main" presentation="bar" style="inline-size: 24rem"><pm-nav-item href="#1" label="One" icon="home"></pm-nav-item><pm-nav-item href="#2" label="Two" icon="inbox" current></pm-nav-item></pm-nav>', item: 'pm-nav-item[current] >>> .pm-nav-icon', list: '', track: false, bar: 'h' },
  { name: 'tabs', html: '<pm-tabs label="Docs"><pm-tab>One</pm-tab><pm-tab>Two</pm-tab><pm-tab-panel>1</pm-tab-panel><pm-tab-panel>2</pm-tab-panel></pm-tabs>', item: 'pm-tab[aria-selected="true"]', list: 'pm-tabs >>> .pm-tablist', track: true, bar: 'h' },
  { name: 'vertical tabs', html: '<pm-tabs label="Docs" orientation="vertical"><pm-tab>One</pm-tab><pm-tab>Two</pm-tab><pm-tab-panel>1</pm-tab-panel><pm-tab-panel>2</pm-tab-panel></pm-tabs>', item: 'pm-tab[aria-selected="true"]', list: 'pm-tabs >>> .pm-tablist', track: true, bar: 'v' },
  { name: 'site header nav', html: '<nav class="pm-site-nav"><a href="#1">Docs</a><a href="#2" aria-current="page">Blog</a></nav>', item: 'a[aria-current]', list: '', track: false, bar: 'h' },
  { name: 'menu of places', html: '<div class="pm-menu" role="menu" style="position: static; display: grid"><a role="menuitem" href="#1">v0.9</a><a role="menuitem" href="#2" aria-current="true">v1.0</a></div>', item: 'a[aria-current]', list: '', track: false, bar: 'v' },
  { name: 'list', html: '<pm-list label="Inbox"><pm-list-item heading="One" interactive></pm-list-item><pm-list-item heading="Two" interactive selected></pm-list-item></pm-list>', item: 'pm-list-item[selected] >>> .pm-list-item', list: '', track: false, bar: 'v' },
  { name: 'tree', html: '<pm-tree label="Files"><pm-tree-item label="src" value="src"></pm-tree-item><pm-tree-item label="docs" value="docs" selected></pm-tree-item></pm-tree>', item: 'pm-tree-item[selected] >>> .pm-tree-row', list: '', track: false, bar: 'v' },
];

/** Runs in the page: the marks the current item shows (a bar, a fill), whether the fill is raised (has an edge), and the track's width. */
const markOf = (p: Page, sel: { item: string; list: string }) => p.evaluate(({ item, list }) => {
  const find = (path: string): Element | null => path.split(' >>> ').reduce<Element | Document | ShadowRoot | null>((root, part) => {
    const el = root?.querySelector(part) ?? null;
    return el && part !== path.split(' >>> ').at(-1) ? (el.shadowRoot ?? el) : el;
  }, document.getElementById('navs')) as Element | null;
  const el = find(item);
  if (!el) return { error: `no ${item}` };
  const clear = (c: string) => c === 'transparent' || /rgba\(.*,\s*0\)$/.test(c) || /\/\s*0\)$/.test(c) || /^color\(.* \/ 0\)$/.test(c);
  const box = list ? find(list) : null;
  const ind = box?.hasAttribute('data-indicator') ? getComputedStyle(box, '::before') : null;
  const marks = new Set<string>();
  // Where each bar runs (v: along the list's side, h: under the item), a bar drawn by an inset shadow on a rounded box
  // (it bends with the corner), and a fill's corner.
  const bars = new Set<string>();
  let bent = false;
  let corner = -1;
  let edge = false;
  const looks = [getComputedStyle(el), getComputedStyle(el, '::before'), getComputedStyle(el, '::after'), ...(ind ? [ind] : [])];
  for (const [i, s] of looks.entries()) {
    const pseudo = i > 0;
    if (pseudo && (s.content === 'none' || s.display === 'none' || parseFloat(s.opacity) === 0)) continue;
    const w = parseFloat(s.width); const h = parseFloat(s.height);
    if (pseudo && (w === 0 || h === 0)) continue;
    if (!clear(s.backgroundColor)) {
      const bar = pseudo && (w <= 4 || h <= 4);
      marks.add(bar ? 'bar' : 'fill');
      if (bar) bars.add(w <= 4 ? 'v' : 'h');
      else corner = Math.max(corner, parseFloat(s.borderTopLeftRadius) || 0);
    }
    for (const side of ['top', 'right', 'bottom', 'left']) if (parseFloat(s.getPropertyValue(`border-${side}-width`)) > 0 && !clear(s.getPropertyValue(`border-${side}-color`)) && s.getPropertyValue(`border-${side}-style`) !== 'none') { marks.add('bar'); bars.add(side === 'top' || side === 'bottom' ? 'h' : 'v'); }
    for (const sh of s.boxShadow === 'none' ? [] : s.boxShadow.split(/,(?![^(]*\))/)) {
      const lens = (sh.replace(/(rgba?|oklab|oklch|color|color-mix)\([^)]*\)/g, '').match(/-?[\d.]+px/g) ?? []).map(parseFloat);
      const color = /(rgba?|oklab|oklch|color)\([^)]*\)/.exec(sh)?.[0] ?? '';
      if (!sh.includes('inset') || clear(color)) continue;
      if ((lens[0] ?? 0) !== 0 || (lens[1] ?? 0) !== 0) {
        marks.add('bar'); bars.add((lens[0] ?? 0) !== 0 ? 'v' : 'h');
        if ((parseFloat(s.borderTopLeftRadius) || 0) > 0 || (parseFloat(s.borderTopRightRadius) || 0) > 0) bent = true;
      }
      else if ((lens[3] ?? 0) > 0) edge = true;
    }
  }
  const b = box ? getComputedStyle(box) : null;
  const track = b ? Math.max(parseFloat(b.borderInlineStartWidth) || 0, parseFloat(b.borderBlockEndWidth) || 0, parseFloat(b.borderInlineEndWidth) || 0) : 0;
  // The surface's press resolved in the item's place, and the shadows the item and its marks draw.
  const probe = document.createElement('i');
  probe.style.boxShadow = 'var(--pm-sf-line-press)';
  (el.parentNode ?? document.body).appendChild(probe);
  const press = getComputedStyle(probe).boxShadow;
  probe.remove();
  return { marks: [...marks].sort(), bars: [...bars], bent, corner, edge, track, press, shadows: looks.map((l) => l.boxShadow) };
}, sel);

describe('every navigation element marks where you are the theme\'s one way', () => {
  for (const mark of ['track', 'bar', 'soft', 'pill', 'pressed'] as const) {
    test(`${mark}: one mark of that kind on each element's current item`, async () => {
      const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 }, reducedMotion: 'reduce' });
      const p = await ctx.newPage();
      await p.goto(`http://localhost:${server.port}/tests/fixtures/theme-follow.html`);
      await p.evaluate(([mark, html]) => {
        const box = document.getElementById('navs')!;
        box.setAttribute('data-current-mark', mark);
        box.innerHTML = html;
      }, [mark, NAVS.map((n) => `<section>${n.html}</section>`).join('')] as const);
      await elementsDefined(p);
      await updated(p); await settle(p);
      const want = mark === 'track' || mark === 'bar' ? ['bar'] : ['fill'];  // pressed: the fill (this page is flat: no press)
      const wrong: string[] = [];
      for (const [i, n] of NAVS.entries()) {
        const got = await markOf(p, { item: `section:nth-child(${i + 1}) ${n.item}`, list: n.list ? `section:nth-child(${i + 1}) ${n.list}` : '' });
        if ('error' in got) { wrong.push(`${n.name}: ${got.error}`); continue; }
        if (JSON.stringify(got.marks) !== JSON.stringify(want)) wrong.push(`${n.name}: ${got.marks.join(' + ') || 'no mark'}, not ${want[0]}`);
        if ((mark === 'pill') !== got.edge) wrong.push(`${n.name}: ${got.edge ? 'an edge' : 'no edge'} on ${mark}`);
        // A bar runs along the list's side in a column (a vertical tab, a menu), under the item in a row; straight.
        if (want[0] === 'bar' && JSON.stringify(got.bars) !== JSON.stringify([n.bar])) wrong.push(`${n.name}: bar ${got.bars.join(' + ') || 'none'}, not ${n.bar}`);
        if (got.bent) wrong.push(`${n.name}: the bar bends with the item's rounded corner`);
        // A fill takes the control corner, as every control's does.
        if (want[0] === 'fill' && got.corner <= 0) wrong.push(`${n.name}: a square fill`);
        if (n.track && (mark === 'track') !== got.track > 0) wrong.push(`${n.name}: track ${got.track}px on ${mark}`);
      }
      expect(wrong).toEqual([]);
      await ctx.close();
    });
  }
  test('pressed: on neumorphic the current item of each element is pressed in as the surface presses a key that is on', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 }, reducedMotion: 'reduce' });
    const p = await ctx.newPage();
    await p.goto(`http://localhost:${server.port}/tests/fixtures/theme-follow.html`);
    await p.evaluate((html) => {
      const box = document.getElementById('navs')!;
      box.setAttribute('data-current-mark', 'pressed');
      box.setAttribute('data-surface', 'neumorphic');
      box.innerHTML = html;
    }, NAVS.map((n) => `<section>${n.html}</section>`).join(''));
    await elementsDefined(p);
    await updated(p); await settle(p);
    const wrong: string[] = [];
    for (const [i, n] of NAVS.entries()) {
      const got = await markOf(p, { item: `section:nth-child(${i + 1}) ${n.item}`, list: n.list ? `section:nth-child(${i + 1}) ${n.list}` : '' });
      if ('error' in got) { wrong.push(`${n.name}: ${got.error}`); continue; }
      if (got.press === 'none') wrong.push(`${n.name}: the neumorphic surface draws no press here`);
      // The item, or the moving indicator that marks it in its place, draws the surface's press.
      else if (!got.shadows.includes(got.press)) wrong.push(`${n.name}: ${got.shadows.join(' | ')}, not the surface's press`);
    }
    expect(wrong).toEqual([]);
    await ctx.close();
  });
});


/**
 * Boxes that clip what is in them (they scroll), with something to focus at each edge: the first thing in them, the
 * last, and ones as wide as they are. Each is focused as the keyboard would, and its ring (its box grown by the
 * ring's width and offset, where the ring is outside it) must lie inside every box around it that clips.
 */
const CLIPS: { name: string; html: string; open?: string }[] = [
  { name: 'docs page list (a picker first)', html: `<div class="pm-docs" style="--pm-docs-top: 0px"><aside class="pm-docs-nav" aria-label="Docs"><pm-combobox label="Version" options='["0.9","1.0"]' value="1.0"></pm-combobox><pm-nav label="Docs"><pm-nav-group label="Guide">${Array.from({ length: 30 }, (_, i) => `<pm-nav-item href="#${i}" label="Page ${i}"></pm-nav-item>`).join('')}</pm-nav-group></pm-nav><button class="pm-button" type="button">Last</button></aside><article class="pm-docs-main"><p>Text</p></article></div>` },
  { name: 'contents column', html: `<div class="pm-docs" style="--pm-docs-top: 0px"><aside class="pm-docs-nav" aria-label="Docs"><a href="#x">x</a></aside><article class="pm-docs-main"><p>Text</p></article><aside class="pm-docs-toc" aria-label="On this page"><nav class="pm-toc">${Array.from({ length: 40 }, (_, i) => `<a href="#s${i}">Section ${i}</a>`).join('')}</nav><button class="pm-button" type="button">Top</button></aside></div>` },
  { name: 'app side', html: `<div class="pm-app" style="block-size: 30rem; min-block-size: 0"><aside class="pm-app-side" style="block-size: 30rem"><button class="pm-button" type="button" style="inline-size: 100%">First</button><pm-nav label="Main">${Array.from({ length: 20 }, (_, i) => `<pm-nav-item href="#${i}" label="Item ${i}"></pm-nav-item>`).join('')}</pm-nav><button class="pm-button" type="button" style="inline-size: 100%">Last</button></aside><main class="pm-app-main"></main></div>` },
  { name: 'scroll area', html: `<div class="pm-scroll-area" style="--pm-scroll-height: 10rem; inline-size: 20rem"><button class="pm-button" type="button" style="inline-size: 100%">First</button>${'<p>Line</p>'.repeat(12)}<input class="pm-input" aria-label="Last" style="inline-size: 100%"></div>` },
  { name: 'carousel', html: '<pm-carousel label="Slides" style="inline-size: 30rem"><a class="pm-card" href="#1" style="display: block; padding: 1rem">One</a><a class="pm-card" href="#2" style="display: block; padding: 1rem">Two</a><a class="pm-card" href="#3" style="display: block; padding: 1rem">Three</a></pm-carousel>' },
  { name: 'dialog body', html: '<pm-dialog label="Edit" open><pm-input label="First"></pm-input>' + '<p>Text</p>'.repeat(30) + '<button class="pm-button" type="button" style="inline-size: 100%">Last</button></pm-dialog>' },
  { name: 'menu', html: '<pm-button id="mb">Menu</pm-button><pm-menu for="mb" label="Actions">' + Array.from({ length: 12 }, (_, i) => `<button role="menuitem" type="button">Action ${i}</button>`).join('') + '</pm-menu>', open: 'pm-menu' },
  { name: 'tabs row', html: '<pm-tabs label="Many" style="inline-size: 20rem">' + Array.from({ length: 10 }, (_, i) => `<pm-tab>Tab number ${i}</pm-tab>`).join('') + Array.from({ length: 10 }, (_, i) => `<pm-tab-panel>${i}</pm-tab-panel>`).join('') + '</pm-tabs>' },
];

/** Runs in the page: every focusable thing in #clips (in light and shadow trees), focused in turn; those whose ring is cut. */
const ringsCut = (p: Page) => p.evaluate(async () => {
  const all = (root: ParentNode): Element[] => [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.shadowRoot ? all(el.shadowRoot) : [])]);
  const focusable = all(document.getElementById('clips')!).filter((el): el is HTMLElement => el instanceof HTMLElement && el.matches('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"]), [role="menuitem"], [role="tab"]') && !el.closest('[hidden], [inert]') && el.getClientRects().length > 0);
  const up = (el: Element): Element | null => el.parentElement ?? (el.parentNode instanceof ShadowRoot ? el.parentNode.host : null) ?? (el.assignedSlot ?? null);
  const parentOf = (el: Element): Element | null => el.assignedSlot ?? up(el);
  const cut: string[] = [];
  for (const el of focusable) {
    el.focus({ focusVisible: true } as FocusOptions);
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    // The ring is on the focused element or on a part around it that shows its focus (a field's box).
    let ringed: Element | null = null;
    for (let at: Element | null = el, i = 0; at && i < 4; i++, at = parentOf(at)) { const s = getComputedStyle(at); if (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) { ringed = at; break; } }
    // No ring: it shows its focus by its fill (a menu's items), and nothing of it can be cut.
    if (!ringed) continue;
    // The ring grows into place (outline-offset is in the state transition): read where it ends.
    await Promise.all(ringed.getAnimations().map((a) => a.finished.catch(() => {})));
    const s = getComputedStyle(ringed);
    const grow = Math.max(0, parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset));
    const r = ringed.getBoundingClientRect();
    const ring = { top: r.top - grow, left: r.left - grow, bottom: r.bottom + grow, right: r.right + grow };
    for (let box = parentOf(ringed); box && box !== document.body; box = parentOf(box)) {
      const b = getComputedStyle(box);
      if (b.overflowX === 'visible' && b.overflowY === 'visible') continue;
      if (b.display === 'contents') continue;
      const c = box.getBoundingClientRect();
      const clip = { top: c.top + parseFloat(b.borderTopWidth), left: c.left + parseFloat(b.borderLeftWidth), bottom: c.top + parseFloat(b.borderTopWidth) + box.clientHeight, right: c.left + parseFloat(b.borderLeftWidth) + box.clientWidth };
      const over = [ring.top < clip.top - 0.5 && 'top', ring.left < clip.left - 0.5 && 'left', ring.bottom > clip.bottom + 0.5 && 'bottom', ring.right > clip.right + 0.5 && 'right'].filter(Boolean);
      // Scrolled out of the box is not cut: only an edge the box cannot scroll any further toward.
      const scrolls = (side: string) => (side === 'top' ? box.scrollTop > 0 : side === 'bottom' ? box.scrollTop + box.clientHeight < box.scrollHeight - 1 : side === 'left' ? box.scrollLeft !== 0 : Math.abs(box.scrollLeft) + box.clientWidth < box.scrollWidth - 1);
      const really = over.filter((side) => !(b.overflowX !== 'hidden' && b.overflowX !== 'clip' && b.overflowY !== 'hidden' && scrolls(side as string)));
      if (really.length) cut.push(`${el.localName}${el.className ? `.${String(el.className).split(' ')[0]}` : ''} "${(el.textContent ?? el.getAttribute('aria-label') ?? '').trim().slice(0, 20)}": cut at the ${really.join(', ')} by ${box.localName}.${String(box.className).split(' ')[0]}`);
    }
  }
  return cut;
});

describe('a box that clips keeps room for the focus ring of what is at its edges', () => {
  for (const c of CLIPS) {
    test(c.name, async () => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const p = await ctx.newPage();
      await p.goto(`http://localhost:${server.port}/tests/fixtures/theme-follow.html`);
      await p.evaluate((html) => { document.getElementById('clips')!.innerHTML = html; }, c.html);
      await elementsDefined(p);
      if (c.open) await p.evaluate((sel) => { const el = document.querySelector(sel) as HTMLElement & { show?: () => void; open?: boolean }; if (typeof el.show === 'function') el.show(); else el.togglePopover?.(true); }, c.open);
      await updated(p); await settle(p);
      expect(await ringsCut(p)).toEqual([]);
      await ctx.close();
    });
  }
});

/**
 * A size is a size: every value of an element's `size` (and `compact`, `dense`) changes its measures and density, never
 * its corner role, border width or colours. Each part drawn at one size is compared with the same part at the default.
 */
describe('a size changes measures, never corners, borders or colours', () => {
  const LOOK = ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius',
    'border-top-width', 'border-bottom-width', 'border-top-color', 'border-bottom-color', 'background-color', 'color'];
  const parts = (html: string) => page.evaluate(async ({ html, LOOK }) => {
    const stage = document.getElementById('stage')!;
    stage.replaceChildren();
    stage.removeAttribute('style');
    const t = document.createElement('template');
    t.innerHTML = html;
    stage.append(t.content);
    const all = (root: ParentNode): Element[] => [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.shadowRoot ? all(el.shadowRoot) : [])]);
    for (let i = 0; i < 2; i++) {
      await Promise.all(all(stage).map((el) => (el as unknown as { updateComplete?: Promise<unknown> }).updateComplete));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
    const path = (el: Element) => { const p: string[] = []; for (let e: Element | null = el; e && e !== stage; e = e.parentElement ?? ((e.getRootNode() as ShadowRoot).host ?? null)) p.unshift(e.localName + (e.className && typeof e.className === 'string' ? `.${e.className.split(' ')[0]}` : '')); return p.join(' > '); };
    const seen = new Map<string, number>();
    return Object.fromEntries(all(stage).filter((el) => el.getBoundingClientRect().width > 0).map((el) => {
      const key = path(el); const n = seen.get(key) ?? 0; seen.set(key, n + 1);
      const s = getComputedStyle(el);
      return [`${key} #${n}`, LOOK.map((p) => `${p}: ${s.getPropertyValue(p)}`).join('; ')];
    }));
  }, { html, LOOK });

  for (const c of MANIFEST.components) {
    const sizes = c.attributes.filter((a) => ['size', 'compact', 'dense'].includes(a.name) && (a.values?.length || a.type === 'boolean'));
    if (!sizes.length) continue;
    test(`${c.tag}: every size keeps its corners, borders and colours`, async () => {
      const demo = CATALOG.find((e) => e.tag === c.tag)?.demo ?? `<${c.tag}></${c.tag}>`;
      // The demo with no size written (the default), and with one.
      const plain = demo.replace(new RegExp(`(<${c.tag}[^>]*?)\\s(?:${sizes.map((s) => s.name).join('|')})(?:="[^"]*")?(?=[\\s>/])`, 'g'), '$1');
      const set = (attr: string, value: string | null) => plain.replace(new RegExp(`<${c.tag}(?=[\\s>])`, 'g'), `<${c.tag} ${attr}${value === null ? '' : `="${value}"`}`);
      const base = await parts(plain);
      const differ: string[] = [];
      for (const a of sizes) {
        for (const value of a.values?.length ? a.values : [null]) {
          const got = await parts(set(a.name, value));
          for (const [key, look] of Object.entries(got)) {
            if (key in base && base[key] !== look) differ.push(`${a.name}${value === null ? '' : `=${value}`} ${key}\n  default ${base[key]}\n  sized   ${look}`);
          }
        }
      }
      expect(differ.slice(0, 6)).toEqual([]);
    });
  }
});

/**
 * One field look: a native select, pm-select, pm-combobox, an input and a search field side by side at each size have
 * the same height, inline padding, border, corners and fill, and focused the same ring.
 */
describe('every field draws the same box', () => {
  const FIELDS = {
    'input.pm-input': (s: string) => `<input class="pm-input" data-size="${s}" aria-label="Name" value="Text">`,
    'select.pm-select': (s: string) => `<select class="pm-select" data-size="${s}" aria-label="Pick"><option>Text</option></select>`,
    'pm-input': (s: string) => `<pm-input size="${s}" label="Name" hide-label value="Text"></pm-input>`,
    'pm-input search': (s: string) => `<pm-input size="${s}" type="search" label="Find" hide-label value="Text"></pm-input>`,
    'pm-select': (s: string) => `<pm-select size="${s}" label="Pick" hide-label options='["Text","Other"]' value="Text"></pm-select>`,
    'pm-combobox': (s: string) => `<pm-combobox size="${s}" label="Pick" hide-label options='["Text","Other"]' value="Text"></pm-combobox>`,
  } as const;
  const BOX = ['height', 'border-top-width', 'border-top-color', 'border-top-left-radius', 'background-color'];
  const RING = ['outline-style', 'outline-width', 'outline-color', 'outline-offset'];
  for (const size of ['xs', 'sm', 'md', 'lg', 'xl']) {
    test(`size ${size}`, async () => {
      await page.evaluate((html) => { const s = document.getElementById('stage')!; s.removeAttribute('style'); s.innerHTML = html; }, Object.values(FIELDS).map((f) => `<div class="row">${f(size)}</div>`).join(''));
      await elementsDefined(page);
      await updated(page); await settle(page);
      const looks: Record<string, string> = {};
      for (const [i, name] of Object.keys(FIELDS).entries()) {
        // The box a field draws: the element itself, or the part in its shadow root that has the border.
        const box = await page.evaluateHandle((i) => {
          const el = document.querySelectorAll('#stage > .row')[i]!.firstElementChild!;
          const inner = el.shadowRoot ? [...el.shadowRoot.querySelectorAll('*')].find((x) => x.matches('.pm-input, .pm-select, .pm-combobox')) : el;
          return inner ?? el;
        }, i);
        const read = (keys: string[]) => box.evaluate((el, keys) => { const s = getComputedStyle(el as Element); return keys.map((k) => `${k} ${s.getPropertyValue(k)}`).join('; '); }, keys);
        // Where its text starts, from the box's edge: the box's padding, or its own and that of the field inside it.
        const inset = await box.evaluate((el) => {
          const e = el as Element;
          const field = e.matches('input, select, button') ? e : e.querySelector('input:not([type="hidden"]), select, button') ?? e;
          const f = getComputedStyle(field);
          return `text inset ${Math.round(field.getBoundingClientRect().left + parseFloat(f.borderLeftWidth) + parseFloat(f.paddingLeft) - e.getBoundingClientRect().left)}`;
        });
        const rest = `${await read(BOX)}; ${inset}`;
        await page.keyboard.press('Escape');
        await page.evaluate((i) => { (document.activeElement as HTMLElement | null)?.blur(); }, i);
        await page.locator('#stage > .row').nth(i).locator('input, select, button, [role="combobox"]').first().focus();
        await page.keyboard.press('Shift');
        await updated(page); await settle(page);
        looks[name] = `${rest} | ${await read(RING)}`;
      }
      const first = looks['input.pm-input'];
      expect(Object.entries(looks).filter(([, l]) => l !== first).map(([n, l]) => `${n}: ${l}\n  input.pm-input: ${first}`)).toEqual([]);
    });
  }
});

/**
 * What a script focuses so a screen reader starts there (a page's title after a client-side page change, tabindex=-1)
 * shows the focus ring after the keyboard, not after a click: a ring round the title after every click was noise.
 */
describe('a ring for a script\'s focus after the keyboard only', () => {
  const ring = (p: Page) => p.evaluate(() => { const s = getComputedStyle(document.querySelector('#title')!); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0; });
  const mount = async (p: Page) => {
    await p.goto(`http://localhost:${server.port}/tests/fixtures/theme-follow.html`);
    await p.evaluate(() => {
      document.getElementById('stage')!.innerHTML = '<pm-button>An element</pm-button><a id="go" href="#next">Next page</a><h1 id="title" tabindex="-1">Next page</h1>';
      // A client router: the link's page is shown and its title focused, the link gone. Focused as one the browser
      // would draw a ring on (focusVisible): what decides is how the person moved, not the browser's guess.
      document.getElementById('go')!.addEventListener('click', (e) => { e.preventDefault(); const a = e.currentTarget as HTMLElement; requestAnimationFrame(() => { a.remove(); document.getElementById('title')!.focus({ focusVisible: true } as FocusOptions); }); });
    });
    await elementsDefined(p);
  };
  test('after a click: no ring', async () => {
    const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
    const p = await ctx.newPage();
    await mount(p);
    await p.click('#go');
    await p.waitForFunction(() => document.activeElement?.id === 'title');
    expect(await ring(p)).toBe(false);
    await ctx.close();
  });
  test('after the keyboard: the ring', async () => {
    const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
    const p = await ctx.newPage();
    await mount(p);
    await p.focus('#go');
    await p.keyboard.press('Enter');
    await p.waitForFunction(() => document.activeElement?.id === 'title');
    expect(await ring(p)).toBe(true);
    await ctx.close();
  });
});

test('mounted controls follow stylesheet changes and keep explicit variants', async () => {
  const overlay = await page.addStyleTag({ content: ':root { --pm-default-button-variant: solid }' });
  try {
    await page.evaluate(() => {
      const root = document.createElement('section');
      root.id = 'theme-swap';
      root.innerHTML = '<pm-button>A</pm-button><pm-button variant="outline">B</pm-button>';
      document.body.append(root);
    });
    await page.waitForSelector('#theme-swap pm-button[data-variant="solid"]');
    await overlay.evaluate((style) => { style.textContent = ':root { --pm-default-button-variant: soft }'; });
    await page.waitForSelector('#theme-swap pm-button[data-variant="soft"]', { timeout: 3000 });
    expect(await page.locator('#theme-swap pm-button').evaluateAll((els) => els.map((el) => el.getAttribute('data-variant')))).toEqual(['soft', 'outline']);
  } finally {
    await page.evaluate(() => document.getElementById('theme-swap')?.remove());
    await overlay.evaluate((el) => el.parentNode?.removeChild(el));
  }
});

test('head preloads and unrelated themes leave mounted defaults alone while stylesheet edits still update them', async () => {
  const result = await page.evaluate(async () => {
    const button = document.createElement('pm-button');
    const other = document.createElement('div');
    const preload = document.createElement('link');
    preload.rel = 'modulepreload';
    const style = document.createElement('style');
    const rule = document.createTextNode('pm-button { --pm-default-button-variant: ghost }');
    style.append(rule);
    const original = CSSStyleDeclaration.prototype.getPropertyValue;
    let reads = 0;
    try {
      document.body.append(button, other);
      await new Promise(requestAnimationFrame);
      const variant = () => button.getAttribute('data-variant');
      const before = variant();
      CSSStyleDeclaration.prototype.getPropertyValue = function (property) {
        if (property === '--pm-default-button-variant') reads++;
        return original.call(this, property);
      };
      document.head.append(preload);
      await Promise.resolve();
      preload.remove();
      await Promise.resolve();
      const preloads = reads;
      other.setAttribute('data-theme', 'preview');
      await new Promise(requestAnimationFrame);
      const unrelated = reads - preloads;
      document.head.append(style);
      await Promise.resolve();
      const added = variant();
      rule.data = 'pm-button { --pm-default-button-variant: link }';
      await Promise.resolve();
      const edited = variant();
      style.remove();
      await Promise.resolve();
      return { preloads, unrelated, added, edited, restored: variant() === before };
    } finally {
      CSSStyleDeclaration.prototype.getPropertyValue = original;
      style.remove();
      button.remove();
      other.remove();
      preload.remove();
    }
  });
  expect(result).toEqual({ preloads: 0, unrelated: 0, added: 'ghost', edited: 'link', restored: true });
});

test('a mounted component follows scoped class and inline defaults across a shadow host', async () => {
  const sheet = await page.addStyleTag({ content: '.local-theme { --pm-default-button-variant: link }' });
  const parent = page.locator('#local-defaults');
  try {
    await page.evaluate(() => {
      const section = document.createElement('section');
      section.id = 'local-defaults';
      const panel = section.appendChild(document.createElement('div')).attachShadow({ mode: 'open' });
      panel.innerHTML = '<pm-button>First</pm-button><pm-button variant="outline">Last</pm-button>';
      document.body.append(section);
    });
    const buttons = parent.locator('pm-button');
    const variants = async () => {
      await updated(page);
      return buttons.evaluateAll((controls) => controls.map((el) => el.getAttribute('data-variant')));
    };
    const initial = await variants();
    await parent.evaluate((el) => el.classList.add('local-theme'));
    expect(await variants()).toEqual(['link', 'outline']);
    await parent.evaluate((el) => el.style.setProperty('--pm-default-button-variant', 'ghost'));
    expect(await variants()).toEqual(['ghost', 'outline']);
    await buttons.first().evaluate((el) => el.setAttribute('variant', 'soft'));
    await parent.evaluate((el) => el.style.removeProperty('--pm-default-button-variant'));
    expect(await variants()).toEqual(['soft', 'outline']);
    await buttons.first().evaluate((el) => el.removeAttribute('variant'));
    expect(await variants()).toEqual(['link', 'outline']);
    await parent.evaluate((el) => el.classList.remove('local-theme'));
    expect(await variants()).toEqual(initial);
  } finally {
    await parent.evaluate((el) => el.remove());
    await sheet.evaluate((el) => el.parentNode?.removeChild(el));
  }
});

test('new siblings resolve their defaults together before painting or reflecting values', async () => {
  const rendered = await page.evaluate(async () => {
    const scope = document.createElement('section');
    scope.style.setProperty('--pm-default-button-variant', 'link');
    const controls = Array.from({ length: 12 }, () => scope.appendChild(document.createElement('pm-button')));
    // Computed styles are live. Count the property reads, including reads through a reused declaration.
    const original = CSSStyleDeclaration.prototype.getPropertyValue;
    const seen = new Set<CSSStyleDeclaration>();
    let interleaved = false;
    try {
      CSSStyleDeclaration.prototype.getPropertyValue = function (property) {
        if (property === '--pm-default-button-variant' && !seen.has(this)) {
          seen.add(this);
          if (controls.some((button) => button.hasAttribute('data-variant'))) interleaved = true;
        }
        return original.call(this, property);
      };
      document.body.append(scope);
      await new Promise(requestAnimationFrame);
      return {
        reads: seen.size,
        interleaved,
        correct: controls.every((el) => el.dataset.variant === 'link'),
      };
    } finally {
      CSSStyleDeclaration.prototype.getPropertyValue = original;
      scope.remove();
    }
  });
  expect(rendered).toEqual({ reads: 12, interleaved: false, correct: true });
});

test('an override set between the first and second sibling updates wins over the shared read', async () => {
  const result = await page.evaluate(async () => {
    const group = document.body.appendChild(document.createElement('section'));
    group.style.setProperty('--pm-default-button-variant', 'link');
    const first = document.createElement('pm-button');
    const second = document.createElement('pm-button');
    group.append(first);
    queueMicrotask(() => second.setAttribute('variant', 'outline'));
    group.append(second);
    await new Promise(requestAnimationFrame);
    group.remove();
    return [first.dataset.variant, second.dataset.variant];
  });
  expect(result).toEqual(['link', 'outline']);
});

test('a projected control follows a changed slot and its new theme scope', async () => {
  const values = await page.evaluate(async () => {
    const parent = document.createElement('div');
    const root = parent.attachShadow({ mode: 'open' });
    const slot = root.appendChild(document.createElement('slot'));
    slot.style.setProperty('--pm-default-button-variant', 'link');
    const alt = root.appendChild(document.createElement('slot'));
    alt.name = 'alt';
    alt.style.setProperty('--pm-default-button-variant', 'ghost');
    const child = parent.appendChild(document.createElement('pm-button'));
    document.body.append(parent);
    const values = [];
    for (const change of [
      () => {},
      () => { child.slot = 'alt'; },
      () => alt.style.setProperty('--pm-default-button-variant', 'soft'),
    ]) {
      change();
      await new Promise(requestAnimationFrame);
      values.push(child.dataset.variant);
    }
    parent.remove();
    return values;
  });
  expect(values).toEqual(['link', 'ghost', 'soft']);
});

test('initial slot assignment and unchanged language or theme do not repaint controls', async () => {
  const result = await page.evaluate(async () => {
    const root = document.createElement('section');
    root.lang = 'en';
    root.dir = 'ltr';
    root.innerHTML = `<pm-divider>or</pm-divider><pm-banner><b slot="icon">!</b></pm-banner>
      <pm-indicator><button>Mailbox</button></pm-indicator><pm-timeline-item><i slot="icon">A</i></pm-timeline-item>
      <pm-list-item><b slot="start">A</b><button slot="swipe-end">Save</button></pm-list-item>
      <pm-nav><pm-nav-item label="Home"><span slot="icon">+</span></pm-nav-item></pm-nav>
      <pm-button>Send</pm-button><pm-toolbar tone="accent"></pm-toolbar>`;
    const renders: Record<string, number> = {};
    for (const el of root.querySelectorAll('*')) {
      if (!('render' in el) || typeof el.render !== 'function') continue;
      const render = el.render.bind(el);
      renders[el.localName] = 0;
      el.render = () => { renders[el.localName] = (renders[el.localName] ?? 0) + 1; return render(); };
    }
    const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    document.body.append(root);
    await frame();
    const first = { ...renders };
    const toolbar = root.querySelector('pm-toolbar')!;
    const changes = new MutationObserver(() => {});
    changes.observe(toolbar, { attributes: true });
    Reflect.set(toolbar, 'tone', 'accent');
    const writes = changes.takeRecords().length;
    changes.disconnect();
    root.lang = 'en';
    root.dir = 'ltr';
    await frame();
    const unchanged = { ...renders };
    root.querySelector('pm-divider')!.replaceChildren();
    root.querySelector('pm-nav-item')!.append(document.createElement('pm-nav-item'));
    root.querySelector('pm-list-item [slot=start]')!.remove();
    await frame();
    const reacts = root.querySelector('pm-divider')?.shadowRoot?.querySelector('[data-empty]') !== null
      && !!root.querySelector('pm-nav-item')?.shadowRoot?.querySelector('button')
      && root.querySelector('pm-list-item')?.shadowRoot?.querySelector('[part=start]')?.hasAttribute('hidden');
    root.remove();
    return { first, unchanged, writes, reacts };
  });
  expect(result.first).toEqual(Object.fromEntries(['divider', 'banner', 'indicator', 'timeline-item', 'list-item', 'nav', 'nav-item', 'button'].map((name) => ['pm-' + name, 1])));
  expect(result.unchanged).toEqual(result.first);
  expect(result.writes).toBe(0);
  expect(result.reacts).toBe(true);
});
