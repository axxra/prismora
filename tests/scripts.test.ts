/**
 * Scripts with marks above and below their letters: two lines of a heading never touch, letters that join are not
 * spaced, and a page in any other language looks as it did (SCRIPTS, tokens/index.ts).
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { PNG } from 'pngjs';
import { SCRIPTS } from '../packages/elements/src/tokens';
import { elementsDefined, launch, serve } from './serve';

setDefaultTimeout(30_000);

/** Two lines of ordinary words, with the marks that stand highest and lowest. */
const LINES: Record<string, readonly [string, string]> = {
  my: ['လူတိုင်းသည် ကြိုးစား ပြည်သူ့ လုပ်ငန်း', 'ကွန်ပျူတာ ချိန်ညှိ လွတ်လပ်သော ဂုဏ်သိက္ခာ'],
  th: ['มนุษย์ทั้งหลาย ผู้ใหญ่ ญี่ปุ่น กตัญญู', 'ที่นี่ น้ำ ปั๊ม เกิดมามีอิสระ ผู้ที่'],
  mr: ['द्वेष सर्वांनी कृत्ये स्त्रियांच्या बुद्धि', 'सर्व मानवी व्यक्ति र्‍हास कीर्ती स्फूर्ती'],
  am: ['የሰው ልጅ ሁሉ ሲወለድ ነጻና ቋንቋ', 'በክብርና በመብትም እኩልነት ያለው ነው'],
  ar: ['يولد جميع الناس أحرارًا في الكرامة', 'إلى الشِّعر لإِنسان أُمّة والحقوق آخر'],
  ur: ['تمام انسان آزاد اور حقوق و عزت', 'کے اعتبار سے برابر پیدا ہوئے ہیں شخصیت'],
};

let browser: Browser;
let server: ReturnType<typeof serve>;
let page: Page;
beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
  page = await (await browser.newContext({ viewport: { width: 1000, height: 700 } })).newPage();
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

/** A page in `lang` with the whole stylesheet. */
async function open(lang: string, body: string, css = '') {
  await page.setContent(`<!doctype html><html lang="${lang}"><head><link rel="stylesheet" href="http://localhost:${server.port}/packages/elements/css/dist/prismora.css"><style>${css}</style></head><body>${body}</body></html>`, { waitUntil: 'load' });
}

const style = (selector: string) => page.evaluate((s) => {
  const el = document.querySelector(s);
  if (!el) throw new Error(`no ${s}`);
  const { lineHeight, letterSpacing, fontSize } = getComputedStyle(el);
  return { line: Math.round((Number.parseFloat(lineHeight) / Number.parseFloat(fontSize)) * 100) / 100, spacing: letterSpacing === 'normal' ? 0 : Number.parseFloat(letterSpacing) };
}, selector);

/** Where a line of the heading has ink, drawn alone. */
async function ink(line: string): Promise<PNG> {
  await page.evaluate((id) => { for (const el of document.querySelectorAll<HTMLElement>('#h > span')) el.style.color = el.id === id ? '#000' : 'transparent'; }, line);
  return PNG.sync.read(await page.locator('#frame').screenshot());
}

/** How many points of one line stand on, or next to, a point of the other. */
function touching(a: PNG, b: PNG): number {
  const dark = (p: PNG, x: number, y: number) => x >= 0 && y >= 0 && x < p.width && y < p.height && (p.data[(y * p.width + x) * 4] ?? 255) < 128;
  let count = 0;
  for (let y = 0; y < a.height; y++)
    for (let x = 0; x < a.width; x++)
      if (dark(a, x, y) && [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => dark(b, x + dx, y + dy)))) count++;
  return count;
}

