/**
 * The version of a code snippet a reader chose (TSX or JSX, npm or pnpm), shared by every `<pm-code-block sync="…">`
 * with that key: on the page, across pages and visits (kept in `localStorage`), and before first paint.
 *
 * `codeVariantScript` goes in the page's `<head>` as an inline script: it reads the saved choices and writes a
 * stylesheet that shows the chosen `<pre data-variant>` of every block that is not defined yet, so a page drawn by
 * the server shows the reader's choice at once, with no flash of the first one. The block itself keeps it up to date.
 * No imports, nothing at import time, and a no-op without a document or storage.
 */

/** Where the choices are kept: `{ [sync key]: variant }`. */
export const CODE_VARIANTS_KEY = 'pm-code-variants';
/** The key shared by the head script and runtime, and the style id on older browsers. */
export const CODE_VARIANTS_STYLE = 'pm-code-variants';
/** What a sync key and a variant name may be: they are written into CSS selectors, so no quotes, no backslashes. */
const KEY = /^[\w-]{1,40}$/;
const NAME = /^[\w .+#/-]{1,40}$/;

/** Every saved choice (an empty object when there is none, storage is blocked, or no browser). */
export function codeVariants(): Record<string, string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(CODE_VARIANTS_KEY) ?? '{}');
    if (!saved || typeof saved !== 'object') return {};
    return Object.fromEntries(Object.entries(saved).filter((e): e is [string, string] => KEY.test(e[0]) && typeof e[1] === 'string' && NAME.test(e[1])));
  } catch { return {}; }
}

/** The saved choice for one sync key. */
export function readCodeVariant(sync: string): string | undefined {
  return codeVariants()[sync];
}

/**
 * The rules that show the chosen variant of every block of a key that is not defined yet (a block without the chosen
 * variant keeps its first). The script writes the same text; `packages/elements/test/utils.test.ts` holds them equal.
 */
export function codeVariantCss(choices: Record<string, string>): string {
  let css = '';
  for (const [sync, name] of Object.entries(choices)) {
    if (!KEY.test(sync) || !NAME.test(name)) continue;
    const block = `pm-code-block[sync="${sync}"]:not(:defined):has(>pre[data-variant="${name}"])`;
    css += `${block}>pre[data-variant]:not([data-variant="${name}"]){display:none}${block}>pre[data-variant="${name}"]{display:block}`;
  }
  return css;
}

/** Keep a choice, and write the stylesheet for blocks still to come (the next page of a client router). */
export function saveCodeVariant(sync: string, name: string): void {
  if (!KEY.test(sync) || !NAME.test(name)) return;
  const choices = { ...codeVariants(), [sync]: name };
  try { localStorage.setItem(CODE_VARIANTS_KEY, JSON.stringify(choices)); } catch { /* storage blocked: this page only */ }
  if (typeof document === 'undefined') return;
  // Keep the early script and later client navigations on a single constructed sheet.
  if ('adoptedStyleSheets' in document && typeof CSSStyleSheet.prototype.replaceSync === 'function') {
    const key = Symbol.for(CODE_VARIANTS_STYLE);
    const saved: unknown = Reflect.get(document, key);
    const sheet = saved instanceof CSSStyleSheet ? saved : new CSSStyleSheet();
    sheet.replaceSync(codeVariantCss(choices));
    if (!document.adoptedStyleSheets.includes(sheet)) {
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      Reflect.set(document, key, sheet);
    }
    return;
  }
  let style = document.getElementById(CODE_VARIANTS_STYLE);
  if (!style) {
    style = document.createElement('style');
    style.id = CODE_VARIANTS_STYLE;
    document.head.append(style);
  }
  style.textContent = codeVariantCss(choices);
}

/**
 * For the page's `<head>`, before any code block: shows the saved variants of server-rendered blocks before first
 * paint. A Content-Security-Policy needs its hash (or a nonce), as for any inline script.
 */
export const codeVariantScript = /* @__PURE__ */ (() => `(()=>{try{var c=JSON.parse(localStorage.getItem('${CODE_VARIANTS_KEY}')||'{}'),k=${KEY},n=${NAME},t='';for(var s in c){var v=c[s];if(!k.test(s)||typeof v!=='string'||!n.test(v))continue;var b='pm-code-block[sync="'+s+'"]:not(:defined):has(>pre[data-variant="'+v+'"])';t+=b+'>pre[data-variant]:not([data-variant="'+v+'"]){display:none}'+b+'>pre[data-variant="'+v+'"]{display:block}'}if(t){if('adoptedStyleSheets'in document&&CSSStyleSheet.prototype.replaceSync){var a=new CSSStyleSheet();a.replaceSync(t);document.adoptedStyleSheets=[...document.adoptedStyleSheets,a];document[Symbol.for('${CODE_VARIANTS_STYLE}')]=a;return}var e=document.createElement('style');e.id='${CODE_VARIANTS_STYLE}';e.textContent=t;document.head.appendChild(e)}}catch(e){}})();`)();
