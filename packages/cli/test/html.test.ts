import { describe, expect, test } from 'bun:test';
import { PATTERN_IDS, scaffoldPage, scaffoldShell } from '@prismora/mcp/tools';
import { browserModule, htmlDocument, withoutHtmlComments } from '../src/html';

test('a page without its comments: over lines, two on a line, and one that nothing closes', () => {
  expect(withoutHtmlComments('<a><!-- one\n<b> --><c><!----><d><!-- two --><e>')).toBe('<a><c><d><e>');
  expect(withoutHtmlComments("<!-- a -->const mark = '<!--'; <b>")).toBe("const mark = '<!--'; <b>");
  expect(withoutHtmlComments('<a>')).toBe('<a>');
});

describe('standalone HTML', () => {
  const js = new Bun.Transpiler({ loader: 'js' });
  function verifyImports(code: string) {
    // Browsers resolve neither package names nor extensionless support modules.
    for (const { path } of js.scanImports(code)) expect(path).toMatch(/^\.\.?\/.+\.js$/);
    expect(() => js.transformSync(code)).not.toThrow();
  }

  test('the generated page registers icons and elements created after the initial render', () => {
    const entry = { standalone: true, file: 'index.html', tag: '<html lang="en">', head: '<head><title></title></head>' };
    const page = scaffoldPage('assistant', 'html', { js: true });
    const doc = htmlDocument(entry, page.title, page.code);
    for (const icon of ['thumbs-up', 'thumbs-down', 'rotate-ccw']) expect(doc).toContain(`"name":"${icon}"`);
    expect(page.code).toContain("import '@prismora/elements/toggle-group';");
    expect(page.code).toContain("import '@prismora/elements/copy-button';");
    expect(scaffoldPage('board', 'react').code).toContain("import '@prismora/elements/checkbox';");
    expect(scaffoldPage('food', 'vue').code).toContain("import '@prismora/elements/number-input';");
    expect(scaffoldPage('catalogue', 'solid').code).toContain("import '@prismora/elements/tag';");
    expect(scaffoldPage('notifications', 'angular').code).toMatch(/\bmail\b/);
    expect(scaffoldPage('settings', 'svelte').code).toContain('alertTriangle');
    expect(scaffoldPage('feed', 'html').code).toContain('trees');
    expect(scaffoldPage('tracking', 'fyrqo').code).toContain('checkCircle');
    // An event name can also be an element name. It does not create a control.
    expect(scaffoldPage('chat', 'html').code).not.toContain("import '@prismora/elements/select';");
  });

  for (const name of [...PATTERN_IDS, 'app-shell']) {
    test(`${name} uses native modules and only its template icons`, () => {
      const page = name === 'app-shell' ? scaffoldShell('html', { js: true }) : scaffoldPage(name, 'html', { js: true });
      const entry = { standalone: true, file: 'index.html', tag: '<html lang="en">', head: '<head><title></title></head>' };
      const doc = htmlDocument(entry, page.title, page.code);
      const script = doc.match(/<script type="module">\n([\s\S]*?)<\/script>/)?.[1];
      if (!script) throw new Error('Missing page script');
      verifyImports(script);
      expect(script).not.toContain('registerIconLoader(');
      const args = page.code.match(/registerIcons\(\[([^\]]+)\]\)/)?.[1];
      const data = script.match(/globalThis\.Prismora\.registerIcons\((\[.*\])\);/)?.[1];
      expect(data ? JSON.parse(data) : []).toHaveLength(args?.split(', ').length ?? 0);
      for (const { code, path } of page.files) verifyImports(browserModule(code, path));
    });
  }
});
