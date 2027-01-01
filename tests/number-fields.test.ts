/**
 * The fields that take a number, a range, a file or a signature, as a person uses them and as an app fills them, in a
 * real browser: digits from left to right on every page, steps, a press on a track, a value that comes before its
 * limits, a hand on the pad beside the pen. The browser's own field stands beside Prismora's where it says what is
 * right. Runs in Chrome, Firefox and WebKit.
 */
import { describe, expect, test } from 'bun:test';
import type { Browser, Page } from 'playwright-core';
import { drawn } from './looks';
import { BROWSER, eventually, settle, updated } from './serve';
import { type Field, stage } from './stage';

let browser: Browser;
let page: Page;
let url = '';
const { errors, mount, listen, heard, state, inner } = stage((opened) => { ({ browser, page, url } = opened); });

/** What the form of the page sends under a name. */
const sent = (name: string): Promise<string[]> => page.evaluate((name) => new FormData(document.querySelector('form')!).getAll(name).map(String), name);
/** Set properties of an element as an app does, and wait until it has drawn. */
const set = async (at: string, values: Record<string, unknown>): Promise<void> => {
  await page.evaluate(([at, values]) => { Object.assign(document.querySelector(at)!, values); }, [at, values] as const);
  await updated(page);
};

test('the line of a field that has the focus has the colour of its ring, on every surface', async () => {
  await mount('<input class="pm-input" id="x" aria-label="Field">');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('#x').focus();
  for (const surface of ['flat', 'outline', 'gradient', 'glass', 'neumorphic']) {
    await page.evaluate((surface) => { document.documentElement.dataset.surface = surface; }, surface);
    await eventually(async () => { const [line, ring] = await page.locator('#x').evaluate((el) => { const s = getComputedStyle(el); return [s.borderTopColor, s.outlineColor]; }); expect([surface, line]).toEqual([surface, ring]); });
  }
});

