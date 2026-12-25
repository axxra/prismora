/**
 * What a person does in a field, and what the page and its form make of it, in a real browser. The browser's own field
 * stands beside Prismora's wherever it says what is right: Enter, a `<label>` of the page, Send with empty fields,
 * a reset, half a date, a mask, the press that ends the typing. Runs in Chrome, Firefox and WebKit.
 */
import { describe, expect, test } from 'bun:test';
import type { Browser, BrowserContext, Page } from 'playwright-core';
import { BROWSER, eventually, settle, updated } from './serve';
import { type Field, stage } from './stage';

let browser: Browser;
let ctx: BrowserContext;
let page: Page;
let url = '';
const { errors, mount, listen, heard, state, inner } = stage((opened) => { ({ browser, ctx, page, url } = opened); });

describe('Enter', () => {
  const send = async (fields: string) => {
    await mount(`<form>${fields}</form>`);
    await page.locator('input#x, #x [data-control]').first().focus();
    await page.keyboard.press('Enter');
    return (await heard()).length;
  };

  test('without a submit button it sends a form with one field to type in, and none with two', async () => {
    const typed = ['<input aria-label="Two">', '<pm-input label="Two" type="password"></pm-input>', '<pm-number-input label="Two"></pm-number-input>', '<pm-phone-input label="Two"></pm-phone-input>',
      '<pm-date-picker label="Two"></pm-date-picker>', '<pm-time-picker label="Two"></pm-time-picker>', '<pm-combobox label="Two"><option value="a">A</option></pm-combobox>'];
    const chosen = ['', '<textarea aria-label="Two"></textarea><input type="checkbox" aria-label="Three"><input type="hidden" name="a">', '<pm-textarea label="Two"></pm-textarea>', '<pm-checkbox>Two</pm-checkbox>', '<pm-slider label="Two"></pm-slider>',
      '<pm-select label="Two"><option value="a">A</option></pm-select>', '<pm-button>Two</pm-button>'];
    for (const x of ['<input id="x" aria-label="One">', '<pm-input id="x" label="One"></pm-input>', '<pm-number-input id="x" label="One"></pm-number-input>', '<pm-phone-input id="x" label="One"></pm-phone-input>']) {
      for (const other of typed) {
        // The browser counts its own fields alone.
        if (!x.startsWith('<pm') && other.startsWith('<pm')) continue;
        expect([x, other, await send(x + other)]).toEqual([x, other, 0]);
      }
      for (const other of chosen) expect([x, other, await send(x + other)]).toEqual([x, other, 1]);
    }
  });

  test('Ctrl+Enter in a text area sends a form without a submit button, however many fields it has', async () => {
    await mount('<form><pm-input label="Title"></pm-input><pm-input label="Tags"></pm-input><pm-textarea id="x" label="Text"></pm-textarea></form>');
    await inner('#x').focus();
    await page.keyboard.press('Control+Enter');
    expect(await heard()).toEqual(['submit']);
  });

  test('what was typed is told before the form is sent, once', async () => {
    const fields: [markup: string, key: string, change: string, typed: string, value: string][] = [
      ['<input id="x" aria-label="Name">', 'Enter', 'change', 'abc', 'abc'],
      ['<pm-input id="x" label="Name"></pm-input>', 'Enter', 'pm-change', 'abc', 'abc'],
      ['<pm-input id="x" label="Code" mask="99-99"></pm-input>', 'Enter', 'pm-change', '1234', '12-34'],
      ['<pm-number-input id="x" label="Seats"></pm-number-input>', 'Enter', 'pm-change', '12', '12'],
      ['<pm-phone-input id="x" label="Phone" country="US"></pm-phone-input>', 'Enter', 'pm-change', '4155550123', '+14155550123'],
      ['<pm-textarea id="x" label="Text"></pm-textarea>', 'Control+Enter', 'pm-change', 'abc', 'abc'],
    ];
    for (const [markup, key, change, typed, value] of fields) {
      await mount(`<form>${markup}<button>Send</button></form>`);
      await listen(change);
      await page.locator('input#x, #x [data-control]').focus();
      await page.keyboard.type(typed);
      expect([markup, await heard()]).toEqual([markup, []]);
      await page.keyboard.press(key);
      expect([markup, await heard()]).toEqual([markup, [`${change} ${value}`, 'submit']]);
      // Sent again without a change, and left: nothing new to tell.
      await page.keyboard.press(key);
      await page.keyboard.press('Tab');
      expect([markup, await heard()]).toEqual([markup, ['submit']]);
      await page.locator('input#x, #x [data-control]').focus();
      await page.keyboard.press('End');
      await page.keyboard.press('Backspace');
      await page.keyboard.press('Tab');
      expect([markup, (await heard()).length]).toEqual([markup, 1]);
    }
  });
});

test('Enter presses a picture that is the button of the form', async () => {
  for (const two of ['<input id="x" aria-label="One"><input aria-label="Two">', '<pm-input id="x" label="One"></pm-input><pm-input label="Two"></pm-input>']) {
    for (const [buttons, first] of [['<input type="image" alt="Go" name="go">', 'go'], ['<input type="image" alt="Go" name="go"><button name="later">Later</button>', 'go'], ['<button name="now">Now</button><input type="image" alt="Go" name="go">', 'now']] as const) {
      await mount(`<form>${two}${buttons}</form>`);
      await page.evaluate(() => document.querySelector('form')!.addEventListener('submit', (e) => { (window as unknown as { heard: string[] }).heard.push(e.submitter?.getAttribute('name') ?? 'none'); }));
      await page.locator('input#x, #x [data-control]').first().focus();
      await page.keyboard.press('Enter');
      expect([two, buttons, await heard()]).toEqual([two, buttons, ['submit', first]]);
    }
  }
});

test('`pm-change` comes when the value is another one, as `change` of the browser\'s own field', async () => {
  const fields = [['<input id="x" aria-label="Name">', 'change'], ['<pm-input id="x" label="Name"></pm-input>', 'pm-change'], ['<pm-textarea id="x" label="Text"></pm-textarea>', 'pm-change'], ['<pm-number-input id="x" label="Seats"></pm-number-input>', 'pm-change'], ['<pm-phone-input id="x" label="Phone" country="US"></pm-phone-input>', 'pm-change']] as const;
  for (const [markup, change] of fields) {
    await mount(`${markup}<button id="next">Next</button>`);
    await listen(change);
    const type = async (...keys: string[]) => {
      await page.locator('input#x, #x [data-control]').first().focus();
      for (const key of keys) await page.keyboard.press(key);
      await page.locator('#next').focus();
      return (await heard()).length;
    };
    expect([markup, await type('4', 'Backspace')]).toEqual([markup, 0]);
    // The app takes back what was typed.
    await page.evaluate(() => { for (const type of ['input', 'pm-input']) document.getElementById('x')!.addEventListener(type, (e) => { (e.currentTarget as Field).value = ''; }, { once: true }); });
    expect([markup, await type('4')]).toEqual([markup, 0]);
    await page.evaluate(() => { const x = document.getElementById('x')!; x.replaceWith(x.cloneNode()); });
    expect([markup, await type('4', '1', 'Backspace')]).toEqual([markup, 1]);
  }
});

