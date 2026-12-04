/**
 * What ships is the CSS without what only people need: comments, line breaks and indentation. They were a quarter
 * of the compressed size, in the CSS files and again inside every element's stylesheet string, which no bundler can
 * shrink. Only white space that cannot matter is removed: around braces and semicolons and after commas and colons.
 * Space inside selectors and values stays (`a b`, `& :where(x)`, `calc(1px + 2px)`), and quoted strings are left alone.
 */
export function stripComments(css: string): string {
  let out = '';
  let plain = '';
  const flush = () => {
    out += plain.replace(/\s+/g, ' ').replace(/ ?([{};]) ?/g, '$1').replace(/([,:]) /g, '$1').replace(/;}/g, '}');
    plain = '';
  };
  for (let i = 0; i < css.length; i++) {
    const c = css[i]!;
    if (c === '"' || c === "'") {
      flush();
      let j = i + 1;
      while (j < css.length && css[j] !== c) j += css[j] === '\\' ? 2 : 1;
      out += css.slice(i, j + 1);
      i = j;
    } else if (c === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end < 0 ? css.length : end + 1;
      plain += ' ';
    } else plain += c;
  }
  flush();
  return `${out.trim()}\n`;
}
