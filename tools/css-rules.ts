/**
 * The style rules of a stylesheet with their nesting resolved, and where each one's declarations start: what
 * tools/build-css.ts needs to write a joined recipe's declaration into the element rule it belongs to.
 *
 * A rule's selector is written out whole: `&` becomes the parent (`:is(parent)` when the parent has a combinator or
 * a list), a nested rule without `&` is a descendant of its parent, and white space is one space.
 */

/**
 * CSS without its comments. Quoted strings are left alone: a `/*` in a `content` value is not a comment.
 * `keepPlace`: each comment becomes spaces and keeps its line breaks, so offsets and line numbers stay the same.
 */
export function withoutComments(css: string, keepPlace = false): string {
  let out = '';
  let from = 0;
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === '"' || ch === "'") { let j = i + 1; while (j < css.length && css[j] !== ch) j += css[j] === '\\' ? 2 : 1; i = j; continue; }
    if (ch !== '/' || css[i + 1] !== '*') continue;
    const close = css.indexOf('*/', i + 2);
    const end = close < 0 ? css.length : close + 2;
    out += css.slice(from, i) + (keepPlace ? css.slice(i, end).replace(/[^\n]/g, ' ') : '');
    from = end;
    i = end - 1;
  }
  return out + css.slice(from);
}

/** A style rule: its selector written out whole, the at-rules around it (not @layer), and where its body starts. */
export interface StyleRule {
  selector: string;
  at: string[];
  /** The cascade layer it is in ('' for none). */
  layer: string;
  /** Offset just after the rule's `{` in the source. */
  bodyStart: number;
  /** The properties declared directly in the rule, in order. */
  properties: string[];
  /** The declarations written directly in the rule, in order. */
  declarations: Declaration[];
  /** How many selectors the rule has once its nesting is written out. */
  selectors: number;
  /** Rules nested in it. */
  nested: number;
}

/** A declaration as written. */
export interface Declaration {
  property: string;
  value: string;
  /** A comment inside it (a reason, `/* radius: … *\/`). */
  comment: boolean;
  /** It comes after a rule nested in the same rule. */
  afterNested: boolean;
}

const space = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Split at top-level commas. */
export function splitList(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of s) {
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** True when the selector is one compound: no combinator and no list at the top level. */
export function isCompound(sel: string): boolean {
  let depth = 0;
  for (const ch of sel) {
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    else if (depth === 0 && /[\s>+~,]/.test(ch)) return false;
  }
  return true;
}

function resolve(parents: string[], head: string): string[] {
  const items = splitList(space(head));
  if (!parents.length) return items;
  return parents.flatMap((p) => items.map((it) => (it.includes('&') ? it.replaceAll('&', isCompound(p) ? p : `:is(${p})`) : `${p} ${it}`)));
}

/** Every style rule of `css`, in source order. */
export function styleRules(css: string): StyleRule[] {
  const out: StyleRule[] = [];
  type Frame = { kind: 'rule'; selectors: string[]; rule: StyleRule } | { kind: 'at'; head: string } | { kind: 'skip' };
  const stack: Frame[] = [];
  let seg = 0;
  let depth = 0;
  const parents = () => {
    for (let i = stack.length - 1; i >= 0; i--) { const f = stack[i]; if (f?.kind === 'rule') return f.selectors; }
    return [];
  };
  const ats = () => stack.flatMap((f) => (f.kind === 'at' && !f.head.startsWith('@layer') ? [space(f.head)] : []));
  const layer = () => { const f = stack.findLast((f) => f.kind === 'at' && f.head.startsWith('@layer')); return f?.kind === 'at' ? space(f.head.slice(6)) : ''; };
  const current = () => { const f = stack.at(-1); return f?.kind === 'rule' ? f.rule : undefined; };
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === '/' && css[i + 1] === '*') { const end = css.indexOf('*/', i + 2); i = end < 0 ? css.length : end + 1; continue; }
    if (ch === '"' || ch === "'") { let j = i + 1; while (j < css.length && css[j] !== ch) j += css[j] === '\\' ? 2 : 1; i = j; continue; }
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    else if (depth === 0 && ch === '{') {
      const head = withoutComments(css.slice(seg, i)).trim();
      if (stack.some((f) => f.kind === 'skip') || /^@(?:keyframes|font-face|property|counter-style|page|position-try)/.test(head)) stack.push({ kind: 'skip' });
      else if (head.startsWith('@')) {
        const parent = current();
        if (parent) parent.nested++;
        stack.push({ kind: 'at', head });
      }
      else {
        const selectors = resolve(parents(), head);
        const parent = current();
        if (parent) parent.nested++;
        const rule: StyleRule = { selector: selectors.join(', '), at: ats(), layer: layer(), bodyStart: i + 1, properties: [], declarations: [], selectors: selectors.length, nested: 0 };
        out.push(rule);
        stack.push({ kind: 'rule', selectors, rule });
      }
      seg = i + 1;
    } else if (depth === 0 && (ch === ';' || ch === '}')) {
      const written = css.slice(seg, i);
      const text = withoutComments(written).trim();
      const colon = text.indexOf(':');
      const rule = current();
      if (rule && colon > 0 && !text.startsWith('@')) {
        const property = text.slice(0, colon).trim();
        rule.properties.push(property);
        // Comments before it are about what follows in general; one inside it or after its value is its own.
        const own = written.replace(/^(?:\s*\/\*[\s\S]*?\*\/)*\s*/, '');
        rule.declarations.push({ property, value: space(text.slice(colon + 1)), comment: own.includes('/*'), afterNested: rule.nested > 0 });
      }
      if (ch === '}') stack.pop();
      seg = i + 1;
    }
  }
  return out;
}