/** Every field that a page can put a `<label>` to: its tag, the role a screen reader names, what is in it, and whether it has a name of its own. */
const LABELLED: [tag: string, role: Parameters<Page['getByRole']>[0], inside?: string, attrs?: string][] = [
  ['pm-input', 'textbox'], ['pm-textarea', 'textbox'], ['pm-number-input', 'spinbutton'], ['pm-phone-input', 'textbox'], ['pm-pin-input', 'group'],
  ['pm-checkbox', 'checkbox'], ['pm-switch', 'switch'], ['pm-slider', 'slider'], ['pm-range-slider', 'group'], ['pm-rating', 'radiogroup'], ['pm-file-upload', 'button'], ['pm-signature', 'img'],
  ['pm-select', 'combobox', '<option value="a">Alpha</option>'], ['pm-combobox', 'combobox', '<option value="a">Alpha</option>'],
  ['pm-radio-group', 'group', '<pm-radio value="a">Alpha</pm-radio>'], ['pm-checkbox-group', 'group', '<pm-choice value="a">Alpha</pm-choice>'],
  ['pm-segmented', 'radiogroup', '<pm-segment value="a">Alpha</pm-segment>'], ['pm-toggle-group', 'group', '<pm-toggle value="a">Alpha</pm-toggle>'],
  ['pm-date-picker', 'combobox'], ['pm-time-picker', 'combobox'], ['pm-color-picker', 'textbox'],
  ['pm-cascader', 'combobox', '', `options='[{"value":"a","label":"Alpha"}]'`], ['pm-tree-select', 'combobox', '', `options='[{"value":"a","label":"Alpha"}]'`], ['pm-transfer', 'group', '', `options='[{"value":"a","label":"Alpha"}]'`],
];

describe('a field without a `label` is called what the page calls it', () => {
  for (const [tag, role, inside = '', attrs = ''] of LABELLED) {
    test(tag, async () => {
      const field = (more = '') => `<${tag} id="x" ${attrs} ${more}>${inside}</${tag}>`;
      const named = async (name: string) => (await page.locator('#stage').getByRole(role, { name: new RegExp(`^${name}\\b`) }).count()) > 0;
      for (const [how, markup] of [['for', `<label for="x">Your answer</label>${field()}`], ['around', `<label>Your answer ${field()}</label>`], ['aria-label', field('aria-label="Your answer"')]] as const) {
        await mount(markup);
        expect([how, await named('Your answer')]).toEqual([how, true]);
        // The words change with the language of the page.
        await page.evaluate(() => {
          const label = document.querySelector('#stage label');
          if (label) label.firstChild!.textContent = 'Ihre Antwort ';
          else document.getElementById('x')!.setAttribute('aria-label', 'Ihre Antwort');
        });
        await eventually(async () => expect([how, await named('Ihre Antwort')]).toEqual([how, true]));
      }
      // Its own `label` counts, also beside one of the page.
      await mount(`<label for="x">Your answer</label>${field('label="Colour"')}`);
      expect([await named('Colour'), await named('Your answer')]).toEqual([true, false]);
    });
  }

  test('by `aria-labelledby` before anything else, also when the words change', async () => {
    for (const tag of ['pm-input', 'pm-checkbox', 'pm-rating']) {
      await mount(`<span id="t">Delivery</span> <span id="u">address</span><label for="x">Other</label><${tag} id="x" aria-label="Else" aria-labelledby="t gone u"></${tag}>`);
      const inside = () => page.evaluate(() => { const root = document.getElementById('x')!.shadowRoot!; return root.querySelector('[aria-label]')?.getAttribute('aria-label') ?? root.querySelector('label')!.textContent!.trim(); });
      expect([tag, await inside()]).toEqual([tag, 'Delivery address']);
      await page.evaluate(() => { document.getElementById('t')!.textContent = 'Billing'; });
      await eventually(async () => expect([tag, await inside()]).toEqual([tag, 'Billing address']));
      await page.evaluate(() => document.getElementById('x')!.removeAttribute('aria-labelledby'));
      await eventually(async () => expect([tag, await inside()]).toEqual([tag, 'Else']));
    }
  });

  test('the labels are the ones that the browser gives the field, also when they change while the fields draw', async () => {
    await mount(`<label for="a">One</label><label for="a">Two</label><pm-input id="a"></pm-input><label>Around <pm-checkbox id="b"></pm-checkbox><pm-input id="c"></pm-input></label>
      <label for="d">First of two</label><pm-input id="d" class="d"></pm-input><pm-input id="d" class="d2"></pm-input><label for="b">Also</label><pm-input id="e"></pm-input>
      <label for="gone">None <pm-input id="f"></pm-input></label><div id="host"></div>`);
    const read = () => page.evaluate(() => {
      const root = document.getElementById('host')!.shadowRoot;
      return [...document.querySelectorAll('#stage :is(pm-input, pm-checkbox)'), ...root?.querySelectorAll('pm-input') ?? []].map((el) => {
        const own = (node: Node): string => (node === el ? '' : node.nodeType === Node.TEXT_NODE ? node.nodeValue ?? '' : [...node.childNodes].map(own).join(''));
        const inside = el.shadowRoot!.querySelector('[aria-label]')?.getAttribute('aria-label') ?? el.shadowRoot!.querySelector('label')?.textContent ?? '';
        return { is: inside.trim(), native: [...(el as Field & { labels: NodeList }).labels].map((node) => own(node).trim()).join(' ') };
      });
    });
    const same = async (names: string[]) => { const got = await read(); expect(got.map(({ is }) => is)).toEqual(names); expect(got.map(({ native }) => native)).toEqual(names); };
    await same(['One Two', 'Around Also', '', 'First of two', '', '', '']);
    // All in one step: fields in the page and in a shadow root, and between their draws the page moves the labels on.
    await page.evaluate(async () => {
      const [stage, host] = [document.getElementById('stage')!, document.getElementById('host')!];
      host.attachShadow({ mode: 'open' }).innerHTML = '<label for="a">In the shadow</label><pm-input id="a"></pm-input>';
      const first = document.createElement('pm-input');
      first.id = 'g';
      stage.prepend(first);
      void first.updateComplete.then(() => { stage.querySelector('label')!.htmlFor = 'h'; stage.insertAdjacentHTML('beforeend', '<label for="h">New</label>'); });
      const last = document.createElement('pm-input');
      last.id = 'h';
      stage.append(last);
      await last.updateComplete;
      last.requestUpdate();
      await last.updateComplete;
      const a = stage.querySelector<Field & HTMLElementTagNameMap['pm-input']>('#a')!;
      a.requestUpdate();
      await a.updateComplete;
    });
    await same(['', 'Two', 'Around Also', '', 'First of two', '', '', '', 'One New', 'In the shadow']);
  });

  test('one look at the page finds the labels of all fields that draw together', async () => {
    await mount('');
    expect(await page.evaluate(async () => {
      let looks = 0, lists = 0;
      const look = Document.prototype.querySelectorAll;
      const labels = Object.getOwnPropertyDescriptor(ElementInternals.prototype, 'labels')!;
      Document.prototype.querySelectorAll = function (this: Document, selector: string) { if (selector === 'label') looks++; return look.call(this, selector); };
      Object.defineProperty(ElementInternals.prototype, 'labels', { ...labels, get(this: ElementInternals) { lists++; return labels.get!.call(this) as NodeList; } });
      const stage = document.getElementById('stage')!;
      stage.innerHTML = Array.from({ length: 100 }, (_, i) => `<label for="f${i}">Field ${i}</label><pm-input id="f${i}"></pm-input>`).join('');
      const fields = [...stage.querySelectorAll('pm-input')];
      await Promise.all(fields.map((field) => field.updateComplete));
      const named = fields.filter((field, i) => field.shadowRoot!.querySelector('label')?.textContent?.trim() === `Field ${i}`).length;
      Document.prototype.querySelectorAll = look;
      Object.defineProperty(ElementInternals.prototype, 'labels', labels);
      return { named, looks, lists };
    })).toEqual({ named: 100, looks: 1, lists: 0 });
  });

  test('a <label> that comes later is read when the focus comes to the field', async () => {
    await mount('<pm-input id="x"></pm-input>');
    await page.evaluate(() => { const label = document.createElement('label'); label.htmlFor = 'x'; label.textContent = 'Street'; document.getElementById('stage')!.append(label); });
    await inner('#x').focus();
    await eventually(async () => expect(await page.getByRole('textbox', { name: 'Street' }).count()).toBe(1));
  });

  test('the browser looks for the labels of a page only where there is no other name', async () => {
    await mount('<pm-checkbox id="a" aria-label="Row 1"></pm-checkbox><pm-input id="b" label="Name"></pm-input><pm-rating id="c" aria-label="Stars"></pm-rating><pm-input id="d"></pm-input>');
    const asked = await page.evaluate(async () => {
      const seen: string[] = [];
      const look = Document.prototype.querySelectorAll;
      let drawn = '';
      Document.prototype.querySelectorAll = function (this: Document, selector: string) { if (selector === 'label') seen.push(drawn); return look.call(this, selector); };
      for (const el of document.querySelectorAll<Field & { updateComplete: Promise<unknown>; requestUpdate(): void }>('#stage > *')) {
        drawn = el.id;
        el.requestUpdate();
        await el.updateComplete;
      }
      Document.prototype.querySelectorAll = look;
      return seen;
    });
    expect([...new Set(asked)]).toEqual(['d']);
  });

  test('pm-form names it so in its summary', async () => {
    await mount('<pm-form><form><label for="m">E-mail</label><pm-input id="m" name="mail" required></pm-input><button>Send</button></form></pm-form>');
    await page.locator('#stage button').click();
    expect(await page.locator('.pm-form-summary li').allTextContents()).toEqual([expect.stringMatching(/^E-mail: /)]);
  });
});

