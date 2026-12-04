/**
 * Gallery thumbnails: a WebP screenshot of every page template and of every component's demo, in light and dark,
 * written to apps/site/static/thumbs (committed, because the site's host builds without a browser) and copied into
 * the current site build. The galleries show these images instead of booting a live preview for every card.
 *
 *   bun run build:thumbs               both; needs the built site (apps/site/build) and Chrome
 *   bun run build:thumbs templates     only the page templates
 *   bun run build:thumbs components    only the components
 *   bun run build:thumbs components button,dialog    only these components
 *
 * Each manifest.json records a hash of the markup a picture was made from; tests/seo.test.ts fails when a template
 * or a component demo changed without its thumbnails being rebuilt.
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { SITE_SURFACE } from '../apps/site/src/lib/themes';
import { CATALOG } from '../packages/elements/src/catalog';
import { PATTERNS } from '../packages/elements/src/patterns';
import { SITE_BUILD, serve } from '../tests/serve';

export const THUMB_DIR = join(import.meta.dir, '../apps/site/static/thumbs');
export const THUMB_MODES = ['light', 'dark'] as const;
/** Rendered at a desktop viewport, stored at half size (sharp on 2× screens for a ~320 px card). */
const VIEW = { width: 1280, height: 800 };
const OUT = { width: 640, height: 400 };

/**
 * The surface the pictures are taken on: the one the site is drawn on, so a card of the gallery looks like the page
 * it opens. It is part of the hash: when the site's surface changes, every picture is out of date and
 * tests/seo.test.ts says so.
 */
const SURFACE = SITE_SURFACE;

export const thumbHash = (html: string) => createHash('sha256').update(`${SURFACE}\n${html}`).digest('hex').slice(0, 16);

/** Component pictures live in their own folder, named like the component's page: `components/button-light.webp`. */
export const COMPONENT_THUMB_DIR = join(THUMB_DIR, 'components');
export const COMPONENT_THUMBS = CATALOG.filter((e) => !e.childOf).map((e) => ({ name: e.tag.replace(/^pm-/, ''), tag: e.tag, category: e.category, demo: e.demo }));
/**
 * The page a demo is pictured on. Most demos sit in a column the width of a form or a card, on a page just wide
 * enough that nothing switches to its phone layout: that keeps them large in the picture. Components that are a
 * whole region of a page (a table, a board, the app shell) get a desktop-wide page and all of its width.
 * The picture is then cut to the demo, see `frame`.
 */
const COLUMN_VIEW = { width: 800, height: 500 };
const WIDE_VIEW = { width: 1024, height: 640 };
const COLUMN = '34rem';
const WIDE = new Set(['pm-app', 'pm-data-table', 'pm-table', 'pm-scheduler', 'pm-kanban', 'pm-chart', 'pm-carousel', 'pm-transfer']);
/** Wide-page demos that read better narrower than the whole page: a short table keeps its columns but not all that air. */
const WIDE_COLUMN: Record<string, string> = { 'pm-table': '42rem' };
/** Demos that show the component several times, too tall together for one picture: the first one is pictured. */
const FIRST_ONLY = new Set(['pm-result']);
/** The two pages of plain CSS classes have no demo in the catalog: these stand for them, drawn on a component's preview page. */
const box = (text: string, more = '') => `<div class="pm-card" data-size="sm" style="${more}">${text}</div>`;
export const FOUNDATION_THUMBS = [
  { name: 'typography', demo: '<div class="pm-stack" style="--pm-gap: var(--pm-space-2); inline-size: 26rem"><span class="pm-eyebrow">Eyebrow</span><p class="pm-display" style="margin: 0">Display</p><p class="pm-heading" style="margin: 0">Heading for a section</p><p class="pm-lead" style="margin: 0">Lead text opens a page in a sentence or two.</p><p class="pm-caption" style="margin: 0">Caption · 12 March</p></div>' },
  { name: 'utilities', demo: `<div class="pm-stack" style="--pm-gap: var(--pm-space-3); inline-size: 28rem"><div class="pm-grid" style="--pm-grid-min: 6rem">${box('1')}${box('2')}${box('3')}</div><div class="pm-split" style="--pm-side: 9rem">${box('Sidebar', 'min-block-size: 7rem')}${box('Main content')}</div><div class="pm-cluster">${box('Wraps')}${box('when')}${box('full')}</div></div>` },
] as const;

