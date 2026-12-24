/**
 * A page with one template in it, built by the suite from the sources: the elements, the template's markup and its
 * behaviour. Unlike a preview of the site it lets a test look at the sample requests (every function of a `data.ts` that
 * gives a promise) and say what they answer: `window.asked` holds the name and the arguments of each, and while
 * `window.refused` is true each fails, as a request does without a connection. With a list in `window.held` each waits
 * there until the test calls its `answer()` or `refuse()`, in any order.
 */
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PATTERNS } from '../packages/elements/src/patterns';
import { serve } from './serve';

const ROOT = join(import.meta.dir, '..');
const PATTERNS_DIR = join(ROOT, 'packages/elements/src/patterns');
/** An exported function that gives a promise, up to its opening brace. */
const REQUEST = /^export (?:async )?function (\w+).*\): Promise<.*> \{$/gm;
declare global { interface Window { refused?: boolean; asked?: { name: string; args: unknown[] }[]; held?: { name: string; answer: () => Promise<void>; refuse: () => void }[] } }

/** The sample requests of each template, by the names of their functions: `{ contact: ['send'] }`. */
export const REQUESTS: Record<string, string[]> = Object.fromEntries(readdirSync(PATTERNS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).flatMap((d) => {
  const names = [...readFileSync(join(PATTERNS_DIR, d.name, 'data.ts'), 'utf8').matchAll(REQUEST)].map((m) => m[1] ?? '');
  return names.length ? [[d.name, names]] : [];
}));

const SCRIPT = '<script type="module" src="/templates-entry.js"></script>';
const HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,"><title>Template</title><link rel="stylesheet" href="/prismora.css"></head><body><div id="root" class="pm-contents"></div>${SCRIPT}</body></html>`;

/**
 * Build the page and serve it: `url('contact')`, `url('contact', 'still')`. `drawn('contact')` is the same page as a
 * server sends it, with the template in its HTML and without the script: a test adds `/templates-entry.js` when it
 * wants the elements to start. `stop()` when the suite ends.
 */
export async function templatePage(): Promise<{ url: (id: string, query?: string) => string; drawn: (id: string) => string; stop: () => void }> {
  const dir = mkdtempSync(join(tmpdir(), 'prismora-templates-'));
  const built = await Bun.build({
    entrypoints: [join(import.meta.dir, 'fixtures/templates-entry.ts')],
    outdir: dir,
    target: 'browser',
    define: { 'process.env.NODE_ENV': '"production"' },
    conditions: ['production'],
    plugins: [{
      name: 'requests-that-fail',
      setup(build) {
        build.onLoad({ filter: /[\\/]patterns[\\/][a-z-]+[\\/]data\.ts$/ }, ({ path }) => ({
          loader: 'ts',
          contents: readFileSync(path, 'utf8').replace(REQUEST, (line, name: string) => `${line}
  const held = window.held;
  if (held) return new Promise((give, fail) => held.push({
    name: '${name}',
    answer: async () => { window.held = undefined; const given = ${name}(...arguments); window.held = held; give(given); await given; },
    refuse: () => fail(new TypeError('Failed to fetch')),
  }));
  (window.asked ??= []).push({ name: '${name}', args: [...arguments].map((a) => (a instanceof FormData ? [...a] : a)) });
  if (window.refused) return Promise.reject(new TypeError('Failed to fetch'));`),
        }));
      },
    }],
  });
  if (!built.success) throw new Error(built.logs.map(String).join('\n'));
  copyFileSync(join(ROOT, 'packages/elements/css/dist/prismora.css'), join(dir, 'prismora.css'));
  writeFileSync(join(dir, 'index.html'), HTML);
  for (const { id, html } of PATTERNS) writeFileSync(join(dir, `${id}.html`), HTML.replace(SCRIPT, '').replace('</div></body>', () => `${html}</div></body>`));
  const server = serve(dir);
  return {
    url: (id, query) => `http://localhost:${server.port}/?id=${id}${query ? `&${query}` : ''}`,
    drawn: (id) => `http://localhost:${server.port}/${id}.html?id=${id}`,
    stop: () => { server.stop(true); rmSync(dir, { recursive: true, force: true }); },
  };
}