describe('a press on the page\'s <label>, and click() from a script', () => {
  for (const tag of ['pm-checkbox', 'pm-switch']) {
    test(`${tag}: ticks the box, once`, async () => {
      for (const markup of [`<label id="l" for="x">Newsletter</label><${tag} id="x" name="x"></${tag}>`, `<label id="l">Newsletter <${tag} id="x" name="x"></${tag}></label>`]) {
        await mount(`<form>${markup}</form>`);
        await page.evaluate(() => {
          const x = document.getElementById('x')!;
          const { heard } = window as unknown as { heard: string[] };
          x.addEventListener('click', () => heard.push('click'));
          x.addEventListener('pm-change', () => heard.push('pm-change'));
        });
        const on = () => page.evaluate(() => [document.querySelector<Field>('#x')!.checked, new FormData(document.querySelector('form')!).has('x')]);
        await page.locator('#l').click({ position: { x: 5, y: 5 } });
        expect([markup, await on(), await heard()]).toEqual([markup, [true, true], ['click', 'pm-change']]);
        await page.locator('#x input').click();
        expect([markup, await on(), await heard()]).toEqual([markup, [false, false], ['click', 'pm-change']]);
        await page.evaluate(() => document.getElementById('x')!.click());
        expect([markup, await on(), await heard()]).toEqual([markup, [true, true], ['click', 'pm-change']]);
        // Not to be changed now: as a native box.
        await page.evaluate(() => document.getElementById('x')!.setAttribute('disabled', ''));
        await page.evaluate(() => document.getElementById('x')!.click());
        expect([markup, await heard()]).toEqual([markup, []]);
      }
    });
  }

  test('a press beside the box does not tick it, one on a label that lies over it does', async () => {
    for (const tag of ['pm-checkbox', 'pm-switch']) {
      const pressed = async (markup: string, at: string) => {
        await mount(markup);
        await page.locator(at).click({ position: { x: 6, y: 6 } });
        return page.evaluate(() => document.querySelector<Field>('#x')!.checked);
      };
      expect([tag, await pressed(`<${tag} id="x" style="display: block; padding: 2rem">Terms</${tag}>`, '#x')]).toEqual([tag, false]);
      expect([tag, await pressed(`<div style="position: relative; padding: 2rem"><${tag} id="x">Terms</${tag}><label id="over" for="x" style="position: absolute; inset: 0"></label></div>`, '#over')]).toEqual([tag, true]);
    }
  });

  test('a text field takes the focus, a file field opens the chooser', async () => {
    await mount('<label id="l" for="x">Name</label><pm-input id="x"></pm-input><label id="f" for="y">Photo</label><pm-file-upload id="y"></pm-file-upload>');
    await page.locator('#l').click();
    expect(await page.evaluate(() => document.activeElement!.id)).toBe('x');
    await Promise.all([page.waitForEvent('filechooser'), page.locator('#f').click()]);
  });
});