describe('digits are read from left to right on every page', () => {
  for (const [dir, part] of [['ltr', false], ['rtl', false], ['rtl', true]] as const) {
    const at = part ? `${dir}, a part of the page` : dir;
    const wide = async (field: string) => {
      if (!part) await page.evaluate((dir) => { document.documentElement.dir = dir; }, dir);
      await mount(`<div ${part ? `dir="${dir}"` : ''} style="inline-size: 40rem">${field}</div>`);
    };

    test(`${at}: a code in its boxes, and the arrow keys between them`, async () => {
      await wide('<pm-pin-input id="x" label="Code" value="482913" separator="3"></pm-pin-input>');
      const look = await page.evaluate(() => {
        const el = document.getElementById('x')!;
        const boxes = [...el.shadowRoot!.querySelectorAll('input')].map((box) => ({ value: box.value, ...box.getBoundingClientRect().toJSON() as DOMRect })).sort((a, b) => a.x - b.x);
        const room = el.getBoundingClientRect();
        return { code: boxes.map(({ value }) => value).join(''), before: boxes[0]!.left - room.left, after: room.right - boxes.at(-1)!.right };
      });
      expect(look.code).toBe('482913');
      // The row stands where a line of the page starts.
      expect(Math.round(dir === 'rtl' ? look.after : look.before)).toBe(0);
      const focused = () => page.evaluate(() => { const root = document.getElementById('x')!.shadowRoot!; return [...root.querySelectorAll('input')].findIndex((box) => box === root.activeElement); });
      await page.locator('#x input').nth(2).focus();
      await page.keyboard.press('ArrowRight');
      expect(await focused()).toBe(3);
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowLeft');
      expect(await focused()).toBe(1);
    });

    // The sign at the end of what is typed so far went to the front on a page from right to left, and a number lay on its icon.
    for (const [type, value] of [['email', 'i...@@@@'], ['url', 'i...@@@@'], ['tel', '....8888']] as const) test(`${at}: what is typed into a field of type ${type}, and its hint`, async () => {
      for (const field of [`<pm-input id="x" type="${type}" label="Field"><span slot="start">ICON</span></pm-input>`, `<div class="pm-input-group"><span data-slot="start">ICON</span><input class="pm-input" id="x" type="${type}" aria-label="Field"></div>`]) {
        await wide(field);
        const control = page.locator('input#x, #x input');
        const room = await control.evaluate((el, rtl) => Number.parseFloat(getComputedStyle(el)[rtl ? 'paddingRight' : 'paddingLeft']), dir === 'rtl');
        // The icon's place is at the side where a line starts.
        expect(room).toBeGreaterThan(30);
        const text = async () => {
          const box = await control.boundingBox();
          if (!box) throw new Error('The field is not drawn.');
          const cut = { x: box.x + (dir === 'rtl' ? 4 : room - 2), y: box.y + 4, width: box.width - room - 2, height: box.height - 8 };
          const { x, width, dots, scale } = await drawn(page, cut);
          const middle = (x - cut.x + width / 2) * scale;
          return { first: dots.filter(([left]) => left < middle).length, last: dots.filter(([left]) => left >= middle).length, start: dir === 'rtl' ? cut.x + cut.width - x - width : x - cut.x, width };
        };
        await control.evaluate((el: HTMLInputElement) => { el.placeholder = 'you@example.com'; });
        // Firefox hides the hint of a field that has an order of its own.
        expect((await text()).width).toBeGreaterThan(40);
        await control.evaluate((el: HTMLInputElement, value) => { el.placeholder = ''; el.value = value; }, value);
        const { first, last, start } = await text();
        expect(first).toBeLessThan(last);
        // It starts right beside the icon.
        expect(start).toBeLessThan(8);
      }
    });

    test(`${at}: a card number in its groups`, async () => {
      await wide('<pm-input id="x" label="Card" mask="9999 9999" value="1111 8888"></pm-input>');
      const box = (await inner('#x').boundingBox())!;
      const { x, width, dots, scale } = await drawn(page, { x: box.x + 4, y: box.y + 4, width: box.width - 8, height: box.height - 8 });
      const middle = (x - box.x - 4 + width / 2) * scale;
      // Ones have less ink than eights: they stand first.
      expect(dots.filter(([left]) => left < middle).length).toBeLessThan(dots.filter(([left]) => left >= middle).length);
      expect([dir, x > box.x + box.width / 2]).toEqual([dir, dir === 'rtl']);
    });
  }
});

test('a field that must be filled in has the mark at its label, a code in its boxes too', async () => {
  for (const tag of ['pm-input', 'pm-number-input', 'pm-phone-input', 'pm-pin-input']) {
    for (const attrs of ['', 'required']) {
      await mount(`<${tag} id="x" label="Code" ${attrs}></${tag}>`);
      expect([tag, attrs, await page.locator('#x label').first().evaluate((el) => getComputedStyle(el, '::after').content.includes('*'))]).toEqual([tag, attrs, attrs !== '']);
    }
  }
});

test('the panel of pm-color-picker has its width in a popup, and no more than its room', async () => {
  const width = (attrs: string, room: string) => mount(`<div style="inline-size: ${room}"><pm-color-picker id="x" label="Brand" value="#7c5cff" ${attrs}></pm-color-picker></div>`)
    .then(() => page.locator('#x .pm-color-area').evaluate((el) => getComputedStyle(el).width));
  expect([await width('open', '20rem'), await width('inline', '30rem'), await width('inline', '10rem')]).toEqual(['264px', '264px', '160px']);
});

