/**
 * What reads text that others wrote, given text made at random: it keeps its promise for any, and not only for the
 * examples of the other tests. A failure prints the smallest input that shows it, and the seed that repeats the run.
 * `RANDOM_RUNS=100000` looks longer. What needs a document is in tests/hostile-content.test.ts.
 */
import { describe, expect, setDefaultTimeout, spyOn, test } from 'bun:test';
import * as fc from 'fast-check';
import { transform } from 'lightningcss';
import { parseMarkdown } from '../src/ai/markdown';
import { parsePartial } from '../src/ai/partial';
import { deltaEOK, gamutMap } from '../src/color/convert';
import { parseColor, toHex, toOklchString } from '../src/color/format';
import { appUrl, safeUrl } from '../src/safe-url';
import { buildThemeCss, parseThemeConfig, themeWarnings } from '../src/theme';
import { commentText, themeAttribute } from '../src/theme/names';
import { isRecord } from '../src/utils/validate';

const MORE = Number(process.env['RANDOM_RUNS'] ?? 0);
setDefaultTimeout(MORE ? 3_600_000 : 60_000);
/** The examples come first: input that showed a fault once. */
const runs = <T extends [unknown, ...unknown[]]>(usual: number, examples: T[] = []) => ({ numRuns: MORE || usual, examples });

/** Text made mostly of the parts that mean something where it is read, with any other text between them. */
const made = (parts: readonly string[], maxLength = 24): fc.Arbitrary<string> =>
  fc.array(fc.oneof({ weight: 4, arbitrary: fc.constantFrom(...parts) }, fc.string({ unit: 'binary', maxLength: 4 })), { maxLength }).map((all) => all.join(''));

/* ---- Addresses ---- */

const HERE = 'https://here.example/a/';
const SCHEMES = ['javascript:', 'vbscript:', 'data:', 'data:text/html,', 'data:image/svg+xml,', 'data:image/svg+xml;base64,', 'data:text/csv,', 'data:image/png;base64,', 'https://', 'https:', 'http:', 'mailto:', 'tel:', 'sms:', 'blob:', 'file:', 'view-source:'];
const UNSEEN = ['\t', '\n', '\r', '\u0000', '\u0001', '\u001f', '\u007f', '\u0085', '\u00a0', '\u200b', '\u2028', '\ufeff', ' '];
/** A scheme as somebody might spell it: letters of either case, signs that are not seen, a sign written as an entity or an escape. */
const spelled = fc.constantFrom(...SCHEMES).chain((scheme) => fc.tuple(...[...scheme].map((sign) => fc.oneof(
  { weight: 60, arbitrary: fc.constantFrom(sign, sign.toUpperCase()) },
  { weight: 2, arbitrary: fc.constantFrom(...UNSEEN).map((unseen) => unseen + sign) },
  { weight: 1, arbitrary: fc.constantFrom(`&#${sign.charCodeAt(0)};`, `%${sign.charCodeAt(0).toString(16)}`) },
))).map((signs) => signs.join('')));
const address = fc.tuple(made(UNSEEN, 3), fc.option(spelled, { nil: '' }), made(['//', '/', '\\', ':', '.', '#', '?', ',', ';', 'alert(1)', 'text/html', '+xml', 'evil.example', 'svg', 'AAAA', ...UNSEEN], 8)).map((parts) => parts.join(''));
/** Where a browser goes for an address on a page of `HERE`, or undefined for one it cannot read. */
const target = (url: string) => URL.parse(url, HERE) ?? undefined;
/** The kinds of document that can hold a script. */
const DOCUMENT = /^(?:text|application)\/(?:html|xml|xhtml|javascript)|\+xml$/i;

