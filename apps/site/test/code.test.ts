import { pageHeadings } from '../src/lib/headings';
/**
 * Rules for the site's own code that no type check catches: how its stylesheets are scoped, that every selector in
 * them is one a browser keeps, and that its TypeScript does not switch the type check off. Each failure says which
 * file to edit.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { Glob } from 'bun';
import { withoutComments } from '../../../tools/css-rules.ts';

const SRC = join(import.meta.dir, '../src');
const cssFiles = [...new Glob('**/*.css').scanSync(SRC)].sort();
const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');
const code = (css: string) => withoutComments(css);

describe('site stylesheets', () => {
  test('a component\'s stylesheet is one @scope block that stops at other components', () => {
    for (const rel of cssFiles.filter((f) => f !== 'site.css')) {
      const css = code(read(rel));
      // `:is(.s-x, .s-x *)` reached into every component nested inside (a page's `.chip` styled the hero's cards).
      expect(/:is\(\.s-[a-z0-9-]+, \.s-[a-z0-9-]+ \*\)/.test(css), `${rel}: scope it with @scope (.s-…) to (…), not :is(.s-…, .s-… *)`).toBe(false);
      const scopes = [...css.matchAll(/@scope \((\.s-[a-z0-9-]+)\) to \(([^{]+)\) \{/g)];
      expect(scopes.length, `${rel}: one @scope block for the component's own class`).toBe(1);
      const [, own, limit] = scopes[0]!;
      expect(limit!.trim(), `${rel}: the scope stops at any other component's root`).toBe(`:is([class^="s-"], [class*=" s-"]):not(${own})`);
    }
  });

  test('no selector ends in a combinator inside :is() (the browser drops the whole rule)', () => {
    for (const rel of cssFiles) {
      const bad = [...code(read(rel)).matchAll(/:is\([^()]*[+>~]\s*\)/g)].map((m) => m[0]);
      expect(bad, `${rel}: finish the selector inside :is(), e.g. :is(.a > .b)`).toEqual([]);
    }
  });

  test('site.css names only its own classes (site-…), Prismora\'s (pm-…) and components by their scope (s-…)', () => {
    const classes = [...new Set([...code(read('site.css')).matchAll(/\.([a-z][a-z0-9-]*)/g)].map((m) => m[1]!))];
    const other = classes.filter((c) => !/^(site|pm|s)-/.test(c));
    // A global `.wide-only` hid the generator's own `.wide-only` buttons between 40 and 60rem.
    expect(other, `${relative(process.cwd(), join(SRC, 'site.css'))}: prefix global classes with site-`).toEqual([]);
  });
});

describe('site code', () => {
  test('no type is switched off: no any, no as never, no as unknown as', () => {
    // A typed helper says what a value is (refTo, bindTo, a type guard for what comes from storage or a message);
    // these casts only silence the check, and the next change behind them goes unchecked too.
    // `: any` as a type (before `,` `;` `)` `=` `|` `&` `[` `>` or the line's end), not in prose ("CSS: any subtree").
    const loose = /\bas never\b|\bas unknown as\b|:\s*any(?=\s*(?:[,;)=|&[\]>]|$))|<any>|Record<string, any>/g;
    const files = [...new Glob('**/*.{ts,tsx}').scanSync(SRC)].filter((f) => !f.startsWith('lib/generated/')).sort();
    const found = files.flatMap((rel) => read(rel).split('\n').flatMap((line, i) => [...line.matchAll(loose)].map((m) => `${rel}:${i + 1}: ${m[0]}`)));
    expect(found, 'Give these a real type (see src/lib/reactive.ts for refTo and bindTo)').toEqual([]);
  });
});

describe('site pages', () => {
  test('contents links exclude headings in code samples', () => {
    const page = '<h2 id="real">Real</h2><Code code={`<h2>Sample</h2>`} /><h3>More</h3>';
    expect(pageHeadings(page).map((h) => h.id)).toEqual(['real', 'more']);
  });
  // The page's outline is what the contents column and a screen reader show: numbered steps that sit at the level of
  // the heading introducing them read as sections of their own.
  test('numbered steps are one level under the heading that introduces them', () => {
    // A heading's text may start inside an element (<code>, <a>): skip the opening tags, not strip markup.
    const numbered = (text: string) => /^\s*(?:<[a-z][^>]*>\s*)*\d+\.\s/i.test(text);
    const found: string[] = [];
    for (const file of [...new Glob('routes/**/*.tsx').scanSync(SRC)].sort()) {
      const headings = [...readFileSync(join(SRC, file), 'utf8').matchAll(/<h([2-6])\b[^>]*>([\s\S]*?)<\/h\1>/g)]
        .map((m) => ({ level: Number(m[1]), text: m[2]! }));
      headings.forEach((h, i) => {
        if (!numbered(h.text) || (i > 0 && numbered(headings[i - 1]!.text))) return;
        const intro = headings[i - 1];
        if (intro && intro.level >= h.level) found.push(`${file}: h${h.level} "${h.text.trim()}" under h${intro.level} "${intro.text.trim()}"`);
      });
    }
    expect(found).toEqual([]);
  });
});