describe('pm-number-input', () => {
  const valid = (at: string) => page.evaluate((at) => document.querySelector<Field>(at)!.validity.valid, at);

  test('a value that the app gave is refused for its steps where the browser\'s own field refuses it, and nowhere else', async () => {
    for (const attrs of ['value="19.99"', 'value="7" step="5"', 'value="-3" step="2"', 'value="19.99" max="20"', 'value="19.99" max="10"', 'value="19.99" min="0"', 'value="7" step="5" min="5"', 'value="7" step="0"', 'value="20"', 'value=""']) {
      await mount(`<input type="number" id="native" aria-label="Seats" ${attrs}><form><pm-number-input id="x" name="x" label="Seats" ${attrs}></pm-number-input><pm-input type="number" id="y" name="y" label="Seats" ${attrs}></pm-input></form>`);
      const native = await valid('#native');
      expect([attrs, await valid('#x'), await valid('#y'), await page.evaluate(() => document.querySelector('form')!.checkValidity())]).toEqual([attrs, native, native, native]);
    }
  });

  test('set by a script, typed, stepped and reset', async () => {
    await mount('<form><pm-number-input id="x" name="x" label="Seats" value="7" step="5"></pm-number-input></form>');
    /** In the step that sets it, as a form helper asks. */
    const given = (value: string) => page.evaluate((value) => { const x = document.querySelector<Field>('#x')!; x.value = value; return x.checkValidity(); }, value);
    expect([await given('8'), await given('12.5'), await valid('#x')]).toEqual([true, true, true]);
    /** What a person types is on the steps from 0, whatever the app gave. */
    const type = async (text: string) => {
      await inner('#x').fill('');
      await inner('#x').pressSequentially(text);
      await page.keyboard.press('Tab');
      return (await state('#x')).valid;
    };
    expect([await type('11'), (await state('#x')).message !== '']).toEqual([false, true]);
    expect([await type('10'), (await state('#x')).message]).toEqual([true, '']);
    // The value that the app gave is still one that can be left there.
    expect(await type('12.5')).toBe(true);
    await inner('#x').focus();
    await page.keyboard.press('ArrowUp');
    expect(await state('#x')).toMatchObject({ value: '15', valid: true });
    expect(await type('16')).toBe(false);
    await page.evaluate(() => document.querySelector('form')!.reset());
    expect(await state('#x')).toMatchObject({ value: '7', valid: true, message: '' });
  });

  test('a phone is asked for its digits alone only where no value is below zero', async () => {
    await mount('<pm-number-input label="A" min="-40"></pm-number-input><pm-number-input label="B" min="0"></pm-number-input><pm-number-input label="C" min="1"></pm-number-input><pm-number-input label="D"></pm-number-input>');
    expect(await page.locator('#stage [data-control]').evaluateAll((all) => all.map((el) => el.getAttribute('inputmode')))).toEqual([null, 'decimal', 'decimal', null]);
  });
});