describe('addresses', () => {
  test('a link from others goes to the web, to a person or stays on this site', () => fc.assert(fc.property(address, (value) => {
    const url = safeUrl(value);
    if (url === undefined) return;
    const to = target(url);
    if (!to) return;
    expect(['https:', 'http:', 'mailto:', 'tel:']).toContain(to.protocol);
    // Another site is always named as one.
    if (/^https?:$/.test(to.protocol) && to.host !== 'here.example') expect(url).toMatch(/^https?:/i);
    expect(safeUrl(url)).toBe(url);
  }), runs(5000)));

  test('a picture from others is on the web or holds its own pixels', () => fc.assert(fc.property(address, (value) => {
    const url = safeUrl(value, 'image');
    const to = url === undefined ? undefined : target(url);
    if (to && !/^https?:$/.test(to.protocol)) expect(to.href).toMatch(/^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i);
  }), runs(5000)));

  test('a link of the app runs nothing', () => {
    const warn = spyOn(console, 'warn').mockImplementation(() => {});
    return fc.assert(fc.property(address, (value) => {
      const url = appUrl(value);
      const to = url === undefined ? undefined : target(url);
      if (!to) return;
      expect(to.protocol).not.toMatch(/^(?:java|vb)script:$/);
      if (to.protocol === 'data:') expect((/^[^;,]*/.exec(to.pathname)?.[0] ?? '').trim()).not.toMatch(DOCUMENT);
    }), runs(5000)).finally(() => warn.mockRestore());
  });

  test('an ordinary address stays as it was written', () => fc.assert(fc.property(fc.webUrl({ withFragments: true, withQueryParameters: true }), fc.emailAddress(), (url, person) => {
    for (const given of [url, `mailto:${person}`]) expect([safeUrl(given), appUrl(given)]).toEqual([given, given]);
    expect(safeUrl(url, 'image')).toBe(url);
  }), runs(1000)));
});

/* ---- Markdown ---- */

const MARKS = [
  '*', '**', '_', '__', '~~', '`', '``', '[', ']', '(', ')', '](', '[](<', '[a](b)', '![', '<', '>', '<br', '<br>', '<https://a', 'https://b', 'http://', 'h', 'a', '\\', ' ', '  ', '\n', '\n\n',
  '- ', '-', '1. ', '2)', '> ', '#', '# ', '|', '\n|-|\n', 'a|b\n-|-\n', '|-|', '---', '```', '~~~', '```ui\n', '"', "'", '\t', '   - ', '&', '!', '[ ] ', 'mailto:', '[!NOTE]\n', 'javascript:x',
];
const markdown = made(MARKS, 40);

describe('Markdown', () => {
  test('any text is read, and nothing of it is lost between the blocks', () => fc.assert(fc.property(markdown, (source) => {
    // A part that cannot be read stays text, and is reported.
    const reported = spyOn(globalThis, 'reportError').mockImplementation(() => {});
    const blocks = parseMarkdown(source);
    const reports = reported.mock.calls.length;
    reported.mockRestore();
    expect(reports).toBe(0);
    let rest = source.replace(/\r\n?/g, '\n');
    for (const { raw = '' } of blocks) {
      const at = rest.indexOf(raw);
      expect([raw, rest.slice(0, Math.max(at, 0)).trim(), at >= 0]).toEqual([raw, '', true]);
      rest = rest.slice(at + raw.length);
    }
    expect(rest.trim()).toBe('');
  }), runs(3000)));

  test('the same source is the same block', () => fc.assert(fc.property(markdown, (source) => {
    for (const block of parseMarkdown(source)) expect(parseMarkdown(block.raw ?? '')).toEqual([block]);
  }), runs(3000, [['*\n\n'], ['1. \n\n*']])));

  test('a text ten times as long takes about ten times as long', () => {
    /** The shortest of some times, or the first below `enough`: a longer one may be another program's. */
    const time = (source: string, enough = 0) => {
      let least = Infinity;
      for (let tries = 0; tries < 4 && least > enough; tries++) {
        const start = performance.now();
        parseMarkdown(source);
        least = Math.min(least, performance.now() - start);
      }
      return least;
    };
    return fc.assert(fc.property(made(MARKS, 4), made(MARKS, 4).filter((part) => part !== ''), made(MARKS, 4), (before, part, after) => {
      const long = (letters: number) => before + part.repeat(Math.ceil(letters / part.length)) + after;
      // Where each sign looks at all that follow it, it takes a hundred times as long. A busy machine needs some room.
      const most = Math.max(400, 30 * time(long(10_000)));
      expect(time(long(100_000), most)).toBeLessThanOrEqual(most);
    }), { numRuns: MORE ? Math.ceil(MORE / 20) : 40, examples: [['', '__', 'a'], ['', '[](<', ''], ['a', 'http://a', '']] });
  });
});

/* ---- JSON that is still arriving ---- */

