import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';

// Use the workspace's Fyrqo install without adding Lit Labs to its regular app or bundle.
const example = join(import.meta.dir, '../../examples/fyrqo');

/** Build a document-only page. Only trusted, already escaped Lit output crosses this boundary. */
export async function staticPage(fragment: string, client: Blob, foundation: Blob) {
  const root = mkdtempSync(join(example, '.ssr-'));
  try {
    const write = (path: string, content: string | Blob) => Bun.write(join(root, path), content);
    await write('package.json', '{"private":true,"type":"module"}');
    await write('tsconfig.json', Bun.file(join(example, 'tsconfig.json')));
    await write('fyrqo.config.ts', `
      import { staticAdapter } from 'fyrqo/adapters/static'
      import { defineConfig } from 'fyrqo/config'
      export default defineConfig({
        adapter: staticAdapter(),
        app: { head: '<link rel="stylesheet" href="/foundation.css"><script type="module" src="/client.js"></script>' },
      })
    `);
    await write('src/fragment.ts', `export const fragment = ${JSON.stringify(fragment)}`);
    await write('src/routes/+page.tsx', `
      import { fragment } from '../fragment'
      export const head = { title: 'Upload' }
      export default function Page() {
        return <main innerHTML={fragment} />
      }
    `);
    await write('public/client.js', client);
    await write('public/foundation.css', foundation);
    const build = Bun.spawnSync([process.execPath, join(example, 'node_modules/fyrqo/bin/fyrqo.ts'), 'build'], {
      cwd: root, stdout: 'pipe', stderr: 'pipe',
    });
    assert.equal(build.exitCode, 0, build.stdout.toString() + build.stderr.toString());
    const dist = join(root, 'dist/static');
    const html = await Bun.file(join(dist, 'index.html')).text();
    assert.ok(html.includes(fragment), 'Fyrqo must preserve shadow templates and Lit hydration markers');
    for (const file of ['client.js', 'foundation.css']) assert.ok(await Bun.file(join(dist, file)).exists());
    return html;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