describe('pm-range-slider', () => {
  /** The single slider above it has the same track: it says which value is where. */
  const both = async (attrs: string, dir = 'ltr') => {
    await page.evaluate((dir) => { document.documentElement.dir = dir; }, dir);
    await mount(`<form style="inline-size: 20rem; padding: 1rem"><pm-slider id="one" label="One" min="10" max="110"></pm-slider><pm-range-slider id="x" name="x" label="Two" min="10" max="110" ${attrs}></pm-range-slider></form>`);
  };
  const press = async (at: string, x: number) => { const box = (await page.locator(at).boundingBox())!; await page.mouse.click(x, box.y + box.height / 2); };
  const track = async () => { const box = (await page.locator('#x .pm-range').boundingBox())!; return (share: number) => Math.round(box.x + box.width * share); };
  const value = (at: string) => page.evaluate((at) => document.querySelector<Field>(at)!.value, at);

  for (const dir of ['ltr', 'rtl']) {
    test(`${dir}: a press on the track moves the nearer thumb there, as on a slider`, async () => {
      // Not where a thumb stands (0.2 and 0.7 from the start): a press takes hold of it, and it stays there.
      for (const share of [0.02, 0.1, 0.4, 0.6, 0.9, 0.98]) {
        await both('value="30,80"', dir);
        await listen('pm-input', 'pm-change');
        const x = (await track())(share);
        await press('#one .pm-slider', x);
        const there = Number(await value('#one'));
        await heard();
        await press('#x .pm-range', x);
        const low = Math.abs(there - 30) < Math.abs(there - 80);
        const now = low ? `${there},80` : `30,${there}`;
        expect([share, await value('#x'), await sent('x'), await heard()]).toEqual([share, now, now.split(','), [`pm-input ${now}`, `pm-change ${now}`]]);
        // The arrow keys go on from there.
        expect(await page.evaluate(() => document.getElementById('x')!.shadowRoot!.activeElement?.getAttribute('part'))).toBe(low ? 'thumb-low' : 'thumb-high');
      }
    });
  }

  test('where both thumbs are at one place, the one that can go there', async () => {
    for (const [from, share, low] of [['60,60', 0.2, true], ['60,60', 0.8, false], ['110,110', 0.5, true], ['10,10', 0.5, false]] as const) {
      await both(`value="${from}"`);
      await press('#x .pm-range', (await track())(share));
      const [a, b] = await sent('x');
      expect([from, share, a !== from.split(',')[0], b !== from.split(',')[1]]).toEqual([from, share, low, !low]);
    }
  });

  test('one that cannot be changed stays as it is', async () => {
    for (const attrs of ['disabled', 'readonly']) {
      await both(`value="30,80" ${attrs}`);
      await listen('pm-input', 'pm-change');
      await press('#x .pm-range', (await track())(0.5));
      expect([attrs, await value('#x'), await heard()]).toEqual([attrs, '30,80', []]);
    }
  });

  test('a thumb that is dragged past the other and let go there takes only itself along', async () => {
    // Let go under the track, and on it.
    for (const below of [2, -4]) {
      await both('value="30,60"');
      const thumb = await track();
      const { y, height } = (await page.locator('#x .pm-range').boundingBox())!;
      await page.mouse.move(thumb(0.215), y + height / 2);
      await page.mouse.down();
      await page.mouse.move(thumb(0.4), y + height / 2, { steps: 5 });
      await page.mouse.move(thumb(0.9), y + height + below, { steps: 5 });
      await page.mouse.up();
      await updated(page);
      expect([below, await value('#x')]).toEqual([below, '60,60']);
    }
  });

  test('two thumbs that keep apart: a press moves one no nearer, and none over an end', async () => {
    for (const [attrs, share, after, told] of [['value="30,60" min-gap="30"', 0.25, '30,60', 0], ['value="100,105" min-gap="30"', 0.99, '100,110', 2]] as const) {
      await both(attrs);
      await listen('pm-input', 'pm-change');
      await press('#x .pm-range', (await track())(share));
      expect([attrs, await value('#x'), (await heard()).length]).toEqual([attrs, after, told]);
    }
  });

  test('an end that is left out is the end of the track', async () => {
    for (const [attrs, ends] of [['min="-50" max="50"', ['-50', '50']], ['min="-100" max="-10"', ['-100', '-10']], ['min="5" value="10,"', ['10', '100']], ['value=",40"', ['0', '40']], ['value="abc,40"', ['0', '40']], ['value="20,80"', ['20', '80']]] as const) {
      await mount(`<form><pm-range-slider id="x" name="x" label="Degrees" ${attrs}></pm-range-slider></form>`);
      expect([attrs, await sent('x')]).toEqual([attrs, [...ends]]);
    }
  });

  test('two thumbs that keep apart stand on whole steps', async () => {
    await mount('<form><pm-range-slider id="x" name="x" label="Share" min="0" max="1" step="0.1" min-gap="0.1" value="0.2,0.3"></pm-range-slider></form>');
    for (const [thumb, key] of [[0, 'ArrowRight'], [1, 'ArrowLeft']] as const) {
      await page.locator('#x input').nth(thumb).focus();
      await page.keyboard.press(key);
      expect(await sent('x')).toEqual(['0.2', '0.3']);
    }
  });
});