describe('Send with every required field empty, in a plain form', () => {
  const FIELDS = LABELLED.filter(([tag]) => !['pm-slider', 'pm-range-slider', 'pm-segmented'].includes(tag))
    .map(([tag, , inside = '', attrs = '']) => `<${tag} name="${tag}" label="Field" required ${tag === 'pm-select' ? 'placeholder="Choose"' : ''} ${attrs}>${inside}</${tag}>`).join('');
  /** For each field: marked as wrong, its message, and the colours of every line in it. */
  const looks = async () => {
    // A line under the mouse has a colour of its own.
    await page.mouse.move(0, 0);
    await updated(page);
    await settle(page);
    return page.evaluate(() => Object.fromEntries([...document.querySelectorAll<Field>('#stage [name^="pm-"]')].map((el) => {
      const inside = [...el.shadowRoot!.querySelectorAll<HTMLElement>('*')];
      const message = inside.find((e) => e.matches('.pm-error') && !e.hidden)?.textContent?.trim() ?? '';
      return [el.localName, { marked: inside.some((e) => e.matches('[aria-invalid="true"], [data-invalid]')), message: message !== '', lines: inside.map((e) => getComputedStyle(e).borderTopColor).join() }];
    })));
  };

  test('says at each what is missing, and a reset takes all of it back', async () => {
    await mount(`<form>${FIELDS}<button id="send">Send</button><button id="clear" type="reset">Clear</button></form>`);
    const fresh = await looks();
    for (const [tag, { marked, message }] of Object.entries(fresh)) expect([tag, marked, message]).toEqual([tag, false, false]);
    for (const clear of ['#clear', 'form.reset()']) {
      await page.locator('#send').click();
      for (const [tag, { message }] of Object.entries(await looks())) expect([tag, message]).toEqual([tag, true]);
      expect(await heard()).toEqual([]);
      // Out of the first wrong field, where Send has put the focus: a field that has it is drawn in another colour.
      await page.locator('#clear').focus();
      if (clear === '#clear') await page.locator(clear).click();
      else await page.evaluate(() => document.querySelector('form')!.reset());
      const after = await looks();
      for (const [tag, look] of Object.entries(after)) expect([clear, tag, look]).toEqual([clear, tag, fresh[tag]!]);
    }
  });

  test('a form that only asks shows nothing', async () => {
    await mount(`<form>${FIELDS}</form>`);
    expect(await page.evaluate(() => document.querySelector('form')!.checkValidity())).toBe(false);
    for (const [tag, { marked, message }] of Object.entries(await looks())) expect([tag, marked, message]).toEqual([tag, false, false]);
    expect(await page.evaluate(() => document.querySelector('form')!.reportValidity())).toBe(false);
    for (const [tag, { message }] of Object.entries(await looks())) expect([tag, message]).toEqual([tag, true]);
  });

  test('an editor shows what is missing when its form is sent, not when a script asks', async () => {
    for (const tag of ['pm-editor', 'pm-block-editor']) {
      await mount(`<form><${tag} name="text" label="Text" required></${tag}></form>`);
      const marked = async (ask: 'checkValidity' | 'reportValidity', at: string) => {
        const valid = await page.evaluate(([ask, at]) => document.querySelector<HTMLFormElement>(at)![ask](), [ask, at] as const);
        await updated(page);
        return [valid, await page.locator(`${tag} [aria-invalid="true"]`).count()];
      };
      for (const at of ['form', tag]) expect([tag, at, ...await marked('checkValidity', at)]).toEqual([tag, at, false, 0]);
      expect([tag, ...await marked('reportValidity', 'form')]).toEqual([tag, false, 1]);
    }
  });

  test('an editor says what is missing in a pm-form and in a step of a pm-wizard, as the fields beside it do', async () => {
    const fields = ['pm-input', 'pm-editor', 'pm-block-editor', 'pm-rating'].map((tag) => `<${tag} name="${tag}" label="Text" required></${tag}>`).join('');
    const said = () => page.evaluate(() => [...document.querySelectorAll('#stage [name^="pm-"]')].filter((el) => [...(el.shadowRoot ?? el).querySelectorAll<HTMLElement>('.pm-error')].some((e) => !e.hidden && e.textContent)).map((el) => el.localName));
    for (const [around, send] of [[`<pm-form><form>${fields}<button>Send</button></form></pm-form>`, 'Send'], [`<pm-wizard><pm-wizard-step label="One">${fields}</pm-wizard-step><pm-wizard-step label="Two"></pm-wizard-step></pm-wizard>`, 'Next']] as const) {
      await mount(around);
      expect(await said()).toEqual([]);
      await page.getByRole('button', { name: send, exact: true }).click();
      await updated(page);
      expect([send, await said()]).toEqual([send, ['pm-input', 'pm-editor', 'pm-block-editor', 'pm-rating']]);
    }
  });

  test('a check of the app\'s own on the form stays, and a field may be called `checkValidity`', async () => {
    const answers = await page.evaluate(async () => {
      const own = document.createElement('form');
      let asked = 0;
      own.checkValidity = () => { asked++; return HTMLFormElement.prototype.checkValidity.call(own); };
      own.innerHTML = '<pm-input label="Name" required></pm-input>';
      const named = document.createElement('form');
      named.innerHTML = '<input name="checkValidity" aria-label="Check"><pm-input label="Name" required></pm-input>';
      document.getElementById('stage')!.append(own, named);
      const field = own.querySelector<Field & { updateComplete: Promise<unknown> }>('pm-input')!;
      await field.updateComplete;
      const valid = own.checkValidity();
      await field.updateComplete;
      return { valid, asked, marked: !!field.shadowRoot!.querySelector('[aria-invalid]') };
    });
    expect([answers, errors]).toEqual([{ valid: false, asked: 1, marked: false }, []]);
  });

  test('a field left with a wrong value, then a reset: the border is the one of a fresh field', async () => {
    await mount('<form><pm-input id="x" name="pm-x" label="E-mail" type="email" required></pm-input><pm-textarea id="y" name="pm-y" label="Text" required></pm-textarea></form>');
    const fresh = await looks();
    await inner('#x').focus();
    await page.keyboard.type('ada');
    await page.keyboard.press('Tab');
    await page.keyboard.type('a');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Tab');
    await eventually(async () => { for (const look of Object.values(await looks())) expect(look).toMatchObject({ marked: true, message: true }); });
    await page.evaluate(() => { document.querySelector('form')!.reset(); (document.activeElement as HTMLElement).blur(); });
    expect(await looks()).toEqual(fresh);
  });
});

describe('what the browser cannot read yet', () => {
  /** Half of what each type wants, typed as a person does. Only Chrome's date fields can be left half filled in. */
  const HALF: [type: string, keys: string][] = [['number', '1e'], ['number', '-'], ...(BROWSER === 'chromium' ? [['date', '05'], ['time', '10'], ['datetime-local', '0512'], ['month', 'May']] as [string, string][] : [])];
  const pair = (type: string) => `<input id="n" type="${type}" aria-label="Browser"><pm-input id="x" type="${type}" label="Prismora"></pm-input>${type === 'number' ? '<pm-number-input id="y" label="Number"></pm-number-input>' : ''}`;
  const fields = (type: string) => (type === 'number' ? ['#x', '#y'] : ['#x']);
  const type = async (at: string, keys: string) => { await page.locator(at === '#n' ? at : `${at} [data-control]`).focus(); await page.keyboard.type(keys); };

  test('a form is not sent with it, by the mouse, by Enter or by a script, as with the browser\'s own field', async () => {
    for (const [kind, keys] of HALF) {
      for (const at of ['#n', ...fields(kind)]) {
        for (const how of ['mouse', 'Enter', 'script']) {
          await mount(`<form>${pair(kind)}<button id="send">Send</button></form>`);
          await type(at, keys);
          expect([kind, at, await page.evaluate((at) => document.querySelector<Field>(at)!.checkValidity(), at)]).toEqual([kind, at, false]);
          expect([kind, at, await page.evaluate(() => document.querySelector('form')!.checkValidity())]).toEqual([kind, at, false]);
          if (how === 'mouse') await page.locator('#send').click();
          else if (how === 'Enter') await page.keyboard.press('Enter');
          else await page.evaluate(() => document.querySelector('form')!.requestSubmit());
          expect([kind, keys, at, how, await heard()]).toEqual([kind, keys, at, how, []]);
        }
      }
    }
  });

  test('a reset and an empty value from the app clear it', async () => {
    for (const [kind, keys] of HALF) {
      for (const at of fields(kind)) {
        await mount(`<form>${pair(kind)}<button>Send</button><button id="clear" type="reset">Clear</button></form>`);
        await type(at, keys);
        await page.locator('#clear').click();
        await updated(page);
        expect([kind, at, 'reset', await state(at)]).toEqual([kind, at, 'reset', { value: '', text: '', valid: true, message: '' }]);
        await type(at, keys);
        await page.locator('#clear').focus();
        await eventually(async () => expect((await state(at)).message).not.toBe(''));
        await page.evaluate((at) => { document.querySelector<Field>(at)!.value = ''; }, at);
        await updated(page);
        expect([kind, at, 'value', await state(at)]).toEqual([kind, at, 'value', { value: '', text: '', valid: true, message: '' }]);
        await page.evaluate(() => document.querySelector('form')!.requestSubmit());
        expect([kind, at, await heard()]).toEqual([kind, at, ['submit']]);
      }
    }
  });

  test('an app that writes back what it hears leaves a number alone while it is typed', async () => {
    for (const at of ['#x', '#y']) {
      await mount(`<form>${pair('number')}</form>`);
      await page.evaluate((at) => {
        const el = document.querySelector<Field>(at)!;
        el.addEventListener('pm-input', (e) => { const { value } = (e as CustomEvent<{ value: string }>).detail; el.value = value; queueMicrotask(() => { el.value = value; }); });
      }, at);
      await type(at, '1e3');
      expect([at, (await state(at)).value]).toEqual([at, '1e3']);
    }
  });
});

