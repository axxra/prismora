/**
 * An element's lifecycle override calls the base class's whenever a Prismora class above it implements that method.
 * PmElement does work in them (`willUpdate` mirrors `tone`, `surface`, … to `data-*`), and so do the form-control
 * and dialog bases. An override that leaves out `super` drops that silently: pm-icon once lost every context
 * attribute this way. Lit's own `updated` and `firstUpdated` are empty, so overriding those alone needs no `super`.
 */
import { expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(import.meta.dir, '../src');
const METHODS = ['willUpdate', 'connectedCallback', 'disconnectedCallback', 'updated', 'firstUpdated'];

/** From `from` to the brace that closes the first block after it. */
function block(src: string, from: number): string {
  let depth = 0;
  for (let i = src.indexOf('{', from); i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(from, i + 1);
  }
  return src.slice(from);
}

type Cls = { file: string; base: string; methods: Map<string, string> };
const classes = new Map<string, Cls>();
for (const file of readdirSync(SRC, { recursive: true }).map(String).filter((f) => f.endsWith('.ts'))) {
  const src = readFileSync(join(SRC, file), 'utf8');
  for (const c of src.matchAll(/class (\w+)(?:<.*?>)?\s+extends\s+(\w+)/g)) {
    const body = block(src, c.index);
    const methods = new Map<string, string>();
    for (const method of METHODS) {
      const at = body.search(new RegExp(`\\n\\s+(?:(?:protected|public|override|async)\\s+)*${method}\\(`));
      if (at >= 0) methods.set(method, block(body, body.indexOf(')', at)));
    }
    classes.set(c[1]!, { file, base: c[2]!, methods });
  }
}

test('the class chain was read', () => {
  expect(classes.get('PmElement')?.methods.has('willUpdate')).toBe(true);
  expect(classes.get('PmIcon')?.base).toBe('PmElement');
});

test('every lifecycle override calls super where a Prismora base implements it', () => {
  const missing: string[] = [];
  for (const [name, cls] of classes) {
    for (const [method, code] of cls.methods) {
      let base = classes.get(cls.base);
      while (base && !base.methods.has(method)) base = classes.get(base.base);
      if (base && !code.includes(`super.${method}(`)) missing.push(`${cls.file}: ${name}.${method}`);
    }
  }
  expect(missing).toEqual([]);
});
