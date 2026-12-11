/** What the CSS build removes before shipping: only white space and comments that cannot change a rule. */
import { expect, test } from 'bun:test';
import { stripComments } from '../../../../tools/css-minify';

test('white space that matters stays: in selectors, in values and in strings', () => {
  const css = `/* c */
@layer pm.components {
  :where(.a) > :where(b), .c {
    color: red; /* x */
    content: "a ; { b" / "";
    width: calc(1px + 2px);
    & :where(.d):not(:has(x)) { margin: 0 auto; }
  }
  @media (width < 40rem) { .e { font: 1em/1.2 'A B', serif !important; } }
}
`;
  expect(stripComments(css)).toBe(`@layer pm.components{:where(.a) > :where(b),.c{color:red;content:"a ; { b" / "";width:calc(1px + 2px);& :where(.d):not(:has(x)){margin:0 auto}}@media (width < 40rem){.e{font:1em/1.2 'A B',serif !important}}}\n`);
});

test('quoted text is copied as it is, escapes included', () => {
  expect(stripComments(`a { background: url("data:image/svg+xml,%3Csvg a='b' %3E") no-repeat; --x: "\\"q\\" ;" }`))
    .toBe(`a{background:url("data:image/svg+xml,%3Csvg a='b' %3E") no-repeat;--x:"\\"q\\" ;"}\n`);
  expect(stripComments(`a::before { content: "/* not a comment */"; }`)).toBe(`a::before{content:"/* not a comment */"}\n`);
});

test('a comment between two words does not join them', () => {
  expect(stripComments('a/* x */b { margin: 0/* y */auto }')).toBe('a b{margin:0 auto}\n');
});
