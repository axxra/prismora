/**
 * Small syntax highlighter (no dependency, runs on the server and in the browser). Used by `<pm-code-block>` and the
 * documentation site. Tokens are spans with `t-*` classes that map to theme colours, so every theme and mode works.
 * Not a parser: ordered regular expressions per language, good enough for short snippets.
 */
export type Lang = 'markup' | 'js' | 'css' | 'shell' | 'json' | 'text';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const span = (cls: string, text: string) => `<span class="t-${cls}">${esc(text)}</span>`;

/** Guess the language from the code when the caller does not say. */
export function detectLang(code: string): Lang {
  const c = code.trim();
  if (/^(\$ |#!|npx |bunx? |npm |pnpm |yarn |cd |claude |git |curl |Content-Security-Policy)/m.test(c) && !/^(import|export|const|<)/.test(c)) return 'shell';
  if (/^[[{]/.test(c) && /^[\s\S]*[\]}]$/.test(c) && /"\s*:/.test(c)) return 'json';
  if (/^(<script|<template|<[a-zA-Z!])/.test(c)) return 'markup';
  if (/^(@layer|@import|@media|@theme|:root|[.#]?[\w-]+(\[[^\]]*\])?\s*\{|\/\*)/.test(c) && /[{;}]\s*$/m.test(c) && !/\b(import|const|function|=>)\b/.test(c)) return 'css';
  if (/\b(import|export|const|let|function|return|await|class|interface|type)\b|=>/.test(c)) return 'js';
  if (/<\/?[a-zA-Z][\w-]*[\s>]/.test(c)) return 'markup';
  return 'text';
}

/** Where the token that starts at a place of the code ends: at the place itself when none starts there. */
type Find = (code: string, at: number) => number;
/**
 * `find` is made for each text: it remembers what it did not find in the rest of it (the end of a comment, of a string).
 * So a text with many marks that never end is read once, and not once for each of them.
 */
type Rule = [cls: string, find: () => Find, sub?: (text: string) => string];

/** A token that one look at its own letters tells. */
const token = (re: RegExp) => (): Find => (code, at) => { re.lastIndex = at; return re.test(code) ? re.lastIndex : at; };
/** What goes on to an end mark, wherever that is: a comment. */
const until = (open: RegExp, close: RegExp) => (): Find => {
  let none = false;
  return (code, at) => {
    open.lastIndex = at;
    if (none || !open.test(code)) return at;
    close.lastIndex = open.lastIndex;
    none = !close.test(code);
    return none ? at : close.lastIndex;
  };
};
/** A string in these quotes, with `part` between them. The quotes in one that has no end start none either. */
const quoted = (quote: string, part: RegExp) => (): Find => {
  let open = 0;
  return (code, at) => {
    if (code[at] !== quote || at < open) return at;
    part.lastIndex = at + 1;
    part.test(code);
    const end = part.lastIndex;
    if (code[end] === quote) return end + 1;
    open = end;
    return at;
  };
};
const SINGLE = quoted("'", /(?:\\.|[^'\\\n])*/y);
const DOUBLE = quoted('"', /(?:\\.|[^"\\\n])*/y);
const COMMENT = until(/\/\*/y, /\*\//g);

/** The name of a CSS property: a word before a colon whose value ends, where a selector (`a:focus`) goes on to a brace. */
const property = (): Find => {
  const name = /(?<![a-z-])[a-z-]+(?=\s*:(?!:))/y;
  const mark = /[{};\n]|$/g;
  let next = -1;
  return (code, at) => {
    name.lastIndex = at;
    if (!name.test(code)) return at;
    const value = code.indexOf(':', name.lastIndex) + 1;
    if (next < value) { mark.lastIndex = value; next = mark.exec(code)?.index ?? code.length; }
    return next < code.length && code[next] !== '{' ? name.lastIndex : at;
  };
};

const JS_KEYWORDS = /\b(?:import|export|from|default|const|let|var|function|return|if|else|for|while|of|in|new|class|extends|async|await|try|catch|finally|throw|typeof|instanceof|interface|type|as|satisfies|declare|true|false|null|undefined|this|void|yield|switch|case|break|continue)\b/y;
const js: Rule[] = [
  ['c', token(/\/\/[^\n]*/y)],
  ['c', COMMENT],
  ['s', quoted('`', /(?:\\[\s\S]|[^`\\])*/y)],
  ['s', SINGLE],
  ['s', DOUBLE],
  // JSX / component tags inside script code
  ['x', token(/<\/?[A-Za-z][\w.-]*(?=[\s/>])|\/?>/y)],
  ['k', token(JS_KEYWORDS)],
  ['n', token(/\b\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?\b/y)],
  ['f', token(/(?<![\w$])[A-Za-z_$][\w$]*(?=\s*\()/y)],
  ['a', token(/(?<![\w-])[a-zA-Z_][\w-]*(?==["{'])/y)],
];
const css: Rule[] = [
  ['c', COMMENT],
  ['s', SINGLE],
  ['s', DOUBLE],
  ['k', token(/@[\w-]+/y)],
  ['a', token(/--[\w-]+/y)],
  ['a', property],
  ['n', token(/#[0-9a-fA-F]{3,8}\b|-?\b(?:\d+(?:\.\d+)?|\.\d+)(?:%|[a-z]+)?\b/y)],
  ['f', token(/(?<![\w-])-?[a-z][a-z-]*(?=\()/y)],
];
const shell: Rule[] = [
  ['c', token(/#[^\n]*/y)],
  ['s', token(/'[^'\n]*'/y)],
  ['s', DOUBLE],
  ['k', token(/(?<=^|\n|&& |\| )[^\S\n]*(?:npx|bunx|bun|npm|pnpm|yarn|git|cd|curl|claude|node|sudo)\b/y)],
  ['a', token(/(?<=\s)--?[A-Za-z][\w-]*/y)],
];
/** A string before a colon. */
const key = (): Find => {
  const string = DOUBLE();
  const colon = /\s*:/y;
  return (code, at) => { const end = string(code, at); colon.lastIndex = end; return end > at && colon.test(code) ? end : at; };
};
const json: Rule[] = [
  ['a', key],
  ['s', DOUBLE],
  ['n', token(/-?\b\d+(?:\.\d+)?\b/y)],
  ['k', token(/\b(?:true|false|null)\b/y)],
];

function run(code: string, rules: Rule[]): string {
  const finds = rules.map(([cls, find, sub]) => ({ find: find(), draw: sub ?? ((text: string) => span(cls, text)) }));
  let out = '';
  let plain = '';
  let i = 0;
  scan: while (i < code.length) {
    for (const { find, draw } of finds) {
      const end = find(code, i);
      if (end <= i) continue;
      if (plain) { out += esc(plain); plain = ''; }
      out += draw(code.slice(i, end));
      i = end;
      continue scan;
    }
    plain += code[i++];
  }
  return out + esc(plain);
}

/** A tag: name, attributes (name, quoted value or {expression}), closing bracket. */
function tag(text: string): string {
  const m = /^(<\/?)([^\s/>]+)([\s\S]*?)(\/?>)$/.exec(text);
  if (!m) return esc(text);
  const [, open = '', name = '', inner = '', close = ''] = m;
  const attrs = run(inner, [
    ['s', token(/"[^"]*"|'[^']*'/y)],
    ['e', token(/\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/y), (t) => `<span class="t-e">${run(t, js)}</span>`],
    ['a', token(/[^\s=>/"'{}]+/y)],
  ]);
  return `${span('p', open)}${span('x', name)}${attrs}${span('p', close)}`;
}
const TAG = /<\/?[A-Za-z][\w:.-]*(?:\s+(?:[^\s<=>/"'{}]+(?:=(?:"[^"]*"|'[^']*'|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}|[^\s"'=<>`{][^\s"'=<>`]*))?|\{[^{}]*\}))*\s*\/?>/y;
/** A block with a language of its own, in its tags. */
const block = (parts: RegExp, rules: Rule[]) => (text: string) => { const [, open = '', inner = '', close = ''] = parts.exec(text) ?? []; return tag(open) + run(inner, rules) + tag(close); };
const markup: Rule[] = [
  ['c', until(/<!--/y, /--!?>/g)],
  // <script> and <style> blocks use their own language
  ['', until(/<script\b[^<>]*>/iy, /<\/script\b[^<>]*>/gi), block(/^(<script\b[^<>]*>)([\s\S]*)(<\/script\b[^<>]*>)$/i, js)],
  ['', until(/<style\b[^<>]*>/iy, /<\/style\b[^<>]*>/gi), block(/^(<style\b[^<>]*>)([\s\S]*)(<\/style\b[^<>]*>)$/i, css)],
  ['', token(TAG), tag],
  ['k', token(/\{[#:/@][a-z]+|\{\/[a-z]+\}/y)],
];

/** Highlighted HTML (escaped) for `code`. */
export function highlight(code: string, lang: Lang = detectLang(code)): string {
  if (lang === 'text') return esc(code);
  if (lang === 'markup') return run(code, markup);
  // Framework snippets: script code that returns markup (JSX) is handled by the js rules' tag tokens.
  return run(code, lang === 'js' ? js : lang === 'css' ? css : lang === 'shell' ? shell : json);
}

export const LANG_LABEL: Record<Lang, string> = { markup: 'HTML', js: 'JS / TS', css: 'CSS', shell: 'Terminal', json: 'JSON', text: 'Text' };
