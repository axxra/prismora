/**
 * Reads JSON that has not finished arriving: what is complete so far, with the unfinished end left out.
 * Used to draw an answer's components while the model is still writing them.
 */
import { markOpen, UI_LIMITS } from './check';

export interface PartialJson {
  /** The value so far; undefined when nothing usable has arrived. */
  value: unknown;
  /** The text was complete JSON. */
  done: boolean;
}

const ESCAPES: Record<string, string> = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' };
const NOTHING = Symbol('nothing yet');

/**
 * Parse complete or cut-off JSON. Objects and arrays that were not closed are kept with the members that are
 * complete (and marked, see `isOpen`); a cut-off string keeps its text so far; a cut-off number, word or key is dropped.
 * Trailing commas are accepted, as models write them.
 */
export function parsePartial(text: string): PartialJson {
  try { return { value: JSON.parse(text) as unknown, done: true }; } catch { /* cut off, or not strict JSON */ }
  let i = 0;
  let cut = false;
  const ws = () => { while (i < text.length && /\s/.test(text.charAt(i))) i++; };

  const string = (): string | typeof NOTHING => {
    i++; // opening quote
    let out = '';
    while (i < text.length) {
      const ch = text.charAt(i);
      if (ch === '"') { i++; return out; }
      if (ch === '\\') {
        const next = text[i + 1];
        if (next === undefined) break;
        if (next === 'u') {
          const hex = text.slice(i + 2, i + 6);
          if (hex.length < 4) break;
          if (/^[0-9a-f]{4}$/i.test(hex)) out += String.fromCharCode(Number.parseInt(hex, 16));
          i += 6;
        } else {
          out += ESCAPES[next] ?? next;
          i += 2;
        }
      } else { out += ch; i++; }
    }
    i = text.length;
    cut = true;
    return out;
  };

  const value = (depth = 0): unknown => {
    // A cut-off document takes the recursive path. Bound it before the component checker runs.
    if (depth > 2 * UI_LIMITS.depth + 8) { cut = true; return NOTHING; }
    ws();
    if (i >= text.length) { cut = true; return NOTHING; }
    const ch = text.charAt(i);
    if (ch === '{') {
      i++;
      const out: Record<string, unknown> = {};
      for (;;) {
        ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === '}') { i++; return out; }
        if (text[i] !== '"') break;
        const wasCut = cut;
        const key = string();
        if (cut && !wasCut) break; // the key itself is unfinished
        ws();
        if (text[i] !== ':') break;
        i++;
        const member = value(depth + 1);
        if (member !== NOTHING && typeof key === 'string') Object.defineProperty(out, key, { value: member, enumerable: true, writable: true, configurable: true });
        if (cut) break;
      }
      cut = true;
      markOpen(out);
      return out;
    }
    if (ch === '[') {
      i++;
      const out: unknown[] = [];
      for (;;) {
        ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === ']') { i++; return out; }
        if (i >= text.length) break;
        const member = value(depth + 1);
        if (member !== NOTHING) out.push(member);
        if (cut) break;
      }
      cut = true;
      markOpen(out);
      return out;
    }
    if (ch === '"') return string();
    const word = /^(-?\d+(\.\d+)?([eE][+-]?\d+)?|true|false|null)/.exec(text.slice(i))?.[0];
    // A number or word at the very end may still grow ("12" of "123", "1." and "1e" of "1.5" and "1e3", "tru" of "true").
    if (!word || /^[-+.eE]*$/.test(text.slice(i + word.length))) { i = text.length; cut = true; return NOTHING; }
    i += word.length;
    return word === 'true' ? true : word === 'false' ? false : word === 'null' ? null : Number(word);
  };

  const result = value();
  ws();
  return { value: result === NOTHING ? undefined : result, done: !cut && i >= text.length };
}
