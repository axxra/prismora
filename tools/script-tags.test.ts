import { expect, test } from 'bun:test';
import { scriptTags } from './script-tags';

const codes = (source: string) => scriptTags(source).map(({ start, end }) => source.slice(start, end));
const outside = (source: string) => {
  let from = 0;
  const kept = scriptTags(source).map((tag) => { const text = source.slice(from, tag.from); from = tag.to; return text; });
  return [...kept, source.slice(from)].join('');
};

test('the code of each script element and what stands around it', () => {
  const page = '<p>a</p><script type="module">one</script>\n<script src="x.js"></script><b>c</b>';
  expect(codes(page)).toEqual(['one', '']);
  expect(scriptTags(page).map((tag) => tag.attributes)).toEqual([' type="module"', ' src="x.js"']);
  expect(outside(page)).toBe('<p>a</p>\n<b>c</b>');
});

test('tags as a browser reads them: any case, blanks in the end tag, one that is never closed', () => {
  expect(codes('<SCRIPT>one</Script ><script>two</script\n>')).toEqual(['one', 'two']);
  expect(codes('<script>a < b')).toEqual(['a < b']);
  expect(codes('<scripts>none</scripts>')).toEqual([]);
});
