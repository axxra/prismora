/**
 * Template gallery thumbnails: a WebP screenshot of every page template in light and dark, written to
 * apps/site/static/thumbs (committed, because the site's host builds without a browser) and copied into the current
 * site build. The gallery shows these images instead of booting a live preview for every template.
 *
 *   bun run build:thumbs          needs the built site (apps/site/build) and Chrome
 *
 * manifest.json records a hash of each template's markup; tests/seo.test.ts fails when a template changed without
 * its thumbnails being rebuilt.
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { PATTERNS } from '../packages/elements/src/patterns';
import { SITE_BUILD, serve } from '../tests/serve';

export const THUMB_DIR = join(import.meta.dir, '../apps/site/static/thumbs');
export const THUMB_MODES = ['light', 'dark'] as const;
/** Rendered at a desktop viewport, stored at half size (sharp on 2× screens for a ~320 px card). */
const VIEW = { width: 1280, height: 800 };
const OUT = { width: 640, height: 400 };

export const thumbHash = (html: string) => createHash('sha256').update(html).digest('hex').slice(0, 16);

if (import.meta.main) {
  if (!existsSync(join(SITE_BUILD, 'examples'))) throw new Error('Build the site first: cd apps/site && bun run build');
  mkdirSync(THUMB_DIR, { recursive: true });
  const server = serve(SITE_BUILD);
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', headless: true });
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  // Chrome encodes WebP itself: draw the screenshot on a canvas at the output size.
  const encoder = await ctx.newPage();
  await encoder.goto(`http://localhost:${server.port}/robots.txt`);
  const manifest: Record<string, string> = {};
  let bytes = 0;
  for (const p of PATTERNS) {
    for (const mode of THUMB_MODES) {
      await page.goto(`http://localhost:${server.port}/examples/${p.id}/preview?mode=${mode}`);
      await page.addStyleTag({ content: '*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; } ::-webkit-scrollbar { display: none; }' });
      await page.waitForFunction(() => [...document.querySelectorAll('*')].every((el) => !el.localName.startsWith('pm-') || customElements.get(el.localName)));
      await page.waitForTimeout(500);
      const png = (await page.screenshot({ type: 'png' })).toString('base64');
      const webp = await encoder.evaluate(async ({ png, w, h }) => {
        const img = new Image();
        img.src = `data:image/png;base64,${png}`;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const c = canvas.getContext('2d')!;
        c.imageSmoothingQuality = 'high';
        c.drawImage(img, 0, 0, w, h);
        return canvas.toDataURL('image/webp', 0.82).split(',')[1]!;
      }, { png, w: OUT.width, h: OUT.height });
      const buf = Buffer.from(webp, 'base64');
      bytes += buf.length;
      writeFileSync(join(THUMB_DIR, `${p.id}-${mode}.webp`), buf);
    }
    manifest[p.id] = thumbHash(p.html);
  }
  writeFileSync(join(THUMB_DIR, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  cpSync(THUMB_DIR, join(SITE_BUILD, 'thumbs'), { recursive: true });
  await browser.close();
  server.stop(true);
  console.log(`thumbs: ${PATTERNS.length} templates × ${THUMB_MODES.length} modes, ${(bytes / 1024).toFixed(0)} KB total`);
}