describe('the first press after a wrong entry', () => {
  test('counts: the message waits until the button under the field is released', async () => {
    const fields: [markup: string, typed: string][] = [
      ['<pm-input id="x" label="E-mail" type="email"></pm-input>', 'ada'],
      ['<pm-input id="x" label="Password" type="password" minlength="12"></pm-input>', 'short'],
      ['<pm-textarea id="x" label="Text" value="a" required></pm-textarea>', '\b'],
      ['<pm-number-input id="x" label="Seats" max="5"></pm-number-input>', '9'],
      ['<pm-phone-input id="x" label="Phone" country="US"></pm-phone-input>', '415'],
      ['<pm-date-picker id="x" label="Due"></pm-date-picker>', 'nonsense'],
      ['<pm-time-picker id="x" label="Start"></pm-time-picker>', 'nonsense'],
    ];
    for (const [markup, typed] of fields) {
      await mount(`${markup}<div><button id="cancel">Cancel</button></div>`);
      await page.evaluate(() => document.getElementById('cancel')!.addEventListener('click', () => (window as unknown as { heard: string[] }).heard.push('click')));
      await inner('#x').focus();
      await page.keyboard.press('End');
      if (typed === '\b') await page.keyboard.press('Backspace');
      else await page.keyboard.type(typed);
      const box = (await page.locator('#cancel').boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + 3);
      await page.mouse.down();
      await updated(page);
      expect([markup, (await page.locator('#cancel').boundingBox())!.y]).toEqual([markup, box.y]);
      await page.mouse.up();
      expect([markup, await heard()]).toEqual([markup, ['click']]);
      await eventually(async () => expect([markup, (await state('#x')).message]).not.toEqual([markup, '']));
    }
  });

  test('a tap: the message is there when it is over', async () => {
    const phone = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
    try {
      const on = await phone.newPage();
      await on.goto(url);
      await on.waitForFunction(() => !!customElements.get('pm-input'));
      await mount('<pm-input id="x" label="E-mail" type="email"></pm-input><button id="cancel">Cancel</button>', on);
      await on.locator('#x input').focus();
      await on.keyboard.type('ada');
      await (BROWSER === 'firefox' ? on.locator('#cancel').click() : on.locator('#cancel').tap());
      await on.locator('#x [part="error"]:not([hidden])').waitFor();
    } finally { await phone.close(); }
  });

  test('the buttons in a field belong to it: showing the password or choosing the country is not leaving', async () => {
    await mount('<pm-input id="x" label="Password" type="password" required password-toggle></pm-input><pm-phone-input id="y" label="Phone" country="US" required></pm-phone-input><button id="after">After</button>');
    await inner('#x').focus();
    await page.locator('#x [part="password-toggle"]').click();
    await inner('#x').focus();
    await page.keyboard.press('Tab');
    await updated(page);
    expect((await state('#x')).message).toBe('');
    await inner('#y').focus();
    await page.locator('#y [part="country"]').click();
    await page.keyboard.press('Escape');
    await page.locator('#y [part="country"]').click();
    await page.locator('#y [part="popup"] [role="option"]').first().click();
    await updated(page);
    expect([(await state('#x')).message !== '', (await state('#y')).message]).toEqual([true, '']);
    await page.locator('#after').click();
    await eventually(async () => expect((await state('#y')).message).not.toBe(''));
  });
});

describe('a mask', () => {
  /** Keys pressed in a field that holds `value`, with the caret (or a selection) where a person put it. `|` is the caret after each. */
  const edit = async (mask: string, value: string, from: number, to: number, ...keys: string[]) => {
    await mount(`<pm-input id="x" label="Number" mask="${mask}" value="${value}"></pm-input>`);
    await inner('#x').evaluate((el: HTMLInputElement, [from, to]) => { el.focus(); el.setSelectionRange(from!, to!); }, [from, to]);
    const seen: string[] = [];
    for (const key of keys) {
      await page.keyboard.press(key);
      seen.push(await inner('#x').evaluate((el: HTMLInputElement) => `${el.value.slice(0, el.selectionStart!)}|${el.value.slice(el.selectionEnd!)}`));
    }
    return seen;
  };

  test('typing over, into and out of the middle: the caret stays where the person works', async () => {
    const card = '9999 9999 9999 9999', full = '4111 2222 3333 4444', phone = '(999) 999-9999', number = '(455) 550-1234';
    expect(await edit(card, full, 5, 7, '9', '8')).toEqual(['4111 9|223 3334 444', '4111 98|22 3333 4444']);
    expect(await edit(card, '4111 2222', 4, 4, '7')).toEqual(['4111 7|222 2']);
    expect(await edit(phone, number, 2, 2, 'Delete', '1')).toEqual(['(4|55) 501-234', '(41|5) 550-1234']);
    // A character of the mask alone is nothing to delete: the digit beside it goes.
    expect(await edit(phone, number, 6, 6, 'Backspace', 'Backspace')).toEqual(['(45|5) 501-234', '(4|55) 012-34']);
    expect(await edit(phone, number, 4, 4, 'Delete')).toEqual(['(455|) 501-234']);
    // A character that does not fit is not taken, and the caret stays.
    expect(await edit(card, full, 2, 2, 'x')).toEqual(['41|11 2222 3333 4444']);
    // At the end, as ever.
    expect(await edit(card, '4111', 4, 4, '2', 'Backspace', 'Backspace')).toEqual(['4111 2|', '4111|', '411|']);
  });

  test('pasted, in other digits, and told when the field is left', async () => {
    await mount('<pm-input id="x" label="Number" mask="99/99"></pm-input>');
    await listen('pm-input', 'pm-change');
    await inner('#x').evaluate((el: HTMLInputElement) => { el.focus(); el.setRangeText(' ١٢-٣٤ '); el.dispatchEvent(new InputEvent('input', { inputType: 'insertFromPaste', bubbles: true, composed: true })); });
    expect(await state('#x')).toMatchObject({ value: '12/34', text: '12/34' });
    await page.keyboard.press('Tab');
    expect(await heard()).toEqual(['pm-input 12/34', 'pm-change 12/34']);
  });

  test('what says more than the mask has room for keeps the part that counts', async () => {
    const pasted = async (attrs: string, text: string) => {
      await mount(`<textarea id="from" aria-label="From"></textarea><pm-input id="x" label="Number" ${attrs}></pm-input>`);
      await page.locator('#from').fill(text);
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.press('ControlOrMeta+c');
      await inner('#x').focus();
      await page.keyboard.press('ControlOrMeta+v');
      return (await state('#x')).value;
    };
    const expiry = 'autocomplete="billing cc-exp"', phone = 'mask="(999) 999-9999"';
    for (const [attrs, text, value] of [[`${expiry} mask="99/99"`, '09/2029', '09/29'], [`${expiry} mask="99/99"`, '09 / 29', '09/29'], [`${expiry} mask="99 / 99"`, ' 09/2029', '09 / 29'], [`${expiry} mask="99/9999"`, '09/2029', '09/2029'], ['mask="99/99"', '09/2029', '09/20'],
      [phone, '+1 415 555 0123', '(415) 555-0123'], [phone, '+14155550123', '(415) 555-0123'], [phone, '415.555.0123', '(415) 555-0123'], ['mask="+9 999"', '+1 415', '+1 415']] as const) expect([attrs, text, await pasted(attrs, text)]).toEqual([attrs, text, value]);
  });

  test.skipIf(BROWSER !== 'chromium')('a word that an on-screen keyboard is still putting together is left alone until it is done', async () => {
    const session = await ctx.newCDPSession(page);
    try {
      await mount('<pm-input id="x" label="Name" mask="aaaa aaaa"></pm-input>');
      await inner('#x').focus();
      for (const text of ['h', 'he', 'hel', 'hell', 'hello', 'helloy', 'helloyo', 'helloyou']) await session.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
      expect((await state('#x')).text).toBe('helloyou');
      await session.send('Input.insertText', { text: 'helloyou' });
      expect(await state('#x')).toMatchObject({ value: 'hell oyou', text: 'hell oyou' });
    } finally { await session.detach(); }
  });

  test.skipIf(BROWSER !== 'chromium')('the browser fills in a card: the year of the expiry has the two digits of the mask', async () => {
    const session = await ctx.newCDPSession(page);
    try {
      await session.send('Autofill.enable');
      await session.send('DOM.enable');
      await mount(`<form><label>Name <input name="name" autocomplete="cc-name"></label><pm-input name="number" label="Card number" autocomplete="cc-number" mask="9999 9999 9999 9999"></pm-input>
        <pm-input name="exp" label="Expiry" autocomplete="cc-exp" mask="99/99"></pm-input><pm-input name="cvc" label="CVC" autocomplete="cc-csc" mask="999"></pm-input></form>`);
      const { result } = await session.send('Runtime.evaluate', { expression: `document.querySelector('[name=number]').shadowRoot.querySelector('input')` });
      const { node } = await session.send('DOM.describeNode', { objectId: result.objectId ?? '' });
      await session.send('Autofill.trigger', { fieldId: node.backendNodeId, card: { number: '4111111111111111', name: 'Ada Example', expiryMonth: '09', expiryYear: '2029', cvc: '123' } });
      await eventually(async () => expect(await page.evaluate(() => Object.fromEntries(new FormData(document.querySelector('form')!)))).toEqual({ name: 'Ada Example', number: '4111 1111 1111 1111', exp: '09/29', cvc: '123' }));
    } finally { await session.detach(); }
  });
});

