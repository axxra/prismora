/**
 * A page with Trusted Types takes text as HTML only from the policies it names (src/trusted-html.ts). Text that goes
 * around the policy still works on every other page, so it would only show where tests/trusted-types.test.ts looks.
 */
import { expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(import.meta.dir, '../src');
const TAKES_HTML = /\.(?:innerHTML|outerHTML|srcdoc) = |(?:parseFromString|insertAdjacentHTML|createContextualFragment|setHTMLUnsafe|document\.write)\(|'insertHTML', false, /g;

test('the elements give the browser text as HTML only through the policy', () => {
  const found: string[] = [];
  const around: string[] = [];
  for (const file of readdirSync(SRC, { recursive: true }).map(String).filter((f) => f.endsWith('.ts'))) {
    readFileSync(join(SRC, file), 'utf8').split('\n').forEach((line, i) => {
      for (const place of line.matchAll(TAKES_HTML)) {
        found.push(file);
        if (!line.slice(place.index + place[0].length).startsWith('trustedHtml(')) around.push(`${file}:${i + 1}`);
      }
    });
  }
  expect(around).toEqual([]);
  expect([...new Set(found)].sort()).toEqual(['block-editor/content.ts', 'block-editor/document.ts', 'components/editor.ts', 'editor/content.ts', 'table-core.ts']);
});
