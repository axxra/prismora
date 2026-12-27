/**
 * The docs highlighter must never change the code it colours: for every component demo and template in every
 * framework, the highlighted HTML decodes back to exactly the source text, and markup is recognised as such.
 */
import { describe, expect, test } from 'bun:test';
import { CATALOG, FRAMEWORKS, snippet } from '../packages/elements/src/catalog';
import { PATTERNS } from '../packages/elements/src/patterns';
import { type Lang, detectLang, highlight } from '../packages/elements/src/highlight';

const ENTITIES: Readonly<Record<string, string>> = { lt: '<', gt: '>', amp: '&' };
/** The highlighter's text: tags out, then its three entities decoded in one pass. */
const decode = (html: string) => html.split(/<[^>]*>/).join('').replace(/&(lt|gt|amp);/g, (_m, n: string) => ENTITIES[n] ?? '');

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
    expect(detectLang("import { Button } from '@prismora/elements/react';")).toBe('js');
    expect(detectLang('.pm-button { color: red; }')).toBe('css');
    expect(detectLang('{ "mcpServers": { "prismora": { "command": "npx" } } }')).toBe('json');
    expect(detectLang('<script lang="ts">\n  let n = 0;\n</script>\n<Button />')).toBe('markup');
  });
  test('escapes markup so code can never inject HTML', () => {
    expect(highlight('<img src=x onerror="alert(1)">')).not.toContain('<img');
    expect(highlight('</code><script>alert(1)</script>', 'text')).not.toContain('<script');
  });
});

describe('docs highlighter on hostile input', () => {
  test('an unclosed tag with many empty values finishes at once (no exponential backtracking)', () => {
    const code = `<A ${'!="" '.repeat(40)}`;
    const start = performance.now();
    expect(decode(highlight(code, 'markup'))).toBe(code);
    expect(performance.now() - start).toBeLessThan(200);
  });
  test('a text ten times as long takes about ten times as long, also when nothing in it ends', () => {
    const units = ['/*', '`\\', '"\\', '\\"', "'\\", 'a', 'a-', '1', '\n', ' \n', 'a:', '<!--', '<script>', '<style>', '<a', '<a b', '{', '{{'];
    /** The shortest of some times, or the first below `enough`: a longer one may be another program's. */
    const time = (code: string, lang: Lang, enough = 0) => {
      let least = Infinity;
      for (let tries = 0; tries < 4 && least > enough; tries++) {
        const start = performance.now();
        highlight(code, lang);
        least = Math.min(least, performance.now() - start);
      }
      return least;
    };
    const slow: string[] = [];
    for (const lang of ['markup', 'js', 'css', 'shell', 'json'] as const) {
      for (const unit of units) {
        const long = (letters: number) => unit.repeat(Math.ceil(letters / unit.length));
        const most = Math.max(100, 30 * time(long(4000), lang));
        const took = time(long(40_000), lang, most);
        if (took > most) slow.push(`${lang} ${JSON.stringify(unit)}: ${Math.round(took)} ms`);
      }
    }
    expect(slow).toEqual([]);
  }, 60_000);
  test('script and style blocks are found in any case, and with spaces or attributes before the closing >', () => {
    // Their content is coloured as JS or CSS (`let` a keyword, `color` a property), not left as text.
    for (const [code, inner] of [['<SCRIPT>let a = 1</SCRIPT\t\n x>', '<span class="t-k">let</span>'], ['<Style>a { color: red }</style >', '<span class="t-a">color</span>']] as const) {
      const out = highlight(code, 'markup');
      expect(decode(out)).toBe(code);
      expect(out).toContain(inner);
    }
  });
  test('a comment ends where a browser ends it, also at --!>', () => {
    for (const end of ['-->', '--!>']) {
      const out = highlight(`<!-- a ${end}<b>x</b>`, 'markup');
      expect(out).toContain(`<span class="t-c">&lt;!-- a ${end.replaceAll('>', '&gt;')}</span>`);
      expect(out).toContain('<span class="t-x">b</span>');
    }
  });
});