/** JSON with the names and numbers that are easy to get wrong. */
const json = fc.jsonValue({ maxDepth: 5 }).chain((value) => fc.constantFrom<unknown>(value, { a: value, ['__proto__']: value, 7: -1.5e-7 }, [value, 12.5, 'x\ud83c\udf05\\"\n', true, value]));
/** Whether `part` is `whole` with its end left out. */
const startOf = (part: unknown, whole: unknown): boolean => {
  if (typeof part === 'string' && typeof whole === 'string') return whole.startsWith(part);
  const list = Array.isArray(part);
  if (!(list ? Array.isArray(whole) : isRecord(part) && isRecord(whole))) return Object.is(part, whole);
  const [has, all] = [Object.entries(part ?? {}), new Map(Object.entries(whole ?? {}))];
  // Only the member that was arriving last may be less than it will be.
  const less = has.filter(([key, value]) => !Bun.deepEquals(value, all.get(key), true));
  return less.length <= 1 && has.every(([key], i) => all.has(key) && (!list || key === String(i))) && less.every(([key, value]) => startOf(value, all.get(key)));
};

describe('JSON that is still arriving', () => {
  test('all of it is what JSON.parse reads, and any start of it is a start of that', () => fc.assert(fc.property(json, fc.constantFrom<string>('', '\t'), fc.nat(), (value, indent, cut) => {
    const text = JSON.stringify(value, null, indent);
    const whole: unknown = JSON.parse(text);
    expect(parsePartial(text)).toEqual({ value: whole, done: true });
    const start = text.slice(0, cut % text.length);
    const part = parsePartial(start);
    if (part.value !== undefined) expect([start, startOf(part.value, whole) || part.done]).toEqual([start, true]);
    if (/^[[{"]/.test(text)) expect(part.done).toBe(false);
  }), runs(5000, [[[1.5], '', 3], [[1e-7], '', 3], [[1e-7], '', 4]])));

  test('a comma after the last member changes nothing', () => fc.assert(fc.property(json, (value) => {
    if (typeof value !== 'object' || value === null) return;
    const text = JSON.stringify(value, null, 1);
    // With an indent of 1 only the end of a list or an object is a line of its own that starts with its bracket.
    expect(parsePartial(text.replace(/([^[{,])(\n *[\]}])/g, '$1,$2'))).toEqual({ value: JSON.parse(text), done: true });
  }), runs(2000)));

  test('any text gives plain data or nothing', () => fc.assert(fc.property(made(['{', '}', '[', ']', '"', ':', ',', '\\', '\\u', '\\ud83c', '1', '-', '.', 'e', '+', 'true', 'nul', '"a":', '"__proto__":', ' ', '\n', "'", '//']), (text) => {
    const { value, done } = parsePartial(text);
    if (value === undefined) expect(done).toBe(false);
    else expect(JSON.parse(JSON.stringify(value))).toEqual(value);
  }), runs(5000)));
});

/* ---- Colours ---- */

const byte = fc.nat(255);
const share = fc.double({ min: 0, max: 1, noNaN: true });
const finite = fc.double({ noNaN: true, noDefaultInfinity: true });

const channel = fc.oneof({ weight: 3, arbitrary: fc.tuple(fc.oneof(finite, fc.nat(400), fc.constantFrom('none', '1e308', '1e999', 'NaN', 'Infinity', '-', '.5', '+1')), fc.constantFrom('', '', '%', 'deg', 'turn', 'rad', 'grad')).map((parts) => parts.join('')) }, { weight: 1, arbitrary: made(['0', '#', '(', ')', ' ', ',', '/', '%', 'e', '.'], 3) });
/** Text that is nearly a colour. */
const paint = fc.oneof(
  fc.array(fc.constantFrom(...'0123456789abcdefABCDEFg '), { maxLength: 9 }).map((signs) => `#${signs.join('')}`),
  fc.tuple(fc.constantFrom('rgb', 'rgba', 'hsl', 'hsla', 'oklch', 'OKLCH', 'lab'), fc.constantFrom(' ', ', ', '\n'), fc.array(channel, { minLength: 2, maxLength: 5 }), fc.option(channel, { nil: undefined }))
    .map(([space, between, channels, alpha]) => `${space}(${channels.join(between)}${alpha === undefined ? '' : ` / ${alpha}`})`),
  fc.string(),
);

describe('colours', () => {
  test('a colour comes back from its own hex, and rgb() is the same colour', () => fc.assert(fc.property(fc.tuple(byte, byte, byte), byte, (rgb, alpha) => {
    const hex = `#${[...rgb, ...(alpha < 255 ? [alpha] : [])].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
    expect(toHex(parseColor(hex))).toBe(hex);
    expect(toHex(parseColor(hex.toUpperCase()))).toBe(hex);
    expect(toHex(parseColor(`rgb(${rgb.join(' ')} / ${alpha / 255})`))).toBe(hex);
  }), runs(3000)));

  test('a colour comes back from its oklch()', () => fc.assert(fc.property(share, fc.double({ min: 0, max: 0.5, noNaN: true }), fc.double({ min: 0, max: 360, noNaN: true }), share, (l, c, h, alpha) => {
    const color = { l, c, h, alpha };
    const back = parseColor(toOklchString(color));
    // Four digits are written of each.
    expect(deltaEOK(back, gamutMap(color, 'p3'))).toBeLessThan(0.0002);
    expect(back.alpha ?? 1).toBeCloseTo(alpha, 2);
  }), runs(3000)));

  test('any numbers are written as a colour that can be read', () => fc.assert(fc.property(finite, finite, finite, finite, (l, c, h, alpha) => {
    const color = { l, c, h, alpha };
    expect(toHex(color)).toMatch(/^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/);
    expect(() => parseColor(toOklchString(color))).not.toThrow();
  }), runs(3000, [[0.5, 0.1, 0, -1], [0.5, 0.1, 1e308, 1]])));

  test('any text is a colour of real numbers, or refused', () => fc.assert(fc.property(paint, (text) => {
    let color: ReturnType<typeof parseColor>;
    try { color = parseColor(text); } catch (error) { expect(error).toBeInstanceOf(Error); return; }
    expect(Object.values(color).filter((n) => !Number.isFinite(n))).toEqual([]);
    expect(color.alpha ?? 1).toBeWithin(0, 1.0001);
    expect(toHex(color)).toMatch(/^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/);
  }), runs(5000)));
});

/* ---- Themes ---- */

const css = made([';', '}', '{', '/*', '*/', '</style>', '"', "'", '\\', '(', ')', 'var(--x', 'url(x', '@import "x";', ':', 'color: red', '\n', '!important', ',', ' ', 'Inter', '--x', '<!--', ']', '\u2028', '#f00', '12'], 8);
/** One in twenty is text that means something in CSS: with more of them hardly any theme would be read to its end. */
const mostly = (takes: fc.Arbitrary<unknown>, other: fc.Arbitrary<unknown> = fc.oneof(css, fc.jsonValue({ maxDepth: 2 }))) => fc.oneof({ weight: 19, arbitrary: takes }, { weight: 1, arbitrary: other });
const color = mostly(fc.oneof(fc.constantFrom('#7c5cff', 'rgb(1 2 3)', 'hsl(20 50% 50%)'), fc.record({ l: finite, c: finite, h: finite, alpha: finite }, { requiredKeys: ['l', 'c'] })));
const number = mostly(fc.oneof(finite, fc.nat(20), fc.nat(20).map(String)));
const font = made(['Inter', '"Inter"', '"', "'", ', ', ' ', 'var(--x)', 'var(--x, ', ')', '"a;}"', '"/*"', "'*/'", '"\'"', '-', 'नोटो'], 3);
const word = fc.oneof(css, fc.constantFrom('soft', 'two words', '50%', '1,5', '+.5'), fc.boolean(), finite);
const name = fc.oneof(css, fc.constantFrom('button', 'card', '__proto__', 'constructor', 'variant', 'to-string'));
/** An object with a few of these fields. */
const some = (fields: Record<string, fc.Arbitrary<unknown>>, most = 3) => fc.subarray(Object.keys(fields), { maxLength: Math.min(most, Object.keys(fields).length) }).chain((keys) => fc.record(Object.fromEntries(keys.map((key) => [key, fields[key] ?? css]))));
const look = {
  seed: color, secondary: color, harmony: mostly(fc.constantFrom('mono', 'complementary')), neutralChroma: number, surface: mostly(fc.constantFrom('flat', 'glass')),
  radius: fc.oneof(number, some({ base: number })), density: number, motion: number, currentMark: mostly(fc.constantFrom('bar', 'pill')),
  pins: some({ 'accent-9': color, 'neutral-1': color }), status: some({ danger: color }), dark: some({ seed: color, contrast: css }), shadow: some({ color, depth: number }),
  typography: some({ sans: font, mono: font, growth: number, body: mostly(fc.constantFrom('sans', 'serif')), font: css }),
  components: fc.dictionary(name, fc.dictionary(name, word, { maxKeys: 2 }), { maxKeys: 2 }),
};
const config = fc.tuple(color, some({ ...look, name: css, themes: fc.dictionary(name, some({ ...look, scheme: fc.constantFrom('dark', 'both') }), { maxKeys: 2 }) }, 4)).map(([seed, rest]) => ({ seed, ...rest }));

/** What a sheet is made of, as a parser reads it: its rules and what each declares, without the values. `names` gets those its selectors ask for. */
function outline(sheet: string, names: unknown[] = []): string[] {
  const parts: string[] = [];
  transform({
    filename: 'theme.css', code: new TextEncoder().encode(sheet),
    visitor: {
      Rule(rule) { parts.push(rule.type); },
      Selector(selector) {
        for (const part of selector) {
          parts.push(part.type === 'attribute' ? part.name : part.type);
          if (part.type === 'attribute') names.push(part.operation?.value);
        }
      },
      Declaration(declaration) { parts.push(declaration.property === 'custom' ? declaration.value.name : declaration.property); },
    },
  });
  return parts;
}
/** The same theme with a plain word for every text in it. */
function plain(value: unknown, path: readonly string[] = []): unknown {
  if (!isRecord(value)) return typeof value === 'string' && (path.at(-1) === 'name' || path.includes('components') || ['sans', 'mono'].includes(path.at(-1) ?? '')) ? 'word' : value;
  return Object.fromEntries(Object.entries(value).map(([key, own], i) => [path.at(-1) === 'themes' && path.length === 1 ? `theme-${i}` : key, plain(own, [...path, key])]));
}

describe('themes', () => {
  test('any data is a theme or refused by the name of its field, and reads the same again', () => fc.assert(fc.property(fc.oneof(config, fc.anything()), (given) => {
    let read: ReturnType<typeof parseThemeConfig>;
    try { read = parseThemeConfig(given); } catch (error) {
      expect(String(error)).toMatch(/^Error: Invalid theme field: theme/);
      expect(() => themeWarnings(given)).toThrow(/^Invalid theme field: theme/);
      return;
    }
    expect(parseThemeConfig(read)).toEqual(read);
    for (const { path, message } of themeWarnings(given)) expect([typeof path, message.length > 0]).toEqual(['string', true]);
  }), runs(3000)));

  test('a list of fonts and the default of a component are one value each', () => fc.assert(fc.property(fc.oneof(font, css), fc.oneof(word, css), (sans, variant) => {
    const read: ReturnType<typeof parseThemeConfig>[] = [];
    for (const given of [{ typography: { sans } }, { components: { button: { variant } } }])
      try { read.push(parseThemeConfig({ seed: '#7c5cff', ...given })); } catch { /* Refused: it is written nowhere. */ }
    for (const { typography, components } of read)
      expect(outline(`x { --a: ${typography?.sans ?? components?.button?.variant ?? 1}; color: red }`)).toEqual(['style', 'type', '--a', 'color']);
  }), runs(3000, [['var(--x.)', ''], ['var(--x y)', ''], ['var(--)', '']])));

  test('a name stays in its comment, and in the quotes of its selector', () => fc.assert(fc.property(css, (given) => {
    const names: unknown[] = [];
    const sheet = `/* ${commentText(given)} */ ${themeAttribute(given)} { color: red }`;
    expect(outline(sheet, names)).toEqual(['style', 'data-theme', 'color']);
    // A parser reads the sign number 0 as the one for a sign it does not know.
    expect(names).toEqual([given.replaceAll('\0', '\ufffd')]);
    expect(sheet).not.toContain('</');
  }), runs(3000)));

  test('no text in a theme writes CSS of its own', async () => {
    // Each run builds two sheets of a hundred kilobytes.
    const sheets = { numRuns: MORE ? Math.ceil(MORE / 20) : 50, examples: [[{ seed: '#7c5cff', neutralChroma: 1.5e308 }], [{ seed: '#7c5cff', typography: { growth: 1e304 } }]] satisfies [unknown][] };
    let written = 0;
    await fc.assert(fc.property(config, (given) => {
      let read: ReturnType<typeof parseThemeConfig>;
      try { read = parseThemeConfig(given); } catch { return; }
      const sheet = buildThemeCss(read);
      const tame = buildThemeCss(parseThemeConfig(plain(read)));
      expect(tame).not.toMatch(/NaN|Infinity|undefined|\[object/);
      expect(outline(sheet)).toEqual(outline(tame));
      // The sheet may stand in a `<style>`.
      expect(sheet).not.toContain('</');
      written++;
    }), sheets);
    // Most were themes, not refused ones.
    expect(written).toBeGreaterThan(sheets.numRuns / 3);
  });
});
