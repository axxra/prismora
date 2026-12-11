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

type Rule = [cls: string, re: RegExp, sub?: (text: string) => string];

const JS_KEYWORDS = /\b(?:import|export|from|default|const|let|var|function|return|if|else|for|while|of|in|new|class|extends|async|await|try|catch|finally|throw|typeof|instanceof|interface|type|as|satisfies|declare|true|false|null|undefined|this|void|yield|switch|case|break|continue)\b/y;
const js: Rule[] = [
  ['c', /\/\/[^\n]*|\/\*[\s\S]*?\*\//y],
  ['s', /`(?:\\[\s\S]|[^`\\])*`|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/y],
  // JSX / component tags inside script code
  ['x', /<\/?[A-Za-z][\w.-]*(?=[\s/>])|\/?>/y],
  ['k', JS_KEYWORDS],
  ['n', /\b\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?\b/y],
  ['f', /\b[A-Za-z_$][\w$]*(?=\s*\()/y],
  ['a', /\b[a-zA-Z_][\w-]*(?==["{'])/y],
];
const css: Rule[] = [
  ['c', /\/\*[\s\S]*?\*\//y],
  ['s', /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/y],
  ['k', /@[\w-]+/y],
  ['a', /--[\w-]+|[a-z-]+(?=\s*:(?!:)[^{}]*[;}\n])/y],
  ['n', /#[0-9a-fA-F]{3,8}\b|-?\b\d*\.?\d+(?:%|[a-z]+)?\b/y],
  ['f', /\b[a-z-]+(?=\()/y],
];
const shell: Rule[] = [
  ['c', /#[^\n]*/y],
  ['s', /'[^'\n]*'|"(?:\\.|[^"\\\n])*"/y],
  ['k', /(?<=^|\n|&& |\| )\s*(?:npx|bunx|bun|npm|pnpm|yarn|git|cd|curl|claude|node|sudo)\b/y],
  ['a', /(?<=\s)--?[A-Za-z][\w-]*/y],
];
const json: Rule[] = [
  ['a', /"(?:\\.|[^"\\\n])*"(?=\s*:)/y],
  ['s', /"(?:\\.|[^"\\\n])*"/y],
  ['n', /-?\b\d+(?:\.\d+)?\b/y],
  ['k', /\b(?:true|false|null)\b/y],
];

function run(code: string, rules: Rule[]): string {
  let out = '';
  let plain = '';
  let i = 0;
  scan: while (i < code.length) {
    for (const [cls, re, sub] of rules) {
      re.lastIndex = i;
      const m = re.exec(code);
      if (m && m[0]) {
        if (plain) { out += esc(plain); plain = ''; }
        out += sub ? sub(m[0]) : span(cls, m[0]);
        i += m[0].length;
        continue scan;
      }
    }
    plain += code[i++];
  }
  return out + esc(plain);
}

/** A tag: name, attributes (name, quoted value or {expression}), closing bracket. */
function tag(text: string): string {
  const m = /^(<\/?)([^\s/>]+)([\s\S]*?)(\/?>)$/.exec(text);
  if (!m) return esc(text);
  const attrs = run(m[3]!, [
    ['s', /"[^"]*"|'[^']*'/y],
    ['e', /\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/y, (t) => `<span class="t-e">${run(t, js)}</span>`],
    ['a', /[^\s=>/"'{}]+/y],
  ]);
  return `${span('p', m[1]!)}${span('x', m[2]!)}${attrs}${span('p', m[4]!)}`;
}
const TAG = /<\/?[A-Za-z][\w:.-]*(?:\s+(?:[^\s=>/"'{}]+(?:=(?:"[^"]*"|'[^']*'|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}|[^\s"'=<>`{][^\s"'=<>`]*))?|\{[^{}]*\}))*\s*\/?>/y;
const markup: Rule[] = [
  ['c', /<!--[\s\S]*?-->/y],
  // <script> and <style> blocks use their own language
  ['', /<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>/iy, (t) => { const m = /^(<script\b[^>]*>)([\s\S]*?)(<\/script\b[^>]*>)$/i.exec(t)!; return tag(m[1]!) + run(m[2]!, js) + tag(m[3]!); }],
  ['', /<style\b[^>]*>[\s\S]*?<\/style\b[^>]*>/iy, (t) => { const m = /^(<style\b[^>]*>)([\s\S]*?)(<\/style\b[^>]*>)$/i.exec(t)!; return tag(m[1]!) + run(m[2]!, css) + tag(m[3]!); }],
  ['', TAG, tag],
  ['k', /\{[#:/@][a-z]+|\{\/[a-z]+\}/y],
];

/** Highlighted HTML (escaped) for `code`. */
export function highlight(code: string, lang: Lang = detectLang(code)): string {
  if (lang === 'text') return esc(code);
  if (lang === 'markup') return run(code, markup);
  // Framework snippets: script code that returns markup (JSX) is handled by the js rules' tag tokens.
  return run(code, lang === 'js' ? js : lang === 'css' ? css : lang === 'shell' ? shell : json);
}

export const LANG_LABEL: Record<Lang, string> = { markup: 'HTML', js: 'JS / TS', css: 'CSS', shell: 'Terminal', json: 'JSON', text: 'Text' };