test('pm-textarea is as high as its `rows`, and grows to `max-rows`', async () => {
  /** The lines that fit into the field, and into the browser's own. */
  const lines = (attrs: string, text = '') => mount(`<pm-textarea id="x" label="Text" ${attrs}></pm-textarea>`).then(() => page.evaluate((text) => {
    const el = document.querySelector<Field>('#x')!.shadowRoot!.querySelector('textarea')!;
    el.value = text;
    const style = getComputedStyle(el);
    return Math.round((el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)) / parseFloat(style.lineHeight));
  }, text));
  const ten = Array.from({ length: 10 }, (_, i) => `line ${i}`).join('\n');
  expect(await lines('')).toBe(4);
  for (const rows of [1, 3, 10, 15]) expect([rows, await lines(`rows="${rows}"`)]).toEqual([rows, rows]);
  expect(await lines('rows="3"', ten)).toBe(10);
  expect([await lines('rows="1" max-rows="6"'), await lines('rows="1" max-rows="6"', ten)]).toEqual([1, 6]);
  expect([await lines('max-rows="3"'), await lines('max-rows="3"', ten)]).toEqual([3, 3]);
  expect([await lines('rows="8" max-rows="3"'), await lines('max-rows="12"'), await lines('max-rows="12"', ten)]).toEqual([3, 4, 10]);
});

test('`pm-change` tells the value in its detail, never the event of the browser', async () => {
  const fields: [markup: string, keys: string[], value: string][] = [
    ['<pm-input id="x" label="Name"></pm-input>', ['a', 'b'], 'ab'], ['<pm-textarea id="x" label="Text"></pm-textarea>', ['a', 'Enter', 'b'], 'a\nb'],
    ['<pm-number-input id="x" label="Seats"></pm-number-input>', ['7'], '7'], ['<pm-slider id="x" label="Volume" value="40"></pm-slider>', ['ArrowRight'], '41'],
    ['<pm-phone-input id="x" label="Phone" country="US" value="+1415555012"></pm-phone-input>', ['End', '3'], '+14155550123'],
    ['<pm-time-picker id="x" label="Start"></pm-time-picker>', ['1', '0', ':', '1', '5'], '10:15'],
  ];
  for (const [markup, keys, value] of fields) {
    await mount(markup);
    await listen('pm-change');
    await inner('#x').focus();
    for (const key of keys) await page.keyboard.press(key);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    expect([markup, await heard()]).toEqual([markup, [`pm-change ${value}`]]);
  }
});

