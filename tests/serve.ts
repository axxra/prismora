/** Tiny static server for built playgrounds / site (module scripts need http, not file://). */
import { readdirSync, statSync } from 'node:fs';
import { join, normalize, relative } from 'node:path';

/** The static docs site build. */
export const SITE_BUILD = join(import.meta.dir, '../apps/site/build');

/** Every prerendered page of a static build as a route ("/", "/docs/theming", …), excluding 404 and _app. */
export function sitePages(build = SITE_BUILD, dir = build): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === '_app' ? [] : sitePages(build, p);
    if (!f.endsWith('.html') || f === '404.html') return [];
    return [`/${relative(build, p).replace(/\.html$/, '').replace(/(^|\/)index$/, '')}`];
  });
}

export function serve(dir: string, port = 0) {
  return Bun.serve({
    port,
    async fetch(req) {
      const url = new URL(req.url);
      let path = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
      if (path.endsWith('/')) path += 'index.html';
      let file = Bun.file(join(dir, path));
      if (!(await file.exists())) file = Bun.file(join(dir, `${path}.html`));
      if (!(await file.exists())) file = Bun.file(join(dir, path, 'index.html'));
      return (await file.exists()) ? new Response(file) : new Response('Not found', { status: 404 });
    },
  });
}

/**
 * Frees the page's memory between navigations. Chrome collects lazily, so a suite that walks every site page in one
 * tab can grow past a memory cap (CI containers, capped local runs) although nothing leaks. Call every few pages.
 */
export async function collectGarbage(page: { context(): { newCDPSession(p: unknown): Promise<{ send(m: string): Promise<unknown>; detach(): Promise<void> }> } }): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('HeapProfiler.collectGarbage');
  await cdp.detach();
}
