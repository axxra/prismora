import { expect, test } from 'bun:test';
import { posix } from 'node:path';
import { FRAMEWORKS, snippet } from '@prismora/elements/catalog';
import { PATTERNS } from '@prismora/elements/patterns';
import { supportFiles } from '../src/lib/server/template-files';

test('the page of a template shows every file that its files import', () => {
  for (const { id, source, data, behavior } of PATTERNS) {
    if (!source) continue;
    const files = supportFiles(id);
    const names = files.map((f) => f.name);
    const pages = FRAMEWORKS.map((fw) => ({ name: `page of ${fw}`, code: snippet(source, fw, 'Page', { data, behavior: !!behavior, from: `./prismora/${id}` }) }));
    for (const { name, code } of [...pages, ...files]) {
      const imports = [...code.matchAll(/ from '(\.\.?\/[^']+)'/g)].map(([, path = '']) => `${posix.join(posix.dirname(name), path)}.ts`);
      for (const path of imports) expect(names, `${id}: ${name} imports ${path}`).toContain(path);
      if (name.startsWith('page')) expect(imports.length, `${id}: ${name}`).toBeGreaterThan(0);
    }
  }
});