describe('pm-form: what no field can say', () => {
  const FORM = (attrs = '') => `<pm-form id="pf" ${attrs}><form><pm-input name="mail" label="E-mail" value="ada@example.com"></pm-input><button id="save">Save</button></form></pm-form>`;
  /** What the form's saves answer, one listener each: after `ms`, with a result or a failure. */
  const answer = (...saves: { ms: number; result?: unknown; fails?: string; plain?: boolean }[]) => page.evaluate((saves) => {
    const pf = document.getElementById('pf')!;
    for (const { ms, result, fails, plain } of saves) {
      pf.addEventListener('pm-submit', (e) => {
        const { waitUntil } = (e as CustomEvent<{ waitUntil(save: unknown): void }>).detail;
        waitUntil(plain ? result : new Promise((done, fail) => setTimeout(() => (fails ? fail(new Error(fails)) : done(result)), ms)));
      });
    }
  }, saves);
  const busy = () => page.evaluate(() => (document.getElementById('pf') as HTMLElement & { busy: boolean }).busy);
  const summary = () => page.evaluate(() => { const box = document.querySelector<HTMLElement>('.pm-form-summary'); return box && { text: box.innerText.replace(/\s+/g, ' ').trim(), links: box.querySelectorAll('a').length, focused: box === document.activeElement, role: box.getAttribute('role') }; });
  const save = async () => { await page.locator('#save').click(); await eventually(async () => expect(await busy()).toBe(false)); };

  test('a save that fails says so, also to the page\'s own error reports', async () => {
    for (const attrs of ['', 'no-summary']) {
      await mount(FORM(attrs));
      await answer({ ms: 10, fails: 'Failed to fetch' });
      await page.evaluate(() => {
        const { heard } = window as unknown as { heard: string[] };
        document.getElementById('pf')!.addEventListener('pm-error', (e) => { heard.push(`pm-error ${(e as CustomEvent<{ error: Error }>).detail.error.message}`); });
        // Where a page's error reports listen. (It is taken here, or the browser writes it down as well.)
        addEventListener('error', (e: ErrorEvent) => { e.preventDefault(); heard.push(`error ${String(e.error)}`); }, { once: true });
      });
      await save();
      expect([attrs, await summary()]).toEqual([attrs, { text: 'Your changes were not saved. Try again.', links: 0, focused: true, role: 'alert' }]);
      expect(await heard()).toEqual(['submit', 'pm-error Failed to fetch', 'error Error: Failed to fetch']);
    }
    // The next save that works takes it away.
    await page.evaluate(() => { const pf = document.getElementById('pf')!; pf.replaceWith(pf.cloneNode(true)); });
    await save();
    expect(await summary()).toBe(null);
  });

  test('an app that shows the failure itself cancels the event', async () => {
    await mount(FORM());
    await answer({ ms: 1, fails: 'offline' });
    await page.evaluate(() => {
      document.getElementById('pf')!.addEventListener('pm-error', (e) => e.preventDefault());
      addEventListener('error', () => { (window as unknown as { heard: string[] }).heard.push('error'); }, { once: true });
    });
    await save();
    expect([await summary(), await heard()]).toEqual([null, ['submit']]);
  });

  test('two saves: the form is held until both are done, and shows what either of them says', async () => {
    await mount(FORM());
    await answer({ ms: 400, result: { errors: { mail: 'Address in use' } } }, { ms: 1 });
    await page.locator('#save').click();
    await page.evaluate(() => new Promise((done) => setTimeout(done, 60)));
    expect(await busy()).toBe(true);
    await eventually(async () => expect(await busy()).toBe(false));
    expect(await summary()).toMatchObject({ text: 'Please fix 1 field E-mail: Address in use', links: 1 });
  });

  test('an answer without a promise is an answer', async () => {
    await mount(FORM());
    await answer({ ms: 0, plain: true, result: { errors: { mail: 'Address in use' } } });
    await save();
    expect(await summary()).toMatchObject({ text: 'Please fix 1 field E-mail: Address in use' });
  });

  test('what servers send: a list of texts for a field, a list for the whole form, records, and nothing', async () => {
    const said = async (errors: unknown) => {
      await mount(FORM());
      await answer({ ms: 1, result: { errors } });
      await save();
      return (await summary())?.text ?? null;
    };
    expect(await said({ mail: ['is taken', 'is too long'] })).toBe('Please fix 1 field E-mail: is taken is too long');
    // The person changes the field: the text goes.
    await inner('[name=mail]').fill('grace@example.com');
    expect((await state('[name=mail]')).message).toBe('');
    expect(await said({ mail: null })).toBe(null);
    expect(await said({ mail: [], card: '' })).toBe(null);
    for (const errors of [['Your card was declined.'], [{ message: 'Your card was declined.', path: ['mail'] }], 'Your card was declined.', { payment: { card: 'Your card was declined.' } }]) expect([errors, await said(errors)]).toEqual([errors, 'Your card was declined.']);
  });

  test('a response that says no is read for its errors, and is a failure without them', async () => {
    const said = async (how: 'gives' | 'throws', status: number, body: string, read = false) => {
      await mount(FORM());
      await page.evaluate(({ how, status, body, read }) => {
        const { heard } = window as unknown as { heard: string[] };
        const pf = document.getElementById('pf')!;
        pf.addEventListener('pm-error', (e) => { heard.push(`pm-error ${(e as CustomEvent<{ error: Response }>).detail.error.status}`); });
        addEventListener('error', (e: ErrorEvent) => { e.preventDefault(); heard.push(String(e.error)); }, { once: true });
        pf.addEventListener('pm-submit', (e) => {
          const response = new Response(body, { status, statusText: status === 503 ? 'Service Unavailable' : '' });
          if (read) void response.text();
          (e as CustomEvent<{ waitUntil(save: unknown): void }>).detail.waitUntil(how === 'gives' ? Promise.resolve(response) : Promise.reject(response));
        });
      }, { how, status, body, read });
      await save();
      return [(await summary())?.text ?? null, ...(await heard()).filter((what) => what !== 'submit')];
    };
    const taken = JSON.stringify({ errors: { mail: ['Address in use'] } });
    for (const how of ['gives', 'throws'] as const) {
      expect(await said(how, 422, taken)).toEqual(['Please fix 1 field E-mail: Address in use']);
      expect(await said(how, 503, '<h1>Down</h1>')).toEqual(['Your changes were not saved. Try again.', 'pm-error 503', 'Error: 503 Service Unavailable']);
      expect(await said(how, 422, taken, true)).toEqual(['Your changes were not saved. Try again.', 'pm-error 422', 'Error: 422']);
    }
    expect(await said('gives', 200, taken)).toEqual([null]);
  });

  test('an answer that the page may not look into is no failure, and one that the app reads itself is one by its status', async () => {
    // Another site, which sends half of what it has to say about a wrong field.
    const cors = { 'access-control-allow-origin': '*' };
    using site = Bun.serve({ port: 0, fetch: (request) => {
      const { pathname } = new URL(request.url);
      if (pathname === '/moved') return new Response(null, { status: 303, headers: { ...cors, location: '/' } });
      if (pathname === '/half') return new Response(new ReadableStream({ start(to) { to.enqueue(new TextEncoder().encode('{"errors":')); } }), { status: 422, headers: cors });
      return new Response('ok');
    } });
    const said = async (path: string, init: { mode?: 'no-cors'; redirect?: 'manual' }, then?: 'reads' | 'calls off') => {
      await mount(FORM());
      await page.evaluate(({ to, init, then }) => {
        const { heard } = window as unknown as { heard: string[] };
        const pf = document.getElementById('pf')!;
        pf.addEventListener('pm-error', (e) => { e.preventDefault(); const { error } = (e as CustomEvent<{ error: unknown }>).detail; heard.push(error instanceof Response ? `pm-error ${error.status}` : String(error)); });
        pf.addEventListener('pm-submit', (e) => {
          const call = new AbortController();
          const save = fetch(to, { ...init, method: 'POST', signal: call.signal }).then((response) => {
            heard.push(`${response.type} ${response.status}`);
            if (then === 'reads') response.body!.getReader();
            if (then === 'calls off') setTimeout(() => call.abort(), 50);
            return response;
          });
          (e as CustomEvent<{ waitUntil(save: unknown): void }>).detail.waitUntil(save);
        });
      }, { to: new URL(path, site.url).href, init, then });
      await save();
      return [(await summary())?.text ?? null, ...(await heard()).filter((what) => what !== 'submit')];
    };
    expect(await said('/save', { mode: 'no-cors' })).toEqual([null, 'opaque 0']);
    expect(await said('/moved', { redirect: 'manual' })).toEqual([null, 'opaqueredirect 0']);
    expect(await said('/half', {}, 'reads')).toEqual([null, 'cors 422', 'pm-error 422']);
    expect(await said('/half', {}, 'calls off')).toEqual([null, 'cors 422']);
  });

  test('a save that the app calls off is no failure', async () => {
    await mount(FORM());
    await page.evaluate(() => {
      const { heard } = window as unknown as { heard: string[] };
      const pf = document.getElementById('pf')!;
      pf.addEventListener('pm-error', () => heard.push('pm-error'));
      pf.addEventListener('pm-submit', (e) => { (e as CustomEvent<{ waitUntil(save: unknown): void }>).detail.waitUntil(Promise.reject(new DOMException('', 'AbortError'))); });
    });
    await save();
    expect([await summary(), await heard()]).toEqual([null, ['submit']]);
  });

  test('the focus stays with a person who has gone on, and the message is there', async () => {
    for (const late of [{ ms: 300, fails: 'offline' }, { ms: 300, result: { errors: { mail: 'Address in use' } } }]) {
      for (const at of ['#other', '#more']) {
        await mount(`${FORM().replace('<button', '<input id="more" aria-label="More"><button')}<input id="other" aria-label="Other">`);
        await answer(late);
        await page.evaluate(() => addEventListener('error', (e) => e.preventDefault(), { once: true }));
        await page.locator('#save').click();
        await page.locator(at).focus();
        await page.keyboard.type('ab');
        await eventually(async () => expect(await busy()).toBe(false));
        await page.keyboard.type('cd');
        expect([late, at, await page.locator(at).inputValue(), (await summary())?.role]).toEqual([late, at, 'abcd', 'alert']);
      }
    }
  });

  test('another record in the same form: what was said of the one before goes', async () => {
    await mount(FORM());
    await answer({ ms: 1, result: { errors: { mail: 'Address in use' } } });
    await page.evaluate(() => document.querySelector('form')!.setAttribute('action', '/orders/1'));
    await save();
    // Written again as it is: the same record.
    await page.evaluate(() => document.querySelector('form')!.setAttribute('action', '/orders/1'));
    await updated(page);
    expect((await summary())?.links).toBe(1);
    await page.evaluate(() => document.querySelector('form')!.setAttribute('action', '/orders/2'));
    await eventually(async () => expect([await summary(), (await state('[name=mail]')).message]).toEqual([null, '']));
  });

  test('an error of no field is said as it is, also with `no-summary`', async () => {
    for (const attrs of ['', 'no-summary']) {
      await mount(FORM(attrs));
      await answer({ ms: 1, result: { errors: { payment: 'Your card was declined.' } } });
      await save();
      expect([attrs, await summary()]).toEqual([attrs, { text: 'Your card was declined.', links: 0, focused: true, role: 'alert' }]);
    }
    await mount(FORM());
    await answer({ ms: 1, result: { errors: { payment: 'Your card was declined.', mail: 'Address in use' } } });
    await save();
    expect(await summary()).toMatchObject({ text: 'Your card was declined. Please fix 1 field E-mail: Address in use', links: 1 });
  });
});