test('a value that comes before the `max` or `step` that goes with it is there when they come', async () => {
  await mount('<form><pm-slider id="s" name="s" label="Budget"></pm-slider><pm-slider id="t" name="t" label="Share" max="1"></pm-slider><pm-rating id="r" name="r" label="Stars"></pm-rating></form>');
  await listen('pm-input', 'pm-change');
  const all = async () => [await sent('s'), await sent('t'), await sent('r')].flat();
  await set('#s', { value: '150' });
  await set('#t', { value: '0.4' });
  await set('#r', { value: 8 });
  // What the track and the stars can show for now.
  expect(await all()).toEqual(['100', '0', '5']);
  await set('#s', { max: 200 });
  await set('#t', { step: 0.1 });
  await set('#r', { max: 10 });
  expect(await all()).toEqual(['150', '0.4', '8']);
  expect(await page.locator('#r [data-on]').count()).toBe(8);
  // For a moment again without the data.
  await set('#s', { max: 100 });
  await set('#s', { max: 200 });
  expect([await sent('s'), await heard()]).toEqual([['150'], []]);
  // What a person has chosen stays.
  await set('#s', { max: 100 });
  await inner('#s').focus();
  await page.keyboard.press('ArrowLeft');
  await set('#s', { max: 200 });
  expect([await sent('s'), await heard()]).toEqual([['99'], ['pm-input 99', 'pm-change 99']]);
});

test('pm-rating keeps the focus when its message comes and when it goes', async () => {
  await mount('<pm-form no-summary><form><pm-rating id="x" name="x" label="Stars" required></pm-rating><button id="send">Send</button></form></pm-form>');
  const now = () => page.evaluate(() => { const { shadowRoot } = document.getElementById('x')!; return [document.activeElement!.id, shadowRoot!.activeElement?.className, !shadowRoot!.querySelector<HTMLElement>('[part="error"]')!.hidden]; });
  const height = () => page.locator('#x').evaluate((el) => el.getBoundingClientRect().height - el.shadowRoot!.querySelector('.pm-rating')!.getBoundingClientRect().height);
  expect(await height()).toBe(0);
  await page.locator('#send').focus();
  await page.keyboard.press('Enter');
  await eventually(async () => expect(await now()).toEqual(['x', 'pm-rating-star', true]));
  await page.keyboard.press('Space');
  await eventually(async () => expect(await now()).toEqual(['x', 'pm-rating-star', false]));
  expect([await sent('x'), await height()]).toEqual([['1'], 0]);
});

test('pm-file-upload tells a screen reader how each upload ended', async () => {
  type Upload = HTMLElement & { addFiles(files: File[]): void; removeFile(file: File): void; setProgress(file: File, percent: number): void; setStatus(file: File, status: 'uploading' | 'done' | 'error', message?: string): void };
  await mount('<pm-file-upload id="x" label="Files" multiple></pm-file-upload>');
  await page.evaluate(() => {
    const files = ['a.txt', 'b.txt', 'c.txt'].map((name) => new File(['text'], name));
    document.querySelector<Upload>('#x')!.addFiles(files);
    const { heard } = window as unknown as { heard: string[] };
    Object.assign(window, { files });
    Object.assign(document, { ariaNotify: (text: string) => { heard.push(text); } });
  });
  /** Each of these for the file with that number. */
  const said = async (...steps: [file: number, how: 'setProgress' | 'setStatus' | 'removeFile', ...rest: (string | number)[]][]) => {
    await page.evaluate((steps) => {
      const upload = document.querySelector<Upload>('#x')!;
      const { files } = window as unknown as { files: File[] };
      for (const [file, how, ...rest] of steps) Reflect.apply(upload[how], upload, [files[file], ...rest]);
    }, steps);
    await updated(page);
    return heard();
  };
  expect(await said([0, 'setProgress', 40])).toEqual([]);
  expect(await said([0, 'setProgress', 100])).toEqual(['a.txt: Uploaded']);
  expect(await said([0, 'setProgress', 100], [0, 'setStatus', 'done'])).toEqual([]);
  expect(await said([1, 'setStatus', 'error', 'Connection lost'])).toEqual(['b.txt: Connection lost']);
  // Tried again, and two that end together.
  expect(await said([1, 'setProgress', 10])).toEqual([]);
  expect(await said([1, 'setStatus', 'error'], [2, 'setProgress', 100])).toEqual(['b.txt: Upload failed. c.txt: Uploaded']);
  // One that is not in the list any more.
  expect(await said([1, 'setProgress', 10], [1, 'removeFile'], [1, 'setProgress', 100])).toEqual([]);
  // Where a browser cannot be told directly.
  await page.evaluate(() => { Object.assign(document, { ariaNotify: undefined }); });
  await said([0, 'setStatus', 'error', 'Connection lost']);
  await eventually(async () => expect(await page.locator('#pm-live').textContent()).toBe('a.txt: Connection lost'));
});