describe('languages with tall scripts', () => {
  for (const [lang, [first, second]] of Object.entries(LINES))
    test(`${lang}: the lines of a .pm-heading do not touch, and its letters are not spaced`, async () => {
      await open(lang, `<main id="frame" dir="auto" style="padding: 60px 20px; background: #fff"><h2 class="pm-heading pm-text-5xl" id="h"><span id="a">${first}</span><br><span id="b">${second}</span></h2></main>`);
      const { spacing } = await style('#h');
      expect(spacing).toBe(0);
      expect(touching(await ink('a'), await ink('b'))).toBe(0);
    });

  test('every heading, eyebrow and text of the page has what the script needs', async () => {
    for (const { languages, heading, body } of SCRIPTS)
      for (const lang of languages) {
        await open(lang, '<h1>1</h1><h3>3</h3><p id="p">text</p><p class="pm-display">d</p><p class="pm-eyebrow">e</p><article class="pm-prose"><h2>2</h2><h4>4</h4><p id="q">text</p></article>');
        for (const s of ['h1', 'h3', '.pm-display', 'article h2', 'article h4']) expect([lang, s, await style(s)]).toEqual([lang, s, { line: heading, spacing: 0 }]);
        for (const s of ['#p', '#q']) expect([lang, s, (await style(s)).line]).toEqual([lang, s, Math.max(body, s === '#q' ? 1.65 : 1.5)]);
        expect((await style('.pm-eyebrow')).spacing).toBe(0);
      }
  });

  test('a part in another language has its own, in both directions, and a romanized one the usual', async () => {
    const part = (lang: string, id: string) => `<section lang="${lang}"><h2 id="${id}">h</h2><p id="${id}p">p</p></section>`;
    await open('en', part('my', 'my') + part('hi-Latn', 'latn') + part('fr', 'fr'));
    expect([(await style('#my')).line, (await style('#myp')).line]).toEqual([1.8, 2]);
    for (const id of ['latn', 'fr']) expect([(await style(`#${id}`)).line, (await style(`#${id}p`)).line]).toEqual([1.15, 1.5]);
    await open('ur', part('en', 'en') + part('ar', 'ar') + part('ur-PK', 'ur'));
    expect([(await style('#en')).line, (await style('#enp')).line, (await style('#en')).spacing < 0]).toEqual([1.15, 1.5, true]);
    expect([(await style('#ar')).line, (await style('#arp')).line]).toEqual([1.55, 1.65]);
    expect([(await style('#ur')).line, (await style('#urp')).line]).toEqual([2.3, 2.3]);
  });

  test('a theme keeps its larger line height, and a rule of the app wins', async () => {
    await open('th', '<h2>h</h2><section style="--pm-heading-leading: 1.7" data-tune><h2 id="s">h</h2></section>', ':root { --pm-heading-leading: 1.6 }');
    expect([(await style('h2')).line, (await style('#s')).line]).toEqual([1.6, 1.7]);
    await open('th', '<h2>h</h2>', ':root:lang(th) { --pm-heading-leading-min: 1.4 }');
    expect((await style('h2')).line).toBe(1.4);
    await open('th', '<h2>h</h2>', ':root { --pm-line-height-tight: 1.25 }');
    expect((await style('h2')).line).toBe(1.25);
  });

  test('buttons, fields and toggles are as high as in any other language, at every size', async () => {
    const heights = async (lang: string) => {
      await page.goto(`http://localhost:${server.port}/tests/fixtures/heights.html`);
      await page.waitForFunction(() => document.querySelectorAll('#rows .pm-input').length > 0);
      await elementsDefined(page);
      // One font for all: a browser takes another one by the language, and Firefox draws no field lower than its font.
      await page.addStyleTag({ content: '* { font-family: "DejaVu Sans", "Liberation Sans" !important } .row { flex-wrap: nowrap !important; inline-size: max-content }' });
      await page.evaluate((l) => { document.documentElement.lang = l; }, lang);
      return page.evaluate(() => [...document.querySelectorAll('#rows *')].filter((el) => !/^(pm-icon|svg|path)/.test(el.localName) && !el.matches('.pm-search-trigger-text') /* text in a box: as high as its script */).map((el) => `${el.localName}.${el.getAttribute('class') ?? ''} ${Math.round(el.getBoundingClientRect().height)}`));
    };
    const usual = await heights('en');
    expect(usual.length).toBeGreaterThan(20);
    for (const lang of ['ur', 'my', 'th']) expect(await heights(lang)).toEqual(usual);
  });

  test('every other language is as before', async () => {
    for (const lang of ['en', 'de', 'vi', 'tr', 'el', 'ru', 'uk', 'ja', 'ko', 'zh', 'zh-Hant', 'yue', 'he']) {
      await open(lang, '<h1>1</h1><h3>3</h3><p id="p">p</p><p class="pm-display">d</p><p class="pm-eyebrow">e</p><blockquote lang="fr"><h2>2</h2></blockquote>');
      const seen = Object.fromEntries(await Promise.all(['h1', 'h3', '#p', '.pm-display', '.pm-eyebrow', 'h2'].map(async (s) => [s, (await style(s)).line] as const)));
      expect([lang, seen]).toEqual([lang, { h1: 1.15, h3: 1.3, '#p': 1.5, '.pm-display': 1.02, '.pm-eyebrow': 1.5, h2: 1.15 }]);
      expect([(await style('h1')).spacing < 0, (await style('.pm-eyebrow')).spacing > 0]).toEqual([true, true]);
    }
  });
});