/**
 * How a component gets into its picture when its demo is only a button that opens it: what to do first. Then the
 * whole page is pictured, because what opens is placed against the page, not inside the demo.
 */
const OPEN: Record<string, 'click' | 'menu' | 'hover'> = {
  'pm-dialog': 'click', 'pm-drawer': 'click', 'pm-popover': 'click', 'pm-menu': 'click', 'pm-toaster': 'click', 'pm-tour': 'click',
  'pm-context-menu': 'menu', 'pm-tooltip': 'hover',
};

if (import.meta.main) {
  if (!existsSync(join(SITE_BUILD, 'examples'))) throw new Error('Build the site first: cd apps/site && bun run build');
  const what = process.argv[2] ?? 'all';
  if (!['all', 'templates', 'components'].includes(what)) throw new Error('Usage: bun run build:thumbs [templates|components]');
  mkdirSync(COMPONENT_THUMB_DIR, { recursive: true });
  const server = serve(SITE_BUILD);
  const base = `http://localhost:${server.port}`;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', headless: true });
  const still = '*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; } ::-webkit-scrollbar { display: none; }';
  const defined = () => [...document.querySelectorAll('*')].every((el) => !el.localName.startsWith('pm-') || customElements.get(el.localName));
  // Chrome encodes WebP itself: draw the screenshot on a canvas at the output size.
  const encoderContext = await browser.newContext();
  const encoder = await encoderContext.newPage();
  await encoder.goto(`${base}/robots.txt`);
  const webp = async (png: Buffer) => Buffer.from(await encoder.evaluate(async ({ png, w, h }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const c = canvas.getContext('2d')!;
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/webp', 0.82).split(',')[1]!;
  }, { png: png.toString('base64'), w: OUT.width, h: OUT.height }), 'base64');

  if (what !== 'components') {
    const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const manifest: Record<string, string> = {};
    let bytes = 0;
    for (const p of PATTERNS) {
      for (const mode of THUMB_MODES) {
        await page.goto(`${base}/examples/${p.id}/preview?mode=${mode}&surface=${SURFACE}`);
        await page.addStyleTag({ content: still });
        await page.waitForFunction(defined);
        await page.waitForTimeout(500);
        const buf = await webp(await page.screenshot({ type: 'png' }));
        bytes += buf.length;
        writeFileSync(join(THUMB_DIR, `${p.id}-${mode}.webp`), buf);
      }
      manifest[p.id] = thumbHash(p.html);
    }
    writeFileSync(join(THUMB_DIR, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    await ctx.close();
    console.log(`thumbs: ${PATTERNS.length} templates × ${THUMB_MODES.length} modes, ${(bytes / 1024).toFixed(0)} KB total`);
  }

  if (what !== 'templates') {
    // Twice the pixels: a demo is cut out of the page, and small ones would be soft when enlarged to the card.
    const ctx = await browser.newContext({ viewport: COLUMN_VIEW, deviceScaleFactor: 2, reducedMotion: 'reduce' });
    let page = await ctx.newPage();
    let bytes = 0;
    const every = [...COMPONENT_THUMBS.map((c) => ({ ...c, page: c.name, own: false })), ...FOUNDATION_THUMBS.map((c) => ({ ...c, tag: '', page: 'button', own: true }))];
    // Named ones only (`components button,dialog`): the others keep their pictures and their place in the manifest.
    const only = process.argv[3]?.split(',');
    const all = only ? every.filter((c) => only.includes(c.name)) : every;
    if (only && all.length !== only.length) throw new Error(`No such component: ${only.filter((n) => !every.some((c) => c.name === n)).join(', ')}`);
    const manifestFile = join(COMPONENT_THUMB_DIR, 'manifest.json');
    const manifest: Record<string, string> = only && existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : {};
    for (const [n, c] of all.entries()) {
      // A fresh tab now and then: a hundred demos in one tab add up.
      if (n % 25 === 24) { await page.close(); page = await ctx.newPage(); }
      const wide = WIDE.has(c.tag);
      const view = wide ? WIDE_VIEW : COLUMN_VIEW;
      await page.setViewportSize(view);
      for (const mode of THUMB_MODES) {
        await page.goto(`${base}/components/${c.page}/preview?mode=${mode}&surface=${SURFACE}`);
        await page.addStyleTag({ content: `${still}${wide && !WIDE_COLUMN[c.tag] ? '' : ` .demo-content { max-inline-size: ${WIDE_COLUMN[c.tag] ?? COLUMN}; }`}${FIRST_ONLY.has(c.tag) ? ' .demo-content > :not(:first-child) { display: none; }' : ''}` });
        await page.waitForFunction(defined);
        await page.waitForTimeout(350);
        const demo = page.locator('.demo-content');
        if (c.own) await demo.evaluate((el, html) => { el.innerHTML = html; }, c.demo);
        const open = OPEN[c.tag];
        if (open === 'click') await demo.locator('pm-button, button').first().click();
        if (open === 'menu') await demo.locator('[tabindex]').first().click({ button: 'right' });
        if (open === 'hover') await demo.locator('button, pm-button').nth(1).hover();
        if (open) await page.waitForTimeout(700);
        // Text added just now may need a font file the page had not asked for yet.
        if (c.own) { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(400); }
        await page.evaluate(() => document.fonts.ready);
        const clip = open ? undefined : await page.evaluate(frame, view);
        const buf = await webp(await page.screenshot({ type: 'png', ...(clip && { clip }) }));
        bytes += buf.length;
        writeFileSync(join(COMPONENT_THUMB_DIR, `${c.name}-${mode}.webp`), buf);
      }
      manifest[c.name] = thumbHash(c.demo);
    }
    writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
    await ctx.close();
    console.log(`thumbs: ${all.length} components and foundations × ${THUMB_MODES.length} modes, ${(bytes / 1024).toFixed(0)} KB total`);
  }

  cpSync(THUMB_DIR, join(SITE_BUILD, 'thumbs'), { recursive: true });
  // `bun run preview` serves SvelteKit's own output folder, not the build: keep its copy current too.
  const served = join(import.meta.dir, '../apps/site/.svelte-kit/output/client');
  if (existsSync(served)) cpSync(THUMB_DIR, join(served, 'thumbs'), { recursive: true });
  await browser.close();
  server.stop(true);
}

/**
 * Runs in the page: the part of it to picture. The demo with room around it, in the card's 16:10 shape, never
 * narrower than the card it is shown in (so a single button is not blown up) and never larger than the page.
 */
function frame(view: { width: number; height: number }): { x: number; y: number; width: number; height: number } | undefined {
  const boxes = [...document.querySelectorAll('.demo-content > *')].map((el) => el.getBoundingClientRect()).filter((b) => b.width > 0 && b.height > 0);
  if (!boxes.length) return undefined;
  const left = Math.min(...boxes.map((b) => b.left)), right = Math.max(...boxes.map((b) => b.right));
  const top = Math.min(...boxes.map((b) => b.top)), bottom = Math.max(...boxes.map((b) => b.bottom));
  const room = 28;
  let width = Math.max(right - left + room * 2, 336);
  let height = width / 1.6;
  if (bottom - top + room * 2 > height) { height = bottom - top + room * 2; width = height * 1.6; }
  if (width > view.width) { width = view.width; height = view.height; }
  const x = Math.min(Math.max(0, (left + right) / 2 - width / 2), view.width - width);
  // A demo taller than the picture shows from its top.
  const y = bottom - top + room * 2 > height ? Math.max(0, top - room) : Math.min(Math.max(0, (top + bottom) / 2 - height / 2), Math.max(0, view.height - height));
  return { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) };
}