describe('pm-signature', () => {
  type Pad = HTMLElement & { strokes: { x: number; y: number }[][] };
  const PAD = (width: string) => `<form><pm-signature id="x" name="x" label="Signature" style="inline-size: ${width}"></pm-signature></form>`;
  const strokes = () => page.evaluate(() => document.querySelector<Pad>('#x')!.strokes);
  /** How far the ink goes, in CSS px: on the pad, or in the picture that the form sends. */
  const ink = (of: 'pad' | 'form') => page.evaluate(async (of) => {
    let canvas = document.getElementById('x')!.shadowRoot!.querySelector('canvas')!;
    if (of === 'form') {
      const image = Object.assign(new Image(), { src: String(new FormData(document.querySelector('form')!).get('x')) });
      await image.decode();
      canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
      canvas.getContext('2d')!.drawImage(image, 0, 0);
    }
    const { data, width, height } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    const xs: number[] = [], ys: number[] = [];
    for (let i = 3; i < data.length; i += 4) if (data[i]) { xs.push((i >> 2) % width); ys.push(Math.floor((i >> 2) / width)); }
    const px = (n: number) => Math.round(n / devicePixelRatio);
    const [min, max] = [(all: number[]) => all.reduce((a, b) => Math.min(a, b), Infinity), (all: number[]) => all.reduce((a, b) => Math.max(a, b), 0)];
    return { left: px(min(xs)), right: px(max(xs)), top: px(min(ys)), bottom: px(max(ys)), width: px(width), height: px(height) };
  }, of);
  const line = async (from: [number, number], to: [number, number]) => {
    const box = (await page.locator('#x canvas').boundingBox())!;
    await page.mouse.move(box.x + from[0], box.y + from[1]);
    await page.mouse.down();
    await page.mouse.move(box.x + to[0], box.y + to[1], { steps: 6 });
    await page.mouse.up();
    await updated(page);
  };

  test('signed on a wide pad and shown on a narrow one: all of it is there, and the next line is where it is drawn', async () => {
    await mount(PAD('35rem'));
    await line([20, 20], [530, 100]);
    expect(await ink('pad')).toMatchObject({ left: expect.closeTo(20, -1), right: expect.closeTo(530, -1) });
    const kept = await strokes();
    await page.evaluate(() => { document.getElementById('x')!.style.inlineSize = '16rem'; });
    await settle(page);
    const pad = await ink('pad');
    expect(pad.width).toBeLessThan(260);
    expect([pad.right < pad.width, pad.right > pad.width * 0.85, pad.bottom < 60]).toEqual([true, true, true]);
    await line([20, 130], [230, 130]);
    const both = await ink('pad');
    expect(Math.abs(both.bottom - 130)).toBeLessThan(3);
    // The form sends both lines, as large as the first one was drawn.
    const form = await ink('form');
    expect([form.right > 520, form.bottom > 200, form.bottom < form.height]).toEqual([true, true, true]);
    // An app that has kept the strokes shows them on another pad.
    await mount(PAD('16rem'));
    await set('#x', { strokes: kept });
    const later = await ink('pad');
    expect([later.right < later.width, later.right > later.width * 0.85]).toEqual([true, true]);
    // On a pad with room for them they are as large as they were.
    await mount(PAD('40rem'));
    await set('#x', { strokes: kept });
    expect(Math.abs((await ink('pad')).right - 530)).toBeLessThan(4);
  });

  test('a line whose pointer the browser takes away is none', async () => {
    await mount(PAD('30rem'));
    const begun = () => page.evaluate(() => {
      const pad = document.getElementById('x')!.shadowRoot!.querySelector('canvas')!;
      const { left, top } = pad.getBoundingClientRect();
      // The pointer is one that no browser knows.
      pad.setPointerCapture = () => {};
      const send = (type: string, x: number) => pad.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0, buttons: 1, bubbles: true, clientX: left + x, clientY: top + 40 }));
      send('pointerdown', 20);
      for (let x = 30; x < 120; x += 10) send('pointermove', x);
      send('pointercancel', 120);
    });
    await begun();
    await updated(page);
    expect([await strokes(), await page.evaluate(() => new FormData(document.querySelector('form')!).get('x')), (await ink('pad')).right]).toEqual([[], null, 0]);
    await line([20, 20], [200, 60]);
    await begun();
    await updated(page);
    expect([(await strokes()).length, (await ink('pad')).bottom < 70]).toEqual([1, true]);
  });

  test.skipIf(BROWSER !== 'chromium')('a hand that comes to rest on the pad is not part of the line, and a pen takes over from it', async () => {
    const tablet = await browser.newContext({ viewport: { width: 1000, height: 800 }, hasTouch: true });
    const before = page;
    page = await tablet.newPage();
    try {
      await page.goto(url);
      await page.waitForFunction(() => !!customElements.get('pm-signature'));
      await mount(PAD('30rem'), page);
      const { x, y } = (await page.locator('#x canvas').boundingBox())!;
      const session = await tablet.newCDPSession(page);
      const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: [id: number, x: number, y: number][]) => session.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, left, top]) => ({ id, x: x + left, y: y + top })) });
      const ends = async () => (await strokes()).map((points) => [points[0], points.at(-1)].map((p) => `${Math.round(p!.x)},${Math.round(p!.y)}`).join(' to '));
      await touch('touchStart', [0, 20, 20]);
      for (let i = 1; i <= 4; i++) await touch('touchMove', [0, 20 + i * 20, 20 + i * 12]);
      await touch('touchStart', [0, 100, 68], [1, 250, 120]);
      await touch('touchMove', [0, 120, 78], [1, 252, 122]);
      // The hand is lifted first.
      await touch('touchMove', [0, 120, 78]);
      await touch('touchMove', [0, 140, 88]);
      await touch('touchEnd');
      await updated(page);
      expect(await ends()).toEqual(['20,20 to 140,88']);
      await page.evaluate(() => document.querySelector('form')!.reset());
      // The hand is there first.
      await touch('touchStart', [0, 250, 120]);
      const pen = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', left: number, top: number) => session.send('Input.dispatchMouseEvent', { type, x: x + left, y: y + top, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen' });
      await pen('mousePressed', 30, 30);
      await pen('mouseMoved', 90, 60);
      await touch('touchMove', [0, 254, 124]);
      await pen('mouseReleased', 90, 60);
      await touch('touchEnd');
      await updated(page);
      expect(await ends()).toEqual(['30,30 to 90,60']);
    } finally { page = before; await tablet.close(); }
  });
});

describe('pm-format-number with `count-up`', () => {
  const FAR = '<div style="block-size: 3000px"></div><pm-format-number id="x" value="48210" count-up></pm-format-number>';
  const shown = () => page.locator('#x span[aria-hidden="true"]').textContent().then((text) => text?.replace(/\D/g, ''));

  test('stands there at once for a reader who wants less motion, far down the page too', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    try {
      await mount(FAR);
      expect(await shown()).toBe('48210');
      await set('#x', { value: 7 });
      expect(await shown()).toBe('7');
    } finally { await page.emulateMedia({ reducedMotion: null }); }
  });

  test('is the final value on paper', async () => {
    await mount(FAR);
    expect(await shown()).toBe('0');
    // Only Chrome makes a PDF; the others say that they print in the same way.
    if (BROWSER === 'chromium') await page.pdf();
    else await page.evaluate(() => { dispatchEvent(new Event('beforeprint')); });
    expect(await shown()).toBe('48210');
  });
});

test('no page errors', () => { expect(errors).toEqual([]); });
