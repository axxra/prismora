/**
 * The docs highlighter must never change the code it colours: for every component demo and template in every
 * framework, the highlighted HTML decodes back to exactly the source text, and markup is recognised as such.
 */
import { describe, expect, test } from 'bun:test';
import { CATALOG, FRAMEWORKS, snippet } from '../packages/elements/src/catalog';
import { PATTERNS } from '../packages/elements/src/patterns';
import { detectLang, highlight } from '../packages/elements/src/highlight';

const decode = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

describe('docs highlighter', () => {
  test('keeps every character of every demo and template, in every framework', () => {
    const bad: string[] = [];
    const sources = [...CATALOG.map((e) => [e.tag, e.demo] as const), ...PATTERNS.map((p) => [p.id, p.html] as const)];
    for (const [name, html] of sources) {
      for (const fw of FRAMEWORKS) {
        const code = fw === 'html' ? html : snippet(html, fw);
        const out = highlight(code);
        if (decode(out) !== code) bad.push(`${name} (${fw})`);
        if (!/<span class="t-/.test(out)) bad.push(`${name} (${fw}): nothing highlighted`);
      }
    }
    expect(bad).toEqual([]);
  });
  test('detects the language of typical snippets', () => {
    expect(detectLang('npx @prismora/cli init --yes')).toBe('shell');
    expect(detectLang('<pm-button>Save</pm-button>')).toBe('markup');
    expect(detectLang("import { Button } from '@prismora/react';")).toBe('js');
    expect(detectLang('.pm-button { color: red; }')).toBe('css');
    expect(detectLang('{ "mcpServers": { "prismora": { "command": "npx" } } }')).toBe('json');
    expect(detectLang('<script lang="ts">\n  let n = 0;\n</script>\n<Button />')).toBe('markup');
  });
  test('escapes markup so code can never inject HTML', () => {
    expect(highlight('<img src=x onerror="alert(1)">')).not.toContain('<img');
    expect(highlight('</code><script>alert(1)</script>', 'text')).not.toContain('<script');
  });
});
