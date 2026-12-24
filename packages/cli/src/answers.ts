/**
 * `prismora init` again, with other answers: the lines that an earlier run wrote into the app's files follow them.
 * Where those lines are not there any more, the app keeps what it has, and so does prismora.json.
 */
import type { Changes } from './changes';
import type { InitOptions, Project, Settings } from './init';
import { type SHEETS, escaped, fyrqoScript, htmlAttrs, layersBeside, nuxtHead, pairing, qwikAttrs, startTag, themePath, wire, wired } from './wire';

/** The answers that stand in the app's own files. */
type Answers = Pick<InitOptions, 'css' | 'font' | 'mode' | 'mobile'>;
const KEYS = ['css', 'font', 'mode', 'mobile'] as const satisfies readonly (keyof Answers)[];

const swap = (text: string, from: string, to: string) => text.replace(new RegExp(`(["'])${escaped(from)}\\1`, 'g'), (_, quote: string) => quote + to + quote);

/** A file with the fonts of another pairing, or without web fonts. */
function withFont(text: string, file: string, was: Answers, now: Answers): string {
  if (was.font !== 'system' && now.font !== 'system') return swap(text, pairing(was.font), pairing(now.font));
  if (now.font === 'system') {
    const sheet = `(["'])${escaped(pairing(was.font))}`;
    return text.replace(new RegExp(`^[ \\t]*@?import\\s*${sheet}\\1;?[ \\t]*\\n|${sheet}\\2,\\s*`, 'm'), '');
  }
  // Web fonts need a bundler, and a page that links its sheets has none.
  if (file.endsWith('.html')) return text;
  return text.replace(new RegExp(`(^[ \\t]*@?import\\s*)?(["'])${escaped(themePath(file, now.css))}\\2(;?)`, 'm'), (all, start: string | undefined, quote: string, end: string) => {
    const sheet = `${quote}${pairing(now.font)}${quote}`;
    return start ? `${start}${sheet}${end}\n${all}` : `${sheet}, ${all}`;
  });
}

/** A file with the attributes of <html> that belong to a colour mode and a phone layout. */
function withLook(text: string, file: string, was: Answers, now: Answers): string {
  const own = [fyrqoScript, nuxtHead, qwikAttrs].reduce((src, write) => src.replace(write(was), () => write(now)), text);
  return own.replace(startTag('html'), (tag) => {
    let left = tag;
    if (was.mode !== now.mode) left = left.replace(/\s+data-mode=(["'])\w*\1/, '');
    if (was.mobile !== now.mobile) left = left.replace(/\s+mobile(?:=(["'])\1)?(?=[\s>])/, '');
    // Only what changed: an attribute that a person removed stays away.
    const add = htmlAttrs(now).filter((attr) => !htmlAttrs(was).includes(attr) && !new RegExp(`\\s${attr.split('=')[0]}\\b`).test(left));
    return `${left.slice(0, -1)}${add.map((attr) => ` ${attr === 'mobile' && /\.[jt]sx?$/.test(file) ? 'mobile=""' : attr}`).join('')}>`;
  });
}

interface Follow {
  /** A file with the new answer: the same text when the lines of the old one are not in it. */
  edit: (text: string, file: string, was: Answers, now: Answers) => string;
  /** How the list of changes names it. */
  summary: string;
  /** What a person does when init cannot. */
  step: (was: Answers, now: Answers) => string;
  /** For an answer that only takes something away: what shows that it is still there. */
  rest?: (was: Answers, now: Answers) => RegExp | undefined;
}
const FOLLOW: Record<keyof Answers, Follow> = {
  css: {
    edit: (text, file, was, now) => swap(swap(text, themePath(file, was.css), themePath(file, now.css)), layersBeside(themePath(file, was.css)), layersBeside(themePath(file, now.css))),
    summary: 'theme CSS from its new place',
    step: (was, now) => `import ${now.css} instead of ${was.css}`,
  },
  font: {
    edit: withFont,
    summary: 'fonts of the theme',
    step: (was, now) => {
      if (now.font === 'system') return `remove the import of ${pairing(was.font)}`;
      return `import ${pairing(now.font)} ${was.font === 'system' ? 'above the theme CSS' : `instead of ${pairing(was.font)}`}`;
    },
    rest: (was, now) => (now.font === 'system' ? new RegExp(escaped(pairing(was.font))) : undefined),
  },
  mode: {
    edit: withLook,
    summary: 'colour mode on <html>',
    step: (_, now) => (now.mode === 'system' ? 'remove data-mode from <html>' : `write data-mode="${now.mode}" on <html>`),
    rest: (_, now) => (now.mode === 'system' ? /<html\b[^>]*\sdata-mode=|'data-mode'(?:,|: )'/i : undefined),
  },
  mobile: {
    edit: withLook,
    summary: 'phone layout on <html>',
    step: (_, now) => (now.mobile === 'native' ? 'write the attribute mobile on <html>' : 'remove the attribute mobile from <html>'),
    rest: (_, now) => (now.mobile === 'web' ? /<html\b[^>]*\smobile\b|\bmobile: ''|'mobile',''/i : undefined),
  },
};

/** What prismora.json recorded, where it says something, over the answers of this run. */
const recorded = (s: Settings, o: InitOptions): Answers => ({ css: s.css ?? o.css, font: s.font ?? o.font, mode: s.mode ?? o.mode, mobile: s.mobile ?? o.mobile });

/**
 * Edits the files of an app that is set up already, and returns the answers that hold in it now. An answer that init
 * cannot bring into its files stays as it was recorded, with a step for a person.
 */
export function bringAnswers(p: Project, o: InitOptions, changes: Changes, sheets: (typeof SHEETS)[keyof typeof SHEETS]): InitOptions {
  let now = recorded(p.settings, o);
  const changed = KEYS.filter((key) => now[key] !== o[key]);
  if (!changed.length) return o;
  // The files that init knows, without the edits it would still make.
  const nothing = () => undefined;
  const files = wire(p, { ...o, ...now }, { read: changes.read, app: changes.app, edit: nothing, create: nothing, manual: nothing, todo: nothing }, sheets);
  if (!files.some((file) => wired(changes.read(file)))) return o;
  for (const key of changed) {
    const { edit, summary, step, rest } = FOLLOW[key];
    const next: Answers = { ...now, [key]: o[key] };
    const edits = files.map((file) => ({ file, text: edit(changes.read(file), file, now, next) })).filter(({ file, text }) => text !== changes.read(file));
    for (const { file, text } of edits) changes.edit(file, text, summary);
    const left = rest?.(now, next);
    if (edits.length || (left && !files.some((file) => left.test(changes.read(file))))) now = next;
    // The page of a plain HTML app has no web fonts to change.
    else if (key !== 'font' || o.kind !== 'html') changes.todo(`Your app does not have the lines that init writes, so "${key}" in prismora.json stays "${now[key]}". To change it, ${step(now, next)}, and set it in prismora.json.`);
  }
  return { ...o, ...now };
}
