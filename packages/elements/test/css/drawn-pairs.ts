/**
 * Which colours meet, read from the stylesheets: each text colour with the grounds that can lie behind it, and each
 * strong edge and mark with the grounds around it, as names of the palette (`fg-muted` on `bg-hover`, `*-text` on
 * `*-soft`; `*` stands for each role). A rule says only its own colours. Its ground is the one in the same rule, else that
 * of another state of the same part, else that of a part it is written inside, else the page's.
 */
import { splitList, styleRules } from '../../../../tools/css-rules';
import { currentColorDeclarations } from '../../src/theme/current';
import { surfaceTokens } from '../../src/theme/surfaces';

/** One compound of a selector: what it names (its first class, or its tag), when it holds, and its pseudo-element. */
interface Part { name: string; when: Map<string, string>; not: Map<string, string>; pseudo: string }
interface Rule { file: string; selector: string; parts: Part[]; weight: number; text: string[]; ground: string[]; edge: string[]; setsText: boolean; clear: boolean }
export interface Pair { fg: string; bg: string; where: string }

/** The first `name(…)` of a selector or a value, with what stands before, inside and after it. */
function functional(selector: string, name: RegExp): { before: string; list: string[]; after: string } | undefined {
  const open = name.exec(selector);
  if (!open) return undefined;
  const from = open.index + open[0].length;
  let to = from;
  for (let depth = 1; depth; to++) depth += selector[to] === '(' ? 1 : selector[to] === ')' ? -1 : 0;
  return { before: selector.slice(0, open.index), list: splitList(selector.slice(from, to - 1)), after: selector.slice(to) };
}
/** Each selector of a list, with the lists inside `:where()` and `:is()` written out. */
function alternatives(selector: string): string[] {
  const { before, list, after } = functional(selector, /:(?:where|is)\(/) ?? { before: '', list: [], after: '' };
  // A list inside `:not()` or `:has()` is no choice of what is drawn.
  if (!list.length || /:(?:not|has)\((?:[^()]|\([^()]*\))*$/.test(before)) return [selector];
  return list.flatMap((one) => alternatives(before + one + after));
}
/** What a selector weighs: its classes, attributes and states outside `:where()`. */
function weightOf(selector: string): number {
  const found = functional(selector, /:(?:where|is|not|has)\(/);
  if (!found) return (selector.replace(/::[\w-]+/g, '').match(/[.[:]/g) ?? []).length;
  const kind = selector[found.before.length + 1];
  return weightOf(found.before + found.after) + (kind === 'w' ? 0 : Math.max(...found.list.map(weightOf)));
}

const conditions = (compound: string) => new Map([
  ...[...compound.matchAll(/\[([\w-]+)(?:[~|^$*]?="?([^\]"]*)"?)?\]/g)].map(([, name = '', value = '']) => [name, value] as const),
  ...[...compound.replace(/\[[^\]]*\]|::[\w-]+/g, '').matchAll(/:[\w-]+/g)].map(([state]) => [state, ''] as const),
]);
function part(compound: string): Part {
  let plain = compound;
  const when = new Map<string, string>();
  const not = new Map<string, string>();
  for (let found = functional(plain, /:(?:not|has)\(/); found; found = functional(plain, /:(?:not|has)\(/)) {
    if (plain.startsWith(':has', found.before.length)) when.set(`:has(${found.list.join()})`, '');
    else for (const one of found.list) if (!/[\s(]/.test(one)) for (const [key, value] of conditions(one)) not.set(key, value);
    plain = found.before + found.after;
  }
  for (const [key, value] of conditions(plain)) when.set(key, value);
  return { name: /\.([\w-]+)/.exec(plain)?.[1] ?? /^[\w-]*/.exec(plain)?.[0] ?? '', when, not, pseudo: /::[\w-]+/.exec(plain)?.[0] ?? '' };
}
/** The compounds of a selector, from the outermost to the part itself. */
const partsOf = (selector: string): Part[] => {
  const parts: string[] = [''];
  let depth = 0;
  for (const letter of selector.replace(/\s*[>+~]\s*(?![^[]*\])/g, ' ').trim()) {
    depth += /[([]/.test(letter) ? 1 : /[)\]]/.test(letter) ? -1 : 0;
    if (letter === ' ' && !depth) parts.push('');
    else parts[parts.length - 1] += letter;
  }
  return parts.filter(Boolean).map(part);
};

const CURRENT = new Map(currentColorDeclarations().map((declaration) => {
  const [name = '', value = ''] = declaration.split(/:\s*(.*)/s);
  return [name, value];
}));
/** The palette names a value stands for, through the tokens of a surface, a tone and the current item. */
function names(value: string): string[] {
  const found = functional(value, /var\(/);
  if (!found) return [];
  const [token = '', ...fallback] = found.list;
  const [, kind = '', name = ''] = /^--pm-(color|tone|sf|current)-([\w-]+)$/.exec(token) ?? [];
  // A fallback is for a page whose theme lacks the token: an older theme file, a property an app may set.
  const own = kind ? meaning(token, kind, name) : names(fallback.join());
  return [...own, ...names(found.after)];
}
function meaning(token: string, kind: string, name: string): string[] {
  if (kind === 'current') return names(CURRENT.get(token) ?? '');
  if (kind === 'tone') return [`*-${name}`];
  if (kind === 'color') return [name.replace(/^(?:accent|secondary|neutral|success|warning|danger|info)-/, '*-')];
  const key = Object.keys(surfaceTokens.flat).find((one): one is keyof typeof surfaceTokens.flat => one === `sf-${name}`);
  return key && !/mix$|line$/.test(key) ? [...names(surfaceTokens.flat[key]), ...names(surfaceTokens.outline[key])] : [];
}

const GROUND = /^(?:bg-|\*-(?:soft|solid)(?:$|-(?:hover|active)$))/;
const TEXT = /^(?:fg$|fg-muted$|fg-inverse$|\*-(?:text|text-strong|on-solid|solid|mark)$)/;
const EDGE = /^(?:ring|(?:\*-)?border-strong|\*-(?:solid|mark))$/;
/** The properties, and the private names of the recipes, that hold a colour of each kind. */
const IS = {
  ground: /^(?:background(?:-color)?|--_(?:bg[\w-]*|hover|active))$/,
  text: /^(?:color|--_(?:fg[\w-]*|hover-fg))$/,
  edge: /^(?:border(?:-(?:block|inline)(?:-(?:start|end))?)?(?:-color)?|outline(?:-color)?|--_(?:border|rim))$/,
};

/** The colours that every rule of a stylesheet sets, one entry per selector. */
export function colourRules(file: string, css: string): Rule[] {
  return styleRules(css).filter(({ at }) => !at.some((one) => /forced-colors|print/.test(one))).flatMap(({ selector, declarations }) => {
    const set = (which: keyof typeof IS) => declarations.filter(({ property }) => IS[which].test(property));
    const found = (which: keyof typeof IS, what: RegExp) => [...new Set(set(which).flatMap(({ value }) => names(value)))].filter((name) => what.test(name));
    const colours = { text: found('text', TEXT), ground: found('ground', GROUND), edge: found('edge', EDGE), setsText: set('text').length > 0, clear: set('ground').some(({ value }) => /^(?:none|transparent)$/.test(value)) };
    if (!colours.setsText && !colours.clear && !colours.ground.length && !colours.edge.length) return [];
    return splitList(selector).flatMap((whole) => alternatives(whole).map((one) => ({ file, selector: one, parts: partsOf(one), weight: weightOf(whole), ...colours })));
  });
}

const holds = (when: Map<string, string>, [key, value]: [string, string]) => when.has(key) && (value === '' || when.get(key) === value);
/** Whether two parts can be the same element: the same name, and no condition that says otherwise. */
const same = (a: Part, b: Part) => a.name === b.name && a.pseudo === b.pseudo && [...a.when].every(([key, value]) => (b.when.get(key) ?? value) === value)
  && ![...a.not].some((one) => holds(b.when, one)) && ![...b.not].some((one) => holds(a.when, one));
/** Whether all conditions of a rule can hold together with those of another, whose parts it shares. */
const together = (a: Rule, b: Rule) => a.parts.every((one) => b.parts.every((other) => one.name !== other.name || one.pseudo !== other.pseudo || same(one, other)));
/** A tag or an attribute alone names nothing: such a part is known by the part before it. */
const about = (a: Rule, i: number, b: Rule, j: number): boolean => {
  const [one, other] = [a.parts[i], b.parts[j]];
  if (!one || !other || !same(one, other)) return false;
  return one.name.startsWith('pm-') || (i === 0 && j === 0 ? a.file === b.file : about(a, i - 1, b, j - 1));
};
/** Whether a rule holds wherever two others do: each of its parts is one of theirs, and its conditions are theirs. */
const within = (rule: Rule, ...others: Rule[]) => rule.parts.every((one) => {
  const them = others.flatMap(({ parts }) => parts.filter(({ name, pseudo }) => name === one.name && pseudo === one.pseudo));
  return them.length > 0 && [...one.when].every((when) => them.some((other) => holds(other.when, when))) && [...one.not].every(([key]) => them.some(({ not }) => not.has(key)));
});

/** The pairs of the rules of all sheets, given in the order of the cascade. */
export function drawnPairs(rules: Rule[]): { text: Pair[]; edge: Pair[] } {
  const place = new Map(rules.map((rule, i) => [rule, i]));
  const wins = (a: Rule, b: Rule) => a.weight - b.weight || (place.get(a) ?? 0) - (place.get(b) ?? 0);
  const grounds = rules.filter(({ ground, clear }) => ground.length || clear);
  const last = (rule: Rule) => rule.parts.length - 1;
  /** Another rule that wins gives the part its colour (or its ground) wherever the two rules hold: the pair is not drawn. */
  const replaced = (rule: Rule, ground: Rule) => rules.some((other) => (
    (other.setsText && other !== rule && about(other, last(other), rule, last(rule)) && wins(other, rule) > 0)
    || ((other.ground.length || other.clear) && other !== ground && about(other, last(other), ground, last(ground)) && wins(other, ground) > 0)
  ) && within(other, rule, ground));
  /** The grounds behind part `from` of a rule, and those of the parts it is in, up to one that always has a ground. */
  const behind = (rule: Rule, from: number): Pair[] => {
    const found: Pair[] = [];
    for (let i = from; i >= 0; i--) {
      const mine = grounds.filter((one) => about(one, last(one), rule, i) && together(one, rule));
      const clear = i === last(rule) && rule.clear;
      for (const one of mine) if (!replaced(rule, one) && (!clear || wins(one, rule) > 0)) found.push(...one.ground.map((bg) => ({ fg: '', bg, where: one.selector })));
      if (!clear && mine.some((one) => one.ground.length && one.parts[last(one)]?.when.size === 0 && one.parts.length === 1)) return found;
    }
    return [...found, { fg: '', bg: 'bg-canvas', where: 'the page' }, { fg: '', bg: 'bg-surface', where: 'a card' }];
  };
  const pairs = (rule: Rule, colours: string[], list: () => Pair[]) => (colours.length ? list() : []).flatMap(({ bg, where }) => colours.map((fg) => ({ fg, bg, where: `${rule.file}: ${rule.selector} (on ${where})` })));
  return {
    text: rules.flatMap((rule) => pairs(rule, rule.text, () => (rule.ground.length ? rule.ground.map((bg) => ({ fg: '', bg, where: 'its own ground' })) : behind(rule, last(rule))))),
    // Outside an edge is what its part stands on.
    edge: rules.flatMap((rule) => pairs(rule, rule.edge, () => behind(rule, last(rule) - 1))),
  };
}