describe('pm-inline-edit', () => {
  const open = async (attrs: string) => {
    await mount(`<pm-inline-edit id="x" label="Name" ${attrs}></pm-inline-edit><button id="after">After</button>`);
    await listen('pm-change', 'pm-cancel');
    await page.locator('#x [part="base"]').click();
    await page.locator('#x input').waitFor();
  };
  const now = () => page.evaluate(() => { const el = document.querySelector<Field & { editing: boolean }>('#x')!; return [el.value, el.editing]; });

  test('opened and left, or closed with Enter, without a change: nothing is saved', async () => {
    for (const leave of ['blur', 'Enter', 'tick']) {
      await open('value=" Website redesign "');
      // A colleague's change arrives meanwhile.
      if (leave === 'blur') await page.evaluate(() => { document.querySelector<Field>('#x')!.value = 'From the server'; });
      if (leave === 'blur') await page.locator('#after').click();
      else if (leave === 'Enter') await page.keyboard.press('Enter');
      else await page.locator('#x button').first().click();
      const value = leave === 'blur' ? 'From the server' : ' Website redesign ';
      expect([leave, await now(), await heard()]).toEqual([leave, [value, false], [`pm-cancel ${value}`]]);
    }
  });

  test('a text that comes to the same is no new value: its end is told all the same', async () => {
    await open('value="Ada"');
    await page.keyboard.type('Ada ');
    await page.keyboard.press('Enter');
    expect([await now(), await heard()]).toEqual([['Ada', false], ['pm-cancel Ada']]);
    await open('value="Ada"');
    await page.evaluate(() => { document.querySelector<Field>('#x')!.value = 'Zed'; });
    await page.keyboard.type('Zed');
    await page.locator('#after').click();
    expect([await now(), await heard()]).toEqual([['Zed', false], ['pm-cancel Zed']]);
    await open('value="Ada" required');
    await page.keyboard.press('Delete');
    await page.keyboard.press('Enter');
    expect([await now(), await heard()]).toEqual([['Ada', true], []]);
  });

  test('left with Tab over its buttons, a change is saved', async () => {
    await open('value="Ada"');
    await page.keyboard.type('Zed');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    expect([await now(), await heard()]).toEqual([['Ada', true], []]);
    await page.keyboard.press('Tab');
    expect([await now(), await heard()]).toEqual([['Zed', false], ['pm-change Zed']]);
  });

  test('the cross takes the change back, also where a pressed button does not take the focus', async () => {
    await open('value="Ada"');
    await page.keyboard.type('Zed');
    const box = (await page.locator('#x button').nth(1).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    // The focus stays in the text, so nothing is left and nothing is saved.
    expect(await page.evaluate(() => document.getElementById('x')!.shadowRoot!.activeElement?.localName)).toBe('input');
    await page.mouse.up();
    expect([await now(), await heard()]).toEqual([['Ada', false], ['pm-cancel Ada']]);
  });

  test('disabled while it is open: it closes, and nothing is saved', async () => {
    await open('value="Ada"');
    await page.keyboard.type('Zed');
    await page.evaluate(() => { document.querySelector<Field & { disabled: boolean }>('#x')!.disabled = true; });
    await updated(page);
    await page.keyboard.press('Enter');
    expect([await now(), await heard()]).toEqual([['Ada', false], []]);
  });
});

test('on a phone the text of every field is large enough that the page is not zoomed', async () => {
  const phone = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
  try {
    const on = await phone.newPage();
    await on.goto(url);
    await on.waitForFunction(() => !!customElements.get('pm-composer'));
    await mount(`<pm-input label="A"></pm-input><pm-textarea label="B"></pm-textarea><pm-number-input label="C"></pm-number-input><pm-phone-input label="D"></pm-phone-input><pm-pin-input label="E"></pm-pin-input><pm-date-picker label="F"></pm-date-picker>
      <pm-time-picker label="G"></pm-time-picker><pm-color-picker label="H"></pm-color-picker><pm-combobox label="I"></pm-combobox><pm-select label="J"></pm-select><pm-composer label="K"></pm-composer><pm-editor label="L"></pm-editor><pm-block-editor label="M"></pm-block-editor>
      <pm-tree-select label="N" searchable></pm-tree-select><pm-filter-bar label="O"></pm-filter-bar><pm-inline-edit id="ie" label="P" value="p"></pm-inline-edit><pm-transfer label="Q" searchable></pm-transfer><input class="pm-input" aria-label="R">`, on);
    await on.evaluate(() => (document.getElementById('ie') as HTMLElement & { edit(): Promise<void> }).edit());
    const small = () => on.evaluate(() => [...document.querySelectorAll('#stage > *')].flatMap((el) => [el, ...(el.shadowRoot ?? el).querySelectorAll('*')]
      .filter((e) => e.matches('input:not([type="checkbox"], [type="file"], [type="hidden"], [type="range"]), textarea, select, [contenteditable="true"]') && parseFloat(getComputedStyle(e).fontSize) < 16)
      .map((e) => `${el.localName}: ${e.localName} ${getComputedStyle(e).fontSize}`)));
    // Firefox has no phone: its pointer stays a mouse.
    if (await on.evaluate(() => matchMedia('(pointer: coarse)').matches)) expect(await small()).toEqual([]);
    // Enter adds a line there, and the key says so.
    expect(await on.locator('pm-composer textarea').getAttribute('enterkeyhint')).toBe('enter');
  } finally { await phone.close(); }
});

test('no page errors', () => { expect(errors).toEqual([]); });
